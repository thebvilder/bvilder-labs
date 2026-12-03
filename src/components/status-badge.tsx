type BadgeVariant =
  | "Shipped"
  | "In Development"
  | "Research"
  | "Archived"
  | "Shipped Prototype"
  | "Active Concept"
  | "Technical Spike"
  | "verified"
  | "partial"
  | "pending";

const STYLES: Record<BadgeVariant, { dot: string; text: string; border: string }> = {
  Shipped: {
    dot: "bg-[var(--color-sage)]",
    text: "text-[var(--color-sage)]",
    border: "border-[color:rgba(125,184,146,0.28)]",
  },
  "Shipped Prototype": {
    dot: "bg-[var(--color-sage)]",
    text: "text-[var(--color-sage)]",
    border: "border-[color:rgba(125,184,146,0.28)]",
  },
  verified: {
    dot: "bg-[var(--color-sage)]",
    text: "text-[var(--color-sage)]",
    border: "border-[color:rgba(125,184,146,0.28)]",
  },
  "In Development": {
    dot: "bg-[var(--color-brass)]",
    text: "text-[var(--color-brass)]",
    border: "border-[color:rgba(212,163,106,0.3)]",
  },
  "Active Concept": {
    dot: "bg-[var(--color-brass)]",
    text: "text-[var(--color-brass)]",
    border: "border-[color:rgba(212,163,106,0.3)]",
  },
  partial: {
    dot: "bg-[var(--color-amber)]",
    text: "text-[var(--color-amber)]",
    border: "border-[color:rgba(217,155,82,0.3)]",
  },
  Research: {
    dot: "bg-[var(--color-ivory-muted)]",
    text: "text-[var(--color-ivory-muted)]",
    border: "border-[var(--color-rule-strong)]",
  },
  "Technical Spike": {
    dot: "bg-[var(--color-ivory-muted)]",
    text: "text-[var(--color-ivory-muted)]",
    border: "border-[var(--color-rule-strong)]",
  },
  pending: {
    dot: "bg-[var(--color-ivory-subtle)]",
    text: "text-[var(--color-ivory-muted)]",
    border: "border-[var(--color-rule)]",
  },
  Archived: {
    dot: "bg-[var(--color-ivory-subtle)]",
    text: "text-[var(--color-ivory-subtle)]",
    border: "border-[var(--color-rule)]",
  },
};

export function StatusBadge({
  status,
  label,
}: {
  status: BadgeVariant;
  label?: string;
}) {
  const style = STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-2 border px-2.5 py-1 font-mono text-[11px] tracking-[0.12em] uppercase ${style.border} ${style.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      <span>{label ?? status}</span>
    </span>
  );
}
