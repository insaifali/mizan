"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  FileText,
  HandCoins,
  House,
  LifeBuoy,
  Menu,
  Receipt,
  Scale,
  Settings,
  ShoppingBag,
  Wallet,
  Users,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const links = [
  { path: "dashboard", label: "Dashboard", icon: House },
  { path: "sales", label: "Sales", icon: Receipt },
  { path: "purchases", label: "Purchases", icon: ShoppingBag },
  { path: "customers", label: "Customers", icon: Users },
  { path: "suppliers", label: "Suppliers", icon: Truck },
  { path: "expenses", label: "Expenses", icon: Wallet },
  { path: "payments", label: "Payments & WHT", icon: HandCoins },
  { path: "assets", label: "Assets", icon: Boxes },
  { path: "tax", label: "Tax centre", icon: Scale },
  { path: "calendar", label: "Calendar", icon: CalendarDays },
  { path: "reports", label: "Reports", icon: FileText },
  { path: "audit", label: "Audit", icon: ClipboardList },
  { path: "settings", label: "Settings", icon: Settings },
  { path: "help", label: "Help", icon: LifeBuoy },
];

export function BusinessNavigation({
  slug,
  mobile = false,
  collapsed = false,
}: {
  slug: string;
  mobile?: boolean;
  collapsed?: boolean;
}) {
  const current = usePathname();
  const items = links.map(({ path, label, icon }) => {
    const href = `/b/${slug}/${path}`;
    return { href, label, Icon: icon, active: current === href || current.startsWith(href + "/") };
  });

  if (mobile) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="Business navigation">
            <Menu />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-[75dvh] w-56">
          {items.map(({ href, label, Icon, active }) => (
            <DropdownMenuItem key={href} asChild className="min-h-11">
              <Link href={href} aria-current={active ? "page" : undefined}>
                <Icon />
                {label}
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <nav aria-label="Business navigation" className="grid gap-1">
      {items.map(({ href, label, Icon, active }) => (
        <Link
          key={href}
          href={href}
          title={label}
          aria-label={label}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex min-h-11 items-center justify-center gap-3 rounded-full px-3 text-sm font-medium",
            !collapsed && "lg:justify-start",
            active
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-panel-raised hover:text-foreground",
          )}
        >
          <Icon size={18} strokeWidth={1.75} className="shrink-0" />
          {!collapsed && <span className="hidden lg:inline">{label}</span>}
        </Link>
      ))}
    </nav>
  );
}

export function BusinessBreadcrumb({ slug, name }: { slug: string; name: string }) {
  const pathname = usePathname();
  const base = `/b/${slug}`;
  const [section, subpage, detail] = pathname.slice(base.length + 1).split("/");
  const page =
    section === "attachments"
      ? "Attachments"
      : section === "settings" && subpage === "members"
        ? "Members"
        : section === "payments" && subpage === "certificates"
          ? "Withholding certificate"
          : section === "reports" && subpage === "cit"
            ? "CIT computation"
            : section === "tax" && subpage === "periods" && detail
              ? "Period workflow"
              : section === "tax" && subpage && ["vat", "sscl", "cit"].includes(subpage)
                ? subpage.toUpperCase()
                : (links.find((link) => link.path === section)?.label ?? "Dashboard");

  return (
    <nav aria-label="Breadcrumb" className="ml-1 flex min-w-0 items-center gap-2 text-sm">
      <Link
        href={`${base}/dashboard`}
        title={name}
        className="min-w-0 truncate text-muted-foreground hover:text-foreground"
      >
        {name}
      </Link>
      <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />
      <span aria-current="page" className="min-w-0 truncate font-medium">
        {page}
      </span>
    </nav>
  );
}
