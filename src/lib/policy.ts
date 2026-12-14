// Expense policy rules. Plain code, no AI: every flag here is deterministic.

export const CATEGORIES = [
  "Airfare",
  "Lodging",
  "Local Transport",
  "Meals",
  "Client Entertainment",
  "Office Supplies",
  "Software",
  "Other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const DEFAULT_CURRENCY = "INR";

export const DEFAULT_LIMITS: Record<Category, number> = {
  Airfare: 25000,
  Lodging: 8000,
  "Local Transport": 3000,
  Meals: 2000,
  "Client Entertainment": 5000,
  "Office Supplies": 5000,
  Software: 10000,
  Other: 3000,
};

export type FlagCode =
  | "over_limit"
  | "missing_info"
  | "duplicate"
  | "weekend"
  | "future_date"
  | "old_receipt";

export type Flag = { code: FlagCode; label: string; severity: "warn" | "block" };

export type ExpenseLike = {
  id: string;
  vendor: string;
  date: string | null;
  amount: string | number;
  currency: string;
  category: string;
};

export type PolicyLike = { category: string; limitAmount: string | number; currency: string };

const OLD_RECEIPT_DAYS = 90;

function toNumber(v: string | number) {
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

export function formatMoney(amount: string | number, currency: string) {
  const n = toNumber(amount);
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || DEFAULT_CURRENCY,
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

function todayUtc() {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

export function flagsFor(
  expense: ExpenseLike,
  all: ExpenseLike[],
  policies: PolicyLike[],
): Flag[] {
  const flags: Flag[] = [];
  const amount = toNumber(expense.amount);

  if (!expense.vendor.trim() || !expense.date || amount <= 0) {
    flags.push({ code: "missing_info", label: "Missing vendor, date or amount", severity: "block" });
  }

  const policy = policies.find((p) => p.category === expense.category);
  if (policy && policy.currency === expense.currency && amount > toNumber(policy.limitAmount)) {
    flags.push({
      code: "over_limit",
      label: `Over ${expense.category} limit of ${formatMoney(policy.limitAmount, policy.currency)}`,
      severity: "warn",
    });
  }

  const dup = all.find(
    (o) =>
      o.id !== expense.id &&
      o.vendor.trim().toLowerCase() === expense.vendor.trim().toLowerCase() &&
      o.vendor.trim() !== "" &&
      o.date === expense.date &&
      toNumber(o.amount) === amount &&
      o.currency === expense.currency,
  );
  if (dup) {
    flags.push({ code: "duplicate", label: "Possible duplicate", severity: "warn" });
  }

  if (expense.date) {
    const d = new Date(expense.date + "T00:00:00Z");
    if (!Number.isNaN(d.getTime())) {
      const day = d.getUTCDay();
      if (day === 0 || day === 6) {
        flags.push({ code: "weekend", label: "Weekend expense", severity: "warn" });
      }
      const diffDays = (todayUtc() - d.getTime()) / 86_400_000;
      if (diffDays < 0) {
        flags.push({ code: "future_date", label: "Date is in the future", severity: "block" });
      } else if (diffDays > OLD_RECEIPT_DAYS) {
        flags.push({
          code: "old_receipt",
          label: `Older than ${OLD_RECEIPT_DAYS} days`,
          severity: "warn",
        });
      }
    }
  }

  return flags;
}

export function flagsForAll(expenses: ExpenseLike[], policies: PolicyLike[]) {
  const map: Record<string, Flag[]> = {};
  for (const e of expenses) map[e.id] = flagsFor(e, expenses, policies);
  return map;
}

export function totalsByCurrency(expenses: ExpenseLike[]) {
  const totals: Record<string, number> = {};
  for (const e of expenses) {
    totals[e.currency] = (totals[e.currency] ?? 0) + toNumber(e.amount);
  }
  return Object.entries(totals)
    .map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 }))
    .sort((a, b) => b.amount - a.amount);
}

export function formatTotals(expenses: ExpenseLike[]) {
  const t = totalsByCurrency(expenses);
  if (t.length === 0) return formatMoney(0, DEFAULT_CURRENCY);
  return t.map((x) => formatMoney(x.amount, x.currency)).join(" + ");
}
