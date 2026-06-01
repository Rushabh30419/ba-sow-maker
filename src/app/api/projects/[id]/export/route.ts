import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { markdownToDocx } from "@/lib/docx";
import { STEPS, isValidStep } from "@/lib/steps";

export const dynamic = "force-dynamic";

const STEP_TITLES: Record<string, string> = {
  questions: "Technical Questions",
  sow: "Statement of Work",
  milestones: "Milestones & Delivery Plan",
};

// GET /api/projects/[id]/export?step=sow   -> one deliverable as .docx
// GET /api/projects/[id]/export?step=all   -> all deliverables combined as .docx
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const step = req.nextUrl.searchParams.get("step") || "all";

  const project = await prisma.project.findUnique({
    where: { id: params.id },
    include: { steps: true },
  });
  if (!project) return new Response("not found", { status: 404 });

  const byKey: Record<string, string> = {};
  project.steps.forEach((s) => {
    if (s.content) byKey[s.stepKey] = s.content;
  });

  let title: string;
  let markdown: string;

  if (step === "all") {
    title = `${project.name} - Project Pack`;
    const parts: string[] = [`# ${project.name}`];
    if (project.clientName) parts.push(`Client: ${project.clientName}`);
    for (const s of STEPS) {
      if (byKey[s.key]) {
        parts.push("", "---", "", byKey[s.key]);
      }
    }
    markdown = parts.join("\n");
    if (Object.keys(byKey).length === 0) {
      return new Response("nothing generated yet", { status: 400 });
    }
  } else {
    if (!isValidStep(step)) return new Response("invalid step", { status: 400 });
    if (!byKey[step]) return new Response("step not generated", { status: 400 });
    title = `${project.name} - ${STEP_TITLES[step]}`;
    markdown = byKey[step];
  }

  const buffer = await markdownToDocx(title, markdown);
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
