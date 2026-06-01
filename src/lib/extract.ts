// Extract plain text from an uploaded file buffer based on its type.
// Heavy parsers (pdf-parse, mammoth) are imported dynamically so they only
// load on the server when actually needed.

export async function extractText(
  buffer: Buffer,
  filename: string,
  mimeType?: string | null
): Promise<string> {
  const name = filename.toLowerCase();
  const type = (mimeType || "").toLowerCase();

  if (type.includes("pdf") || name.endsWith(".pdf")) {
    // Import the internal parser directly: the package's index.js runs debug
    // code at import time that reads a bundled test PDF and crashes under ESM.
    // @ts-expect-error - deep import has no bundled types
    const pdfParse = (await import("pdf-parse/lib/pdf-parse.js")).default;
    const data = await pdfParse(buffer);
    return clean(data.text);
  }

  if (
    name.endsWith(".docx") ||
    type.includes("openxmlformats-officedocument.wordprocessingml")
  ) {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer });
    return clean(value);
  }

  if (type.includes("html") || name.endsWith(".html") || name.endsWith(".htm")) {
    return clean(stripHtml(buffer.toString("utf8")));
  }

  // Plain text, markdown, csv, json, etc.
  return clean(buffer.toString("utf8"));
}

export function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function clean(s: string): string {
  return s.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
