"use client";
import {
  signInWithCustomToken,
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
  linkWithPopup,
  reauthenticateWithPopup,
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
  /** Local development only (no Firebase): email + password against the dev server. */
  /** Asks Google for a key to the files Snapdeft makes in the person's Drive, and nothing else there. Lasts about an hour. */
  connectDrive: () => Promise<string>;
  devAuth: (action: "sign-in" | "sign-up", email: string, password: string, name?: string) => Promise<void>;
  /** Sign in with a passkey (Face ID, fingerprint, device PIN). Resolves false if the user cancelled. */
  signInWithPasskey: () => Promise<boolean>;
  updateName: (name: string) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  reload: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const DEV_KEY = "snapdeft.devSession";
type DevSession = { token: string; email: string; name: string };
const readDev = (): DevSession | null => {
  try {
    const v = JSON.parse(localStorage.getItem(DEV_KEY) ?? "null") as DevSession | null;
    return v?.token?.startsWith("devs_") ? v : null;
  } catch {
    return null;
  }
};
const devUser = (d: DevSession): SessionUser => ({ uid: `dev:${d.email}`, email: d.email, displayName: d.name, photoURL: null, emailVerified: true, providers: ["dev"] });
async function devCall(body: Record<string, unknown>, token?: string) {
  const r = await fetch("/api/v1/dev-auth", {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const j = (await r.json().catch(() => ({}))) as { error?: { message?: string } } & Partial<DevSession>;
  if (!r.ok) throw new Error(j.error?.message ?? "Sign-in failed. Try again.");
  return j;
}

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
    "auth/operation-not-allowed": "This sign-in method isn't available yet. Use your email and password.",
    "auth/unauthorized-domain": "This sign-in method isn't available here. Use your email and password.",
  };
  // Never show Firebase's own technical wording to customers.
  if (code.startsWith("auth/") && !map[code]) return "Sign-in didn't work. Please try again.";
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
      localStorage.removeItem("snapdeft.devUser"); // old password-less format
      const d = readDev();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
      setUser(d ? devUser(d) : null);
    }
    setLoading(false);
  }, []);

  const getToken = useCallback(async (force = false) => {
    const auth = firebaseAuth();
    if (auth?.currentUser) return auth.currentUser.getIdToken(force);
    if (devAuthEnabled) {
      return readDev()?.token ?? null;
    }
    return null;
  }, []);

  const requireAuth = () => {
    const auth = firebaseAuth();
    if (!auth) throw new Error("Sign-in isn't available right now. Please try again later.");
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
      connectDrive: async () => {
        const u = requireAuth().currentUser;
        if (!u) throw new Error("Sign in first.");
        const p = new GoogleAuthProvider();
        p.addScope("https://www.googleapis.com/auth/drive.file");
        const google = u.providerData.find((x) => x.providerId === "google.com");
        if (google?.email) p.setCustomParameters({ login_hint: google.email });
        // Never signs in as someone else: it re-checks this person, or adds Google to their account.
        const r = google ? await reauthenticateWithPopup(u, p) : await linkWithPopup(u, p);
        const token = GoogleAuthProvider.credentialFromResult(r)?.accessToken;
        if (!token) throw new Error("Google didn't allow access to Drive. Please try again.");
        return token;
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
      devAuth: async (action, email, password, name) => {
        if (!devAuthEnabled) throw new Error("Sign-in isn't available right now. Please try again later.");
        const j = await devCall({ action, email: email.trim().toLowerCase(), password, ...(action === "sign-up" ? { name: name?.trim() ?? "" } : {}) });
        const d: DevSession = { token: j.token!, email: j.email!, name: j.name ?? j.email!.split("@")[0] };
        localStorage.setItem(DEV_KEY, JSON.stringify(d));
        if (action === "sign-up") track("signup", { method: "password" });
        setUser(devUser(d));
      },
      signInWithPasskey: async () => {
        const { passkeyLogin } = await import("./passkeys");
        const r = await passkeyLogin();
        if (!r) return false;
        if (r.customToken) {
          await signInWithCustomToken(requireAuth(), r.customToken);
          return true;
        }
        if (r.devToken && r.email && devAuthEnabled) {
          const d: DevSession = { token: r.devToken, email: r.email, name: r.email.split("@")[0] };
          localStorage.setItem(DEV_KEY, JSON.stringify(d));
          setUser(devUser(d));
          return true;
        }
        throw new Error("Passkey sign-in isn't available yet.");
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
        const dev = !firebaseConfigured ? readDev() : null;
        if (dev) {
          await devCall({ action: "change-password", current, next }, dev.token);
          return;
        }
        const u = requireAuth().currentUser;
        if (!u?.email) throw new Error("Sign in again to change your password.");
        await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, current));
        await updatePassword(u, next);
      },
      reload: async () => {
        const u = firebaseAuth()?.currentUser;
        if (u) {
          await u.reload();
          await u.getIdToken(true); // the server reads "email verified" from the token
          setUser(toSession(u));
        }
      },
      signOut: async () => {
        const auth = firebaseAuth();
        if (auth) await fbSignOut(auth);
        const dev = readDev();
        if (dev) await devCall({ action: "sign-out" }, dev.token).catch(() => undefined);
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
