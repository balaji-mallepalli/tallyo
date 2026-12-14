import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { db, users } from "@/db";
import { getReportByShareToken } from "@/lib/reports";
import { formatMoney } from "@/lib/policy";
import { Logo, StatusBadge, FlagChip } from "@/components/ui";
import { ApprovalPanel, ApproverFlagButton } from "@/components/ApprovalPanel";

export const metadata: Metadata = {
  title: "Approve expense report · Tallyo",
  robots: { index: false },
};

export default async function ApprovePage({
  params,
}: {
  params: Promise<{ shareToken: string }>;
}) {
  const { shareToken } = await params;
  const detail = await getReportByShareToken(shareToken);
  if (!detail) notFound();
  const { report, expenses, flags, totals } = detail;
  const [owner] = await db()
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, report.userId))
    .limit(1);
  const open = report.status === "submitted";

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
          <Logo />
          <span className="text-xs text-muted">Approval request</span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">
        <p className="text-sm text-muted">
          {owner?.name ?? "An employee"} submitted an expense report
          {report.submittedAt &&
            ` on ${report.submittedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{report.title}</h1>
          <StatusBadge status={report.status} />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Vendor</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  {open && <th className="w-[90px]" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {expenses.map((e) => (
                  <tr key={e.id} className={`align-top ${e.flaggedByApprover ? "bg-danger-soft/40" : ""}`}>
                    <td className="num whitespace-nowrap px-4 py-3 text-muted">
                      {e.date
                        ? new Date(e.date + "T00:00:00Z").toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            timeZone: "UTC",
                          })
                        : "No date"}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{e.vendor || "Unknown vendor"}</p>
                      {e.notes && <p className="text-xs text-muted">{e.notes}</p>}
                      {(flags[e.id]?.length ?? 0) > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {flags[e.id].map((f) => (
                            <FlagChip key={f.code} flag={f} />
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted">{e.category}</td>
                    <td className="num whitespace-nowrap px-4 py-3 text-right font-medium">
                      {formatMoney(e.amount, e.currency)}
                    </td>
                    {open && (
                      <td className="px-2 py-2.5 text-right">
                        <ApproverFlagButton
                          shareToken={shareToken}
                          expenseId={e.id}
                          flagged={e.flaggedByApprover}
                        />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-line bg-paper/50">
                  <td colSpan={3} className="px-4 py-3 font-medium">
                    Total
                  </td>
                  <td className="num px-4 py-3 text-right font-semibold">
                    {totals.map((t) => (
                      <div key={t.currency}>{formatMoney(t.amount, t.currency)}</div>
                    ))}
                  </td>
                  {open && <td />}
                </tr>
              </tfoot>
            </table>
          </div>

          <ApprovalPanel
            shareToken={shareToken}
            status={report.status}
            approverName={report.approverName}
            approverComment={report.approverComment}
            flaggedCount={expenses.filter((e) => (flags[e.id]?.length ?? 0) > 0).length}
          />
        </div>
      </main>
    </div>
  );
}
