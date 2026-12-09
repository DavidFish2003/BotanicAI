import os
import re
import json
import logging
import asyncio
from typing import List, Optional
from models import PaperRecord, PhytoExtraction
from api.filters import STANDARD_PLANT_PARTS, STANDARD_BIOACTIVITIES, UNSPECIFIED_PART

logger = logging.getLogger("botanic_ai.llm_extractor")

# ---------------------------------------------------------------------------
# Plant part taxonomy
# ---------------------------------------------------------------------------

# Phrases that contain a plant-part word but are not about plant tissue.
# They are removed from the text before plant parts are counted.
PART_NOISE_PATTERNS = [
    r"\bstem[\s-]+cells?\b",
    r"\bstem[\s-]+cell[\s-]+\w+",
    r"\bbrain[\s-]?stem\b",
    r"\bstem(?:s|med)?\s+from\b",
    r"\broot[\s-]+mean[\s-]+squared?\b",
    r"\broot[\s-]+canals?\b",
    r"\broot[\s-]+causes?\b",
    r"\brooted\s+in\b",
    r"\bfruit[\s-]+fl(?:y|ies)\b",
    r"\bseed(?:ed)?\s+funding\b",
]

# Multi-word phrases are counted first and then removed, so that "stem bark"
# counts as Bark only, not as Bark and Stem.
PART_PHRASES = [
    (r"\baerial\s+parts?\b", "Aerial Parts"),
    (r"\bwhole\s+plants?\b", "Whole Plant"),
    (r"\bentire\s+plants?\b", "Whole Plant"),
    (r"\b(?:stem|root|trunk)\s+barks?\b", "Bark"),
]

PART_WORDS = [
    (r"\brhizomes?\b|\brhizoma\b", "Rhizome"),
    (r"\bleaf\b|\bleaves\b|\bfoliar\b|\bfolium\b", "Leaf"),
    # Deliberately excluded: "cortex" (cerebral cortex), "semen", "clove"
    # (the spice is a flower bud) and "gum" (gum disease) are too ambiguous.
    (r"\broots?\b|\bradix\b", "Root"),
    (r"\bbarks?\b", "Bark"),
    (r"\bseeds?\b", "Seed"),
    (r"\bflowers?\b|\bfloral\b|\bpetals?\b|\binflorescences?\b|\bflower\s+buds?\b", "Flower"),
    (r"\bstems?\b|\btwigs?\b|\bheartwood\b", "Stem"),
    (r"\bfruits?\b|\bberry\b|\bberries\b|\bpericarp\b|\bpeels?\b", "Fruit"),
    (r"\bbulbs?\b", "Bulb"),
    (r"\bresins?\b|\boleo-?resins?\b|\boleo-?gum-?resins?\b", "Resin"),
]

