<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Architecture

- The Discord bot runs on the user's own host; the dashboard never talks to Discord or the bot's MongoDB. The bot add-on (`public/dashboard-sync.js`) pushes snapshots to `/api/public/bot/sync` and pulls owner changes from `/api/public/bot/settings`. Why: the bot's database is not reachable from the hosted app.
- Bot customization is global (not per server) and stored in `bot_settings`, `module_settings` and `brand_images`; a database trigger bumps `bot_settings.revision` on every change and the add-on re-fetches only when it differs. The bot's answers go to `apply_reports`, which must never bump the revision. Why: cheap polling without a feedback loop.
- Module settings are whole documents in the bot's own YAML shape; the add-on validates them with the bot's `normalizeModuleDocument` and serves them through the bot's add-on configuration provider. The dashboard never judges validity itself. Why: one source of truth for what the bot accepts.
- `module_defaults` and `command_catalog` hold the bot's standard settings and commands so every page works before the bot connects; the live bot overwrites them on sync.
- The add-on is tested against the user's bot source, not copied from the vendor's own dashboard add-on. Why: that add-on is separately licensed.
- The add-on and the dashboard share payload contracts in `src/lib/sync-schema.ts` and `src/lib/settings-schema.ts`; change both sides together. Why: the route rejects payloads that don't match.
- The sync route authenticates with a connection key stored only as a SHA-256 hash in `bot_connections`. Why: a leaked database row must not expose a usable key.
- Dashboard pages live under `src/routes/_authenticated/` (client-rendered, session in the browser) and read through `useDashboard()`. Access has three levels in `user_roles` (owner, editor, viewer; helpers in `src/lib/access.ts`, database functions `can_view`/`can_edit`): every server function calls `requireAccess` and the database policies enforce the same split. Why: the page hiding a button is not protection.
- Invited people are stored by email in `team_invites` and get their role through database functions (`grant_team_access`, `claim_team_access`), never by writing `user_roles` from app code. Why: only those functions can match an email to an account safely.
- Per-server statistics, channels and roles arrive in the sync payload and live on `server_snapshots`; counts over `command_events` are done in the database (`command_usage`). Why: the event table grows without limit.
- Dark-only theme: colour tokens are defined once for `:root, .dark` in `src/styles.css`.
- Anything the dashboard wants the bot to do in Discord (posting panels, changing emojis, blocking pictures) is a row in `bot_actions`, with its details in `payload`, which is emptied once the bot answers; the add-on claims waiting rows on its settings poll, runs them through the bot's own module managers and reports the outcome. Only add-on versions that send `actions: true` are handed rows. Why: the dashboard cannot reach Discord, and older add-ons would swallow requests.
- Large things the bot produces (blocked-picture galleries, card previews) go to their own routes (`/api/public/bot/gallery`, `/preview`) and tables, never the sync payload. Why: too large for every sync.
- Welcome and leave cards are the `Canvas` object in the `welcomeLeave` document, starting designs mirrored in `src/lib/welcome-cards.ts`; only the bot draws them. Why: a second renderer would drift.
