import "server-only";
import { getAuth, type UserRecord } from "firebase-admin/auth";
import { adminApp } from "./firebase-admin";

export interface DirectoryUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  providers: string[];
  disabled: boolean;
  emailVerified: boolean;
  createdAt: string | null;
  lastSignInAt: string | null;
}

export interface UserDirectory {
  list(pageToken?: string, limit?: number): Promise<{ users: DirectoryUser[]; nextPageToken: string | null }>;
  findByEmail(email: string): Promise<DirectoryUser | null>;
  setDisabled(uid: string, disabled: boolean): Promise<void>;
  remove(uid: string): Promise<void>;
  count(cap: number): Promise<{ count: number; capped: boolean }>;
}

const fromRecord = (u: UserRecord): DirectoryUser => ({
  uid: u.uid,
  email: u.email ?? null,
  displayName: u.displayName ?? null,
  photoURL: u.photoURL ?? null,
  providers: u.providerData.map((p) => p.providerId),
  disabled: u.disabled,
  emailVerified: u.emailVerified,
  createdAt: u.metadata.creationTime ? new Date(u.metadata.creationTime).toISOString() : null,
  lastSignInAt: u.metadata.lastSignInTime ? new Date(u.metadata.lastSignInTime).toISOString() : null,
});

class FirebaseDirectory implements UserDirectory {
  private auth = getAuth(adminApp()!);
  async list(pageToken?: string, limit = 50) {
    const r = await this.auth.listUsers(limit, pageToken || undefined);
    return { users: r.users.map(fromRecord), nextPageToken: r.pageToken ?? null };
  }
  async findByEmail(email: string) {
    try {
      return fromRecord(await this.auth.getUserByEmail(email));
    } catch {
      return null;
    }
  }
  async setDisabled(uid: string, disabled: boolean) {
    await this.auth.updateUser(uid, { disabled });
    if (disabled) await this.auth.revokeRefreshTokens(uid);
  }
  async remove(uid: string) {
    await this.auth.deleteUser(uid);
  }
  async count(cap: number) {
    let count = 0;
    let token: string | undefined;
    do {
      const r = await this.auth.listUsers(1000, token);
      count += r.users.length;
      token = r.pageToken;
    } while (token && count < cap);
    return { count, capped: Boolean(token) };
  }
}

/** Development directory populated by dev-token sign-ins. */
class DevDirectory implements UserDirectory {
  users = new Map<string, DirectoryUser>();
  touch(uid: string, email: string) {
    const now = new Date().toISOString();
    const u = this.users.get(uid) ?? {
      uid, email, displayName: email.split("@")[0], photoURL: null, providers: ["password"],
      disabled: false, emailVerified: true, createdAt: now, lastSignInAt: now,
    };
    u.lastSignInAt = now;
    this.users.set(uid, u);
    return u;
  }
  async list(pageToken?: string, limit = 50) {
    const all = [...this.users.values()];
    const start = Number(pageToken || 0);
    const next = start + limit < all.length ? String(start + limit) : null;
    return { users: all.slice(start, start + limit), nextPageToken: next };
  }
  async findByEmail(email: string) {
    return [...this.users.values()].find((u) => u.email === email.toLowerCase()) ?? null;
  }
  async setDisabled(uid: string, disabled: boolean) {
    const u = this.users.get(uid);
    if (u) u.disabled = disabled;
  }
  async remove(uid: string) {
    this.users.delete(uid);
  }
  async count() {
    return { count: this.users.size, capped: false };
  }
}

const g = globalThis as unknown as { __snapdeftDevDirectory?: DevDirectory };
export const devDirectory = () => (g.__snapdeftDevDirectory ??= new DevDirectory());

export function userDirectory(): UserDirectory {
  return adminApp() ? new FirebaseDirectory() : devDirectory();
}

const joined = new Map<string, string>();

/** When the account was created. It never changes, so it is remembered. */
export async function accountCreatedAt(uid: string): Promise<string | null> {
  const known = joined.get(uid);
  if (known) return known;
  const app = adminApp();
  const at = app ? toIso((await getAuth(app).getUser(uid)).metadata.creationTime) : (devDirectory().users.get(uid)?.createdAt ?? null);
  if (joined.size > 5000) joined.clear();
  if (at && app) joined.set(uid, at);
  return at;
}

const toIso = (s: string | undefined) => (s ? new Date(s).toISOString() : null);
