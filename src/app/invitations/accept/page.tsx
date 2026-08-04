"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageLoader } from "@/components/LoadingSpinner";
import Link from "next/link";

function AcceptInvitation() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");

  const [state, setState] = useState<"working" | "done" | "error">("working");
  const [message, setMessage] = useState("Checking your invitation...");

  useEffect(() => {
    if (!token) {
      setState("error");
      setMessage("This link is missing its invitation token.");
      return;
    }

    (async () => {
      try {
        const res = await fetch("/api/invitations/accept", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const data = await res.json().catch(() => ({}));

        if (res.status === 401) {
          // Accepting requires a session, and the invited address must match
          // the signed-in account. Send them to sign in and come back here.
          router.replace(`/login?next=${encodeURIComponent(`/invitations/accept?token=${token}`)}`);
          return;
        }
        if (!res.ok) throw new Error(data.error || "That invitation could not be accepted.");

        setState("done");
        setMessage("You have joined the organization.");
        setTimeout(() => router.replace("/projects"), 1500);
      } catch (e) {
        setState("error");
        setMessage(e instanceof Error ? e.message : "That invitation could not be accepted.");
      }
    })();
  }, [token, router]);

  return (
    <main className="hero-mesh flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-md p-8 text-center">
        <i
          className={
            state === "done"
              ? "fa-solid fa-circle-check mb-4 text-3xl text-emerald-500"
              : state === "error"
                ? "fa-solid fa-circle-exclamation mb-4 text-3xl text-[var(--danger)]"
                : "fa-solid fa-spinner fa-spin mb-4 text-3xl text-[var(--brand-secondary)]"
          }
        />
        <p className="text-sm font-semibold text-primary">{message}</p>
        {state === "error" && (
          <Link href="/projects" className="mt-5 inline-block text-sm text-[var(--brand-secondary)] hover:underline">
            Go to your projects
          </Link>
        )}
      </div>
    </main>
  );
}

export default function AcceptInvitationPage() {
  return (
    <Suspense fallback={<PageLoader message="Loading invitation..." />}>
      <AcceptInvitation />
    </Suspense>
  );
}
