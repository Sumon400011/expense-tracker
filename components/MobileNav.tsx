"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/Icon";

const items = [
  { href: "/dashboard", label: "Home", icon: "dashboard" as const },
  { href: "/transactions", label: "Transactions", icon: "transactions" as const },
  { href: "/categories", label: "Categories", icon: "categories" as const },
  { href: "/budgets", label: "Budgets", icon: "budgets" as const },
  { href: "/profile", label: "Profile", icon: "profile" as const },
];

export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav className="mobile-bottom-nav" aria-label="Primary navigation">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`mobile-nav-item${active ? " active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <Icon name={item.icon} size={20} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
