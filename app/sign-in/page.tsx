import type { Metadata } from "next";
import { SignInScreen } from "@/components/app/AuthScreens";

export const metadata: Metadata = { title: "Sign In" };

export default function SignInPage() {
  return <SignInScreen />;
}
