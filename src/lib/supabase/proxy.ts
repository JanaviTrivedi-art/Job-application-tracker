import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/supabase/database.types";
import { getSupabaseConfig, hasSupabaseConfig } from "@/lib/supabase/env";

const AUTH_PATHS = new Set(["/login", "/signup", "/auth/callback"]);
const CACHE_HEADERS = ["cache-control", "expires", "pragma"];

function copyAuthResponse(source: NextResponse, target: NextResponse) {
  source.cookies.getAll().forEach((cookie) => target.cookies.set(cookie));
  CACHE_HEADERS.forEach((name) => {
    const value = source.headers.get(name);
    if (value) target.headers.set(name, value);
  });
  return target;
}

function loginRedirect(request: NextRequest, response: NextResponse) {
  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set(
    "next",
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
  );
  return copyAuthResponse(response, NextResponse.redirect(loginUrl));
}

export async function updateSupabaseSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isAuthPath = AUTH_PATHS.has(pathname);

  if (pathname === "/") return NextResponse.next({ request });

  if (!hasSupabaseConfig()) {
    if (isAuthPath) return NextResponse.next({ request });
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("setup", "missing");
    return NextResponse.redirect(loginUrl);
  }

  const { url, anonKey } = getSupabaseConfig();
  let response = NextResponse.next({ request });
  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
        Object.entries(headers).forEach(([name, value]) => {
          response.headers.set(name, value);
        });
      },
    },
  });

  const { data, error } = await supabase.auth.getClaims();
  if (error && error.name !== "AuthSessionMissingError") {
    console.error("Could not verify the Supabase session.", error);
    return NextResponse.json(
      { error: "Unable to verify your sign-in right now. Please try again." },
      { status: 503 },
    );
  }

  const isAuthenticated = Boolean(data?.claims?.sub);
  if (isAuthPath && pathname !== "/auth/callback" && isAuthenticated) {
    return copyAuthResponse(response, NextResponse.redirect(new URL("/applications", request.url)));
  }
  if (!isAuthPath && !isAuthenticated) {
    return loginRedirect(request, response);
  }

  return response;
}
