import { describe, expect, it } from "vitest";
import { buildMail, contactSchema, isSpamTrap, type ContactInput } from "../src/contact/schema";
import { CONTACT_RATE, checkContactRate, clientIp, senderKey } from "../src/contact/rate-limit";

const valid = (over: Partial<Record<keyof ContactInput, unknown>> = {}) => ({
    name: "Ada Lovelace",
    email: "Ada@Example.com",
    topic: "support",
    message: "How do I connect my LinkedIn page?",
    ...over,
});

describe("contactSchema", () => {
    it("accepts a normal message and normalises the email", () => {
        const parsed = contactSchema.parse(valid({ page: "/contact" }));
        expect(parsed.email).toBe("ada@example.com");
        expect(parsed.page).toBe("/contact");
    });

    it("rejects missing or out-of-range fields", () => {
        expect(contactSchema.safeParse(valid({ name: "  " })).success).toBe(false);
        expect(contactSchema.safeParse(valid({ email: "not-an-email" })).success).toBe(false);
        expect(contactSchema.safeParse(valid({ message: "too short" })).success).toBe(false);
        expect(contactSchema.safeParse(valid({ message: "x".repeat(5001) })).success).toBe(false);
        expect(contactSchema.safeParse(valid({ topic: "sales" })).success).toBe(false);
    });

    it("rejects unknown fields and odd page values", () => {
        expect(contactSchema.safeParse({ ...valid(), uid: "someone-else" }).success).toBe(false);
        expect(contactSchema.safeParse(valid({ page: "https://evil.example" })).success).toBe(false);
    });

    it("treats a filled honeypot as spam", () => {
        expect(isSpamTrap(contactSchema.parse(valid({ website: "http://spam.example" })))).toBe(true);
        expect(isSpamTrap(contactSchema.parse(valid({ website: "" })))).toBe(false);
        expect(isSpamTrap(contactSchema.parse(valid()))).toBe(false);
    });
});

describe("buildMail", () => {
    it("emails the inbox with Reply-To set to the sender", () => {
        const mail = buildMail(contactSchema.parse(valid()), "inbox@linkedloom.test", { id: "m1", accountEmail: "ada@example.com", signedIn: true });
        expect(mail.to).toBe("inbox@linkedloom.test");
        expect(mail.replyTo).toBe("ada@example.com");
        expect(mail.message.subject).toBe("[LinkedLoom] Help with LinkedLoom: Ada Lovelace");
        expect(mail.message.text).toContain("Account: Signed in as ada@example.com");
        expect(mail.message.text).toContain("How do I connect my LinkedIn page?");
    });

    it("escapes HTML and keeps the subject on one line", () => {
        const input = contactSchema.parse(valid({ name: "Eve\r\nBcc: victim@example.com", message: "<script>alert('x')</script> & more text" }));
        const mail = buildMail(input, "inbox@linkedloom.test", { id: "m2", signedIn: false });
        expect(mail.message.subject).not.toMatch(/[\r\n]/);
        expect(mail.message.html).not.toContain("<script>");
        expect(mail.message.html).toContain("&lt;script&gt;");
        expect(mail.message.text).toContain("Account: Not signed in");
    });
});

describe("rate limit", () => {
    const now = Date.UTC(2026, 11, 16, 12, 0, 0);
    const minutesAgo = (m: number) => now - m * 60_000;

    it(`allows ${CONTACT_RATE.perHour} per hour, then blocks`, () => {
        let sent: number[] = [];
        for (let i = 0; i < CONTACT_RATE.perHour; i++) {
            const result = checkContactRate(sent, now + i);
            expect(result.allowed).toBe(true);
            sent = result.keep;
        }
        expect(checkContactRate(sent, now + 10).allowed).toBe(false);
    });

    it("frees up after an hour but still caps the day", () => {
        expect(checkContactRate([61, 62, 63, 64, 65].map(minutesAgo), now).allowed).toBe(true);
        const day = Array.from({ length: CONTACT_RATE.perDay }, (_, i) => minutesAgo(70 + i * 30));
        expect(checkContactRate(day, now).allowed).toBe(false);
    });

    it("forgets entries older than a day", () => {
        expect(checkContactRate([minutesAgo(25 * 60)], now).keep).toEqual([now]);
    });

    it("hashes senders without exposing the raw IP or uid", () => {
        const a = senderKey({ ip: "203.0.113.7" }, "salt");
        expect(a).toHaveLength(40);
        expect(a).not.toContain("203");
        expect(senderKey({ ip: "203.0.113.7" }, "salt")).toBe(a);
        expect(senderKey({ uid: "u1", ip: "203.0.113.7" }, "salt")).not.toBe(a);
    });

    it("reads the first X-Forwarded-For address", () => {
        expect(clientIp({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" }, "10.0.0.2")).toBe("198.51.100.1");
        expect(clientIp({}, "10.0.0.2")).toBe("10.0.0.2");
        expect(clientIp({}, undefined)).toBeNull();
    });
});
