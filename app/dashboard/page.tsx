import type { Metadata } from "next";
import TrialApp from "@/components/trial/TrialApp";

export const metadata: Metadata = { title: "Dashboard (Trial)" };

export default function DashboardPage() {
  return <TrialApp initialScreen="app" />;
}
