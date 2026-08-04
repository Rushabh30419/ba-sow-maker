// The standalone build embeds the AFM font metrics. The default build reads
// them from pdfkit/js/data at runtime, and Next.js does not trace those files
// into the server bundle, so every PDF export failed in the app with
// "ENOENT ... Helvetica.afm" while passing in tests, which resolve node_modules
// normally.
// eslint-disable-next-line @typescript-eslint/no-var-requires
import PDFDocument from "pdfkit/js/pdfkit.standalone.js";

export interface PdfBrand {
  appName?: string;
  primaryColor?: string;
  logo?: Buffer | null;
}

const BODY_SIZE = 11;
const HEADING_SIZES = [20, 16, 13, 11];
const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 60;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

function hexToRGB(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

export async function markdownToPdf(
  title: string,
  markdown: string,
  brand?: PdfBrand
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "LETTER",
      margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
      bufferPages: true,
      info: {
        Title: title,
        Author: brand?.appName || "BA SOW Maker",
        Creator: brand?.appName || "BA SOW Maker",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const primaryColor = brand?.primaryColor || "#7C3AED";
    const [r, g, b] = hexToRGB(primaryColor);

    const lines = (markdown || "").replace(/\r\n/g, "\n").split("\n");
    let i = 0;
    let firstHeading = true;

    function ensureSpace(needed: number) {
      if (doc.y + needed > PAGE_HEIGHT - MARGIN) {
        doc.addPage();
      }
    }

    while (i < lines.length) {
      const line = lines[i];

      if (!line.trim()) {
        i++;
        continue;
      }

      if (/^\s*```/.test(line)) {
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) {
          ensureSpace(16);
          doc
            .font("Courier")
            .fontSize(9)
            .fillColor("#374151")
            .text(lines[i] || " ", MARGIN + 10, doc.y, {
              width: CONTENT_WIDTH - 20,
            });
          i++;
        }
        if (i < lines.length) i++;
        doc.moveDown(0.5);
        continue;
      }

      if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
        ensureSpace(10);
        doc
          .moveTo(MARGIN, doc.y)
          .lineTo(PAGE_WIDTH - MARGIN, doc.y)
          .strokeColor("#D1D5DB")
          .lineWidth(0.5)
          .stroke();
        doc.moveDown(0.5);
        i++;
        continue;
      }

      const h = /^(#{1,6})\s+(.*)$/.exec(line);
      if (h) {
        const level = Math.min(h[1].length, 4);
        const size = HEADING_SIZES[level - 1];
        const isTitle = level === 1 && firstHeading;
        if (isTitle) firstHeading = false;
        if (level === 2 && !firstHeading) {
          doc.addPage();
        } else {
          ensureSpace(size * 2 + 20);
        }
        doc
          .font("Helvetica-Bold")
          .fontSize(size)
          .fillColor(isTitle ? `rgb(${r},${g},${b})` : "#111827")
          .text(h[2], MARGIN, doc.y, {
            width: CONTENT_WIDTH,
            align: isTitle ? "center" : "left",
          });
        doc.moveDown(0.5);
        i++;
        continue;
      }

      if (line.trim().startsWith("|")) {
        const tblRows: string[][] = [];
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          const cells = lines[i]
            .trim()
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((c) => c.trim());
          const isDivider = cells.every((c) => /^:?-{2,}:?$/.test(c));
          if (!isDivider) tblRows.push(cells);
          i++;
        }
        if (tblRows.length > 0) {
          const nCols = Math.max(1, ...tblRows.map((r) => r.length));
          const colWidth = CONTENT_WIDTH / nCols;
          const rowHeight = 22;

          for (let ri = 0; ri < tblRows.length; ri++) {
            ensureSpace(rowHeight + 4);
            const row = tblRows[ri];
            const y = doc.y;

            doc
              .rect(MARGIN, y, CONTENT_WIDTH, rowHeight)
              .fill(ri === 0 ? "#F3F4F6" : "#FFFFFF");

            for (let ci = 0; ci < nCols; ci++) {
              const cellText = row[ci] || "";
              doc
                .font(ri === 0 ? "Helvetica-Bold" : "Helvetica")
                .fontSize(9)
                .fillColor("#111827")
                .text(cellText, MARGIN + ci * colWidth + 6, y + 5, {
                  width: colWidth - 12,
                  height: rowHeight - 4,
                  ellipsis: true,
                });
            }

            doc
              .rect(MARGIN, y, CONTENT_WIDTH, rowHeight)
              .strokeColor("#D1D5DB")
              .lineWidth(0.5)
              .stroke();

            doc.y = y + rowHeight;
          }
          doc.moveDown(0.5);
        }
        continue;
      }

      if (/^\s*[-*+]\s+/.test(line)) {
        ensureSpace(16);
        const text = line.replace(/^\s*[-*+]\s+/, "");
        doc
          .font("Helvetica")
          .fontSize(BODY_SIZE)
          .fillColor("#111827")
          .text(`  \u2022  ${stripInline(text)}`, MARGIN, doc.y, {
            width: CONTENT_WIDTH,
          });
        i++;
        continue;
      }

      const ol = /^\s*(\d+[.)])\s+(.*)$/.exec(line);
      if (ol) {
        ensureSpace(16);
        doc
          .font("Helvetica-Bold")
          .fontSize(BODY_SIZE)
          .fillColor("#111827")
          .text(`${ol[1]} `, MARGIN, doc.y, { continued: true })
          .font("Helvetica")
          .text(stripInline(ol[2]), { width: CONTENT_WIDTH - 30 });
        i++;
        continue;
      }

      ensureSpace(16);
      doc
        .font("Helvetica")
        .fontSize(BODY_SIZE)
        .fillColor("#111827")
        .text(stripInline(line), MARGIN, doc.y, {
          width: CONTENT_WIDTH,
        });
      i++;
    }

    const pages = doc.bufferedPageRange();
    for (let p = 0; p < pages.count; p++) {
      doc.switchToPage(p);
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#9CA3AF")
        .text(
          `${brand?.appName || "BA SOW Maker"}  |  Page ${p + 1}`,
          MARGIN,
          PAGE_HEIGHT - 35,
          { width: CONTENT_WIDTH, align: "center" }
        );
    }

    doc.end();
  });
}

function stripInline(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
}
