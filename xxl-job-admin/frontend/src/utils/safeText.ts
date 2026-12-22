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

/**
 * Safely parses backend log/trigger strings that may include `<br>`, `<b>`, `</b>`,
 * `<span ...>` or escaped HTML entities into pure React-renderable text segments
 * WITHOUT ever using dangerouslySetInnerHTML.
 */
export function parseSafeFormattedLines(raw?: string | null): ParsedLine[] {
  if (!raw) return [];
  const normalized = raw.replace(/\r\n/g, '\n').replace(/<br\s*\/?>/gi, '\n');
  const rawLines = normalized.split('\n');

  return rawLines.map((line) => {
    const segments: ParsedSegment[] = [];
    const tokenRegex = /(<\/?b>|<[^>]+>)/gi;
    let isBold = false;
    let lastIndex = 0;

    for (const match of line.matchAll(tokenRegex)) {
      const idx = match.index ?? 0;
      if (idx > lastIndex) {
        segments.push({
          text: decodeHtmlEntities(line.slice(lastIndex, idx)),
          bold: isBold,
        });
      }
      const tag = match[0].toLowerCase();
      if (tag === '<b>') {
        isBold = true;
      } else if (tag === '</b>') {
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
