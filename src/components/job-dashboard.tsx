"use client";

import { ChangeEvent, FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  fromApplicationRecord,
  getApplicationErrorMessage,
  toApplicationRecord,
  type ApplicationFormValues,
  type JobApplication,
} from "@/lib/applications";
import { hasSupabaseConfig, SUPABASE_SETUP_MESSAGE } from "@/lib/supabase/env";
import { parseApplicationsCsv } from "@/lib/csv";
import type { ApplicationStatus, Database, JobType } from "@/lib/supabase/database.types";

type IconName =
  | "grid"
  | "briefcase"
  | "chart"
  | "search"
  | "bell"
  | "plus"
  | "chevron"
  | "calendar"
  | "filter"
  | "edit"
  | "trash"
  | "close"
  | "arrow"
  | "clock"
  | "location"
  | "spark"
  | "check";

const STATUSES: ApplicationStatus[] = ["Saved", "Applied", "Assessment", "Interview", "Offer", "Rejected"];

const STATUS_STYLES: Record<ApplicationStatus, string> = {
  Saved: "bg-slate-100 text-slate-700 ring-slate-200",
  Applied: "bg-sky-50 text-sky-700 ring-sky-200",
  Assessment: "bg-amber-50 text-amber-700 ring-amber-200",
  Interview: "bg-violet-50 text-violet-700 ring-violet-200",
  Offer: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Rejected: "bg-rose-50 text-rose-700 ring-rose-200",
};

const STAT_CARD_STYLES = [
  { icon: "briefcase" as const, color: "bg-indigo-50 text-indigo-600", label: "Total applications", key: "total" },
  { icon: "spark" as const, color: "bg-slate-100 text-slate-600", label: "Saved", key: "Saved" },
  { icon: "arrow" as const, color: "bg-sky-50 text-sky-600", label: "Applied", key: "Applied" },
  { icon: "check" as const, color: "bg-amber-50 text-amber-600", label: "Assessment", key: "Assessment" },
  { icon: "calendar" as const, color: "bg-violet-50 text-violet-600", label: "Interviews", key: "Interview" },
  { icon: "check" as const, color: "bg-emerald-50 text-emerald-600", label: "Offers", key: "Offer" },
  { icon: "close" as const, color: "bg-rose-50 text-rose-600", label: "Rejected", key: "Rejected" },
] as const;

type ApplicationTask = Database["public"]["Tables"]["application_tasks"]["Row"];

const LEGACY_STORAGE_KEY = "pathway-job-applications-v1";

type LegacyApplication = {
  id: string;
  company: string;
  jobTitle: string;
  location: string;
  applicationDate: string;
  status: ApplicationStatus;
};

const COMPANY_COLORS = [
  "bg-indigo-100 text-indigo-700",
  "bg-rose-100 text-rose-700",
  "bg-amber-100 text-amber-700",
  "bg-emerald-100 text-emerald-700",
  "bg-sky-100 text-sky-700",
  "bg-fuchsia-100 text-fuchsia-700",
];

function isValidDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isLegacyApplication(value: unknown): value is LegacyApplication {
  if (typeof value !== "object" || value === null) return false;
  const application = value as Record<string, unknown>;
  return (
    typeof application.id === "string" &&
    typeof application.company === "string" &&
    application.company.trim().length > 0 &&
    typeof application.jobTitle === "string" &&
    application.jobTitle.trim().length > 0 &&
    typeof application.location === "string" &&
    typeof application.applicationDate === "string" &&
    isValidDateOnly(application.applicationDate) &&
    STATUSES.includes(application.status as ApplicationStatus)
  );
}

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const icons: Record<IconName, ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>,
    briefcase: <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2" /></>,
    chart: <><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-5 5" /><path d="M16 9h3v3" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    chevron: <path d="m7 10 5 5 5-5" />,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    filter: <><path d="M4 7h16M7 12h10M10 17h4" /><circle cx="8" cy="7" r="1.5" fill="currentColor" stroke="none" /><circle cx="15" cy="12" r="1.5" fill="currentColor" stroke="none" /></>,
    edit: <><path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z" /></>,
    trash: <><path d="M4 7h16M10 11v6M14 11v6M5 7l1 14h12l1-14M9 7V4h6v3" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    location: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" /><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" /></>,
    check: <path d="m5 12 4 4L19 6" />,
  };

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icons[name]}
    </svg>
  );
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00`));
}

function todayAsInputValue() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function initials(company: string) {
  return company
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function companyColor(company: string) {
  const hash = [...company].reduce((total, character) => total + character.charCodeAt(0), 0);
  return COMPANY_COLORS[hash % COMPANY_COLORS.length];
}

function formatForDateTimeInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function StatusBadge({ status }: { status: ApplicationStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${STATUS_STYLES[status]}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

function StatCard({
  label,
  value,
  icon,
  color,
  note,
}: {
  label: string;
  value: number;
  icon: IconName;
  color: string;
  note: string;
}) {
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm shadow-slate-200/30 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-slate-500">{label}</span>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${color}`}>
          <Icon name={icon} size={17} />
        </span>
      </div>
      <div className="mt-4 flex items-end justify-between gap-2">
        <span className="text-3xl font-semibold tracking-tight text-slate-900">{value}</span>
        <span className="pb-1 text-xs text-slate-400">{note}</span>
      </div>
    </article>
  );
}

