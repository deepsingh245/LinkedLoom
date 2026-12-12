"use client";

import { useEffect, useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { api } from "@/lib/api";
import { callableErrorMessage } from "@/lib/firebase/errors";
import { CONTACT_LIMITS, CONTACT_TOPICS, contactSchema, type ContactFormValues, type ContactTopic } from "@/lib/schemas/contact";

interface ContactFormProps {
    /** Prefill for signed-in users (name and sign-in email). */
    defaults?: { name?: string | null; email?: string | null };
    /** Preselected topic, e.g. from ?topic=account-deletion. */
    topic?: ContactTopic;
    /** Where the form lives, stored with the message (e.g. "/contact"). */
    page: string;
}

/**
 * "Contact us" form. Sends through the submitContactMessage callable (works signed out). One message at a time,
 * errors shown next to the form and announced to screen readers; the hidden "website" field is a bot trap.
 */
export function ContactForm({ defaults, topic, page }: ContactFormProps) {
    const trapId = useId();
    const [sent, setSent] = useState<{ name: string; email: string } | null>(null);
    const [error, setError] = useState("");

    const form = useForm<ContactFormValues>({
        resolver: zodResolver(contactSchema),
        defaultValues: { name: defaults?.name ?? "", email: defaults?.email ?? "", topic: topic ?? "general", message: "", website: "" },
    });
    const { formState: { isSubmitting } } = form;
    const messageLength = useWatch({ control: form.control, name: "message" })?.length ?? 0;

    // The profile can arrive after the form mounts; fill empty fields once it does.
    useEffect(() => {
        if (defaults?.name && !form.getValues("name")) form.setValue("name", defaults.name);
        if (defaults?.email && !form.getValues("email")) form.setValue("email", defaults.email);
    }, [defaults?.name, defaults?.email, form]);

    const onSubmit = async (values: ContactFormValues) => {
        setError("");
        try {
            await api.firebaseService.submitContactMessage({ ...values, page });
            setSent({ name: values.name.trim(), email: values.email.trim() });
            form.reset({ name: values.name, email: values.email, topic: topic ?? "general", message: "", website: "" });
        } catch (err) {
            setError(callableErrorMessage(err, "We couldn't send your message. Check your connection and try again."));
        }
    };

    if (sent) {
        return (
            <div role="status" className="rounded-xl border border-primary/30 bg-primary/5 p-6">
                <CheckCircle2 className="h-6 w-6 text-primary" aria-hidden="true" />
                <h2 className="mt-3 text-lg font-semibold text-foreground">Thanks, {sent.name.split(" ")[0] || "there"}. Your message is on its way.</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">We&apos;ll reply to <span className="font-medium text-foreground">{sent.email}</span>, usually within two working days.</p>
                <Button type="button" variant="outline" onClick={() => setSent(null)} className="mt-4 h-10 rounded-lg px-4 text-sm">Send another message</Button>
            </div>
        );
    }

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="relative space-y-5" noValidate>
                <div className="grid gap-5 sm:grid-cols-2">
                    <FormField control={form.control} name="name" render={({ field }) => (
                        <FormItem>
                            <FormLabel>Name</FormLabel>
                            <FormControl><Input autoComplete="name" className="h-11" maxLength={CONTACT_LIMITS.nameMax} {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="email" render={({ field }) => (
                        <FormItem>
                            <FormLabel>Email</FormLabel>
                            <FormControl><Input type="email" autoComplete="email" inputMode="email" className="h-11" placeholder="name@example.com" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <FormField control={form.control} name="topic" render={({ field }) => (
                    <FormItem>
                        <FormLabel>Topic</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                            <FormControl>
                                <SelectTrigger className="h-11 w-full rounded-[10px]"><SelectValue placeholder="Choose a topic" /></SelectTrigger>
                            </FormControl>
                            <SelectContent className="border-border bg-popover text-popover-foreground">
                                {CONTACT_TOPICS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
                            </SelectContent>
                        </Select>
                        <FormMessage />
                    </FormItem>
                )} />

                <FormField control={form.control} name="message" render={({ field }) => (
                    <FormItem>
                        <FormLabel>Message</FormLabel>
                        <FormControl><Textarea rows={7} maxLength={CONTACT_LIMITS.messageMax} className="min-h-40 resize-y text-[14px] leading-relaxed" placeholder="How can we help?" {...field} /></FormControl>
                        <div className="flex items-start justify-between gap-3">
                            <FormMessage />
                            <FormDescription className="ml-auto shrink-0 tabular-nums">{messageLength.toLocaleString()} / {CONTACT_LIMITS.messageMax.toLocaleString()}</FormDescription>
                        </div>
                    </FormItem>
                )} />

                {/* Bot trap: off-screen and skipped by keyboard and screen readers. People never fill it in. */}
                <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
                    <label htmlFor={trapId}>Website</label>
                    <input id={trapId} type="text" tabIndex={-1} autoComplete="off" {...form.register("website")} />
                </div>

                {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">{error}</p>}

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <Button type="submit" disabled={isSubmitting} className="h-11 rounded-lg px-5 text-sm font-semibold">
                        {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                        {isSubmitting ? "Sending…" : "Send message"}
                    </Button>
                    <p className="text-xs text-muted-foreground">We only use these details to reply to you.</p>
                </div>
            </form>
        </Form>
    );
}
