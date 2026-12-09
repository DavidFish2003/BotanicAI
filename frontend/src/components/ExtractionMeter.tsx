import React from 'react';

interface ExtractionMeterProps {
  score: number; // 0 to 1
  id?: string;
}

const SEGMENTS = 5;

/**
 * How completely plant part, compounds, activities and extract type could be
 * extracted. Deliberately plain: it is not a rating of the evidence.
 */
export const ExtractionMeter: React.FC<ExtractionMeterProps> = ({ score, id }) => {
  const pct = Math.round(Math.min(Math.max(score, 0), 1) * 100);
  const filled = Math.round((pct / 100) * SEGMENTS);
  const label = pct >= 80 ? 'complete' : pct >= 60 ? 'partial' : 'sparse';

  return (
    <span
      id={id}
      className="meter"
      title={`Extraction confidence ${pct}%: how completely BotanicAI could extract plant part, compounds and activities from the abstracts. It does not rate the strength of the evidence.`}
    >
      <span className="meter-bar" aria-hidden="true">
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <i key={i} className={i < filled ? 'on' : undefined} />
        ))}
      </span>
      <span>
        Extraction {label} ({pct}%)
      </span>
    </span>
  );
};
