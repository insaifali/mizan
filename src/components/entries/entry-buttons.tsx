"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEntrySheet } from "./entry-sheet-provider";

export function AddEntryButton() {
  const openEntry = useEntrySheet();
  return (
    <Button className="rounded-full" onClick={() => openEntry()}>
      <Plus /> Add entry
    </Button>
  );
}
