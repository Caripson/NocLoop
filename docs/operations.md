# Companion runbook / Lokal drift

## Supported surface / Testläge

|Target|Status|
|---|---|
|macOS 27 arm64, Node 24|Partial. Synthetic companion, browser and journal integration tests. LaunchAgent definition checked, no persistent service installed.|
|Chromium, Firefox, WebKit|Automated headless checks. A viewport does not establish real TV performance.|
|Linux x64 / Windows x64|Installation instructions only. Verify permissions, clock, browser, native renderer and restart before use.|
|Raspberry Pi OS 64-bit, Pi 4 or 5|Proposed. No physical device or distance test. Pi 3 remains experimental.|
|Docker|Linux ARM64 container tested with synthetic data, network disabled and a read-only root. Check the real token mount and host permissions separately.|

Säkerställ att bara avsett konto har åtkomst till datorn. Kör inte som administratör. Öppna aldrig värdporten mot internet eller det lokala nätet. Ingen fysisk TV eller Raspberry Pi har verifierats. Plattformar märkta som oprövade måste kontrolleras lokalt.

## Common installation / Gemensam installation

Use a dedicated user with full-disk encryption. Install Git, GitHub CLI, Node 24.24.0 and npm 11.21.3. Put source outside the data directory. On Windows first create a personal, non-shared folder for data with inheritance disabled and give only your operating account and required system administrators access. Review ACLs with `icacls`. Node mode bits alone do not control Windows access.

Använd ett separat konto med krypterad disk. Installera verktygen ovan inklusive GitHub CLI. Håll källkod och lagring åtskilda. Kontrollera Windows-behörigheter manuellt. Kör i en tom arbetskatalog.

```sh
gh repo clone Caripson/NocLoop
cd NocLoop
npm ci
npm run setup:local
npm run start:local
```

Setup builds the local UI and prompts for a read-only token with hidden input. Never pass it in a shell argument. Files live under `~/.nocloop` or the explicit absolute `NOCLOOP_HOME` outside the checkout. The default `config.json` references `uptimerobot.key`. A process owner can read these files. On Unix require directory 0700 and files 0600. A mounted owner-only token can be supplied with `NOCLOOP_TOKEN_FILE`. If using it, run `npm run build:local` and skip interactive setup. The companion does not load .env. Loopback defaults to `http://127.0.0.1:4178/`. Set `NOCLOOP_PORT` in both terminals for a conflict. Only use the numeric loopback URL.

Första kommandot för lokal konfiguration frågar efter din läsnyckel utan att visa den. Tjänsten läser aldrig .env. Standardkatalogen är `~/.nocloop`. Nyckeln är separat men okrypterad på disk. Kör de här kommandona i en andra terminal med samma operativsystemskonto, katalog och miljö.

```sh
npm run diagnostics
npm run pair
```

`npm run --silent diagnostics` prints a JSON summary and returns exit code 0 only for a valid successful health response with a current sync and confirmed read access. Exit code 1 means the service is unreachable, the reply is invalid or monitoring is not ready. A valid summary is still printed when the service reports a problem. The Docker health check uses the same exit code. The HTTP endpoint can return 200 while reporting `ok: false`.

`npm run --silent diagnostics` skriver JSON. Returkod 0 kräver en lyckad hämtning och aktuell läsbehörighet. Returkod 1 betyder att övervakningen inte är redo eller att det saknas ett giltigt svar. Samma returkod styr hälsokontrollen för Docker. Ett HTTP-svar med status 200 kan innehålla `ok: false`.

In diagnostics, `ok` means the service has a current complete sync and working storage. `hasGrant` is true for a successful current read, false for denied access and null while access is unknown. A successful read does not establish that the credential is read-only. Check its permissions in your own account. `age` counts seconds since the last complete sync and is null if there is no usable timestamp.

I diagnosen betyder `ok` att tjänsten har en aktuell hämtning och fungerande lagring. `hasGrant` är sant om en aktuell läsning lyckades, falskt om åtkomst nekades och `null` om behörigheten är okänd. Kontrollera själv att nyckeln är skrivskyddad i ditt konto. `age` anger sekunder sedan den senaste fullständiga hämtningen. Vid okänd tid visas `null`.

