import {
  pgTable,
  text,
  timestamp,
  numeric,
  boolean,
  date,
  uuid,
  pgEnum,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const reportStatus = pgEnum("report_status", [
  "draft",
  "submitted",
  "approved",
  "rejected",
]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  mcpToken: text("mcp_token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    status: reportStatus("status").notNull().default("draft"),
    shareToken: text("share_token").notNull().unique(),
    approverName: text("approver_name"),
    approverComment: text("approver_comment"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("reports_user_idx").on(t.userId)],
);

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reportId: uuid("report_id")
      .notNull()
      .references(() => reports.id, { onDelete: "cascade" }),
    vendor: text("vendor").notNull().default(""),
    date: date("date"),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull().default("0"),
    currency: text("currency").notNull().default("INR"),
    category: text("category").notNull().default("Other"),
    notes: text("notes").notNull().default(""),
    flaggedByApprover: boolean("flagged_by_approver").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("expenses_report_idx").on(t.reportId)],
);

export const policies = pgTable(
  "policies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    limitAmount: numeric("limit_amount", { precision: 12, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("INR"),
  },
  (t) => [uniqueIndex("policies_user_category_idx").on(t.userId, t.category)],
);

export type User = typeof users.$inferSelect;
export type Report = typeof reports.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type Policy = typeof policies.$inferSelect;
