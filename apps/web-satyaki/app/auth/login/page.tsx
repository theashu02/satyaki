import type { Metadata } from "next";
import { AuthScreen, type AuthSearchParams } from "@/components/auth/authForm";

export const metadata: Metadata = {
  title: "Sign in | Satyaki",
  description: "Sign in to your Satyaki account with Google.",
};

export default function LoginPage({ searchParams }: { searchParams: AuthSearchParams }) {
  return <AuthScreen mode="login" searchParams={searchParams} />;
}
