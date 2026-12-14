import Link from "next/link";
import type { Report } from "@/db";
import type { Flag } from "@/lib/policy";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 font-semibold tracking-tight">
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
        <path
          d="M5 3h14v18l-2.33-1.5L14.33 21 12 19.5 9.67 21 7.33 19.5 5 21V3z"
          fill="var(--color-accent)"
        />
        <path
          d="M8.5 11.5l2.3 2.3 4.7-4.8"
          fill="none"
          stroke="white"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-[17px]">tallyo</span>
    </Link>
  );
}

const STATUS_STYLES: Record<Report["status"], string> = {
  draft: "bg-black/[0.05] text-muted",
  submitted: "bg-info-soft text-info",
  approved: "bg-accent-soft text-accent",
  rejected: "bg-danger-soft text-danger",
};

const STATUS_LABEL: Record<Report["status"], string> = {
  draft: "Draft",
  submitted: "Awaiting approval",
  approved: "Approved",
  rejected: "Sent back",
};

export function StatusBadge({ status }: { status: Report["status"] }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export function FlagChip({ flag }: { flag: Flag }) {
  const cls =
    flag.severity === "block" ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn";
  return (
    <span className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium ${cls}`}>
      {flag.label}
    </span>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-lg border border-line bg-surface ${className}`}>{children}</div>
  );
}
