"use client";

import Link from "next/link";
import { useTransition } from "react";
import { Building2, Check, ChevronsUpDown, Plus, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { WorkspaceMembership } from "@/lib/business/workspaces";
import { switchWorkspace } from "@/server/business/workspaces";

type Props = {
  hasPersonal: boolean;
  memberships: WorkspaceMembership[];
  activeSlug?: string;
  iconOnly?: boolean;
};

export function WorkspaceSwitcher({ hasPersonal, memberships, activeSlug, iconOnly }: Props) {
  const [pending, startTransition] = useTransition();
  const activeBusiness = memberships.find(({ organisation }) => organisation.slug === activeSlug);
  const activeName = activeBusiness?.organisation.legalName ?? "Personal";
  const Icon = activeBusiness ? Building2 : Scale;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size={iconOnly ? "icon" : "default"}
          className={iconOnly ? "shrink-0" : "w-full min-w-0 justify-start px-2"}
          aria-label={`Switch workspace. Current workspace: ${activeName}`}
          disabled={pending}
        >
          <Icon strokeWidth={1.75} />
          {!iconOnly && (
            <>
              <span className="hidden truncate @min-[9rem]:inline">{activeName}</span>
              <ChevronsUpDown className="ml-auto hidden @min-[9rem]:inline" strokeWidth={1.75} />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64 max-w-[calc(100vw-1.5rem)]">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        {hasPersonal && (
          <DropdownMenuItem
            className="min-h-11"
            onSelect={() => startTransition(() => switchWorkspace(null))}
          >
            <Scale /> Personal{" "}
            {!activeSlug && <Check className="ml-auto" aria-label="Current workspace" />}
          </DropdownMenuItem>
        )}
        {memberships.map(({ organisation, archived }) => (
          <DropdownMenuItem
            key={organisation.slug}
            className="min-h-11"
            onSelect={() => startTransition(() => switchWorkspace(organisation.slug))}
          >
            <Building2 />
            <span className="truncate">
              {organisation.legalName}
              {archived && " (archived)"}
            </span>
            {organisation.slug === activeSlug && (
              <Check className="ml-auto" aria-label="Current workspace" />
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        {!hasPersonal && (
          <DropdownMenuItem asChild className="min-h-11">
            <Link href="/onboarding?add=personal">
              <Plus /> Add personal
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild className="min-h-11">
          <Link href="/onboarding?add=business">
            <Plus /> Add business
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
