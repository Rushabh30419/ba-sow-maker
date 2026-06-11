import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  TableLayoutType,
  Header,
  Footer,
  ImageRun,
  AlignmentType,
  HorizontalPositionAlign,
  VerticalPositionAlign,
  HorizontalPositionRelativeFrom,
  VerticalPositionRelativeFrom,
  PageNumber,
} from "docx";
import fs from "fs";
import path from "path";

// Brand assets extracted from the reference SOW documents.
const BRAND_DIR = path.join(process.cwd(), "assets", "brand");
function readBrand(file: string): Buffer | null {
  try {
    return fs.readFileSync(path.join(BRAND_DIR, file));
  } catch {
    return null;
  }
}

const BODY_SIZE = 24; // 12pt (matches the reference SOW body text)
const HEADING_SIZES = [34, 32, 28, 24]; // h1..h4 in half-points (17,16,14,12pt)
const INK = "111827";
const MUTED = "6B7280";

// Per-user branding applied to exported documents. Falls back to the bundled
// Rainstream brand assets / violet palette when not provided.
export interface DocxBrand {
  appName?: string;
  primaryColor?: string; // hex, with or without leading '#'
  logo?: Buffer | null;
  logoType?: "png" | "jpg" | "gif" | "bmp";
  // Backside watermark that floats behind every page. User-supplied wins,
  // otherwise the bundled brand watermark is used.
  watermark?: Buffer | null;
  watermarkType?: "png" | "jpg" | "gif" | "bmp";
}

// Decode a data URL (data:image/png;base64,...) into a buffer + docx image type.
export function decodeDataUrl(
  dataUrl?: string | null
): { buffer: Buffer; type: "png" | "jpg" | "gif" | "bmp" } | null {
  if (!dataUrl) return null;
  const m = /^data:image\/([a-zA-Z+]+);base64,(.+)$/.exec(dataUrl.trim());
  if (!m) return null;
  const fmt = m[1].toLowerCase();
  const type = fmt === "jpeg" || fmt === "jpg" ? "jpg" : fmt === "gif" ? "gif" : fmt === "bmp" ? "bmp" : "png";
  try {
    return { buffer: Buffer.from(m[2], "base64"), type };
  } catch {
    return null;
  }
}

// Parse inline **bold** / `code` / *italic* into docx TextRuns.
function inlineRuns(text: string, size = BODY_SIZE): TextRun[] {
  const runs: TextRun[] = [];
  // Underscore italics only at word boundaries so snake_case stays literal.
  const re =
    /(\*\*[^*]+\*\*)|(`[^`]+`)|(\*[^*\n]+\*)|((?<![A-Za-z0-9])_[^_\n]+_(?![A-Za-z0-9]))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last)
      runs.push(new TextRun({ text: text.slice(last, m.index), size }));
    const tok = m[0];
    if (tok.startsWith("**")) {
      runs.push(new TextRun({ text: tok.slice(2, -2), bold: true, size }));
    } else if (tok.startsWith("`")) {
      runs.push(new TextRun({ text: tok.slice(1, -1), font: "Consolas", size }));
    } else {
      runs.push(new TextRun({ text: tok.slice(1, -1), italics: true, size }));
    }
    last = m.index + tok.length;
  }
  if (last < text.length)
    runs.push(new TextRun({ text: text.slice(last), size }));
  return runs.length ? runs : [new TextRun({ text, size })];
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());
}

// Usable content width in twips: Letter (12240) minus left+right margins (1080 each).
const CONTENT_WIDTH = 12240 - 1080 - 1080;

function buildTable(rows: string[]): Table {
  const cells = rows.map(splitTableRow);
  const isDivider = (r: string[]) => r.every((c) => /^:?-{2,}:?$/.test(c));
  const body = cells.filter((r) => !isDivider(r));
  const border = { style: BorderStyle.SINGLE, size: 1, color: "D1D5DB" };

  // Explicit, even column widths so Word/Google Docs do not collapse columns
  // down to a single character. Fixed layout honours these widths.
  const nCols = Math.max(1, ...body.map((r) => r.length));
  const colWidth = Math.floor(CONTENT_WIDTH / nCols);
  const columnWidths = Array.from({ length: nCols }, () => colWidth);

  return new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths,
    rows: body.map(
      (r, ri) =>
        new TableRow({
          children: Array.from({ length: nCols }, (_unused, ci) => {
            const c = r[ci] ?? "";
            return new TableCell({
              width: { size: colWidth, type: WidthType.DXA },
              margins: { top: 40, bottom: 40, left: 100, right: 100 },
              shading: ri === 0 ? { fill: "F3F4F6" } : undefined,
              borders: { top: border, bottom: border, left: border, right: border },
              children: [
                new Paragraph({
                  children:
                    ri === 0
                      ? [new TextRun({ text: c, bold: true, size: BODY_SIZE })]
                      : inlineRuns(c),
                }),
              ],
            });
          }),
        })
    ),
  });
}

