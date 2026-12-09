import React, { useMemo, useState } from 'react';
import type { PlantCardData } from '../types';
import { papersReporting } from '../hooks/useSearch';
import { UNSPECIFIED_PART } from '../constants';

interface EvidenceMapProps {
  cards: PlantCardData[];
  onSelectCard: (card: PlantCardData) => void;
}

const MAX_DOT = 22; // px diameter for the largest count
const MIN_DOT = 7;

/**
 * Matrix of plant parts (rows) against reported activities (columns).
 * Dot area is proportional to the number of papers; an empty cell is a gap
 * in the papers mapped for this search.
 */
export const EvidenceMap: React.FC<EvidenceMapProps> = ({ cards, onSelectCard }) => {
  const [hoverCol, setHoverCol] = useState<string | null>(null);

  const { activities, matrix, max } = useMemo(() => {
    const totals = new Map<string, number>();
    const m = new Map<string, Map<string, number>>();
    let maxCount = 1;

    for (const card of cards) {
      const row = new Map<string, number>();
      for (const act of card.bioactivities) {
        const n = papersReporting(card, act);
        if (n === 0) continue;
        row.set(act, n);
        totals.set(act, (totals.get(act) ?? 0) + n);
        maxCount = Math.max(maxCount, n);
      }
      m.set(card.id, row);
    }

    const cols = [...totals.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name]) => name);

    return { activities: cols, matrix: m, max: maxCount };
  }, [cards]);

  if (cards.length === 0) return null;

  const dotSize = (n: number) =>
    Math.round(MIN_DOT + (MAX_DOT - MIN_DOT) * Math.sqrt((n - 1) / Math.max(max - 1, 1)));

  return (
    <section id="tour-evidence-map" className="evidence-map" aria-labelledby="evidence-map-title">
      <div className="evidence-map-head">
        <div>
          <h3 id="evidence-map-title">Evidence map</h3>
          <p>
            Each dot is the number of mapped papers reporting an activity for that part. Select a part
            or a dot to read the papers.
          </p>
        </div>
        <div className="map-legend" aria-hidden="true">
          <span>
            <i className="map-dot" style={{ width: MIN_DOT, height: MIN_DOT, animation: 'none' }} />1 paper
          </span>
          {max > 1 && (
            <span>
              <i className="map-dot" style={{ width: MAX_DOT, height: MAX_DOT, animation: 'none' }} />
              {max} papers
            </span>
          )}
          <span>
            <i className="map-gap" />
            none found
          </span>
        </div>
      </div>

      {activities.length === 0 ? (
        <p className="map-footnote">
          No pharmacological activities were reported in the abstracts mapped for this search.
        </p>
      ) : (
        <div className="map-scroll">
          <table className="map-table">
            <thead>
              <tr>
                <td />
                {activities.map((act) => (
                  <th
                    key={act}
                    scope="col"
                    className={`map-col-head${hoverCol === act ? ' is-active' : ''}`}
                  >
                    <div>
                      <span title={act}>{act}</span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cards.map((card, rowIdx) => {
                const row = matrix.get(card.id) ?? new Map<string, number>();
                const unspecified = card.plant_part === UNSPECIFIED_PART;
                return (
                  <tr key={card.id} className={`map-row${unspecified ? ' is-unspecified' : ''}`}>
                    <th scope="row" className="map-row-head">
                      <button type="button" onClick={() => onSelectCard(card)}>
                        <span className="part-name">{card.plant_part}</span>
                        <span className="part-count">
                          {card.paper_count} {card.paper_count === 1 ? 'paper' : 'papers'}
                        </span>
                      </button>
                    </th>
                    {activities.map((act, colIdx) => {
                      const n = row.get(act) ?? 0;
                      const size = n > 0 ? dotSize(n) : 0;
                      return (
                        <td
                          key={act}
                          className={`map-cell${hoverCol === act ? ' is-col-active' : ''}`}
                          onMouseEnter={() => setHoverCol(act)}
                          onMouseLeave={() => setHoverCol(null)}
                        >
                          {n > 0 ? (
                            <button
                              type="button"
                              onClick={() => onSelectCard(card)}
                              aria-label={`${card.plant_part}: ${n} ${n === 1 ? 'paper reports' : 'papers report'} ${act}`}
                              title={`${card.plant_part}: ${n} ${n === 1 ? 'paper reports' : 'papers report'} ${act}`}
                            >
                              <i
                                className="map-dot"
                                style={{
                                  width: size,
                                  height: size,
                                  animationDelay: `${(rowIdx * 3 + colIdx) * 18}ms`,
                                }}
                              />
                            </button>
                          ) : (
                            <i
                              className="map-gap"
                              title={`${card.plant_part}: no mapped paper reports ${act}`}
                            />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="map-footnote">
        An empty cell means no mapped paper reported it, not that it has never been studied. Each
        search maps up to about two dozen of the most relevant papers.
      </p>
    </section>
  );
};
