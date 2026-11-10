/*
 * What Ledger's PDFs are drawn with (P8, I9): the built-in Helvetica and
 * Helvetica-Bold's widths (nothing embedded), so text can be measured, cut
 * with "…" and wrapped; text and rules on a page; and the file itself — PDF
 * 1.4, its page contents uncompressed, with a cross-reference table counting
 * every object's offset. Text is written in WinAnsi: "₵" as "¢", the minus
 * sign as "-", anything else WinAnsi lacks as "?". The report's PDF (pdf.ts)
 * and an invoice's (printedPdf.ts) are both drawn with these.
 */

// Helvetica's and Helvetica-Bold's widths, in thousandths of the font size, for " " to "~"; anything else
// counts as 556 (a digit), but for the few listed after.
const REGULAR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const OTHER: Readonly<Record<string, number>> = { "–": 556, "—": 1000, "·": 278, "…": 1000, "’": 222, "‘": 222, "“": 333, "”": 333, "−": 333 };

// WinAnsi's characters above 0x7F that aren't Latin-1's, by their byte.
const WIN_ANSI: Readonly<Record<string, number>> = { "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8A, "‹": 0x8B, "Œ": 0x8C, "Ž": 0x8E, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99, "š": 0x9A, "›": 0x9B, "œ": 0x9C, "ž": 0x9E, "Ÿ": 0x9F };

// The size text is drawn at unless another is given, in points.
export const FONT_SIZE = 9;

export interface Page {
  width: number;
  height: number;
}

export const PORTRAIT: Page = { width: 595.28, height: 841.89 };
export const LANDSCAPE: Page = { width: 841.89, height: 595.28 };

// A text's width at a size, in points.
export function width(text: string, bold: boolean, size = FONT_SIZE) {
  const table = bold ? BOLD : REGULAR;
  let total = 0;

  for(const character of text) {
    const code = character.charCodeAt(0);

    total += code >= 32 && code <= 126 ? table[code - 32] ?? 556 : OTHER[character] ?? 556;
  }

  return total * size / 1000;
}

// A text cut to a width, ending "…" when it's cut.
export function clip(text: string, space: number, bold: boolean, size = FONT_SIZE) {
  // A hair's leeway, so a column made to fit its widest text doesn't cut it for a rounding error.
  if(width(text, bold, size) <= space + 0.01)
    return text;

  let cut = text;

  while(cut && width(`${cut}…`, bold, size) > space)
    cut = cut.slice(0, -1);

  return cut ? `${cut.trimEnd()}…` : "";
}

// A text broken into lines no wider than a width, at spaces (a word wider than that is cut).
export function wrap(text: string, space: number, bold: boolean, size = FONT_SIZE) {
  const lines: string[] = [];

  for(const paragraph of text.split("\n")) {
    let line = "";

    for(const word of paragraph.split(/\s+/).filter(Boolean)) {
      const tried = line ? `${line} ${word}` : word;

      if(width(tried, bold, size) <= space || !line) {
        line = tried;
      } else {
        lines.push(line);
        line = word;
      }
    }

    lines.push(clip(line, space, bold, size));
  }

  return lines;
}

export function text(ops: string[], x: number, y: number, value: string, size: number, bold: boolean, grey = 0) {
  ops.push(`BT ${grey} g /${bold ? "F2" : "F1"} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${literal(value)}) Tj ET`);
}

export function rule(ops: string[], x1: number, y: number, x2: number, thickness: number) {
  ops.push(`${thickness} w 0.11 G ${x1.toFixed(2)} ${y.toFixed(2)} m ${x2.toFixed(2)} ${y.toFixed(2)} l S`);
}

// A PDF string literal in WinAnsi: "₵" as "¢", "−" as "-", anything WinAnsi lacks as "?", and \, ( and ) escaped; bytes
// above 0x7F written as octal escapes, so the file stays ASCII.
function literal(value: string) {
  let out = "";

  for(const character of value.replace(/₵/g, "¢").replace(/−/g, "-")) {
    const code = character.charCodeAt(0);
    const byte = code < 0x80 || (code >= 0xA0 && code <= 0xFF) ? code : WIN_ANSI[character] ?? 0x3F;

    out += character == "\\" || character == "(" || character == ")" ? `\\${character}` : byte < 0x80 ? String.fromCharCode(byte) : `\\${byte.toString(8)}`;
  }

  return out;
}

// The file: catalog, pages, the two fonts, then each page and its contents; the cross-reference table gives
// each object's offset, and the trailer the catalog.
export function pdfFile(pages: readonly (readonly string[])[], page: Page) {
  const objects: string[] = [];
  const first = 5;
  const kids = pages.map((_, index) => `${first + index * 2} 0 R`).join(" ");

  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  pages.forEach((content, index) => {
    const stream = content.join("\n");

    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${first + index * 2 + 1} 0 R >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });

  let file = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets: number[] = [];

  objects.forEach((object, index) => {
    offsets.push(file.length);
    file += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xref = file.length;

  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  // Every character is a byte (the content is ASCII, and the comment's four are below 0x100).
  return Uint8Array.from(file, character => character.charCodeAt(0));
}
