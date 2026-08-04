import { route } from "@/lib/api";
import { serialize } from "@/lib/prisma";
import { listMessages, sendMessage } from "@/lib/chat";
import { sendMessageSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Params = { id: string; ctxId: string };
type Body = { content: string; useWebSearch?: boolean };

export const GET = route<Params>({}, async ({ params, userId }) => ({
  messages: serialize(await listMessages(userId, params.id, params.ctxId)),
}));

// A chat turn costs a provider call, so it is rate limited more tightly than a
// plain read. Provider failures surface as the UpstreamError the engine throws,
// which the factory renders as a 502.
export const POST = route<Params, Body>(
  { body: sendMessageSchema, rateLimit: { limit: 120, windowSeconds: 3600 } },
  async ({ params, userId, body }) => {
    const { message } = await sendMessage(userId, params.id, params.ctxId, body);
    return { message };
  }
);
