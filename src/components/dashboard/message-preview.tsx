import { Image as ImageIcon } from "lucide-react";
import { Fragment, type ReactNode } from "react";

import type { JsonObject, JsonValue } from "@/lib/settings-schema";

const isObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: JsonValue | undefined) => (typeof value === "string" ? value : "");
const list = (value: JsonValue | undefined) => (Array.isArray(value) ? value.filter(isObject) : []);

/** True for a setting that describes a Discord message the bot sends. */
export function isMessageDesign(value: JsonObject): boolean {
  // A part of a message (a container, a row of buttons) is previewed with its message, not alone.
  if (typeof value["Type"] === "string") return false;
  return list(value["Components"]).some((item) => typeof item["Type"] === "string");
}

/** Bold, inline code and {placeholders} inside one line. */
function inline(line: string): ReactNode[] {
  return line.split(/(\*\*[^*]+\*\*|`[^`]+`|\{[A-Za-z_][\w-]*\})/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={index}>{inline(part.slice(2, -2))}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={index} className="rounded bg-background/70 px-1 font-mono text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^\{[A-Za-z_][\w-]*\}$/.test(part)) {
      return (
        <span key={index} className="rounded bg-primary/20 px-1 text-primary-glow">
          {part.slice(1, -1)}
        </span>
      );
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}

function Markdown({ content }: { content: string }) {
  const blocks: ReactNode[] = [];
  let code: string[] | null = null;
  content.split("\n").forEach((line, index) => {
    if (line.trim().startsWith("```")) {
      if (code === null) {
        code = [];
        const rest = line.trim().slice(3);
        // "```text```" on one line.
        if (rest.endsWith("```")) {
          blocks.push(
            <pre key={index} className="overflow-x-auto rounded bg-background/70 p-2 font-mono text-xs">
              {inline(rest.slice(0, -3))}
            </pre>,
          );
          code = null;
        }
      } else {
        blocks.push(
          <pre key={index} className="overflow-x-auto rounded bg-background/70 p-2 font-mono text-xs">
            {code.join("\n")}
          </pre>,
        );
        code = null;
      }
      return;
    }
    if (code !== null) {
      code.push(line);
      return;
    }
    if (line.startsWith("### ")) blocks.push(<p key={index} className="font-semibold">{inline(line.slice(4))}</p>);
    else if (line.startsWith("## ")) blocks.push(<p key={index} className="text-base font-semibold">{inline(line.slice(3))}</p>);
    else if (line.startsWith("# ")) blocks.push(<p key={index} className="text-lg font-bold">{inline(line.slice(2))}</p>);
    else if (line.startsWith("-# ")) blocks.push(<p key={index} className="text-xs text-muted-foreground">{inline(line.slice(3))}</p>);
    else if (line.startsWith("> ")) blocks.push(<p key={index} className="border-l-2 border-border pl-2">{inline(line.slice(2))}</p>);
    else if (line.trim() === "") blocks.push(<div key={index} className="h-2" />);
    else blocks.push(<p key={index}>{inline(line)}</p>);
  });
  return <div className="min-w-0 space-y-0.5 break-words text-sm leading-relaxed">{blocks}</div>;
}

/** A real picture when the address is fixed, a stand-in when the bot fills it in later. */
function Picture({ url, className }: { url: string; className: string }) {
  if (/^https:\/\//.test(url)) {
    return <img src={url} alt="" loading="lazy" className={`${className} object-cover`} />;
  }
  return (
    <div className={`${className} grid place-items-center bg-background/60 text-muted-foreground`}>
      <ImageIcon className="size-5" />
    </div>
  );
}

function mediaUrl(value: JsonValue | undefined): string {
  return isObject(value) ? text(isObject(value["Media"]) ? value["Media"]["Url"] : undefined) : "";
}

function Component({ value }: { value: JsonObject }) {
  const type = text(value["Type"]);
  if (type === "container") {
    const accent = text(value["AccentColor"]);
    return (
      <div
        className="space-y-2 rounded-md border border-border bg-muted/60 p-3"
        style={/^#[0-9a-fA-F]{6}$/.test(accent) ? { borderLeft: `4px solid ${accent}` } : undefined}
      >
        <Components items={value["Components"]} />
      </div>
    );
  }
  if (type === "text_display") return <Markdown content={text(value["Content"])} />;
  if (type === "section") {
    const content = isObject(value["Text"]) ? text(value["Text"]["Content"]) : "";
    const accessory = isObject(value["Accessory"]) ? value["Accessory"] : null;
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <div className="min-w-0 space-y-1">
          {content ? <Markdown content={content} /> : null}
          <Components items={value["Components"]} />
        </div>
        {accessory && text(accessory["Type"]) === "thumbnail" ? (
          <Picture url={mediaUrl(accessory)} className="size-16 shrink-0 rounded-md" />
        ) : accessory ? (
          <div className="shrink-0 self-start">
            <Component value={accessory} />
          </div>
        ) : null}
      </div>
    );
  }
  if (type === "separator") {
    return value["Divider"] === false ? <div className="h-1" /> : <hr className="border-border" />;
  }
  if (type === "media_gallery") {
    const items = list(value["Items"]);
    return (
      <div className={items.length > 1 ? "grid grid-cols-2 gap-1" : ""}>
        {items.map((item, index) => (
          <Picture key={index} url={mediaUrl(item)} className="h-28 w-full rounded-md" />
        ))}
      </div>
    );
  }
  if (type === "action_row") {
    return (
      <div className="flex flex-wrap gap-2">
        <Components items={value["Components"]} />
      </div>
    );
  }
  if (type === "button") {
    const label = [text(value["Emoji"]), text(value["Label"])].filter(Boolean).join(" ");
    return (
      <span className="inline-flex max-w-full items-center rounded-md bg-secondary px-3 py-1.5 text-sm font-medium">
        <span className="truncate">{label || "Button"}</span>
      </span>
    );
  }
  return null;
}

function Components({ items }: { items: JsonValue | undefined }) {
  return (
    <>
      {list(items).map((item, index) => (
        <Component key={index} value={item} />
      ))}
    </>
  );
}

/** Roughly how a message design looks in Discord. Words in blue are filled in by the bot. */
export function MessagePreview({ value }: { value: JsonObject }) {
  return (
    <div className="my-2 rounded-lg border border-dashed border-border p-3">
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">Preview</p>
      <div className="space-y-2">
        <Components items={value["Components"]} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Words in blue are filled in by your bot when it sends the message.</p>
    </div>
  );
}
