-- Phase 4: Datenbank absichern (Zeilenschutz / RLS).
-- ERST AUSFÜHREN, wenn der zugehörige PR live ist und das Login mit dem Supabase-Konto funktioniert!
-- Vorher Login unter /admin/island testen. Rückgängig machen: supabase/rls-rueckgaengig.sql
--
-- Danach gilt:
--   * Jeder (auch ohne Login) darf nur lesen: termine, hikeandfly, blog, kategorien, einstellungen, news,
--     island_angebote, dashboard_einstellungen (wie bisher, Seiten laden weiter normal).
--   * Schreiben darf nur noch ein angemeldetes Konto (dein Admin-Konto).
--   * anmeldungen ist für Nicht-Angemeldete komplett gesperrt (Zugriff nur über die Server-Routen).
--   * island_anfragen: Absenden bleibt für alle möglich, Lesen/Ändern nur angemeldet.
--   * Nicht berührt: messnetz_*, slo, spiele, gruppierungen, ticket_*, startplaetze (andere Apps / eigene Regeln).

begin;

-- ---------- Tabellen, bei denen RLS bisher aus war ----------
alter table public.termine      enable row level security;
alter table public.hikeandfly   enable row level security;
alter table public.blog         enable row level security;
alter table public.kategorien   enable row level security;
alter table public.anmeldungen  enable row level security;
-- einstellungen, news, island_angebote, dashboard_einstellungen, island_anfragen haben RLS schon an.

-- ---------- Alte, offene Regeln entfernen ----------
drop policy if exists "Alles erlaubt"          on public.einstellungen;
drop policy if exists "Alles erlaubt"          on public.news;
drop policy if exists "angebote schreiben"     on public.island_angebote;
drop policy if exists "dashboard einfuegen"    on public.dashboard_einstellungen;
drop policy if exists "dashboard aendern"      on public.dashboard_einstellungen;

-- ---------- Öffentlich lesen (bestehende Lese-Regeln bleiben: einstellungen, news, island_angebote, dashboard_einstellungen) ----------
drop policy if exists "oeffentlich lesen" on public.termine;
create policy "oeffentlich lesen" on public.termine    for select to anon, authenticated using (true);
drop policy if exists "oeffentlich lesen" on public.hikeandfly;
create policy "oeffentlich lesen" on public.hikeandfly for select to anon, authenticated using (true);
drop policy if exists "oeffentlich lesen" on public.blog;
create policy "oeffentlich lesen" on public.blog       for select to anon, authenticated using (true);
drop policy if exists "oeffentlich lesen" on public.kategorien;
create policy "oeffentlich lesen" on public.kategorien for select to anon, authenticated using (true);

-- ---------- Schreiben (und alles) nur für angemeldete Konten ----------
drop policy if exists "admin alles" on public.termine;
create policy "admin alles" on public.termine                for all to authenticated using (true) with check (true);
drop policy if exists "admin alles" on public.hikeandfly;
create policy "admin alles" on public.hikeandfly             for all to authenticated using (true) with check (true);
drop policy if exists "admin alles" on public.blog;
create policy "admin alles" on public.blog                   for all to authenticated using (true) with check (true);
drop policy if exists "admin alles" on public.kategorien;
create policy "admin alles" on public.kategorien             for all to authenticated using (true) with check (true);
drop policy if exists "admin alles" on public.einstellungen;
create policy "admin alles" on public.einstellungen          for all to authenticated using (true) with check (true);
drop policy if exists "admin alles" on public.news;
create policy "admin alles" on public.news                   for all to authenticated using (true) with check (true);
drop policy if exists "admin alles" on public.island_angebote;
create policy "admin alles" on public.island_angebote        for all to authenticated using (true) with check (true);
drop policy if exists "admin alles" on public.dashboard_einstellungen;
create policy "admin alles" on public.dashboard_einstellungen for all to authenticated using (true) with check (true);
drop policy if exists "admin alles" on public.anmeldungen;
create policy "admin alles" on public.anmeldungen            for all to authenticated using (true) with check (true);
drop policy if exists "admin alles" on public.island_anfragen;
create policy "admin alles" on public.island_anfragen        for all to authenticated using (true) with check (true);
-- island_anfragen: Policy "anfragen eintragen" (Absenden für alle) bleibt bestehen.

commit;
