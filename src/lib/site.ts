// Address the bot sends its data to. Preview hosts sit behind the editor's sign-in,
// so outside a published or custom domain we hand out the stable project address.
const PROJECT_ID = "abc21091-c7b8-4b0e-98cd-77beea04c861";
const STABLE_PREVIEW_ORIGIN = `https://project--${PROJECT_ID}-dev.lovable.app`;

export function botSyncOrigin(): string {
  if (typeof window === "undefined") return STABLE_PREVIEW_ORIGIN;
  const { hostname, origin } = window.location;
  const isPreview =
    hostname === "localhost" ||
    hostname.startsWith("id-preview--") ||
    hostname.endsWith(".lovableproject.com");
  return isPreview ? STABLE_PREVIEW_ORIGIN : origin;
}

export const ADDON_FILE_NAME = "dashboard-sync.js";