# ---------------------------------------------------------------------------
# Bioactivity taxonomy. Every label here must be one of STANDARD_BIOACTIVITIES,
# so that every extracted activity can be filtered on.
# Only words that describe an activity are used: a paper that merely mentions
# "inflammation" or "cardiovascular disease" is not evidence of an activity.
# ---------------------------------------------------------------------------
BIOACTIVITIES_MAP = {
    "antioxidant": "Antioxidant",
    "anti-oxidant": "Antioxidant",
    "antioxidative": "Antioxidant",
    "free radical scavenging": "Antioxidant",
    "radical scavenging": "Antioxidant",
    "dpph": "Antioxidant",
    "anti-inflammatory": "Anti-inflammatory",
    "antiinflammatory": "Anti-inflammatory",
    "antimicrobial": "Antimicrobial",
    "anti-microbial": "Antimicrobial",
    "antibacterial": "Antibacterial",
    "anti-bacterial": "Antibacterial",
    "antifungal": "Antifungal",
    "anti-fungal": "Antifungal",
    "antiviral": "Antiviral",
    "anti-viral": "Antiviral",
    "neuroprotective": "Neuroprotective",
    "neuroprotection": "Neuroprotective",
    "hepatoprotective": "Hepatoprotective",
    "hepatoprotection": "Hepatoprotective",
    "cytotoxic": "Anticancer / Cytotoxic",
    "cytotoxicity": "Anticancer / Cytotoxic",
    "anticancer": "Anticancer / Cytotoxic",
    "anti-cancer": "Anticancer / Cytotoxic",
    "antitumor": "Anticancer / Cytotoxic",
    "anti-tumor": "Anticancer / Cytotoxic",
    "antitumour": "Anticancer / Cytotoxic",
    "antiproliferative": "Anticancer / Cytotoxic",
    "anti-proliferative": "Anticancer / Cytotoxic",
    "antineoplastic": "Anticancer / Cytotoxic",
    "analgesic": "Analgesic",
    "antinociceptive": "Analgesic",
    "anti-nociceptive": "Analgesic",
    "antidiabetic": "Antidiabetic",
    "anti-diabetic": "Antidiabetic",
    "hypoglycemic": "Antidiabetic",
    "hypoglycaemic": "Antidiabetic",
    "antihyperglycemic": "Antidiabetic",
    "anti-hyperglycemic": "Antidiabetic",
    "cardioprotective": "Cardioprotective",
    "cardioprotection": "Cardioprotective",
    "immunomodulatory": "Immunomodulatory",
    "immunomodulation": "Immunomodulatory",
    "immunostimulatory": "Immunomodulatory",
    "gastroprotective": "Gastroprotective",
    "antiulcer": "Gastroprotective",
    "anti-ulcer": "Gastroprotective",
    "anxiolytic": "Anxiolytic / Sedative",
    "sedative": "Anxiolytic / Sedative",
    "wound healing": "Wound Healing",
    "wound-healing": "Wound Healing",
    "anti-allergic": "Antiallergic",
    "antiallergic": "Antiallergic",
    "antihypertensive": "Antihypertensive",
    "anti-hypertensive": "Antihypertensive",
    "hypolipidemic": "Hypolipidemic",
    "hypolipidaemic": "Hypolipidemic",
    "antihyperlipidemic": "Hypolipidemic",
    "cholesterol-lowering": "Hypolipidemic",
    "lipid-lowering": "Hypolipidemic",
}

_STANDARD_BIO_LOWER = {b.lower(): b for b in STANDARD_BIOACTIVITIES}
_STANDARD_PART_LOWER = {p.lower(): p for p in STANDARD_PLANT_PARTS}

# Phytochemical dictionary for entity recognition
KNOWN_PHYTOCHEMICALS = [
    # Phenolics & Flavonoids
    "quercetin", "rutin", "kaempferol", "luteolin", "apigenin", "myricetin", "hesperidin", "naringenin",
    "epicatechin", "catechin", "epigallocatechin gallate", "egcg", "resveratrol", "genistein", "daidzein",
    "chlorogenic acid", "caffeic acid", "ferulic acid", "gallic acid", "ellagic acid", "rosmarinic acid",
    "carnosic acid", "carnosol", "salicylic acid", "syringic acid", "vanillic acid", "coumaric acid",
    "isoquercitrin", "chrysin", "mangiferin", "pterostilbene", "anthocyanins", "proanthocyanidins",
    # Terpenoids & Volatiles
    "curcumin", "demethoxycurcumin", "bisdemethoxycurcumin", "turmerone", "ar-turmerone", "thymol",
    "carvacrol", "eugenol", "menthol", "cineole", "1,8-cineole", "eucalyptol", "limonene", "pinene",
    "alpha-pinene", "beta-pinene", "camphor", "linalool", "geraniol", "terpineol", "terpinen-4-ol",
    "beta-caryophyllene", "caryophyllene", "zingiberene", "gingerol", "6-gingerol", "shogaol", "6-shogaol",
    "artemisinin", "paclitaxel", "ursolic acid", "oleanolic acid", "betulinic acid", "boswellic acid",
    "ginsenosides", "withanolides", "withaferin a", "andrographolide", "tannins", "tanshinone iia",
    "cryptotanshinone", "salvianolic acid b", "ginkgolide a", "ginkgolide b", "bilobalide",
    "cannabidiol", "tetrahydrocannabinol", "asiaticoside", "madecassoside", "asiatic acid",
    # Alkaloids
    "berberine", "piperine", "capsaicin", "caffeine", "theobromine", "morphine", "codeine", "quinine",
    "atropine", "scopolamine", "ephedrine", "colchicine", "vincristine", "vinblastine", "emetine",
    "thymoquinone", "crocin", "crocetin", "safranal",
    # Saponins & Glycosides
    "saponins", "glycyrrhizin", "glycyrrhetinic acid", "salicin", "hypericin", "pseudohypericin",
    "hyperforin", "hyperoside", "baicalin", "baicalein", "wogonin", "silymarin", "silibinin", "silybin",
    "bacoside a", "echinacoside", "cichoric acid", "scopoletin", "esculetin", "umbelliferone",
]