1. Open a separate operator profile on the loopback address. Choose Pair and type the one-use code within 120 seconds. Session expires after 15 minutes. A new code invalidates the previous unused one. Five attempts per minute. Open the public TV view in another browser profile.
2. Select monitors and review aliases, service owners, customer boundaries, dependencies, next steps and display membership on a private screen. Set a conservative quota across all devices. The anonymous screen receives the active scope. Optional extra listeners can be declared while stopped under `displays` in config.json, for instance `[{"port":4179,"profile":"main"}]`. Use a valid profile ID from the private configuration. Each additional port has a fixed read-only profile. All OS users with local network access may still reach these displays. Only activate scopes safe to share on that device.
3. Close the operator window, then reopen the display and verify a fresh sync. Confirm the provider still alerts independently. Restart the process and check pending incidents. TV never needs the API token or pairing code. The service signals every five seconds. A visible, running viewer warns after twelve seconds of silence. If a heartbeat identifies a missed update, the display warns immediately. Only a fresh, complete snapshot can clear a lost connection. Reconnecting a screen uses the existing local data and does not request another provider poll.

1. Öppna en separat operatörsprofil på loopback-adressen. Välj Parkoppla och ange engångskoden inom två minuter. Sessionen löper ut efter 15 minuter. Använd en annan profil för TV:n.
2. Välj mätpunkter. Kontrollera publika namn och ansvariga, kundgränser, beroenden, nästa åtgärd och skärmens urval innan någon ser skärmen. Fler portar i `displays` visar en fast läsprofil. Använd bara innehåll som får delas på samma dator.
3. Stäng operatörsfönstret, öppna skärmen igen och invänta aktuell hämtning. Starta om processen och kontrollera att öppna incidenter finns kvar. Verifiera oberoende leverantörslarm även när hela datorn är avstängd. Tjänsten skickar en signal var femte sekund. En synlig, aktiv skärm varnar efter tolv sekunders tystnad. Om signalen visar att en uppdatering saknas varnar skärmen direkt. Det krävs en ny fullständig läsning från den lokala tjänsten för att återställa anslutningen. Det utlöser inget extra anrop till leverantören.

## Startup / Autostart