// Header on every page: the Rainstream wordmark, with the faint shield watermark
// floating behind the page (matching the reference SOW format).
function buildHeader(brand?: DocxBrand): Header {
  const children: Paragraph[] = [];
  const runs: ImageRun[] = [];

  // Backside watermark (floats behind every page): a user-supplied image wins,
  // otherwise the bundled brand watermark is used. Shown independently of the
  // header logo so a custom logo no longer hides the watermark.
  const customWatermark = brand?.watermark;
  const watermarkData = customWatermark ?? readBrand("watermark.png");
  const watermarkType = customWatermark ? brand?.watermarkType || "png" : "png";

  // Header logo: a user-supplied logo replaces the bundled wordmark.
  const customLogo = brand?.logo;
  const logoData = customLogo ?? readBrand("wordmark.png");
  const logoType = customLogo ? brand?.logoType || "png" : "png";

  if (watermarkData) {
    runs.push(
      new ImageRun({
        type: watermarkType,
        data: watermarkData,
        transformation: { width: 380, height: 380 },
        floating: {
          horizontalPosition: {
            relative: HorizontalPositionRelativeFrom.PAGE,
            align: HorizontalPositionAlign.CENTER,
          },
          verticalPosition: {
            relative: VerticalPositionRelativeFrom.PAGE,
            align: VerticalPositionAlign.CENTER,
          },
          behindDocument: true,
          allowOverlap: true,
        },
      })
    );
  }
  if (logoData) {
    runs.push(
      new ImageRun({
        type: logoType,
        data: logoData,
        // Custom logos are a touch taller; the bundled wordmark is a wide banner.
        transformation: customLogo
          ? { width: 188, height: 56 }
          : { width: 188, height: 44 },
      })
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: runs,
    })
  );
  return new Header({ children });
}

function buildFooter(brand?: DocxBrand): Footer {
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        border: {
          top: { style: BorderStyle.SINGLE, size: 4, color: "E5E7EB", space: 6 },
        },
        children: [
          new TextRun({
            text: `${brand?.appName || "Rainstream Technologies"}      `,
            size: 16,
            color: MUTED,
          }),
          new TextRun({ children: ["Page ", PageNumber.CURRENT], size: 16, color: MUTED }),
        ],
      }),
    ],
  });
}

export async function markdownToDocx(
  title: string,
  markdown: string,
  brand?: DocxBrand
): Promise<Buffer> {
  const lines = (markdown || "").replace(/\r\n/g, "\n").split("\n");
  const children: (Paragraph | Table)[] = [];
  let i = 0;
  let seenTitle = false;
  let sectionCount = 0; // number of "## " sections seen, for page breaks

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    // fenced code block (``` ... ```) -> monospace, lightly shaded lines
    if (/^\s*```/.test(line)) {
      i++; // skip opening fence
      while (i < lines.length && !/^\s*```/.test(lines[i])) {
        children.push(
          new Paragraph({
            shading: { fill: "F3F4F6" },
            spacing: { after: 0 },
            children: [
              new TextRun({ text: lines[i] || " ", font: "Consolas", size: 20, color: INK }),
            ],
          })
        );
        i++;
      }
      if (i < lines.length) i++; // skip closing fence
      children.push(new Paragraph({ text: "" }));
      continue;
    }

    // horizontal rule
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      children.push(new Paragraph({ text: "" }));
      i++;
      continue;
    }

    // heading
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      const level = Math.min(h[1].length, 4);
      const size = HEADING_SIZES[level - 1];
      const isTitle = level === 1 && !seenTitle;
      if (isTitle) seenTitle = true;
      // Start every main section ("## ") on its own page, except the first one,
      // which shares the opening page with the document title.
      const isSection = level === 2;
      const pageBreakBefore = isSection && sectionCount++ > 0;
      children.push(
        new Paragraph({
          alignment: isTitle ? AlignmentType.CENTER : AlignmentType.LEFT,
          pageBreakBefore,
          // Title gets breathing room from the top of the page.
          spacing: { before: isTitle ? 360 : 240, after: 100 },
          children: [
            new TextRun({
              text: h[2],
              bold: true,
              size,
              color: "000000", // all headings render black
            }),
          ],
        })
      );
      i++;
      continue;
    }

    // table
    if (line.trim().startsWith("|")) {
      const tbl: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tbl.push(lines[i]);
        i++;
      }
      children.push(buildTable(tbl));
      children.push(new Paragraph({ text: "" }));
      continue;
    }

    // bullet list
    if (/^\s*[-*+]\s+/.test(line)) {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 40 },
          children: inlineRuns(line.replace(/^\s*[-*+]\s+/, "")),
        })
      );
      i++;
      continue;
    }

    // ordered list (keep the number text for reliability)
    const ol = /^\s*(\d+[.)])\s+(.*)$/.exec(line);
    if (ol) {
      children.push(
        new Paragraph({
          spacing: { before: 40 },
          indent: { left: 360 },
          children: [
            new TextRun({ text: `${ol[1]} `, bold: true, size: BODY_SIZE }),
            ...inlineRuns(ol[2]),
          ],
        })
      );
      i++;
      continue;
    }

    // paragraph
    children.push(
      new Paragraph({ spacing: { after: 80 }, children: inlineRuns(line) })
    );
    i++;
  }

  const doc = new Document({
    creator: brand?.appName || "Rainstream Technologies",
    title,
    styles: {
      default: { document: { run: { font: "Calibri", size: BODY_SIZE } } },
    },
    sections: [
      {
        properties: {
          page: { margin: { top: 1440, bottom: 1440, left: 1080, right: 1080 } },
        },
        headers: { default: buildHeader(brand) },
        footers: { default: buildFooter(brand) },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}
