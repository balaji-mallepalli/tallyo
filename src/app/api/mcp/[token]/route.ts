import { createMcpHandler, getPublicOrigin } from "mcp-handler";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { registerTools, SERVER_INSTRUCTIONS } from "@/mcp/tools";

export const maxDuration = 60;

async function handle(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const [user] =
    token && token.length >= 16
      ? await db().select().from(users).where(eq(users.mcpToken, token)).limit(1)
      : [];
  if (!user) {
    return Response.json(
      { error: "Invalid Tallyo connector link. Copy your personal link from Tallyo → Settings." },
      { status: 401 },
    );
  }
  const origin = process.env.APP_URL?.replace(/\/$/, "") || getPublicOrigin(req);
  const handler = createMcpHandler(
    (server) => registerTools(server, { userId: user.id, userName: user.name, origin }),
    {
      serverInfo: { name: "tallyo", version: "1.0.0" },
      instructions: SERVER_INSTRUCTIONS,
    },
  );
  return handler(req);
}

export { handle as GET, handle as POST, handle as DELETE };
