"""
Plant names from GBIF (Global Biodiversity Information Facility).

For a searched name this finds the accepted scientific name, family and the
vernacular (common and local) names recorded for the species, each tagged
with its language (ISO 639-3, e.g. "eng", "yor", "hin").
"""
import asyncio
import logging
import re
import time
from collections import Counter, OrderedDict
from typing import Dict, List, Optional, Tuple

import httpx

from models import TaxonInfo, VernacularName

logger = logging.getLogger("botanic_ai.taxonomy")

GBIF_API = "https://api.gbif.org/v1"
PLANTAE = "Plantae"
TIMEOUT = httpx.Timeout(12.0, connect=5.0)  # runs alongside a 10-20 s literature search
CACHE_TTL = 7 * 24 * 3600  # names change rarely
CACHE_SIZE = 500

_cache: "OrderedDict[str, Tuple[float, Optional[TaxonInfo]]]" = OrderedDict()

# Characters that show a name was stored with broken encoding
_BROKEN = re.compile(r"[�\ud800-\udfff]|Ã.|â€")


def _cache_get(key: str) -> Tuple[bool, Optional[TaxonInfo]]:
    hit = _cache.get(key)
    if hit and hit[0] > time.time():
        _cache.move_to_end(key)
        return True, hit[1]
    return False, None


def _cache_set(key: str, value: Optional[TaxonInfo]) -> None:
    # Failed lookups are kept briefly so a GBIF outage is retried soon
    ttl = CACHE_TTL if value is not None else 60
    _cache[key] = (time.time() + ttl, value)
    _cache.move_to_end(key)
    while len(_cache) > CACHE_SIZE:
        _cache.popitem(last=False)


def _display_form(variants: List[str]) -> str:
    """Pick how to write a name seen in several spellings of case."""
    # Prefer a variant that has some capital letters but isn't all caps
    mixed = [v for v in variants if v != v.lower() and v != v.upper()]
    pool = mixed or variants
    best = Counter(pool).most_common(1)[0][0]
    return best[:1].upper() + best[1:] if best == best.lower() and best.isascii() else best


def clean_vernacular_names(
    records: List[dict], scientific_names: List[str]
) -> Tuple[Optional[str], List[VernacularName]]:
    """
    Deduplicates GBIF vernacular records and picks the English common name.
    Returns (common_name, names) with names sorted by language, then by how
    many sources report them.
    """
    sci = {s.strip().lower() for s in scientific_names if s}
    groups: Dict[Tuple[str, Optional[str]], dict] = {}

    for rec in records:
        raw = (rec.get("vernacularName") or "").strip()
        name = re.sub(r"\s+", " ", raw)
        if not name or len(name) > 80 or _BROKEN.search(name):
            continue
        if name.lower() in sci:
            continue
        lang = (rec.get("language") or "").strip().lower() or None
        # "Bitter-tea", "Bitter tea" and "bittertea" are the same name
        key = (re.sub(r"[\s\-]+", "", name.casefold()), lang)
        g = groups.setdefault(key, {"variants": [], "count": 0, "preferred": False})
        g["variants"].append(name)
        g["count"] += 1
        g["preferred"] = g["preferred"] or bool(rec.get("preferred"))

    names: List[Tuple[int, VernacularName, bool]] = []
    for (_, lang), g in groups.items():
        names.append((g["count"], VernacularName(name=_display_form(g["variants"]), language=lang), g["preferred"]))

    english = [n for n in names if n[1].language == "eng"]
    common_name = None
    if english:
        english.sort(key=lambda n: (not n[2], -n[0], len(n[1].name)))
        common_name = english[0][1].name

    names.sort(key=lambda n: (n[1].language or "~", -n[0], n[1].name.casefold()))
    return common_name, [n[1] for n in names]


async def _get_json(client: httpx.AsyncClient, path: str, params: Optional[dict] = None):
    # GBIF is usually quick but has occasional slow or failed responses: retry once
    for attempt in (1, 2):
        try:
            resp = await client.get(f"{GBIF_API}{path}", params=params)
            if resp.status_code >= 500 and attempt == 1:
                continue
            resp.raise_for_status()
            return resp.json()
        except httpx.TransportError:
            if attempt == 2:
                raise


async def lookup_taxon(query: str) -> Optional[TaxonInfo]:
    """Returns names for a plant, or None if GBIF has no confident match."""
    q = re.sub(r"\s+", " ", query).strip()
    if len(q) < 3:
        return None
    key = q.lower()
    found, cached = _cache_get(key)
    if found:
        return cached

    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            match = await _get_json(client, "/species/match", {"name": q, "kingdom": PLANTAE})
            if (
                match.get("matchType") in (None, "NONE", "HIGHERRANK")
                or match.get("kingdom") != PLANTAE
                or (match.get("confidence") or 0) < 80
            ):
                _cache_set(key, None)
                return None

            accepted_key = match.get("acceptedUsageKey") or match.get("usageKey")
            usage_key = match.get("usageKey")
            calls = [
                _get_json(client, f"/species/{accepted_key}"),
                _get_json(client, f"/species/{accepted_key}/vernacularNames", {"limit": 1000}),
            ]
            # Names are often recorded under the synonym that was searched
            if usage_key and usage_key != accepted_key:
                calls.append(_get_json(client, f"/species/{usage_key}/vernacularNames", {"limit": 1000}))
            species, *vernacular_pages = await asyncio.gather(*calls)
    except Exception as e:
        logger.warning("GBIF lookup failed for %r: %s %s", q, type(e).__name__, e)
        _cache_set(key, None)
        return None

    accepted = species.get("canonicalName") or match.get("canonicalName") or q
    matched = match.get("canonicalName") or q
    is_synonym = match.get("status") not in (None, "ACCEPTED", "DOUBTFUL") and matched.lower() != accepted.lower()

    common_name, names = clean_vernacular_names(
        [r for page in vernacular_pages for r in page.get("results", [])], [accepted, matched, q]
    )

    info = TaxonInfo(
        matched_name=matched,
        accepted_name=accepted,
        authorship=(species.get("authorship") or "").strip() or None,
        family=species.get("family") or match.get("family"),
        rank=(species.get("rank") or match.get("rank") or "").lower() or None,
        is_synonym=is_synonym,
        common_name=common_name,
        vernacular_names=names,
        gbif_key=accepted_key,
        gbif_url=f"https://www.gbif.org/species/{accepted_key}",
    )
    _cache_set(key, info)
    return info
