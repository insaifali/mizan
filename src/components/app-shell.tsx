"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Bell,
  BookOpen,
  ChevronRight,
  FileText,
  HandCoins,
  House,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Scale,
  Search,
  Settings,
  Wallet,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Toaster } from "@/components/ui/sonner";
import { useEntrySheet } from "@/components/entries/entry-sheet-provider";
import { cn } from "@/lib/utils";
import { TAX_PROFILES_PATH } from "@/lib/tax-profiles";

const navigation = [
  { label: "Dashboard", href: "/dashboard", icon: House },
  { label: "Entries", href: "/entries", icon: List },
  { label: "Tax", href: "/tax", icon: Scale },
  { label: "Zakat", href: "/zakat", icon: HandCoins },
  { label: "Wealth", href: "/wealth", icon: Wallet },
  { label: "Reports", href: "/reports", icon: FileText },
  { label: "Settings", href: "/settings", icon: Settings },
  { label: "Help", href: "/help", icon: BookOpen },
];

export function AppShell({
  accountName,
  accountMenu,
  children,
}: Readonly<{ accountName: string; accountMenu: ReactNode; children: ReactNode }>) {
  const pathname = usePathname();
  const openEntry = useEntrySheet();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const section = navigation.find(
    ({ href }) => pathname === href || pathname.startsWith(href + "/"),
  );
  const sidebarLabel = cn("hidden min-w-0", !collapsed && "lg:block");

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  function showEntries() {
    const query = search.trim();
    setSearchOpen(false);
    setSearch("");
    router.push(query ? `/entries?search=${encodeURIComponent(query)}` : "/entries");
  }

  function navItem(item: (typeof navigation)[number], mobile = false) {
    const Icon = item.icon;
    const active = section?.href === item.href;
    const classes = cn(
      "flex min-h-11 items-center rounded-full transition-colors",
      mobile
        ? "min-w-11 flex-1 flex-col justify-center gap-0.5 px-1 text-[10px]"
        : cn("justify-center gap-3 px-3 text-sm font-medium", !collapsed && "lg:justify-start"),
      active
        ? "bg-primary text-primary-foreground"
        : "text-muted-foreground hover:bg-panel-raised hover:text-foreground",
    );
    const content = (
      <>
        <Icon size={18} strokeWidth={1.75} className="shrink-0" />
        <span className={mobile ? "" : sidebarLabel}>{item.label}</span>
      </>
    );
    const props = { className: classes, "aria-label": item.label, title: item.label };
    return (
      <div key={item.href} className={cn(mobile && "flex flex-1")}>
        <Link href={item.href} aria-current={active ? "page" : undefined} {...props}>
          {content}
        </Link>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "app-frame mx-auto grid min-h-dvh max-w-[1600px] items-start gap-3 rounded-none p-3 pb-24 sm:m-3 sm:min-h-[calc(100dvh-1.5rem)] sm:grid-cols-[68px_minmax(0,1fr)] sm:rounded-frame sm:pb-3 2xl:mx-auto",
        !collapsed && "lg:grid-cols-[232px_minmax(0,1fr)]",
      )}
    >
      <a
        href="#app-content"
        data-report-chrome
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:font-medium focus:text-primary-foreground"
      >
        Skip to main content
      </a>
      <aside
        data-report-chrome
        className="panel sticky top-3 hidden h-[calc(100dvh-3rem)] flex-col gap-5 overflow-y-auto p-2 sm:flex"
      >
        <div className="flex items-center justify-center gap-2 p-1">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-gold text-gold-foreground">
              <Scale size={20} strokeWidth={1.75} />
            </span>
            <span className={cn("sr-only", !collapsed && "lg:hidden")}>Mizan dashboard</span>
            <span className={sidebarLabel}>
              <span className="block text-lg leading-tight font-medium">Mizan</span>
              <span className="block truncate text-xs text-muted-foreground">
                Tax &amp; zakat desk
              </span>
            </span>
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

        <nav aria-label="Main navigation" className="grid gap-1">
          {navigation.slice(0, -2).map((item) => navItem(item))}
          <div className="mx-2 my-2 border-t" />
          {navigation.slice(-2).map((item) => navItem(item))}
        </nav>

        <div className="mt-auto flex items-center gap-2 rounded-lg border bg-panel-raised p-1">
          {accountMenu}
          <div className={sidebarLabel}>
            <p className="truncate text-sm font-medium">{accountName}</p>
            <p className="truncate text-xs text-muted-foreground">Personal account</p>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header
          data-report-chrome
          className="panel sticky top-3 z-30 flex min-h-16 items-center gap-2 px-2 sm:px-3"
        >
          <Link
            href="/dashboard"
            aria-label="Mizan dashboard"
            className="grid size-11 shrink-0 place-items-center rounded-lg bg-gold text-gold-foreground sm:hidden"
          >
            <Scale size={18} strokeWidth={1.75} />
          </Link>
          <div className="ml-1 flex min-w-0 items-center gap-2 text-sm">
            <span className="hidden text-muted-foreground sm:inline">Mizan</span>
            <ChevronRight size={14} className="hidden text-muted-foreground sm:block" />
            <span className="truncate font-medium">
              {pathname.startsWith(TAX_PROFILES_PATH)
                ? "Tax profiles"
                : (section?.label ?? "Mizan")}
            </span>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            <Button
              variant="outline"
              className="size-11 rounded-full bg-panel-raised sm:w-auto lg:w-64 lg:justify-start"
              aria-keyshortcuts="Meta+K Control+K"
              onClick={() => setSearchOpen(true)}
            >
              <Search />
              <span className="sr-only text-muted-foreground lg:not-sr-only">Search entries</span>
              <kbd
                aria-hidden="true"
                className="ml-auto hidden rounded border px-1.5 text-xs text-muted-foreground lg:inline"
              >
                ⌘K
              </kbd>
            </Button>
            <Button className="hidden rounded-full sm:inline-flex" onClick={() => openEntry()}>
              <Plus /> New
            </Button>
            <Button
              asChild
              variant="outline"
              size="icon"
              className="rounded-full bg-panel-raised sm:hidden"
            >
              <Link
                href="/help"
                aria-label="Help"
                aria-current={pathname === "/help" ? "page" : undefined}
              >
                <BookOpen />
              </Link>
            </Button>
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Notifications"
                  className="relative rounded-full bg-panel-raised"
                >
                  <Bell />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>Notifications</DropdownMenuLabel>
                <p className="px-2 py-2 text-sm text-muted-foreground">
                  <Link
                    className="inline-flex min-h-11 items-center underline underline-offset-4"
                    href="/zakat"
                  >
                    View hawl and payment status
                  </Link>
                </p>
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="shrink-0 sm:hidden">{accountMenu}</div>
          </div>
        </header>
        <main id="app-content" tabIndex={-1} className="scroll-mt-24">
          {children}
        </main>
      </div>

      <nav
        data-report-chrome
        aria-label="Mobile navigation"
        className="panel fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-sm items-center gap-1 rounded-full p-1.5 sm:hidden"
      >
        {navigation.slice(0, 2).map((item) => navItem(item, true))}
        <Button
          size="icon"
          className="size-12 rounded-full"
          aria-label="Add entry"
          onClick={() => openEntry()}
        >
          <Plus />
        </Button>
        {navigation.slice(2, 4).map((item) => navItem(item, true))}
      </nav>

      <CommandDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        title="Search entries"
        description="Search your entries by category or note."
        shouldFilter={false}
      >
        <CommandInput
          placeholder="Search entries…"
          value={search}
          onValueChange={setSearch}
          maxLength={200}
        />
        <CommandList>
          <CommandGroup heading="Entries">
            <CommandItem value={search || "View all entries"} onSelect={showEntries}>
              <Search /> {search.trim() ? `Search for “${search.trim()}”` : "View all entries"}
            </CommandItem>
          </CommandGroup>
          {!search.trim() && (
            <CommandGroup heading="Go to">
              <CommandItem
                onSelect={() => {
                  setSearchOpen(false);
                  router.push("/wealth");
                }}
              >
                <Wallet /> Wealth
              </CommandItem>
              <CommandItem
                onSelect={() => {
                  setSearchOpen(false);
                  router.push(TAX_PROFILES_PATH);
                }}
              >
                <Settings /> Tax profiles
              </CommandItem>
              <CommandItem
                onSelect={() => {
                  setSearchOpen(false);
                  router.push("/reports");
                }}
              >
                <FileText /> Reports
              </CommandItem>
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>
      <Toaster position="top-right" />
    </div>
  );
}
