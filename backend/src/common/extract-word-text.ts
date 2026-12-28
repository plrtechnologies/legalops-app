import * as mammoth from 'mammoth';

export type WordSection = { title: string; body: string; level: number };

export function isWordDocument(filename?: string, mimeType?: string): boolean {
  const name = (filename ?? '').toLowerCase();
  const mime = (mimeType ?? '').toLowerCase();
  return (
    name.endsWith('.docx') ||
    name.endsWith('.doc') ||
    mime.includes('wordprocessingml') ||
    mime === 'application/msword' ||
    mime.includes('officedocument.wordprocessingml')
  );
}

export async function extractWordText(buffer: Buffer, filename?: string): Promise<string> {
  const name = (filename ?? '').toLowerCase();
  if (name.endsWith('.doc') && !name.endsWith('.docx')) {
    throw new Error('Old .doc files cannot be read locally; upload .docx');
  }
  const result = await mammoth.extractRawText({ buffer });
  return collapseWhitespace(result.value);
}

export async function extractWordHtml(buffer: Buffer): Promise<string> {
  const result = await mammoth.convertToHtml({ buffer });
  return result.value || '';
}

export function parseWordStructure(html: string, rawText: string): WordSection[] {
  const fromHeadings = parseHtmlSections(html);
  const numberedHeadings = fromHeadings.filter((s) => s.level >= 3);
  if (numberedHeadings.length) return numberedHeadings;
  if (fromHeadings.length) return fromHeadings;
  const fromStrong = parseStrongParagraphs(html);
  if (fromStrong.length) return fromStrong;
  return parseNumberedText(rawText);
}

export function parseHtmlSections(html: string): WordSection[] {
  const re = /<(h[1-3])[^>]*>([\s\S]*?)<\/\1>/gi;
  const headings: { index: number; end: number; level: number; title: string }[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    headings.push({
      index: match.index,
      end: match.index + match[0].length,
      level: Number(match[1][1]),
      title: stripTags(match[2]),
    });
  }
  if (!headings.length) return [];
  const sections: WordSection[] = [];
  for (let i = 0; i < headings.length; i++) {
    const start = headings[i].end;
    const stop = headings[i + 1]?.index ?? html.length;
    sections.push({
      title: headings[i].title,
      body: stripTags(html.slice(start, stop)),
      level: headings[i].level,
    });
  }
  return sections.filter((s) => s.title);
}

function parseStrongParagraphs(html: string): WordSection[] {
  const re = /<p[^>]*>\s*<strong[^>]*>([\s\S]*?)<\/strong>\s*<\/p>/gi;
  const hits: { index: number; end: number; title: string }[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    const title = stripTags(match[1]);
    if (!title) continue;
    hits.push({ index: match.index, end: match.index + match[0].length, title });
  }
  if (hits.length < 2) return [];
  const sections: WordSection[] = [];
  for (let i = 0; i < hits.length; i++) {
    const start = hits[i].end;
    const stop = hits[i + 1]?.index ?? html.length;
    sections.push({
      title: hits[i].title,
      body: stripTags(html.slice(start, stop)),
      level: 3,
    });
  }
  return sections;
}

function parseNumberedText(rawText: string): WordSection[] {
  const lines = (rawText ?? '').split(/\n/);
  const starts: { line: number; title: string }[] = [];
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (/^\d+[.)]\s+\S+/.test(trimmed) || /^(clause|section|article)\s+\d+/i.test(trimmed)) {
      starts.push({ line: index, title: trimmed });
    }
  });
  if (!starts.length) return [];
  const sections: WordSection[] = [];
  for (let i = 0; i < starts.length; i++) {
    const from = starts[i].line + 1;
    const to = starts[i + 1]?.line ?? lines.length;
    sections.push({
      title: starts[i].title,
      body: collapseWhitespace(lines.slice(from, to).join('\n')),
      level: 3,
    });
  }
  return sections;
}

export function excerptText(text: string, maxChars = 2500): string {
  const trimmed = collapseWhitespace(text);
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars)}\n… (truncated)`;
}

function stripTags(value: string): string {
  return collapseWhitespace(
    (value ?? '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|li|h\d|div|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>'),
  );
}

function collapseWhitespace(value: string): string {
  return (value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
