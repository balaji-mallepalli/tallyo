// Data access shared by the web app (server actions / pages) and the MCP tools.
// Every function that touches a user's data takes the userId and scopes queries to it.
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db, expenses, policies, reports, type Expense, type Report } from "@/db";
import {
  CATEGORIES,
  DEFAULT_CURRENCY,
  DEFAULT_LIMITS,
  flagsForAll,
  totalsByCurrency,
} from "./policy";
import { isUuid, newShareToken } from "./tokens";

export class AppError extends Error {}

export const EDITABLE_STATUSES: Report["status"][] = ["draft", "rejected"];

export type ExpenseInput = {
  vendor?: string;
  date?: string | null;
  amount?: number | string;
  currency?: string;
  category?: string;
  notes?: string;
};

function normalizeCategory(c: string | undefined) {
  if (!c) return "Other";
  const hit = CATEGORIES.find((x) => x.toLowerCase() === c.trim().toLowerCase());
  return hit ?? "Other";
}

function normalizeDate(d: string | null | undefined) {
  if (!d) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d.trim());
  if (!m) return null;
  const date = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : `${m[1]}-${m[2]}-${m[3]}`;
}

function normalizeAmount(a: number | string | undefined) {
  if (a === undefined || a === null || a === "") return "0";
  const n = typeof a === "number" ? a : parseFloat(String(a).replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n.toFixed(2) : "0";
}

function normalizeCurrency(c: string | undefined) {
  const v = (c ?? DEFAULT_CURRENCY).trim().toUpperCase();
  return /^[A-Z]{3}$/.test(v) ? v : DEFAULT_CURRENCY;
}

function toRow(input: ExpenseInput) {
  return {
    vendor: (input.vendor ?? "").trim().slice(0, 200),
    date: normalizeDate(input.date),
    amount: normalizeAmount(input.amount),
    currency: normalizeCurrency(input.currency),
    category: normalizeCategory(input.category),
    notes: (input.notes ?? "").trim().slice(0, 1000),
  };
}

function toPatch(input: ExpenseInput) {
  const patch: Partial<ReturnType<typeof toRow>> = {};
  if (input.vendor !== undefined) patch.vendor = input.vendor.trim().slice(0, 200);
  if (input.date !== undefined) patch.date = normalizeDate(input.date);
  if (input.amount !== undefined) patch.amount = normalizeAmount(input.amount);
  if (input.currency !== undefined) patch.currency = normalizeCurrency(input.currency);
  if (input.category !== undefined) patch.category = normalizeCategory(input.category);
  if (input.notes !== undefined) patch.notes = input.notes.trim().slice(0, 1000);
  return patch;
}

// ---------- policies ----------

export async function ensureDefaultPolicies(userId: string) {
  const rows = CATEGORIES.map((category) => ({
    userId,
    category,
    limitAmount: DEFAULT_LIMITS[category].toFixed(2),
    currency: DEFAULT_CURRENCY,
  }));
  await db().insert(policies).values(rows).onConflictDoNothing();
}

export async function getPolicies(userId: string) {
  const rows = await db().select().from(policies).where(eq(policies.userId, userId));
  const order = new Map<string, number>(CATEGORIES.map((c, i) => [c, i]));
  return rows.sort((a, b) => (order.get(a.category) ?? 99) - (order.get(b.category) ?? 99));
}

export async function setPolicyLimit(userId: string, category: string, limit: number) {
  const cat = normalizeCategory(category);
  const amount = Math.max(0, limit).toFixed(2);
  await db()
    .insert(policies)
    .values({ userId, category: cat, limitAmount: amount, currency: DEFAULT_CURRENCY })
    .onConflictDoUpdate({
      target: [policies.userId, policies.category],
      set: { limitAmount: amount },
    });
}

// ---------- reports ----------

export type ReportSummary = Report & {
  expenseCount: number;
  flagCount: number;
  totals: { currency: string; amount: number }[];
};

export async function listReports(userId: string): Promise<ReportSummary[]> {
  const rs = await db()
    .select()
    .from(reports)
    .where(eq(reports.userId, userId))
    .orderBy(desc(reports.updatedAt));
  if (rs.length === 0) return [];
  const [ex, pol] = await Promise.all([
    db()
      .select()
      .from(expenses)
      .where(inArray(expenses.reportId, rs.map((r) => r.id))),
    getPolicies(userId),
  ]);
  return rs.map((r) => {
    const items = ex.filter((e) => e.reportId === r.id);
    const flags = flagsForAll(items, pol);
    return {
      ...r,
      expenseCount: items.length,
      flagCount: Object.values(flags).filter((f) => f.length > 0).length,
      totals: totalsByCurrency(items),
    };
  });
}

async function ownedReport(userId: string, reportId: string) {
  if (!isUuid(reportId)) throw new AppError("Report not found");
  const [r] = await db()
    .select()
    .from(reports)
    .where(and(eq(reports.id, reportId), eq(reports.userId, userId)))
    .limit(1);
  if (!r) throw new AppError("Report not found");
  return r;
}

async function loadDetail(report: Report) {
  const [items, pol] = await Promise.all([
    db()
      .select()
      .from(expenses)
      .where(eq(expenses.reportId, report.id))
      .orderBy(asc(expenses.date), asc(expenses.createdAt)),
    getPolicies(report.userId),
  ]);
  return {
    report,
    expenses: items,
    flags: flagsForAll(items, pol),
    totals: totalsByCurrency(items),
    policies: pol,
  };
}

export type ReportDetail = Awaited<ReturnType<typeof loadDetail>>;

export async function getReport(userId: string, reportId: string) {
  return loadDetail(await ownedReport(userId, reportId));
}

export async function getReportByShareToken(token: string) {
  const [r] = await db().select().from(reports).where(eq(reports.shareToken, token)).limit(1);
  if (!r || r.status === "draft") return null;
  return loadDetail(r);
}

export async function createReport(userId: string, title: string) {
  const clean = title.trim().slice(0, 120) || "Untitled report";
  const [r] = await db()
    .insert(reports)
    .values({ userId, title: clean, shareToken: newShareToken() })
    .returning();
  return r;
}

export async function findReportByTitle(userId: string, title: string) {
  const [r] = await db()
    .select()
    .from(reports)
    .where(
      and(
        eq(reports.userId, userId),
        sql`lower(${reports.title}) = lower(${title.trim()})`,
      ),
    )
    .orderBy(desc(reports.updatedAt))
    .limit(1);
  return r ?? null;
}

async function touch(reportId: string) {
  await db().update(reports).set({ updatedAt: new Date() }).where(eq(reports.id, reportId));
}

function assertEditable(r: Report) {
  if (!EDITABLE_STATUSES.includes(r.status)) {
    throw new AppError(
      `Report "${r.title}" is ${r.status} and can no longer be edited. Create a new report instead.`,
    );
  }
}

export async function renameReport(userId: string, reportId: string, title: string) {
  const r = await ownedReport(userId, reportId);
  await db()
    .update(reports)
    .set({ title: title.trim().slice(0, 120) || r.title, updatedAt: new Date() })
    .where(eq(reports.id, r.id));
}

export async function deleteReport(userId: string, reportId: string) {
  const r = await ownedReport(userId, reportId);
  await db().delete(reports).where(eq(reports.id, r.id));
}

export async function addExpenses(userId: string, reportId: string, items: ExpenseInput[]) {
  const r = await ownedReport(userId, reportId);
  assertEditable(r);
  if (items.length === 0) return [];
  const rows = await db()
    .insert(expenses)
    .values(items.map((i) => ({ ...toRow(i), reportId: r.id })))
    .returning();
  await touch(r.id);
  return rows;
}

async function ownedExpense(userId: string, expenseId: string) {
  if (!isUuid(expenseId)) throw new AppError("Expense not found");
  const [row] = await db()
    .select({ expense: expenses, report: reports })
    .from(expenses)
    .innerJoin(reports, eq(expenses.reportId, reports.id))
    .where(and(eq(expenses.id, expenseId), eq(reports.userId, userId)))
    .limit(1);
  if (!row) throw new AppError("Expense not found");
  return row;
}

export async function updateExpense(userId: string, expenseId: string, input: ExpenseInput) {
  const { report } = await ownedExpense(userId, expenseId);
  assertEditable(report);
  const patch = toPatch(input);
  if (Object.keys(patch).length === 0) return null;
  const [row] = await db()
    .update(expenses)
    .set(patch)
    .where(eq(expenses.id, expenseId))
    .returning();
  await touch(report.id);
  return row as Expense;
}

export async function deleteExpense(userId: string, expenseId: string) {
  const { report } = await ownedExpense(userId, expenseId);
  assertEditable(report);
  await db().delete(expenses).where(eq(expenses.id, expenseId));
  await touch(report.id);
}

export async function submitReport(userId: string, reportId: string) {
  const r = await ownedReport(userId, reportId);
  assertEditable(r);
  const detail = await loadDetail(r);
  if (detail.expenses.length === 0) throw new AppError("Add at least one expense before submitting.");
  const blocking = detail.expenses.filter((e) =>
    detail.flags[e.id]?.some((f) => f.severity === "block"),
  );
  if (blocking.length > 0) {
    throw new AppError(
      `Fix ${blocking.length} expense(s) with missing info or a future date before submitting.`,
    );
  }
  const [updated] = await db()
    .update(reports)
    .set({
      status: "submitted",
      submittedAt: new Date(),
      decidedAt: null,
      approverName: null,
      approverComment: null,
      updatedAt: new Date(),
    })
    .where(eq(reports.id, r.id))
    .returning();
  await db()
    .update(expenses)
    .set({ flaggedByApprover: false })
    .where(eq(expenses.reportId, r.id));
  return updated;
}

export async function withdrawReport(userId: string, reportId: string) {
  const r = await ownedReport(userId, reportId);
  if (r.status !== "submitted") throw new AppError("Only submitted reports can be withdrawn.");
  await db()
    .update(reports)
    .set({ status: "draft", submittedAt: null, updatedAt: new Date() })
    .where(eq(reports.id, r.id));
}

// ---------- approver (public, by share token) ----------

export async function decideReport(
  shareToken: string,
  decision: "approved" | "rejected",
  approverName: string,
  comment: string,
) {
  const [r] = await db().select().from(reports).where(eq(reports.shareToken, shareToken)).limit(1);
  if (!r) throw new AppError("Report not found");
  if (r.status !== "submitted") throw new AppError(`This report is already ${r.status}.`);
  await db()
    .update(reports)
    .set({
      status: decision,
      approverName: approverName.trim().slice(0, 100) || "Approver",
      approverComment: comment.trim().slice(0, 2000),
      decidedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(reports.id, r.id));
}

export async function toggleApproverFlag(shareToken: string, expenseId: string) {
  if (!isUuid(expenseId)) throw new AppError("Expense not found");
  const [row] = await db()
    .select({ expense: expenses, report: reports })
    .from(expenses)
    .innerJoin(reports, eq(expenses.reportId, reports.id))
    .where(and(eq(expenses.id, expenseId), eq(reports.shareToken, shareToken)))
    .limit(1);
  if (!row) throw new AppError("Expense not found");
  if (row.report.status !== "submitted") throw new AppError("Report is not awaiting approval.");
  await db()
    .update(expenses)
    .set({ flaggedByApprover: !row.expense.flaggedByApprover })
    .where(eq(expenses.id, expenseId));
}
