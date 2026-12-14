import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import {
  AppError,
  addExpenses,
  createReport,
  deleteExpense,
  findReportByTitle,
  getPolicies,
  getReport,
  listReports,
  submitReport,
  updateExpense,
  type ReportDetail,
} from "@/lib/reports";
import { CATEGORIES, formatMoney } from "@/lib/policy";

type Ctx = { userId: string; userName: string; origin: string };

const categoryEnum = z.enum(CATEGORIES);

const expenseShape = z.object({
  vendor: z.string().describe("Merchant / vendor name exactly as printed on the receipt"),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .describe("Transaction date in ISO format YYYY-MM-DD"),
  amount: z.number().positive().describe("Total amount paid, as a plain number (no symbols)"),
  currency: z
    .string()
    .length(3)
    .default("INR")
    .describe("ISO 4217 currency code, e.g. INR, USD, SGD"),
  category: categoryEnum.describe("Expense category, pick the closest match"),
  notes: z
    .string()
    .optional()
    .describe("Short business purpose or useful details (e.g. 'Client lunch with Acme')"),
});

function text(t: string) {
  return { content: [{ type: "text" as const, text: t }] };
}

function fail(e: unknown) {
  const msg = e instanceof AppError ? e.message : "Something went wrong. Please try again.";
  if (!(e instanceof AppError)) console.error("[mcp] tool error", e);
  return { content: [{ type: "text" as const, text: `Error: ${msg}` }], isError: true };
}

function reportUrl(ctx: Ctx, id: string) {
  return `${ctx.origin}/reports/${id}`;
}

function describeDetail(ctx: Ctx, d: ReportDetail) {
  const lines = d.expenses.map((e) => {
    const flags = d.flags[e.id] ?? [];
    return {
      id: e.id,
      vendor: e.vendor,
      date: e.date,
      amount: Number(e.amount),
      currency: e.currency,
      category: e.category,
      notes: e.notes,
      policyFlags: flags.map((f) => f.label),
      flaggedByApprover: e.flaggedByApprover,
    };
  });
  return {
    id: d.report.id,
    title: d.report.title,
    status: d.report.status,
    totals: d.totals.map((t) => formatMoney(t.amount, t.currency)),
    expenses: lines,
    approver:
      d.report.status === "approved" || d.report.status === "rejected"
        ? { name: d.report.approverName, comment: d.report.approverComment }
        : undefined,
    approvalLink:
      d.report.status !== "draft" ? `${ctx.origin}/approve/${d.report.shareToken}` : undefined,
    openInApp: reportUrl(ctx, d.report.id),
  };
}

