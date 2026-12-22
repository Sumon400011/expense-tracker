import { z } from "zod";

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  openingBalance: z.string(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(10).max(128),
});
