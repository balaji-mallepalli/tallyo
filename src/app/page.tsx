import Link from "next/link";
import { Logo } from "@/components/ui";
import { getSessionUserId } from "@/lib/auth";

export default async function Home() {
  const loggedIn = Boolean(await getSessionUserId());

  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          {loggedIn ? (
            <Link href="/dashboard" className="btn btn-primary">
              Open dashboard
            </Link>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost">
                Log in
              </Link>
              <Link href="/signup" className="btn btn-primary">
                Start free
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6">
        <section className="grid gap-10 pb-16 pt-12 md:grid-cols-[1.1fr_1fr] md:items-center">
          <div>
            <p className="mb-4 text-sm font-medium text-accent">For teams that already use Claude</p>
            <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight md:text-5xl">
              Drop receipts into Claude.
              <br />
              Get an approved expense report.
            </h1>
            <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-muted">
              Your Claude reads the receipts. Tallyo files them, checks them against your expense
              policy and sends a one-click approval link to your manager. No spreadsheets, no
              re-typing, no extra AI bill.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={loggedIn ? "/dashboard" : "/signup"} className="btn btn-primary px-5 py-2.5">
                {loggedIn ? "Go to your reports" : "Create your account"}
              </Link>
              <a href="#how" className="btn btn-secondary px-5 py-2.5">
                How it works
              </a>
            </div>
          </div>

          <ReceiptMock />
        </section>

        <section id="how" className="border-t border-line py-14">
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {[
              {
                n: "1",
                t: "Ask Claude",
                d: "“Add these receipts to my Bangalore trip report.” Paste photos, PDFs or forwarded emails.",
              },
              {
                n: "2",
                t: "Review in Tallyo",
                d: "Every line lands in your report with policy checks: over limit, duplicates, missing info. Fix anything inline.",
              },
              {
                n: "3",
                t: "Get it approved",
                d: "Submit, and your manager gets a link to approve or send it back. No login needed on their side.",
              },
            ].map((s) => (
              <li key={s.n} className="rounded-lg border border-line bg-surface p-5">
                <span className="num text-sm text-muted">0{s.n}</span>
                <h3 className="mt-2 font-semibold">{s.t}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="grid gap-6 border-t border-line py-14 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Claude does the reading. Tallyo does the rest.</h2>
            <p className="mt-3 leading-relaxed text-muted">
              Tallyo has no AI inside. The thinking happens in the Claude plan your team already
              pays for, so Tallyo stays cheap. It keeps the record, enforces your policy, and keeps
              working after the chat ends, when your manager opens the approval link.
            </p>
          </div>
          <ul className="space-y-3 text-sm">
            {[
              "Per-category limits you set",
              "Duplicate and weekend detection",
              "Approval link for managers, no account needed",
              "CSV export for your accountant or finance tool",
            ].map((f) => (
              <li key={f} className="flex items-start gap-2.5 rounded-md border border-line bg-surface px-4 py-3">
                <span className="mt-0.5 text-accent">✓</span>
                {f}
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-line py-6 text-center text-xs text-muted">
        © 2026 Tallyo · Receipts in, approvals out
      </footer>
    </div>
  );
}

function ReceiptMock() {
  const rows = [
    { v: "IndiGo 6E-512", c: "Airfare", a: "₹7,840.00" },
    { v: "Taj MG Road", c: "Lodging", a: "₹9,200.00", flag: "Over Lodging limit" },
    { v: "Uber", c: "Local Transport", a: "₹412.00" },
    { v: "Toit Brewpub", c: "Client Entertainment", a: "₹3,150.00" },
  ];
  return (
    <div className="rounded-xl border border-line bg-surface p-5 shadow-[0_1px_0_rgba(0,0,0,0.03),0_12px_32px_-12px_rgba(0,0,0,0.12)]">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted">Expense report</p>
          <p className="font-semibold">Bangalore client trip</p>
        </div>
        <span className="rounded-full bg-info-soft px-2.5 py-0.5 text-xs font-medium text-info">
          Awaiting approval
        </span>
      </div>
      <div className="mt-4 divide-y divide-line border-y border-line">
        {rows.map((r) => (
          <div key={r.v} className="flex items-center justify-between py-2.5 text-sm">
            <div>
              <p className="font-medium">{r.v}</p>
              <p className="text-xs text-muted">
                {r.c}
                {r.flag && (
                  <span className="ml-2 rounded bg-warn-soft px-1.5 py-0.5 text-[11px] font-medium text-warn">
                    {r.flag}
                  </span>
                )}
              </p>
            </div>
            <span className="num">{r.a}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between text-sm">
        <span className="text-muted">Total</span>
        <span className="num font-semibold">₹20,602.00</span>
      </div>
    </div>
  );
}
