"""
Unit tests for the rule-based extractor, card aggregation and the search cache.

Run from the backend folder:
    python -m unittest discover -s tests
"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from models import PaperRecord, PaperExtraction, PlantCard  # noqa: E402
from api.filters import STANDARD_PLANT_PARTS, STANDARD_BIOACTIVITIES, UNSPECIFIED_PART  # noqa: E402
from api.search import aggregate_into_cards, format_plant_name, filter_cards  # noqa: E402
from models import SearchRequest  # noqa: E402
from services.cache import CacheService  # noqa: E402
from services.llm_extractor import (  # noqa: E402
    BIOACTIVITIES_MAP,
    detect_plant_part,
    extract_with_heuristic,
    normalize_bioactivity,
)


def paper(title: str, abstract: str, pid: str = "p1") -> PaperRecord:
    return PaperRecord(id=pid, title=title, abstract=abstract, source="Test")


class CompoundExtractionTests(unittest.TestCase):
    def test_ordinary_words_are_not_compounds(self):
        # These words all fooled the old "-in" suffix rule, and "Certain"
        # showed up live as a turmeric compound.
        ext = extract_with_heuristic(paper(
            "A study of turmeric",
            "We explain that certain patients maintained insulin and vitamin levels "
            "within the domain of protein research; again the origin is uncertain.",
        ))
        lowered = {c.lower() for c in ext.bioactive_compounds}
        for word in ("certain", "explain", "insulin", "vitamin", "maintained", "uncertain", "protein"):
            self.assertNotIn(word, lowered)

    def test_known_compounds_are_found(self):
        ext = extract_with_heuristic(paper(
            "Curcumin and quercetin in rhizome extracts",
            "The ethanolic extract contained curcumin, demethoxycurcumin and quercetin.",
        ))
        self.assertIn("Curcumin", ext.bioactive_compounds)
        self.assertIn("Demethoxycurcumin", ext.bioactive_compounds)
        self.assertIn("Quercetin", ext.bioactive_compounds)
        self.assertEqual(ext.extract_type, "Ethanolic Extract")

    def test_specific_glycoside_names_kept_but_class_names_dropped(self):
        ext = extract_with_heuristic(paper(
            "Glycosides of Centella",
            "Asiaticoside and several glycosides and nucleosides were isolated from the leaves.",
        ))
        lowered = {c.lower() for c in ext.bioactive_compounds}
        self.assertIn("asiaticoside", lowered)
        self.assertNotIn("glycosides", lowered)
        self.assertNotIn("nucleosides", lowered)


class PlantPartTests(unittest.TestCase):
    def test_stem_cells_and_root_mean_square_are_not_tissue(self):
        part = detect_plant_part(
            "Effects of ginger on stem cells",
            "The root mean square error was low and the effect stems from gene expression.",
        )
        self.assertEqual(part, UNSPECIFIED_PART)

    def test_most_mentioned_part_wins_not_list_order(self):
        part = detect_plant_part(
            "Leaf extract activity",
            "Leaves were dried. The leaf extract was compared with a root sample. Leaves were potent.",
        )
        self.assertEqual(part, "Leaf")

    def test_stem_bark_is_bark(self):
        self.assertEqual(detect_plant_part("Stem bark extract", "The stem bark was collected."), "Bark")

    def test_title_mention_outweighs_single_abstract_mention(self):
        self.assertEqual(
            detect_plant_part("Seed oil of Nigella sativa", "Compared with a flower extract."),
            "Seed",
        )

    def test_neuro_terms_are_not_bark(self):
        self.assertEqual(
            detect_plant_part("Ginkgo and memory", "Activity in the prefrontal cortex improved."),
            UNSPECIFIED_PART,
        )

    def test_no_part_is_unspecified_not_whole_plant(self):
        ext = extract_with_heuristic(paper("A review of Panax ginseng", "Ginseng has a long history of use."))
        self.assertEqual(ext.plant_part, UNSPECIFIED_PART)


class BioactivityTests(unittest.TestCase):
    def test_mentioning_a_disease_is_not_an_activity(self):
        ext = extract_with_heuristic(paper(
            "Turmeric use in cardiovascular patients",
            "Inflammation was measured in patients with cardiovascular disease.",
        ))
        self.assertNotIn("Anti-inflammatory", ext.bioactivity)
        self.assertNotIn("Cardioprotective", ext.bioactivity)

    def test_activity_words_are_found(self):
        ext = extract_with_heuristic(paper(
            "Anti-inflammatory and antioxidant leaf extract",
            "The extract showed cytotoxic effects and DPPH radical scavenging.",
        ))
        self.assertIn("Anti-inflammatory", ext.bioactivity)
        self.assertIn("Antioxidant", ext.bioactivity)
        self.assertIn("Anticancer / Cytotoxic", ext.bioactivity)

    def test_every_label_is_a_filterable_standard_label(self):
        for label in set(BIOACTIVITIES_MAP.values()):
            self.assertIn(label, STANDARD_BIOACTIVITIES)

    def test_no_placeholder_activity_when_none_found(self):
        ext = extract_with_heuristic(paper("Plant history", "This plant has been used for centuries."))
        self.assertEqual(ext.bioactivity, [])

    def test_normalize_llm_labels(self):
        self.assertEqual(normalize_bioactivity("antioxidant"), "Antioxidant")
        self.assertEqual(normalize_bioactivity("Anti-tumor activity"), "Anticancer / Cytotoxic")
        self.assertEqual(normalize_bioactivity("Cytotoxic"), "Anticancer / Cytotoxic")
        self.assertIsNone(normalize_bioactivity("Antiemetic"))


class ConfidenceTests(unittest.TestCase):
    def test_score_reflects_how_much_was_extracted(self):
        sparse = extract_with_heuristic(paper("Plant history", "Used for centuries in folk medicine."))
        rich = extract_with_heuristic(paper(
            "Antioxidant activity of rosemary leaf essential oil",
            "The essential oil of the leaves contained carnosic acid and showed antioxidant activity.",
        ))
        self.assertLess(sparse.confidence_score, rich.confidence_score)
        self.assertLessEqual(rich.confidence_score, 0.95)


class AggregationTests(unittest.TestCase):
    def test_plant_name_follows_binomial_convention(self):
        self.assertEqual(format_plant_name("curcuma LONGA"), "Curcuma longa")
        self.assertEqual(format_plant_name("  Ginkgo biloba "), "Ginkgo biloba")
        self.assertEqual(format_plant_name("turmeric"), "Turmeric")

    def test_unspecified_bucket_sorts_last(self):
        items = []
        for i in range(3):
            p = paper(f"Paper {i}", "No tissue named here at all, just general notes.", pid=f"u{i}")
            items.append(PaperExtraction(paper=p, extraction=extract_with_heuristic(p)))
        leaf = paper("Leaf study", "The leaf extract was antioxidant.", pid="leaf")
        items.append(PaperExtraction(paper=leaf, extraction=extract_with_heuristic(leaf)))

        cards = aggregate_into_cards("curcuma longa", items)
        self.assertEqual(cards[0].plant_part, "Leaf")
        self.assertEqual(cards[-1].plant_part, UNSPECIFIED_PART)
        self.assertEqual(cards[0].plant_name, "Curcuma longa")
        for c in cards:
            self.assertIn(c.plant_part, STANDARD_PLANT_PARTS)


class CacheRoundTripTests(unittest.TestCase):
    def test_cards_survive_json_serialisation(self):
        """Mirrors what Redis does: the cached value must survive json.dumps/loads."""
        p = paper("Leaf study", "The leaf extract was antioxidant and contained quercetin.")
        cards = aggregate_into_cards("rosmarinus officinalis",
                                     [PaperExtraction(paper=p, extraction=extract_with_heuristic(p))])
        payload = {"cards": [c.model_dump(mode="json") for c in cards], "total_papers": 1}

        restored = json.loads(json.dumps(payload))
        rebuilt = [PlantCard.model_validate(c) for c in restored["cards"]]
        self.assertEqual(rebuilt, cards)

        # Filtering the rebuilt cards must work (this raised AttributeError before)
        req = SearchRequest(query="x", tissue_filter=["Leaf"])
        self.assertEqual(len(filter_cards(rebuilt, req)), 1)

    def test_in_memory_cache_returns_what_was_stored(self):
        cache = CacheService(redis_url="redis://127.0.0.1:1")  # unreachable: forces in-memory
        cache.set("Key", {"cards": [], "total_papers": 0})
        self.assertEqual(cache.get("key"), {"cards": [], "total_papers": 0})


if __name__ == "__main__":
    unittest.main()
