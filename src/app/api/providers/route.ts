import { NextResponse } from "next/server";
import { availableProviders } from "@/lib/providers";

export const dynamic = "force-dynamic";

// Lists only the providers whose API key is configured in the environment.
export async function GET() {
  return NextResponse.json({ providers: availableProviders() });
}
