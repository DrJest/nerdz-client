# NERDZ client

Un client alternativo per [NERDZ](https://www.nerdz.eu), in Angular, che usa
l'[API](https://github.com/nerdzeu/nerdz-api) ufficiale. Tre temi, presi da nerdz-template-metro,
-xp e -glass: **Metro**, **XP** e **Glass**, da scegliere in *Impostazioni → Aspetto*.

Non è un progetto ufficiale di NERDZ.

## Le applicazioni registrate

L'accesso è quello di NERDZ (OAuth2 con PKCE): la password si scrive solo sul sito ufficiale.
Un'applicazione di NERDZ ha un solo redirect URI, quindi ce n'è una per indirizzo, di tipo
**public**. Gli id non sono segreti e stanno in `public/config.json`:

| Applicazione | Id | Redirect URI |
| --- | --- | --- |
| NERDZ client | 19 | `https://nerdz.drjest.dev/callback` |
| NERDZ client (dev) | 20 | `http://localhost:4200/callback` |

Permessi: lettura e scrittura di `following`, `messages`, `notifications`, `pms`, `profile`,
`projects`, e `media:write`. Per un altro indirizzo ne serve un'altra: https://www.nerdz.eu/application.php

## Sviluppo

```sh
npm ci
npm start                                      # http://localhost:4200, con l'API di NERDZ
NERDZ_API=http://127.0.0.1:58081 npm start     # con un'API locale
```

## Pubblicazione

Ogni push sul branch `production` fa partire `.github/workflows/docker-image.yml`: test, immagine
su `ghcr.io/drjest/nerdz-client` (`:production` e `:<commit>`), deploy via SSH sul server.

```sh
git push origin master:production
```

L'environment `production` di GitHub ha i secret `SERVER_HOST`, `SERVER_USERNAME`, `SERVER_SSH_KEY`,
`DEPLOY_PATH` e la variabile `SERVICE_NAME`. Il container ascolta in HTTP sulla porta **80**:
l'HTTPS lo mette il reverse proxy del server. Un hosting di soli
file statici non basta: `/api` deve essere inoltrato all'API (`deploy/Caddyfile`), perché dal
browser l'API non si può chiamare direttamente (i suoi header CORS sono ripetuti e non ammettono
`Authorization`). Le notifiche in tempo reale vanno invece dirette a `wss://api.nerdz.eu`.

## Com'è fatto

| Percorso | Cosa |
| --- | --- |
| `src/app/core/` | accesso, API, media, Markdown di NERDZ, temi, lingua, notifiche in tempo reale |
| `src/app/ui/` | post, commenti, reazioni, editor, elenco dei post, notifiche |
| `src/app/pages/` | le pagine |
| `public/themes/` | i fogli di stile dei temi: gli elementi hanno gli id e le classi dei template di nerdz.eu |
| `src/styles.css` | quello che il client aggiunge ai temi |

Dal vivo arrivano, con un solo websocket (`core/session.ts`), i contatori, chi è online tra i seguiti e
i post e i commenti nuovi, modificati o eliminati. Lo stream dice solo cosa è cambiato: il testo si
chiede all'API. Finché il client è aperto l'utente risulta online, se non lo ha nascosto nelle impostazioni.

Le immagini degli altri siti si caricano dal proxy di NERDZ (`core/images.ts`, `/images/proxy` dell'API):
così quei siti non vedono chi le guarda. Se il proxy non risponde si usa l'indirizzo originale.

I messaggi passano dal sanitizer di Angular. Il token sta nel `localStorage` e viaggia solo verso
l'API (`/api` e il websocket). All'uscita viene revocato anche sul server.

## Test

`npx ng test` per quelli unitari. `npm run e2e` prova tutto il client con un'API vera, accesso
compreso: serve lo stack di `ci/stack.sh` di un template e l'API avviata sullo stesso database
(le variabili sono in cima a `e2e/flow.mjs`; con `ONLY` si provano solo alcuni passi).

## Licenza

AGPL-3.0.
