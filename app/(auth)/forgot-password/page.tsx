"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthHeader, FormAlert } from "@/components/auth/AuthParts";
import { api } from "@/lib/api";
import { Routes } from "@/lib/routes";
import { authErrorMessage } from "@/lib/firebase/auth-errors";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

const schema = z.object({
  email: z.string().trim().email({ message: "Enter a valid email address." }),
});
type Values = z.infer<typeof schema>;

// Same message whether or not an account exists, so the form never reveals which emails are registered.
const SENT = "If an account exists for that email, we've sent a link to reset your password. Check your inbox and spam folder.";

export default function ForgotPasswordPage() {
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "" } });
  const { formState: { isSubmitting } } = form;

  const onSubmit = async ({ email }: Values) => {
    setError("");
    setSent("");
    try {
      await api.firebaseService.sendPasswordReset(email);
      setSent(SENT);
    } catch (err: unknown) {
      setError(authErrorMessage(err, "We couldn't send the email. Try again in a moment."));
    }
  };

  return (
    <>
      <AuthHeader title="Reset your password" description="Enter the email you sign in with and we'll send you a reset link." />
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input type="email" autoComplete="email" className="h-11" placeholder="name@example.com" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormAlert message={error} />
          <FormAlert message={sent} tone="success" />
          <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
            {isSubmitting ? "Sending..." : sent ? "Send again" : "Send reset link"}
          </Button>
        </form>
      </Form>
      <p className="mt-8 text-[14px] text-muted-foreground">
        Remembered it?{" "}
        <Link href={Routes.LOGIN} className="font-medium text-teal-ink underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
