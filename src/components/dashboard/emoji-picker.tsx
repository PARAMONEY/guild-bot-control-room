import { Smile } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { searchEmojis } from "@/lib/emoji-list";

/** A button that opens a searchable grid of standard emojis. */
export function EmojiPicker({
  label = "Add emoji",
  chosen,
  onPick,
}: {
  label?: string;
  /** Shown on the button instead of the smiley. */
  chosen?: string;
  onPick: (emoji: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const groups = searchEmojis(search);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="shrink-0">
          {chosen ? <span className="text-base leading-none">{chosen}</span> : <Smile />}
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-0">
        <div className="border-b border-border p-2">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search, e.g. rules, music, tickets"
            aria-label="Search emojis"
          />
        </div>
        {/* Inside a dialog the page's scroll lock would swallow these; keep them for the list. */}
        <div
          className="max-h-72 overflow-y-auto overscroll-contain p-2"
          onWheel={(event) => event.stopPropagation()}
          onTouchMove={(event) => event.stopPropagation()}
        >
          {groups.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-muted-foreground">
              Nothing found. You can also paste any standard emoji straight into the name.
            </p>
          ) : (
            groups.map((group) => (
              <div key={group.label} className="mb-2 last:mb-0">
                <p className="px-1 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{group.label}</p>
                <div className="grid grid-cols-8 gap-0.5">
                  {group.emojis.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      aria-label={`Emoji ${emoji}`}
                      className="grid aspect-square place-items-center rounded-md text-xl leading-none hover:bg-accent focus-visible:bg-accent focus-visible:outline-hidden"
                      onClick={() => {
                        onPick(emoji);
                        setOpen(false);
                        setSearch("");
                      }}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
