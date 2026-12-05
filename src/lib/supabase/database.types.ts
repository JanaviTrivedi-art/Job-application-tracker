export type ApplicationStatus =
  | "Saved"
  | "Applied"
  | "Assessment"
  | "Interview"
  | "Offer"
  | "Rejected";
export type JobType =
  | "Full-time"
  | "Part-time"
  | "Contract"
  | "Internship"
  | "Temporary"
  | "Other";

type ApplicationInsert = {
  id?: string;
  user_id: string;
  company_name: string;
  job_title: string;
  location: string;
  job_type?: JobType | null;
  job_description?: string;
  application_date?: string;
  status?: ApplicationStatus;
  salary?: string | null;
  job_url?: string | null;
  notes?: string;
  interview_at?: string | null;
  follow_up_date?: string | null;
  created_at?: string;
  updated_at?: string;
};

type InterviewInsert = {
  id?: string;
  application_id: string;
  user_id: string;
  scheduled_at: string;
  interview_type: string;
  notes?: string;
  created_at?: string;
};

type ApplicationTaskInsert = {
  id?: string;
  application_id: string;
  user_id: string;
  title: string;
  due_date: string;
  notes?: string;
  completed_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

type ApplicationContactInsert = {
  id?: string;
  application_id: string;
  user_id: string;
  name: string;
  role?: string;
  email?: string;
  phone?: string;
  notes?: string;
  created_at?: string;
};

type ApplicationAttachmentInsert = {
  id?: string;
  application_id: string;
  user_id: string;
  document_type: "resume" | "cover_letter";
  file_name: string;
  storage_path: string;
  file_size: number;
  created_at?: string;
};

export type Database = {
  public: {
    Tables: {
      applications: {
        Row: {
          id: string;
          user_id: string;
          company_name: string;
          job_title: string;
          location: string;
          job_type: JobType | null;
          job_description: string;
          application_date: string;
          status: ApplicationStatus;
          salary: string | null;
          job_url: string | null;
          notes: string;
          interview_at: string | null;
          follow_up_date: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: ApplicationInsert;
        Update: Partial<Omit<ApplicationInsert, "id" | "user_id">>;
        Relationships: [];
      };
      interviews: {
        Row: {
          id: string;
          application_id: string;
          user_id: string;
          scheduled_at: string;
          interview_type: string;
          notes: string;
          created_at: string;
        };
        Insert: InterviewInsert;
        Update: Partial<Omit<InterviewInsert, "id" | "application_id" | "user_id">>;
        Relationships: [];
      };
      application_tasks: {
        Row: {
          id: string;
          application_id: string;
          user_id: string;
          title: string;
          due_date: string;
          notes: string;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: ApplicationTaskInsert;
        Update: Partial<Omit<ApplicationTaskInsert, "id" | "application_id" | "user_id">>;
        Relationships: [];
      };
      application_contacts: {
        Row: {
          id: string;
          application_id: string;
          user_id: string;
          name: string;
          role: string;
          email: string;
          phone: string;
          notes: string;
          created_at: string;
        };
        Insert: ApplicationContactInsert;
        Update: Partial<Omit<ApplicationContactInsert, "id" | "application_id" | "user_id">>;
        Relationships: [];
      };
      application_attachments: {
        Row: {
          id: string;
          application_id: string;
          user_id: string;
          document_type: "resume" | "cover_letter";
          file_name: string;
          storage_path: string;
          file_size: number;
          created_at: string;
        };
        Insert: ApplicationAttachmentInsert;
        Update: Partial<Omit<ApplicationAttachmentInsert, "id" | "application_id" | "user_id">>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
