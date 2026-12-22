import { z } from "zod";

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export function assertUserOwner(ownerId: unknown, userId: unknown) {
  if (typeof ownerId !== "string" || typeof userId !== "string" || ownerId !== userId) {
    throw new Error("FORBIDDEN");
  }
}
