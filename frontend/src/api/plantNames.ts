/*
  Plant name suggestions for the search box, fetched straight from the
  browser (both services allow it), so autocomplete works even while the
  BotanicAI backend is waking up.

  - Scientific names: GBIF's name suggest service, limited to plants.
  - Common and local names ("turmeric", "bitter leaf", "ewuro"): Wikidata
    and GBIF together. Wikidata links a plant's names in many languages to
    the scientific name most of the literature uses, and lists well-known
    plants first; it is limited to vascular plants (items with a Plants of
    the World Online ID). GBIF records more common names, often under a newer
    accepted name, so the two are linked through Wikidata's GBIF ID (P846)
    and GBIF's synonym lists. A plant ranks by its best name match in either.
*/

const GBIF_API = 'https://api.gbif.org/v1';
const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
const PLANTAE_KEY = 6;
const BACKBONE = 'd7dddbf4-2cf0-4f39-9b2a-bb099caae36c';
const RANKS = new Set(['SPECIES', 'GENUS', 'SUBSPECIES', 'VARIETY']);
// Wikidata taxon ranks (P105)
const WD_RANK: Record<string, string> = { Q7432: 'species', Q34740: 'genus', Q68947: 'subspecies', Q767728: 'variety' };
const NO_MATCH = 3;

export interface NameSuggestion {
  /** Scientific name to search for */
  scientificName: string;
  rank: string;
  family: string | null;
  /** Accepted name, when scientificName is a synonym */
  acceptedName: string | null;
  /** Common or local name the typed text matched, for common-name suggestions */
  matchedCommonName: string | null;
}

/** Lower case, no accents, spaces or hyphens: "Bitter-leaf" == "bitter leaf", "Ewúro" == "ewuro". */
export const normName = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\s\-‐'’.]+/g, '');

/** 0 = exact match, 1 = starts with, 2 = contains, 3 = no match */
export function matchTier(name: string, q: string): number {
  const n = normName(name);
  const t = normName(q);
  if (!t) return NO_MATCH;
  if (n === t) return 0;
  if (n.startsWith(t)) return 1;
  if (n.includes(t)) return 2;
  return NO_MATCH;
}

/** The candidate name that best matches the typed text. */
function bestMatch(names: string[], q: string): { name: string | null; tier: number } {
  let name: string | null = null;
  let tier = NO_MATCH;
  for (const n of names) {
    const t = matchTier(n, q);
    // Prefer the shorter name on a tie: "Neem" over "Neem tree"
    if (t < tier || (t === tier && t < NO_MATCH && name && n.length < name.length)) {
      tier = t;
      name = n;
    }
  }
  return { name, tier };
}

const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const isBroken = (s: string) => /[�\ud800-\udfff]/.test(s);

async function getJson<T>(url: string, signal: AbortSignal): Promise<T | null> {
  const res = await fetch(url, { signal });
  return res.ok ? ((await res.json()) as T) : null;
}

/** Turn a failed lookup into an empty one, unless the whole request was cancelled. */
function soft<T>(p: Promise<T[]>, signal: AbortSignal): Promise<T[]> {
  return p.catch((e) => {
    if (signal.aborted) throw e;
    return [] as T[];
  });
}

// ------------------------------------------------------------ GBIF

interface GbifTaxon {
  key?: number;
  canonicalName?: string;
  rank?: string;
  family?: string;
  status?: string;
  taxonomicStatus?: string;
  synonym?: boolean;
  species?: string;
  genus?: string;
  kingdom?: string;
  vernacularNames?: { vernacularName: string; language?: string }[];
}

function acceptedOf(t: GbifTaxon): string | null {
  const status = t.status ?? t.taxonomicStatus ?? '';
  if (!t.synonym && !status.includes('SYNONYM')) return null;
  const accepted = t.rank === 'GENUS' ? t.genus : t.species;
  return accepted && accepted !== t.canonicalName ? accepted : null;
}

async function scientificSuggestions(q: string, signal: AbortSignal): Promise<NameSuggestion[]> {
  const url = `${GBIF_API}/species/suggest?q=${encodeURIComponent(q)}&higherTaxonKey=${PLANTAE_KEY}&limit=20`;
  const data = await getJson<GbifTaxon[]>(url, signal);
  return (data ?? [])
    .filter((t) => t.canonicalName && t.rank && RANKS.has(t.rank) && t.kingdom === 'Plantae')
    .map((t) => ({
      scientificName: t.canonicalName!,
      rank: t.rank!.toLowerCase(),
      family: t.family ?? null,
      acceptedName: acceptedOf(t),
      matchedCommonName: null,
    }))
    .sort((a, b) => Number(!!a.acceptedName) - Number(!!b.acceptedName));
}

