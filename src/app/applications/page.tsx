import type { Metadata } from "next";
import JobDashboard from "@/components/job-dashboard";

export const metadata: Metadata = {
  title: "Pathway | Job Application Tracker",
  description: "Track every opportunity and next step in your job search.",
};

export default function ApplicationsPage() {
  return <JobDashboard />;
}
