import { describe, expect, it } from "vitest";
import { authErrorCode, authErrorMessage, isDismissal } from "./auth-errors";

// Shape of a FirebaseError without loading the Firebase SDK.
const firebaseError = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code, name: "FirebaseError" });

describe("authErrorMessage", () => {
    it("explains a network failure in plain words", () => {
        expect(authErrorMessage(firebaseError("auth/network-request-failed"))).toBe("We couldn't connect to sign you in. Check your connection and try again in a moment.");
    });

    it("never leaks raw Firebase text", () => {
        for (const code of ["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/something-new"]) {
            expect(authErrorMessage(firebaseError(code))).not.toMatch(/Firebase|auth\//);
        }
    });

    it("does not reveal whether an account exists on sign-in", () => {
        expect(authErrorMessage(firebaseError("auth/user-not-found"))).toBe(authErrorMessage(firebaseError("auth/wrong-password")));
    });

    it("maps sign-up errors", () => {
        expect(authErrorMessage(firebaseError("auth/email-already-in-use"))).toMatch(/already exists/);
        expect(authErrorMessage(firebaseError("auth/weak-password"))).toMatch(/stronger password/);
    });

    it("treats fetch failures without a code as network problems and uses the fallback otherwise", () => {
        expect(authErrorMessage(new TypeError("Failed to fetch"))).toMatch(/couldn't connect/);
        expect(authErrorMessage(new Error("boom"), "Fallback.")).toBe("Fallback.");
        expect(authErrorMessage(null, "Fallback.")).toBe("Fallback.");
    });
});

describe("with the real Firebase SDK error", () => {
    it("maps a simulated auth/network-request-failed from signInWithEmailAndPassword", async () => {
        const { FirebaseError } = await import("firebase/app");
        const error = new FirebaseError("auth/network-request-failed", "Firebase: Error (auth/network-request-failed).");
        expect(authErrorCode(error)).toBe("auth/network-request-failed");
        expect(authErrorMessage(error)).toBe("We couldn't connect to sign you in. Check your connection and try again in a moment.");
    });
});

describe("helpers", () => {
    it("reads codes and recognises a closed popup", () => {
        expect(authErrorCode(firebaseError("auth/popup-closed-by-user"))).toBe("auth/popup-closed-by-user");
        expect(authErrorCode("nope")).toBeUndefined();
        expect(isDismissal(firebaseError("auth/popup-closed-by-user"))).toBe(true);
        expect(isDismissal(firebaseError("auth/network-request-failed"))).toBe(false);
    });
});
