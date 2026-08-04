"use client";

import React from "react";

interface Tab {
  id: string;
  label: string;
}

interface TabsProps {
  tabs: Tab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  className?: string;
}

export default function Tabs({ tabs, activeTab, onTabChange, className = "" }: TabsProps) {
  return (
    <div className={`border-b border-hair ${className}`} role="tablist">
      <nav className="flex gap-1 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`relative px-4 py-3 text-sm font-semibold whitespace-nowrap transition
              ${activeTab === tab.id ? "text-primary" : "text-muted hover:text-primary"}
            `}
          >
            {tab.label}
            {activeTab === tab.id && (
              <span
                className="absolute left-4 right-4 -bottom-px h-0.5 rounded-full bg-[var(--brand-primary)]"
                aria-hidden="true"
              />
            )}
          </button>
        ))}
      </nav>
    </div>
  );
}
