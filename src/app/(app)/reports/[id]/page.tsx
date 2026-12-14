import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { AppError, getReport } from "@/lib/reports";
import { ReportEditor } from "@/components/ReportEditor";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  let detail;
  try {
    detail = await getReport(user.id, id);
  } catch (e) {
    if (e instanceof AppError) notFound();
    throw e;
  }

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = process.env.APP_URL?.replace(/\/$/, "") || `${proto}://${host}`;

  return (
    <ReportEditor
      report={{
        id: detail.report.id,
        title: detail.report.title,
        status: detail.report.status,
        approverName: detail.report.approverName,
        approverComment: detail.report.approverComment,
        decidedAt: detail.report.decidedAt?.toISOString() ?? null,
        submittedAt: detail.report.submittedAt?.toISOString() ?? null,
        approvalUrl: `${origin}/approve/${detail.report.shareToken}`,
      }}
      expenses={detail.expenses.map((e) => ({
        id: e.id,
        vendor: e.vendor,
        date: e.date,
        amount: e.amount,
        currency: e.currency,
        category: e.category,
        notes: e.notes,
        flaggedByApprover: e.flaggedByApprover,
      }))}
      flags={detail.flags}
      totals={detail.totals}
    />
  );
}
