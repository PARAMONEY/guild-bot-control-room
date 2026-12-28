import { hashToken } from "./token";

const MAX_BODY_BYTES = 3_000_000;

/**
 * Verifies the connection key the bot add-on sends and reads its JSON body.
 * Returns a ready error response when the caller is not the bot.
 */
export async function authenticateBot(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token.startsWith("dsk_") || token.length > 200) {
    return { error: Response.json({ error: "Missing or invalid connection key" }, { status: 401 }) };
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const connection = await supabaseAdmin
    .from("bot_connections")
    .select("id")
    .eq("token_hash", await hashToken(token))
    .maybeSingle();
  if (connection.error) return { error: Response.json({ error: "Server error" }, { status: 500 }) };
  if (!connection.data) {
    return { error: Response.json({ error: "Unknown connection key" }, { status: 401 }) };
  }

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return { error: Response.json({ error: "Payload too large" }, { status: 413 }) };
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { error: Response.json({ error: "Body must be JSON" }, { status: 400 }) };
  }
  return { supabaseAdmin, connectionId: connection.data.id, body };
}