interface GbifCommonHit {
  key: number;
  scientificName: string;
  family: string | null;
  name: string;
  tier: number;
  /** This taxon's key and its synonyms' keys, for linking to Wikidata */
  keys: Set<number>;
}

async function gbifCommonNameHits(q: string, signal: AbortSignal): Promise<GbifCommonHit[]> {
  const url =
    `${GBIF_API}/species/search?q=${encodeURIComponent(q)}&qField=VERNACULAR&higherTaxonKey=${PLANTAE_KEY}` +
    `&datasetKey=${BACKBONE}&rank=SPECIES&status=ACCEPTED&limit=10`;
  const data = await getJson<{ results: GbifTaxon[] }>(url, signal);
  const hits: GbifCommonHit[] = [];
  for (const t of data?.results ?? []) {
    if (!t.canonicalName || !t.key) continue;
    const names = (t.vernacularNames ?? []).map((v) => v.vernacularName).filter((v) => v && !isBroken(v));
    const { name, tier } = bestMatch(names, q);
    if (!name || tier === NO_MATCH) continue;
    hits.push({ key: t.key, scientificName: t.canonicalName, family: t.family ?? null, name, tier, keys: new Set([t.key]) });
  }
  hits.sort((a, b) => a.tier - b.tier);

  // Synonym keys of the closest matches, so Wikidata items filed under an
  // older name (Vernonia amygdalina for Gymnanthemum amygdalinum) still link up
  await Promise.all(
    hits
      .filter((h) => h.tier <= 1)
      .slice(0, 4)
      .map(async (h) => {
        const syn = await getJson<{ results: { key: number }[] }>(
          `${GBIF_API}/species/${h.key}/synonyms?limit=100`,
          signal
        ).catch(() => null);
        for (const s of syn?.results ?? []) h.keys.add(s.key);
      })
  );
  return hits;
}

// -------------------------------------------------------- Wikidata

interface WdEntity {
  labels?: Record<string, { value: string }>;
  aliases?: Record<string, { value: string }[]>;
  claims?: Record<string, { mainsnak?: { datavalue?: { value: any } } }[]>;
}

interface WdHit {
  scientificName: string;
  rank: string;
  names: string[];
  gbifKeys: number[];
}

async function wikidataHits(q: string, signal: AbortSignal): Promise<WdHit[]> {
  const search = new URLSearchParams({
    action: 'query',
    list: 'search',
    // P5037 = Plants of the World Online ID: vascular plants only
    srsearch: `${q} haswbstatement:P5037`,
    srlimit: '8',
    srprop: '',
    format: 'json',
    origin: '*',
  });
  const found = await getJson<{ query?: { search?: { title: string }[] } }>(`${WIKIDATA_API}?${search}`, signal);
  const ids = (found?.query?.search ?? []).map((h) => h.title);
  if (!ids.length) return [];

  const get = new URLSearchParams({
    action: 'wbgetentities',
    ids: ids.join('|'),
    props: 'claims|labels|aliases',
    format: 'json',
    origin: '*',
  });
  const data = await getJson<{ entities?: Record<string, WdEntity> }>(`${WIKIDATA_API}?${get}`, signal);
  const entities = data?.entities ?? {};

  const hits: WdHit[] = [];
  for (const id of ids) {
    const e = entities[id];
    const sci: string | undefined = e?.claims?.P225?.[0]?.mainsnak?.datavalue?.value;
    if (!sci) continue;
    const rankId: string | undefined = e.claims?.P105?.[0]?.mainsnak?.datavalue?.value?.id;
    const rank = rankId ? WD_RANK[rankId] : 'species';
    if (!rank) continue; // families, cultivar groups and the like
    const names = [
      ...Object.values(e.labels ?? {}).map((l) => l.value),
      ...Object.values(e.aliases ?? {}).flatMap((list) => list.map((a) => a.value)),
    ].filter((n) => n && !isBroken(n) && n.toLowerCase() !== sci.toLowerCase());
    const gbifKeys = (e.claims?.P846 ?? [])
      .map((c) => Number(c.mainsnak?.datavalue?.value))
      .filter((k) => Number.isFinite(k));
    hits.push({ scientificName: sci, rank, names: [...new Set(names)], gbifKeys });
  }
  return hits;
}

// ----------------------------------------------- common names, merged

interface Ranked {
  s: NameSuggestion;
  tier: number;
  /** 0 = in Wikidata (well-known), 1 = GBIF only */
  source: number;
  order: number;
}

