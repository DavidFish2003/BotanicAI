import { useCallback, useState } from 'react';
import type { TaxonInfo, VernacularName } from '../types';

/*
  Local plant names by region. GBIF tags names by language (ISO 639-3),
  rarely by country, so each region is mapped to the languages spoken there.
*/

export interface Region {
  code: string;
  name: string;
  languages: string[];
}

export const REGIONS: Region[] = [
  { code: 'BD', name: 'Bangladesh', languages: ['ben'] },
  { code: 'BR', name: 'Brazil', languages: ['por'] },
  { code: 'CM', name: 'Cameroon', languages: ['fra', 'ful', 'ewo', 'dua', 'bas'] },
  { code: 'CN', name: 'China', languages: ['zho', 'cmn', 'yue', 'wuu'] },
  { code: 'EG', name: 'Egypt', languages: ['ara', 'arz'] },
  { code: 'ET', name: 'Ethiopia', languages: ['amh', 'orm', 'tir', 'som'] },
  { code: 'FR', name: 'France', languages: ['fra', 'oci', 'bre'] },
  { code: 'DE', name: 'Germany', languages: ['deu'] },
  { code: 'GH', name: 'Ghana', languages: ['aka', 'twi', 'fat', 'ewe', 'gaa', 'dag', 'hau'] },
  { code: 'IN', name: 'India', languages: ['hin', 'san', 'ben', 'tam', 'tel', 'mar', 'guj', 'kan', 'mal', 'pan', 'ori', 'asm', 'urd'] },
  { code: 'ID', name: 'Indonesia', languages: ['ind', 'jav', 'sun', 'min', 'mad', 'bug'] },
  { code: 'IR', name: 'Iran', languages: ['fas', 'pes', 'azb', 'kur'] },
  { code: 'IT', name: 'Italy', languages: ['ita'] },
  { code: 'JP', name: 'Japan', languages: ['jpn'] },
  { code: 'KE', name: 'Kenya', languages: ['swa', 'kik', 'luo', 'kam', 'mas', 'guz', 'luy', 'kln'] },
  { code: 'KR', name: 'South Korea', languages: ['kor'] },
  { code: 'MY', name: 'Malaysia', languages: ['msa', 'zsm', 'ind'] },
  { code: 'MX', name: 'Mexico', languages: ['spa', 'nah', 'yua', 'zap', 'mix'] },
  { code: 'MA', name: 'Morocco', languages: ['ara', 'ary', 'ber', 'zgh', 'tzm', 'fra'] },
  { code: 'NL', name: 'Netherlands', languages: ['nld'] },
  { code: 'NG', name: 'Nigeria', languages: ['yor', 'ibo', 'hau', 'efi', 'ibb', 'tiv', 'ful', 'bin', 'nup', 'ijc', 'kau', 'pcm', 'urh', 'igl'] },
  { code: 'PK', name: 'Pakistan', languages: ['urd', 'pan', 'snd', 'pus', 'bal'] },
  { code: 'PH', name: 'Philippines', languages: ['tgl', 'fil', 'ceb', 'ilo', 'hil', 'war', 'bik'] },
  { code: 'PT', name: 'Portugal', languages: ['por'] },
  { code: 'RU', name: 'Russia', languages: ['rus'] },
  { code: 'SN', name: 'Senegal', languages: ['wol', 'ful', 'srr', 'fra'] },
  { code: 'ZA', name: 'South Africa', languages: ['afr', 'zul', 'xho', 'sot', 'tsn', 'nso', 'ven', 'tso', 'ssw', 'nbl'] },
  { code: 'ES', name: 'Spain', languages: ['spa', 'cat', 'glg', 'eus'] },
  { code: 'LK', name: 'Sri Lanka', languages: ['sin', 'tam'] },
  { code: 'TW', name: 'Taiwan', languages: ['zho', 'cmn', 'nan'] },
  { code: 'TZ', name: 'Tanzania', languages: ['swa', 'suk', 'nym', 'hay', 'chg'] },
  { code: 'TH', name: 'Thailand', languages: ['tha'] },
  { code: 'TR', name: 'Turkey', languages: ['tur', 'kur'] },
  { code: 'UG', name: 'Uganda', languages: ['lug', 'swa', 'ach', 'nyn', 'teo', 'lgg', 'xog', 'laj'] },
  { code: 'GB', name: 'United Kingdom', languages: ['eng', 'cym', 'gla', 'gle'] },
  { code: 'US', name: 'United States', languages: ['eng', 'spa', 'haw', 'nav'] },
  { code: 'VN', name: 'Vietnam', languages: ['vie'] },
  { code: 'ZW', name: 'Zimbabwe', languages: ['sna', 'nde'] },
];

