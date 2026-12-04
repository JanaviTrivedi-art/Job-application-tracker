import type { Metadata } from "next";
import AuthForm from "@/components/auth-form";
import { hasSupabaseConfig } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Sign in | Pathway",
};

export default function LoginPage() {
  return <AuthForm mode="login" configured={hasSupabaseConfig()} />;
}
