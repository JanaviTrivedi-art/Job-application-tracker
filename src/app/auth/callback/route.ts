import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseConfig } from "@/lib/supabase/env";

function safeNextPath(value: string | null, baseUrl: string) {
  if (!value?.startsWith("/") || value.startsWith("//")) return "/applications";
  const target = new URL(value, baseUrl);
  return target.origin === new URL(baseUrl).origin
    ? `${target.pathname}${target.search}${target.hash}`
    : "/applications";
}

export async function GET(request: NextRequest) {
  if (!hasSupabaseConfig()) {
    return NextResponse.redirect(new URL("/login?setup=missing", request.url));
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("Could not complete the Supabase sign-in callback.", error);
      return NextResponse.redirect(new URL("/login?error=callback", request.url));
    }
  }

  return NextResponse.redirect(
    new URL(safeNextPath(url.searchParams.get("next"), request.url), request.url),
  );
}
