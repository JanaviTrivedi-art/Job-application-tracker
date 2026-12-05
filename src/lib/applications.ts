import type {
  ApplicationStatus,
  Database,
  JobType,
} from "@/lib/supabase/database.types";

export type JobApplication = {
  id: string;
  company: string;
  jobTitle: string;
  location: string;
  jobType: JobType | null;
  jobDescription: string;
  applicationDate: string;
  status: ApplicationStatus;
  salary: string | null;
  jobUrl: string | null;
  notes: string;
  interviewAt: string | null;
  followUpDate: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ApplicationFormValues = Omit<
  JobApplication,
  "id" | "createdAt" | "updatedAt"
>;
export type ApplicationRecord = Database["public"]["Tables"]["applications"]["Row"];

export function fromApplicationRecord(record: ApplicationRecord): JobApplication {
  return {
    id: record.id,
    company: record.company_name,
    jobTitle: record.job_title,
    location: record.location,
    jobType: record.job_type,
    jobDescription: record.job_description,
    applicationDate: record.application_date,
    status: record.status,
    salary: record.salary,
    jobUrl: record.job_url,
    notes: record.notes,
    interviewAt: record.interview_at,
    followUpDate: record.follow_up_date,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
  };
}

export function toApplicationRecord(values: ApplicationFormValues) {
  return {
    company_name: values.company.trim(),
    job_title: values.jobTitle.trim(),
    location: values.location.trim(),
    job_type: values.jobType,
    job_description: values.jobDescription.trim(),
    application_date: values.applicationDate,
    status: values.status,
    salary: values.salary?.trim() || null,
    job_url: values.jobUrl?.trim() || null,
    notes: values.notes.trim(),
    interview_at: values.interviewAt,
    follow_up_date: values.followUpDate || null,
  };
}

export function getApplicationErrorMessage(error: unknown) {
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = error.message;
    if (typeof message === "string") {
      if (message.includes("Could not find the table") || message.includes("schema cache")) {
        return "A required Supabase table is not ready yet. Run the latest SQL migration in supabase/migrations, then reload.";
      }
      return message;
    }
  }
  return "Something went wrong. Please try again.";
}
