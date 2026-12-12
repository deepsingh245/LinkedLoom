"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { AuthDivider, AuthHeader, SocialButtons } from "@/components/auth/AuthParts";
import { api } from "@/lib/api";
import { Routes } from "@/lib/routes";
import { authErrorCode, authErrorMessage, isDismissal } from "@/lib/firebase/auth-errors";
import { loginSchema } from "@/lib/schemas/auth";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const { formState: { isSubmitting } } = form;

  // One message, shown next to the form and announced by screen readers (role="alert" below). No duplicate toast.
  const onSubmit = async (data: LoginFormValues) => {
    setError("");

    try {
      const user = await api.firebaseService.loginWithEmailAndPassword(
        data.email,
        data.password
      );
      if (user) {
        router.push(Routes.DASHBOARD);
      } else {
        setError("We couldn't sign you in. Try again in a moment.");
      }
    } catch (err: unknown) {
      setError(authErrorMessage(err));
    }
  };

  const loginWithGoogle = async () => {
    setError("");
    try {
      await api.firebaseService.loginWithGoogle();
      router.push(Routes.DASHBOARD);
    } catch (err) {
      if (!isDismissal(err)) setError(authErrorMessage(err, "We couldn't sign you in with Google. Try again in a moment."));
    }
  }

  const loginWithLinkedin = async () => {
    setError("");
    try {
      const data = await api.firebaseService.getLinkedInAuthUrl()
      if (data.url) {
        window.location.href = data.url
      } else {
        setError("We couldn't start LinkedIn sign-in. Try again in a moment.");
      }
    } catch (err) {
      console.error("LinkedIn sign-in error:", authErrorCode(err) ?? "unknown");
      setError(authErrorMessage(err, "We couldn't start LinkedIn sign-in. Try again in a moment."));
    }
  }

  return (
    <>
      <AuthHeader title="Welcome back" description="Sign in to LinkedLoom." />
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input autoComplete="email" className="h-11" placeholder="name@example.com" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Password</FormLabel>
                <FormControl>
                  <PasswordInput autoComplete="current-password" className="h-11" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">{error}</p>}
          <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
            {isSubmitting ? "Signing in..." : "Sign in"}
          </Button>
        </form>
      </Form>
      <AuthDivider />
      <SocialButtons onGoogle={loginWithGoogle} onLinkedIn={loginWithLinkedin} disabled={isSubmitting} />
      <p className="mt-8 text-[14px] text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link href={Routes.REGISTER} className="font-medium text-teal-ink underline-offset-4 hover:underline">
          Create one
        </Link>
      </p>
    </>
  );
}
