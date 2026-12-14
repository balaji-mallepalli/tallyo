import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { signupAction } from "@/app/actions";
import { getSessionUserId } from "@/lib/auth";

export default async function SignupPage() {
  if (await getSessionUserId()) redirect("/dashboard");
  return (
    <>
      <h1 className="text-xl font-semibold tracking-tight">Create your account</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Then connect Tallyo to Claude in one step.</p>
      <AuthForm mode="signup" action={signupAction} />
    </>
  );
}
