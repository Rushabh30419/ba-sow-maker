import { route } from "@/lib/api";
import { serialize } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { getBillingSummary, updateBilling, changedBillingFields } from "@/lib/billing";
import { updateBillingSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

type Params = { orgId: string };
type Body = {
  plan?: string;
  monthlyCostLimitUsd?: number | null;
  billingEmail?: string | null;
};

export const GET = route<Params>({}, async ({ params, userId }) =>
  serialize(await getBillingSummary(userId, params.orgId))
);

export const PATCH = route<Params, Body>(
  { body: updateBillingSchema },
  async ({ params, userId, body, req }) => {
    const summary = await updateBilling(userId, params.orgId, body);

    await audit({
      action: "org.billing_changed",
      actorId: userId,
      orgId: params.orgId,
      targetType: "organization",
      targetId: params.orgId,
      // Which fields changed and the resulting plan. A billing email is
      // personal data and a limit is commercially sensitive; neither belongs in
      // a log with a wider read audience than billing itself.
      metadata: { fields: changedBillingFields(body), plan: summary.planKey },
      req,
    });

    return serialize(summary);
  }
);
