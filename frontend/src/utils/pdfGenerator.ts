import type { PlantCardData, TaxonInfo } from '../types';
import { ALL_REGIONS, englishNames, findRegion, groupByLanguage, localGroups } from './names';
import { cleanMarkup } from './text';

/*
  PDF dossier for one plant part, in the site's "herbarium board" style:
  Times for plant names and titles, Helvetica for body text (the built-in
  PDF equivalents of Literata and Atkinson Hyperlegible), same palette.
*/

type RGB = [number, number, number];

const C = {
  ink: [24, 41, 31] as RGB,
  muted: [86, 101, 91] as RGB,
  faint: [125, 138, 128] as RGB,
  rule: [199, 209, 200] as RGB,
  ruleSoft: [221, 228, 221] as RGB,
  board: [238, 242, 236] as RGB,
  specimen: [47, 107, 71] as RGB,
  specimenWash: [225, 237, 228] as RGB,
  stamp: [51, 70, 168] as RGB,
  ochre: [168, 112, 26] as RGB,
  ochreWash: [246, 236, 217] as RGB,
};

// The built-in PDF fonts only cover Windows-1252. Spell out characters
// they can't draw (Greek letters are common in abstracts) instead of
// printing garbage.
const REPLACEMENTS: Record<string, string> = {
  α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'epsilon', ζ: 'zeta', η: 'eta', θ: 'theta',
  ι: 'iota', κ: 'kappa', λ: 'lambda', μ: 'µ', ν: 'nu', ξ: 'xi', π: 'pi', ρ: 'rho', σ: 'sigma',
  ς: 'sigma', τ: 'tau', υ: 'upsilon', φ: 'phi', χ: 'chi', ψ: 'psi', ω: 'omega',
  Α: 'Alpha', Β: 'Beta', Γ: 'Gamma', Δ: 'Delta', Θ: 'Theta', Κ: 'Kappa', Λ: 'Lambda',
  Π: 'Pi', Σ: 'Sigma', Φ: 'Phi', Ψ: 'Psi', Ω: 'Omega',
  '≤': '<=', '≥': '>=', '≈': '~', '≠': '!=', '→': '->', '←': '<-', '↑': 'up', '↓': 'down',
  '−': '-', '‐': '-', '‑': '-', '′': "'", '″': '"', '∼': '~', '·': '·',
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  '⁰': '0', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-',
  ' ': ' ', ' ': ' ', ' ': ' ', '​': '',
};
// Characters above U+00FF that Windows-1252 does include
const CP1252_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

export function toPdfText(input: string | null | undefined): string {
  if (!input) return '';
  let out = '';
  for (const ch of input.normalize('NFC')) {
    if (ch in REPLACEMENTS) out += REPLACEMENTS[ch];
    else if (ch.charCodeAt(0) <= 0xff || CP1252_EXTRA.has(ch)) out += ch;
    else {
      // Try dropping accents (e.g. ő -> o); otherwise leave it out
      const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
      if (base && base.charCodeAt(0) <= 0xff) out += base;
    }
  }
  return out;
}

async function loadJsPDF(): Promise<any> {
  const existing = (window as any).jspdf?.jsPDF;
  if (existing) return existing;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load PDF generation engine.'));
    document.head.appendChild(script);
  });
  const loaded = (window as any).jspdf?.jsPDF;
  if (!loaded) throw new Error('PDF generator is unavailable.');
  return loaded;
}

/** True if the built-in PDF fonts can draw the whole name. */
const printable = (name: string) => toPdfText(name) === name.normalize('NFC');

/** Label-block rows for the plant's names (only names the PDF fonts can draw). */
function nameRows(taxon: TaxonInfo, regionCode?: string): [string, string][] {
  const rows: [string, string][] = [];
  const english = englishNames(taxon).filter(printable).slice(0, 5);
  if (english.length) rows.push(['Common names', english.join(', ')]);
  if (taxon.family) rows.push(['Family', taxon.family]);
  if (taxon.is_synonym) rows.push(['Accepted name', `${taxon.accepted_name} (${taxon.matched_name} is a synonym)`]);

  const fmt = (groups: { label: string; names: string[] }[], perLanguage: number) =>
    groups
      .map((g) => ({ label: g.label, names: g.names.filter(printable).slice(0, perLanguage) }))
      .filter((g) => g.names.length > 0)
      .map((g) => `${g.label}: ${g.names.join(', ')}`)
      .join('; ');

  const region = regionCode && regionCode !== ALL_REGIONS ? findRegion(regionCode) : undefined;
  const local = region ? fmt(localGroups(taxon, region.code), 4) : '';
  if (region && local) {
    rows.push(['Local names', `${region.name}. ${local}`]);
  } else {
    // No region chosen, or none of its languages recorded: a sample of other languages
    const others = groupByLanguage(taxon.vernacular_names).filter((g) => g.language && g.language !== 'eng');
    const sample = fmt(others, 2);
    if (sample) rows.push(['Other names', sample.split('; ').slice(0, 8).join('; ')]);
  }
  return rows;
}

