# Tallyo

**Drop receipts into Claude. Get an approved expense report.**

Live: https://tallyo-five.vercel.app

Tallyo is an expense-report app that runs on the customer's own Claude, with no AI inside it.
Claude reads the receipts (photos, PDFs, text) and sends the expenses to Tallyo over MCP. Tallyo stores them, checks them against the company's expense policy, lets the employee edit them, and gets them approved by a manager through a shareable link that needs no account.

## How it works

```
Employee ──► Claude ──(MCP tools)──► Tallyo ──► Manager approval link
            reads receipts           stores, checks policy,
            (customer's own plan)    edits, approvals, CSV
```

- **Claude does:** reading receipts, pulling out vendor / date / amount / category.
- **Tallyo does:** storage, inline editing, policy flags (over limit, duplicates, missing info, weekend, future or old dates), submit → approve / send back, CSV export.
- **No AI keys anywhere in this codebase.**

## MCP tools

| Tool | What it does |
| --- | --- |
| `add_expenses` | Add one or more expenses to a report by id or title (creates the report if needed) |
| `create_report` | Create an empty report |
| `list_reports` / `get_report` | Read reports, lines, totals, policy flags and approval status |
| `update_expense` / `delete_expense` | Edit lines in a draft or sent-back report |
| `submit_report` | Submit for approval and return the manager's link |
| `get_policy` | Categories and per-category limits |

Each user has a personal connector URL (`/api/mcp/<token>`), shown under **Connect Claude & policy** in the app.

### Connect to Claude
1. Log in to Tallyo → **Connect Claude & policy** → copy your connector URL.
2. claude.ai → **Settings → Connectors → Add custom connector** → paste the URL.
3. In a new chat: *"Add these receipts to a new Tallyo report called 'Client trip'."*

## Stack

Next.js 16 (App Router, server actions) · Neon Postgres + Drizzle ORM · `mcp-handler` (MCP Streamable HTTP) · Tailwind CSS v4 · deployed on Vercel.

## Run locally

```bash
npm install
# .env.local needs DATABASE_URL (Postgres) and SESSION_SECRET (32+ random chars)
npm run db:push   # create tables
npm run seed      # demo account + sample report
npm run dev
```

Code map: `src/mcp/tools.ts` (MCP tools), `src/lib/reports.ts` (data access shared by web and MCP), `src/lib/policy.ts` (policy rules), `src/app/api/mcp/[token]/route.ts` (MCP endpoint).
