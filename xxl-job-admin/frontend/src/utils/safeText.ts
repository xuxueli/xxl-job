export interface ParsedSegment {
  text: string;
  bold: boolean;
}

export interface ParsedLine {
  segments: ParsedSegment[];
}

function decodeHtmlEntities(input: string): string {
  return input
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&#x27;', "'")
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');
}

// Only match known HTML formatting tags (with valid HTML attribute syntax) emitted by XXL-JOB
// trigger/handle messages so literal angle-bracket text (e.g. `Task<X> OK`, `a < b && c > d`,
// `a<b && c>d`) is preserved verbatim.
const KNOWN_FORMAT_TAG_REGEX =
  /<\/?(?:b|strong|i|em|u|small|code|pre|hr|span|div|p|font|a)(?:\s+[a-zA-Z_:][\w:.-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>/gi;

/**
 * Safely parses backend trigger/handle messages that may include `<br>`, `<b>`, `</b>`,
 * `<span ...>` or escaped HTML entities into pure React-renderable text segments
 * WITHOUT ever using dangerouslySetInnerHTML.
 */
export function parseSafeFormattedLines(raw?: string | null): ParsedLine[] {
  if (!raw) return [];
  const normalized = raw.replace(/\r\n/g, '\n').replace(/<br\s*\/?>/gi, '\n');
  const rawLines = normalized.split('\n');

  return rawLines.map((line) => {
    const segments: ParsedSegment[] = [];
    let isBold = false;
    let lastIndex = 0;

    for (const match of line.matchAll(KNOWN_FORMAT_TAG_REGEX)) {
      const idx = match.index ?? 0;
      if (idx > lastIndex) {
        segments.push({
          text: decodeHtmlEntities(line.slice(lastIndex, idx)),
          bold: isBold,
        });
      }
      const tag = match[0].toLowerCase();
      if (tag === '<b>' || tag === '<strong>') {
        isBold = true;
      } else if (tag === '</b>' || tag === '</strong>') {
        isBold = false;
      }
      lastIndex = idx + match[0].length;
    }

    if (lastIndex < line.length) {
      segments.push({
        text: decodeHtmlEntities(line.slice(lastIndex)),
        bold: isBold,
      });
    }

    if (segments.length === 0) {
      segments.push({ text: '', bold: false });
    }

    return { segments };
  });
}

export function stripHtmlToPlainText(raw?: string | null): string {
  return parseSafeFormattedLines(raw)
    .map((l) => l.segments.map((s) => s.text).join(''))
    .join('\n');
}
