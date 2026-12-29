import "server-only";
import { requireUser, type AuthedUser } from "./auth";
import { env } from "./env";
import { ApiError } from "./http";
import { getStore } from "./store";

export type AdminRole = "owner" | "admin";

export const isSuperAdmin = (email: string | null | undefined) => Boolean(email && env.superAdmins.includes(email.toLowerCase()));

/** Owner = listed in SUPER_ADMIN_EMAILS (cannot be removed from the dashboard). */
export async function adminRoleFor(user: Pick<AuthedUser, "email" | "emailVerified">): Promise<AdminRole | null> {
  if (!user.email || !user.emailVerified) return null;
  if (isSuperAdmin(user.email)) return "owner";
  const rec = await getStore().getAdmin(user.email);
  return rec ? "admin" : null;
}

export interface AdminContext {
  user: AuthedUser & { email: string };
  role: AdminRole;
}

/** Verifies the token (checking revocation) and requires admin access. */
export async function requireAdmin(req: Request): Promise<AdminContext> {
  const user = await requireUser(req, { checkRevoked: true });
  if (!user.email) throw new ApiError("forbidden", "Admin access requires an email address.");
  if (!user.emailVerified) throw new ApiError("email_not_verified", "Verify your email address to use the admin dashboard.");
  const role = await adminRoleFor(user);
  if (!role) throw new ApiError("forbidden", "You don't have access to the admin dashboard.");
  return { user: user as AdminContext["user"], role };
}

/** Prices, payment keys and payouts: only owners, never admins added from the dashboard. */
export function assertOwner(role: AdminRole): void {
  if (role !== "owner") throw new ApiError("forbidden", "Only the owner can see or change payment settings.");
}