function ApplicationForm({
  initialApplication,
  initialJobUrl = "",
  onClose,
  onSave,
}: {
  initialApplication: JobApplication | null;
  initialJobUrl?: string;
  onClose: () => void;
  onSave: (application: ApplicationFormValues) => Promise<void>;
}) {
  const [company, setCompany] = useState(initialApplication?.company ?? "");
  const [jobTitle, setJobTitle] = useState(initialApplication?.jobTitle ?? "");
  const [location, setLocation] = useState(initialApplication?.location ?? "");
  const [jobType, setJobType] = useState<JobType | "">(initialApplication?.jobType ?? "");
  const [jobDescription, setJobDescription] = useState(initialApplication?.jobDescription ?? "");
  const [applicationDate, setApplicationDate] = useState(
    initialApplication?.applicationDate ?? todayAsInputValue(),
  );
  const [status, setStatus] = useState<ApplicationStatus>(initialApplication?.status ?? "Saved");
  const [salary, setSalary] = useState(initialApplication?.salary ?? "");
  const [jobUrl, setJobUrl] = useState(initialApplication?.jobUrl ?? initialJobUrl);
  const [notes, setNotes] = useState(initialApplication?.notes ?? "");
  const [interviewAt, setInterviewAt] = useState(
    formatForDateTimeInput(initialApplication?.interviewAt ?? null),
  );
  const [followUpDate, setFollowUpDate] = useState(initialApplication?.followUpDate ?? "");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSaveError("");
    try {
      await onSave({
        company: company.trim(),
        jobTitle: jobTitle.trim(),
        location: location.trim(),
        jobType: jobType || null,
        jobDescription: jobDescription.trim(),
        applicationDate,
        status,
        salary: salary.trim() || null,
        jobUrl: jobUrl.trim() || null,
        notes: notes.trim(),
        interviewAt: interviewAt ? new Date(interviewAt).toISOString() : null,
        followUpDate: followUpDate || null,
      });
    } catch (error) {
      console.error("Could not save this application.", error);
      setSaveError(getApplicationErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="application-form-title"
        className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl shadow-slate-950/20 sm:p-8"
      >
        <div className="mb-6 flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">
              Application details
            </p>
            <h2 id="application-form-title" className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              {initialApplication ? "Edit application" : "Add an application"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">Keep every opportunity in one place.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close form"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <Icon name="close" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm font-medium text-slate-700">
            Company name
            <input
              autoFocus
              required
              maxLength={80}
              value={company}
              onChange={(event) => setCompany(event.target.value)}
              placeholder="e.g. Acme, Inc."
              className="form-input mt-1.5"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Job title
            <input
              required
              maxLength={100}
              value={jobTitle}
              onChange={(event) => setJobTitle(event.target.value)}
              placeholder="e.g. Product Designer"
              className="form-input mt-1.5"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Location
            <input
              maxLength={100}
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="e.g. Remote or New York, NY (optional)"
              className="form-input mt-1.5"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-700">
              Application date
              <input
                type="date"
                required
                value={applicationDate}
                onChange={(event) => setApplicationDate(event.target.value)}
                className="form-input mt-1.5"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Status
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as ApplicationStatus)}
                className="form-input mt-1.5"
              >
                {STATUSES.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Job type
              <select
                value={jobType}
                onChange={(event) => setJobType(event.target.value as JobType | "")}
                className="form-input mt-1.5"
              >
                <option value="">Not specified</option>
                {["Full-time", "Part-time", "Contract", "Internship", "Temporary", "Other"].map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Salary
              <input
                maxLength={160}
                value={salary}
                onChange={(event) => setSalary(event.target.value)}
                placeholder="e.g. $90k–$110k"
                className="form-input mt-1.5"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Job listing URL
              <input
                type="url"
                maxLength={2048}
                value={jobUrl}
                onChange={(event) => setJobUrl(event.target.value)}
                placeholder="https://example.com/job"
                className="form-input mt-1.5"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Interview date and time
              <input
                type="datetime-local"
                value={interviewAt}
                onChange={(event) => setInterviewAt(event.target.value)}
                className="form-input mt-1.5"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Follow-up date
              <input
                type="date"
                value={followUpDate}
                onChange={(event) => setFollowUpDate(event.target.value)}
                className="form-input mt-1.5"
              />
            </label>
          </div>
          <label className="block text-sm font-medium text-slate-700">
            Job description
            <textarea
              rows={3}
              maxLength={20000}
              value={jobDescription}
              onChange={(event) => setJobDescription(event.target.value)}
              className="form-input mt-1.5 resize-y"
              placeholder="Add a short description or key responsibilities"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Notes
            <textarea
              rows={3}
              maxLength={20000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="form-input mt-1.5 resize-y"
              placeholder="Recruiter contact, follow-up reminders, or anything else to remember"
            />
          </label>
          {saveError && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {saveError}
            </p>
          )}
          <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} disabled={saving} className="button-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="button-primary">
              <Icon name="check" size={16} />
              {saving ? "Saving…" : initialApplication ? "Save changes" : "Add application"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function CompanyMark({ company }: { company: string }) {
  return (
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${companyColor(company)}`}>
      {initials(company)}
    </span>
  );
}

function ApplicationActions({
  onEdit,
  onDelete,
}: {
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onEdit}
        aria-label="Edit application"
        title="Edit application"
        className="rounded-lg p-2 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600"
      >
        <Icon name="edit" size={16} />
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label="Delete application"
        title="Delete application"
        className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
      >
        <Icon name="trash" size={16} />
      </button>
    </div>
  );
}

function NavigationLink({
  href,
  icon,
  children,
  active,
}: {
  href: string;
  icon: IconName;
  children: ReactNode;
  active?: boolean;
}) {
  return (
    <a
      href={href}
      className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
        active
          ? "bg-indigo-500 text-white shadow-lg shadow-indigo-950/15"
          : "text-slate-400 hover:bg-white/5 hover:text-white"
      }`}
    >
      <Icon name={icon} size={18} />
      {children}
    </a>
  );
}

export default function JobDashboard() {
  const router = useRouter();
  const supabase = useMemo(
    () => typeof window !== "undefined" && hasSupabaseConfig() ? createClient() : null,
    [],
  );
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [tasks, setTasks] = useState<ApplicationTask[]>([]);
  const [userId, setUserId] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [taskLoadError, setTaskLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [legacyApplications, setLegacyApplications] = useState<LegacyApplication[]>([]);
  const [legacyImportError, setLegacyImportError] = useState("");
  const [isImportingLegacy, setIsImportingLegacy] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "All statuses">("All statuses");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingApplication, setEditingApplication] = useState<JobApplication | null>(null);
  const [initialJobUrl, setInitialJobUrl] = useState("");
  const [isImportingCsv, setIsImportingCsv] = useState(false);
  const [csvImportError, setCsvImportError] = useState("");
  const [csvImportMessage, setCsvImportMessage] = useState("");
  const csvInputRef = useRef<HTMLInputElement>(null);
  const [reportingDate, setReportingDate] = useState<Date | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadApplications() {
      try {
        if (!supabase) throw new Error(SUPABASE_SETUP_MESSAGE);
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!userData.user) {
          router.replace("/login");
          return;
        }

        if (!cancelled) {
          setReportingDate(new Date());
          setUserId(userData.user.id);
          setUserEmail(userData.user.email ?? "");
        }

        try {
          const importMarker = `pathway-local-imported-v1:${userData.user.id}`;
          if (window.localStorage.getItem(importMarker) !== "true") {
            const legacyJson = window.localStorage.getItem(LEGACY_STORAGE_KEY);
            if (legacyJson) {
              const parsed: unknown = JSON.parse(legacyJson);
              if (!Array.isArray(parsed) || !parsed.every(isLegacyApplication)) {
                throw new Error("The previous browser-saved applications have an invalid format.");
              }
              if (!cancelled) setLegacyApplications(parsed);
            }
          }
        } catch (error) {
          console.error("Could not read applications saved by the previous dashboard.", error);
          if (!cancelled) {
            setLegacyImportError("Previous browser data could not be read. It has not been changed.");
          }
        }

        const { data, error } = await supabase
          .from("applications")
          .select("*")
          .eq("user_id", userData.user.id)
          .order("application_date", { ascending: false });
        if (error) throw error;
        if (!cancelled) setApplications((data ?? []).map(fromApplicationRecord));

        const { data: taskRows, error: taskError } = await supabase
          .from("application_tasks")
          .select("*")
          .eq("user_id", userData.user.id)
          .is("completed_at", null)
          .order("due_date", { ascending: true })
          .limit(8);
        if (taskError) {
          console.error("Could not load application reminders.", taskError);
          if (!cancelled) setTaskLoadError(getApplicationErrorMessage(taskError));
        } else if (!cancelled) {
          setTasks(taskRows ?? []);
        }
      } catch (error) {
        console.error("Could not load applications from Supabase.", error);
        if (!cancelled) {
          const message = getApplicationErrorMessage(error);
          if (message.includes("application_tasks")) setTaskLoadError(message);
          else setLoadError(message);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadApplications();
    return () => {
      cancelled = true;
    };
  }, [router, supabase]);

  const counts = useMemo(() => {
    return applications.reduce(
      (result, application) => {
        result[application.status] += 1;
        return result;
      },
      { Saved: 0, Applied: 0, Assessment: 0, Interview: 0, Offer: 0, Rejected: 0 },
    );
  }, [applications]);

  const filteredApplications = useMemo(() => {
    const query = search.trim().toLowerCase();
    return applications
      .filter((application) => {
        const matchesStatus = statusFilter === "All statuses" || application.status === statusFilter;
        const matchesQuery =
          !query ||
          `${application.company} ${application.jobTitle}`
            .toLowerCase()
            .includes(query);
        return matchesStatus && matchesQuery;
      })
      .sort((first, second) =>
        sortOrder === "newest"
          ? second.applicationDate.localeCompare(first.applicationDate)
          : first.applicationDate.localeCompare(second.applicationDate),
      );
  }, [applications, search, sortOrder, statusFilter]);

  function openNewApplication() {
    setEditingApplication(null);
    setInitialJobUrl("");
    setIsFormOpen(true);
  }

  function openFromListingUrl() {
    const enteredUrl = window.prompt("Paste the public job listing URL:");
    if (!enteredUrl) return;
    try {
      const parsedUrl = new URL(enteredUrl.trim());
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        throw new Error("Use a job listing link that starts with http:// or https://.");
      }
      setEditingApplication(null);
      setInitialJobUrl(parsedUrl.toString());
      setIsFormOpen(true);
    } catch (error) {
      setActionError(
        error instanceof Error && error.message.startsWith("Use ")
          ? error.message
          : "Enter a valid http:// or https:// job listing URL.",
      );
    }
  }

  function openEditApplication(application: JobApplication) {
    setEditingApplication(application);
    setInitialJobUrl("");
    setIsFormOpen(true);
  }

  async function saveApplication(values: ApplicationFormValues) {
    if (!supabase || !userId) throw new Error("Your session is still loading. Please try again.");
    setActionError("");
    const databaseValues = toApplicationRecord(values);

    if (editingApplication) {
      const { data, error } = await supabase
        .from("applications")
        .update(databaseValues)
        .eq("id", editingApplication.id)
        .eq("user_id", userId)
        .select("*")
        .single();
      if (error) throw error;
      setApplications((current) =>
        current.map((application) =>
          application.id === editingApplication.id
            ? fromApplicationRecord(data)
            : application,
        ),
      );
    } else {
      const { data, error } = await supabase
        .from("applications")
        .insert({ ...databaseValues, user_id: userId })
        .select("*")
        .single();
      if (error) throw error;
      setApplications((current) => [fromApplicationRecord(data), ...current]);
    }
    setIsFormOpen(false);
    setEditingApplication(null);
    setInitialJobUrl("");
  }

  async function importCsv(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!supabase || !userId) {
      setCsvImportError("Your sign-in is still loading. Please try again.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setCsvImportError("CSV files must be 5 MB or smaller.");
      return;
    }

    setCsvImportError("");
    setCsvImportMessage("");
    setIsImportingCsv(true);
    try {
      const parsed = parseApplicationsCsv(await file.text());
      if (parsed.errors.length) {
        setCsvImportError(parsed.errors.join(" "));
        return;
      }
      if (!parsed.applications.length) {
        setCsvImportError("No valid application rows were found.");
        return;
      }
      if (!window.confirm(`Import ${parsed.applications.length} applications into your account?`)) return;

      const { data, error } = await supabase
        .from("applications")
        .insert(
          parsed.applications.map((application) => ({
            ...toApplicationRecord(application),
            user_id: userId,
          })),
        )
        .select("*");
      if (error) throw error;
      const importedApplications = (data ?? []).map(fromApplicationRecord);
      setApplications((current) => [...importedApplications, ...current]);
      setCsvImportMessage(`Imported ${importedApplications.length} applications successfully.`);
    } catch (error) {
      console.error("Could not import applications from CSV.", error);
      setCsvImportError(getApplicationErrorMessage(error));
    } finally {
      setIsImportingCsv(false);
    }
  }

  async function completeTask(task: ApplicationTask) {
    if (!supabase || !userId) return;
    setActionError("");
    try {
      const { data, error } = await supabase
        .from("application_tasks")
        .update({ completed_at: new Date().toISOString() })
        .eq("id", task.id)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("This reminder is no longer available.");
      setTasks((current) => current.filter((item) => item.id !== task.id));
    } catch (error) {
      console.error("Could not complete the reminder.", error);
      setActionError(getApplicationErrorMessage(error));
    }
  }

  async function importLegacyApplications() {
    if (!supabase || !userId || !legacyApplications.length) return;
    const confirmed = window.confirm(
      `Copy ${legacyApplications.length} browser-saved applications into the signed-in account${userEmail ? ` (${userEmail})` : ""}? The browser copy will be kept.`,
    );
    if (!confirmed) return;

    setIsImportingLegacy(true);
    setLegacyImportError("");
    try {
      const { data, error } = await supabase
        .from("applications")
        .insert(
          legacyApplications.map((application) => ({
            user_id: userId,
            company_name: application.company.trim(),
            job_title: application.jobTitle.trim(),
            location: application.location.trim(),
            job_type: null,
            job_description: "",
            application_date: application.applicationDate,
            status: application.status,
            salary: null,
            job_url: null,
            notes: "",
            interview_at: null,
            follow_up_date: null,
          })),
        )
        .select("*");
      if (error) throw error;

      setApplications((current) => [
        ...(data ?? []).map(fromApplicationRecord),
        ...current,
      ]);
      setLegacyApplications([]);
      try {
        window.localStorage.setItem(`pathway-local-imported-v1:${userId}`, "true");
      } catch (error) {
        console.error("Imported records, but could not save the import marker.", error);
        setLegacyImportError("Import completed, but this browser could not save its import marker. Do not import the same records again.");
      }
    } catch (error) {
      console.error("Could not import previous browser applications.", error);
      setLegacyImportError(getApplicationErrorMessage(error));
    } finally {
      setIsImportingLegacy(false);
    }
  }

  async function deleteApplication(application: JobApplication) {
    if (!supabase || !userId) return;
    if (!window.confirm(`Delete the ${application.jobTitle} application at ${application.company}?`)) return;
    setActionError("");
    try {
      const { data: attachmentRows, error: attachmentQueryError } = await supabase
        .from("application_attachments")
        .select("storage_path")
        .eq("application_id", application.id)
        .eq("user_id", userId);
      if (attachmentQueryError) throw attachmentQueryError;
      if (attachmentRows?.length) {
        const { error: storageError } = await supabase.storage
          .from("application-documents")
          .remove(attachmentRows.map((attachment) => attachment.storage_path));
        if (storageError) throw storageError;
      }

      const { data, error } = await supabase
        .from("applications")
        .delete()
        .eq("id", application.id)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("This application was not found or is no longer available.");
      setApplications((current) => current.filter((item) => item.id !== application.id));
      setTasks((current) => current.filter((task) => task.application_id !== application.id));
    } catch (error) {
      console.error("Could not delete application.", error);
      setActionError(getApplicationErrorMessage(error));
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
      setActionError(getApplicationErrorMessage(error));
    }
  }

  function exportCsv() {
    const headers = [
      "Company",
      "Job title",
      "Location",
      "Job type",
      "Application date",
      "Status",
      "Salary",
      "Job URL",
      "Interview date",
      "Follow-up date",
      "Job description",
      "Notes",
    ];
    const rows = filteredApplications.map((application) => [
      application.company,
      application.jobTitle,
      application.location,
      application.jobType ?? "",
      application.applicationDate,
      application.status,
      application.salary ?? "",
      application.jobUrl ?? "",
      application.interviewAt ?? "",
      application.followUpDate ?? "",
      application.jobDescription,
      application.notes,
    ]);
    const csvCell = (value: string) => {
      const safeValue = /^[\u0000-\u0020\u00a0]*[=+\-@]/.test(value) ? `'${value}` : value;
      return `"${safeValue.replace(/"/g, '""')}"`;
    };
    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "pathway-applications.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const stats = STAT_CARD_STYLES.map((stat) => ({
    ...stat,
    value: stat.key === "total" ? applications.length : counts[stat.key],
    note:
      stat.key === "total"
        ? "in your pipeline"
        : `${applications.length ? Math.round((counts[stat.key] / applications.length) * 100) : 0}% of total`,
  }));
  const weeklyProgress = useMemo(() => {
    if (!reportingDate) {
      return Array.from({ length: 6 }, () => ({ label: "—", total: 0 }));
    }
    const now = reportingDate;
    const mondayOffset = (now.getDay() + 6) % 7;
    const currentMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
    return Array.from({ length: 6 }, (_, index) => {
      const start = new Date(currentMonday);
      start.setDate(currentMonday.getDate() - (5 - index) * 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 7);
      const total = applications.filter((application) => {
        const date = new Date(`${application.applicationDate}T00:00:00`);
        return date >= start && date < end;
      }).length;
      return {
        label: start.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        total,
      };
    });
  }, [applications, reportingDate]);
  const maxWeeklyProgress = Math.max(1, ...weeklyProgress.map((week) => week.total));
  const displayName = userEmail ? userEmail.split("@")[0] : "your account";

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-slate-900 lg:flex">
      <aside className="flex shrink-0 flex-col bg-[#111b2b] text-white lg:sticky lg:top-0 lg:h-screen lg:w-[248px]">
        <div className="flex items-center justify-between px-5 py-4 lg:px-6 lg:pb-8 lg:pt-7">
          <a href="#dashboard" className="flex items-center gap-3" aria-label="Pathway home">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-lg shadow-indigo-950/30">
              <Icon name="briefcase" size={19} />
            </span>
            <span>
              <span className="block text-[17px] font-semibold tracking-tight">pathway</span>
              <span className="block text-[10px] font-medium uppercase tracking-[0.2em] text-slate-400">career companion</span>
            </span>
          </a>
          <a
            href="#tasks"
            aria-label="Open task reminders"
            className="relative rounded-xl p-2 text-slate-400 transition hover:bg-white/5 hover:text-white lg:hidden"
          >
            <Icon name="bell" />
            {tasks.length > 0 && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-indigo-400" />}
          </a>
        </div>

        <div className="px-4 pb-4 lg:px-4">
          <p className="hidden px-3 pb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 lg:block">Workspace</p>
          <nav aria-label="Main navigation" className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible">
            <NavigationLink href="#dashboard" icon="grid" active>Overview</NavigationLink>
            <NavigationLink href="#applications" icon="briefcase">Applications</NavigationLink>
            <NavigationLink href="#insights" icon="chart">Insights</NavigationLink>
            <NavigationLink href="#tasks" icon="calendar">Reminders</NavigationLink>
          </nav>
        </div>

        <div className="mx-4 mb-5 mt-auto hidden rounded-2xl border border-white/10 bg-white/[0.04] p-4 lg:block">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400/10 text-amber-300">
            <Icon name="spark" size={16} />
          </span>
          <p className="mt-3 text-sm font-semibold">Your next move starts here</p>
          <p className="mt-1 text-xs leading-5 text-slate-400">Small steps add up. Keep your search moving forward.</p>
          <a href="#applications" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300 hover:text-indigo-200">
            View applications <Icon name="arrow" size={13} />
          </a>
        </div>

        <div className="hidden items-center gap-3 border-t border-white/10 px-6 py-5 lg:flex">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-amber-200 to-orange-300 text-xs font-bold text-orange-900">{initials(displayName)}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{displayName}</span>
            <span className="block truncate text-xs text-slate-400">{userEmail}</span>
          </span>
          <Icon name="chevron" size={16} />
        </div>
      </aside>

      <main id="dashboard" className="min-w-0 flex-1 px-4 pb-10 pt-2 sm:px-7 lg:px-10 lg:pt-8 xl:px-12">
        <header className="mb-8 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-400">YOUR JOB SEARCH WORKSPACE</p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">Welcome back, {displayName} <span aria-hidden="true">✦</span></h1>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <button type="button" onClick={() => void signOut()} className="button-secondary px-3 text-xs">
              Sign out
            </button>
            <div className="hidden items-center gap-3 sm:flex">
              <a href="#tasks" aria-label="Open task reminders" className="relative rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500 shadow-sm transition hover:bg-slate-50">
                <Icon name="bell" />
                {tasks.length > 0 && <span className="absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full bg-indigo-500" />}
              </a>
              <button type="button" onClick={openFromListingUrl} disabled={!userId || isLoading} className="button-secondary hidden md:inline-flex">
                Add from URL
              </button>
              <button onClick={openNewApplication} disabled={!userId || isLoading} className="button-primary">
                <Icon name="plus" size={17} />
                Add application
              </button>
            </div>
          </div>
        </header>

        {(loadError || actionError) && (
          <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {actionError || loadError}
          </p>
        )}
        {legacyImportError && (
          <p role="alert" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {legacyImportError}
          </p>
        )}
        {csvImportError && (
          <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {csvImportError}
          </p>
        )}
        {csvImportMessage && (
          <p role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {csvImportMessage}
          </p>
        )}
        {legacyApplications.length > 0 && (
          <div className="mb-5 flex flex-col gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-indigo-950">
                Previous browser data found ({legacyApplications.length})
              </p>
              <p className="mt-1 text-xs leading-5 text-indigo-800">
                Copy these applications into the signed-in account. Your browser copy will be kept.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void importLegacyApplications()}
              disabled={isImportingLegacy}
              className="button-primary shrink-0"
            >
              {isImportingLegacy ? "Importing…" : "Import browser data"}
            </button>
          </div>
        )}

        <section className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-indigo-600">Your career, in progress</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">Application overview</h2>
            <p className="mt-1.5 text-sm text-slate-500">A clear view of every opportunity you&apos;re pursuing.</p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:hidden">
            <button onClick={openNewApplication} disabled={!userId || isLoading} className="button-primary w-full">
              <Icon name="plus" size={17} />
              Add application
            </button>
            <button type="button" onClick={openFromListingUrl} disabled={!userId || isLoading} className="button-secondary w-full">
              Add from job listing URL
            </button>
          </div>
        </section>

        <section aria-label="Application statistics" className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4 2xl:grid-cols-7">
          {stats.map((stat) => (
            <StatCard
              key={stat.key}
              label={stat.label}
              value={stat.value}
              icon={stat.icon}
              color={stat.color}
              note={stat.note}
            />
          ))}
        </section>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,0.8fr)] xl:items-start">
        <section id="applications" className="scroll-mt-6 min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/30">
          <div className="flex flex-col gap-4 border-b border-slate-100 px-5 py-5 sm:px-6 sm:py-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">Recent applications</h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500">{applications.length}</span>
              </div>
              <p className="mt-1 text-sm text-slate-500">Keep track of where every opportunity stands.</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="relative block flex-1">
                <span className="sr-only">Search applications</span>
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                  <Icon name="search" size={17} />
                </span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search applications"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100 sm:w-56"
                />
              </label>
              <label className="relative">
                <span className="sr-only">Filter by status</span>
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                  <Icon name="filter" size={17} />
                </span>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as ApplicationStatus | "All statuses")}
                  className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-600 outline-none transition focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100 sm:w-[158px]"
                >
                  <option>All statuses</option>
                  {STATUSES.map((status) => <option key={status}>{status}</option>)}
                </select>
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-400"><Icon name="chevron" size={15} /></span>
              </label>
              <label className="relative">
                <span className="sr-only">Sort applications by date</span>
                <select
                  value={sortOrder}
                  onChange={(event) => setSortOrder(event.target.value as "newest" | "oldest")}
                  className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-8 text-sm text-slate-600 outline-none transition focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100 sm:w-[145px]"
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                </select>
                <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-slate-400"><Icon name="chevron" size={15} /></span>
              </label>
              <button
                type="button"
                onClick={exportCsv}
                disabled={!filteredApplications.length}
                className="button-secondary h-10 w-full whitespace-nowrap sm:w-auto"
              >
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                disabled={!userId || isImportingCsv}
                className="button-secondary h-10 w-full whitespace-nowrap sm:w-auto"
              >
                {isImportingCsv ? "Importing…" : "Import CSV"}
              </button>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                aria-label="Choose applications CSV file"
                className="sr-only"
                onChange={(event) => void importCsv(event)}
              />
            </div>
          </div>

          {isLoading ? (
            <div role="status" className="flex items-center justify-center gap-3 px-6 py-14 text-sm text-slate-500">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
              Loading your applications…
            </div>
          ) : filteredApplications.length > 0 ? (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[780px] text-left">
                  <thead>
                    <tr className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                      <th className="px-6 py-3.5">Company</th>
                      <th className="px-4 py-3.5">Job title</th>
                      <th className="px-4 py-3.5">Location</th>
                      <th className="px-4 py-3.5">Applied on</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredApplications.map((application) => (
                      <tr key={application.id} className="transition hover:bg-slate-50/70">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <CompanyMark company={application.company} />
                            <a
                              href={`/applications/${application.id}`}
                              className="font-semibold text-slate-800 hover:text-indigo-600"
                            >
                              {application.company}
                            </a>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-sm font-medium text-slate-700">{application.jobTitle}</td>
                        <td className="px-4 py-4">
                          <span className="flex items-center gap-1.5 text-sm text-slate-500">
                            <Icon name="location" size={14} />{application.location}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span className="flex items-center gap-1.5 whitespace-nowrap text-sm text-slate-500">
                            <Icon name="calendar" size={14} />{formatDate(application.applicationDate)}
                          </span>
                        </td>
                        <td className="px-4 py-4"><StatusBadge status={application.status} /></td>
                        <td className="px-4 py-4">
                          <div className="flex justify-end">
                            <ApplicationActions
                              onEdit={() => openEditApplication(application)}
                              onDelete={() => deleteApplication(application)}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="divide-y divide-slate-100 md:hidden">
                {filteredApplications.map((application) => (
                  <article key={application.id} className="flex items-start gap-3 px-5 py-4">
                    <CompanyMark company={application.company} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="truncate text-sm font-semibold text-slate-800">
                          <a href={`/applications/${application.id}`} className="hover:text-indigo-600">
                            {application.company}
                          </a>
                        </h3>
                        <StatusBadge status={application.status} />
                      </div>
                      <p className="mt-1 truncate text-sm text-slate-600">{application.jobTitle}</p>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1"><Icon name="location" size={13} />{application.location}</span>
                        <span className="inline-flex items-center gap-1"><Icon name="calendar" size={13} />{formatDate(application.applicationDate)}</span>
                      </div>
                    </div>
                    <ApplicationActions
                      onEdit={() => openEditApplication(application)}
                      onDelete={() => deleteApplication(application)}
                    />
                  </article>
                ))}
              </div>
            </>
          ) : (
            <div className="px-6 py-14 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <Icon name="search" size={21} />
              </span>
              <h3 className="mt-4 text-sm font-semibold text-slate-800">No applications found</h3>
              <p className="mt-1 text-sm text-slate-500">
                {applications.length
                  ? "Try changing your search or status filter."
                  : loadError
                    ? "The application list is unavailable until the database setup is complete."
                    : "Add your first application to get started."}
              </p>
              {!applications.length && !loadError && (
                <button onClick={openNewApplication} className="button-primary mx-auto mt-4">
                  <Icon name="plus" size={16} />Add application
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col gap-1 border-t border-slate-100 px-5 py-3.5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <span>Showing {filteredApplications.length} of {applications.length} applications</span>
            <span className="inline-flex items-center gap-1.5"><Icon name="clock" size={13} />Sorted by {sortOrder === "newest" ? "latest" : "earliest"} application</span>
          </div>
        </section>

        <aside id="insights" className="scroll-mt-6 space-y-4">
          <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-200/30 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900">Application pipeline</h2>
                <p className="mt-1 text-sm text-slate-500">Applications by current stage.</p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Icon name="chart" size={17} /></span>
            </div>
            <div className="mt-5 space-y-3.5">
              {STATUSES.map((status) => {
                const percentage = applications.length ? (counts[status] / applications.length) * 100 : 0;
                const barColor: Record<ApplicationStatus, string> = {
                  Saved: "bg-slate-400",
                  Applied: "bg-sky-500",
                  Assessment: "bg-amber-500",
                  Interview: "bg-violet-500",
                  Offer: "bg-emerald-500",
                  Rejected: "bg-rose-400",
                };
                return (
                  <div key={status} className="grid grid-cols-[82px_1fr_25px] items-center gap-3">
                    <span className="text-xs font-medium text-slate-500">{status}</span>
                    <div
                      className="h-2 overflow-hidden rounded-full bg-slate-100"
                      role="progressbar"
                      aria-label={`${status} applications`}
                      aria-valuemin={0}
                      aria-valuemax={Math.max(1, applications.length)}
                      aria-valuenow={counts[status]}
                    >
                      <div className={`h-full rounded-full ${barColor[status]}`} style={{ width: `${percentage}%` }} />
                    </div>
                    <span className="text-right text-xs font-semibold text-slate-700">{counts[status]}</span>
                  </div>
                );
              })}
            </div>
          </article>

          <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-200/30 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900">Weekly progress</h2>
                <p className="mt-1 text-sm text-slate-500">Applications added over the last six weeks.</p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600"><Icon name="calendar" size={17} /></span>
            </div>
            <div className="mt-5 space-y-3">
              {weeklyProgress.map((week) => (
                <div key={week.label} className="grid grid-cols-[58px_1fr_20px] items-center gap-2">
                  <span className="text-xs text-slate-500">{week.label}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${(week.total / maxWeeklyProgress) * 100}%` }}
                    />
                  </div>
                  <span className="text-right text-xs font-semibold text-slate-700">{week.total}</span>
                </div>
              ))}
            </div>
          </article>

          <article id="tasks" className="scroll-mt-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-200/30 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900">Follow-up reminders</h2>
                <p className="mt-1 text-sm text-slate-500">Your next open tasks, including overdue items.</p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><Icon name="bell" size={17} /></span>
            </div>
            {taskLoadError ? (
              <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                Reminders are unavailable. Run the latest Supabase migration to enable tasks.
              </p>
            ) : tasks.length ? (
              <ul className="mt-4 space-y-3">
                {tasks.map((task) => {
                  const application = applications.find((item) => item.id === task.application_id);
                  const overdue = task.due_date < todayAsInputValue();
                  return (
                    <li key={task.id} className="flex items-start gap-3 rounded-xl border border-slate-100 p-3">
                      <button
                        type="button"
                        aria-label={`Complete task: ${task.title}`}
                        onClick={() => void completeTask(task)}
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-300 text-transparent transition hover:border-indigo-500 hover:bg-indigo-50 hover:text-indigo-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
                      >
                        <Icon name="check" size={12} />
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-800">{task.title}</p>
                        <a href={`/applications/${task.application_id}`} className="mt-0.5 block truncate text-xs text-indigo-600 hover:underline">
                          {application ? `${application.company} · ${application.jobTitle}` : "View application"}
                        </a>
                        <p className={`mt-1 text-xs ${overdue ? "font-semibold text-rose-600" : "text-slate-400"}`}>
                          Due {formatDate(task.due_date)}{overdue ? " · overdue" : ""}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : isLoading ? (
              <p role="status" className="mt-4 text-sm text-slate-500">Loading reminders…</p>
            ) : (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-500">
                No open reminders. Add a task to an application when you need a follow-up.
              </p>
            )}
          </article>

          <article className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-700 p-5 text-white shadow-sm sm:p-6">
            <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full border-[24px] border-white/[0.07]" />
            <div className="relative">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-amber-200"><Icon name="spark" size={18} /></span>
              <p className="mt-4 text-xs font-semibold uppercase tracking-[0.16em] text-indigo-100">A little momentum</p>
              <p className="mt-2 text-sm leading-6 text-indigo-100">
                {counts.Interview
                  ? `You have ${counts.Interview} ${counts.Interview === 1 ? "interview" : "interviews"} in progress. You’ve got this!`
                  : "Keep your details up to date and celebrate each step forward."}
              </p>
              <a href="#applications" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50">
                Review your list <Icon name="arrow" size={15} />
              </a>
            </div>
          </article>
        </aside>
        </div>
      </main>

      {isFormOpen && (
        <ApplicationForm
          key={editingApplication?.id ?? "new-application"}
          initialApplication={editingApplication}
          initialJobUrl={initialJobUrl}
          onClose={() => {
            setIsFormOpen(false);
            setEditingApplication(null);
          }}
          onSave={saveApplication}
        />
      )}
    </div>
  );
}
