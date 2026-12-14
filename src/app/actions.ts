"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import {
  createSession,
  destroySession,
  hashPassword,
  requireUser,
  verifyPassword,
} from "@/lib/auth";
import {
  AppError,
  addExpenses,
  createReport,
  decideReport,
  deleteExpense,
  deleteReport,
  ensureDefaultPolicies,
  renameReport,
  setPolicyLimit,
  submitReport,
  toggleApproverFlag,
  updateExpense,
  withdrawReport,
  type ExpenseInput,
} from "@/lib/reports";
import { CATEGORIES } from "@/lib/policy";
import { newMcpToken } from "@/lib/tokens";

export type FormState = { error?: string; ok?: string } | undefined;

function errMsg(e: unknown) {
  if (e instanceof AppError) return e.message;
  console.error(e);
  return "Something went wrong. Please try again.";
}

// ---------- auth ----------

export async function signupAction(_: FormState, form: FormData): Promise<FormState> {
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!name || !email || !password) return { error: "All fields are required." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };

  const [existing] = await db().select({ id: users.id }).from(users).where(eq(users.email, email));
  if (existing) return { error: "An account with this email already exists. Log in instead." };

  const [u] = await db()
    .insert(users)
    .values({ name, email, passwordHash: await hashPassword(password), mcpToken: newMcpToken() })
    .returning();
  await ensureDefaultPolicies(u.id);
  await createSession(u.id);
  redirect("/settings?welcome=1");
}

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const [u] = await db().select().from(users).where(eq(users.email, email)).limit(1);
  if (!u || !(await verifyPassword(password, u.passwordHash))) {
    return { error: "Wrong email or password." };
  }
  await createSession(u.id);
  redirect("/dashboard");
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

export async function regenerateTokenAction() {
  const u = await requireUser();
  await db().update(users).set({ mcpToken: newMcpToken() }).where(eq(users.id, u.id));
  revalidatePath("/settings");
}

// ---------- reports ----------

export async function createReportAction(form: FormData) {
  const u = await requireUser();
  const title = String(form.get("title") ?? "").trim() || "New expense report";
  const r = await createReport(u.id, title);
  redirect(`/reports/${r.id}`);
}

export async function renameReportAction(reportId: string, title: string): Promise<FormState> {
  const u = await requireUser();
  try {
    await renameReport(u.id, reportId, title);
    revalidatePath(`/reports/${reportId}`);
    return { ok: "Saved" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function deleteReportAction(reportId: string) {
  const u = await requireUser();
  await deleteReport(u.id, reportId);
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function addBlankExpenseAction(reportId: string): Promise<FormState> {
  const u = await requireUser();
  try {
    await addExpenses(u.id, reportId, [
      { vendor: "", date: new Date().toISOString().slice(0, 10), amount: 0, category: "Other" },
    ]);
    revalidatePath(`/reports/${reportId}`);
    return { ok: "Added" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function updateExpenseAction(
  reportId: string,
  expenseId: string,
  fields: ExpenseInput,
): Promise<FormState> {
  const u = await requireUser();
  try {
    await updateExpense(u.id, expenseId, fields);
    revalidatePath(`/reports/${reportId}`);
    return { ok: "Saved" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function deleteExpenseAction(reportId: string, expenseId: string): Promise<FormState> {
  const u = await requireUser();
  try {
    await deleteExpense(u.id, expenseId);
    revalidatePath(`/reports/${reportId}`);
    return { ok: "Deleted" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function submitReportAction(reportId: string): Promise<FormState> {
  const u = await requireUser();
  try {
    await submitReport(u.id, reportId);
    revalidatePath(`/reports/${reportId}`);
    revalidatePath("/dashboard");
    return { ok: "Submitted for approval" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function withdrawReportAction(reportId: string): Promise<FormState> {
  const u = await requireUser();
  try {
    await withdrawReport(u.id, reportId);
    revalidatePath(`/reports/${reportId}`);
    return { ok: "Withdrawn" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

// ---------- policy ----------

export async function savePoliciesAction(_: FormState, form: FormData): Promise<FormState> {
  const u = await requireUser();
  for (const c of CATEGORIES) {
    const raw = form.get(`limit:${c}`);
    if (raw === null) continue;
    const n = parseFloat(String(raw));
    if (!Number.isFinite(n) || n < 0) return { error: `Invalid limit for ${c}.` };
    await setPolicyLimit(u.id, c, n);
  }
  revalidatePath("/settings");
  return { ok: "Policy saved" };
}

// ---------- approver (public) ----------

export async function decideAction(
  shareToken: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const decision = String(form.get("decision"));
  if (decision !== "approved" && decision !== "rejected") return { error: "Pick approve or reject." };
  const name = String(form.get("name") ?? "");
  const comment = String(form.get("comment") ?? "");
  if (!name.trim()) return { error: "Please enter your name." };
  if (decision === "rejected" && !comment.trim()) {
    return { error: "Add a comment so the employee knows what to fix." };
  }
  try {
    await decideReport(shareToken, decision, name, comment);
    revalidatePath(`/approve/${shareToken}`);
    return { ok: decision === "approved" ? "Report approved" : "Report sent back" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function toggleApproverFlagAction(
  shareToken: string,
  expenseId: string,
): Promise<FormState> {
  try {
    await toggleApproverFlag(shareToken, expenseId);
    revalidatePath(`/approve/${shareToken}`);
    return { ok: "Updated" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}
