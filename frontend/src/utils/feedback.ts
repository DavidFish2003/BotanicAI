import type { PaperExtraction, PlantCardData } from '../types';
import { cleanMarkup } from './text';

/**
 * Error reports go to GitHub issues, pre-filled with everything needed to
 * reproduce the problem. Override with VITE_FEEDBACK_ISSUES_URL
 * (e.g. https://github.com/owner/repo/issues/new) to send them elsewhere.
 */
const ISSUES_URL: string =
  (import.meta.env.VITE_FEEDBACK_ISSUES_URL as string | undefined)?.trim() ||
  'https://github.com/DavidFish2003/BotanicAI/issues/new';

const MAX_BODY = 3500; // keep the URL comfortably under browser limits

function issueUrl(title: string, body: string): string {
  const params = new URLSearchParams({
    title,
    body: body.length > MAX_BODY ? `${body.slice(0, MAX_BODY)}\n…` : body,
  });
  return `${ISSUES_URL}?${params.toString()}`;
}

const list = (items: string[] | undefined) => (items && items.length > 0 ? items.join(', ') : '(none)');

/** Report a wrong extraction for one paper within one plant part. */
export function paperErrorReportUrl(card: PlantCardData, item: PaperExtraction): string {
  const { paper, extraction } = item;
  const link = paper.doi ? `https://doi.org/${paper.doi}` : paper.url || '(no link)';

  const body = [
    '## What is wrong?',
    '<!-- e.g. "Leaf" should be "Root", "Quercetin" is not mentioned, the paper found no antioxidant activity -->',
    '',
    '',
    '## What it should be',
    '',
    '',
    '---',
    `**Plant searched:** ${card.plant_name}`,
    `**Plant part shown:** ${card.plant_part}`,
    `**Paper:** ${cleanMarkup(paper.title)}`,
    `**Link:** ${link}`,
    `**Source:** ${paper.source}${paper.year ? `, ${paper.year}` : ''}`,
    '',
    '**What BotanicAI extracted**',
    `- Plant part: ${extraction.plant_part}`,
    `- Activities: ${list(extraction.bioactivity)}`,
    `- Compounds: ${list(extraction.bioactive_compounds)}`,
    `- Extract: ${extraction.extract_type || '(none)'}`,
    `- Method: ${extraction.extraction_method}`,
  ].join('\n');

  return issueUrl(`[Extraction error] ${card.plant_name}, ${card.plant_part}`, body);
}

/** A general problem report, not tied to one paper. */
export function generalReportUrl(context?: string): string {
  const body = [
    '## What happened?',
    '',
    '',
    '## What did you expect?',
    '',
    '',
    '---',
    context ? `**Context:** ${context}` : '',
    `**Page:** ${typeof window !== 'undefined' ? window.location.href : ''}`,
  ]
    .filter((line) => line !== '')
    .join('\n');

  return issueUrl('[Problem] ', body);
}
