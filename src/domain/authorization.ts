export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  studentId: string;
  role: string;
}

export type Capability =
  | "report.readPrivate"
  | "claim.review"
  | "custody.manage"
  | "audit.read"
  | "evaluation.manage"
  | "notification.manage";

export type PolicyContext = {
  ownerId?: string;
  actorId?: string;
  itemId?: string;
  claimId?: string;
  privateMedia?: boolean;
};

export function canonicalKey(parts: readonly string[]): string {
  return parts.map((part) => encodeURIComponent(part.trim())).join(":");
}

export function can(user: AuthenticatedUser | null | undefined, capability: Capability, context: PolicyContext = {}): boolean {
  if (!user) return false;
  if (user.role === "staff") return true;
  if (capability === "report.readPrivate") return Boolean(context.ownerId && context.ownerId === user.id);
  return false;
}

export function requireCapability(user: AuthenticatedUser | null | undefined, capability: Capability, context: PolicyContext = {}): void {
  if (!can(user, capability, context)) throw new Error("Forbidden");
}
