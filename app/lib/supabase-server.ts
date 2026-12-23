import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Datenbankzugriff nur auf dem Server, mit dem Service-Key (umgeht RLS). Der Key steht nur in Vercel, nie im Code.
export function serverClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "https://pcbqmjyfbkcwlmoztkem.supabase.co";
  if (!key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const KEIN_KEY = { ok: false, text: "Der Server ist nicht vollständig eingerichtet (SUPABASE_SERVICE_ROLE_KEY fehlt)." };
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
