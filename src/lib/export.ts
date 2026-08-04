import { prisma } from "./prisma";
import { requireProjectAccess } from "./project-access";
import { resolveSettings } from "./settings";
import { markdownToDocx, decodeDataUrl, type DocxBrand } from "./docx";
import { markdownToPdf } from "./pdf";
import { BadRequestError, ForbiddenError, NotFoundError } from "./errors";

// ─────────────────────────────────────────────────────────────────────────────
//  Export engine.
//
//  Turns a project's deliverables into a downloadable file. Three formats share
//  one assembly step: the markdown is built once and only the rendering differs.
//
//  Exporting is the moment a client's confidential material leaves the system,
//  which is why it is audited by the route and why the format is validated
//  rather than defaulted.
// ─────────────────────────────────────────────────────────────────────────────

export const EXPORT_FORMATS = ["docx", "pdf", "md"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export function isExportFormat(value: string): value is ExportFormat {
  return (EXPORT_FORMATS as readonly string[]).includes(value);
}

const CONTENT_TYPES: Record<ExportFormat, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
  md: "text/markdown; charset=utf-8",
};

export interface ExportResult {
  body: Uint8Array | string;
  contentType: string;
  filename: string;
  /** RFC 6266 value, ASCII fallback plus a UTF-8 form for clients that read it. */
  contentDisposition: string;
  bytes: number;
}

/**
 * Build a Content-Disposition that survives a non-ASCII project name.
 *
 * The ASCII fallback used to be the only form, and it is built by deleting
 * every character outside `[\w.\- ]`. A project named in Chinese, Arabic or
 * Cyrillic therefore downloaded as `.docx` with no name at all. The stripping
 * still happens, because that fallback is also what keeps a newline or a quote
 * out of the header, but `filename*` carries the real name for anything modern.
 */
export function contentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "_");
  const safe = ascii.replace(/^[._]+/, "") || "export";
  return `attachment; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

interface ProjectPack {
  title: string;
  markdown: string;
}

/**
 * Assemble the markdown for one deliverable or for the whole pack.
 *
 * `contents` is a Map rather than an object literal on purpose: the step key
 * comes straight from the query string, and looking `constructor` or
 * `__proto__` up in an object literal returns something truthy that is not a
 * deliverable at all.
 */
export function buildPack(
  projectName: string,
  clientName: string | null,
  contents: Map<string, string>,
  docTypes: { key: string; label: string }[],
  step: string,
  preparedBy?: string
): ProjectPack {
  if (step !== "all") {
    const content = contents.get(step);
    if (!content) throw new BadRequestError("That deliverable has not been generated yet.");
    const label = docTypes.find((d) => d.key === step)?.label ?? step;
    return { title: `${projectName} - ${label}`, markdown: content };
  }

  const included = docTypes.filter((dt) => contents.has(dt.key));
  if (included.length === 0) {
    throw new BadRequestError("Nothing has been generated for this project yet.");
  }

  const parts: string[] = [
    `# ${projectName}`,
    "",
    `**Client:** ${clientName || "-"}`,
    `**Date:** ${new Date().toISOString().slice(0, 10)}`,
  ];
  if (preparedBy) parts.push(`**Prepared by:** ${preparedBy}`);
  parts.push("", "---", "", "# Table of Contents", "");
  included.forEach((dt, i) => parts.push(`${i + 1}. ${dt.label}`));
  parts.push("", "---", "");

  for (const dt of included) {
    parts.push("", `# ${dt.label}`, "", "---", "", contents.get(dt.key)!);
  }

  return { title: `${projectName} - Project Pack`, markdown: parts.join("\n") };
}

export interface ExportOptions {
  step?: string;
  format?: string;
}

export async function exportProject(
  userId: string,
  projectId: string,
  options: ExportOptions = {}
): Promise<ExportResult> {
  await requireProjectAccess(userId, projectId, "export.run");

  const step = options.step || "all";
  const format = options.format || "docx";
  if (!isExportFormat(format)) {
    throw new BadRequestError(`Unsupported format. Accepted: ${EXPORT_FORMATS.join(", ")}`);
  }
  if (format === "pdf" && process.env.PDF_EXPORT_ENABLED === "false") {
    throw new ForbiddenError("PDF export is disabled on this deployment.");
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { steps: true },
  });
  if (!project) throw new NotFoundError("Project not found.");

  // No hardcoded fallback list. One used to stand in when this query threw,
  // which turned a database failure into a silently incomplete export.
  const docTypes = await prisma.documentType.findMany({
    where: { enabled: true },
    orderBy: { sortOrder: "asc" },
    select: { key: true, label: true },
  });

  const contents = new Map<string, string>();
  for (const s of project.steps) if (s.content) contents.set(s.stepKey, s.content);

  // The workspace brands the document, not whoever happens to be exporting it.
  const settings = await resolveSettings(userId, project.tenantId);
  const { title, markdown } = buildPack(
    project.name,
    project.clientName,
    contents,
    docTypes,
    step,
    settings.app_name
  );

  const filename = `${title}.${format}`;

  if (format === "md") {
    return {
      body: markdown,
      contentType: CONTENT_TYPES.md,
      filename,
      contentDisposition: contentDisposition(filename),
      bytes: Buffer.byteLength(markdown),
    };
  }

  const logo = decodeDataUrl(settings.logo_url);
  const watermark = decodeDataUrl(settings.watermark_url);
  const brand: DocxBrand = {
    appName: settings.app_name,
    primaryColor: settings.brand_primary,
    logo: logo?.buffer ?? null,
    logoType: logo?.type,
    watermark: watermark?.buffer ?? null,
    watermarkType: watermark?.type,
  };

  const buffer =
    format === "pdf"
      ? await markdownToPdf(title, markdown, {
          appName: brand.appName,
          primaryColor: brand.primaryColor,
          logo: brand.logo,
        })
      : await markdownToDocx(title, markdown, brand);

  return {
    body: new Uint8Array(buffer),
    contentType: CONTENT_TYPES[format],
    filename,
    contentDisposition: contentDisposition(filename),
    bytes: buffer.length,
  };
}
