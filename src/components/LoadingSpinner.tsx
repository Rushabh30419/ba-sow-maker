"use client";

import React from "react";

export function Spinner({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const cls = size === "sm" ? "spinner-sm" : size === "lg" ? "spinner-lg" : "spinner-md";
  return (
    <div className="flex items-center justify-center">
      <div className={cls}></div>
    </div>
  );
}

export function PageLoader({ message = "Loading..." }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] anim-fade-in">
      <div className="spinner-lg mb-4"></div>
      <p className="text-slate-500 font-medium">{message}</p>
    </div>
  );
}

export function SkeletonBlock() {
  return (
    <div className="space-y-3 p-4">
      <div className="skeleton-bar h-6 w-3/4"></div>
      <div className="skeleton-bar h-4 w-full"></div>
      <div className="skeleton-bar h-4 w-5/6"></div>
      <div className="skeleton-bar h-4 w-2/3"></div>
    </div>
  );
}

export function SpinnerInline() {
  return <div className="spinner-sm inline-block align-middle"></div>;
}
