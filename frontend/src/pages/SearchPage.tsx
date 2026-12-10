import React, { useCallback } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useSearch } from '../hooks/useSearch';
import { SearchBar } from '../components/SearchBar';
import { FilterPanel } from '../components/FilterPanel';
import { PlantCard } from '../components/PlantCard';
import { EvidenceMap } from '../components/EvidenceMap';
import { DetailModal } from '../components/DetailModal';
import { SearchResultsTour } from '../components/SearchResultsTour';
import { HowItWorks, Audience, MethodSummary, Faq } from '../components/Landing';
import { SOURCES } from '../constants';
import { PlantNames } from '../components/PlantNames';
import { useNamesRegion } from '../utils/names';

export const SearchPage: React.FC = () => {
  const {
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
  } = useSearch();

  const [namesRegion, setNamesRegion] = useNamesRegion();
  const taxon = searchResponse?.taxon ?? null;

  const closeDrawer = useCallback(() => setSelectedCard(null), [setSelectedCard]);

  const hasResponse = !!searchResponse && !loading;
  const cards = searchResponse?.cards ?? [];
  const hasCards = hasResponse && cards.length > 0;
  const showLanding = !searchResponse && !loading;

  return (
    <>
      <main>
        <section className={`hero${searchResponse || loading ? ' is-compact' : ''}`} aria-label="Search">
          {showLanding && (
            <>
              <h1>See what's been reported in every part of a plant.</h1>
              <p className="hero-lede">
                Search a plant by its scientific or common name. BotanicAI reads the most relevant papers from six open
                literature databases and maps the compounds and activities reported for each part, with every
                finding linked to its source.
              </p>
            </>
          )}
          <SearchBar value={query} onChange={setQuery} onSearch={executeSearch} isLoading={loading} />
        </section>

        {error && (
          <div className="notice" role="alert">
            <AlertCircle size={20} aria-hidden="true" />
            <div>
              <strong>The search didn't complete</strong>
              {error}
            </div>
          </div>
        )}

        {loading && (
          <div className="loading" aria-live="polite">
            <p className="loading-line">
              <Loader2 size={18} className="spin" aria-hidden="true" />
              Searching six databases and reading abstracts. This usually takes 10 to 20 seconds.
            </p>
            <ul className="loading-sources" aria-hidden="true">
              {SOURCES.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        )}

        {hasResponse && cards.length === 0 && (
          <div className="empty-state">
            <h2>
              No papers found for <span className="binomial">{searchResponse.query}</span>
            </h2>
            <p>
              Check the spelling of the scientific name, or search the genus on its own, for example{' '}
              <span className="binomial">Curcuma</span> instead of <span className="binomial">Curcuma longa</span>.
            </p>
          </div>
        )}

        {hasCards && (
          <>
            <div className="results-head">
              <h2>
                <span className="binomial">{cards[0].plant_name}</span>
                {taxon?.authorship && !taxon.is_synonym && <span className="authorship"> {taxon.authorship}</span>}
              </h2>
              <p className="results-meta">
                {searchResponse.total_papers_found} papers mapped into {cards.length}{' '}
                {cards.length === 1 ? 'plant part' : 'plant parts'}
                {searchResponse.cached ? ', from a recent search' : ''}
              </p>
            </div>

            {taxon && <PlantNames taxon={taxon} region={namesRegion} onRegionChange={setNamesRegion} />}

            <EvidenceMap cards={cards} onSelectCard={setSelectedCard} />

            <FilterPanel
              partOptions={partOptions}
              selectedParts={selectedParts}
              onTogglePart={togglePart}
              activityOptions={activityOptions}
              selectedBioactivities={selectedBioactivities}
              onToggleBioactivity={toggleBioactivity}
              minConfidence={minConfidence}
              onConfidenceChange={setMinConfidence}
              onResetFilters={resetFilters}
              shownCount={filteredCards.length}
              totalCount={cards.length}
            />

            {filteredCards.length > 0 ? (
              <div className="sheets">
                {filteredCards.map((card, i) => (
                  <PlantCard
                    key={card.id}
                    card={card}
                    onSelect={setSelectedCard}
                    isTourAnchor={i === 0}
                    commonName={taxon?.common_name}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <h2>No plant parts match these filters</h2>
                <p>Clear a filter to see more of the results for this plant.</p>
                <button type="button" className="btn btn-quiet" onClick={resetFilters}>
                  Clear filters
                </button>
              </div>
            )}
          </>
        )}

        <SearchResultsTour hasResults={hasCards} />

        {showLanding && (
          <>
            <HowItWorks />
            <Audience />
          </>
        )}
        <MethodSummary />
        <Faq />
      </main>

      <DetailModal card={selectedCard} onClose={closeDrawer} taxon={taxon} namesRegion={namesRegion} />
    </>
  );
};
