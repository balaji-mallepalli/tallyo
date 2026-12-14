"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  addBlankExpenseAction,
  deleteExpenseAction,
  deleteReportAction,
  renameReportAction,
  submitReportAction,
  updateExpenseAction,
  withdrawReportAction,
  type FormState,
} from "@/app/actions";
import { CATEGORIES, formatMoney, type Flag } from "@/lib/policy";
import { FlagChip, StatusBadge } from "./ui";
import { CopyButton } from "./CopyButton";

type Status = "draft" | "submitted" | "approved" | "rejected";

type ReportView = {
  id: string;
  title: string;
  status: Status;
  approverName: string | null;
  approverComment: string | null;
  decidedAt: string | null;
  submittedAt: string | null;
  approvalUrl: string;
};

type ExpenseView = {
  id: string;
  vendor: string;
  date: string | null;
  amount: string;
  currency: string;
  category: string;
  notes: string;
  flaggedByApprover: boolean;
};

export function ReportEditor({
  report,
  expenses,
  flags,
  totals,
}: {
  report: ReportView;
  expenses: ExpenseView[];
  flags: Record<string, Flag[]>;
  totals: { currency: string; amount: number }[];
}) {
  const editable = report.status === "draft" || report.status === "rejected";
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<FormState>();
  const [title, setTitle] = useState(report.title);

  const run = (fn: () => Promise<FormState>) =>
    start(async () => {
      const res = await fn();
      setMsg(res);
    });

  const flaggedCount = expenses.filter((e) => (flags[e.id] ?? []).length > 0).length;

  return (
    <div>
      <Link href="/dashboard" className="text-sm text-muted hover:text-ink">
        ← All reports
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => {
                if (title.trim() && title !== report.title)
                  run(() => renameReportAction(report.id, title));
              }}
              aria-label="Report title"
              className="cell -ml-1.5 max-w-xl text-2xl font-semibold tracking-tight"
            />
            <StatusBadge status={report.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {expenses.length} expense{expenses.length === 1 ? "" : "s"}
            {flaggedCount > 0 && <span className="text-warn"> · {flaggedCount} need review</span>}
            {msg?.ok && <span className="text-accent"> · {msg.ok}</span>}
            {pending && <span> · Saving…</span>}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a href={`/api/reports/${report.id}/csv`} className="btn btn-secondary">
            Export CSV
          </a>
          {report.status === "submitted" && (
            <button
              className="btn btn-secondary"
              disabled={pending}
              onClick={() => run(() => withdrawReportAction(report.id))}
            >
              Withdraw
            </button>
          )}
          {editable && (
            <>
              <button
                className="btn btn-danger"
                disabled={pending}
                onClick={() => {
                  if (confirm("Delete this report and all its expenses?"))
                    start(() => deleteReportAction(report.id));
                }}
              >
                Delete
              </button>
              <button
                className="btn btn-primary"
                disabled={pending || expenses.length === 0}
                onClick={() => run(() => submitReportAction(report.id))}
              >
                {report.status === "rejected" ? "Resubmit for approval" : "Submit for approval"}
              </button>
            </>
          )}
        </div>
      </div>

      {msg?.error && (
        <p className="mt-4 rounded-md bg-danger-soft px-4 py-2.5 text-sm text-danger">{msg.error}</p>
      )}

      {report.status === "submitted" && (
        <div className="mt-5 rounded-lg border border-info/20 bg-info-soft p-4">
          <p className="text-sm font-medium text-info">Waiting for your manager</p>
          <p className="mt-1 text-sm text-ink/80">
            Send them this link. They can approve or send it back without creating an account.
          </p>
          <div className="mt-3 flex gap-2">
            <input readOnly value={report.approvalUrl} className="field num text-xs" />
            <CopyButton value={report.approvalUrl} label="Copy link" />
            <a href={report.approvalUrl} target="_blank" className="btn btn-secondary">
              Open
            </a>
          </div>
        </div>
      )}

      {(report.status === "approved" || report.status === "rejected") && (
        <div
          className={`mt-5 rounded-lg border p-4 ${
            report.status === "approved"
              ? "border-accent/20 bg-accent-soft"
              : "border-danger/20 bg-danger-soft"
          }`}
        >
          <p
            className={`text-sm font-medium ${report.status === "approved" ? "text-accent" : "text-danger"}`}
          >
            {report.status === "approved" ? "Approved" : "Sent back"} by {report.approverName}
            {report.decidedAt &&
              ` on ${new Date(report.decidedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`}
          </p>
          {report.approverComment && (
            <p className="mt-1 text-sm text-ink/80">“{report.approverComment}”</p>
          )}
          {report.status === "rejected" && (
            <p className="mt-2 text-xs text-muted">
              Fix the lines below (or ask Claude to), then resubmit.
            </p>
          )}
        </div>
      )}

      <div className="mt-6 overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[880px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
              <th className="w-[140px] px-3 py-3 font-medium">Date</th>
              <th className="px-3 py-3 font-medium">Vendor</th>
              <th className="w-[170px] px-3 py-3 font-medium">Category</th>
              <th className="px-3 py-3 font-medium">Notes</th>
              <th className="w-[70px] px-3 py-3 font-medium">Cur.</th>
              <th className="w-[130px] px-3 py-3 text-right font-medium">Amount</th>
              <th className="w-[44px]" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {expenses.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-muted">
                  No expenses yet. Ask Claude to add receipts to “{report.title}”, or add a line
                  manually.
                </td>
              </tr>
            )}
            {expenses.map((e) => (
              <ExpenseRow
                key={e.id}
                reportId={report.id}
                expense={e}
                flags={flags[e.id] ?? []}
                editable={editable}
                onResult={setMsg}
              />
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line bg-paper/50">
              <td colSpan={5} className="px-3 py-3">
                {editable && (
                  <button
                    className="btn btn-ghost -ml-2 px-2 py-1"
                    disabled={pending}
                    onClick={() => run(() => addBlankExpenseAction(report.id))}
                  >
                    + Add line
                  </button>
                )}
              </td>
              <td className="num px-3 py-3 text-right font-semibold">
                {totals.length === 0
                  ? formatMoney(0, "INR")
                  : totals.map((t) => (
                      <div key={t.currency}>{formatMoney(t.amount, t.currency)}</div>
                    ))}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function ExpenseRow({
  reportId,
  expense,
  flags,
  editable,
  onResult,
}: {
  reportId: string;
  expense: ExpenseView;
  flags: Flag[];
  editable: boolean;
  onResult: (s: FormState) => void;
}) {
  const [v, setV] = useState(expense);
  const [saved, setSaved] = useState(expense);
  const [pending, start] = useTransition();

  function save<K extends keyof ExpenseView>(key: K, value: ExpenseView[K]) {
    if (value === saved[key]) return;
    setSaved((s) => ({ ...s, [key]: value }));
    start(async () => {
      const res = await updateExpenseAction(reportId, expense.id, { [key]: value });
      onResult(res);
    });
  }

  const bind = <K extends "vendor" | "notes" | "currency" | "amount" | "date">(key: K) => ({
    value: (v[key] ?? "") as string,
    disabled: !editable,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setV((s) => ({ ...s, [key]: e.target.value })),
    onBlur: () => save(key, v[key]),
  });

  return (
    <tr className={`align-top ${pending ? "opacity-70" : ""} ${expense.flaggedByApprover ? "bg-danger-soft/40" : ""}`}>
      <td className="px-2 py-2">
        <input type="date" aria-label="Date" className="cell num" {...bind("date")} />
      </td>
      <td className="px-2 py-2">
        <input aria-label="Vendor" placeholder="Vendor" className="cell font-medium" {...bind("vendor")} />
        {(flags.length > 0 || expense.flaggedByApprover) && (
          <div className="mt-1 flex flex-wrap gap-1 px-1.5">
            {expense.flaggedByApprover && (
              <span className="inline-flex rounded bg-danger-soft px-1.5 py-0.5 text-[11px] font-medium text-danger">
                Questioned by approver
              </span>
            )}
            {flags.map((f) => (
              <FlagChip key={f.code} flag={f} />
            ))}
          </div>
        )}
      </td>
      <td className="px-2 py-2">
        <select
          aria-label="Category"
          className="cell"
          disabled={!editable}
          value={v.category}
          onChange={(e) => {
            setV((s) => ({ ...s, category: e.target.value }));
            save("category", e.target.value);
          }}
        >
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </td>
      <td className="px-2 py-2">
        <input aria-label="Notes" placeholder="Business purpose" className="cell text-muted" {...bind("notes")} />
      </td>
      <td className="px-2 py-2">
        <input aria-label="Currency" maxLength={3} className="cell num uppercase" {...bind("currency")} />
      </td>
      <td className="px-2 py-2">
        <input
          aria-label="Amount"
          type="number"
          step="0.01"
          min="0"
          className="cell num text-right"
          {...bind("amount")}
        />
      </td>
      <td className="px-1 py-2 text-center">
        {editable && (
          <button
            aria-label="Delete expense"
            title="Delete"
            className="btn btn-ghost px-2 py-1.5"
            disabled={pending}
            onClick={() => start(async () => onResult(await deleteExpenseAction(reportId, expense.id)))}
          >
            ×
          </button>
        )}
      </td>
    </tr>
  );
}
