import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, User, GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth, db } from "../firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { Collections } from "./collections";
import { authErrorCode } from "./auth-errors";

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
