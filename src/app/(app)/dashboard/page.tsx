import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listReports } from "@/lib/reports";
import { formatMoney } from "@/lib/policy";
import { Card, StatusBadge } from "@/components/ui";
import { createReportAction } from "@/app/actions";

export default async function Dashboard() {
  const user = await requireUser();
  const reports = await listReports(user.id);

  const pending = reports.filter((r) => r.status === "submitted").length;
  const needsFix = reports.filter((r) => r.status === "rejected").length;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Expense reports</h1>
          <p className="mt-1 text-sm text-muted">
            {reports.length === 0
              ? "Nothing here yet."
              : `${reports.length} report${reports.length === 1 ? "" : "s"} · ${pending} awaiting approval · ${needsFix} sent back`}
          </p>
        </div>
        <form action={createReportAction} className="flex gap-2">
          <input name="title" placeholder="New report name" className="field w-56" />
          <button className="btn btn-secondary">New report</button>
        </form>
      </div>

      {reports.length === 0 ? (
        <Card className="mt-8 p-8">
          <h2 className="text-lg font-semibold">Add your first receipts from Claude</h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-muted">
            <li>
              Connect Tallyo to Claude from{" "}
              <Link href="/settings" className="font-medium text-accent hover:underline">
                Connect Claude
              </Link>
              .
            </li>
            <li>In Claude, attach receipt photos and say: “Add these to my Tallyo report ‘Client trip’.”</li>
            <li>Come back here to review, edit and submit for approval.</li>
          </ol>
        </Card>
      ) : (
        <Card className="mt-6 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-5 py-3 font-medium">Report</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Items</th>
                <th className="px-5 py-3 font-medium">Needs review</th>
                <th className="px-5 py-3 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {reports.map((r) => (
                <tr key={r.id} className="hover:bg-paper/60">
                  <td className="px-5 py-3.5">
                    <Link href={`/reports/${r.id}`} className="font-medium hover:text-accent">
                      {r.title}
                    </Link>
                    <p className="text-xs text-muted">
                      Updated {r.updatedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </p>
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="num px-5 py-3.5">{r.expenseCount}</td>
                  <td className="px-5 py-3.5">
                    {r.flagCount > 0 ? (
                      <span className="text-warn">{r.flagCount} flagged</span>
                    ) : (
                      <span className="text-muted">None</span>
                    )}
                  </td>
                  <td className="num px-5 py-3.5 text-right font-medium">
                    {r.totals.length === 0
                      ? formatMoney(0, "INR")
                      : r.totals.map((t) => formatMoney(t.amount, t.currency)).join(" + ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
