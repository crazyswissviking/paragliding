import { supabase } from "../supabase";

// Server: prüft, ob die Anfrage ein gültiges Supabase-Login (Access-Token) des Admins mitbringt.
// Die öffentliche Registrierung in Supabase ist ausgeschaltet, also gibt es nur das Admin-Konto.
export async function istAdmin(request: Request): Promise<boolean> {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return false;
  const { data, error } = await supabase.auth.getUser(token);
  return !error && Boolean(data.user) && !data.user?.is_anonymous;
}
