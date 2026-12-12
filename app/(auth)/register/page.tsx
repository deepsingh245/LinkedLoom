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
import { successToast } from "@/lib/toast";
import { authErrorCode, authErrorMessage, isDismissal } from "@/lib/firebase/auth-errors";
import { START_FREE_PROMISE } from "@/lib/marketing";
import { registerSchema } from "@/lib/schemas/auth";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

type RegisterFormValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  const { formState: { isSubmitting } } = form;

  const onSubmit = async (data: RegisterFormValues) => {
    setError("");

    try {
      await api.firebaseService.registerWithEmailAndPassword(
        data.email,
        data.password,
        null
      );
      // Creating the account also signs you in (Firebase), so go straight into the workspace.
      successToast("Account created. Welcome to LinkedLoom.");
      router.push(Routes.DASHBOARD);
    } catch (err: unknown) {
      // One message next to the form, announced by screen readers (role="alert" below).
      setError(authErrorMessage(err, "We couldn't create your account. Try again in a moment."));
    }
  };

  const loginWithGoogle = async () => {
    setError("");
    try {
      await api.firebaseService.loginWithGoogle();
      router.push(Routes.DASHBOARD);
    } catch (err) {
      if (!isDismissal(err)) setError(authErrorMessage(err, "We couldn't sign you up with Google. Try again in a moment."));
    }
  };

  const loginWithLinkedin = async () => {
    setError("");
    try {
      const data = await api.firebaseService.getLinkedInAuthUrl();
      if (data.url) {
        window.location.href = data.url;
      } else {
        setError("We couldn't start LinkedIn sign-up. Try again in a moment.");
      }
    } catch (err) {
      console.error("LinkedIn sign-up error:", authErrorCode(err) ?? "unknown");
      setError(authErrorMessage(err, "We couldn't start LinkedIn sign-up. Try again in a moment."));
    }
  };

  return (
    <>
      <AuthHeader title="Create your account" description={START_FREE_PROMISE} />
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
                  <PasswordInput autoComplete="new-password" className="h-11" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="confirmPassword"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Confirm password</FormLabel>
                <FormControl>
                  <PasswordInput autoComplete="new-password" className="h-11" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">{error}</p>}
          <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
            {isSubmitting ? "Creating account..." : "Create account"}
          </Button>
        </form>
      </Form>
      <AuthDivider />
      <SocialButtons onGoogle={loginWithGoogle} onLinkedIn={loginWithLinkedin} disabled={isSubmitting} />
      <p className="mt-8 text-[14px] text-muted-foreground">
        Already have an account?{" "}
        <Link href={Routes.LOGIN} className="font-medium text-teal-ink underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
