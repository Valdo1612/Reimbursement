import type { Metadata } from "next";
import TrialApp from "@/components/trial/TrialApp";

export const metadata: Metadata = { title: "Sign Up" };

export default function SignUpPage() {
  return <TrialApp initialScreen="signup" />;
}
