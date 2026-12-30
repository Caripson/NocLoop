# First run

[Visit NocLoop](https://caripson.github.io/NocLoop/) or [try four fictional services](https://caripson.github.io/NocLoop/demo/?tour=1#en).

For live data, follow the [UptimeRobot account setup guide](https://caripson.github.io/NocLoop/guide/#account). Create an account or sign in, add an HTTP(S) monitor for your site and copy your **Read-only API Key** under **Integrations & API**.

GitHub Pages projects on this host share browser storage. Use a dedicated HTTPS host or a local installation for sensitive monitoring.

English is the default, including on devices set to another language. The globe menu shows the current language, abbreviated on small screens. Choose **Svenska** for [Swedish instructions](sv.md) and Swedish controls. A saved display uses its own language after unlock. Change it in **Settings → Displays → Language**.

## Choose a mode

| | Browser | Companion |
|---|---|---|
|Start|Open a trusted HTTPS site or the loopback preview|Install on a computer with Node.js 24|
|Tab closes|Polling stops|The running service continues while the host is awake|
|Restart|Unlock and wait for a current fetch|Start the service manually or at login. Each viewer reloads its scope.|
|Storage|Encrypted IndexedDB|Owner-only local files and a separate credential. Use full-disk encryption.|
|Alerts today|Visual, optional tested sound, manual exports|Same with report generation while the browser is closed|

A native provider dashboard may suffice for a simple status list. Consider Uptime Kuma to run probes or Grafana if existing dashboards are already useful. This project consumes measurements.

## Try the demo

If you received a ZIP file, extract it before opening **Start.html**. The language you select on the offline start page in [light](screens/offline-en-light.webp) or [dark](screens/offline-en-dark.webp) mode carries through to the tool you choose. Keep the four HTML files together. Each tool can also run independently. Save any changes as a file before going back.

See [README](../README.md) for setup. Run `npm run dev:demo` or open the self-contained `artifacts/NocLoop-demo.html`. It opens in English. Step between events or let the complete tour play for 100 seconds at 2×.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../screens/patrol-en.webp">
  <img src="../screens/patrol-en-light.webp" alt="Synthetic patrol">
</picture>

A suspect payment observation precedes a confirmed P2 in Gothenburg. A dependent terminal joins it. A separate P1 at another company takes focus on the shared display. Choose **Only B** to restrict the screen. Rate limiting leaves open incidents intact. The terminal stays visible after gateway recovery until its own explicit resolution.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../screens/incident-en.webp">
  <img src="../screens/incident-en-light.webp" alt="Outage">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../screens/recovery-en.webp">
  <img src="../screens/recovery-en-light.webp" alt="Recovery">
</picture>

## Connect monitors

1. Check who can publish to the entire origin. Paths on one hostname share storage. Use a dedicated profile on a trusted device.
2. Choose **Open app** and create a unique passphrase of 12 or more characters. There is no reset. Check persistence permission under **Vault**.
3. Under **Source** supply your own read-only v3 token. Confirm its grant. The application cannot determine whether a token can write. Never enter a main token.
4. Select a few monitors and start on a private display. Re-enter your passphrase under **Settings**. In **Services**, review public aliases, supplier names, roles, sites and instructions before showing the screen. Keep personal contact and account numbers in the dedicated private fields.
5. Under **Displays** choose services, language, IANA zone, playlist order, 5–300 seconds per view and the recovery hold. New profiles start empty. Switching profiles locks the vault. Enable attended TV only when someone can lock the device. Allow a sound test in the profile, then click the speaker on the display. A successful test enables a single cue when a new unacknowledged incident takes focus. Acknowledged or snoozed incidents stay quiet. Press the speaker again to mute. If playback is blocked, the warning stays visible and you can retry. Disabling the test in the profile stops sound in connected displays. Test again after a reload or unlock.
6. Check last fetch, then complete a rotation. Arrow keys move between items. Space pauses. Click the clock for UTC. Fullscreen may be denied. Escape exits. Lock when leaving.

You can select up to 200 services. During a search, **Select matches** and **Clear matches** only affect the rows shown. The counter includes earlier selections outside the search. Choose **Clear search** to review them before starting. If the matching rows would exceed the limit, narrow the search or choose individual monitors.

The first selection fills your first screen. Later additions only change the directory. Explicitly add them to the intended profile under **Displays**. Changing the customer removes the service from every display and clears its cached metric series. A service with retained incidents cannot be reassigned to a different customer.

For a slower display, turn on **Low refresh rate** in **Displays**. Both editions update the clock every five seconds instead of every second. New snapshots and connection warnings still interrupt the display immediately. This setting does not change the provider polling budget.

## Watch a patrol or stay on one service

In **Settings → Displays → Display mode**, choose **Overview and individual charts**, **Lists only** or **Single service**. A four-service screen starts with an eight-second overview, then shows one chart per service for ten seconds each. Grouped lists keep their order. A service in several groups gets one chart per rotation. Existing custom lists keep their schedule until you enable charts. Set each interval between 5 and 300 seconds.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screens/tour-en-dark.webp">
  <img src="screens/tour-en.webp" alt="Four services with reported state, time up, daily uptime and response traces">
</picture>

Select a row to hold the chart. Switch between 1, 6 and 24 hours, then point to the curve or focus it and press the arrow keys to inspect an actual sample. The four figures above remain on the daily window. Choose **Resume patrol** to continue or press **Escape** to return to the list. In full screen, the browser may use Escape first.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screens/chart-en-dark.webp">
  <img src="screens/chart-en.webp" alt="Web shop response time over 24 hours with a gap in the readings">
</picture>

**Reported up** means UptimeRobot returned UP. **Up for** shows how long it has reported that state. **Last OK** remains unknown when the provider supplies no verified success time. **Latest sample** is a response time reading. A blank section in the line means data is missing. **Fetched** refers to the last complete status refresh. Charts and uptime use spare quota, so the two can arrive on different polls.

Confirmed incidents in scope interrupt any view, including a fixed chart. Higher priority goes first, then open incidents rotate every ten seconds. Pick another incident for a full turn. After the last recovery, an automatic patrol advances to its next view. A paused or fixed chart stays selected.

## Light and dark mode

Open **Appearance** in the header. The icon shows a monitor, sun or moon. **Use system setting** automatically follows your device from the first visit. You can also choose [Light](screens/home-light.webp) or [Dark](screens/home-dark.webp). Escape closes the menu. Leave fullscreen to reach the header.

A manual choice is shared by tabs on the same origin in this browser profile. **Use system setting** clears the choice. In the isolated demo, offline start page and three standalone tools, or when the browser blocks storage, the change lasts until reload.

Displays with no custom theme follow this choice. A saved profile keeps its own colours so an operator can work in dark mode while a customer screen keeps its light palette. Choose **Restore default** and **Save theme** to return a display to automatic colours. This also removes the profile logo and company name.

### Compare the tools in both modes

|View|Light|Dark|
|---|---|---|
|Theme designer|[Light](screens/designer-en.webp)|[Dark](screens/designer-en-dark.webp)|
|Display settings|[Light](screens/theme-en.webp)|[Dark](screens/theme-en-dark.webp)|
|Language menu|[Light](screens/language-en.webp)|[Dark](screens/language-en-dark.webp)|
|Translation editor|[Light](screens/translate-en.webp)|[Dark](screens/translate-en-dark.webp)|
|Review on a wallboard|[Light](screens/review-en.webp)|[Dark](screens/review-en-dark.webp)|

## Display branding

**Without an operator account** choose **Try a theme** on the home page or open `artifacts/NocLoop-theme.html` on your computer. Add a logo and colours, switch between patrol, P1 and recovery with example services and expand the view to check it on a display. Choose **Download theme file** to keep your work. The designer keeps no changes when the tab closes. [See the standalone editor](screens/designer-en.webp).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screens/designer-en-dark.webp">
  <img src="screens/designer-en.webp" width="800" alt="The theme designer with a fictional company logo and payment incident">
</picture>

Open **Settings → Theme** in the browser or **Theme** as a paired local operator. Pick a profile and palette or enter background and accent colours with the picker or hex codes. The preview indicates any adjustments for readability. Incident and recovery status colours remain distinct. Add a public company name and a logo you have permission to display. Use the white backing for dark logos. Choose **Save theme**. To remove the customisation, choose **Restore default** and save.

Use a PNG, JPEG or WebP up to 4 MiB and 16 megapixels. Your device creates a fresh PNG up to 480 × 128 pixels and 24 KiB. It stays in the encrypted IndexedDB vault or in the companion's private data directory. It travels with configuration backups and is visible on screens for that profile. The original, filename and metadata are discarded. Reports exclude the logo. New profiles start without branding.

### Move a theme

Open **Move theme to another display** and choose **Download theme file**. The unencrypted JSON file contains only a format version, display title, colours, logo and the white backing option. Review it before sharing. On the other device choose the target profile, open the file, check the preview and choose **Save theme**. The same file works in both editions without a vault backup.

## Help translate

With **Review my suggestions** you can find your changes, jump back to a line and [see your wallboard wording with fictional services](screens/review-en.webp). Try the first three phrases in the patrol, outage and recovery scenes.

[Preview the translation editor](screens/translate-en.webp)

Choose **Help translate** from [the language menu](screens/language-en.webp) on the site, in the web demo or at the vault. Choose your language by name under **Translate into** and suggest one or more lines. The editor starts in English. Use **Compare with…** to show another language next to the original. **Save JSON file** keeps a draft on your device. **Open draft** lets you continue later. Select **Review my suggestions** to compare your changes with the current text. Use **Copy JSON** to paste your suggestions into a GitHub issue when you want to share them. The form requires repository access. The editor reads no monitoring data and submits nothing automatically. [Guide and example](../locales/README.md).

## Testing at a distance

The [field trial guide](trial/README.md) includes a printable worksheet and two fictional cases. Rehearsals stay separate from the first-use measurements. Save any completed copies outside the checkout.

## Triage and reporting

P1 precedes P2–P4. **Incidents** records acknowledgement, operator, notes, 15-minute snooze and local history. Select the maintenance zone, start, finite end and reason. Check the UTC preview and duration. Use UTC for skipped or repeated local times at daylight-saving boundaries. Switching zones reinterprets both times in the selected zone. Earlier outages remain visible. Muting never creates healthy status.

Unlock and open **Reports**. Select operator, staff or a pre-approved recipient view. External previews require a recipient, support route and approval before capture. Review permissions and audience again before any export. Files are unencrypted. Images are regenerated from approved fields. Text remains available on image failure. No automatic dispatch.

Compare the [operator report](screens/report-operator-en.webp) and [customer report](screens/report-customer-en.webp) for the same fictional event. Only the operator sees acknowledgement and mute times. API response age measures the interval between a complete fetch and report generation. Last successful probe time is separate and may be unknown. Read the text version before exporting because long labels can be shortened in the image.

## AI access

Choose **Settings → AI & MCP**. Check the service numbers and connect a trusted desktop client with `npm run --silent mcp:config`. If available, WebMCP works directly with a compatible browser assistant. The [setup guide](mcp.md) describes the three read-only tools and the data they share. Your client may retain results. Stop access with **Stop MCP**.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screens/mcp-en-dark.webp">
  <img src="screens/mcp-en.webp" alt="AI and MCP settings with sharing off and the local mapping for four fictional services">
</picture>

## Privacy and recovery

GitHub Pages receives ordinary hosting traffic and logs IP addresses. NocLoop operates no telemetry, incident or credential service. Your key travels directly to UptimeRobot over HTTPS. [UptimeRobot’s terms](https://uptimerobot.com/terms/) apply. Administrators, extensions and running scripts may observe an unlocked session.

The meter under **Vault** counts encrypted records and report images toward the 32 MiB vault limit. The browser may report a different size for the whole site. The limit does not reserve disk space. Leave room for updates and backups.

Save an encrypted backup in **Vault** using the current passphrase. Old archives still require their old passphrase after rotation. Test restore in an empty profile, reconnect the same account with a new read-only token and review services, profiles and recipient approval. Restores disarm external previews. Deletion leaves downloaded copies untouched. Without a valid backup and its passphrase, eviction, clearing storage or changing origins can cause permanent loss. See the [companion runbook](operations.md) for local recovery.

## Monitoring and integrations

NocLoop is a free dashboard for UptimeRobot. Your UptimeRobot plan determines how often your services can be checked. Refreshing NocLoop more often does not create new measurements. Keep your UptimeRobot alerts enabled.

On the project website, the first click on an UptimeRobot link lets you choose affiliate or direct links. Review the [list of pages](https://caripson.github.io/NocLoop/about/#uptimerobot) or change your choice under **Cookies & affiliate links** in the footer. If you register through an affiliate link and later subscribe, UptimeRobot may pay Johan Caripson a commission.

In a later release an optional customer-owned EmailJS account could process approved message fields through a selected mail provider while the tab runs. Their retention policies would apply. Direct SMTP, Teams and webhooks are later companion features. This version has no send path.
