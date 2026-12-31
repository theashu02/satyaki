import type { Metadata } from "next";
import { AuthScreen, type AuthSearchParams } from "@/components/auth/authForm";

export const metadata: Metadata = {
  title: "Create account | Satyaki",
  description: "Create your Satyaki account with Google.",
};

export default function SignupPage({ searchParams }: { searchParams: AuthSearchParams }) {
  return <AuthScreen mode="signup" searchParams={searchParams} />;
}
