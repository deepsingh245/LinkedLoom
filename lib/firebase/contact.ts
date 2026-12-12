import { httpsCallable } from "firebase/functions";
import { functions } from "../firebase";
import { FirebaseFunctions } from "./functions";
import type { ContactFormValues } from "@/lib/schemas/contact";

/**
 * Send a "Contact us" message (works signed out). Stored server-side and emailed to the team over SMTP once
 * SMTP_URI and CONTACT_INBOX_EMAIL are configured. See functions/src/contact/.
 */
export const submitContactMessage = async (values: ContactFormValues & { page?: string }) => {
    const call = httpsCallable<ContactFormValues & { page?: string }, { ok: boolean; id?: string }>(functions, FirebaseFunctions.SUBMIT_CONTACT_MESSAGE);
    return (await call(values)).data;
};
