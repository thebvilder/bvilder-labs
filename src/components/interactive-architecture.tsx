"use client";

import { ArrowDown, ArrowRight, Layers, ShieldCheck } from "lucide-react";
import { useState } from "react";
import type { Project } from "@/lib/content-schema";

type ArchitectureLayer = Project["architecture"]["layers"][number];

export function InteractiveArchitecture({
  layers,
}: {
  layers: ArchitectureLayer[];
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const activeLayer = layers[selectedIndex] ?? layers[0];

  if (!activeLayer) return null;

  return (
    <div className="space-y-6">
      {/* Interactive Data-Flow Pipeline Bar */}
      <div
        role="tablist"
        aria-label="Interactive system architecture layers"
        className="grid gap-3 md:grid-cols-4"
      >
        {layers.map((layer, index) => {
          const active = index === selectedIndex;
          return (
            <div key={layer.layer} className="relative flex items-stretch">
              <button
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedIndex(index)}
                className={`flex w-full flex-col justify-between border p-4 text-left transition-colors ${
                  active
                    ? "border-[var(--color-brass)] bg-[var(--color-surface-elevated)]"
                    : "border-[var(--color-rule)] bg-[var(--color-surface)] hover:border-[var(--color-rule-strong)]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-[10px] tracking-[0.16em] uppercase ${
                        active ? "text-[var(--color-brass)]" : "text-[var(--color-ivory-subtle)]"
                      }`}
                    >
                      Stage 0{index + 1}
                    </span>
                    <Layers
                      className={`h-3.5 w-3.5 ${
                        active ? "text-[var(--color-brass)]" : "text-[var(--color-ivory-subtle)]"
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2.5 text-sm font-medium text-[var(--color-ivory)]">
                    {layer.layer.replace(/^\d+\.\s*/, "")}
                  </p>
                </div>

                <p className="mt-3 font-mono text-[10px] text-[var(--color-ivory-subtle)]">
                  {layer.components.length} modules
                </p>
              </button>

              {index < layers.length - 1 ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none hidden items-center justify-center pl-1 text-[var(--color-brass)] md:flex"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Selected Layer Detail Panel */}
      <div
        role="tabpanel"
        aria-label={activeLayer.layer}
        className="border border-[var(--color-rule-strong)] bg-[var(--color-surface)] p-6 sm:p-8"
      >
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--color-rule)] pb-5 sm:flex-row sm:items-center">
          <div>
            <p className="font-mono text-[11px] tracking-[0.16em] text-[var(--color-brass)] uppercase">
              Active Architectural Layer · 0{selectedIndex + 1} / 0{layers.length}
            </p>
            <h3 className="font-editorial mt-2 text-2xl font-normal text-[var(--color-ivory)]">
              {activeLayer.layer}
            </h3>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--color-ivory-muted)]">
            {selectedIndex > 0 ? (
              <button
                type="button"
                onClick={() => setSelectedIndex((i) => Math.max(0, i - 1))}
                className="border border-[var(--color-rule)] px-3 py-1.5 hover:border-[var(--color-brass)] hover:text-[var(--color-ivory)]"
              >
                ← Upstream
              </button>
            ) : null}
            {selectedIndex < layers.length - 1 ? (
              <button
                type="button"
                onClick={() =>
                  setSelectedIndex((i) => Math.min(layers.length - 1, i + 1))
                }
                className="border border-[var(--color-rule)] px-3 py-1.5 hover:border-[var(--color-brass)] hover:text-[var(--color-ivory)]"
              >
                Downstream →
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-12">
          <div className="md:col-span-7">
            <p className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
              Active Components &amp; Data Flow
            </p>
            <ul className="mt-3 space-y-2.5">
              {activeLayer.components.map((component, idx) => (
                <li
                  key={component}
                  className="flex items-center justify-between border border-[var(--color-rule)] bg-[var(--color-canvas)] px-4 py-3 text-sm text-[var(--color-ivory)]"
                >
                  <span>{component}</span>
                  <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)]">
                    MOD-0{idx + 1}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col justify-between border border-[var(--color-rule)] bg-[var(--color-canvas)] p-5 md:col-span-5">
            <div>
              <div className="flex items-center gap-2 text-[var(--color-sage)]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span className="font-mono text-[10px] tracking-[0.16em] uppercase">
                  Trust &amp; Security Boundary
                </span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                {activeLayer.boundaryNote}
              </p>
            </div>

            {selectedIndex < layers.length - 1 ? (
              <div className="mt-6 flex items-center gap-2 border-t border-[var(--color-rule)] pt-4 font-mono text-[10px] text-[var(--color-ivory-subtle)]">
                <ArrowDown className="h-3.5 w-3.5 text-[var(--color-brass)]" aria-hidden="true" />
                <span>
                  Flows into: {layers[selectedIndex + 1]?.layer.replace(/^\d+\.\s*/, "")}
                </span>
              </div>
            ) : (
              <div className="mt-6 border-t border-[var(--color-rule)] pt-4 font-mono text-[10px] text-[var(--color-sage)]">
                Terminal delivery &amp; verification surface
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
