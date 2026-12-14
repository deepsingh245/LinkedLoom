"use client";

import { useSearchParams } from "next/navigation";
import { ContactForm } from "@/components/contact/ContactForm";
import { isContactTopic } from "@/lib/schemas/contact";
import { Routes } from "@/lib/routes";

export function PublicContactForm() {
    const requested = useSearchParams().get("topic");
    return <ContactForm page={Routes.CONTACT} topic={isContactTopic(requested) ? requested : undefined} />;
}
