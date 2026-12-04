import { SignJWT, jwtVerify } from "jose";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Context } from "hono";
import { eq } from "drizzle-orm";
import { config, IS_PRODUCTION } from "../config";
import { db } from "../db";
import { users } from "../db/schema";
import { DEMO_EMAILS } from "../db/showcase-accounts";

const COOKIE_NAME = "campusfind_session";
const secretKey = new TextEncoder().encode(config.jwtSecret);

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  studentId: string;
  role: string;
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuer("campusfind")
    .setAudience(config.appUrl)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secretKey);
}

export async function setSessionCookie(c: Context, user: SessionUser) {
  const token = await createSessionToken(user);
  setCookie(c, COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: IS_PRODUCTION,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearSessionCookie(c: Context) {
  deleteCookie(c, COOKIE_NAME, { path: "/", httpOnly: true, sameSite: "Lax", secure: IS_PRODUCTION });
}

export async function getSessionUser(c: Context): Promise<SessionUser | null> {
  const token = getCookie(c, COOKIE_NAME);
  if (!token) return null;
  let id: string;
  try {
    const { payload } = await jwtVerify(token, secretKey, { algorithms: ["HS256"], issuer: "campusfind", audience: config.appUrl, requiredClaims: ["sub", "exp", "iat"] });
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    id = payload.sub;
  } catch {
    return null;
  }
  const [user] = await db.select({ id: users.id, name: users.name, email: users.email, studentId: users.studentId, role: users.role })
    .from(users).where(eq(users.id, id));
  if (user && !config.demoAccountsEnabled && DEMO_EMAILS.includes(user.email)) return null;
  return user ?? null;
}
