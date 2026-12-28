import { ChevronRight, Copy, Plus, Trash2, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { JsonObject, JsonValue } from "@/lib/settings-schema";
import { humanize, pickerKind } from "@/lib/settings-tools";
import { cn } from "@/lib/utils";

import { IdPicker, isDiscordId, isUnsetId, useDirectory } from "./id-picker";
import { MessagePreview, isMessageDesign } from "./message-preview";

const isObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isPrimitive = (value: JsonValue) => value === null || typeof value !== "object";

type Change = (value: JsonValue) => void;

function Row({ label, children, stacked }: { label: string; children: ReactNode; stacked?: boolean }) {
  return (
    <div
      className={cn(
        "py-2.5",
        stacked ? "space-y-1.5" : "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]",
      )}
    >
      <span className="min-w-0 break-words text-sm text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

/** Offers the server's channels or roles for a setting that holds their IDs. */
function usePicker(label: string, values: string[]): "channel" | "role" | null {
  const directory = useDirectory();
  const kind = pickerKind(label);
  if (!kind || (kind === "role" ? directory.roles : directory.channels).length === 0) return null;
  return values.every((value) => isDiscordId(value) || isUnsetId(value)) ? kind : null;
}

function TextField({ label, value, onChange }: { label: string; value: string | null; onChange: Change }) {
  const text = value ?? "";
  const picker = usePicker(label, [text]);
  if (picker) {
    return (
      <Row label={label} stacked>
        <IdPicker label={label} kind={picker} values={[text]} multiple={false} onChange={(next) => onChange(next[0] ?? "")} />
      </Row>
    );
  }
  const long = text.includes("\n") || text.length > 60;
  const isColor = /^#[0-9a-fA-F]{6}$/.test(text);
  return (
    <Row label={label} stacked>
      {long ? (
        <Textarea
          aria-label={label}
          value={text}
          rows={Math.min(12, Math.max(3, text.split("\n").length + 1))}
          onChange={(e) => onChange(e.target.value)}
          className="font-mono text-xs"
        />
      ) : (
        <div className="flex items-center gap-2">
          {isColor ? (
            <input
              type="color"
              aria-label={`${label} colour`}
              value={text}
              onChange={(e) => onChange(e.target.value)}
              className="size-9 shrink-0 cursor-pointer rounded-md border border-input bg-transparent p-1"
            />
          ) : null}
          <Input
            aria-label={label}
            value={text}
            placeholder={value === null ? "Not set" : ""}
            onChange={(e) => onChange(value === null && e.target.value === "" ? null : e.target.value)}
          />
        </div>
      )}
    </Row>
  );
}

function ListField({ label, value, onChange }: { label: string; value: JsonValue[]; onChange: Change }) {
  const [draft, setDraft] = useState("");
  const strings = value.every((item) => typeof item === "string");
  const picker = usePicker(label, strings ? value.map(String) : ["?"]);
  const numeric = value.length > 0 && value.every((item) => typeof item === "number");
  // The bot's files use [""] to mean "empty list"; hide that placeholder.
  const items = value.filter((item) => item !== "" && item !== null);
  const add = () => {
    const text = draft.trim();
    if (!text) return;
    onChange([...items, numeric && !Number.isNaN(Number(text)) ? Number(text) : text]);
    setDraft("");
  };
  if (picker) {
    return (
      <Row label={label} stacked>
        <IdPicker label={label} kind={picker} values={value.map(String)} multiple onChange={onChange} />
      </Row>
    );
  }
  return (
    <Row label={label} stacked>
      {items.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {items.map((item, index) => (
            <span
              key={`${String(item)}-${index}`}
              className="inline-flex max-w-full items-center gap-1 rounded-md bg-muted py-1 pl-2 pr-1 font-mono text-xs"
            >
              <span className="truncate">{String(item)}</span>
              <button
                type="button"
                aria-label={`Remove ${String(item)}`}
                onClick={() => onChange(items.filter((_, i) => i !== index))}
                className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <div className="flex gap-2">
        <Input
          aria-label={`Add to ${label}`}
          value={draft}
          placeholder="Add a value"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button type="button" variant="outline" size="icon" aria-label={`Add to ${label}`} onClick={add}>
          <Plus />
        </Button>
      </div>
    </Row>
  );
}

function Section({
  title,
  hint,
  defaultOpen,
  actions,
  children,
}: {
  title: string;
  hint?: string;
  defaultOpen?: boolean;
  actions?: ReactNode;
  children: () => ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  return (
    <div className="rounded-lg border border-border bg-background/40">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 pr-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 items-center gap-2 px-3 py-2.5 text-left"
        >
          <ChevronRight className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} />
          <span className="truncate text-sm font-medium">{title}</span>
          {hint ? <span className="shrink-0 text-xs text-muted-foreground">{hint}</span> : null}
        </button>
        {actions}
      </div>
      {/* Rendered only while open, so very large modules stay fast. */}
      {open ? <div className="border-t border-border px-3 py-1">{children()}</div> : null}
    </div>
  );
}

function itemTitle(item: JsonValue, index: number): string {
  if (isObject(item)) {
    for (const key of ["Name", "Label", "Title", "Type", "Id", "ID", "Command"]) {
      const value = item[key];
      if (typeof value === "string" && value) return `${index + 1}. ${value}`;
    }
  }
  return `Item ${index + 1}`;
}

function ObjectListField({
  label,
  value,
  template,
  onChange,
}: {
  label: string;
  value: JsonValue[];
  template: JsonValue | undefined;
  onChange: Change;
}) {
  const source = value.at(-1) ?? template;
  return (
    <div className="py-2">
      <Section title={label} hint={`${value.length} ${value.length === 1 ? "item" : "items"}`}>
        {() => (
          <div className="space-y-2 py-2">
            {value.map((item, index) => (
              <Section
                key={index}
                title={itemTitle(item, index)}
                actions={
                  <div className="flex shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Duplicate ${itemTitle(item, index)}`}
                      onClick={() => onChange([...value.slice(0, index + 1), structuredClone(item), ...value.slice(index + 1)])}
                    >
                      <Copy />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${itemTitle(item, index)}`}
                      onClick={() => onChange(value.filter((_, i) => i !== index))}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                }
              >
                {() => (
                  <Field
                    label=""
                    value={item}
                    template={undefined}
                    bare
                    onChange={(next) => onChange(value.map((old, i) => (i === index ? next : old)))}
                  />
                )}
              </Section>
            ))}
            {source !== undefined ? (
              <Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, structuredClone(source)])}>
                <Plus />
                Add item
              </Button>
            ) : null}
          </div>
        )}
      </Section>
    </div>
  );
}

function ObjectFields({ value, template, onChange }: { value: JsonObject; template: JsonObject | undefined; onChange: Change }) {
  return (
    <div className="divide-y divide-border/60">
      {isMessageDesign(value) ? <MessagePreview value={value} /> : null}
      {Object.entries(value).map(([key, child]) => (
        <Field
          key={key}
          label={humanize(key)}
          value={child}
          template={template?.[key]}
          onChange={(next) => onChange({ ...value, [key]: next })}
        />
      ))}
    </div>
  );
}

function Field({
  label,
  value,
  template,
  bare,
  onChange,
}: {
  label: string;
  value: JsonValue;
  /** The same setting in the bot's standard settings, used as a pattern for new list items. */
  template: JsonValue | undefined;
  /** Render an object's fields directly, without its own collapsible header. */
  bare?: boolean;
  onChange: Change;
}) {
  if (typeof value === "boolean") {
    return (
      <Row label={label}>
        <Switch aria-label={label} checked={value} onCheckedChange={onChange} className="justify-self-end sm:justify-self-start" />
      </Row>
    );
  }
  if (typeof value === "number") {
    return (
      <Row label={label} stacked>
        <Input
          aria-label={label}
          type="number"
          value={Number.isFinite(value) ? value : 0}
          onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))}
        />
      </Row>
    );
  }
  if (value === null || typeof value === "string") {
    return <TextField label={label} value={value} onChange={onChange} />;
  }
  if (Array.isArray(value)) {
    const pattern = Array.isArray(template) ? template[0] : undefined;
    if (value.every(isPrimitive) && (value.length > 0 || pattern === undefined || isPrimitive(pattern))) {
      return <ListField label={label} value={value} onChange={onChange} />;
    }
    return <ObjectListField label={label} value={value} template={pattern} onChange={onChange} />;
  }
  const fields = <ObjectFields value={value} template={isObject(template) ? template : undefined} onChange={onChange} />;
  if (bare) return fields;
  return (
    <div className="py-2">
      <Section title={label}>{() => fields}</Section>
    </div>
  );
}

/** A form for any module's settings, built from the shape of the settings themselves. */
export function SettingsEditor({
  value,
  defaults,
  openSection,
  onChange,
}: {
  value: JsonObject;
  defaults: JsonObject;
  /** A section to show already opened, e.g. when arriving from the search. */
  openSection?: string | undefined;
  onChange: (next: JsonObject) => void;
}) {
  return (
    <div className="space-y-3">
      {Object.entries(value).map(([key, child]) => {
        const update: Change = (next) => onChange({ ...value, [key]: next });
        return isObject(child) ? (
          <Section key={key} title={humanize(key)} defaultOpen={key === openSection}>
            {() => <ObjectFields value={child} template={isObject(defaults[key]) ? defaults[key] : undefined} onChange={update} />}
          </Section>
        ) : (
          <div key={key} className="rounded-lg border border-border bg-background/40 px-3">
            <Field label={humanize(key)} value={child} template={defaults[key]} onChange={update} />
          </div>
        );
      })}
    </div>
  );
}
