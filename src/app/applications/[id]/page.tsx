"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChangeEvent, FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import {
  fromApplicationRecord,
  getApplicationErrorMessage,
  type JobApplication,
} from "@/lib/applications";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig, SUPABASE_SETUP_MESSAGE } from "@/lib/supabase/env";
import type { Database } from "@/lib/supabase/database.types";

type InterviewRecord = Database["public"]["Tables"]["interviews"]["Row"];
type TaskRecord = Database["public"]["Tables"]["application_tasks"]["Row"];
type ContactRecord = Database["public"]["Tables"]["application_contacts"]["Row"];
type AttachmentRecord = Database["public"]["Tables"]["application_attachments"]["Row"];

const STATUS_STYLES = {
  Saved: "bg-slate-100 text-slate-700 ring-slate-200",
  Applied: "bg-sky-50 text-sky-700 ring-sky-200",
  Assessment: "bg-amber-50 text-amber-700 ring-amber-200",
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

function todayAsInputValue() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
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
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [attachments, setAttachments] = useState<AttachmentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [interviewType, setInterviewType] = useState("Phone screen");
  const [scheduledAt, setScheduledAt] = useState("");
  const [interviewNotes, setInterviewNotes] = useState("");
  const [isSavingInterview, setIsSavingInterview] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [taskNotes, setTaskNotes] = useState("");
  const [isSavingTask, setIsSavingTask] = useState(false);
  const [contactName, setContactName] = useState("");
  const [contactRole, setContactRole] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactNotes, setContactNotes] = useState("");
  const [isSavingContact, setIsSavingContact] = useState(false);
  const [documentType, setDocumentType] = useState<"resume" | "cover_letter">("resume");
  const [isUploadingDocument, setIsUploadingDocument] = useState(false);
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({});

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

        const [interviewResult, taskResult, contactResult, attachmentResult] = await Promise.all([
          supabase
            .from("interviews")
            .select("*")
            .eq("application_id", id)
            .eq("user_id", userData.user.id)
            .order("scheduled_at", { ascending: false }),
          supabase
            .from("application_tasks")
            .select("*")
            .eq("application_id", id)
            .eq("user_id", userData.user.id)
            .order("due_date", { ascending: true }),
          supabase
            .from("application_contacts")
            .select("*")
            .eq("application_id", id)
            .eq("user_id", userData.user.id)
            .order("created_at", { ascending: false }),
          supabase
            .from("application_attachments")
            .select("*")
            .eq("application_id", id)
            .eq("user_id", userData.user.id)
            .order("created_at", { ascending: false }),
        ]);
        if (interviewResult.error) throw interviewResult.error;
        if (taskResult.error) throw taskResult.error;
        if (contactResult.error) throw contactResult.error;
        if (attachmentResult.error) throw attachmentResult.error;

        if (!cancelled) {
          setApplication(fromApplicationRecord(applicationRow));
          setInterviews(interviewResult.data ?? []);
          setTasks(taskResult.data ?? []);
          setContacts(contactResult.data ?? []);
          setAttachments(attachmentResult.data ?? []);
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

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !userId || !application) return;
    setIsSavingTask(true);
    setErrorMessage("");
    try {
      const { data, error } = await supabase
        .from("application_tasks")
        .insert({
          application_id: application.id,
          user_id: userId,
          title: taskTitle.trim(),
          due_date: taskDueDate,
          notes: taskNotes.trim(),
        })
        .select("*")
        .single();
      if (error) throw error;
      setTasks((current) => [...current, data].sort((a, b) => a.due_date.localeCompare(b.due_date)));
      setTaskTitle("");
      setTaskDueDate("");
      setTaskNotes("");
    } catch (error) {
      console.error("Could not save this reminder.", error);
      setErrorMessage(getApplicationErrorMessage(error));
    } finally {
      setIsSavingTask(false);
    }
  }

  async function toggleTask(task: TaskRecord) {
    if (!supabase || !userId) return;
    setErrorMessage("");
    try {
      const completedAt = task.completed_at ? null : new Date().toISOString();
      const { data, error } = await supabase
        .from("application_tasks")
        .update({ completed_at: completedAt })
        .eq("id", task.id)
        .eq("user_id", userId)
        .select("*")
        .single();
      if (error) throw error;
      setTasks((current) => current.map((item) => item.id === task.id ? data : item));
    } catch (error) {
      console.error("Could not update this reminder.", error);
      setErrorMessage(getApplicationErrorMessage(error));
    }
  }

  async function deleteTask(task: TaskRecord) {
    if (!supabase || !userId || !window.confirm(`Delete the reminder “${task.title}”?`)) return;
    setErrorMessage("");
    try {
      const { data, error } = await supabase
        .from("application_tasks")
        .delete()
        .eq("id", task.id)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("This reminder is no longer available.");
      setTasks((current) => current.filter((item) => item.id !== task.id));
    } catch (error) {
      console.error("Could not delete this reminder.", error);
      setErrorMessage(getApplicationErrorMessage(error));
    }
  }

  async function addContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !userId || !application) return;
    setIsSavingContact(true);
    setErrorMessage("");
    try {
      const { data, error } = await supabase
        .from("application_contacts")
        .insert({
          application_id: application.id,
          user_id: userId,
          name: contactName.trim(),
          role: contactRole.trim(),
          email: contactEmail.trim(),
          phone: contactPhone.trim(),
          notes: contactNotes.trim(),
        })
        .select("*")
        .single();
      if (error) throw error;
      setContacts((current) => [data, ...current]);
      setContactName("");
      setContactRole("");
      setContactEmail("");
      setContactPhone("");
      setContactNotes("");
    } catch (error) {
      console.error("Could not save this contact.", error);
      setErrorMessage(getApplicationErrorMessage(error));
    } finally {
      setIsSavingContact(false);
    }
  }

  async function deleteContact(contact: ContactRecord) {
    if (!supabase || !userId || !window.confirm(`Delete ${contact.name} from this application?`)) return;
    setErrorMessage("");
    try {
      const { data, error } = await supabase
        .from("application_contacts")
        .delete()
        .eq("id", contact.id)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("This contact is no longer available.");
      setContacts((current) => current.filter((item) => item.id !== contact.id));
    } catch (error) {
      console.error("Could not delete this contact.", error);
      setErrorMessage(getApplicationErrorMessage(error));
    }
  }

  async function uploadAttachment(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !supabase || !userId || !application) return;
    if (file.size === 0 || file.size > 10 * 1024 * 1024) {
      setErrorMessage("Choose a PDF file that is no larger than 10 MB.");
      return;
    }
    if (file.type !== "application/pdf" && !(file.type === "" && file.name.toLowerCase().endsWith(".pdf"))) {
      setErrorMessage("Only PDF attachments are supported.");
      return;
    }
    if (file.name.trim().length > 255) {
      setErrorMessage("The attachment filename must be 255 characters or fewer.");
      return;
    }

    setIsUploadingDocument(true);
    setErrorMessage("");
    const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, "_").slice(-180) || "document.pdf";
    const storagePath = `${userId}/${application.id}/${crypto.randomUUID()}-${safeName}`;
    const storage = supabase.storage.from("application-documents");
    try {
      const { error: uploadError } = await storage.upload(storagePath, file, {
        contentType: "application/pdf",
        upsert: false,
      });
      if (uploadError) throw uploadError;

      const { data, error } = await supabase
        .from("application_attachments")
        .insert({
          application_id: application.id,
          user_id: userId,
          document_type: documentType,
          file_name: file.name,
          storage_path: storagePath,
          file_size: file.size,
        })
        .select("*")
        .single();
      if (error) {
        const { error: cleanupError } = await storage.remove([storagePath]);
        if (cleanupError) console.error("Could not remove an uploaded file after its record failed.", cleanupError);
        throw error;
      }
      setAttachments((current) => [data, ...current]);
    } catch (error) {
      console.error("Could not upload this attachment.", error);
      setErrorMessage(getApplicationErrorMessage(error));
    } finally {
      setIsUploadingDocument(false);
    }
  }

  async function prepareAttachmentDownload(attachment: AttachmentRecord) {
    if (!supabase) return;
    setErrorMessage("");
    try {
      const { data, error } = await supabase.storage
        .from("application-documents")
        .createSignedUrl(attachment.storage_path, 60);
      if (error) throw error;
      setAttachmentUrls((current) => ({ ...current, [attachment.id]: data.signedUrl }));
    } catch (error) {
      console.error("Could not prepare a secure attachment link.", error);
      setErrorMessage(getApplicationErrorMessage(error));
    }
  }

  async function deleteAttachment(attachment: AttachmentRecord) {
    if (!supabase || !userId || !window.confirm(`Delete ${attachment.file_name}?`)) return;
    setErrorMessage("");
    try {
      const { error: storageError } = await supabase.storage
        .from("application-documents")
        .remove([attachment.storage_path]);
      if (storageError) throw storageError;
      const { data, error } = await supabase
        .from("application_attachments")
        .delete()
        .eq("id", attachment.id)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("The file was removed, but its attachment record could not be found.");
      setAttachments((current) => current.filter((item) => item.id !== attachment.id));
      setAttachmentUrls((current) => {
        const next = { ...current };
        delete next[attachment.id];
        return next;
      });
    } catch (error) {
      console.error("Could not delete this attachment.", error);
      setErrorMessage(getApplicationErrorMessage(error));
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
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold text-slate-900">Contacts</h2>
                      <p className="mt-1 text-sm text-slate-500">Recruiters and company contacts for this role.</p>
                    </div>
                    <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">{contacts.length}</span>
                  </div>
                  <form onSubmit={addContact} className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4">
                    <label className="block text-xs font-semibold text-slate-600">
                      Name
                      <input
                        required
                        maxLength={120}
                        value={contactName}
                        onChange={(event) => setContactName(event.target.value)}
                        className="form-input mt-1.5 bg-white text-sm font-normal"
                        placeholder="Recruiter or hiring manager"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-slate-600">
                      Role
                      <input
                        maxLength={120}
                        value={contactRole}
                        onChange={(event) => setContactRole(event.target.value)}
                        className="form-input mt-1.5 bg-white text-sm font-normal"
                        placeholder="e.g. Technical Recruiter"
                      />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-xs font-semibold text-slate-600">
                        Email
                        <input
                          type="email"
                          maxLength={254}
                          value={contactEmail}
                          onChange={(event) => setContactEmail(event.target.value)}
                          className="form-input mt-1.5 bg-white text-sm font-normal"
                          placeholder="name@company.com"
                        />
                      </label>
                      <label className="block text-xs font-semibold text-slate-600">
                        Phone
                        <input
                          type="tel"
                          maxLength={40}
                          value={contactPhone}
                          onChange={(event) => setContactPhone(event.target.value)}
                          className="form-input mt-1.5 bg-white text-sm font-normal"
                          placeholder="Optional"
                        />
                      </label>
                    </div>
                    <label className="block text-xs font-semibold text-slate-600">
                      Contact notes
                      <textarea
                        rows={2}
                        maxLength={5000}
                        value={contactNotes}
                        onChange={(event) => setContactNotes(event.target.value)}
                        className="form-input mt-1.5 resize-y bg-white text-sm font-normal"
                        placeholder="Conversation context or preferred contact time"
                      />
                    </label>
                    <button type="submit" disabled={isSavingContact} className="button-primary w-full">
                      {isSavingContact ? "Saving contact…" : "Add contact"}
                    </button>
                  </form>
                  {contacts.length ? (
                    <ul className="mt-4 space-y-3">
                      {contacts.map((contact) => (
                        <li key={contact.id} className="rounded-xl border border-slate-100 p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-medium text-slate-800">{contact.name}</p>
                              {contact.role && <p className="mt-0.5 text-xs text-slate-500">{contact.role}</p>}
                              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                                {contact.email && <a className="text-indigo-600 hover:underline" href={`mailto:${contact.email}`}>{contact.email}</a>}
                                {contact.phone && <a className="text-indigo-600 hover:underline" href={`tel:${contact.phone}`}>{contact.phone}</a>}
                              </div>
                              {contact.notes && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{contact.notes}</p>}
                            </div>
                            <button
                              type="button"
                              onClick={() => void deleteContact(contact)}
                              aria-label={`Delete contact ${contact.name}`}
                              className="rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              Delete
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-500">
                      No contacts saved for this application.
                    </p>
                  )}
                </section>
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold text-slate-900">Tasks and reminders</h2>
                      <p className="mt-1 text-sm text-slate-500">Keep follow-ups and preparation on schedule.</p>
                    </div>
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">{tasks.filter((task) => !task.completed_at).length}</span>
                  </div>
                  <form onSubmit={addTask} className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4">
                    <label className="block text-xs font-semibold text-slate-600">
                      Task
                      <input
                        required
                        maxLength={160}
                        value={taskTitle}
                        onChange={(event) => setTaskTitle(event.target.value)}
                        className="form-input mt-1.5 bg-white text-sm font-normal"
                        placeholder="e.g. Send a thank-you email"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-slate-600">
                      Due date
                      <input
                        required
                        type="date"
                        value={taskDueDate}
                        onChange={(event) => setTaskDueDate(event.target.value)}
                        className="form-input mt-1.5 bg-white text-sm font-normal"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-slate-600">
                      Notes
                      <textarea
                        rows={2}
                        maxLength={5000}
                        value={taskNotes}
                        onChange={(event) => setTaskNotes(event.target.value)}
                        className="form-input mt-1.5 resize-y bg-white text-sm font-normal"
                        placeholder="Optional reminder details"
                      />
                    </label>
                    <button type="submit" disabled={isSavingTask} className="button-primary w-full">
                      {isSavingTask ? "Saving reminder…" : "Add reminder"}
                    </button>
                  </form>
                  {tasks.length ? (
                    <ul className="mt-4 space-y-3">
                      {tasks.map((task) => (
                        <li key={task.id} className="rounded-xl border border-slate-100 p-4">
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => void toggleTask(task)}
                              aria-label={task.completed_at ? `Reopen task: ${task.title}` : `Complete task: ${task.title}`}
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${task.completed_at ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 text-transparent hover:border-indigo-500 hover:bg-indigo-50 hover:text-indigo-600"}`}
                            >
                              {task.completed_at ? "✓" : null}
                            </button>
                            <div className="min-w-0 flex-1">
                              <p className={`text-sm font-semibold ${task.completed_at ? "text-slate-400 line-through" : "text-slate-800"}`}>{task.title}</p>
                              <p className={`mt-1 text-xs ${!task.completed_at && task.due_date < todayAsInputValue() ? "font-semibold text-rose-600" : "text-slate-500"}`}>
                                Due {formatDate(task.due_date)}{task.completed_at ? " · completed" : ""}
                              </p>
                              {task.notes && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{task.notes}</p>}
                            </div>
                            <button
                              type="button"
                              onClick={() => void deleteTask(task)}
                              aria-label={`Delete task ${task.title}`}
                              className="rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              Delete
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-500">
                      No tasks yet. Add a reminder above.
                    </p>
                  )}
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
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-slate-900">Resume and cover letter</h2>
                    <p className="mt-1 text-sm text-slate-500">Private PDF files, visible only to your account.</p>
                  </div>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{attachments.length}</span>
                </div>
                <form className="mt-5 space-y-3 rounded-xl bg-slate-50 p-4" onSubmit={(event) => event.preventDefault()}>
                  <label className="block text-xs font-semibold text-slate-600">
                    Document type
                    <select
                      value={documentType}
                      onChange={(event) => setDocumentType(event.target.value as "resume" | "cover_letter")}
                      className="form-input mt-1.5 bg-white text-sm font-normal"
                    >
                      <option value="resume">Resume</option>
                      <option value="cover_letter">Cover letter</option>
                    </select>
                  </label>
                  <label className="block text-xs font-semibold text-slate-600">
                    Choose a PDF (maximum 10 MB)
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      disabled={isUploadingDocument}
                      onChange={(event) => void uploadAttachment(event)}
                      className="mt-1.5 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-50"
                    />
                  </label>
                  {isUploadingDocument && <p role="status" className="text-xs text-slate-500">Uploading your private document…</p>}
                </form>
                {attachments.length ? (
                  <ul className="mt-4 space-y-3">
                    {attachments.map((attachment) => (
                      <li key={attachment.id} className="rounded-xl border border-slate-100 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="break-all text-sm font-semibold text-slate-800">{attachment.file_name}</p>
                            <p className="mt-1 text-xs text-slate-500">
                              {attachment.document_type === "resume" ? "Resume" : "Cover letter"} · {(attachment.file_size / (1024 * 1024)).toFixed(1)} MB · {formatDate(attachment.created_at.slice(0, 10))}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {attachmentUrls[attachment.id] ? (
                              <a
                                href={attachmentUrls[attachment.id]}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                              >
                                Open secure link
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void prepareAttachmentDownload(attachment)}
                                className="rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                              >
                                Prepare download
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void deleteAttachment(attachment)}
                              aria-label={`Delete attachment ${attachment.file_name}`}
                              className="rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
                    No documents attached yet.
                  </p>
                )}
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
