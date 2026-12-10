import React, { useState } from 'react';
import type { PlantCardData } from '../types';
import { ExtractionMeter } from './ExtractionMeter';
import { UNSPECIFIED_PART } from '../constants';

interface PlantCardProps {
  card: PlantCardData;
  onSelect: (card: PlantCardData) => void;
  /** The first sheet carries the guided-tour anchors (ids must be unique). */
  isTourAnchor?: boolean;
  /** English common name from GBIF, shown after the species */
  commonName?: string | null;
}

const COMPOUND_PREVIEW = 6;

export const PlantCard: React.FC<PlantCardProps> = ({ card, onSelect, isTourAnchor = false, commonName }) => {
  const [showAllCompounds, setShowAllCompounds] = useState(false);
  const unspecified = card.plant_part === UNSPECIFIED_PART;

  const compounds = showAllCompounds
    ? card.bioactive_compounds
    : card.bioactive_compounds.slice(0, COMPOUND_PREVIEW);
  const hiddenCompounds = card.bioactive_compounds.length - COMPOUND_PREVIEW;
  const paperWord = card.paper_count === 1 ? 'paper' : 'papers';

  return (
    <article className={`sheet${unspecified ? ' is-unspecified' : ''}`} aria-label={`${card.plant_part} of ${card.plant_name}`}>
      <div className="sheet-head">
        <h3>{card.plant_part}</h3>
        <span className="sheet-count">
          {card.paper_count} {paperWord}
        </span>
      </div>
      <p className="sheet-species">
        <span className="binomial">{card.plant_name}</span>
        {commonName && <span className="common-name">, {commonName}</span>}
      </p>

      <dl className="label-fields">
        <dt>Activities</dt>
        <dd>
          {card.bioactivities.length > 0 ? (
            <ul className="tag-list">
              {card.bioactivities.map((bio) => (
                <li key={bio} className="tag">
                  {bio}
                </li>
              ))}
            </ul>
          ) : (
            <span className="none">None reported</span>
          )}
        </dd>

        <dt>Compounds</dt>
        <dd id={isTourAnchor ? 'tour-results-phytochemistry' : undefined}>
          {card.bioactive_compounds.length > 0 ? (
            <span className="compound-list">
              {compounds.join(', ')}
              {hiddenCompounds > 0 && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="btn-link"
                    aria-expanded={showAllCompounds}
                    onClick={() => setShowAllCompounds((v) => !v)}
                  >
                    {showAllCompounds ? 'Show fewer' : `and ${hiddenCompounds} more`}
                  </button>
                </>
              )}
            </span>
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

      <div className="sheet-foot">
        <ExtractionMeter score={card.confidence_score} id={isTourAnchor ? 'tour-confidence-gauge' : undefined} />
        <button
          id={isTourAnchor ? 'tour-view-papers' : undefined}
          type="button"
          className="btn btn-quiet"
          onClick={() => onSelect(card)}
        >
          Read {card.paper_count} {paperWord}
        </button>
      </div>
    </article>
  );
};
