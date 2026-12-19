import type { Metadata } from "next";
import TrialApp from "@/components/trial/TrialApp";

export const metadata: Metadata = { title: "Sign In" };

export default function SignInPage() {
  return <TrialApp initialScreen="signin" />;
}