**Linux and Raspberry Pi OS.** Use a reviewed copy at `~/NocLoop`. Check `command -v node` and adjust the absolute executable and working directory in the service before enabling it. For user services login starts the service. Arrange a managed session or approved OS startup configuration for reboot without user login. The unit restarts after failure with a burst limit. On 64-bit Raspberry Pi OS with a labwc desktop, follow the [official kiosk procedure](https://www.raspberrypi.com/tutorials/how-to-use-a-raspberry-pi-in-kiosk-mode/). Install Chromium and curl, then add a single line `$HOME/NocLoop/packaging/kiosk.sh &` to the existing `~/.config/labwc/autostart`. Preserve existing lines. Review screen blanking, orientation, network clock and power supply. The retry page assumes port 4178. Alt+F4 exits Chromium. For a different desktop use its autostart settings.

```sh
mkdir -p ~/.config/systemd/user
cp packaging/nocloop.service ~/.config/systemd/user/nocloop.service
systemctl --user daemon-reload
systemctl --user enable --now nocloop.service
npm run diagnostics
```

För Linux och Pi, kontrollera först sökvägarna i tjänstefilen. En användartjänst startar normalt vid inloggning. Använd en förvaltad session om skärmen måste starta obemannad. Lägg till raden ovan i befintlig labwc-konfiguration. Skriptet väntar på tjänsten och visar en sida för nytt försök om starten inte lyckas. Kontrollera att skärmen förblir vaken. Avsluta med Alt+F4. Ångra genom att ta bort just den tillagda raden och köra `systemctl --user disable --now nocloop.service`. Ta sedan bort den installerade tjänstefilen och ladda om användartjänsterna.

**macOS.** Use a LaunchAgent only after the manual test. Copy `packaging/se.nocloop.plist.in` to `~/Library/LaunchAgents/se.nocloop.companion.plist`. Fill in PROJECT_DIRECTORY and NODE_EXECUTABLE with absolute paths. Check the file using `plutil -lint`. Load with `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/se.nocloop.companion.plist`. Test sign-out and sign-in. Reverse with `launchctl bootout gui/$(id -u)/se.nocloop.companion` and remove that copy. Launch the loopback address from login items. Exit the browser using Command+Q.

På Mac, prova först manuell start. Kopiera mallen, ersätt sökvägarna och verifiera filen. Starta och ta bort användartjänsten med kommandona ovan. Den körs vid inloggning. Lägg vid behov till TV-fönstret som inloggningsobjekt. Ta bort samma objekt för att ångra.

**Windows.** In Task Scheduler choose At log on, your own account, no elevation, absolute path to node.exe, arguments `--import tsx apps/companion/cli.ts start` and the project folder as Start in. Configure up to three retries with one-minute delay. Launch the browser with the numeric loopback URL in a separate startup shortcut. Exit using Alt+F4. Remove the shortcut and disable the task to reverse.

I Windows Schemaläggaren, välj vid inloggning, eget konto utan administratörsrättigheter och absolut sökväg till node.exe. Ange argument och arbetskatalog enligt ovan. Välj högst tre omstarter och en minut mellan försöken. Ta bort webbläsargenvägen och inaktivera uppgiften för att ångra.

**Docker.** Run only on a trusted host. Prepare an owner-only key file outside the build context accessible to container UID 1000. Verify mapping on the actual host, especially Docker Desktop. Never broaden permissions to fix a mismatch. Review the compose bind mount. The container listens on its internal interface. The host publishes only to 127.0.0.1. Do not join other services to its private bridge. Use a protected state volume. Do not run native and container polling simultaneously on the same account without explicit budget allocation. Use an empty Compose environment file to avoid loading local developer secrets.

```sh
docker compose --env-file /dev/null config --quiet
docker compose --env-file /dev/null up --build -d
docker compose --env-file /dev/null exec nocloop npm run diagnostics
docker compose --env-file /dev/null exec nocloop npm run pair
docker compose --env-file /dev/null down
```

För Docker, använd en separat skyddad volym och montera filen skrivskyddat. Kontrollera UID 1000 och bindningen till värdens loopback. Använd en tom fil i stället för /dev/null på Windows. `down` behåller datavolymen. Radera aldrig volymen före verifierad säkerhetskopiering.

## Recovery, rollback and removal / Återställning och avinstallation

**Browser** · Save an encrypted backup and verify it in an empty browser profile before upgrading. Keep that file and the matching build. The first save with report images updates the installed vault automatically. Leave space for a second copy during conversion. Older builds cannot read the split image records. For rollback, use the matching pre-upgrade backup in a new profile, enter a fresh read-only key for the same account and review recipient approvals. Keep the original profile untouched until the restored display has synchronized. Never copy individual IndexedDB records.

**Webbläsare** · Spara en krypterad kopia före uppdatering och prova den i en tom webbläsarprofil. Behåll kopian och motsvarande programversion. Vid första sparningen med rapportbilder delas valvet automatiskt upp i flera krypterade poster. Lämna utrymme för en extra kopia. Äldre versioner kan inte läsa de nya posterna. Vid återgång använder du kopian från före uppgraderingen i en ny profil. Lägg in en ny läsnyckel till samma konto, granska mottagare och kontrollera aktuell hämtning innan du tar bort någon tidigare profil.

* Stop native polling with Ctrl+C or its service manager. Copy the full stopped data directory to encrypted owner-only storage, including `snapshot.v1`, `events.v1`, `window.v1`, `config.json` and `images/`. Keep the key separately. Exclude pairing codes and the writer lock. Record the commit. Restore to a new owner-only directory with the matching software, then provision a fresh key for the same account. Verify a fresh sync, profile and unresolved incidents. Never run two writers. Provider scope changes require a clean data directory. Use setup again with the service stopped to rotate credentials.
* Create a separate checkout for an upgrade. Run the clean build and tests before switching startup paths. Keep the prior checkout and matching data backup. For rollback, stop the new instance, restore the previous matching files to a separate directory and switch startup paths back. Never downgrade a newer schema in place. Remove autostart before uninstalling. Revoke the API token, then remove only the intended checkout and stored data after deciding which records must be kept.
* A short final frame is truncated to the previous validated length and reported in diagnostics. An invalid checksum, interior damage, incorrect owner, second writer or failed flush is a stop condition. Preserve a private copy first. Check disk and ownership. Restore from the last verified backup instead of deleting the journal. If the service is unreachable, verify address, version and port. On 401/403 rotate a verified read-only key. On 429 wait for the displayed deadline. A browser fetch failure alone cannot distinguish network policy from CORS. Keep visible unknowns and use the native dashboard until resolved.
* Stoppa tjänsten före säkerhetskopiering. Kopiera konfiguration, journal, anropsbudget (`window.v1`), ögonblicksbild och bilder till en krypterad plats. Håll nyckeln separat. Ta inte med parkopplingsfil eller skrivlås. Testa återställning i en tom, privat katalog med samma programversion. Ange ny läsnyckel till samma konto. Kontrollera öppen incident och vald profil efter en aktuell hämtning.
* Uppgradera i en ny katalog med nybyggd kod. Behåll tidigare version och motsvarande data. Vid fel, stoppa den nya processen och byt tillbaka både program och lagring. Avinstallera genom att ta bort autostart, spärra nyckeln och därefter radera bara avsedda filer efter granskning av bevarandekrav.
* Vid avbruten sista post återställs senaste kompletta läge. Vid inre skada, full disk eller felaktiga rättigheter ska journalen bevaras för utredning. Kontrollera disk, ägare, adress, port och klocka. Återläs den verifierade kopian. Vid 401/403, kontrollera nyckeln. Vid 429, vänta till angiven tid. Nätfel kan bero på nätet eller webbläsarens åtkomstregler. Använd leverantörens vy under tiden.

## Move browser settings to a companion / Flytta inställningar

Use an encrypted portable backup from the browser. Review the labels and permissions first. On a stopped installation with an empty data directory provision the same account with `npm run setup:local`. Before the first start, use `npm run import:local -- /absolute/path/to/backup.vault`. Enter the vault passphrase only at the hidden prompt. This imports service mappings and display configuration. Credentials, images, incident history, current measurements, maintenance, external approvals and unattended unlock are excluded. Existing monitored configurations cannot be overwritten.

Granska publika alias och spara en krypterad kopia i webbappen. Förbered en ny lokal installation med samma konto. Kör importkommandot ovan innan du startar tjänsten för första gången. Skriv lösenfrasen enbart vid den dolda frågan. Bara inställningar och tjänstekopplingar följer med. Mätvärden, historik, bilder, nycklar, underhåll och godkännanden överförs inte. Befintliga bevakade installationer kan inte skrivas över.

### Optional independent display supervisor / Frivillig skärmbevakning

For a prepared desktop with a running local service, use `npm run kiosk` instead of the simple shell launcher. Install the matching Chromium using `npx playwright install chromium` or set NOCLOOP_CHROMIUM to a reviewed absolute path for system Chromium. Browser sandboxing must be available. The supervisor uses an ephemeral unpaired profile, allows only same-origin display GETs and checks a visible clock from a separate Node process. It tries again after a stalled clock, renderer failure or pairing navigation, up to three retries in two minutes. Closing the window normally exits. Only the watchdog state machine has automated tests. Verify the graphical session and browser executable manually. No supervisor is enabled by installation.

För en skärm med grafiskt skrivbord kan du i stället välja `npm run kiosk`. Installera Chromium enligt ovan. Övervakaren använder en separat tillfällig läsprofil och kontrollerar att klockan på den synliga skärmen går. Efter tre omstarter inom två minuter stannar den. Stäng fönstret för att avsluta. Testa grafiskt läge på den valda utrustningen. Ingen autostart aktiveras av installationskommandot.

## Rehearse a restart or change of display colours

Build first with `npm run build` and install the matching Playwright browsers. All commands below use temporary profiles, a simulated provider and a dedicated local data directory. They do not read the installation or its credential.

`npm run test:soak` uses six minutes by default. Fractional hours are accepted. `--transitions` uses a 3.65-hour time limit by default and stops once the requested cycles are complete. All runs are capped at 12 hours. Use the shortest duration that covers the question you need to answer.

|Command|What it exercises|
|---|---|
|`npm run test:soak -- --hours 1 --branded --cycle-appearance --low-refresh`|Check both editions with a saved company theme, five-second clock updates and an operating system that switches colours every three minutes. The test verifies the saved profile on readback.|
|`npm run test:restarts`|Confirm an English first run even on a simulated Swedish device. Restart three browser processes and the local service through an outage, a rate limit and recovery. Verify that manually selected light and dark modes survive process exits and that a saved company palette stays fixed.|
|`npm run test:restarts -- --unbranded`|Repeat without a company theme. The browser wallboard must follow the saved choice. The anonymous local display must follow the simulated operating system.|
|`npm run test:soak -- --hours 1 --cycle-appearance`|Use two opposite colour schemes, switching every three minutes. Check the header, wallboard colour, language and source visibility while simulated incidents, partitions and restarts occur. Add `--branded` to hold company colours fixed.|
|`npm run test:soak -- --engine firefox --hours 3.65 --transitions --cycle-appearance`|Measure 100 synthetic takeovers and their recoveries with a real polling interval. Select `chromium` (default), `firefox` or `webkit`.|
|`npm run results -- artifacts/soak-RUN`|Replace RUN with the generated number. Read the completion state, sample counts, timings, image checks and resource usage. When testing just one edition, put the same `--mode web` or `--mode local` before the folder.|

For a browser run, `peakStorageMiB` is the highest available storage estimate for the entire origin. For a local run it covers the data directory, including the journal before compaction. From the storage meter update, `vaultBytesAtReadback` gives the total encoded ciphertext size of authenticated IndexedDB records at the end of a browser run. Earlier logs and local runs leave this value unknown. The two measurements cover different data and time points.

The timing log identifies the engine and version. `blankMiB` samples the harness and an empty tab once before navigation. The full process tree is still counted after the one-hour warm-up. `connected` counts nodes attached to the document. Chromium also exposes heap, total DOM nodes and event listeners via CDP. Missing measurements are unknown. They stay null in the summary. Process-tree RSS sums resident pages, can count shared pages more than once and may omit helpers outside that tree. Measure on the target machine before sizing a kiosk.

Use `finished` to check that the run ended and `failed` to check for errors. The summary exits unsuccessfully on a recorded failure, unexpected request, crash, failed readback or a rate over the fixture budget. Check missing samples, resource drift and latency separately. Treat an interrupted run as partial evidence. A short timing run alone cannot establish sustained stability.

The restart drill uses 13 rounds about one minute apart. The first six use the dark setting. The next seven use the light setting. Browser automation measures rendered styles and process state. Physical display, power, contrast at a distance and autostart still need a separate trial.

Testerna använder fiktiva mätvärden och separata profiler. Ett vanligt test tar sex minuter. `--transitions` har som standard en tidsgräns på 3,65 timmar och avslutas när cyklerna är klara. Övre gränsen för varje körning är 12 timmar. Med `--unbranded` följer skärmen det valda utseendet. Med `--cycle-appearance` växlar den simulerade enheten mellan ljust och mörkt var tredje minut. Testa också på den riktiga skärmen.

### Device measurements

Run the two editions separately on the reference display. Start with `npm run test:soak -- --mode web` and repeat with `--mode local`. If comparing the first and last hours after warm-up, allow at least three hours in total per run. Check that the host provides process and temperature data before leaving it unattended. Keep a separate record of the board model, RAM, OS image, power supply, cooling, screen and viewing distance.

On Raspberry Pi OS the harness can use the installed `vcgencmd` in `/usr/bin` or `/opt/vc/bin`. It reads `measure_temp` and `get_throttled` once per minute. The temperature is the [SoC reading](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#measure-temperatures). For the [firmware flags](https://www.raspberrypi.com/documentation/computers/os.html#get_throttled), the summary counts samples showing active limits or undervoltage. The two history fields are bit masks from the first and last readings. They may reflect events before the run. Compare them with the minute samples. A sample count is not a count of separate episodes.

On macOS only the thermal warning status is read. An unavailable sensor stays unknown. The harness does not install software or request elevated privileges. Hardware acceptance remains open until the target system has been measured.

### Mätningar på enheten

Kör driftformerna var för sig på referensskärmen. Prova först en kort körning och kontrollera att mätvärdena går att läsa. Anteckna kortmodell, minne, operativsystem, strömförsörjning, kylning, skärm och läsavstånd separat.

På Raspberry Pi OS hämtar testet om möjligt systemkretsens temperatur och aktuella begränsningar varje minut via `vcgencmd`. Historikflaggorna kan gälla händelser före testet. Jämför första och sista avläsningen med minutvärdena. På macOS registreras enbart varningsstatus. Saknade mätvärden är okända.
