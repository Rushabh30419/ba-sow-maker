import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { markdownToDocx, decodeDataUrl, type DocxBrand } from "@/lib/docx";
import { markdownToPdf, type PdfBrand } from "@/lib/pdf";
import { requireUserId } from "@/lib/auth";
import { getUserSettings } from "@/lib/settings";
import { requireProjectAccess } from "@/lib/project-access";
import { withApiErrors } from "@/lib/api";

export const dynamic = "force-dynamic";

async function getDocTypes(): Promise<{ key: string; label: string; sortOrder: number }[]> {
  try {
    const types = await prisma.documentType.findMany({
      where: { enabled: true },
      orderBy: { sortOrder: "asc" },
      select: { key: true, label: true, sortOrder: true },
    });
    return types;
  } catch {
    return [
      { key: "questions", label: "Technical Questions", sortOrder: 1 },
      { key: "sow", label: "Statement of Work", sortOrder: 2 },
      { key: "milestones", label: "Milestones & Delivery Plan", sortOrder: 3 },
    ];
  }
}

async function handleGET(req: NextRequest, { params }: { params: { id: string } }) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return new Response("Unauthorized", { status: 401 });
  }
  const step = req.nextUrl.searchParams.get("step") || "all";
  const format = req.nextUrl.searchParams.get("format") || "docx";

  await requireProjectAccess(userId, params.id, "export.run");

  const project = await prisma.project.findUnique({
    where: { id: params.id },
    include: { steps: true },
  });
  if (!project) return new Response("not found", { status: 404 });

  const settings = await getUserSettings(userId);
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

  const byKey: Record<string, string> = {};
  project.steps.forEach((s) => {
    if (s.content) byKey[s.stepKey] = s.content;
  });

  const docTypes = await getDocTypes();

  let title: string;
  let markdown: string;

  if (step === "all") {
    title = `${project.name} - Project Pack`;
    const parts: string[] = [];
    // Cover page
    parts.push(`# ${project.name}`);
    parts.push("");
    parts.push("**Client:** " + (project.clientName || "—"));
    parts.push("**Date:** " + new Date().toISOString().slice(0, 10));
    if (settings.app_name) parts.push(`**Prepared by:** ${settings.app_name}`);
    parts.push("");
    parts.push("---");
    parts.push("");
    // Table of contents
    parts.push("# Table of Contents");
    parts.push("");
    const tocItems = docTypes.filter((dt) => byKey[dt.key]);
    tocItems.forEach((dt, i) => {
      parts.push(`${i + 1}. ${dt.label}`);
    });
    parts.push("");
    parts.push("---");
    parts.push("");
    // Each document
    for (const dt of docTypes) {
      if (byKey[dt.key]) {
        parts.push("", `# ${dt.label}`, "", "---", "", byKey[dt.key]);
      }
    }
    markdown = parts.join("\n");
    if (Object.keys(byKey).length === 0) {
      return new Response("nothing generated yet", { status: 400 });
    }
  } else {
    if (!byKey[step]) return new Response("step not generated", { status: 400 });
    const dt = docTypes.find((d) => d.key === step);
    title = `${project.name} - ${dt?.label || step}`;
    markdown = byKey[step];
  }

  if (format === "md") {
    const filename = `${title}.md`.replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "_");
    return new Response(markdown, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  }

  if (format === "pdf") {
    const pdfEnabled = process.env.PDF_EXPORT_ENABLED !== "false";
    if (!pdfEnabled) {
      return new Response("PDF export is disabled", { status: 403 });
    }
    const pdfBrand: PdfBrand = {
      appName: brand.appName,
      primaryColor: brand.primaryColor,
      logo: brand.logo,
    };
    const pdfBuffer = await markdownToPdf(title, markdown, pdfBrand);
    const filename = `${title}.pdf`.replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "_");
    return new Response(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  }

  const buffer = await markdownToDocx(title, markdown, brand);
  const body = new Uint8Array(buffer);
  const filename = `${title}.docx`.replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "_");

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

// Wrapped so a thrown AppError from an authorisation guard becomes its
// proper status rather than an unhandled 500.
export const GET = withApiErrors(handleGET);
