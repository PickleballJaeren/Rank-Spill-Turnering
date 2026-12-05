# Rank & Play

Turneringsapp for pickleball: individuell kvalifisering, nivåinndeling, gruppespill og sluttspill i to nivåer.
Appen er vanlig HTML, CSS og JavaScript uten byggeverktøy, og ligger på GitHub Pages. Data lagres i Firebase (Firestore).

## Kom i gang

1. **Last opp alle filene** til roten av et nytt GitHub-repo (flat struktur, ingen mapper).
2. **Skru på GitHub Pages:** Settings → Pages → Source: «Deploy from a branch» → `main` / `(root)` → Save.
3. **Lim inn sikkerhetsreglene:** Firebase Console → Firestore Database → Rules → lim inn hele `firestore.rules` → Publish.
   Uten dette svarer databasen «ingen tilgang».
4. **Bytt admin-PIN** i `config.js` (`ADMIN_PIN`). Standard er `1234`.
5. Åpne nettadressen fra GitHub Pages på telefonen og velg «Legg til på Hjem-skjerm».

## Ny versjon

Når du endrer filer: øk `VERSJON` øverst i `sw.js` (f.eks. `rank-og-spill-v2`).
Da får alle som har appen åpen beskjeden «Ny versjon tilgjengelig».

## Testside

`tester.html` kjører testene for turneringsreglene i nettleseren. Den endrer ingenting i databasen.

## Filene

Filnavnene starter med hva slags fil det er:

| Prefiks | Innhold |
| --- | --- |
| `regel-` | Turneringsreglene. Ren logikk uten skjerm og database: kampformat, kampoppsett, rangering, nivåer, lag, gruppespill og sluttspill |
| `data-` | Alt som leser og skriver i Firebase |
| `drift-` | Admin-handlinger som flytter turneringen videre (kobler regler og data) |
| `felles-` | Gjenbrukbare deler: navigasjon, PIN, meldinger, poengvelger, byggeklosser, PWA |
| `skjerm-` | Én fil per skjerm |
| `stil-` | CSS |
| `config.js` | Firebase-nøkkel, PIN og standardverdier |
| `tilstand.js` | Data appen har nå (aktiv turnering, spillere, kamper, lag) |
| `utregning.js` | Tabeller og oversikter regnet ut fra dataene |
| `app.js` | Starter appen |

Reglene står i dokumentet «Rank & Play – regler og spesifikasjon».

## Databasen

```
turneringer/{id}                 navn, dato, fase, innstillinger, aktivRunde, lodd, lagUtkast, sluttspill, resultat
turneringer/{id}/spillere/{id}   navn, status (aktiv/trukket), utenfra
turneringer/{id}/kamper/{id}     fase (kval/gruppe/slutt), runde, bane, lag, status, resultat, forslag
turneringer/{id}/lag/{id}        nivaa, pulje, kode, spillere, gruppe, utenfra
```

Tabeller lagres ikke. De regnes ut fra godkjente kamper, slik at de alltid stemmer.
