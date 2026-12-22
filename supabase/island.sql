-- Island-Bereich: Tabellen für Angebote und Anfragen.
-- Einmal im Supabase-Dashboard unter «SQL Editor» ausführen.

create table if not exists public.island_angebote (
  id bigint generated always as identity primary key,
  titel text not null,
  beschreibung text,
  kategorie text,            -- z. B. Hike, Fly, Kombi
  dauer text,                -- z. B. «7 Tage»
  preis text,                -- Freitext, z. B. «ab CHF 2'400»
  bild_url text,
  reihenfolge int not null default 100,
  aktiv boolean not null default true,
  erstellt_am timestamptz not null default now()
);

create table if not exists public.island_anfragen (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null,
  telefon text,
  angebot text,
  personen int,
  zeitraum text,
  nachricht text,
  erstellt_am timestamptz not null default now()
);

alter table public.island_angebote enable row level security;
alter table public.island_anfragen enable row level security;

-- Angebote: alle dürfen lesen. Schreiben ist – wie bei den übrigen Tabellen der Seite – über den öffentlichen Schlüssel offen,
-- weil der Admin-Schutz im Browser läuft. Sobald ein echter Login eingeführt ist, diese Policy auf angemeldete Benutzer beschränken.
drop policy if exists "angebote lesen" on public.island_angebote;
create policy "angebote lesen" on public.island_angebote for select using (true);
drop policy if exists "angebote schreiben" on public.island_angebote;
create policy "angebote schreiben" on public.island_angebote for all using (true) with check (true);

-- Anfragen enthalten persönliche Daten: Besucher dürfen nur eintragen, NICHT lesen.
-- Gelesen werden sie im Supabase-Dashboard (Table Editor) oder per E-Mail-Benachrichtigung.
drop policy if exists "anfragen eintragen" on public.island_anfragen;
create policy "anfragen eintragen" on public.island_anfragen for insert with check (true);
