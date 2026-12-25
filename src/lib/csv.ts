// Tiny, dependency-free CSV reader/writer (RFC 4180). Shops open these in Excel,
// Google Sheets or LibreOffice, so quoting and embedded commas/newlines must be right.

type Cell = string | number | null | undefined;

const needsQuote = (s: string) => /[",\r\n]/.test(s);

/** Turn rows of cells into CSV text. Values with commas, quotes or newlines are quoted. */
export function toCsv(rows: Cell[][]): string {
  return rows
    .map((row) =>
      row
        .map((c) => {
          const s = c === null || c === undefined ? '' : String(c);
          return needsQuote(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(','),
    )
    .join('\r\n');
}

/**
 * Parse CSV text into rows of string cells. Handles quoted fields, escaped quotes
 * (""), commas and newlines inside quotes, and both \n and \r\n line endings.
 * A leading UTF-8 BOM (Excel adds one) is stripped.
 */
export function parseCsv(text: string): string[][] {
  let s = text;
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1); // strip BOM
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  const pushField = () => { row.push(field); field = ''; };
  const pushRow = () => { pushField(); rows.push(row); row = []; };
  while (i < s.length) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += ch; i++; continue;
    }
    if (ch === '"') { inQuotes = true; i++; continue; }
    if (ch === ',') { pushField(); i++; continue; }
    if (ch === '\r') { if (s[i + 1] === '\n') i++; pushRow(); i++; continue; }
    if (ch === '\n') { pushRow(); i++; continue; }
    field += ch; i++;
  }
  // Flush the final field/row unless the text ended exactly on a newline.
  if (field !== '' || row.length) pushRow();
  // Drop blank trailing rows (a single empty cell from a trailing newline).
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}
