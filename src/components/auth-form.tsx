"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { SUPABASE_SETUP_MESSAGE } from "@/lib/supabase/env";

export default function AuthForm({
  mode,
  configured,
}: {
  mode: "login" | "signup";
  configured: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const isSignup = mode === "signup";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setNotice("");
    setPending(true);

    try {
      const supabase = createClient();
      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) throw error;

        if (!data.session) {
          setNotice("Check your inbox for the confirmation link, then sign in.");
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }

      const requestedPath = new URLSearchParams(window.location.search).get("next");
      let nextPath = "/applications";
      if (requestedPath?.startsWith("/") && !requestedPath.startsWith("//")) {
        const target = new URL(requestedPath, window.location.origin);
        if (target.origin === window.location.origin) {
          nextPath = `${target.pathname}${target.search}${target.hash}`;
        }
      }
      router.replace(nextPath);
      router.refresh();
    } catch (error) {
      console.error(`Supabase ${mode} failed.`, error);
      setErrorMessage(
        error instanceof Error ? error.message : "Something went wrong. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f7fb] px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-200/50 sm:p-9">
        <Link href="/applications" className="flex items-center gap-3" aria-label="Pathway home">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold text-white">P</span>
          <span className="text-lg font-semibold tracking-tight text-slate-900">pathway</span>
        </Link>
        <p className="mt-8 text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">
          Your career, in progress
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          {isSignup ? "Create your account" : "Welcome back"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          {isSignup
            ? "Build a calmer, more organized job search."
            : "Sign in to pick up where you left off."}
        </p>

        {!configured && (
          <div role="status" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
            <p className="font-semibold">Connect your Supabase project to continue.</p>
            <p className="mt-1">{SUPABASE_SETUP_MESSAGE}</p>
          </div>
        )}
        {errorMessage && (
          <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {errorMessage}
          </p>
        )}
        {notice && (
          <p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {notice}
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium text-slate-700">
            Email
            <input
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="form-input mt-1.5"
              placeholder="you@example.com"
              disabled={!configured || pending}
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Password
            <input
              type="password"
              autoComplete={isSignup ? "new-password" : "current-password"}
              required
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="form-input mt-1.5"
              placeholder="At least 8 characters"
              disabled={!configured || pending}
            />
          </label>
          <button type="submit" className="button-primary w-full" disabled={!configured || pending}>
            {pending ? "Please wait…" : isSignup ? "Create account" : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          {isSignup ? "Already have an account?" : "New to Pathway?"}{" "}
          <Link
            href={isSignup ? "/login" : "/signup"}
            className="font-semibold text-indigo-600 hover:text-indigo-700"
          >
            {isSignup ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </section>
    </main>
  );
}
