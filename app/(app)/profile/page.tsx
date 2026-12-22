import { requireVerifiedSession } from "@/lib/session";
import { getProfile } from "@/features/profile/queries";
import { ProfileForm } from "@/features/profile/components/ProfileForm";
import { deleteAccountAction } from "@/features/profile/actions";
import { DeleteAccountButton } from "@/features/profile/components/DeleteAccountButton";
import { Icon } from "@/components/Icon";

export const instant = false;

export default async function ProfilePage() {
  await requireVerifiedSession();
  const profile = await getProfile();
  if (!profile) return <main className="container app-main"><div className="page-heading"><h1><Icon name="profile" />Profile</h1></div><p>Profile not found.</p></main>;
  return (
    <main className="container app-main">
      <div className="page-heading"><h1><Icon name="profile" />Profile</h1></div>
      <ProfileForm
        name={profile.name}
        email={profile.email}
        openingBalance={profile.openingBalance}
      />
      <div className="card card-body border-danger mt-4">
        <h2 className="h5 text-danger"><Icon name="trash" />Delete account</h2>
        <p>This permanently deletes your account, categories, budgets, transactions, and reset records.</p>
        <form action={deleteAccountAction}>
          <DeleteAccountButton />
        </form>
      </div>
    </main>
  );
}
