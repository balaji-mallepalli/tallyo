import { getSessionUserId } from "@/lib/auth";
import { AppError, getReport } from "@/lib/reports";

function esc(v: string | number | null | undefined) {
  const s = v === null || v === undefined ? "" : String(v);
  // neutralise spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const userId = await getSessionUserId();
  if (!userId) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  try {
    const d = await getReport(userId, id);
    const header = ["Date", "Vendor", "Category", "Notes", "Currency", "Amount", "Policy flags"];
    const rows = d.expenses.map((e) => [
      e.date,
      e.vendor,
      e.category,
      e.notes,
      e.currency,
      e.amount,
      (d.flags[e.id] ?? []).map((f) => f.label).join("; "),
    ]);
    const csv = [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
    const filename = d.report.title.replace(/[^a-z0-9-_ ]/gi, "").trim().replace(/\s+/g, "-") || "report";
    return new Response("﻿" + csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.csv"`,
      },
    });
  } catch (e) {
    if (e instanceof AppError) return new Response("Not found", { status: 404 });
    throw e;
  }
}
