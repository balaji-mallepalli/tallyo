import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { loginAction } from "@/app/actions";
import { getSessionUserId } from "@/lib/auth";

export default async function LoginPage() {
  if (await getSessionUserId()) redirect("/dashboard");
  return (
    <>
      <h1 className="text-xl font-semibold tracking-tight">Log in</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Welcome back to Tallyo.</p>
      <AuthForm mode="login" action={loginAction} />
    </>
  );
}
