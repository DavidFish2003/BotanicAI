/**
 * Some sources return titles and abstracts with HTML/JATS markup
 * ("<i>Escherichia coli</i>") or escaped entities ("&amp;"). This turns them
 * into plain text for display and export.
 */
export function cleanMarkup(input: string | null | undefined): string {
  if (!input) return '';
  const withoutTags = input.replace(/<[^>]+>/g, '');
  if (!withoutTags.includes('&')) return withoutTags.replace(/\s+/g, ' ').trim();
  // Decode entities without executing anything: a <textarea> never parses markup
  const el = document.createElement('textarea');
  el.innerHTML = withoutTags;
  return el.value.replace(/\s+/g, ' ').trim();
}
