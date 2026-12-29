# <picture><source media="(prefers-color-scheme: dark)" srcset="docs/brand/NocLoop-on-dark.svg"><img src="docs/brand/NocLoop-on-light.svg" alt="NocLoop" width="247"></picture>

**An operations wallboard for small teams**

[Getting started](docs/en.md) · [Operations](docs/operations.md) · [Verification](docs/verification.md) · [Security](SECURITY.md) · [Svenska](docs/sv.md)

NocLoop turns your UptimeRobot v3 monitors into a shared display. During normal operation it rotates through sites and services. A confirmed outage takes over the screen with the affected service, its owner and the next step. Once the service recovers, the display shows the duration and resumes the rotation.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screens/home-dark.webp">
  <img src="docs/screens/home-light.webp" alt="NocLoop showing a simulated payment gateway outage, its owner and the next action">
</picture>

[Light](docs/screens/home-light.webp) · [Dark](docs/screens/home-dark.webp) · [Patrol](screens/patrol-en.webp) · [Incident](screens/incident-en.webp) · [Recovery](screens/recovery-en.webp) · [Logo files](docs/brand/README.md)

## Preview

The repository is private. Public deployment and outbound notifications are off. See the [verification register](docs/verification.md) for the scope of the authorized read-only test and the [release checklist](docs/release.md) for remaining gates, including the project name.

|Edition|Where it runs|When the tab closes|Where settings live|
|---|---|---|---|
|Browser|An open, unlocked browser tab|Polling stops|An encrypted IndexedDB vault in this browser profile|
|Local companion|A service on your computer|The service keeps polling while the computer is awake|Local files under the service account, with a separate credential|

Keep provider alerts enabled. Use a read-only token. Never put it in a command, issue or screenshot.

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

### Try a complete incident without credentials

Select **Patrol → P2 → P1 → Recovery** or let the tour play for 100 seconds at 2×. At virtual 09:00:18 a confirmed P2 interrupts site B. At 09:00:35 a P1 takes focus. The remaining terminal recovers at 09:02:30, and site C resumes at 09:03:00. Choose the interruption branch to see a new P1 cancel recovery.

### Customise a display

Use **Appearance** in the header to choose **Light**, **Dark** or **Use system setting**. Open **Settings → Theme** to add your company logo, name and colours to an individual screen. A saved theme keeps its own colours.

With the preview running, [design a theme](http://127.0.0.1:4173/theme/) without accessing an account. Import it in the operator view, check the preview and save. The portable theme file contains **unencrypted** display artwork and colours. See the designer in [light](docs/screens/designer-en.webp) or [dark](docs/screens/designer-en-dark.webp) mode.

### Help translate

Select **Help translate** in [the language menu](docs/screens/language-en.webp) or [open the editor](http://127.0.0.1:4173/translate/) during preview. Pick a language by name under **Translate into**. The editor shows English originals by default. Choose **Compare with…** to see a second language. A single phrase is welcome. Save a draft locally, check your suggestions against fictional wallboards and share only the text you want reviewed. [Read the contribution guide](locales/README.md).

### Offline tools

If you received the offline ZIP, extract it and open **Start.html** in a modern browser. Keep the four HTML files together. No account or installation is required. Each tool also works on its own. Save your changes as a file before leaving the editor.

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

Created by **Johan Caripson** · [MIT](LICENSE). No affiliation with monitoring providers.
