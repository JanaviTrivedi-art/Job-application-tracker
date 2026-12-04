import type { Metadata } from "next";
import AuthForm from "@/components/auth-form";
import { hasSupabaseConfig } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Create account | Pathway",
};

export default function SignupPage() {
  return <AuthForm mode="signup" configured={hasSupabaseConfig()} />;
}
