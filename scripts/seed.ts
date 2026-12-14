// Seeds a demo account so reviewers can log in straight away.
// Usage: npm run seed   (reads DATABASE_URL from .env.local / .env)
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, users, reports, expenses } from "../src/db";
import { ensureDefaultPolicies } from "../src/lib/reports";
import { newMcpToken, newShareToken } from "../src/lib/tokens";

// Test account for the deployed demo (not a real person's credentials).
const DEMO_EMAIL = process.env.SEED_DEMO_EMAIL ?? "demo@tallyo.app";
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? "TallyoDemo2026";
const DEMO_NAME = "Demo Employee";

function weekdayDaysAgo(n: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

async function main() {
  let [user] = await db().select().from(users).where(eq(users.email, DEMO_EMAIL)).limit(1);
  if (!user) {
    [user] = await db()
      .insert(users)
      .values({
        email: DEMO_EMAIL,
        name: DEMO_NAME,
        passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10),
        mcpToken: newMcpToken(),
      })
      .returning();
    console.log("Created demo user", DEMO_EMAIL);
  } else {
    await db()
      .update(users)
      .set({ passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10) })
      .where(eq(users.id, user.id));
    console.log("Demo user exists, password reset", DEMO_EMAIL);
  }
  await ensureDefaultPolicies(user.id);

  const existing = await db().select().from(reports).where(eq(reports.userId, user.id));
  if (existing.length === 0) {
    const [r] = await db()
      .insert(reports)
      .values({ userId: user.id, title: "Pune vendor visit", shareToken: newShareToken() })
      .returning();
    const d1 = weekdayDaysAgo(9);
    await db()
      .insert(expenses)
      .values([
        { reportId: r.id, vendor: "Vistara UK-841", date: d1, amount: "6420.00", category: "Airfare", notes: "BLR → PNQ" },
        { reportId: r.id, vendor: "Hyatt Pune", date: d1, amount: "9850.00", category: "Lodging", notes: "1 night" },
        { reportId: r.id, vendor: "Ola", date: d1, amount: "385.00", category: "Local Transport", notes: "Airport to hotel" },
        { reportId: r.id, vendor: "Vaishali Restaurant", date: weekdayDaysAgo(8), amount: "1240.00", category: "Meals", notes: "Lunch with vendor team" },
      ]);
    console.log("Seeded sample report");
  }

  console.log("MCP path: /api/mcp/" + user.mcpToken);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