const REGION_BY_CODE = new Map(REGIONS.map((r) => [r.code, r]));

// Time zones are a better clue to where someone is than browser language,
// which is often en-US everywhere.
const TIMEZONE_REGION: Record<string, string> = {
  'Africa/Lagos': 'NG', 'Africa/Accra': 'GH', 'Africa/Nairobi': 'KE', 'Africa/Dar_es_Salaam': 'TZ',
  'Africa/Kampala': 'UG', 'Africa/Johannesburg': 'ZA', 'Africa/Harare': 'ZW', 'Africa/Addis_Ababa': 'ET',
  'Africa/Douala': 'CM', 'Africa/Dakar': 'SN', 'Africa/Cairo': 'EG', 'Africa/Casablanca': 'MA',
  'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Karachi': 'PK', 'Asia/Dhaka': 'BD', 'Asia/Colombo': 'LK',
  'Asia/Shanghai': 'CN', 'Asia/Chongqing': 'CN', 'Asia/Urumqi': 'CN', 'Asia/Taipei': 'TW', 'Asia/Tokyo': 'JP',
  'Asia/Seoul': 'KR', 'Asia/Ho_Chi_Minh': 'VN', 'Asia/Saigon': 'VN', 'Asia/Bangkok': 'TH',
  'Asia/Jakarta': 'ID', 'Asia/Makassar': 'ID', 'Asia/Jayapura': 'ID', 'Asia/Kuala_Lumpur': 'MY',
  'Asia/Manila': 'PH', 'Asia/Tehran': 'IR', 'Europe/Istanbul': 'TR', 'Europe/Moscow': 'RU',
  'America/Sao_Paulo': 'BR', 'America/Mexico_City': 'MX', 'Europe/Lisbon': 'PT', 'Europe/Madrid': 'ES',
  'Europe/Paris': 'FR', 'Europe/Berlin': 'DE', 'Europe/Rome': 'IT', 'Europe/Amsterdam': 'NL',
  'Europe/London': 'GB', 'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US',
  'America/Los_Angeles': 'US', 'America/Phoenix': 'US', 'America/Anchorage': 'US', 'Pacific/Honolulu': 'US',
};

export const ALL_REGIONS = 'ALL';
const STORAGE_KEY = 'botanicai_names_region';

export function detectRegion(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_REGION[tz]) return TIMEZONE_REGION[tz];
  } catch {
    /* ignore */
  }
  for (const tag of navigator.languages ?? []) {
    const region = tag.split('-')[1]?.toUpperCase();
    if (region && REGION_BY_CODE.has(region)) return region;
  }
  return ALL_REGIONS;
}

export function findRegion(code: string): Region | undefined {
  return REGION_BY_CODE.get(code);
}

/** The visitor's chosen region for local names, remembered between visits. */
export function useNamesRegion(): [string, (code: string) => void] {
  const [region, setRegionState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && (saved === ALL_REGIONS || REGION_BY_CODE.has(saved))) return saved;
    } catch {
      /* ignore */
    }
    return detectRegion();
  });
  const setRegion = useCallback((code: string) => {
    setRegionState(code);
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      /* ignore */
    }
  }, []);
  return [region, setRegion];
}

