export type RegistrationMode = "open" | "invite" | "closed";

export function registrationError(mode: RegistrationMode, inviteCode?: string) {
  if (mode === "closed") return "Registration is currently closed.";
  if (mode === "invite" && !inviteCode?.trim()) return "An invite code is required.";
  return null;
}
