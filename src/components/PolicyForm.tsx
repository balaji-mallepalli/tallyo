"use client";

import { useActionState } from "react";
import { savePoliciesAction } from "@/app/actions";

export function PolicyForm({
  policies,
}: {
  policies: { category: string; limitAmount: string; currency: string }[];
}) {
  const [state, action, pending] = useActionState(savePoliciesAction, undefined);
  return (
    <form action={action} className="space-y-2.5">
      {policies.map((p) => (
        <label key={p.category} className="flex items-center justify-between gap-4 text-sm">
          <span>{p.category}</span>
          <span className="flex items-center gap-2">
            <span className="num text-xs text-muted">{p.currency}</span>
            <input
              name={`limit:${p.category}`}
              type="number"
              min="0"
              step="1"
              defaultValue={Math.round(parseFloat(p.limitAmount))}
              className="field num w-32 text-right"
            />
          </span>
        </label>
      ))}
      <div className="flex items-center gap-3 pt-3">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? "Saving…" : "Save policy"}
        </button>
        {state?.ok && <span className="text-sm text-accent">{state.ok}</span>}
        {state?.error && <span className="text-sm text-danger">{state.error}</span>}
      </div>
    </form>
  );
}
