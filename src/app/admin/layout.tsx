"use client";

import { useEffect, useState } from "react";
import { SpinnerInline, PageLoader } from "@/components/LoadingSpinner";
import Link from "next/link";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setRole(d.user?.role || null))
      .catch(() => setRole(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoader message="Loading admin panel..." />;
  if (role !== "admin") {
    return (
      <main className="w-full min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="text-center">
          <i className="fa-solid fa-lock text-red-400 text-4xl mb-4"></i>
          <p className="text-red-600 font-semibold text-lg">Access denied.</p>
          <Link href="/projects" className="text-sm text-violet-600 hover:underline mt-4 inline-block">
            <i className="fa-solid fa-arrow-left mr-1"></i> Back to Projects
          </Link>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