// Fallbacks for languages the browser may not be able to name
const LANGUAGE_NAMES: Record<string, string> = {
  yor: 'Yoruba', ibo: 'Igbo', hau: 'Hausa', efi: 'Efik', ibb: 'Ibibio', tiv: 'Tiv', ful: 'Fula', bin: 'Edo',
  nup: 'Nupe', ijc: 'Izon', kau: 'Kanuri', pcm: 'Nigerian Pidgin', urh: 'Urhobo', igl: 'Igala', twi: 'Twi',
  fat: 'Fante', aka: 'Akan', gaa: 'Ga', dag: 'Dagbani', ewe: 'Ewe', kik: 'Kikuyu', luo: 'Luo', kam: 'Kamba',
  mas: 'Maasai', guz: 'Gusii', luy: 'Luhya', kln: 'Kalenjin', suk: 'Sukuma', lug: 'Luganda', ach: 'Acholi',
  nyn: 'Runyankole', teo: 'Teso', lgg: 'Lugbara', xog: 'Lusoga', laj: 'Lango', sna: 'Shona', nde: 'Ndebele',
  zul: 'Zulu', xho: 'Xhosa', sot: 'Sesotho', tsn: 'Setswana', nso: 'Sepedi', ven: 'Venda', tso: 'Tsonga',
  ssw: 'Swati', nbl: 'Southern Ndebele', wol: 'Wolof', srr: 'Serer', ewo: 'Ewondo', dua: 'Duala', bas: 'Basaa',
  zgh: 'Tamazight', tzm: 'Tamazight', ber: 'Berber', ary: 'Moroccan Arabic', arz: 'Egyptian Arabic',
  san: 'Sanskrit', cmn: 'Mandarin', yue: 'Cantonese', nan: 'Min Nan', zsm: 'Malay', min: 'Minangkabau',
};

let displayNames: Intl.DisplayNames | null = null;
try {
  displayNames = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' });
} catch {
  displayNames = null;
}

export function languageName(code: string | null): string {
  if (!code) return 'Language not recorded';
  if (LANGUAGE_NAMES[code]) return LANGUAGE_NAMES[code];
  try {
    const n = displayNames?.of(code);
    if (n && n.toLowerCase() !== code) return n;
  } catch {
    /* invalid code */
  }
  return code;
}

export interface LanguageGroup {
  language: string | null;
  label: string;
  names: string[];
}

export function groupByLanguage(names: VernacularName[]): LanguageGroup[] {
  const groups = new Map<string, LanguageGroup>();
  for (const n of names) {
    const key = n.language ?? '';
    let g = groups.get(key);
    if (!g) {
      g = { language: n.language, label: languageName(n.language), names: [] };
      groups.set(key, g);
    }
    g.names.push(n.name);
  }
  // English first, unrecorded languages last, the rest alphabetically
  return [...groups.values()].sort((a, b) => {
    const rank = (g: LanguageGroup) => (g.language === 'eng' ? 0 : g.language === null ? 2 : 1);
    return rank(a) - rank(b) || a.label.localeCompare(b.label);
  });
}

export function englishNames(taxon: TaxonInfo): string[] {
  const eng = taxon.vernacular_names.filter((n) => n.language === 'eng').map((n) => n.name);
  // The backend's best English name leads
  if (taxon.common_name) {
    return [taxon.common_name, ...eng.filter((n) => n !== taxon.common_name)];
  }
  return eng;
}

/** Names in the region's own languages (English is shown separately). */
export function localGroups(taxon: TaxonInfo, regionCode: string): LanguageGroup[] {
  const region = findRegion(regionCode);
  if (!region) return [];
  const langs = region.languages.filter((l) => l !== 'eng');
  const groups = groupByLanguage(taxon.vernacular_names.filter((n) => n.language && langs.includes(n.language)));
  return groups.sort((a, b) => langs.indexOf(a.language!) - langs.indexOf(b.language!));
}

export function regionSpeaksEnglishOnly(regionCode: string): boolean {
  const region = findRegion(regionCode);
  return !!region && region.languages[0] === 'eng';
}
