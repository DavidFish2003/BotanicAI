import React from 'react';
import { ExternalLink } from 'lucide-react';

interface SourceBadgeProps {
  source: string;
  doi?: string | null;
  url?: string | null;
  isPeerReviewed?: boolean;
  year?: number | null;
}

export const SourceBadge: React.FC<SourceBadgeProps> = ({ source, doi, url, isPeerReviewed = true, year }) => {
  const targetUrl = url || (doi ? `https://doi.org/${doi}` : null);

  return (
    <div className="source-row">
      {isPeerReviewed ? (
        <span className="status-badge" title="Published in a peer-reviewed venue">
          Peer-reviewed
        </span>
      ) : (
        <span className="status-badge is-preprint" title="Preprint: not yet peer-reviewed">
          Preprint
        </span>
      )}
      {year && <span>{year}</span>}
      <span>via {source}</span>
      {targetUrl && (
        <a href={targetUrl} target="_blank" rel="noopener noreferrer">
          {doi ? `doi:${doi}` : 'Open paper'}
          <ExternalLink size={11} aria-hidden="true" style={{ marginLeft: 3, verticalAlign: '-1px' }} />
          <span className="visually-hidden"> (opens in a new tab)</span>
        </a>
      )}
    </div>
  );
};
