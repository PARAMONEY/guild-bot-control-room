import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { searchIndexQuery } from "@/lib/dashboard-queries";

const MAX_RESULTS = 40;

/** Finds any setting of any module by name and opens it. */
export function SettingsSearch({ server }: { server: string | undefined }) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const navigate = useNavigate();
  const index = useQuery({ ...searchIndexQuery, enabled: open });

  const results = useMemo(() => {
    const words = term.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0 || !index.data) return [];
    return index.data
      .filter((entry) => {
        const haystack = `${entry.moduleLabel} ${entry.trail}`.toLowerCase();
        return words.every((word) => haystack.includes(word));
      })
      .slice(0, MAX_RESULTS);
  }, [term, index.data]);

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Search />
        Search settings
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="overflow-hidden p-0">
        <DialogTitle className="sr-only">Search settings</DialogTitle>
        <DialogDescription className="sr-only">Find any setting of any module by name.</DialogDescription>
        {/* Matching is done above, across every module at once. */}
        <Command shouldFilter={false}>
        <CommandInput placeholder="Search every setting, e.g. log channel" value={term} onValueChange={setTerm} />
        <CommandList>
          {term.trim() === "" ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">Type the name of a setting.</p>
          ) : index.isPending ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">Searching…</p>
          ) : (
            <>
              <CommandEmpty>No setting with that name.</CommandEmpty>
              <CommandGroup>
                {results.map((entry) => (
                  <CommandItem
                    key={`${entry.module}:${entry.trail}`}
                    value={`${entry.module}:${entry.trail}`}
                    onSelect={() => {
                      setOpen(false);
                      void navigate({
                        to: "/settings/$module",
                        params: { module: entry.module },
                        search: server ? { server, section: entry.section } : { section: entry.section },
                      });
                    }}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm">{entry.trail}</p>
                      <p className="truncate text-xs text-muted-foreground">{entry.moduleLabel}</p>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
        </CommandList>
        </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
