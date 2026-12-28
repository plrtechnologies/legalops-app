export function escapeHtml(value: string): string {
  return (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function stripHtml(value: string): string {
  return (value ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h\d|div|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

export function valueForTemplateLabel(label: string, values: Record<string, string>): string {
  const key = label.toLowerCase().replace(/[.]/g, '').replace(/\s+/g, ' ').trim();
  if (values[key]) return values[key];
  if (/^(applicant\s*)?(name)$|^borrower$|^customer$|^purchaser$/.test(key)) return values.name || '';
  if (/loan type|facility/.test(key)) return values['loan type'] || '';
  if (/loan amount|^amount$/.test(key)) return values['loan amount'] || '';
  if (/property location|^location$|^address$|^village$|^place$/.test(key)) {
    return values['property location'] || values.address || '';
  }
  if (/^district$/.test(key)) return values.district || values['property location'] || '';
  if (/^bank$/.test(key)) return values.bank || '';
  if (/^branch$/.test(key)) return values.branch || '';
  if (/survey/.test(key)) return values['survey no'] || '';
  if (/plot/.test(key)) return values['plot no'] || '';
  if (/extent|area/.test(key)) return values.extent || '';
  if (/property type/.test(key)) return values['property type'] || '';
  if (/^date$/.test(key)) return values.date || '';
  if (values[key] === undefined) {
    const observation = values[key];
    if (observation) return observation;
  }
  if (/ownership verification/.test(key)) return values['ownership verification'] || '';
  if (/title continuity/.test(key)) return values['title continuity'] || '';
  if (/pending litigation/.test(key)) return values['pending litigation'] || '';
  if (/existing mortgage/.test(key)) return values['existing mortgage'] || '';
  if (/property identification/.test(key)) return values['property identification'] || '';
  if (/other remarks/.test(key)) return values['other remarks'] || '';
  if (/^opinion$/.test(key)) return values.opinion || '';
  return '';
}

export type UploadedDraftDocument = {
  name: string;
  date?: string;
  originalOrCopy?: string;
};

export function fillTemplateHtml(
  html: string,
  values: Record<string, string>,
  extras: {
    documents?: UploadedDraftDocument[];
    titleHtml?: string;
    encumbranceHtml?: string;
    opinionHtml?: string;
  } = {},
): string {
  if (!html) return '';
  let out = fillStrongLabels(html, values);
  out = fillListAndTextLabels(out, values);
  if (extras.documents) {
    out = replaceDocumentsExamined(out, extras.documents);
  }
  if (extras.titleHtml) out = replaceSectionBody(out, /title\s+verif|investigation of title/i, extras.titleHtml);
  if (extras.encumbranceHtml) {
    out = replaceSectionBody(out, /encumbrance/i, extras.encumbranceHtml);
  }
  if (extras.opinionHtml) out = replaceSectionBody(out, /final\s+legal\s+opinion|^7\.\s*final/i, extras.opinionHtml);
  return out;
}

function fillStrongLabels(html: string, values: Record<string, string>): string {
  return html.replace(/<strong>([^<]+):<\/strong>([^<]*)/gi, (full, label: string, rest: string) => {
    const replacement = valueForTemplateLabel(label.replace(/:$/, ''), values);
    if (!replacement) return full;
    return `<strong>${label.replace(/:$/, '')}:</strong> ${escapeHtml(replacement)}`;
  });
}

function fillListAndTextLabels(html: string, values: Record<string, string>): string {
  return html.replace(/<(li|p)([^>]*)>([\s\S]*?)<\/\1>/gi, (full, tag: string, attrs: string, inner: string) => {
    if ((inner.match(/<strong>/gi) || []).length > 1) return full;
    if (/<br\s*\/?>/i.test(inner) && /<strong>/i.test(inner)) return full;
    const text = stripHtml(inner);
    const match = text.match(/^([^:]{1,80}):\s*(.*)$/);
    if (!match) return full;
    const label = match[1].trim();
    if (/^http/i.test(label) || label.length > 60) return full;
    const replacement = valueForTemplateLabel(label, values);
    if (!replacement) return full;
    const hasStrong = /<strong>/i.test(inner);
    const body = hasStrong
      ? `<strong>${escapeHtml(label)}:</strong> ${escapeHtml(replacement)}`
      : `${escapeHtml(label)}: ${escapeHtml(replacement)}`;
    return `<${tag}${attrs}>${body}</${tag}>`;
  });
}

function replaceDocumentsExamined(html: string, documents: UploadedDraftDocument[]): string {
  const headingRe = /(?:list of\s+)?documents?\s+(examined|verified)/i;
  const range = sectionRange(html, headingRe);
  if (!range) return html;
  const slice = html.slice(range.start, range.stop);
  const tableMatch = slice.match(/<table[\s\S]*?<\/table>/i);
  if (tableMatch) {
    return `${html.slice(0, range.start)}${slice.replace(tableMatch[0], documentsTable(tableMatch[0], documents))}${html.slice(range.stop)}`;
  }
  const list = documents.length
    ? `<ol>${documents.map((d) => `<li>${escapeHtml(d.name)}</li>`).join('')}</ol>`
    : '<p>No documents uploaded.</p>';
  return `${html.slice(0, range.start)}\n${list}\n${html.slice(range.stop)}`;
}

function documentsTable(tableHtml: string, documents: UploadedDraftDocument[]): string {
  const headerMatch = tableHtml.match(/<thead>[\s\S]*?<\/thead>/i);
  const firstRow = tableHtml.match(/<tr[\s\S]*?<\/tr>/i)?.[0] ?? '';
  const header = headerMatch?.[0] ?? (firstRow.includes('Sl.') || firstRow.toLowerCase().includes('document') ? firstRow : '');
  const rows = documents
    .map(
      (d, i) =>
        `<tr><td><p>${i + 1}</p></td><td><p>${escapeHtml(d.name)}</p></td><td><p>${escapeHtml(d.date || '—')}</p></td><td><p>${escapeHtml(d.originalOrCopy || 'Uploaded')}</p></td></tr>`,
    )
    .join('');
  if (headerMatch) return `<table>${header}<tbody>${rows}</tbody></table>`;
  return `<table>${header}${rows}</table>`;
}

function sectionRange(
  html: string,
  headingRe: RegExp,
): { start: number; stop: number } | null {
  const headings = collectHeadings(html);
  const hit = headings.find((h) => headingRe.test(h.title) && !/title\s+deed|required for/i.test(h.title));
  if (!hit) return null;
  const next = headings.find((h) => h.index > hit.index);
  return { start: hit.end, stop: next?.index ?? html.length };
}

function collectHeadings(html: string): { index: number; end: number; title: string }[] {
  const re = /<(h[1-3])[^>]*>([\s\S]*?)<\/\1>/gi;
  const headings: { index: number; end: number; title: string }[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    headings.push({
      index: match.index,
      end: match.index + match[0].length,
      title: stripHtml(match[2]),
    });
  }
  return headings;
}

function replaceSectionBody(html: string, headingRe: RegExp, bodyHtml: string): string {
  const range = sectionRange(html, headingRe);
  if (!range) return html;
  return `${html.slice(0, range.start)}\n${bodyHtml}\n${html.slice(range.stop)}`;
}
