import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { audit } from "@/lib/audit";
import { listContexts, createContext } from "@/lib/chat";
import { createContextSchema } from "@/lib/validation";
import { serialize } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = route<Params>({}, async ({ params, userId }) => ({
  contexts: await listContexts(userId, params.id),
}));

export const POST = route<Params, { name: string }>(
  { body: createContextSchema },
  async ({ params, userId, body, req }) => {
    const context = await createContext(userId, params.id, body.name);

    await audit({
      action: "chat.context_created",
      actorId: userId,
      orgId: context.orgId,
      tenantId: context.tenantId,
      targetType: "chat_context",
      targetId: context.id,
      metadata: { projectId: params.id, name: context.name },
      req,
    });

    return NextResponse.json({ context: serialize(context) }, { status: 201 });
  }
);
