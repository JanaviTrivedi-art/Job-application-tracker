import type { ApplicationFormValues } from "@/lib/applications";
import type { ApplicationStatus, JobType } from "@/lib/supabase/database.types";

const STATUSES: ApplicationStatus[] = [
  "Saved",
  "Applied",
  "Assessment",
  "Interview",
  "Offer",
  "Rejected",
];
const JOB_TYPES: JobType[] = [
  "Full-time",
  "Part-time",
  "Contract",
  "Internship",
  "Temporary",
  "Other",
];
const MAX_IMPORT_ROWS = 500;

function parseCsvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let insideQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (insideQuotes) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        insideQuotes = false;
      } else {
        cell += character;
      }
    } else if (character === '"' && cell.length === 0) {
      insideQuotes = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }

  if (insideQuotes) throw new Error("CSV contains an unclosed quoted field.");
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((item) => item.some((value) => value.trim() !== ""));
}

function parseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function parseInterviewDate(value: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? false : date.toISOString();
}

function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export function parseApplicationsCsv(text: string) {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ""));
  if (rows.length < 2) {
    return { applications: [] as ApplicationFormValues[], errors: ["CSV needs a header row and at least one application."] };
  }
  if (rows.length - 1 > MAX_IMPORT_ROWS) {
    return { applications: [] as ApplicationFormValues[], errors: [`Import is limited to ${MAX_IMPORT_ROWS} applications per file.`] };
  }

  const headers = rows[0].map((value) => value.trim().toLowerCase());
  const column = (...names: string[]) => headers.findIndex((header) => names.includes(header));
  const indexes = {
    company: column("company", "company name"),
    jobTitle: column("job title", "title"),
    location: column("location"),
    jobType: column("job type"),
    applicationDate: column("application date", "applied on", "applied date"),
    status: column("status", "stage"),
    salary: column("salary"),
    jobUrl: column("job url", "job listing url", "url"),
    interviewAt: column("interview date", "interview date and time"),
    followUpDate: column("follow-up date", "follow up date"),
    jobDescription: column("job description", "description"),
    notes: column("notes"),
  };
  const missing = [
    ["company", indexes.company],
    ["job title", indexes.jobTitle],
    ["application date", indexes.applicationDate],
    ["status", indexes.status],
  ].filter(([, index]) => index === -1).map(([name]) => name);
  if (missing.length) {
    return {
      applications: [] as ApplicationFormValues[],
      errors: [`Missing required column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`],
    };
  }

  const errors: string[] = [];
  const applications: ApplicationFormValues[] = [];
  const valueAt = (row: string[], index: number) => index < 0 ? "" : (row[index] ?? "").trim();

  rows.slice(1).forEach((row, index) => {
    const lineNumber = index + 2;
    if (row.length !== headers.length) {
      errors.push(`Row ${lineNumber}: expected ${headers.length} columns, found ${row.length}.`);
      return;
    }
    const company = valueAt(row, indexes.company);
    const jobTitle = valueAt(row, indexes.jobTitle);
    const applicationDate = valueAt(row, indexes.applicationDate);
    const rawStatus = valueAt(row, indexes.status);
    const status = STATUSES.find((candidate) => candidate.toLowerCase() === rawStatus.toLowerCase());
    const rawJobType = valueAt(row, indexes.jobType);
    const jobType = JOB_TYPES.find((candidate) => candidate.toLowerCase() === rawJobType.toLowerCase());
    const rawInterviewAt = valueAt(row, indexes.interviewAt);
    const interviewAt = parseInterviewDate(rawInterviewAt);
    const followUpDate = valueAt(row, indexes.followUpDate);
    const jobUrl = valueAt(row, indexes.jobUrl);
    const location = valueAt(row, indexes.location);
    const salary = valueAt(row, indexes.salary);
    const jobDescription = valueAt(row, indexes.jobDescription);
    const notes = valueAt(row, indexes.notes);
    let invalid = false;

    if (!company || company.length > 120) {
      errors.push(`Row ${lineNumber}: company is required and must be 120 characters or fewer.`);
      invalid = true;
    }
    if (!jobTitle || jobTitle.length > 160) {
      errors.push(`Row ${lineNumber}: job title is required and must be 160 characters or fewer.`);
      invalid = true;
    }
    if (!parseDate(applicationDate)) {
      errors.push(`Row ${lineNumber}: application date must be a real date in YYYY-MM-DD format.`);
      invalid = true;
    }
    if (!status) {
      errors.push(`Row ${lineNumber}: unsupported status "${rawStatus}".`);
      invalid = true;
    }
    if (rawJobType && !jobType) {
      errors.push(`Row ${lineNumber}: unsupported job type "${rawJobType}".`);
      invalid = true;
    }
    if (rawInterviewAt && !interviewAt) {
      errors.push(`Row ${lineNumber}: interview date is not a valid date/time.`);
      invalid = true;
    }
    if (followUpDate && !parseDate(followUpDate)) {
      errors.push(`Row ${lineNumber}: follow-up date must be a real date in YYYY-MM-DD format.`);
      invalid = true;
    }
    if (jobUrl && (!isHttpUrl(jobUrl) || jobUrl.length > 2048)) {
      errors.push(`Row ${lineNumber}: job URL must be a valid HTTP(S) URL of 2048 characters or fewer.`);
      invalid = true;
    }
    if (location.length > 160 || salary.length > 160 || jobDescription.length > 20000 || notes.length > 20000) {
      errors.push(`Row ${lineNumber}: location, salary, description, or notes exceed the supported length.`);
      invalid = true;
    }
    if (invalid || !status || interviewAt === false) return;

    applications.push({
      company,
      jobTitle,
      location,
      jobType: jobType ?? null,
      applicationDate,
      status,
      salary: salary || null,
      jobUrl: jobUrl || null,
      interviewAt,
      followUpDate: followUpDate || null,
      jobDescription,
      notes,
    });
  });

  return {
    applications,
    errors: errors.slice(0, 10).concat(errors.length > 10 ? [`And ${errors.length - 10} more validation errors.`] : []),
  };
}
