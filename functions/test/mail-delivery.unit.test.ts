import { describe, expect, it } from "vitest";
import { LEASE_MS, MAX_ATTEMPTS, MailDocError, decide, describeError, isPermanentFailure, senderAddress, toMailOptions } from "../src/contact/mail-delivery";

const NOW = 1_800_000_000_000;

describe("decide (claiming a queued email)", () => {
    it("claims a new document", () => {
        expect(decide(undefined, NOW)).toBe("claim");
    });

    it("never resends a delivered or finally failed email", () => {
        expect(decide({ state: "SUCCESS", attempts: 1 }, NOW)).toBe("done");
        expect(decide({ state: "ERROR", attempts: 2 }, NOW)).toBe("done");
    });

    it("waits while another invocation holds the lease, then takes over a stale one", () => {
        expect(decide({ state: "PROCESSING", attempts: 1, leaseExpireTime: NOW + 1000 }, NOW)).toBe("busy");
        expect(decide({ state: "PROCESSING", attempts: 1, leaseExpireTime: NOW - 1 }, NOW)).toBe("claim");
        expect(LEASE_MS).toBeGreaterThan(60_000);
    });

    it("retries until the attempt limit", () => {
        expect(decide({ state: "RETRY", attempts: MAX_ATTEMPTS - 1 }, NOW)).toBe("claim");
        expect(decide({ state: "RETRY", attempts: MAX_ATTEMPTS }, NOW)).toBe("give-up");
    });
});

describe("toMailOptions", () => {
    const doc = { to: "inbox@example.com", replyTo: "ada@example.com", message: { subject: "Hello\r\nBcc: x@example.com", text: "Body", html: "<p>Body</p>" } };

    it("builds nodemailer options with a one-line subject", () => {
        expect(toMailOptions(doc, "LinkedLoom <noreply@example.com>")).toEqual({
            from: "LinkedLoom <noreply@example.com>",
            to: "inbox@example.com",
            replyTo: "ada@example.com",
            subject: "Hello Bcc: x@example.com",
            text: "Body",
            html: "<p>Body</p>",
        });
    });

    it("rejects documents that can never be sent", () => {
        expect(() => toMailOptions({ ...doc, to: "nope" }, "a@b.co")).toThrow(MailDocError);
        expect(() => toMailOptions({ ...doc, message: { subject: "", text: "x" } }, "a@b.co")).toThrow(MailDocError);
        expect(() => toMailOptions({ ...doc, message: { subject: "Hi" } }, "a@b.co")).toThrow(MailDocError);
        expect(() => toMailOptions(doc, "")).toThrow(/sender/);
    });
});

describe("senderAddress", () => {
    it("prefers MAIL_FROM, else the SMTP login email", () => {
        expect(senderAddress("Team <hi@example.com>", "smtps://u%40gmail.com:pw@smtp.gmail.com:465")).toBe("Team <hi@example.com>");
        expect(senderAddress(undefined, "smtps://you%40gmail.com:app-password@smtp.gmail.com:465")).toBe("LinkedLoom <you@gmail.com>");
        expect(senderAddress("", "smtp://apikey:secret@smtp.sendgrid.net:587")).toBe("");
        expect(senderAddress(undefined, "not a url")).toBe("");
    });
});

describe("failure handling", () => {
    it("gives up on errors retrying can't fix", () => {
        expect(isPermanentFailure(Object.assign(new Error("Invalid login"), { code: "EAUTH", responseCode: 535 }))).toBe(true);
        expect(isPermanentFailure(Object.assign(new Error("Mailbox unavailable"), { responseCode: 550 }))).toBe(true);
        expect(isPermanentFailure(new MailDocError("bad doc"))).toBe(true);
    });

    it("retries network problems and temporary SMTP replies", () => {
        expect(isPermanentFailure(Object.assign(new Error("Connection timeout"), { code: "ETIMEDOUT" }))).toBe(false);
        expect(isPermanentFailure(Object.assign(new Error("Try again later"), { responseCode: 451 }))).toBe(false);
        expect(isPermanentFailure(new Error("socket hang up"))).toBe(false);
    });

    it("never echoes SMTP credentials", () => {
        const text = describeError(Object.assign(new Error("Failed for smtps://you%40gmail.com:secret@smtp.gmail.com:465"), { code: "ECONNECTION" }));
        expect(text).toBe("ECONNECTION: Failed for smtp://[redacted]");
        expect(text).not.toContain("secret");
    });
});