COMPOUND_DISPLAY_NAMES = {
    "egcg": "EGCG",
    "tanshinone iia": "Tanshinone IIA",
    "withaferin a": "Withaferin A",
    "ginkgolide a": "Ginkgolide A",
    "ginkgolide b": "Ginkgolide B",
    "salvianolic acid b": "Salvianolic acid B",
    "bacoside a": "Bacoside A",
}

# Suffixes that name specific glycosides / aglycones. Class names
# (e.g. "glycoside", "isoflavone") are excluded below.
GENERIC_COMPOUND_RE = re.compile(r"\b([a-z][a-z0-9-]{3,}(?:osides?|flavone|genin))\b")
GENERIC_COMPOUND_STOPWORDS = {
    "glycoside", "glycosides", "nucleoside", "nucleosides", "flavone", "isoflavone",
    "sapogenin", "aglycone", "iridoid-glycoside", "cardiac-glycoside",
}
MAX_GENERIC_COMPOUNDS = 3

EXTRACT_PATTERNS = [
    (r"\bessential\s+oils?\b|\bvolatile\s+oils?\b|\bhydrodistillation\b", "Essential Oil"),
    (r"\bhydroalcoholic\s+extracts?\b|\bhydro-?ethanolic\s+extracts?\b", "Hydroalcoholic Extract"),
    (r"\bethanolic\s+extracts?\b|\bethanol\s+extracts?\b", "Ethanolic Extract"),
    (r"\bmethanolic\s+extracts?\b|\bmethanol\s+extracts?\b", "Methanolic Extract"),
    (r"\baqueous\s+extracts?\b|\bwater\s+extracts?\b|\bdecoction\b|\binfusion\b", "Aqueous Extract"),
    (r"\bethyl\s+acetate\s+(?:extract|fraction)s?\b", "Ethyl Acetate Fraction"),
    (r"\bhexane\s+(?:extract|fraction)s?\b", "Hexane Fraction"),
    (r"\bsupercritical\s+(?:co2|carbon\s+dioxide|fluid)\b", "Supercritical CO2 Extract"),
    (r"\bcrude\s+extracts?\b", "Crude Extract"),
]

MECHANISM_PATTERNS = [
    (r"\b(inhibition of cox-?\d*|inhibit(?:ed|ing|s)? (?:cox-?\d*|cyclooxygenase))\b", "COX enzyme inhibition"),
    (r"\b(inhibit(?:ed|ing|s)? nf-?(?:k|κ)b|nf-?(?:k|κ)b (?:suppression|inhibition)|nf-kappa\s*b)\b", "NF-κB pathway suppression"),
    (r"\b(reactive oxygen species scavenging|ros scavenging|free radical scavenging)\b", "ROS scavenging / redox regulation"),
    (r"\b(apoptosis induction|induced apoptosis|induces apoptosis|caspase-?\d* activation)\b", "Apoptosis induction in target cells"),
    (r"\b(inhibit(?:ed|ing|s)? ache|acetylcholinesterase inhibition)\b", "Acetylcholinesterase (AChE) inhibition"),
    (r"\b(inhibit(?:ed|ing|s)? tnf-?(?:alpha|α)|tnf-?(?:a|α) reduction)\b", "Pro-inflammatory cytokine (TNF-α/IL-6) down-regulation"),
    (r"\b(membrane disruption|cell wall permeability)\b", "Microbial cell membrane disruption"),
    (r"\b(nitric oxide production inhibition|inos down-?regulation)\b", "iNOS & Nitric Oxide suppression"),
]


