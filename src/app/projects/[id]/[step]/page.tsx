"use client";

import { useEffect } from "react";
import { useRouter, useParams } from "next/navigation";

export default function StepRedirect() {
  const router = useRouter();
  const { id, step } = useParams();

  useEffect(() => {
    router.replace(`/projects/${id}`);
  }, [router, id, step]);

  return (
    <main className="w-full min-h-screen bg-slate-100 flex items-center justify-center">
      <div className="text-center">
        <div className="spinner-lg mx-auto mb-4"></div>
        <p className="text-slate-500">
          <i className="fa-solid fa-arrow-right mr-1"></i> Redirecting...
        </p>
      </div>
    </main>
  );
}
