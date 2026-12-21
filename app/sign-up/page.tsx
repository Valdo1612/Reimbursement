import type { Metadata } from "next";
import { SignUpScreen } from "@/components/app/AuthScreens";

export const metadata: Metadata = { title: "Sign Up" };

export default function SignUpPage() {
  return <SignUpScreen />;
}
