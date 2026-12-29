# Release checklist / Inför utgivning

This document confers no publishing authority. No Pages URL, DNS record, token, outbound channel or billing change is required for development. The proposed project path is for route testing and remains a placeholder. Public distribution is a later milestone.

Den här checklistan är inget publiceringsbeslut. Ingen domän, DNS-ändring, betalning eller skarp driftsättning behövs för utveckling. Projektsökvägen är ett testexempel. Offentlig distribution kräver separat beslut.

1. Review name and rights in target markets (PRV, EUIPO, TMview, WIPO, similar spellings, registries and classes 9 and 42). Check licenses, native binaries, icons, fonts, example data and SBOM. The working name is replaceable in brand.ts. Verify provider terms, evidence rights, hosting restrictions, per-origin ownership and release permissions. No affiliate links, pooled API accounts or resale.
2. Resolve [verification](verification.md) gates. Bring a dedicated reviewed HTTPS origin. GitHub Pages projects on one hostname share storage. Never put tokens or passphrases into GitHub secrets, repository variables, build arguments or workflows. Review all scripts serving that origin, including error pages. Test policies and effective headers on the real host.
3. On a clean checkout run the exact commands in the verification workflow. Inspect `dist`, `dist-local`, offline simulation, theme designer, translation editor, JSON Schemas, CycloneDX SBOM and checksums from `npm run package:preview`. Inspect the tar manifests, unpack into new directories, confirm no environment or data files and verify links. Keep a known-good prior build and matching configuration backup. Verify clean installation and downgrade using a copy.
4. Require the owner's explicit publication decision. The Pages workflow is manual only. After review, a repository administrator must protect the github-pages environment, set NOCLOOP_SITE_URL to the approved HTTPS base with trailing slash and set NOCLOOP_PAGES_APPROVED to the exact reviewed main SHA. Manual input must match. Only the deployment job obtains Pages write and OIDC. Remove approval after deployment. Do not select or attach a domain implicitly. Keep publication, tags and GitHub Releases disabled until explicitly approved.
5. On the approved origin check both languages, deep links, simulated tour, app startup and a newly created vault. With independent read-only authorization, check preflight, GET, quota exposure, locked reload, scopes and delivery isolation. Preserve sanitized outcomes only. Do not force provider outages. On failure suspend public access if exposure is suspected, revoke affected credentials, restore the previous reviewed artifact through the protected environment and repeat smoke tests. For an incompatible origin or storage downgrade, restore the corresponding encrypted backup into an empty profile.
6. Run 24 continuous hours per mode for MVP and 72 per release candidate on agreed hardware. For a trusted workstation run `npm run test:soak -- --hours 24` or `72`. Never expose a private runner to pull requests. The harness writes JSON lines per mode under ignored artifacts. Inspect misses, health, partition response, restarts, CPU and RSS after warm-up, growth, storage, DOM and timing. Check [device measurements](operations.md#device-measurements), record any missing sensor readings separately, and include wall-distance observations and device metadata. Use `npm run test:soak -- --hours 3.65 --transitions` for the separate 100-takeover test. Double animation frames estimate browser presentation delay from synthetic source readiness. They cannot establish panel latency or real probe detection.

### Archive checks

The site build records a digest outside the web root. Packaging checks all paths and bytes against this digest. If they differ, inspect the changes and rebuild from the reviewed checkout. Only the twelve referenced fictional examples appear in the web build. The manual release workflow verifies and saves only the eight files listed in `SHA256SUMS` and the manifest itself. Regenerate the JSON Schemas locally with `npm run build`.

Paketet kontrolleras mot en kontrollsumma från webbbygget. Granska eventuella ändringar och bygg om från den granskade koden. Den manuella utgivningen sparar endast de åtta kontrollerade filerna och `SHA256SUMS`. Skapa schemana lokalt med `npm run build`.

Build a clean revision with `npm run build` and `npm run package:preview`. Use a version of Git with `git archive --add-file` and `--mtime`. The site archive contains the sorted regular files from `dist` with the commit time and a standard archive owner. The root component in the CycloneDX report uses the configured product name. Each SBOM retains its actual generation time and unique serial number, so its digest changes on rebuild.

Verify the archive manifest and the exact unpacked contents in an empty directory. Check `SHA256SUMS` against the files from the same package run. Never include a populated user trial form or files from a live installation.

### Offline ZIP

The versioned ZIP contains one folder with `Start.html`, the three tools and `LICENSE`. Check the package checksum before opening it. Extract into a fresh folder. Compare each HTML file to its individual checksum, disconnect the network and open `Start.html`. Check both languages, both colour modes and the three simulation views. Open each tool from the start page and return using the browser's Back button. No saved settings, reports, draft files or accounts belong in this ZIP.

Kontrollera ZIP-filens kontrollsumma och packa upp den i en tom mapp. Öppna `Start.html` utan nätverk. Verifiera båda språken och utseendena, de tre exempellägena och samtliga verktyg.

### Cold starts / Kallstarter

After `npm run build` and browser installation, run `npm run test:restarts` on a trusted machine. Allow about 13–15 minutes. A fresh temporary directory holds three disposable persistent browser profiles and one local journal. Each browser opens the same temporary loopback origin on every boot. The installed service uses a new Node process and an anonymous Chromium display. The harness stops each process cleanly and waits at least 61 seconds between rounds. It uses 50 fictional monitors, simulated GETs and real clocks. The browser vault must start locked.

The initial boot establishes three simultaneous open incidents. The next ten restarts must retain them, including the fifth restart with an injected 429. Two further starts check recovery, then return to patrol. Each round verifies the logo, colours, scope, visible state, durable incident and report counts, onset dates and report images. Browser timings include launch and automated unlock. Keep the results separate from incident presentation delay, crash recovery, OS startup and power-loss testing.

Kör `npm run test:restarts` efter bygge och installation av testwebbläsarna. Provet startar om alla tre webbläsarna och den lokala tjänsten med tillfälliga profiler och syntetiska data. Tio omstarter sker under ett avbrott, två till visar återställning och återgång till patrull. Provet tar ungefär en kvart. Varken datorn eller användarens webbläsare startas om.

### Synthetic display check / Kontroll med testlogotyp

After building, `npm run test:soak -- --hours 3.65 --transitions --branded` adds a synthetic company name, colour and logo through both editors. The local operator pairs separately and closes before measurement. The test checks the visible identity every half second, waits for 100 takeovers and 100 recoveries, then reopens the encrypted browser data and local journal. Each event must retain its monitor, timestamps and exactly one opening and one recovery report. Only counts enter the log. For a short functional check use `--count 1 --hours 0.1` in place of the long duration. It is not a performance result. Use `npm run results -- artifacts/soak-<id>` to inspect both modes.

Without `--transitions` the real-time endurance run also checks all generated incident IDs and their reports at shutdown. The source stops advancing before that read. A still-open event has one report, a resolved event has two. Concurrent incidents share one visible takeover. An absent verification block in older logs means the readback did not run.

The clock starts at the simulated monitor response. `sourceToFrameMs` runs from the open incident list becoming available to a second animation callback. `confirmationToFrameMs` starts at the timestamp accepted by the application, which the harness reads from the source strip and checks against the saved incident. Results split the delay at list readiness, confirmation and DOM change. The half-second observer is independent. Reopening also checks the latest 64 browser images and the local image index within the storage limit. It compares identifiers, phase and time and checks the 1600 × 900 PNG header and end marker. Inspect the visual contents separately. Missing fields in prior runs mean the measurement was unavailable.

Välj `--branded` för att kontrollera en skärm med fiktiv logotyp, namn och egna färger. Testet läser tillbaka incidenter och rapporter från valvet respektive journalen. Även det vanliga långtestet kontrollerar att varje öppen incident har en rapport och att varje avslutad har två. Flera samtidiga incidenter kan synas i samma vy. Kontrollera antalet visade avbrott, återställningar och sparade rapporter samt att `verified.mismatches` är noll. I äldre loggar betyder `verified: null` att någon separat återläsning saknas.

`confirmationToFrameMs` mäter från den bekräftelsetid som visas och sparas till webbläsarens andra bildcallback efter vybytet. `sourceToFrameMs` utgår från när listan med öppna incidenter blev tillgänglig. Den verkliga detektionstiden och fördröjningen på en fysisk TV kräver egna prov. Vid återläsning kontrolleras även kopplingen mellan rapporter och PNG-filer, bildmått samt filslut. Granska motivet separat. Webbläsaren behåller som mest de 64 senaste rapportbilderna.

## Svensk checklista

1. Kontrollera namn, liknande märken, klasser, licenser, rättigheter och nya leverantörsvillkor. Granska alla beroenden, bilder och typsnitt.
2. Stäng verifieringspunkterna. Säkerställ ett betrott, isolerat HTTPS-ursprung. Läsnycklar och lösenfraser får aldrig finnas i byggmiljön.
3. Bygg från ren utcheckning. Kontrollera arkivinnehåll, kontrollsummor, uppgradering, återställning och tidigare fungerande version. Kör 24 timmar per driftform för MVP och 72 inför lansering. Dokumentera hårdvara, temperatur, avvikelser och mätmetod. Prov på en dator ersätter inte TV eller Pi.
4. Invänta ägarens uttryckliga godkännande. Skydda miljön och granska exakta commit-ID:n, webbplatsadress och behörigheter. Endast publiceringsjobbet får rätt att ändra Pages. Återkalla engångsgodkännandet efteråt.
5. Prova landningssida, app, upplåsning, direktanslutning och demo på verklig adress i båda språken. Vid fel, återgå till föregående granskade artefakt och verifiera på nytt. Vid risk för exponering ska åtkomst stoppas och berörda nycklar spärras.
