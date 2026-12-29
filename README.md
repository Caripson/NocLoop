# <picture><source media="(prefers-color-scheme: dark)" srcset="docs/brand/NocLoop-on-dark.svg"><img src="docs/brand/NocLoop-on-light.svg" alt="NocLoop" width="247"></picture>

**An operations wallboard for small teams · En gemensam driftvy för små team**

[Swedish guide](docs/sv.md) · [English guide](docs/en.md) · [Operations / Drift](docs/operations.md) · [Verification / Tester](docs/verification.md) · [Security](SECURITY.md)

NocLoop reads your own UptimeRobot v3 monitors. It rotates services, interrupts for confirmed incidents, displays the owner and next step, then records recovery. The browser edition stores an encrypted vault in this browser profile. A separate local service can keep working when the tab closes.

NocLoop hämtar mätningar från ditt UptimeRobot-konto. Vid ett bekräftat avbrott stannar rotationen och skärmen visar ansvarig och nästa åtgärd. Efter återställningen fortsätter nästa vy. Webbappen lagrar ett krypterat valv i webbläsarprofilen. Den valfria lokala tjänsten kan fortsätta när fliken stängs.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screens/home-dark.webp">
  <img src="docs/screens/home-light.webp" alt="NocLoop med en simulerad incident i betalväxeln / NocLoop showing a simulated payment gateway outage">
</picture>

[Light / Ljust](docs/screens/home-light.webp) · [Dark / Mörkt](docs/screens/home-dark.webp) · [TV](screens/incident-sv.webp) · [Logo / Logotyp](docs/brand/README.md)

## Preview / Förhandsversion

The repository is private. Pages deployment and all outbound notifications are off. No public URL is claimed. Release gates remain open. Local tests and a short authorized read have separate evidence in [the register](docs/verification.md). The working name remains subject to review.

Privat förhandsversion. Ingen publicering eller externa utskick. En aktiv, upplåst flik krävs för webbövervakning. Behåll leverantörens ordinarie larm. Se [testloggen](docs/verification.md) för vad som har verifierats. Arbetsnamnet är inte slutligt godkänt.

## Start

Use Node 24.24.0, npm 11.21.3, Git and a current browser. Kör följande från en tom arbetskatalog med tillgång till repot.

```sh
gh repo clone Caripson/NocLoop
cd NocLoop
npm ci
npm run dev:pages
```

Open [the local site](http://127.0.0.1:4173/), [English](http://127.0.0.1:4173/en/), [the browser app](http://127.0.0.1:4173/app/) or [the simulation](http://127.0.0.1:4173/demo/). These links work while the preview command runs. The preview serves only built files. Never serve the checkout itself.

Öppna länkarna ovan medan kommandot körs. För en fristående demo utan server, kör `npm run build:demo` och öppna `artifacts/NocLoop-demo.html`. I demon väljer du **Patrull → P2 → P1 → Återställning** eller låter den spela i 2×. At virtual 09:00:18 a confirmed P2 interrupts B. At 09:00:35 a P1 takes focus. The remaining terminal recovers at 09:02:30, and C resumes at 09:03:00. Choose the interruption branch to see a new P1 cancel recovery.

### Branding and translations / Tema och språk

Use **Appearance** in the header to choose **Light**, **Dark** or **Use system setting**. A saved screen theme always keeps its own colours.

Öppna **Utseende** i sidhuvudet för att välja **Ljust**, **Mörkt** eller **Följ systemet**. Ett sparat skärmtema behåller sina färger.

**Offline** · `npm run build:demo` creates three independent files in `artifacts/`. Each opens directly in a modern browser.

|Offline file / Fristående fil|Purpose / Användning|
|---|---|
|`NocLoop-demo.html`|Play the fictional scenario / Kör demon med fiktiva tjänster|
|`NocLoop-theme.html`|Design, preview and download a theme without access to the monitoring account / Skapa, prova och ladda ned ett tema utan driftkonto|
|`NocLoop-translate.html`|Contribute a phrase or combine translations / Föreslå en översättning eller kombinera utkast|

Use the [local theme designer](http://127.0.0.1:4173/theme/#en) during preview. A designer can share the unencrypted theme file with an operator. [See the editor](docs/screens/designer-en.webp).

Öppna [temaredigeraren](http://127.0.0.1:4173/theme/#sv) under förhandsvisningen eller den fristående filen direkt i webbläsaren. Lämna över en okrypterad temafil med bara färger, namn och logotypinställningar. [Se ett exempel](docs/screens/designer-sv.webp).

Open **Settings → Theme** to add a logo and choose colours per screen. The browser vault or the local service stores the theme. **Help translate** opens a separate [translation editor](http://127.0.0.1:4173/translate/#en) during preview. A single phrase is welcome. [Read the contribution guide](locales/README.md).

Välj **Inställningar → Tema** för att anpassa färger och logotyp per skärmprofil. Temat sparas i det krypterade valvet eller hos den lokala tjänsten. Under **Hjälp till att översätta** kan du [föreslå en enda rad](http://127.0.0.1:4173/translate/#sv) när förhandsvisningen körs. [Så här bidrar du](locales/README.md).

### Optional companion / Lokal tjänst

```sh
npm run setup:local
npm run start:local
```

Run `npm run pair` in a second terminal. Open [the companion](http://127.0.0.1:4178/) in an operator browser profile. Display the same URL in a separate, unpaired profile. Use a read-only token at the hidden prompt. Running both modes against one account requires a shared budget. Never paste a token into a command, issue or screenshot.

Kör `npm run pair` i en andra terminal och öppna [tjänsten](http://127.0.0.1:4178/) i en separat operatörsprofil. Använd en skrivskyddad nyckel vid den dolda frågan. Dela anropsbudgeten om flera enheter använder samma konto. Visa TV-vyn i en oparkopplad profil.

## Development / Utveckling

|Command|Purpose / Syfte|
|---|---|
|`npm run dev:demo`|Build and serve the synthetic tour / Bygg och starta demon|
|`npm run build:pages` · `npm run preview:pages`|Static site, app and demo at / and /NocLoop/ · Endast statiska filer|
|`npm run build`|Both editions, demo file, JSON Schemas and artifact scan / Båda lägena och filkontroll|
|`npm run check`|Types, lint, formatting and translations / Typer, kodstil och språkfiler|
|`npm test` · `npm run test:contracts`|Synthetic tests / Syntetiska testfall|
|`npx playwright install`|Install browser binaries once / Installera testwebbläsare|
|`npm run test:e2e` · `npm run test:pages`|Run after build / Kör efter byggsteget|
|`npm run diagnostics`|Local readiness without account data / Lokal diagnos|
|`npm run benchmark:vault`|After building, measure unlock and theme saves with 0 and 64 synthetic images / Mät upplåsning och temabyte i testprofiler|
|`npm run test:restarts`|After building, exercise clean process restarts in all three engines and the companion with synthetic data / Prova riktiga omstarter med testdata i tre webbläsare och i den lokala tjänsten|
|`npm run test:soak -- --hours 24`|Two concurrent synthetic real-time runs / Två parallella dygnstest|
|`npm run package:preview`|From a clean committed build, generate archives, SBOM and checksums / Lokala arkiv och kontrollsummor|

No credentials are required by the build or ordinary tests. See [Contributing](CONTRIBUTING.md) and [the operating model](docs/architecture.md). Milestones 03–05, including EmailJS, direct SMTP, signed webhooks and Teams, have separate approval and test requirements. They are outside this preview.

Created by **Johan Caripson** · [MIT](LICENSE). No affiliation with monitoring providers.
