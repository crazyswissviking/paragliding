-- Phase 2 der Datenbank-Absicherung: zufälliger Abmelde-Code pro Anmeldung.
-- Vor dem Deploy des zugehörigen PR im Supabase SQL Editor ausführen. Ändert keine bestehenden Daten.
-- Danach zeigt «select count(*), count(distinct abmelde_code) from anmeldungen;» zwei gleiche Zahlen.

alter table public.anmeldungen
  add column if not exists abmelde_code uuid not null default gen_random_uuid();

create unique index if not exists anmeldungen_abmelde_code_key
  on public.anmeldungen (abmelde_code);
