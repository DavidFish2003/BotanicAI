import React from 'react';
import type { FacetOption } from '../hooks/useSearch';

interface FilterPanelProps {
  partOptions: FacetOption[];
  selectedParts: string[];
  onTogglePart: (part: string) => void;
  activityOptions: FacetOption[];
  selectedBioactivities: string[];
  onToggleBioactivity: (bio: string) => void;
  minConfidence: number;
  onConfidenceChange: (val: number) => void;
  onResetFilters: () => void;
  shownCount: number;
  totalCount: number;
}

const CONFIDENCE_LEVELS = [
  { value: 0, label: 'Any' },
  { value: 0.6, label: 'Partial or better (60%+)' },
  { value: 0.8, label: 'Complete only (80%+)' },
];

export const FilterPanel: React.FC<FilterPanelProps> = ({
  partOptions,
  selectedParts,
  onTogglePart,
  activityOptions,
  selectedBioactivities,
  onToggleBioactivity,
  minConfidence,
  onConfidenceChange,
  onResetFilters,
  shownCount,
  totalCount,
}) => {
  const hasActiveFilters = selectedParts.length > 0 || selectedBioactivities.length > 0 || minConfidence > 0;

  return (
    <section id="tour-morphology-filter" className="filters" aria-label="Filter results">
      <div className="filter-row">
        <span>Plant part</span>
        <div className="filter-chips">
          {partOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className="filter-chip"
              aria-pressed={selectedParts.includes(opt.value)}
              onClick={() => onTogglePart(opt.value)}
            >
              {opt.value}
              <span className="count">{opt.count}</span>
            </button>
          ))}
        </div>
      </div>

      {activityOptions.length > 0 && (
        <div className="filter-row">
          <span>Activity</span>
          <div className="filter-chips">
            {activityOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className="filter-chip"
                aria-pressed={selectedBioactivities.includes(opt.value)}
                onClick={() => onToggleBioactivity(opt.value)}
              >
                {opt.value}
                <span className="count">{opt.count}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="filter-row">
        <label htmlFor="extraction-filter">Extraction</label>
        <div className="filter-summary">
          <select
            id="extraction-filter"
            className="filter-select"
            value={minConfidence}
            onChange={(e) => onConfidenceChange(parseFloat(e.target.value))}
          >
            {CONFIDENCE_LEVELS.map((lvl) => (
              <option key={lvl.value} value={lvl.value}>
                {lvl.label}
              </option>
            ))}
          </select>
          <span aria-live="polite">
            Showing {shownCount} of {totalCount} {totalCount === 1 ? 'part' : 'parts'}
          </span>
          {hasActiveFilters && (
            <button type="button" className="btn-link" onClick={onResetFilters}>
              Clear filters
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
