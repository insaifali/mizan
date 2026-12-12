"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { PanelLeftClose, PanelLeftOpen, Scale } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BusinessBreadcrumb, BusinessNavigation } from "./navigation";

export function BusinessShell({
  slug,
  name,
  role,
  workspaceSwitcher,
  mobileWorkspaceSwitcher,
  accountMenu,
  children,
}: {
  slug: string;
  name: string;
  role: string;
  workspaceSwitcher: ReactNode;
  mobileWorkspaceSwitcher: ReactNode;
  accountMenu: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div
      className={cn(
        "app-frame mx-auto grid min-h-dvh max-w-[1600px] items-start gap-3 p-3 sm:m-3 sm:min-h-[calc(100dvh-1.5rem)] sm:grid-cols-[68px_minmax(0,1fr)] 2xl:mx-auto",
        !collapsed && "lg:grid-cols-[232px_minmax(0,1fr)]",
      )}
    >
      <a
        href="#business-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:p-3 focus:text-primary-foreground"
      >
        Skip to main content
      </a>
      <aside
        data-report-chrome
        className="panel sticky top-3 hidden h-[calc(100dvh-3rem)] flex-col gap-5 overflow-y-auto p-2 sm:flex"
      >
        <div className="flex items-center justify-center gap-2 p-1">
          <Link
            href={`/b/${slug}/dashboard`}
            aria-label="Mizan business dashboard"
            className="flex min-w-0 items-center gap-2.5"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-gold text-gold-foreground">
              <Scale size={20} strokeWidth={1.75} />
            </span>
            {!collapsed && (
              <span className="hidden min-w-0 lg:block">
                <span className="block text-lg leading-tight font-medium">Mizan</span>
                <span className="block truncate text-xs text-muted-foreground">
                  Tax &amp; zakat desk
                </span>
              </span>
            )}
          </Link>
          {!collapsed && (
            <Button
              variant="ghost"
              size="icon"
              className="ml-auto hidden shrink-0 lg:inline-flex"
              aria-label="Collapse sidebar"
              onClick={() => setCollapsed(true)}
            >
              <PanelLeftClose />
            </Button>
          )}
        </div>
        {collapsed && (
          <Button
            variant="ghost"
            size="icon"
            className="mx-auto hidden lg:inline-flex"
            aria-label="Expand sidebar"
            onClick={() => setCollapsed(false)}
          >
            <PanelLeftOpen />
          </Button>
        )}
        <div className="@container">{workspaceSwitcher}</div>
        <BusinessNavigation slug={slug} collapsed={collapsed} />
        {!collapsed && (
          <p className="mt-auto hidden px-3 pb-2 text-sm text-muted-foreground lg:block">
            Role <span className="ml-1 text-foreground capitalize">{role.toLowerCase()}</span>
          </p>
        )}
      </aside>
      <div className="min-w-0">
        <header
          data-report-chrome
          className="panel sticky top-3 z-30 flex min-h-16 items-center gap-2 px-2 sm:px-3"
        >
          <div className="sm:hidden">{mobileWorkspaceSwitcher}</div>
          <div className="sm:hidden">
            <BusinessNavigation slug={slug} mobile />
          </div>
          <BusinessBreadcrumb slug={slug} name={name} />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <ThemeToggle />
            {accountMenu}
          </div>
        </header>
        <main id="business-content" tabIndex={-1} className="scroll-mt-24">
          {children}
        </main>
      </div>
    </div>
  );
}
