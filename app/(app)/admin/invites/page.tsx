import { redirect } from "next/navigation";
import { requireInviteAdmin, getInvites } from "@/features/admin/queries";
import { InviteManager } from "@/features/admin/components/InviteManager";

export default async function AdminInvitesPage() {
  try {
    await requireInviteAdmin();
  } catch {
    redirect("/dashboard");
  }
  const invites = await getInvites();
  return (
    <main className="container app-main">
      <InviteManager invites={invites as {
        _id: unknown;
        codeHint?: string;
        createdAt: Date;
        usedBy?: { name?: string; email?: string } | null;
        usedAt: Date | null;
      }[]} />
    </main>
  );
}