def detect_plant_part(title: str, abstract: str) -> str:
    """
    Picks the plant part mentioned most often (title mentions count double).
    Ties go to the part mentioned first. Returns UNSPECIFIED_PART when the
    text names no plant tissue, rather than guessing "Whole Plant".
    """
    counts: dict[str, int] = {}
    first_pos: dict[str, int] = {}

    for weight, text in ((2, title.lower()), (1, abstract.lower())):
        for noise in PART_NOISE_PATTERNS:
            text = re.sub(noise, " ", text)
        for pattern, part in PART_PHRASES + PART_WORDS:
            matches = list(re.finditer(pattern, text))
            if not matches:
                continue
            counts[part] = counts.get(part, 0) + weight * len(matches)
            # Title positions come before abstract positions
            pos = matches[0].start() + (0 if weight == 2 else 100_000)
            first_pos[part] = min(first_pos.get(part, pos), pos)
            if (pattern, part) in PART_PHRASES:
                text = re.sub(pattern, " ", text)

    if not counts:
        return UNSPECIFIED_PART
    return min(counts, key=lambda p: (-counts[p], first_pos[p]))


def normalize_bioactivity(label: str) -> Optional[str]:
    """Maps a free-text activity label to its standard name, or None if unknown."""
    key = label.strip().lower()
    if not key:
        return None
    if key in _STANDARD_BIO_LOWER:
        return _STANDARD_BIO_LOWER[key]
    if key in BIOACTIVITIES_MAP:
        return BIOACTIVITIES_MAP[key]
    for keyword, name in BIOACTIVITIES_MAP.items():
        if re.search(rf"\b{re.escape(keyword)}\b", key):
            return name
    return None


def normalize_plant_part(label: Optional[str]) -> str:
    if not label:
        return UNSPECIFIED_PART
    key = label.strip().lower()
    if key in _STANDARD_PART_LOWER:
        return _STANDARD_PART_LOWER[key]
    part = detect_plant_part(label, "")
    return part


def extraction_confidence(has_part: bool, has_known_compound: bool, has_any_compound: bool,
                          has_activity: bool, has_extract: bool) -> float:
    """
    How complete the extraction is: how many of the structured fields could be
    filled from the abstract. It is NOT a measure of the strength of the
    scientific evidence.
    """
    score = 0.35
    if has_part:
        score += 0.2
    if has_known_compound:
        score += 0.2
    elif has_any_compound:
        score += 0.05
    if has_activity:
        score += 0.2
    if has_extract:
        score += 0.05
    return round(min(score, 0.95), 2)


def extract_with_heuristic(record: PaperRecord) -> PhytoExtraction:
    """
    Rule-based extraction from a paper's title and abstract: plant part,
    bioactivities, compounds, extract type and mechanisms.
    """
    full_text = f"{record.title} {record.abstract}".lower()

    # 1. Plant part
    detected_part = detect_plant_part(record.title, record.abstract)

    # 2. Bioactivities (only standard, filterable labels)
    found_activities = set()
    for keyword, activity_name in BIOACTIVITIES_MAP.items():
        if re.search(rf"\b{re.escape(keyword)}\b", full_text):
            found_activities.add(activity_name)

    # 3. Compounds: dictionary first, then a few specific glycoside/aglycone names
    found_compounds: dict[str, str] = {}
    for compound in KNOWN_PHYTOCHEMICALS:
        if re.search(rf"(?<![\w-]){re.escape(compound)}(?![\w-])", full_text):
            found_compounds[compound] = COMPOUND_DISPLAY_NAMES.get(compound, compound[:1].upper() + compound[1:])
    has_known_compound = bool(found_compounds)

    generic_added = 0
    for gc in GENERIC_COMPOUND_RE.findall(full_text):
        if generic_added >= MAX_GENERIC_COMPOUNDS:
            break
        if gc in GENERIC_COMPOUND_STOPWORDS or gc in found_compounds:
            continue
        found_compounds[gc] = gc[:1].upper() + gc[1:]
        generic_added += 1

    # 4. Extract type
    detected_extract = None
    for pattern, name in EXTRACT_PATTERNS:
        if re.search(pattern, full_text):
            detected_extract = name
            break

    # 5. Mechanisms
    mechanisms = [name for pattern, name in MECHANISM_PATTERNS if re.search(pattern, full_text)]

    confidence = extraction_confidence(
        has_part=detected_part != UNSPECIFIED_PART,
        has_known_compound=has_known_compound,
        has_any_compound=bool(found_compounds),
        has_activity=bool(found_activities),
        has_extract=detected_extract is not None,
    )

    return PhytoExtraction(
        plant_part=detected_part,
        bioactivity=sorted(found_activities),
        bioactive_compounds=sorted(found_compounds.values())[:8],
        confidence_score=confidence,
        extraction_method="nlp-heuristic",
        mechanisms_of_action=mechanisms[:3],
        extract_type=detected_extract,
    )


