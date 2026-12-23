-- Notausgang für supabase/rls-absichern.sql: stellt den früheren, offenen Zustand wieder her.
-- Nur verwenden, wenn nach dem Absichern etwas nicht mehr funktioniert und eine schnelle Lösung nötig ist.
-- Danach sind die Tabellen wieder für jeden mit dem öffentlichen Schlüssel beschreibbar.

begin;

alter table public.termine     disable row level security;
alter table public.hikeandfly  disable row level security;
alter table public.blog        disable row level security;
alter table public.kategorien  disable row level security;
alter table public.anmeldungen disable row level security;

drop policy if exists "admin alles" on public.einstellungen;
drop policy if exists "admin alles" on public.news;
drop policy if exists "admin alles" on public.island_angebote;
drop policy if exists "admin alles" on public.dashboard_einstellungen;
drop policy if exists "admin alles" on public.island_anfragen;

drop policy if exists "Alles erlaubt"       on public.einstellungen;
create policy "Alles erlaubt"       on public.einstellungen for all to public using (true);
drop policy if exists "Alles erlaubt"       on public.news;
create policy "Alles erlaubt"       on public.news for all to public using (true);
drop policy if exists "angebote schreiben"  on public.island_angebote;
create policy "angebote schreiben"  on public.island_angebote for all to public using (true);
drop policy if exists "dashboard einfuegen" on public.dashboard_einstellungen;
create policy "dashboard einfuegen" on public.dashboard_einstellungen for insert to public with check (true);
drop policy if exists "dashboard aendern"   on public.dashboard_einstellungen;
create policy "dashboard aendern"   on public.dashboard_einstellungen for update to public using (true);

commit;
