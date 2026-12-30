# <picture><source media="(prefers-color-scheme: dark)" srcset="docs/brand/NocLoop-on-dark.svg"><img src="docs/brand/NocLoop-on-light.svg" alt="NocLoop" width="247"></picture>

**An operations wallboard for small teams**

[Open NocLoop](https://caripson.github.io/NocLoop/) · [Four-site patrol](https://caripson.github.io/NocLoop/demo/?tour=1#en) · [Setup guide](https://caripson.github.io/NocLoop/guide/) · [Theme designer](https://caripson.github.io/NocLoop/theme/#en) · [Help translate](https://caripson.github.io/NocLoop/translate/#en)

[Getting started](docs/en.md) · [Operations](docs/operations.md) · [Verification](docs/verification.md) · [Security](SECURITY.md) · [Svenska](docs/sv.md)

NocLoop turns your UptimeRobot v3 monitors into a shared display. During normal operation it rotates through sites and services. A confirmed outage takes over the screen with the affected service, its owner and the next step. Once the service recovers, the display shows the duration and resumes the rotation.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screens/home-dark.webp">
  <img src="docs/screens/home-light.webp" alt="NocLoop showing a simulated payment gateway outage, its owner and the next action">
</picture>

[Light](docs/screens/home-light.webp) · [Dark](docs/screens/home-dark.webp) · [Patrol](screens/patrol-en.webp) · [Incident](screens/incident-en.webp) · [Recovery](screens/recovery-en.webp) · [Logo files](docs/brand/README.md)

## Public preview

Try the [interactive demo](https://caripson.github.io/NocLoop/demo/?tour=1#en) with fictional data. For live data, follow the [UptimeRobot setup steps](https://caripson.github.io/NocLoop/guide/#account) to create an account, add a monitor and copy your **Read-only API Key** from **Integrations & API**.

The [browser app](https://caripson.github.io/NocLoop/app/#en) runs on a GitHub Pages hostname shared with other projects. For sensitive monitoring data, use a dedicated HTTPS host or the local companion. Keep provider alerts enabled. This preview sends no external notifications.

See the [verification register](docs/verification.md) for tested behaviour and the [release checklist](docs/release.md) for remaining production checks.

|Edition|Where it runs|When the tab closes|Where settings live|
|---|---|---|---|
|Browser|An open, unlocked browser tab|Polling stops|An encrypted IndexedDB vault in this browser profile|
|Local companion|A service on your computer|The service keeps polling while the computer is awake|Local files under the service account, with a separate credential|

Use a read-only token. Never put it in a command, issue or screenshot.

## Start

Use Node.js 24.24.0, npm 11.21.3, Git and a current browser. From a directory where you want to check out the project, run

```sh
gh repo clone Caripson/NocLoop
cd NocLoop
npm ci
npm run dev:pages
```

Open [the local site](http://127.0.0.1:4173/), [browser app](http://127.0.0.1:4173/app/) or [simulation](http://127.0.0.1:4173/demo/) while the preview is running. The server exposes the built files only. Never serve the checkout itself.

English is the default even on a device set to another language. The language menu shows the current language. Select **Svenska** for [the Swedish site](http://127.0.0.1:4173/sv/). After unlock, each display uses its saved language.

### Try a complete incident

For a smaller example, open the [four-site patrol](https://caripson.github.io/NocLoop/demo/?tour=1#en) or choose **Four-site patrol** in the offline demo. The [overview](docs/screens/tour-en.webp) lasts eight seconds. Each [service chart](docs/screens/chart-en-dark.webp) gets ten seconds. Select a row to hold its chart. At 00:53 two fictional incidents interrupt the tour. A P1 takes over at 01:08, then all open incidents get a turn. In the app, change **Settings → Displays → Display mode** to keep one chart on screen or show lists only.

Gaps on a chart mark missing response samples. Confirmed outages have their own incident view. The [50-service demo](https://caripson.github.io/NocLoop/demo/#en) also includes handoffs and recovery.

Select **Patrol → P2 → P1 → Recovery** or let the tour play for 100 seconds at 2×. At virtual 09:00:18 a confirmed P2 interrupts site B. At 09:00:35 a P1 takes focus. The remaining terminal recovers at 09:02:30, and site C resumes at 09:03:00. Choose the interruption branch to see a new P1 cancel recovery.

### Customise a display

Use **Appearance** in the header to choose **Light**, **Dark** or **Use system setting**. Open **Settings → Theme** to add your company logo, name and colours to an individual screen. A saved theme keeps its own colours.

[Design a theme](https://caripson.github.io/NocLoop/theme/#en) without accessing an account. Import it in the operator view, check the preview and save. The portable theme file contains **unencrypted** display artwork and colours. See the designer in [light](docs/screens/designer-en.webp) or [dark](docs/screens/designer-en-dark.webp) mode.

### Ask an AI assistant about outages

Open **Settings → AI & MCP** in the browser app or the paired local operator. A compatible client can read numbered service health, open incidents and response times while the display is connected. The three tools cannot change settings or read credentials. Sharing is opt-in. The client may retain responses.

Run `npm run --silent mcp:config` to print the local stdio configuration. [Connect a desktop client or browser assistant](docs/mcp.md) · [Guide on GitHub Pages](https://caripson.github.io/NocLoop/guide/#mcp)

### Help translate

Select **Help translate** in [the language menu](docs/screens/language-en.webp) or [open the editor](https://caripson.github.io/NocLoop/translate/#en). Pick a language by name under **Translate into**. The editor shows English originals by default. Choose **Compare with…** to see a second language. A single phrase is welcome. Save a draft locally, check your suggestions against fictional wallboards and share only the text you want reviewed. [Read the contribution guide](locales/README.md).

### Offline tools

If you received the offline ZIP, extract it and open **Start.html** in a modern browser. Keep the four HTML files together. Each tool also works on its own. Save your changes as a file before leaving the editor.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screens/offline-en-dark.webp">
  <img src="docs/screens/offline-en-light.webp" width="800" alt="The English offline start page with the demo, theme designer and translation editor">
</picture>

Run `npm run build:demo` to generate the tools and the start page in `artifacts/`. For a versioned offline ZIP with a checksum, run `npm run build` followed by `npm run package:preview` in a clean checkout.

|File|Purpose|
|---|---|
|`NocLoop-demo.html`|Rehearse a fictional outage and recovery|
|`NocLoop-theme.html`|Design, preview and download a theme|
|`NocLoop-translate.html`|Suggest a phrase, combine drafts and review translations|

### Optional companion

```sh
npm run setup:local
npm run start:local
```

Enter your read-only token at the hidden setup prompt. Run `npm run pair` in a second terminal. Open [the companion](http://127.0.0.1:4178/) in an operator browser profile. Display the same URL in a separate, unpaired profile. Share the request budget if multiple installations use the same account.

## Development

|Command|Purpose|
|---|---|
|`npm run dev:demo`|Build and serve the synthetic tour|
|`npm run build:pages` · `npm run preview:pages`|Serve the static site, app and demo at `/` and `/NocLoop/`|
|`npm run build`|Build both editions, the offline tools and JSON Schemas, then scan the results|
|`npm run check`|Check types, lint, formatting and translations|
|`npm test` · `npm run test:contracts`|Run tests with synthetic data|
|`npx playwright install`|Install browser binaries once|
|`npm run test:e2e` · `npm run test:pages`|Test the built files in browsers|
|`npm run diagnostics`|Check local readiness without printing account data|
|`npm run benchmark:vault`|Measure unlock and theme saves with 0 and 64 synthetic images|
|`npm run test:restarts`|Exercise process restarts in three browser engines and the companion|
|`npm run test:soak`|Exercise both editions for six minutes. Set `--hours` for a different duration, up to 12 hours. [Choose a browser engine and inspect the results](docs/operations.md#rehearse-a-restart-or-change-of-display-colours)|
|`npm run package:preview`|Generate archives, an SBOM and checksums from a clean committed build|

The build and ordinary tests require no credentials. See [Contributing](CONTRIBUTING.md) and [the operating model](docs/architecture.md). Milestones 03–05, including EmailJS, direct SMTP, signed webhooks and Teams, have separate approval and test requirements.

Created by **Johan Caripson** · [MIT](LICENSE). NocLoop is an independent project. On the [project website](https://caripson.github.io/NocLoop/about/#uptimerobot), you can choose affiliate or direct links to UptimeRobot. If you register through an affiliate link and later subscribe, UptimeRobot may pay Johan a commission. Change your choice under **Cookies & affiliate links** in the footer. The app, API requests, local service and default builds contain no referral code.
