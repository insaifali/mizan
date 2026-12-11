"use client";

import {
  createContext,
  useContext,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { EntryCategory, EntryRow } from "@/lib/entries";
import { EntryForm } from "./entry-form";

const EntrySheetContext = createContext<((entry?: EntryRow) => void) | null>(null);

export function useEntrySheet() {
  const open = useContext(EntrySheetContext);
  if (!open) throw new Error("EntrySheetProvider is missing.");
  return open;
}

const mobileQuery = "(max-width: 639px)";
function subscribe(onChange: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function EntrySheetProvider({
  accountId,
  categories,
  currency,
  children,
}: Readonly<{
  accountId: string;
  categories: EntryCategory[];
  currency: string;
  children: ReactNode;
}>) {
  const [entry, setEntry] = useState<EntryRow | undefined>();
  const [open, setOpen] = useState(false);
  const [formVersion, setFormVersion] = useState(0);
  const trigger = useRef<HTMLElement | null>(null);
  const mobile = useSyncExternalStore(
    subscribe,
    () => matchMedia(mobileQuery).matches,
    () => false,
  );

  function openSheet(row?: EntryRow) {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setEntry(row);
    setFormVersion((version) => version + 1);
    setOpen(true);
  }

  return (
    <EntrySheetContext.Provider value={openSheet}>
      {children}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side={mobile ? "bottom" : "right"}
          className="max-h-[92dvh] gap-0 overflow-y-auto rounded-t-card border-border bg-background data-[state=closed]:duration-150 data-[state=open]:duration-200 sm:max-h-dvh sm:max-w-md sm:rounded-none"
          onCloseAutoFocus={(event) => {
            if (trigger.current?.isConnected) {
              event.preventDefault();
              trigger.current.focus();
            }
          }}
        >
          <SheetHeader className="border-b px-5 py-5 pr-16">
            <SheetTitle className="text-xl font-medium">
              {entry ? "Edit entry" : "New entry"}
            </SheetTitle>
            <SheetDescription>
              {entry
                ? "Update the details for this entry."
                : "Record an income or expense in your account."}
            </SheetDescription>
          </SheetHeader>
          <EntryForm
            key={formVersion}
            entry={entry}
            categories={categories}
            accountId={accountId}
            currency={currency}
            onDone={() => setOpen(false)}
          />
        </SheetContent>
      </Sheet>
    </EntrySheetContext.Provider>
  );
}