const RANK_ORDER: Record<string, number> = { species: 0, subspecies: 1, variety: 1, genus: 2 };

export interface CommonNameResult {
  suggestions: NameSuggestion[];
  /** Best tier among the suggestions (0 = some plant is called exactly this) */
  bestTier: number;
}

async function commonNameSuggestions(q: string, signal: AbortSignal): Promise<CommonNameResult> {
  const [wd, gbif] = await Promise.all([soft(wikidataHits(q, signal), signal), soft(gbifCommonNameHits(q, signal), signal)]);

  const ranked: Ranked[] = [];
  const linkedGbif = new Set<GbifCommonHit>();

  wd.forEach((w, i) => {
    const own = bestMatch(w.names, q);
    // The same plant in GBIF, possibly under a newer accepted name
    const twin = gbif.find(
      (g) => w.gbifKeys.some((k) => g.keys.has(k)) || g.scientificName.toLowerCase() === w.scientificName.toLowerCase()
    );
    if (twin) linkedGbif.add(twin);
    const useTwin = twin && twin.tier < own.tier;
    const tier = useTwin ? twin.tier : own.tier;
    const label = useTwin ? twin.name : own.name;
    ranked.push({
      s: {
        scientificName: w.scientificName,
        rank: w.rank,
        family: twin?.family ?? null,
        acceptedName: null,
        matchedCommonName: label && tier < NO_MATCH ? capitalize(label) : null,
      },
      tier,
      source: 0,
      order: i,
    });
  });

  gbif.forEach((g, i) => {
    if (linkedGbif.has(g)) return;
    ranked.push({
      s: { scientificName: g.scientificName, rank: 'species', family: g.family, acceptedName: null, matchedCommonName: capitalize(g.name) },
      tier: g.tier,
      source: 1,
      order: i,
    });
  });

  ranked.sort(
    (a, b) =>
      a.tier - b.tier ||
      a.source - b.source ||
      (RANK_ORDER[a.s.rank] ?? 1) - (RANK_ORDER[b.s.rank] ?? 1) ||
      a.order - b.order
  );
  // Loose search hits that match none of the plant's names come last, and only from Wikidata
  const useful = ranked.filter((r) => r.tier < NO_MATCH || r.source === 0);
  return { suggestions: useful.map((r) => r.s), bestTier: useful[0]?.tier ?? NO_MATCH };
}

// ---------------------------------------------------------- public

const cache = new Map<string, NameSuggestion[]>();

/**
 * Up to `limit` suggestions. If some plant is commonly called exactly what was
 * typed ("moringa", "neem"), or nothing scientific starts with it, the
 * common-name matches lead, labelled with the name they matched. Otherwise
 * scientific names that start with the typed text lead.
 */
export async function suggestPlantNames(
  query: string,
  signal: AbortSignal,
  limit = 8,
  /** Called with scientific matches as soon as they arrive, before common names (about a second later) */
  onEarly?: (early: NameSuggestion[]) => void
): Promise<NameSuggestion[]> {
  const q = query.trim().replace(/\s+/g, ' ');
  if (q.length < 2) return [];
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;

  const sciPromise = soft(scientificSuggestions(q, signal), signal);
  if (onEarly) {
    sciPromise
      .then((sci) => {
        if (signal.aborted || !sci.length) return;
        const k = (s: NameSuggestion) => s.scientificName.toLowerCase().startsWith(key);
        onEarly([...sci.filter(k), ...sci.filter((s) => !k(s))].slice(0, limit));
      })
      .catch(() => {});
  }
  const [sci, common] = await Promise.all([
    sciPromise,
    q.length >= 3
      ? commonNameSuggestions(q, signal).catch((e): CommonNameResult => {
          if (signal.aborted) throw e;
          return { suggestions: [], bestTier: NO_MATCH };
        })
      : Promise.resolve<CommonNameResult>({ suggestions: [], bestTier: NO_MATCH }),
  ]);

  const strongSci = sci.filter((s) => s.scientificName.toLowerCase().startsWith(key));
  const weakSci = sci.filter((s) => !strongSci.includes(s));
  const commonLeads = common.bestTier === 0 || strongSci.length === 0;
  const ordered = commonLeads
    ? [...common.suggestions, ...strongSci, ...weakSci]
    : [...strongSci.slice(0, limit - Math.min(common.suggestions.length, 3)), ...common.suggestions, ...weakSci];

  const seen = new Set<string>();
  const result = ordered
    .filter((s) => {
      const k = s.scientificName.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, limit);

  cache.set(key, result);
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  return result;
}
