import { Check, ChevronsUpDown, Hash, Shield, X } from "lucide-react";
import { createContext, useContext, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ChannelInfo, RoleInfo } from "@/lib/sync-schema";

export interface ServerDirectory {
  channels: ChannelInfo[];
  roles: RoleInfo[];
}

const EMPTY: ServerDirectory = { channels: [], roles: [] };
const DirectoryContext = createContext<ServerDirectory>(EMPTY);
export const DirectoryProvider = DirectoryContext.Provider;
export const useDirectory = () => useContext(DirectoryContext);

/** Real Discord IDs; the bot's files use words like CHANNEL_ID where nothing is set. */
export const isDiscordId = (value: string) => /^\d{15,22}$/.test(value);
export const isUnsetId = (value: string) => value === "" || /^[A-Z][A-Z_]*_ID$/.test(value);

interface Option {
  id: string;
  name: string;
  color: string | null;
}

export function IdPicker({
  label,
  kind,
  values,
  multiple,
  onChange,
}: {
  label: string;
  kind: "channel" | "role";
  values: string[];
  multiple: boolean;
  onChange: (values: string[]) => void;
}) {
  const directory = useDirectory();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const wantsCategory = /categor/i.test(label);
  const options: Option[] =
    kind === "role"
      ? directory.roles.map((role) => ({ id: role.id, name: role.name, color: role.color }))
      : directory.channels
          .filter((channel) => (channel.kind === "category") === wantsCategory)
          .map((channel) => ({ id: channel.id, name: channel.name, color: null }));
  const Icon = kind === "role" ? Shield : Hash;
  const chosen = values.filter((value) => !isUnsetId(value));
  const nameOf = (id: string) => options.find((option) => option.id === id)?.name ?? id;
  const typedId = isDiscordId(search.trim()) && !options.some((option) => option.id === search.trim()) ? search.trim() : null;

  const toggle = (id: string) => {
    if (!multiple) {
      onChange(chosen.includes(id) ? [] : [id]);
      setOpen(false);
    } else {
      onChange(chosen.includes(id) ? chosen.filter((value) => value !== id) : [...chosen, id]);
    }
    setSearch("");
  };

  return (
    <div className="space-y-1.5">
      {chosen.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {chosen.map((id) => (
            <span key={id} className="inline-flex max-w-full items-center gap-1 rounded-md bg-muted py-1 pl-2 pr-1 text-xs">
              <Icon className="size-3 shrink-0 text-muted-foreground" />
              <span className="truncate">{nameOf(id)}</span>
              <button
                type="button"
                aria-label={`Remove ${nameOf(id)}`}
                onClick={() => onChange(chosen.filter((value) => value !== id))}
                className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" role="combobox" aria-expanded={open} aria-label={`Choose ${label}`} className="w-full justify-between font-normal text-muted-foreground">
            {kind === "role" ? "Choose a role" : wantsCategory ? "Choose a category" : "Choose a channel"}
            <ChevronsUpDown className="size-4 shrink-0 opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-0">
          <Command>
            <CommandInput placeholder="Search by name, or paste an ID" value={search} onValueChange={setSearch} />
            <CommandList>
              <CommandEmpty>Nothing found.</CommandEmpty>
              {typedId ? (
                <CommandGroup>
                  <CommandItem value={typedId} onSelect={() => toggle(typedId)}>
                    Use ID {typedId}
                  </CommandItem>
                </CommandGroup>
              ) : null}
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem key={option.id} value={`${option.name} ${option.id}`} onSelect={() => toggle(option.id)}>
                    <Icon className="size-4 shrink-0" style={option.color ? { color: option.color } : undefined} />
                    <span className="truncate">{option.name}</span>
                    {chosen.includes(option.id) ? <Check className="ml-auto size-4 shrink-0" /> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
