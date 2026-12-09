import { useState, useCallback, useMemo, useRef } from 'react';
import type { PlantCardData, SearchResponse } from '../types';
import { searchPharmacology } from '../api/client';

export interface FacetOption {
  value: string;
  count: number; // number of papers
}

/** Number of papers in a card that report a given activity. */
export function papersReporting(card: PlantCardData, activity: string): number {
  return card.papers.filter((p) => p.extraction.bioactivity.includes(activity)).length;
}

export function useSearch() {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchResponse, setSearchResponse] = useState<SearchResponse | null>(null);

  const [selectedParts, setSelectedParts] = useState<string[]>([]);
  const [selectedBioactivities, setSelectedBioactivities] = useState<string[]>([]);
  const [minConfidence, setMinConfidence] = useState<number>(0);
  const [selectedCard, setSelectedCard] = useState<PlantCardData | null>(null);

  // Only the latest request may update state; an older, slower one is ignored.
  const requestId = useRef(0);

  const resetFilters = useCallback(() => {
    setSelectedParts([]);
    setSelectedBioactivities([]);
    setMinConfidence(0);
  }, []);

  const executeSearch = useCallback(
    async (searchQuery: string) => {
      const q = searchQuery.trim();
      if (!q) return;

      const id = ++requestId.current;
      setLoading(true);
      setError(null);
      setSelectedCard(null);
      resetFilters();

      try {
        const resp = await searchPharmacology({ query: q, limit: 20 });
        if (id !== requestId.current) return;
        setSearchResponse(resp);
      } catch (err: any) {
        if (id !== requestId.current) return;
        setSearchResponse(null);
        setError(err.message || 'The search failed. Check that the backend is running and try again.');
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [resetFilters]
  );

  const togglePart = useCallback((part: string) => {
    setSelectedParts((prev) => (prev.includes(part) ? prev.filter((p) => p !== part) : [...prev, part]));
  }, []);

  const toggleBioactivity = useCallback((bio: string) => {
    setSelectedBioactivities((prev) => (prev.includes(bio) ? prev.filter((b) => b !== bio) : [...prev, bio]));
  }, []);

  const allCards = useMemo(() => searchResponse?.cards ?? [], [searchResponse]);

  // Facets reflect what this search actually found, with paper counts.
  const partOptions: FacetOption[] = useMemo(
    () => allCards.map((c) => ({ value: c.plant_part, count: c.paper_count })),
    [allCards]
  );

  const activityOptions: FacetOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const card of allCards) {
      for (const item of card.papers) {
        for (const act of item.extraction.bioactivity) {
          counts.set(act, (counts.get(act) ?? 0) + 1);
        }
      }
    }
    return [...counts.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  }, [allCards]);

  const filteredCards = useMemo(
    () =>
      allCards.filter((card) => {
        if (selectedParts.length > 0 && !selectedParts.includes(card.plant_part)) return false;
        if (
          selectedBioactivities.length > 0 &&
          !selectedBioactivities.some((sel) => card.bioactivities.includes(sel))
        ) {
          return false;
        }
        if (minConfidence > 0 && card.confidence_score < minConfidence) return false;
        return true;
      }),
    [allCards, selectedParts, selectedBioactivities, minConfidence]
  );

  return {
    query,
    setQuery,
    loading,
    error,
    searchResponse,
    filteredCards,
    partOptions,
    activityOptions,
    selectedParts,
    selectedBioactivities,
    minConfidence,
    selectedCard,
    setSelectedCard,
    executeSearch,
    togglePart,
    toggleBioactivity,
    setMinConfidence,
    resetFilters,
  };
}
