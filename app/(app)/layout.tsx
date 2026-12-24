import { redirect } from "next/navigation";
import Link from "next/link";
import { requireVerifiedSession } from "@/lib/session";
import { logoutAction } from "@/features/auth/actions";
import { Icon } from "@/components/Icon";
import { MobileNav } from "@/components/MobileNav";
import { isAdminUser } from "@/lib/admin";

export const instant = false;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  let isAdmin = false;
  try {
    const session = await requireVerifiedSession();
    isAdmin = isAdminUser(session.user);
  } catch {
    redirect("/login");
  }
  return (
    <>
      <nav className="navbar navbar-expand-md app-navbar border-bottom sticky-top">
        <div className="container">
          <Link className="navbar-brand app-brand fw-semibold" href="/dashboard">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7.5h16M7 4.5v6M17 4.5v6M6.5 11.5h11v7h-11z"/>
                <path d="M9.5 15h5"/>
              </svg>
            </span>
            Expense Tracker
          </Link>
          <div className="navbar-nav app-nav flex-row flex-wrap">
            <Link className="nav-link" href="/dashboard"><Icon name="dashboard" />Dashboard</Link>
            <Link className="nav-link" href="/transactions"><Icon name="transactions" />Transactions</Link>
            <Link className="nav-link" href="/categories"><Icon name="categories" />Categories</Link>
            <Link className="nav-link" href="/budgets"><Icon name="budgets" />Budgets</Link>
            <Link className="nav-link" href="/profile"><Icon name="profile" />Profile</Link>
            {isAdmin && <Link className="nav-link" href="/admin/invites">Invites</Link>}
            <form action={logoutAction}>
              <button className="btn btn-link nav-link" type="submit"><Icon name="logout" />Logout</button>
            </form>
          </div>
        </div>
      </nav>
      {children}
      <MobileNav />
    </>
  );
}