async def extract_with_llm(record: PaperRecord, api_key: str) -> PhytoExtraction:
    """
    Extracts structured phytochemistry and pharmacology records using OpenAI GPT-4o-mini.
    Falls back to heuristic parser on failure.
    """
    from openai import AsyncOpenAI

    client = AsyncOpenAI(api_key=api_key)

    parts_list = " | ".join(f'"{p}"' for p in STANDARD_PLANT_PARTS)
    bio_list = ", ".join(f'"{b}"' for b in STANDARD_BIOACTIVITIES)
    system_prompt = (
        "You are an expert botanical pharmacologist and phytochemist. "
        "Analyze the research paper abstract and extract structured phytopharmacological data. "
        "Only report what the abstract states; do not infer from general knowledge. "
        "Report a bioactivity only if the study tested or observed it, not if a disease is merely mentioned. "
        "Report only named chemical compounds, not compound classes.\n"
        "Return ONLY a valid JSON object with this schema:\n"
        "{\n"
        f'  "plant_part": one of {parts_list} (use "{UNSPECIFIED_PART}" if the abstract does not say),\n'
        f'  "bioactivity": list chosen only from [{bio_list}],\n'
        '  "bioactive_compounds": ["Quercetin", "Rosmarinic acid", ...],\n'
        '  "extract_type": "Essential Oil" | "Ethanolic Extract" | "Aqueous Extract" | ... or null,\n'
        '  "mechanisms_of_action": ["COX-2 inhibition", "ROS scavenging", ...],\n'
        '  "confidence_score": float between 0.0 and 1.0, how completely the abstract supports these fields\n'
        "}"
    )

    user_prompt = f"Title: {record.title}\n\nAbstract:\n{record.abstract}"

    try:
        response = await client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            response_format={"type": "json_object"},
            temperature=0.1,
            max_tokens=500,
            timeout=10.0
        )

        content = response.choices[0].message.content
        if not content:
            return extract_with_heuristic(record)

        data = json.loads(content)

        bioactivity = data.get("bioactivity") or []
        if not isinstance(bioactivity, list):
            bioactivity = [str(bioactivity)]
        normalized_bio = sorted({n for b in bioactivity if (n := normalize_bioactivity(str(b)))})

        compounds = data.get("bioactive_compounds") or []
        if not isinstance(compounds, list):
            compounds = [str(compounds)]

        mechanisms = data.get("mechanisms_of_action") or []
        try:
            confidence_score = float(data.get("confidence_score", 0.7))
        except (TypeError, ValueError):
            confidence_score = 0.7

        return PhytoExtraction(
            plant_part=normalize_plant_part(data.get("plant_part")),
            bioactivity=normalized_bio,
            bioactive_compounds=[str(c) for c in compounds if str(c).strip()],
            confidence_score=max(0.1, min(1.0, confidence_score)),
            extraction_method="gpt-4o-mini",
            mechanisms_of_action=mechanisms if isinstance(mechanisms, list) else [],
            extract_type=data.get("extract_type"),
        )
    except Exception as e:
        logger.warning(f"OpenAI extraction error ({e}), falling back to NLP heuristic parser.")
        return extract_with_heuristic(record)


async def extract_phyto_data(records: List[PaperRecord]) -> List[PhytoExtraction]:
    """
    Runs batch extraction concurrently across all paper records.
    Uses OpenAI GPT-4o-mini if OPENAI_API_KEY is present, otherwise uses NLP heuristic.
    """
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    semaphore = asyncio.Semaphore(5)  # Limit concurrency to 5 parallel tasks

    async def _process_single(record: PaperRecord) -> PhytoExtraction:
        async with semaphore:
            if openai_key:
                return await extract_with_llm(record, openai_key)
            return extract_with_heuristic(record)

    tasks = [_process_single(rec) for rec in records]
    return await asyncio.gather(*tasks, return_exceptions=False)
