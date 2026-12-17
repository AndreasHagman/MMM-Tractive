# MMM-Tractive: design

**Dato:** 2026-12-16 · **Status:** godkjent av brukeren (plan-modus)

## Intensjon
Vise batterinivået til hundens Tractive-tracker på speilet, slik at den blir ladet i tide.
Modulen er generell og kan vise flere Tractive-data. Vår config bruker bare batteri.

## Mål / ikke-mål
- Mål: batteri alltid synlig, farge under terskler og ladeikon når trackeren lader.
- Mål: generell modul der `fields` styrer batteri, lading, strømsparing, sist sett, posisjon,
  kjæledyrnavn og aktivitet.
- Ikke-mål (v1): push-kanal (sanntid), styring av buzzer/LED/live tracking, kart og søvn.
- Anti-mål: å lekke passord eller token i logger, eller å hamre på det uoffisielle API-et.

## Tilnærminger
- **Ren Node mot `graph.tractive.com`** (valgt av brukeren): ingen Python på Pi-en.
- Python-skript med `aiotractive` (forkastet): krever venv/pip og en ekstra prosess.

## API (verifisert mot aiotractive `main`, 2026-12-16)
- Base `https://graph.tractive.com/4/`, header `x-tractive-client: 625e533dc3c3b41c28a669f0`.
- `POST auth/token` `{platform_email, platform_token, grant_type:"tractive"}` → `user_id`,
  `access_token`, `expires_at` (sek). Ny innlogging når det er under 1 t igjen. Etter innlogging sendes
  headerne `x-tractive-user` og `authorization: Bearer`.
- `GET user/{uid}/trackable_objects` → `[{_id}]` · `GET trackable_object/{id}` → `details.name`, `device_id`.
- `GET tracker/{id}` → `charging_state` ("CHARGING"), `state`.
- `GET device_hw_report/{id}/` → `battery_level`, `power_saving_zone_id`, `time`.
- `GET device_pos_report/{id}` → `latlong`, `pos_uncertainty`, `time`.
- `GET https://aps-api.tractive.com/api/1/pet/{id}/health/overview` → `activity.minutesActive/minutesGoal`.

## Beslutninger tatt av Claude
- Bare de endepunktene som trengs for valgte `fields`, kalles. Med `["battery"]` blir det tracker og hw.
- Standard polling er 15 min, minimum 5 min. Ved feil beholdes siste data og «oppdatert HH:MM» vises.
- Ved 401 logges det inn på nytt én gang. Ved 429 venter vi til neste intervall.
- Terskler: rød < 20 %, gul < 40 %.
