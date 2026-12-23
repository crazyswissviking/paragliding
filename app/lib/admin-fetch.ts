import { supabase } from "../supabase";

// Browser: fetch mit dem Login des Admins, für die geschützten API-Routen.
export async function adminFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);
  return fetch(url, { ...init, headers });
}