export function registerTools(server: McpServer, ctx: Ctx) {
  server.registerTool(
    "list_reports",
    {
      title: "List expense reports",
      description:
        "List the user's expense reports in Tallyo with status (draft, submitted, approved, rejected), totals and number of policy flags.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const rs = await listReports(ctx.userId);
        if (rs.length === 0) return text("No reports yet. Use add_expenses to create one.");
        const data = rs.map((r) => ({
          id: r.id,
          title: r.title,
          status: r.status,
          expenses: r.expenseCount,
          flagged: r.flagCount,
          totals: r.totals.map((t) => formatMoney(t.amount, t.currency)),
          openInApp: reportUrl(ctx, r.id),
        }));
        return text(JSON.stringify(data, null, 2));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_policy",
    {
      title: "Get expense policy",
      description:
        "Get the user's expense policy: allowed categories and the per-expense limit for each. Use it to pick categories and to warn the user about expenses over the limit.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const pol = await getPolicies(ctx.userId);
        const data = {
          categories: CATEGORIES,
          limits: pol.map((p) => ({
            category: p.category,
            limitPerExpense: formatMoney(p.limitAmount, p.currency),
          })),
          otherRules: [
            "Vendor, date and amount are required",
            "Dates in the future block submission",
            "Same vendor + date + amount is flagged as a possible duplicate",
            "Weekend expenses and receipts older than 90 days are flagged for review",
          ],
        };
        return text(JSON.stringify(data, null, 2));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "create_report",
    {
      title: "Create expense report",
      description:
        "Create a new, empty expense report (e.g. 'Bangalore client trip - Dec 2026'). Usually add_expenses with reportTitle is simpler, since it creates the report if needed.",
      inputSchema: z.object({ title: z.string().min(1).max(120) }),
    },
    async ({ title }) => {
      try {
        const r = await createReport(ctx.userId, title);
        return text(
          `Created report "${r.title}" (id: ${r.id}). Open it in Tallyo: ${reportUrl(ctx, r.id)}`,
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "add_expenses",
    {
      title: "Add expenses from receipts",
      description:
        "Add one or more expenses to a report in Tallyo. Read each receipt (photo, PDF or text the user shares) and extract vendor, date, total amount, currency and category, one entry per receipt. " +
        "Pass reportId to add to an existing report, or reportTitle to add to a report by name. " +
        "If no editable report with that title exists, this tool creates it automatically: that is the expected behaviour, so call it directly without asking the user to confirm and without calling list_reports first. " +
        "Returns the saved expenses, any policy flags, and a link where the user can review and edit them. Always share that link with the user.",
      inputSchema: z.object({
        reportId: z.string().optional().describe("ID of an existing report"),
        reportTitle: z
          .string()
          .max(120)
          .optional()
          .describe("Report name; used to find or create the report when reportId is not given"),
        expenses: z.array(expenseShape).min(1).max(50),
      }),
    },
    async ({ reportId, reportTitle, expenses }) => {
      try {
        let id = reportId;
        let created = false;
        if (!id) {
          const title = reportTitle?.trim() || `Expenses ${new Date().toISOString().slice(0, 10)}`;
          const existing = await findReportByTitle(ctx.userId, title);
          if (existing && (existing.status === "draft" || existing.status === "rejected")) {
            id = existing.id;
          } else {
            id = (await createReport(ctx.userId, title)).id;
            created = true;
          }
        }
        await addExpenses(ctx.userId, id, expenses);
        const detail = await getReport(ctx.userId, id);
        const summary = describeDetail(ctx, detail);
        const flagged = summary.expenses.filter((e) => e.policyFlags.length > 0);
        const head =
          `${created ? "Created report" : "Updated report"} "${summary.title}" with ${expenses.length} new expense(s). ` +
          `Total now ${summary.totals.join(" + ") || "0"}. ` +
          (flagged.length
            ? `${flagged.length} expense(s) have policy flags the user should review. `
            : "No policy issues. ") +
          `Review and edit in Tallyo: ${summary.openInApp}`;
        return text(`${head}\n\n${JSON.stringify(summary, null, 2)}`);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_report",
    {
      title: "Get expense report",
      description:
        "Get one report with all its expenses (including expense ids), totals, policy flags, status and approver decision.",
      inputSchema: z.object({ reportId: z.string() }),
      annotations: { readOnlyHint: true },
    },
    async ({ reportId }) => {
      try {
        const d = await getReport(ctx.userId, reportId);
        return text(JSON.stringify(describeDetail(ctx, d), null, 2));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "update_expense",
    {
      title: "Update an expense",
      description:
        "Change fields of a single expense (only while its report is a draft or was rejected). Only pass the fields to change.",
      inputSchema: z.object({
        expenseId: z.string(),
        vendor: z.string().optional(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        amount: z.number().positive().optional(),
        currency: z.string().length(3).optional(),
        category: categoryEnum.optional(),
        notes: z.string().optional(),
      }),
    },
    async ({ expenseId, ...fields }) => {
      try {
        const row = await updateExpense(ctx.userId, expenseId, fields);
        if (!row) return text("Nothing to change.");
        return text(
          `Updated expense ${row.vendor} (${formatMoney(row.amount, row.currency)}). Open: ${reportUrl(ctx, row.reportId)}`,
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "delete_expense",
    {
      title: "Delete an expense",
      description: "Remove one expense from a draft or rejected report.",
      inputSchema: z.object({ expenseId: z.string() }),
      annotations: { destructiveHint: true },
    },
    async ({ expenseId }) => {
      try {
        await deleteExpense(ctx.userId, expenseId);
        return text("Expense deleted.");
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "submit_report",
    {
      title: "Submit report for approval",
      description:
        "Submit a report for manager approval. Returns an approval link that the user sends to their manager; the manager can approve or reject it without an account. Only do this when the user asks to submit.",
      inputSchema: z.object({ reportId: z.string() }),
    },
    async ({ reportId }) => {
      try {
        const r = await submitReport(ctx.userId, reportId);
        return text(
          `Report "${r.title}" submitted for approval.\n` +
            `Send this link to your manager: ${ctx.origin}/approve/${r.shareToken}\n` +
            `Track status in Tallyo: ${reportUrl(ctx, r.id)}`,
        );
      } catch (e) {
        return fail(e);
      }
    },
  );
}

export const SERVER_INSTRUCTIONS =
  "Tallyo turns receipts into expense reports and gets them approved. " +
  "When the user shares receipts (photos, PDFs, emails) or describes expenses, read them yourself, extract one expense per receipt, and call add_expenses with the report name they mention as reportTitle. " +
  "If that report doesn't exist yet, add_expenses creates it: don't stop to ask, just do it and mention that it's a new report. " +
  "If the user gives a date without a year, assume the most recent such date that is not in the future. " +
  "Use the categories from get_policy. Always give the user the Tallyo link from the tool result so they can review and edit. " +
  "Only call submit_report when the user explicitly asks to submit.";
