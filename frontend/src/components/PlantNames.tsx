import React, { useId, useMemo, useState } from 'react';
import type { TaxonInfo } from '../types';
import {
  ALL_REGIONS,
  REGIONS,
  englishNames,
  findRegion,
  groupByLanguage,
  localGroups,
  regionSpeaksEnglishOnly,
} from '../utils/names';

const ENGLISH_PREVIEW = 4;

interface PlantNamesProps {
  taxon: TaxonInfo;
  region: string;
  onRegionChange: (code: string) => void;
}

export const PlantNames: React.FC<PlantNamesProps> = ({ taxon, region, onRegionChange }) => {
  const selectId = useId();
  const [showAllEnglish, setShowAllEnglish] = useState(false);

  const english = useMemo(() => englishNames(taxon), [taxon]);
  const local = useMemo(() => localGroups(taxon, region), [taxon, region]);
  const allGroups = useMemo(() => groupByLanguage(taxon.vernacular_names), [taxon]);
  const languageCount = allGroups.filter((g) => g.language).length;
  const regionName = findRegion(region)?.name;

  const shownEnglish = showAllEnglish ? english : english.slice(0, ENGLISH_PREVIEW);
  const hiddenEnglish = english.length - ENGLISH_PREVIEW;

  return (
    <section className="plant-names" aria-label="Plant names">
      <dl className="label-fields names-fields">
        <dt>Common names</dt>
        <dd>
          {english.length > 0 ? (
            <>
              {shownEnglish.join(', ')}
              {!showAllEnglish && hiddenEnglish > 0 && (
                <>
                  {' '}
                  <button type="button" className="btn-link" onClick={() => setShowAllEnglish(true)}>
                    {hiddenEnglish} more
                  </button>
                </>
              )}
            </>
          ) : (
            <span className="none">No English name recorded</span>
          )}
        </dd>

        {taxon.family && (
          <>
            <dt>Family</dt>
            <dd>{taxon.family}</dd>
          </>
        )}

        {taxon.is_synonym && (
          <>
            <dt>Accepted name</dt>
            <dd>
              <span className="binomial">{taxon.accepted_name}</span>{' '}
              <span className="names-note">
                (<span className="binomial">{taxon.matched_name}</span> is a synonym)
              </span>
            </dd>
          </>
        )}

        <dt>
          <label htmlFor={selectId}>Local names</label>
        </dt>
        <dd>
          <select
            id={selectId}
            className="names-region"
            value={region}
            onChange={(e) => onRegionChange(e.target.value)}
          >
            <option value={ALL_REGIONS}>Choose a region</option>
            {REGIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>
          {region === ALL_REGIONS ? (
            <p className="names-note">Choose a region to see the plant's names in its languages.</p>
          ) : local.length > 0 ? (
            <ul className="names-local">
              {local.map((g) => (
                <li key={g.language}>
                  <span className="names-lang">{g.label}</span> {g.names.join(', ')}
                </li>
              ))}
            </ul>
          ) : (
            <p className="names-note">
              {regionSpeaksEnglishOnly(region)
                ? `No names recorded in other languages of ${regionName}.`
                : `No names recorded in the languages of ${regionName}.`}
            </p>
          )}
        </dd>
      </dl>

      {allGroups.length > 0 && (
        <details className="names-all">
          <summary>
            All {taxon.vernacular_names.length} recorded names
            {languageCount > 1 ? ` in ${languageCount} languages` : ''}
          </summary>
          <dl className="names-all-list">
            {allGroups.map((g) => (
              <React.Fragment key={g.language ?? 'none'}>
                <dt>{g.label}</dt>
                <dd>{g.names.join(', ')}</dd>
              </React.Fragment>
            ))}
          </dl>
        </details>
      )}

      <p className="names-source">
        Names from{' '}
        {taxon.gbif_url ? (
          <a href={taxon.gbif_url} target="_blank" rel="noopener noreferrer">
            GBIF
          </a>
        ) : (
          'GBIF'
        )}
        , as recorded by its sources. Spellings vary and some names are shared with other plants.
      </p>
    </section>
  );
};
