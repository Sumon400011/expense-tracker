import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { jwtVerify, SignJWT } from "jose";
import { env } from "@/lib/env";
import { connectDb } from "@/lib/db";
import { User } from "@/models/User";

const COOKIE_NAME = "expense_tracker_session";
const encodedSecret = () => new TextEncoder().encode(env.JWT_SECRET);

export type SessionPayload = {
  sub: string;
  tokenVersion: number;
};

export async function createSessionToken(payload: SessionPayload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(encodedSecret());
}

export async function verifySessionToken(token: string) {
  const { payload } = await jwtVerify(token, encodedSecret());
  return payload as SessionPayload;
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getSessionToken() {
  const cookieStore = await cookies();
  return cookieStore.get(COOKIE_NAME)?.value ?? null;
}

export const getVerifiedSession = cache(async () => {
  const token = await getSessionToken();
  if (!token) return null;
  try {
    const payload = await verifySessionToken(token);
    await connectDb();
    const user = await User.findById(payload.sub).lean();
    if (!user || user.tokenVersion !== payload.tokenVersion) {
      await clearSessionCookie();
      return null;
    }
    return { userId: String(user._id), user };
  } catch {
    await clearSessionCookie();
    return null;
  }
});

export async function requireVerifiedSession() {
  const session = await getVerifiedSession();
  if (!session) throw new Error("UNAUTHENTICATED");
  return session;
}
