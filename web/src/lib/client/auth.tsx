"use client";
import {
  createUserWithEmailAndPassword,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  OAuthProvider,
  onIdTokenChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  signInWithPopup,
  signOut as fbSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { track } from "./analytics";
import { devAuthEnabled, firebaseAuth, firebaseConfigured } from "./firebase";

export interface SessionUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  providers: string[];
}

interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  configured: boolean;
  devMode: boolean;
  getToken: (force?: boolean) => Promise<string | null>;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  devSignIn: (email: string) => Promise<void>;
  updateName: (name: string) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  reload: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const DEV_KEY = "deftly.devUser";

const toSession = (u: User): SessionUser => ({
  uid: u.uid,
  email: u.email,
  displayName: u.displayName,
  photoURL: u.photoURL,
  emailVerified: u.emailVerified,
  providers: u.providerData.map((p) => p.providerId),
});

/** Human-friendly messages for Firebase Auth error codes. */
export function authErrorMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  const map: Record<string, string> = {
    "auth/invalid-credential": "That email and password don't match.",
    "auth/wrong-password": "That email and password don't match.",
    "auth/user-not-found": "There's no account with that email.",
    "auth/email-already-in-use": "An account with this email already exists. Try signing in.",
    "auth/weak-password": "Use at least 8 characters with a mix of letters and numbers.",
    "auth/invalid-email": "That email address doesn't look right.",
    "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
    "auth/popup-closed-by-user": "The sign-in window was closed before finishing.",
    "auth/popup-blocked": "Your browser blocked the sign-in window. Allow pop-ups and try again.",
    "auth/account-exists-with-different-credential": "You already have an account with this email using another sign-in method.",
    "auth/network-request-failed": "Network error. Check your connection.",
    "auth/user-disabled": "This account has been disabled.",
    "auth/operation-not-allowed": "This sign-in method isn't enabled yet.",
  };
  return map[code] ?? (e instanceof Error ? e.message : "Something went wrong. Please try again.");
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const auth = firebaseAuth();
    if (auth) {
      return onIdTokenChanged(auth, (u) => {
        setUser(u ? toSession(u) : null);
        setLoading(false);
      });
    }
    if (devAuthEnabled) {
      const email = localStorage.getItem(DEV_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
      setUser(email ? { uid: `dev:${email}`, email, displayName: email.split("@")[0], photoURL: null, emailVerified: true, providers: ["dev"] } : null);
    }
    setLoading(false);
  }, []);

  const getToken = useCallback(async (force = false) => {
    const auth = firebaseAuth();
    if (auth?.currentUser) return auth.currentUser.getIdToken(force);
    if (devAuthEnabled) {
      const email = localStorage.getItem(DEV_KEY);
      return email ? `dev:${email}` : null;
    }
    return null;
  }, []);

  const requireAuth = () => {
    const auth = firebaseAuth();
    if (!auth) throw new Error("Sign-in isn't configured yet.");
    return auth;
  };

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      configured: firebaseConfigured,
      devMode: !firebaseConfigured && devAuthEnabled,
      getToken,
      signInWithGoogle: async () => {
        const p = new GoogleAuthProvider();
        p.setCustomParameters({ prompt: "select_account" });
        const r = await signInWithPopup(requireAuth(), p);
        if (getAdditionalUserInfo(r)?.isNewUser) track("signup", { method: "google" });
      },
      signInWithApple: async () => {
        const p = new OAuthProvider("apple.com");
        p.addScope("email");
        p.addScope("name");
        const r = await signInWithPopup(requireAuth(), p);
        if (getAdditionalUserInfo(r)?.isNewUser) track("signup", { method: "apple" });
      },
      signInWithEmail: async (email, password) => {
        await signInWithEmailAndPassword(requireAuth(), email.trim(), password);
      },
      signUpWithEmail: async (name, email, password) => {
        const cred = await createUserWithEmailAndPassword(requireAuth(), email.trim(), password);
        if (name.trim()) await updateProfile(cred.user, { displayName: name.trim() });
        await sendEmailVerification(cred.user).catch(() => undefined);
        setUser(toSession(cred.user));
      },
      resetPassword: async (email) => {
        await sendPasswordResetEmail(requireAuth(), email.trim());
      },
      resendVerification: async () => {
        const u = requireAuth().currentUser;
        if (u) await sendEmailVerification(u);
      },
      devSignIn: async (email) => {
        if (!devAuthEnabled) throw new Error("Development sign-in is disabled.");
        const e = email.trim().toLowerCase();
        localStorage.setItem(DEV_KEY, e);
        setUser({ uid: `dev:${e}`, email: e, displayName: e.split("@")[0], photoURL: null, emailVerified: true, providers: ["dev"] });
      },
      updateName: async (name) => {
        const u = firebaseAuth()?.currentUser;
        if (u) {
          await updateProfile(u, { displayName: name.trim() });
          setUser(toSession(u));
        } else if (devAuthEnabled) {
          setUser((p) => (p ? { ...p, displayName: name.trim() } : p));
        }
      },
      changePassword: async (current, next) => {
        const u = requireAuth().currentUser;
        if (!u?.email) throw new Error("Sign in again to change your password.");
        await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, current));
        await updatePassword(u, next);
      },
      reload: async () => {
        const u = firebaseAuth()?.currentUser;
        if (u) {
          await u.reload();
          setUser(toSession(u));
        }
      },
      signOut: async () => {
        const auth = firebaseAuth();
        if (auth) await fbSignOut(auth);
        localStorage.removeItem(DEV_KEY);
        setUser(null);
      },
    }),
    [user, loading, getToken],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
