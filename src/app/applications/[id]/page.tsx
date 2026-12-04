"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import {
  fromApplicationRecord,
  getApplicationErrorMessage,
  type JobApplication,
} from "@/lib/applications";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig, SUPABASE_SETUP_MESSAGE } from "@/lib/supabase/env";
import type { Database } from "@/lib/supabase/database.types";

type InterviewRecord = Database["public"]["Tables"]["interviews"]["Row"];

const STATUS_STYLES = {
  Applied: "bg-sky-50 text-sky-700 ring-sky-200",
  Interview: "bg-violet-50 text-violet-700 ring-violet-200",
  Offer: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Rejected: "bg-rose-50 text-rose-700 ring-rose-200",
} as const;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${value.slice(0, 10)}T12:00:00`));
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1.5 text-sm font-medium text-slate-700">{children || "Not set"}</dd>
    </div>
  );
}

function ApplicationDetailsContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const supabase = useMemo(
    () => typeof window !== "undefined" && hasSupabaseConfig() ? createClient() : null,
    [],
  );
  const [userId, setUserId] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [application, setApplication] = useState<JobApplication | null>(null);
  const [interviews, setInterviews] = useState<InterviewRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [interviewType, setInterviewType] = useState("Phone screen");
  const [scheduledAt, setScheduledAt] = useState("");
  const [interviewNotes, setInterviewNotes] = useState("");
  const [isSavingInterview, setIsSavingInterview] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadDetails() {
      try {
        if (!supabase) throw new Error(SUPABASE_SETUP_MESSAGE);
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!userData.user) {
          router.replace("/login");
          return;
        }

        if (!cancelled) {
          setUserId(userData.user.id);
          setUserEmail(userData.user.email ?? "");
        }

        const { data: applicationRow, error: applicationError } = await supabase
          .from("applications")
          .select("*")
          .eq("id", id)
          .eq("user_id", userData.user.id)
          .maybeSingle();
        if (applicationError) throw applicationError;
        if (!applicationRow) {
          if (!cancelled) setErrorMessage("This application was not found or is no longer available.");
          return;
        }

        const { data: interviewRows, error: interviewError } = await supabase
          .from("interviews")
          .select("*")
          .eq("application_id", id)
          .eq("user_id", userData.user.id)
          .order("scheduled_at", { ascending: false });
        if (interviewError) throw interviewError;

        if (!cancelled) {
          setApplication(fromApplicationRecord(applicationRow));
          setInterviews(interviewRows ?? []);
        }
      } catch (error) {
        console.error("Could not load application details.", error);
        if (!cancelled) setErrorMessage(getApplicationErrorMessage(error));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadDetails();
    return () => {
      cancelled = true;
    };
  }, [id, router, supabase]);

  async function addInterview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !userId || !application) return;
    setIsSavingInterview(true);
    setErrorMessage("");
    try {
      const { data, error } = await supabase
        .from("interviews")
        .insert({
          application_id: application.id,
          user_id: userId,
          scheduled_at: new Date(scheduledAt).toISOString(),
          interview_type: interviewType.trim(),
          notes: interviewNotes.trim(),
        })
        .select("*")
        .single();
      if (error) throw error;
      setInterviews((current) =>
        [data, ...current].sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at)),
      );
      setScheduledAt("");
      setInterviewType("Phone screen");
      setInterviewNotes("");
    } catch (error) {
      console.error("Could not add interview.", error);
      setErrorMessage(getApplicationErrorMessage(error));
    } finally {
      setIsSavingInterview(false);
    }
  }

  async function deleteInterview(interview: InterviewRecord) {
    if (!supabase || !userId) return;
    if (!window.confirm("Delete this interview record?")) return;
    setErrorMessage("");
    try {
      const { data, error } = await supabase
        .from("interviews")
        .delete()
        .eq("id", interview.id)
        .eq("application_id", interview.application_id)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("This interview was not found or is no longer available.");
      setInterviews((current) => current.filter((item) => item.id !== interview.id));
    } catch (error) {
      console.error("Could not delete interview.", error);
      setErrorMessage(getApplicationErrorMessage(error));
    }
  }

  async function signOut() {
    if (!supabase) return;
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      router.replace("/login");
      router.refresh();
    } catch (error) {
      console.error("Could not sign out.", error);
      setErrorMessage(getApplicationErrorMessage(error));
    }
  }

  return (
    <main className="min-h-screen bg-[#f6f7fb] px-4 py-6 sm:px-7 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold text-white">P</span>
            <span>
              <span className="block font-semibold text-slate-900">pathway</span>
              <span className="hidden text-xs text-slate-400 sm:block">{userEmail}</span>
            </span>
          </Link>
          <div className="flex gap-2">
            <Link href="/" className="button-secondary">Dashboard</Link>
            <button type="button" onClick={() => void signOut()} className="button-secondary">Sign out</button>
          </div>
        </header>

        {errorMessage && (
          <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {errorMessage}
          </p>
        )}

        {isLoading ? (
          <div role="status" className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center text-sm text-slate-500">
            Loading application details…
          </div>
        ) : !application ? (
          <section className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center">
            <h1 className="text-lg font-semibold text-slate-900">Application unavailable</h1>
            <p className="mt-2 text-sm text-slate-500">The record may have been deleted, or the database may need its migration.</p>
            <Link href="/" className="button-primary mt-5">Back to dashboard</Link>
          </section>
        ) : (
          <>
            <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div>
                  <Link href="/" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">← All applications</Link>
                  <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{application.company}</h1>
                  <p className="mt-1 text-slate-600">{application.jobTitle}</p>
                </div>
                <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ${STATUS_STYLES[application.status]}`}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {application.status}
                </span>
              </div>
              <dl className="mt-7 grid gap-x-8 gap-y-5 border-t border-slate-100 pt-6 sm:grid-cols-2 lg:grid-cols-4">
                <Detail label="Location">{application.location}</Detail>
                <Detail label="Job type">{application.jobType}</Detail>
                <Detail label="Applied">{formatDate(application.applicationDate)}</Detail>
                <Detail label="Salary">{application.salary}</Detail>
                <Detail label="Follow-up">
                  {application.followUpDate ? formatDate(application.followUpDate) : null}
                </Detail>
                <Detail label="Next interview">
                  {application.interviewAt ? formatDateTime(application.interviewAt) : null}
                </Detail>
                <Detail label="Job listing">
                  {application.jobUrl ? (
                    <a href={application.jobUrl} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">
                      Open listing
                    </a>
                  ) : null}
                </Detail>
              </dl>
            </section>

            <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
              <div className="space-y-6">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <h2 className="font-semibold text-slate-900">Job description</h2>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-600">
                    {application.jobDescription || "No job description has been added."}
                  </p>
                </section>
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <h2 className="font-semibold text-slate-900">Your notes</h2>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-600">
                    {application.notes || "No notes yet. Add notes from the application form on your dashboard."}
                  </p>
                </section>
              </div>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-slate-900">Interview tracking</h2>
                    <p className="mt-1 text-sm text-slate-500">Schedule and keep notes for each round.</p>
                  </div>
                  <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">{interviews.length}</span>
                </div>
                <form onSubmit={addInterview} className="mt-5 space-y-3 rounded-xl bg-slate-50 p-4">
                  <label className="block text-xs font-semibold text-slate-600">
                    Interview type
                    <input
                      required
                      maxLength={80}
                      value={interviewType}
                      onChange={(event) => setInterviewType(event.target.value)}
                      className="form-input mt-1.5 bg-white text-sm font-normal"
                      placeholder="e.g. Recruiter screen"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-600">
                    Date and time
                    <input
                      required
                      type="datetime-local"
                      value={scheduledAt}
                      onChange={(event) => setScheduledAt(event.target.value)}
                      className="form-input mt-1.5 bg-white text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-600">
                    Notes
                    <textarea
                      rows={2}
                      maxLength={10000}
                      value={interviewNotes}
                      onChange={(event) => setInterviewNotes(event.target.value)}
                      className="form-input mt-1.5 resize-y bg-white text-sm font-normal"
                      placeholder="Topics, interviewer, or preparation notes"
                    />
                  </label>
                  <button type="submit" disabled={isSavingInterview || !userId} className="button-primary w-full">
                    {isSavingInterview ? "Saving interview…" : "Add interview"}
                  </button>
                </form>

                <div className="mt-5">
                  {interviews.length ? (
                    <ol className="space-y-3">
                      {interviews.map((interview) => (
                        <li key={interview.id} className="rounded-xl border border-slate-100 p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-slate-800">{interview.interview_type}</p>
                              <p className="mt-1 text-xs text-slate-500">{formatDateTime(interview.scheduled_at)}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void deleteInterview(interview)}
                              aria-label={`Delete ${interview.interview_type}`}
                              className="rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              Delete
                            </button>
                          </div>
                          {interview.notes && (
                            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{interview.notes}</p>
                          )}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
                      No interviews recorded yet.
                    </p>
                  )}
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

export default function ApplicationDetailsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f6f7fb] px-4 py-16 text-center text-sm text-slate-500">
          Loading application details…
        </main>
      }
    >
      <ApplicationDetailsContent />
    </Suspense>
  );
}
