import React, { useEffect, useMemo, useRef, useState } from 'react';
import { cleanMarkup } from '../utils/text';
import type { TaxonInfo, PlantCardData } from '../types';
import { SourceBadge } from './SourceBadge';
import { ExtractionMeter } from './ExtractionMeter';
import { generatePlantReportPDF } from '../utils/pdfGenerator';
import { X, Download, Loader2, Flag } from 'lucide-react';
import { paperErrorReportUrl } from '../utils/feedback';

interface DetailModalProps {
  card: PlantCardData | null;
  onClose: () => void;
  /** Names from GBIF, shown in the header and the PDF */
  taxon?: TaxonInfo | null;
  namesRegion?: string;
}

type SortOrder = 'latest' | 'earliest';

/** Side sheet listing the papers behind one plant part. */
export const DetailModal: React.FC<DetailModalProps> = ({ card, onClose, taxon = null, namesRegion }) => {
  const [sortOrder, setSortOrder] = useState<SortOrder>('latest');
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  // Escape closes; Tab stays inside the sheet; page behind doesn't scroll.
  useEffect(() => {
    if (!card) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    document.body.classList.add('drawer-open');
    closeRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !drawerRef.current) return;
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), summary, select, input, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.classList.remove('drawer-open');
      previouslyFocused?.focus?.();
    };
  }, [card, onClose]);

  useEffect(() => {
    setPdfError(null);
  }, [card]);

  const sortedPapers = useMemo(() => {
    if (!card?.papers) return [];
    const missing = sortOrder === 'latest' ? -Infinity : Infinity;
    return [...card.papers].sort((a, b) => {
      const ya = a.paper.year || missing;
      const yb = b.paper.year || missing;
      return sortOrder === 'latest' ? yb - ya : ya - yb;
    });
  }, [card?.papers, sortOrder]);

  if (!card) return null;

  const preprintCount = card.papers.filter((p) => !p.paper.is_peer_reviewed).length;
  const peerReviewedCount = card.papers.length - preprintCount;
  const details = card.compound_details ?? [];

  const handleDownload = async () => {
    setPdfError(null);
    setIsGeneratingPDF(true);
    try {
      await generatePlantReportPDF(card, taxon, namesRegion);
    } catch {
      setPdfError('The PDF could not be created because the PDF library did not load. Check your connection and try again.');
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div
        ref={drawerRef}
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="drawer-head">
          <div>
            <h2 id="drawer-title">{card.plant_part}</h2>
            <div className="drawer-species">
              <span className="binomial">{card.plant_name}</span>
              {taxon?.common_name && <span className="common-name">, {taxon.common_name}</span>}
            </div>
            <p className="drawer-sub">
              {card.paper_count} {card.paper_count === 1 ? 'publication' : 'publications'}
              {preprintCount > 0 && `: ${peerReviewedCount} peer-reviewed, ${preprintCount} ${preprintCount === 1 ? 'preprint' : 'preprints'}`}
            </p>
            <div style={{ marginTop: '0.5rem' }}>
              <ExtractionMeter score={card.confidence_score} />
            </div>
          </div>
          <div className="drawer-actions">
            <button type="button" className="btn btn-quiet" onClick={handleDownload} disabled={isGeneratingPDF}>
              {isGeneratingPDF ? (
                <Loader2 size={15} className="spin" aria-hidden="true" />
              ) : (
                <Download size={15} aria-hidden="true" />
              )}
              {isGeneratingPDF ? 'Creating PDF…' : 'Download PDF'}
            </button>
            <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="drawer-body">
          {pdfError && (
            <div className="notice" role="alert" style={{ margin: 0 }}>
              <div>{pdfError}</div>
            </div>
          )}

          <section className="drawer-section">
            <h3>Summary</h3>
            <dl className="label-fields">
              <dt>Activities</dt>
              <dd>
                {card.bioactivities.length > 0 ? (
                  <ul className="tag-list">
                    {card.bioactivities.map((b) => (
                      <li key={b} className="tag">
                        {b}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="none">None reported</span>
                )}
              </dd>
              <dt>Compounds</dt>
              <dd className="compound-list">
                {card.bioactive_compounds.length > 0 ? (
                  card.bioactive_compounds.join(', ')
                ) : (
                  <span className="none">None named</span>
                )}
              </dd>
              {card.extract_types.length > 0 && (
                <>
                  <dt>Extracts</dt>
                  <dd>{card.extract_types.join(', ')}</dd>
                </>
              )}
              {card.primary_mechanisms.length > 0 && (
                <>
                  <dt>Mechanisms</dt>
                  <dd>{card.primary_mechanisms.join('; ')}</dd>
                </>
              )}
            </dl>
          </section>

          {details.length > 0 && (
            <section className="drawer-section">
              <h3>Molecules from PubChem</h3>
              <div className="molecules">
                {details.map((cd) => (
                  <div key={cd.name} className="molecule">
                    {cd.image_url && <img src={cd.image_url} alt={`2D structure of ${cd.name}`} loading="lazy" />}
                    <div style={{ minWidth: 0 }}>
                      <div className="molecule-name">{cd.name}</div>
                      {cd.molecular_formula && (
                        <div className="molecule-meta">
                          {cd.molecular_formula}
                          {cd.molecular_weight ? `, ${cd.molecular_weight} g/mol` : ''}
                        </div>
                      )}
                      {cd.pubchem_url && (
                        <a className="molecule-meta" href={cd.pubchem_url} target="_blank" rel="noopener noreferrer">
                          PubChem CID {cd.cid}
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="drawer-section">
            <div className="section-head">
              <h3>Papers</h3>
              <div className="segmented" role="group" aria-label="Sort papers by year">
                <button type="button" aria-pressed={sortOrder === 'latest'} onClick={() => setSortOrder('latest')}>
                  Newest first
                </button>
                <button type="button" aria-pressed={sortOrder === 'earliest'} onClick={() => setSortOrder('earliest')}>
                  Oldest first
                </button>
              </div>
            </div>

            <ol className="papers">
              {sortedPapers.map((item, idx) => {
                const { paper, extraction } = item;
                const href = paper.url || (paper.doi ? `https://doi.org/${paper.doi}` : null);
                return (
                  <li key={paper.id || idx} className="paper">
                    <SourceBadge
                      source={paper.source}
                      doi={paper.doi}
                      url={paper.url}
                      isPeerReviewed={paper.is_peer_reviewed}
                      year={paper.year}
                    />
                    <h4 className="paper-title">
                      {href ? (
                        <a href={href} target="_blank" rel="noopener noreferrer">
                          {cleanMarkup(paper.title)}
                        </a>
                      ) : (
                        cleanMarkup(paper.title)
                      )}
                    </h4>
                    {(paper.journal || (paper.authors && paper.authors.length > 0)) && (
                      <p className="paper-byline">
                        {paper.authors && paper.authors.length > 0 && <>{paper.authors.join(', ')}. </>}
                        {paper.journal && <span className="journal">{cleanMarkup(paper.journal)}</span>}
                      </p>
                    )}
                    {(extraction.bioactivity.length > 0 || extraction.extract_type) && (
                      <div className="paper-findings">
                        {extraction.extract_type && <span className="tag">{extraction.extract_type}</span>}
                        {extraction.bioactivity.map((b) => (
                          <span key={b} className="tag">
                            {b}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="paper-actions">
                      {paper.abstract && (
                        <details>
                          <summary>Abstract</summary>
                          <p>{cleanMarkup(paper.abstract)}</p>
                        </details>
                      )}
                      <a
                        className="flag-link"
                        href={paperErrorReportUrl(card, item)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Opens a pre-filled report on GitHub (needs a free GitHub account)"
                      >
                        <Flag size={12} aria-hidden="true" />
                        Flag an error
                        <span className="visually-hidden"> in how this paper was read (opens GitHub in a new tab)</span>
                      </a>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
};