export const generatePlantReportPDF = async (
  card: PlantCardData,
  taxon: TaxonInfo | null = null,
  namesRegion?: string
): Promise<void> => {
  const JsPDF = await loadJsPDF();
  const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const M = 18; // margin
  const W = pageW - M * 2;
  const BOTTOM = pageH - 22;
  let y = M;

  const generated = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const plant = toPdfText(card.plant_name);
  const part = toPdfText(card.plant_part);

  // ------------------------------------------------------------- helpers
  const font = (family: 'times' | 'helvetica', style: 'normal' | 'bold' | 'italic' | 'bolditalic', size: number, color: RGB) => {
    doc.setFont(family, style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  const lineH = (size: number, leading = 1.35) => size * 0.3528 * leading;

  const ensure = (space: number) => {
    if (y + space > BOTTOM) {
      doc.addPage();
      y = M;
    }
  };

  /** Wrapped paragraph that breaks across pages line by line. */
  const paragraph = (text: string, x: number, width: number, size: number, leading = 1.35, before?: () => void) => {
    const lines: string[] = doc.splitTextToSize(toPdfText(text), width);
    const lh = lineH(size, leading);
    for (const line of lines) {
      if (y + lh > BOTTOM) {
        doc.addPage();
        y = M;
        before?.();
      }
      doc.text(line, x, y);
      y += lh;
    }
  };

  const rule = (color: RGB = C.rule, weight = 0.25) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(weight);
    doc.line(M, y, M + W, y);
  };

  const sectionTitle = (title: string) => {
    ensure(16);
    y += 4;
    font('times', 'bold', 13, C.ink);
    doc.text(title, M, y);
    y += 2.5;
    rule(C.ink, 0.35);
    y += 6;
  };

  // --------------------------------------------------------------- header
  font('times', 'bold', 13, C.specimen);
  doc.text('BotanicAI', M, y);
  font('helvetica', 'normal', 8.5, C.muted);
  doc.text(`Literature dossier, ${generated}`, M + W, y, { align: 'right' });
  y += 3.5;
  rule();
  y += 14;

  // ----------------------------------------------------------- title block
  font('times', 'bold', 28, C.specimen);
  doc.text(part, M, y);
  y += 8;
  font('times', 'italic', 15, C.muted);
  doc.text(plant, M, y);
  const commonName = taxon?.common_name && printable(taxon.common_name) ? taxon.common_name : null;
  if (taxon?.authorship && !taxon.is_synonym) {
    const x = M + doc.getTextWidth(plant) + 1.5;
    font('times', 'normal', 11, C.faint);
    doc.text(toPdfText(taxon.authorship), x, y);
  }
  y += 6;
  if (commonName) {
    font('times', 'normal', 12, C.ink);
    doc.text(commonName, M, y);
    y += 6;
  }
  y += 1;

  const preprints = card.papers.filter((p) => !p.paper.is_peer_reviewed).length;
  const peer = card.papers.length - preprints;
  const pct = Math.round(card.confidence_score * 100);
  const level = pct >= 80 ? 'complete' : pct >= 60 ? 'partial' : 'sparse';
  font('helvetica', 'normal', 9.5, C.muted);
  const summary =
    `${card.paper_count} ${card.paper_count === 1 ? 'publication' : 'publications'}` +
    (preprints > 0 ? ` (${peer} peer-reviewed, ${preprints} ${preprints === 1 ? 'preprint' : 'preprints'})` : '') +
    `. Extraction ${level} (${pct}%).`;
  doc.text(summary, M, y);
  y += 9;

  // -------------------------------------------- herbarium label (key fields)
  const fields: [string, string][] = [
    ['Activities', card.bioactivities.join(', ') || 'None reported'],
    ['Compounds', card.bioactive_compounds.join(', ') || 'None named'],
  ];
  if (card.extract_types.length) fields.push(['Extracts', card.extract_types.join(', ')]);
  if (card.primary_mechanisms.length) fields.push(['Mechanisms', card.primary_mechanisms.join('; ')]);
  if (taxon) fields.push(...nameRows(taxon, namesRegion));

  const labelX = M + 5;
  const valueX = M + 36;
  const valueW = W - 41;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const rows = fields.map(([k, v]) => ({ k, lines: doc.splitTextToSize(toPdfText(v), valueW) as string[] }));
  const rowH = (n: number) => n * lineH(9.5) + 3.2;
  const boxH = rows.reduce((h, r) => h + rowH(r.lines.length), 0) + 4;
  ensure(boxH + 4);

  doc.setFillColor(...C.board);
  doc.setDrawColor(...C.rule);
  doc.setLineWidth(0.3);
  doc.rect(M, y, W, boxH, 'FD');
  let ry = y + 6;
  rows.forEach((r, i) => {
    font('helvetica', 'normal', 9, C.muted);
    doc.text(r.k, labelX, ry);
    font(r.k === 'Compounds' ? 'times' : 'helvetica', 'normal', 9.5, C.ink);
    doc.text(r.lines, valueX, ry);
    ry += rowH(r.lines.length);
    if (i < rows.length - 1) {
      doc.setDrawColor(...C.ruleSoft);
      doc.line(labelX, ry - 4.3, M + W - 5, ry - 4.3);
    }
  });
  y += boxH;
  if (taxon) {
    y += 4.5;
    font('helvetica', 'normal', 7.5, C.faint);
    doc.text('Names from GBIF, as recorded by its sources. Names in non-Latin scripts are listed on the website.', M, y);
    if (taxon.gbif_url) {
      y += 3.6;
      doc.setTextColor(...C.stamp);
      doc.textWithLink(taxon.gbif_url, M, y, { url: taxon.gbif_url });
    }
  }
  y += 6;

  // ------------------------------------------- activities with paper counts
  const activityCounts = card.bioactivities
    .map((a) => ({ a, n: card.papers.filter((p) => p.extraction.bioactivity.includes(a)).length }))
    .filter((x) => x.n > 0)
    .sort((x, z) => z.n - x.n || x.a.localeCompare(z.a));

  if (activityCounts.length > 0) {
    sectionTitle('Activities by number of papers');
    const total = Math.max(card.papers.length, 1);
    const barX = M + 62;
    const barW = W - 62 - 30;
    for (const { a, n } of activityCounts) {
      ensure(7);
      font('helvetica', 'normal', 9.5, C.ink);
      doc.text(toPdfText(a), M, y);
      doc.setFillColor(...C.specimenWash);
      doc.rect(barX, y - 2.8, barW, 3.4, 'F');
      doc.setFillColor(...C.specimen);
      doc.rect(barX, y - 2.8, (barW * n) / total, 3.4, 'F');
      font('helvetica', 'normal', 9, C.muted);
      doc.text(`${n} of ${card.papers.length}`, M + W, y, { align: 'right' });
      y += 6.2;
    }
    y += 2;
  }

  // ---------------------------------------------------- PubChem molecules
  const molecules = card.compound_details ?? [];
  if (molecules.length > 0) {
    sectionTitle('Molecules from PubChem');
    const cols = [M, M + 62, M + 110, M + 146];
    font('helvetica', 'normal', 8.5, C.muted);
    ['Compound', 'Formula', 'Weight (g/mol)', 'PubChem'].forEach((h, i) => doc.text(h, cols[i], y));
    y += 2;
    rule(C.rule);
    y += 5;
    for (const m of molecules) {
      ensure(7);
      font('times', 'bold', 10, C.ink);
      doc.text(toPdfText(m.name), cols[0], y);
      font('helvetica', 'normal', 9.5, C.ink);
      doc.text(m.molecular_formula || '-', cols[1], y);
      doc.text(m.molecular_weight ? String(m.molecular_weight) : '-', cols[2], y);
      if (m.cid && m.pubchem_url) {
        doc.setTextColor(...C.stamp);
        doc.textWithLink(`CID ${m.cid}`, cols[3], y, { url: m.pubchem_url });
      } else {
        doc.text('-', cols[3], y);
      }
      y += 2.4;
      rule(C.ruleSoft, 0.2);
      y += 4.6;
    }
    y += 2;
  }

  // ---------------------------------------------------------------- papers
  sectionTitle(`Papers (${card.papers.length})`);

  const papers = [...card.papers].sort((a, b) => (b.paper.year || 0) - (a.paper.year || 0));
  papers.forEach((item, i) => {
    const { paper, extraction } = item;
    ensure(30);

    // Status line: Peer-reviewed / Preprint, year, source
    const status = paper.is_peer_reviewed ? 'Peer-reviewed' : 'Preprint';
    font('helvetica', 'bold', 7.5, paper.is_peer_reviewed ? C.muted : C.ochre);
    const sw = doc.getTextWidth(status) + 4;
    if (paper.is_peer_reviewed) {
      doc.setDrawColor(...C.rule);
      doc.setLineWidth(0.25);
      doc.roundedRect(M, y - 3, sw, 4.2, 2, 2, 'S');
    } else {
      doc.setFillColor(...C.ochreWash);
      doc.setDrawColor(...C.ochre);
      doc.setLineWidth(0.25);
      doc.roundedRect(M, y - 3, sw, 4.2, 2, 2, 'FD');
    }
    doc.text(status, M + 2, y);
    font('helvetica', 'normal', 8.5, C.muted);
    const meta = [paper.year ? String(paper.year) : null, `via ${paper.source}`].filter(Boolean).join(', ');
    doc.text(toPdfText(meta), M + sw + 3, y);
    font('helvetica', 'normal', 8.5, C.faint);
    doc.text(String(i + 1), M + W, y, { align: 'right' });
    y += 6;

    // Title
    font('times', 'bold', 11.5, C.ink);
    paragraph(cleanMarkup(paper.title) || 'Untitled', M, W, 11.5, 1.25);
    y += 0.8;

    // Authors and journal
    const byline = [
      paper.authors && paper.authors.length ? `${paper.authors.join(', ')}.` : '',
      paper.journal ? cleanMarkup(paper.journal) : '',
    ]
      .filter(Boolean)
      .join(' ');
    if (byline) {
      font('helvetica', 'normal', 8.5, C.muted);
      paragraph(byline, M, W, 8.5);
    }

    // Link
    const cleanDoi = paper.doi ? paper.doi.replace(/^https?:\/\/doi\.org\//i, '') : null;
    const target = cleanDoi ? `https://doi.org/${cleanDoi}` : paper.url;
    if (target) {
      ensure(5);
      font('helvetica', 'normal', 8.5, C.stamp);
      const label = target.length > 95 ? `${target.slice(0, 92)}...` : target;
      doc.textWithLink(toPdfText(label), M, y, { url: target });
      y += lineH(8.5) + 0.5;
    }

    // What was extracted from this paper
    const extracted = [
      extraction.plant_part,
      extraction.bioactivity.length ? extraction.bioactivity.join(', ') : null,
      extraction.extract_type,
    ]
      .filter(Boolean)
      .join('; ');
    if (extracted) {
      ensure(6);
      font('helvetica', 'bold', 8.5, C.specimen);
      doc.text('Extracted:', M, y);
      const offset = doc.getTextWidth('Extracted: ');
      font('helvetica', 'normal', 8.5, C.specimen);
      const ex = doc.splitTextToSize(toPdfText(extracted), W - offset) as string[];
      doc.text(ex[0], M + offset, y);
      y += lineH(8.5);
      if (ex.length > 1) paragraph(ex.slice(1).join(' '), M + offset, W - offset, 8.5);
    }

    // Abstract, with a left rule like the site's quoted text
    if (paper.abstract && paper.abstract.trim()) {
      y += 1.5;
      const startY = y - 3;
      let segmentStart = startY;
      const drawRule = (from: number, to: number) => {
        doc.setDrawColor(...C.specimenWash);
        doc.setLineWidth(0.8);
        doc.line(M + 0.4, from, M + 0.4, to);
      };
      font('helvetica', 'normal', 8.3, C.ink);
      const lines: string[] = doc.splitTextToSize(toPdfText(cleanMarkup(paper.abstract)), W - 5);
      const lh = lineH(8.3, 1.45);
      for (const line of lines) {
        if (y + lh > BOTTOM) {
          drawRule(segmentStart, y - lh + 1.5);
          doc.addPage();
          y = M;
          segmentStart = y - 3;
          font('helvetica', 'normal', 8.3, C.ink);
        }
        doc.text(line, M + 4, y);
        y += lh;
      }
      drawRule(segmentStart, y - lh + 1.5);
    }

    y += 4;
    if (i < papers.length - 1) {
      ensure(8);
      rule(C.ruleSoft, 0.25);
      y += 7;
    }
  });

  // ------------------------------------------------------- footer, all pages
  const pages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...C.rule);
    doc.setLineWidth(0.25);
    doc.line(M, pageH - 15, M + W, pageH - 15);
    font('helvetica', 'normal', 7.5, C.muted);
    doc.text(`BotanicAI dossier: ${plant}, ${part}`, M, pageH - 10.5);
    doc.text(`Page ${p} of ${pages}`, M + W, pageH - 10.5, { align: 'right' });
    font('helvetica', 'normal', 7, C.faint);
    doc.text(
      'Automated extraction from titles and abstracts. Check findings in the original papers. Not medical advice.',
      M,
      pageH - 7
    );
  }

  const safe = (s: string) => s.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_|_$/g, '');
  doc.save(`${safe(card.plant_name)}_${safe(card.plant_part)}_BotanicAI.pdf`);
};
