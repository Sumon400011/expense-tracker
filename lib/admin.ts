import "server-only";
import { env } from "@/lib/env";

export function isAdminUser(user: { email?: string; isAdmin?: boolean }) {
  return Boolean(user.isAdmin || (
    env.ADMIN_EMAIL &&
    user.email &&
    user.email.toLowerCase() === env.ADMIN_EMAIL.toLowerCase()
  ));
}
