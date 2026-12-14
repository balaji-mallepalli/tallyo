"use client";

import { useActionState, useTransition } from "react";
import { decideAction, toggleApproverFlagAction } from "@/app/actions";

export function ApprovalPanel({
  shareToken,
  status,
  approverName,
  approverComment,
  flaggedCount,
}: {
  shareToken: string;
  status: "draft" | "submitted" | "approved" | "rejected";
  approverName: string | null;
  approverComment: string | null;
  flaggedCount: number;
}) {
  const [state, action, pending] = useActionState(decideAction.bind(null, shareToken), undefined);

  if (status !== "submitted") {
    const approved = status === "approved";
    return (
      <div
        className={`h-fit rounded-lg border p-5 ${approved ? "border-accent/20 bg-accent-soft" : "border-danger/20 bg-danger-soft"}`}
      >
        <p className={`font-semibold ${approved ? "text-accent" : "text-danger"}`}>
          {approved ? "Approved" : "Sent back"} by {approverName}
        </p>
        {approverComment && <p className="mt-2 text-sm">“{approverComment}”</p>}
        <p className="mt-3 text-xs text-muted">The employee has been updated in Tallyo.</p>
      </div>
    );
  }

  return (
    <form action={action} className="h-fit space-y-4 rounded-lg border border-line bg-surface p-5">
      <div>
        <p className="font-semibold">Your decision</p>
        <p className="mt-1 text-sm text-muted">
          {flaggedCount > 0
            ? `${flaggedCount} line${flaggedCount === 1 ? "" : "s"} flagged by policy. Check them before approving.`
            : "No policy issues found."}
        </p>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Your name</span>
        <input name="name" required className="field" autoComplete="name" />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Comment</span>
        <textarea
          name="comment"
          rows={3}
          className="field"
          placeholder="Required if you send it back"
        />
      </label>
      {state?.error && (
        <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{state.error}</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button name="decision" value="rejected" className="btn btn-danger" disabled={pending}>
          Send back
        </button>
        <button name="decision" value="approved" className="btn btn-primary" disabled={pending}>
          Approve
        </button>
      </div>
    </form>
  );
}

export function ApproverFlagButton({
  shareToken,
  expenseId,
  flagged,
}: {
  shareToken: string;
  expenseId: string;
  flagged: boolean;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => void (await toggleApproverFlagAction(shareToken, expenseId)))}
      className={`btn px-2 py-1 text-xs ${flagged ? "btn-danger" : "btn-ghost"}`}
      title="Mark this line as questionable"
    >
      {flagged ? "Questioned" : "Question"}
    </button>
  );
}
