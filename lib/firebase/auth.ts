import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, User, GoogleAuthProvider, signInWithPopup, sendPasswordResetEmail, sendEmailVerification } from "firebase/auth";
import { auth, db } from "../firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { Collections } from "./collections";
import { authErrorCode } from "./auth-errors";
import { setSessionCookie } from "../auth/session-cookie";
import { recordSuccessfulSignIn } from "../starter-helper";

const googleProvider = new GoogleAuthProvider();

export const registerWithEmailAndPassword = async (email: string, password: string, displayName: string): Promise<User | null> => {
    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        if (userCredential.user) {
            await updateProfile(userCredential.user, { displayName });
            const userRef = doc(db, Collections.USERS, userCredential.user.uid);
            await setDoc(userRef, {
                uid: userCredential.user.uid,
                email: userCredential.user.email,
                displayName,
                createdAt: new Date()
            });
            setSessionCookie();
            recordSuccessfulSignIn(userCredential.user.uid);
            // Best effort: the user can resend it from the banner in the app.
            await sendVerificationEmail(userCredential.user).catch(() => undefined);
            return userCredential.user;
        }
        return null;
    } catch (error: unknown) {
        // Log the code only (e.g. auth/network-request-failed), never request data.
        console.error("Registration error:", authErrorCode(error) ?? "unknown");
        throw error;
    }
};

export const loginWithEmailAndPassword = async (email: string, password: string): Promise<User | null> => {
    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        // Set the edge sign-in hint now, so the redirect to the app isn't bounced back to /login.
        setSessionCookie();
        recordSuccessfulSignIn(userCredential.user.uid);
        return userCredential.user;
    } catch (error: unknown) {
        // Log the code only (e.g. auth/network-request-failed), never request data.
        console.error("Login error:", authErrorCode(error) ?? "unknown");
        throw error;
    }
};
export const loginWithGoogle = async (): Promise<User | null> => {
    try {
        const result = await signInWithPopup(auth, googleProvider);
        const user = result.user;
        setSessionCookie();

        const userRef = doc(db, Collections.USERS, user.uid);
        const userSnap = await getDoc(userRef);

        // If user does not exist → create document
        if (!userSnap.exists()) {
            await setDoc(userRef, {
                uid: user.uid,
                email: user.email,
                displayName: user.displayName,
                photoURL: user.photoURL,
                createdAt: new Date()
            });
        }

        recordSuccessfulSignIn(user.uid);
        return user;
    } catch (error: unknown) {
        // Log the code only (e.g. auth/network-request-failed), never request data.
        console.error("Google login error:", authErrorCode(error) ?? "unknown");
        throw error;
    }
};

export const logout = async (): Promise<void> => {
    try {
        await auth.signOut();
    } catch (error: unknown) {
        // Log the code only (e.g. auth/network-request-failed), never request data.
        console.error("Logout error:", authErrorCode(error) ?? "unknown");
        throw error;
    }
};

/** Where Firebase's emailed links send the user back to. */
const continueUrl = (path: string) => (typeof window === "undefined" ? undefined : { url: `${window.location.origin}${path}` });
/** The site's domain isn't in Firebase Auth's authorized domains: send the email without a return link. */
const badContinueUrl = (error: unknown) => ["auth/unauthorized-continue-uri", "auth/invalid-continue-uri", "auth/missing-continue-uri"].includes(authErrorCode(error) ?? "");

/**
 * Send a password reset email. Resolves the same way whether or not an account exists, so the form never
 * reveals which emails are registered; only real problems (bad address, network, too many requests) throw.
 */
export const sendPasswordReset = async (email: string): Promise<void> => {
    try {
        await sendPasswordResetEmail(auth, email, continueUrl("/login")).catch((error) => {
            if (badContinueUrl(error)) return sendPasswordResetEmail(auth, email);
            throw error;
        });
    } catch (error: unknown) {
        if (authErrorCode(error) === "auth/user-not-found") return;
        console.error("Password reset error:", authErrorCode(error) ?? "unknown");
        throw error;
    }
};

/** Send (or resend) the "verify your email" link to the signed-in user. */
export const sendVerificationEmail = async (user: User | null = auth.currentUser): Promise<void> => {
    if (!user) return;
    try {
        await sendEmailVerification(user, continueUrl("/dashboard")).catch((error) => {
            if (badContinueUrl(error)) return sendEmailVerification(user);
            throw error;
        });
    } catch (error: unknown) {
        console.error("Verification email error:", authErrorCode(error) ?? "unknown");
        throw error;
    }
};

/** Reload the signed-in user (e.g. after they clicked the verification link) and report whether the email is verified. */
export const refreshEmailVerified = async (): Promise<boolean> => {
    const user = auth.currentUser;
    if (!user) return false;
    await user.reload();
    // Refresh the ID token so server checks see email_verified too.
    await user.getIdToken(true);
    return auth.currentUser?.emailVerified ?? false;
};
