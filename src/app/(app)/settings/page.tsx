import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { getPolicies } from "@/lib/reports";
import { Card } from "@/components/ui";
import { CopyButton } from "@/components/CopyButton";
import { PolicyForm } from "@/components/PolicyForm";
import { regenerateTokenAction } from "@/app/actions";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const user = await requireUser();
  const { welcome } = await searchParams;
  const policies = await getPolicies(user.id);

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = process.env.APP_URL?.replace(/\/$/, "") || `${proto}://${host}`;
  const mcpUrl = `${origin}/api/mcp/${user.mcpToken}`;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr]">
      <div>
        {welcome && (
          <div className="mb-5 rounded-lg border border-accent/20 bg-accent-soft px-4 py-3 text-sm text-accent">
            Account created. One step left: connect Tallyo to your Claude.
          </div>
        )}
        <h1 className="text-2xl font-semibold tracking-tight">Connect Claude</h1>
        <p className="mt-1 text-sm text-muted">
          Tallyo plugs into the Claude you already use. Claude reads your receipts; Tallyo files and
          approves them.
        </p>

        <Card className="mt-6 p-5">
          <p className="text-sm font-medium">Your personal connector URL</p>
          <p className="mt-0.5 text-xs text-muted">
            Keep it private. Anyone with this link can add expenses to your account.
          </p>
          <div className="mt-3 flex gap-2">
            <input readOnly value={mcpUrl} className="field num text-xs" />
            <CopyButton value={mcpUrl} />
          </div>

          <ol className="mt-6 space-y-3 text-sm">
            {[
              <>
                Open <b>claude.ai</b> (or the Claude desktop app) and go to{" "}
                <b>Settings → Connectors</b>.
              </>,
              <>
                Click <b>Add custom connector</b>. Name it <b>Tallyo</b> and paste the URL above.
                Click <b>Add</b>.
              </>,
              <>
                In a new chat, open the tools menu and make sure <b>Tallyo</b> is enabled.
              </>,
              <>
                Attach receipt photos and say:{" "}
                <i>“Add these receipts to my Tallyo report ‘Bangalore client trip’.”</i>
              </>,
            ].map((step, i) => (
              <li key={i} className="flex gap-3">
                <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-paper text-xs text-muted">
                  {i + 1}
                </span>
                <span className="pt-0.5 leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>

          <form action={regenerateTokenAction} className="mt-6 border-t border-line pt-4">
            <button className="btn btn-ghost -ml-2 px-2 py-1 text-xs">
              Reset link (disconnects the old one)
            </button>
          </form>
        </Card>

        <Card className="mt-5 p-5">
          <p className="text-sm font-medium">Things to try in Claude</p>
          <ul className="mt-2 space-y-1.5 text-sm text-muted">
            <li>“Here are 4 receipts from my Mumbai trip, file them in Tallyo.”</li>
            <li>“Which of my Tallyo expenses break our policy?”</li>
            <li>“Change the Uber ride to Local Transport and add the note ‘airport drop’.”</li>
            <li>“Submit my Mumbai report for approval and give me the link for my manager.”</li>
          </ul>
        </Card>
      </div>

      <div>
        <h2 className="text-lg font-semibold tracking-tight">Expense policy</h2>
        <p className="mt-1 text-sm text-muted">
          Limit per expense, by category. Anything above is flagged for review, in Tallyo and in
          Claude.
        </p>
        <Card className="mt-4 p-5">
          <PolicyForm
            policies={policies.map((p) => ({
              category: p.category,
              limitAmount: p.limitAmount,
              currency: p.currency,
            }))}
          />
        </Card>
      </div>
    </div>
  );
}
