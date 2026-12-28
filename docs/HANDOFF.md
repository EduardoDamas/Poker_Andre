# CAPA CONTEST — Handoff & Setup (run on another machine)

Everything needed to continue development, build, and deploy on a **new computer**.
Committed to git, so it travels with the repo. **Secret values are NOT here** — they
live in gitignored files you copy manually (see §2).

Last updated: 2026-09-25. App version live: **1.0.10+28** (released 2026-10-02).

---

## 0. What this project is

- **CAPA CONTEST** — Android Texas Hold'em app (Brazil, real-money via card), distributed by
  **direct APK link** (NOT the Play Store — Play rejected skill-game + real money).
- **backend/** — NestJS + Prisma + PostgreSQL. Deployed on **Render** (Docker).
- **mobile/** — Flutter app (Android).
- **admin/** — React + Vite admin panel; also served by the backend at `/panel`.
- Money is a **double-entry ledger in integer cents** (never floats). A separate **virtual
  points economy** (free/paid points, daily wheel, streaks) is unrelated to the BRL wallet.

---

## 1. Prerequisites (install on the new machine)

| Tool | Version used | Notes |
|---|---|---|
| Node.js + npm | Node 20+ | backend + admin |
| Flutter SDK | **3.47.x** (Dart 3.12+) | `C:\flutter` (not on PATH → call `C:\flutter\bin\flutter.bat`); an older 3.35 elsewhere on PATH can't build this project |
| Android SDK | build-tools 36.0.0 | was at `C:\Android\Sdk`; `apksigner` under `build-tools\36.0.0\` |
| JDK | 17 | bundled with Android Studio / Flutter |
| PostgreSQL | 17 | local dev + tests only (prod DB is on Render) |
| gh CLI | 2.x | for GitHub Releases (APK upload) |
| Git | any | pushes use a token-in-URL (see §3) |

---

## 2. Secret files to copy manually (DO NOT COMMIT)

These are **gitignored on purpose**. Copy them from the old machine (USB / secure channel),
place at the same paths. Without them you cannot deploy, push, or sign the app.

| File | Contains | Used for |
|---|---|---|
| `.gh-token.txt` | GitHub classic PAT (scope `repo`) for user `EduardoDamas` | pushing to the deploy repo. **Expires** — regenerate at github.com/settings/tokens |
| `.render-key.txt` | Render API key | triggering deploys, reading logs, setting env vars |
| `backend/.env` | `DATABASE_URL`, `JWT_SECRET`, `ADMIN_*`, etc. | local backend/dev + tests |
| `admin/.env` | `VITE_API_BASE` (local: `http://localhost:3000`) | admin dev server |
| `mobile/android/key.properties` | keystore passwords + alias (`upload`) | signing release APKs |
| `mobile/android/upload-keystore.jks` | **THE release keystore** | signing. **CRITICAL — losing it blocks all future app updates.** Back it up separately. SHA-1 `51:80:26:C3:1C:F4:FD:36:87:88:28:80:0F:02:44:49:AB:54:31:8F` |

> Never aggregate these into one committed file. If a secret is lost: PAT → regenerate;
> Render key → Render dashboard; keystore → **cannot be regenerated** (see the release-keystore note).

Live credentials you'll also need (keep out of git):
- **Admin panel** `https://capa-contest-api-production-895bebf9.up.railway.app/panel` → username
  and password are the `ADMIN_USERNAME` / `ADMIN_PASSWORD` env vars on the hosting (copied from
  Render to Railway unchanged on 2026-11-12). Rotated 2026-09-17 to values only the client holds —
  ask him, or set new ones in Railway (then redeploy). Case-sensitive.
- **Railway** (hosting since 2026-11-12): Google login `wisdom.lifegood0101@gmail.com`, workspace
  "winner-dev123's Projects", project `capa-contest` (see §7). A workspace token for scripts goes in
  `.railway-token.txt` (gitignored, never printed).
- **Render** (old hosting, suspended for billing since 2026-10-29, **abandoned** 2026-11-12 —
  don't use it): owner `mastercred962@gmail.com`, service `srv-d9rlhdf40ujc73bpamj0`, Postgres
  `dpg-d9rlff710e5c738bm1p0-a`.
- **InfinitePay**: handle `andre-luiz-g4j`; `INFINITEPAY_WEBHOOK_SECRET` is set on the hosting.

---

## 3. Get the code + push setup

A fresh clone has a single remote, `origin` → `EduardoDamas/Poker_Andre` (**public**; Render
deploys from its `main`). The older machine also tracked `aaroncastro5678913-cpu/winpoker`
(read-only); it is not needed.

Clone the deploy repo on the new machine:
```
git clone https://github.com/EduardoDamas/Poker_Andre.git Poker
```
Push (credential helpers get overridden, so use a token-in-URL):
```
tok=$(tr -d '\r\n' < .gh-token.txt)
git push "https://x-access-token:${tok}@github.com/EduardoDamas/Poker_Andre.git" HEAD:main
```
Push whatever branch you are on to `main` (`HEAD:main`). The `gh` CLI on the 2026-09 machine was
logged in as a different account; for releases use `GH_TOKEN=$(tr -d '\r\n' < .gh-token.txt)` so
they are created as `EduardoDamas`.

---

## 4. Backend — install, dev, test

```
cd backend
npm install
npx prisma generate
# dev (needs a reachable DATABASE_URL):
npm run start:dev            # nest start --watch
npm run build                # nest build (no DB needed)
```

**Tests** need a local Postgres. IMPORTANT gotcha (see §8): port **5434 is broken** on the old
machine — tests were run on **5544**:
```
# start PG on 5544, then:
TEST_DATABASE_URL="postgresql://capa:capa_dev_password@localhost:5544/capa_contest_test?schema=public" npx jest --runInBand
```
Full suite is **529 passing / 66 suites** (app: 120 tests; panel: 49; app end-to-end: 10 scenarios, see `docs/E2E.md`). On the 2026-09 machine port 5434 works fine
(PostgreSQL 17 installed locally), so the plain `.env` setup is used there. On a healthy machine, plain `npx jest` with the
`.env` `DATABASE_URL` works (the jest globalSetup runs `prisma migrate deploy`). The two
80-entrant multi-table specs take ~25-60s each, so they need `--testTimeout=120000` on a
slower machine (the default is 20s).

**Trying the app on an emulator (BlueStacks) against the local backend** — no test
accounts in production. Debug builds allow plain http (`src/debug/AndroidManifest.xml`);
release builds stay https-only.
```
node backend/dist/main.js                       # local backend on :3000
adb connect 127.0.0.1:5555                      # BlueStacks: Settings → Advanced → ADB on
adb reverse tcp:3000 tcp:3000
flutter build apk --debug --dart-define=API_BASE=http://127.0.0.1:3000
adb install -r build/app/outputs/flutter-apk/app-debug.apk
```
Create players with `POST /auth/register` on the local backend, log in with phone + password.

**On GitHub (since 2026-11-26):** `.github/workflows/test-backend.yml` runs the backend jest
suite against a `postgres:17` service on port 5434 (the throwaway credentials in
`src/test-utils/test-db.ts`) plus the panel's vitest, on every push touching `backend/` or
`admin/`, or by hand. Use it while Astrill is on the dev machine (§8), and read its result before
deploying.

Migrations apply automatically on every deploy (`prisma migrate deploy` in the Docker CMD).

---

## 5. Mobile — build the APK

```
cd mobile
C:\flutter\bin\flutter.bat pub get
C:\flutter\bin\flutter.bat analyze lib
C:\flutter\bin\flutter.bat test
C:\flutter\bin\flutter.bat build apk --release
```
Output: `mobile/build/app/outputs/flutter-apk/app-release.apk`. Signing is automatic when
`android/key.properties` + `upload-keystore.jks` are present (else it falls back to debug
signing — a debug-signed APK will NOT install over the real one). Verify:
```
"C:\Android\Sdk\build-tools\36.0.0\apksigner.bat" verify --print-certs app-release.apk
# expect SHA-1 51:80:26:...:31:8F
```
Staged builds are copied to `mobile/dist/capa-contest-<version>.apk` (gitignored).

**When Gradle can't run locally** (Astrill installed — §8), build on GitHub and sign here; the
release keystore never goes to GitHub:
1. Push, then **Actions → Build APK → Run workflow** (`.github/workflows/build-apk.yml`, manual
   only; or `POST /repos/EduardoDamas/Poker_Andre/actions/workflows/build-apk.yml/dispatches`
   `{"ref":"main"}` with the token). It runs the app tests and builds in ~6 min.
2. Download the run's artifact `app-release-unsigned` (debug-signed — will not install over the
   players' app), unzip it into an empty folder, then:
```
BT=/c/Tools/android-sdk/build-tools/36.0.0; KP=mobile/android/key.properties
"$BT/zipalign.exe" -p -f 4 app-release.apk aligned.apk
KS_PASS=$(grep '^storePassword=' $KP | cut -d= -f2- | tr -d '\r') \
KEY_PASS=$(grep '^keyPassword=' $KP | cut -d= -f2- | tr -d '\r') \
"$BT/apksigner.bat" sign --ks mobile/android/upload-keystore.jks --ks-key-alias upload \
  --ks-pass env:KS_PASS --key-pass env:KEY_PASS --out capa-contest-<version>.apk aligned.apk
"$BT/apksigner.bat" verify --print-certs capa-contest-<version>.apk   # SHA-1 51:80:26:...:31:8F
```
   (apksigner and zipalign don't open sockets, so Astrill doesn't break them.) 1.0.11 was built
   this way on 2026-11-12 (run 43293254686), checked on BlueStacks against Railway.
Default backend URL is baked in `mobile/lib/config.dart` →
`https://capa-contest-api-production-895bebf9.up.railway.app` (since 2026-11-12; the 1.0.10 APK
players have still calls the old Render address, so a hosting move means a new APK).

Launcher icon: `flutter_launcher_icons` config in pubspec → `dart run flutter_launcher_icons`.

### 5b. The same app in the browser — `/jogar` (2026-10-12)

For iPhone players (no App Store) and to avoid Android's "unknown apps" warning. Same code,
same accounts and tournaments; served by the backend at **`/jogar/`**, linked from `/baixar`.
```
cd mobile
C:\flutter\bin\flutter.bat build web --release --base-href /jogar/
# copy build/web → backend/web, WITHOUT canvaskit/ (36 MB; the app loads Flutter's
# engine from Google's CDN — www.gstatic.com/flutter-canvaskit — with integrity hashes):
robocopy build\web ..\backend\web /E /XD canvaskit /XF .last_build_id
```
`backend/web` (~12.6 MB) is committed and copied into the Docker image; `main.ts` serves it with
`Cache-Control: no-cache` so a deploy reaches players at once. Re-copy it whenever the app
changes, together with the APK release. The session is kept (see 5e), so a reload stays logged
in. On iPhone, Safari → "Adicionar à Tela de Início" opens it like an app.
Checked in headless Chrome at iPhone size against a local server: login, lobby, the promotion
dialog, waiting room, a full table with the turn countdown, 21 actions, no page errors.

### 5c. Chips on the table (client, 2026-10; app 1.0.11)

The server now sends the chips with every `game:state`: `stacks` (chips behind each player),
`bets` (put in on this street), `pot` (gathered from earlier streets) and `folded`, from
`PokerHand.chips`; `table:state` carries `stacks` between hands on tournament tables. All
additive — older apps ignore them, and the app keeps working against a server without them.
The app shows each stack on a plate under the avatar (counts up/down), the bets in front of the
players, "Pote N" next to the street label, and animates bets sliding out, sweeping into the pot
and the pot flying to the winner (`_ChipLayer` in table_screen.dart; chips drawn in code in the
design sheet's style, `widgets/chips.dart`). In portrait the seats spread into the room above and
below the table artwork so the felt stays clear; a phone on its side keeps them on the rail and
moves bets beside the avatar when they would land on the board. Screens:
`test_e2e/screens_test.dart` shots 20–23.

### 5d. Reactions at the table — emojis (client, 2026-10; app 1.0.11)

A button at the lower right of the felt opens 12 emojis plus the CAPA mascot
(`assets/emotes/emo-capa.png`, from the design's only drawn emote). The app sends
`table:emote {tableId, emote}`; the server accepts only ids from `realtime/emotes.ts` (nothing typed
by a player is relayed), only from a player seated at that table (a promotion player sends the promo
room id and it is routed to their bracket table, like actions), at most one per player every
`EMOTE_COOLDOWN_MS` (3 s), and broadcasts `table:emote {tableId, userId, emote}` to the table. The app
shows it over the sender's seat for ~2.6 s; the button rests 3 s after sending. Keep the id list in
`mobile/lib/widgets/emotes.dart` and `backend/src/realtime/emotes.ts` in step. Screens 24–25.

### 5f. Payment pages in the browser (2026-10-15)

iPhone Safari blocks a new tab opened after a server call, so on the web a card deposit or a
subscription purchase shows an "Abrir pagamento" step once the server has created the InfinitePay link; the tap opens the checkout in a new tab and the app stays in its own (`util/payment_link.dart`).
The Android app opens the page at once, as before.

### 5e. Staying logged in (2026-10; app 1.0.11)

Before, every launch (and every page reload on the web) asked for phone and password. Now the
session from login / password reset is saved on the device (`lib/api/session_store.dart` —
`shared_preferences`: Android SharedPreferences, browser localStorage). The splash checks it with
`GET /auth/me`: accepted → straight to the lobby; 401/403 or a BLOCKED account → forgotten, login;
no connection → the saved one is used. "Sair" (Perfil) and "Sair da conta" (Configurações) forget it
and leave only the login on the stack. The token is the server's 7-day JWT, so a player logs in
again at most weekly. Checked in headless Chrome: log in → reload → lobby; a refused token → login.

---

## 6. Admin panel

Local: `cd admin && npm install && npm run dev` → http://localhost:5173 (point at prod with
`VITE_API_BASE=https://capa-contest-api-production-895bebf9.up.railway.app`). Hosted: the built panel is bundled into
`backend/panel/` and served at **`/panel`** (rebuild with `npm run build` in admin/, copy `dist`
→ `backend/panel/`, redeploy). Login is `ADMIN_USERNAME` + `ADMIN_PASSWORD` (hosting env).
The hosted panel and `/jogar` call **the server that serves them** (no host baked in, since
2026-11-12), so a hosting move needs no rebuild of either. `admin/.env.production` keeps
`VITE_API_BASE` empty on purpose; check the bundle has no `localhost` before committing `backend/panel/`.
Only the Android app has the server address built in (`mobile/lib/config.dart`).

### 6b. Agents & referral codes — tab "Agentes" (client, 2026-10-12)

- Each agent has a **code** (typed, or suggested from the name like `JOAO47`; letters/digits,
  stored upper-case). The player types it at sign-up (app **1.0.11** / web, optional field). An
  unknown or deactivated code fails the sign-up with "Código de indicação inválido." so a typo
  never silently costs the agent the player. Players who signed up without it are linked in
  **Jogadores → Agente → Vincular** (empty code unlinks).
- **Commission** = % of the referred player's **first confirmed subscription + first confirmed
  deposit** (manual Pix `Deposit` CONFIRMED or card `PaymentOrder` DEPOSIT PAID, whichever came
  first). Renewals, later deposits and plans granted by hand (no price) don't count. The % is per
  agent and optional — blank shows the base with no commission. The panel only reports; paying the
  agent happens outside the app.
- **Bonus chips — PAID tournaments only** (client, 2026-10-15; `referral/referral.ts`): a referred
  player (agent code OR another player's code) who holds a plan when the tournament starts begins
  with 1500 / 2000 / 2500 / 3000 chips for Mensal / Trimestral / Semestral / Anual; no plan or no
  code = 1000. The plan is re-read at every entry, so a renewal / plan change takes effect and a
  lapsed plan is 1000. Free promotions: 1000 for everyone. Each entry keeps its own starting stack
  (`TournamentCtx.starts`) for table resets. **The Regulamento must say this** — a draft clause is in
  `docs/legal/PROPOSTA_REGULAMENTO_FICHAS_INDICACAO.md`, waiting for the client's approval.
- **Players invite players** (client, 2026-10-14): every player has their own code
  (`User.referralCode`, made on first `GET /auth/referral` from the first name, e.g. MARIA47; agent
  and player codes share one namespace). Perfil shows it with the count and "Convidar no WhatsApp".
  A friend who signs up with it gets `referredById` (a player has an agent OR a referrer, never both;
  the Players tab "Indicação" column links either kind by hand). **Fixed commission** for the
  referrer, by the plan of the friend's FIRST confirmed subscription — 5 / 10 / 15 / 20 % — of that
  subscription + what the friend paid for their FIRST paid tournament (ledger `TOURNAMENT_BUYIN`;
  refunded entries, tagged `#refunded-`, don't count). No plan, no commission. Panel: Agentes tab →
  "Indicações de jogadores" (`GET /admin/referrals`, `/admin/referrals/:userId`). Paying it is
  outside the app.
- Code: `backend/src/referral/` (rules, service, e2e), admin endpoints `/admin/agents*` and
  `/admin/users/:id/agent`, panel `admin/src/components/Agents.tsx`. Migration `20261013100000_agents`.

---

## 7. Deploy (backend → Railway)

Hosting moved from Render to **Railway** on 2026-11-12 (Render suspended both services for
billing on 2026-10-29). Railway project `capa-contest` (`2c24a5ae-e172-4dad-9b8c-d238e665752c`),
environment `production` (`22eb5ace-dfa3-4d74-9a19-39dfadd789e1`), region US East (Virginia —
closer to Brazil than Render's Oregon):
- **`capa-contest-api`** (`651976c9-b662-46ef-bfb3-e70f632cf144`): this repo, branch `main`, root
  directory `/backend`, built from `backend/Dockerfile`. Health check `/health`, `PORT=3000`.
  Public URL `https://capa-contest-api-production-895bebf9.up.railway.app`.
- **`Postgres`** (`69e4c916-7673-4913-aba9-a5f376343398`): Railway's Postgres template pinned to
  **17** (the pg tools on the dev machine are 17, and pg_dump refuses newer servers). The API's
  `DATABASE_URL` is the reference `${{Postgres.DATABASE_URL}}` (private network).
- Env vars were copied from Render as-is, except `DATABASE_URL` (above) and `PUBLIC_BASE_URL`
  (the Railway URL — InfinitePay's webhook URL is derived from it, so InfinitePay needs no change).

**Deploys are manual.** The repo is connected as a public repo without Railway's GitHub app, so
a push to `main` does not deploy. After pushing: dashboard → `capa-contest` → `capa-contest-api`
→ **Deployments** → deploy the latest commit, or via the API:
```
rt=$(tr -d '\r\n' < .railway-token.txt)
curl -s https://backboard.railway.com/graphql/v2 -H "Authorization: Bearer ${rt}" \
  -H "Content-Type: application/json" -d '{"query":"mutation { serviceInstanceDeploy(serviceId: \"651976c9-b662-46ef-bfb3-e70f632cf144\", environmentId: \"22eb5ace-dfa3-4d74-9a19-39dfadd789e1\", latestCommit: true) }"}'
# then check /health
curl -s https://capa-contest-api-production-895bebf9.up.railway.app/health
```
Logs and env vars: dashboard → `capa-contest-api` → **Deployments → View logs** / **Variables**
(after changing a variable, deploy for it to take effect). The `railway` CLI also works once the
machine's Winsock is clean (§8); with Astrill's LSP installed it segfaults on any network call.

**Railway starts with a fresh database — Render is abandoned (Eduardo, 2026-11-12).** The old
player data stays on the suspended Render database and is not brought over: players register
again, and agents/referral codes and promotions are re-created in the panel. Any balance or plan
a player had on Render must be re-credited by hand from the client's records. Don't use Render
for anything any more. (A Render→Railway copy script existed briefly — commit `fcef757`,
removed in the next one — in case that decision is ever reversed.)

---

## 8. Environment gotchas (bit us repeatedly)

- **Astrill VPN.** Its OpenWeb mode registers a **Winsock LSP (`ASProxy64.dll`)** that injects
  into the JVM and **crashes every Gradle build**. Fix: `netsh winsock reset` (admin) + reboot;
  keep Astrill on **WireGuard/OpenVPN**, never OpenWeb. Also: Astrill **severs large uploads** —
  the 60 MB GitHub-release APK upload fails via CLI; use the **GitHub web UI** to attach the APK,
  or turn Astrill off for the upload. On the current machine (2026-11-12) the same LSP is
  installed again, and Astrill must stay (Eduardo needs it). It crashes anything that waits on
  sockets through Windows' AFD polling: **Gradle** (Java's `WEPoll` selector dies in
  `ASProxy64.dll`; the `select()` fallback, `-Djava.nio.channels.spi.SelectorProvider=
  sun.nio.ch.WindowsSelectorProvider`, fails with "not a socket"), **Prisma's query engine** and
  the **`railway` CLI** (exit 139 / 0xC0000005). Node, curl, psql/pg_dump, apksigner work.
  So: APKs are built on GitHub (§5), Railway is driven through its GraphQL API (§7), and the
  backend's jest suite doesn't run locally. Check with `netsh winsock show catalog` (`ASProxy`).
- **Port 5434 is broken** at the OS level ("could not bind ... Permission denied") — Postgres
  won't listen there. Use another port (we used **5544**) for local tests.
- **Android emulator crashes** on the old machine (GPU/`UpdateLayeredWindowIndirect` + socket
  errors), even with `-gpu swiftshader_indirect`. Automated screenshots weren't possible there —
  test on a real device.
- **Gradle file locks**: an occasional "file is being used by another program" on build — stop
  the daemon (`cd mobile/android && ./gradlew --stop`) and rebuild.

---

## 9. Current state & what's live

- **Prod API:** https://capa-contest-api-production-895bebf9.up.railway.app (Railway, from
  2026-11-12, fresh database — the Render data is not brought over, §7). The old Render API
  `capa-contest-api.onrender.com` (commit `59d46d7`) is suspended for billing since 2026-10-29.
- **Install page:** https://capa-contest-api-production-895bebf9.up.railway.app/baixar — shows operator identity
  (ANDRE LUIZ LABADESSA LTDA · CNPJ 67.550.569/0001-00), support WhatsApp (13) 99600-1429 and
  LABA29@YAHOO.COM, matching the legal documents. Says "deposite com cartão, saque por Pix".
- **APK download:** `https://github.com/EduardoDamas/Poker_Andre/releases/download/v1.0.12/CAPA-CONTEST.apk`
  (GitHub Release asset). To publish a build: create a new release with the APK, then update the
  link in `backend/public/install.html` (+ `docs/marketing/install.html`) and deploy — the public
  `/baixar` URL never changes. Releases so far: v1.0.3, v1.0.5, v1.0.6, v1.0.7, v1.0.8, v1.0.9, v1.0.10, v1.0.11 (2026-11-12, first on Railway), v1.0.12 (2026-12-28, PT/EN/ES; built on GitHub run 52395134066 and signed here).
- **Card payments (InfinitePay):** LIVE + validated with a real R$1 charge. Card-only for now
  (Pix disabled at InfinitePay per client). Deposit button mints a checkout link; webhook credits
  the wallet (`parseWebhook` treats `paid_amount`+`transaction_nsu` as paid). Deposits are capped
  at R$20.000 each (`MAX_DEPOSIT_CENTS`).
- **Admin panel credentials** were rotated on 2026-09-17 to values only the client holds. They
  live **only** in Render's `ADMIN_USERNAME` / `ADMIN_PASSWORD` — never in the repo or in notes.
  Both are case-sensitive.
- **Legal:** Termos, Privacidade (LGPD, names a DPO), Regulamento and Exclusão de conta are live at
  `/legal/*`. Registration records consent (`termsAcceptedAt`, `termsVersion`).
- **Infrastructure:** Render web service on the **Starter** plan, **1 instance**, Oregon; Postgres
  `capa-postgres` on **basic_256mb** (v16). Load-tested locally only (see the promotion item in §10).
- **Capacity (be exact when asked):** accounts/downloads are unlimited. Money tournaments are 7
  rooms x 8 seats = **56 players at once** today (each room runs one tournament at a time, then
  frees for the next group). The 10-minute format raises that to 7 x 80 = 560. Game state is
  **in memory in one process**, so scale the instance up, not out — more instances would split
  the state (see §10).
- **Features shipped:** poker engine, tournaments (7 levels), auto card deposit, virtual points +
  daily lucky wheel + streak milestones, rankings, winners feed, share-your-win (+5000 points),
  subscriptions via the client's fixed links (admin releases them), responsible-gaming limits +
  self-exclusion, consent at signup, password recovery, overdraft-safe ledger, admin panel with
  player counters / limits column / Assinaturas tab.
- **Marketing:** Meta ads approved; Google campaign running since 2026-09-20 (account validated,
  landing-page content under review). CTR ~10%, ~96% of clicks on smartphones.

---

## 10. Pending tasks (backlog)

- [ ] **PROMOÇÃO "Nível 0" — quarta 07/10/2026 (5º dia útil de outubro)** — free entry, ONE
      prize: R$500 if the winner is a subscriber, R$250 if not; the goal is new subscriptions.
      Client spec (2026-09-21): 10 tables x 8 → 1 per table → final table of 8 → champion, ~15 min.
      **The spec does not add up:** 10 tables leave 10 winners, not 8. Offered: (A, recommended)
      8 tables = 64 players → final table of 8; or (B) 80 players → two semi-finals of 5 → final.
      **Waiting on the client:** A or B, start time, minimum registrations (suggested 16), and the
      subscriber rule (suggested: "assinante até o início do torneio").
      **Needs:** the multi-table app wiring (same as the 10-minute rooms) + app **1.0.8** + players
      updating; a house-funded prize (a new money flow — there are no entries to fund it); turbo
      blinds to get near 15 min (realistically 15–25).
      **Plan agreed with the client:** answers by 24/09 → built and tested with 64 simulated
      players by 01/10 → 1.0.8 published 02/10 → **real-phone rehearsal 05–06/10** (a multi-table
      tournament has never run on real devices) → promo 07/10.
      **Plan B:** if the rehearsal fails, run it as today's single 8-seat table, which needs no app
      update — the date and prize stay.
      **Done (2026-09-22): the company-funded prize** — `src/promo/` (`PromoService`, `PromoEvent`
      table). Paid from a dedicated `PROMOTIONS` account (its balance = total promo spend, kept
      apart from `HOUSE_RAKE`), ledger kind `PROMO_PRIZE`, exactly one prize per event even under
      racing awards (unique ledger reference; a losing racer reads the ledger, not the event row),
      blocked winners held, recorded as a level-0 win for the winners feed. The subscriber flag is
      the caller's snapshot at tournament start.
      **Done (2026-09-22): plan B end to end** — a promotion room `promo-<eventId>`: listed first
      in the lobby as a free Nível 0 room from 30 min before its start (hidden once paid or 3h
      after), free entry (empty wallets can play), starts no earlier than `startsAt` and only with
      the event's `minPlayers`, nobody joins once it runs, subscriptions re-read at the start
      ("assinante até o início"), prize paid by `PromoService`. Works with the installed app:
      the room is recognised by its id, never by the client's `level` (level 0 is falsy and used
      to fall through to a practice table). Admin: `POST /admin/promo-events` {name, startsAt,
      prizeCents, prizeSubscriberCents, minPlayers}, `GET /admin/promo-events`,
      `POST /admin/promo-events/:id/cancel` — audited; panel tab **Promoções** (2026-09-23).
      **Final table of 10 done too:** 10 tables of 8 → one final table of the 10 winners.
      **Client, 2026-09-22 (latest):** "os inscritos esperam até completarem pelo menos 10 mesas"
      (minimum 80) and "os 80 são apenas uma estimativa, é possível que hajam mais". Asked back:
      cap at 100 places? and a tolerance (suggested 30 min, then start with who is there)?
      **Done (2026-09-23): plan A — the promotion is a multi-table bracket** (it replaces the
      single-table plan B code; a field of 10 or fewer is simply one final table, so setting
      `maxPlayers: 10` is the fallback). `src/promo/promo-bracket.ts` (pure, unit-tested) +
      gateway wiring:
        - Places: `maxPlayers` (default and max **100**). 81–100 play 10 tables of 9–10 so the
          winners still fill one final table of 10 (`seatIntoTables` change, applies to every
          bracket); >100 would need a semi-final round — not built.
        - Start: at `startsAt` with `minPlayers` present; or after `waitMinutes` (default 30,
          `null` = wait for the minimum until the room closes) with whoever is there (2+).
          Only players with the app open hold a place: a dropped connection frees it before the
          start (reconnecting takes it back while places remain). Seats are shuffled.
        - Subscriptions re-read at the start; the champion's plan at that moment picks R$250/R$500.
        - Play: tables run concurrently; winners wait, then move together to the next table
          (`BRACKET_ROUND_DELAY_MS`, 5s). **Turn clock** on bracket tables (`TURN_TIMEOUT_MS`,
          30s → check if free, else fold) so an AFK player cannot stall 80 people. A player who
          disconnects is auto-folded and withdrawn after `TOURNAMENT_DISCONNECT_GRACE_MS` (60s);
          on a bracket table the last one left wins it (no money there), so it never stalls.
        - **Works with the installed 1.0.7:** it joins the promo room and sends actions under
          the promo room's id; the server routes each player to their current table. Sub-table
          results are sent as `over:false` so 1.0.7 never says "você venceu o torneio" for a
          table win. Reconnecting (1.0.7 re-joins automatically) puts the player back at their table.
        - Events (for 1.0.8): `promo:lobby` {registered, minPlayers, maxPlayers, startsAt,
          startAnywayAt}, `promo:started`, `tournament:table` {tableId, round, final},
          `tournament:advanced` {tablesLeft}, `tournament:eliminated` {place, players},
          `tournament:champion` {winnerId, prizeCents}; `game:state` carries `turnMs`.
        - One place for "a hand finished" (`afterHand`), used by actions, robots, auto-folds,
          timeouts and withdrawals — the paid multi-table sub-tables used to advance only on a
          player's own action (a withdrawal or auto-fold could stall them).
        - Admin: create takes `maxPlayers` and `waitMinutes`; the list shows `live` {registered,
          started, round, alive, tablesLeft, championId}. Lobby shows places (`maxSeats` = 100).
        - Tested over real sockets (`promo-room.e2e.spec.ts`): 2, 24 and **100 players** (10 tables
          of 10 → final of 10), AFK player, dropped connection, tolerance, place cap, late join,
          self-exclusion, direct join of a bracket table refused.
      **App 1.0.8** (built: `mobile/dist/capa-contest-1.0.8.apk`): waiting room with places vs
      minimum, start time and "Mantenha o app aberto"; round / MESA FINAL label; "Você venceu sua
      mesa — aguardando N mesas"; "Você foi eliminado — Nº lugar entre N" with Sair; turn countdown;
      lobby dots capped at 10 (100 dots overflowed the card — 1.0.7 clips them, harmless).
      **Panel → Promoções** (2026-09-23): schedule one (defaults: Nível 0, R$250 / R$500, mínimo
      80, 100 vagas, tolerância 30 min or "sem tolerância"; start in the computer's time zone),
      follow it live every 5s (sala aberta: N inscritos → rodada, quantos na disputa, mesas
      jogando → paga: nome, telefone, prêmio), cancel (warns hard if it is running — a cancelled
      event pays nothing). The list flags a champion whose prize did not pay (blocked account).
      **Load test (2026-09-23, local, `npm run build && npm run load:promo -- 100 400`):** the built
      server as its own process, production pacing, 100 simulated players acting like 1.0.7 → 10
      tables of 10 → final of 10 → champion paid, 0 failed joins, 0 rejected actions. Server memory
      106 MB idle → **129 MB peak** (Render Starter has 512 MB); CPU ~11% of one local core.
      **Duration (the real finding):** round 1 took 10–22 hands per table (avg 17.6), the final 20;
      a table of 10 makes ~15–18 decisions per hand. Estimated real length (slowest table decides
      the round): **~1 h at 5 s per decision, ~1 h 30 at 8 s**, ~2 h 20 at 12 s. The client once
      spoke of ~15 min. To shorten it (the client's call): blinds doubling every 2 hands instead of
      3, a 20 s turn clock instead of 30 s, or a smaller starting stack — none built yet.
      Not yet tested against Render itself (it would need test accounts in production).
      **Client confirmed (2026-09-24):** 100 vagas, 10 mesas + mesa final de 10, tolerância 30 min,
      communicate "cerca de 1h a 1h30"; blinds: asked to keep as they are (every 3 hands) — the
      2-hand change he mentioned the day before was NOT built; waiting for him to confirm.
      **Subscriber rule vs manual plan release (2026-09-24):** plans bought through the fixed links
      are released by hand, often after the payment. The prize now counts as subscriber when the
      plan was active at the start, OR requested before the start and released by the time the
      prize is paid (`PromoService.subscribedByRequestAt`). If still waiting at payout, R$250 is
      paid and the panel says so; once released there, **Pagar diferença** pays the R$250 top-up
      (ledger ref `promo-prize-topup-<id>`, once only, audited). `PromoEvent.startedAt/startedWith`
      record the real start. Edge: someone who opens the checkout before the start and pays later
      would count — not worth gaming (a plan costs more than the R$250 difference).
      **1.0.8 released 2026-09-24** (`/baixar` points at it once deployed).
      **Start time (client, 2026-09-24): quarta 07/10 às 19:30** (room opens 19:00; with 80 it
      starts 19:30, otherwise by 20:00 with whoever is there). His campaign pop-up says "Prêmio
      R$ 500,00 para o campeão" — only true for a subscriber champion; asked him to change the copy
      ("ATÉ R$ 500") or pay R$500 to anyone (then schedule with both prizes at R$500).
      **Plan-only promotions (client, 2026-11-26):** `PromoEvent.requiredPlan` (null = everyone).
      Set, only a player whose plan is that one or longer (`PLAN_RANK`), released and not expired,
      takes a place (`PromoService.meetsRequiredPlan`, checked in `joinPromo`); a plan requested but
      not yet confirmed in Assinaturas does not count, so release plans before the event. The
      refusal names the plan. Panel: "Quem pode jogar" + a single prize field. Lobby says
      "PLANO ANUAL" instead of "GRÁTIS"; `/baixar` says "Exclusivo para assinantes do plano Anual".
      For the marketing partner's welcome tournament (≤80 annual subscribers, one champion, full
      classification at `/classificacao`). Paid entry for a promotion is NOT built.
      **Announced ahead (2026-09-24):** a scheduled promotion is listed in the lobby from 14 days
      before (`PROMO_ANNOUNCE_DAYS`) as "Nível 0 — GRÁTIS · qua 07/10 19:30" (Brasília time,
      `promo-format.ts`) — every app version shows it; joining before the room opens says when it
      opens. `/baixar` renders a "TORNEIO GRÁTIS" card for the next one (server-side, at
      `<!--PROMO-->` in install.html): date, vagas, when the room opens, and the prize line from the
      event itself (`promoPrizeLine`: one amount if equal, else the subscriber condition spelled out).
      **Scheduled 2026-09-24** in the panel: 07/10/2026 19:30, R$250/R$500, 80/100/30 min — `/baixar`
      shows its card. The client still has to settle the pop-up's prize wording.
      **Rehearsal mode (2026-09-25):** `PromoEvent.robots` > 0 makes an event a rehearsal — that many
      robots join at the start (`PromoBracket.addRobots`, seated with `TableService.seatRobot`,
      played by the robot driver, `ROBOT_DELAY_MS`), robots count toward the minimum so one phone
      can run it (never zero phones), the champion (maybe a robot) is recorded with
      `finishRehearsal` and **nothing is paid** (no ledger, no winners feed, no subscriber
      difference). Not on `/baixar`; in the lobby only while its room is open. Panel: tick
      "Ensaio com robôs" → Ensaio · mín 2 · 100 vagas · tolerância 0 · 90 robôs (the real format:
      10 tables → final of 10, and a production load test at the same time).
      **Rehearsal checklist:** `docs/ENSAIO.md` (PT-BR, for Eduardo, the client and testers).
      **End-to-end run (2026-09-25, `docs/E2E.md`):** the app's own client code against a real
      server, 10 scenarios (100 phones, network drops, AFK, subscribers, rehearsal, paid rooms).
      It found and we fixed: tables freezing forever when a hand is over as dealt (all-in from the
      blinds — server fix, also affected paid rooms); a server restart mid-tournament starting a
      new one (now refused + panel **Remarcar**); and in the app (1.0.9) the shared socket across
      logins, the silent forfeit on back, a final-looking "Falha de conexão." and 360 dp layout.
      **Never deploy on the tournament evening** (a restart loses the running bracket; if it
      happens: panel → Remarcar).
      **1.0.9 released 2026-09-26.**
      **Classification (client, 2026-09-29/10-02):** champion 1st, then reverse order of
      elimination; same hand → more chips before it ranks higher, equal chips share the place
      (first knockouts often tie: everyone starts with 1000). Saved as players go out
      (`PromoPlacement`, also withdrawals). Public page **`/classificacao`** (latest real
      tournament) and `/classificacao/<id>`; JSON `/promo/classification/<id>`; `/baixar` links to
      it for a week after; panel → Classificação. Names shortened ("Maria S.").
      **App 1.0.10:** eliminated window "Você quase chegou lá! … Continue competindo nos outros
      níveis!" + "Ver outros níveis" (back to the lobby).
      **Next promotion (pending results):** 3 prize tiers — R$1.200 trimestral / R$600 mensal /
      R$300 não assinante (ask: semestral/anual = trimestral?). Facebook login and Instagram
      sharing requested for 1.0.11 (Meta developer app needed; first Facebook login still asks
      CPF + birth date).
      **Still to do:** run the rehearsal 05–06/10 with 3–4 phones.
- [ ] **Validate subscriptions Opção 2 BEFORE the promo** — the promo's goal is subscriptions, and
      today each one waits for a manual release in the panel. One small real purchase, then set
      `SUBSCRIPTION_CHECKOUT=dynamic`, so late subscribers are not counted as non-subscribers.
- [~] **10-minute scheduled rooms** (client spec, 2026-09-17: a room per level opens every 10 min;
      80 seats = 100% occupancy; pool capped at 50% of what came in; nobody joins mid-tournament).
      **Built:** `settle(prizePoolSharePct)`, `refundEntries`/`refundEntry` (TOURNAMENT_REFUND
      kind), `ScheduledRoomsService` (clock-aligned windows, durable `RoomRegistration` table,
      register / cancel, `closeWindow` start-or-refund) and a **hard floor**: a window never runs
      below the occupancy where the prize table pays (8 of 80) — below it the house would keep every
      cent. Settings: `ROOM_MIN_PLAYERS`, `TOURNAMENT_WINDOW_MINUTES`, `PRIZE_POOL_SHARE_PCT` (50).
      **Pending:** the tick timer, the gateway wiring (seat rosters across tables and play the
      bracket), the app (schedule screen, countdown, register) and an APK. The existing multi-table
      settle still passes `capacity: MAX_PLAYERS` (800) — must become `ROOM_SEATS` (80) when wired.
      **Economics:** in this format the winner gets 12% of the money in (25% share of a 50% pool),
      so 8 players pays R$20 vs R$40 today. Recommend keeping the client's minimum of 40 and letting
      today's 8-seat rooms serve low traffic, rather than lowering the minimum for launch.
      **Open with the client:** run both formats side by side, or replace today's.
- [ ] **Waiting panel** (`mobile/lib/widgets/waiting_panel.dart`) — built and tested, NOT in 1.0.7.
      Ships with 1.0.8 (the promotion's waiting room uses it with the real start time).
- [x] **Publish `1.0.7+25`** — released and `/baixar` points at it (2026-09-17).
- [x] **Overdraft race fixed** — `LedgerService.post` takes `requireNonNegative`, checked inside
      the serializable transaction, so concurrent debits (two rooms, two withdrawals, or a
      withdrawal racing an entry) can no longer push a wallet negative. See `wallet/overdraft.spec.ts`.
- [x] **Password recovery** — "Esqueci minha senha" in the app: `POST /auth/password/forgot`
      sends a code, `POST /auth/password/reset` sets the new password and returns a session.
      Reuses the OTP machinery (single-use code, 5 attempts, 5 requests/min per phone) and says
      the same thing for unknown numbers, so it cannot be used to discover accounts. Blocked
      accounts get no code.
- [ ] **Choose the code delivery channel** — recovery works, but production still runs
      `OTP_PROVIDER=dev`, so codes only reach the panel's **Códigos OTP** tab for an admin to
      relay. Set `OTP_PROVIDER=whatsapp` (+ Meta creds) or `twilio` for players to get them
      directly; both providers are already in the code.
- [x] **Rotate the admin panel password** — done 2026-09-17 (values only in Render env).
- [x] **Subscriptions purchase (Opção 1)** — the client's four fixed InfinitePay links
      (`SUBSCRIPTION_LINKS` in `backend/src/tournament/payment-links.ts`). The player taps a plan,
      we record a `SubscriptionRequest`, and the admin releases it in the panel's **Assinaturas**
      tab after checking the payment in InfinitePay (Mensal 30 · Trimestral 90 · Semestral 180 ·
      Anual 365 dias; a renewal extends from the current expiry).
- [~] **Subscriptions purchase (Opção 2)** — built, OFF by default. Set `SUBSCRIPTION_CHECKOUT=dynamic`
      on Render to switch on: `/payments/subscription-request` then mints a per-player checkout
      (`PaymentOrder` with purpose SUBSCRIPTION, `orderNsu` on the `SubscriptionRequest`) and the
      webhook releases the plan with no admin step — it never credits the wallet. If the gateway
      call fails it falls back to the merchant's fixed link, so the player can always pay.
      **Before switching on:** validate with one real purchase like the R$1 deposit test, because
      the subscription flow has only been exercised against a stubbed gateway. Unset the variable
      to go back to Opção 1 (fixed links + admin confirms). The app needs no new build either way.
- [ ] **Repo hygiene** — untracked theme-asset `.zip`s + duplicated extract folders under
      `mobile/assets/` should be gitignored/removed.
- [ ] **CAPA domain** — bought by the client, not pointed yet (its name isn't recorded here —
      ask). Point it at Railway (custom domain on `capa-contest-api`: the client adds the CNAME +
      TXT records Railway gives), build the app with it as `_defaultApiBase`, then move
      the legal URLs, the landing page and ideally the support/DPO e-mail (today a Yahoo address)
      onto it. Ad platforms prefer policy and site on the same domain; Search Console needs it.
- [ ] **Google Ads category** — asked the client's agency whether the ad is reviewed under the
      real-money gaming policy (often needs advertiser certification even for skill games). If
      so, page content alone will not get it approved.
- [ ] **Load test before a big campaign push**, and plan for horizontal scale: tournament state is
      in memory in one process, so capacity grows only with a bigger instance until that changes.
- [x] **Consent at registration** — the app asks the player to accept Termos + Privacidade +
      Regulamento (links open the live `/legal/*` pages) and the server stores `termsAcceptedAt`
      + `termsVersion` (`auth/legal-version.ts`). Bump `LEGAL_VERSION` when the lawyer issues new
      documents.
- [ ] **Make `acceptedTerms` required** — it is optional on the wire so 1.0.6 and older installs
      (no checkbox) keep registering; those accounts store no consent. Once nobody is on ≤1.0.6,
      make it mandatory and consider prompting existing players to accept on next login.
- [ ] **Show consent in the admin panel** — `termsAcceptedAt`/`termsVersion` are recorded but not
      surfaced, so support cannot answer "did this player accept, and when?".
- [ ] **AVISO LEGAL** — the client asked for it (2026-09-17); the document is not in the repo.
      Get the file from him, then publish it like the others (`backend/legal/*.html` + a route in
      `legal.controller.ts` + a link in the app).
- [ ] **"REGRAS" (`docs/legal/DESCRICAO_JOGOS_E_REGRAS.md`) is NOT published, on purpose** — it
      describes 800-player rooms with eliminatory phases and re-entry, which is the Phase-2 model,
      not what the app runs (one 8-seat table = one room). It also still carries a
      `[DATA DE VIGÊNCIA]` placeholder and says it needs legal review. The published
      **Regulamento dos Torneios** already covers the rules and is careful about this ("Na Fase 1,
      uma Mesa de até 8 participantes poderá representar uma Sala"). Either have the lawyer update
      the description to match Fase 1, or derive a player-facing "Regras do jogo" page from the
      Regulamento — publishing it as-is would promise a format the app does not offer.
- [x] **Legal exclusão/limites** — real in-app tool (`backend/src/responsible/`, app screen
      `mobile/lib/screens/limits_screen.dart`). The player sets deposit ceilings per rolling
      day/week/month and can self-exclude. Lowering applies at once; raising waits
      `COOLING_OFF_HOURS` (24h) so protection can't be undone on impulse; self-exclusion can be
      extended, never shortened, and blocks deposits (both paths) and money tables.
- [x] **Player limits visible in the admin panel** — the Jogadores tab has a Limites column
      (ceilings, or AUTOEXCLUÍDO with the end date).
- [ ] **Deposit limits vs. the R$20.000 technical cap** — the cap
      (`MIN/MAX_DEPOSIT_CENTS`) is a safety net against typos and stolen cards, separate from
      the player's own limits. The client asked for no cap at all (2026-09-16); revisit once
      the self-imposed limits have been in use for a while.

---

## 11. Where else to look

- `docs/` — SCOPE, PRIZE_RULES, DEPLOY, legal (final PDFs), marketing kit (`docs/marketing/`),
  design prompt book (`docs/design/`).
- `RESTORE.md` / `CLAUDE_HANDOFF.md` — older local-only notes (gitignored); this file supersedes them.
- Claude Code's memory (`~/.claude/.../memory/`) is machine-local and does NOT travel with the
  repo — this doc is the source of truth for a new machine.
