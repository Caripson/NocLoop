# Verification register

## Optional AI connection · 30 December 2026

Synthetic tests on macOS exercised the real TypeScript MCP client and server over stdio with GitHub Pages-style HTTPS routing and with the local companion in Chromium, Firefox and WebKit. Checks cover an inactive grant, the confirmation window, all three tools, redaction, read counts, display scope and shutdown. Chromium also exercised two experimental WebMCP registrations. Run `npm run test:e2e -- --project=mcp` after building, with port 4197 free. The tests use no customer credentials or external AI service. Compatibility with a particular commercial assistant and its retention settings depends on the client.

## Earlier checks

The standard synthetic rehearsal now runs for six minutes. The limit for any single rehearsal is twelve hours. On 29 December 2026 the owner requested shorter tests. We stopped [six pairs of measurements](evidence/README.md) at 21:51 UTC. The longest lasted 8 h 43 min. All twelve logs are partial and excluded from completed runs.

A clean GitHub checkout of `67f8d0b` passed 192 browser checks across Chromium, Firefox and WebKit. The duration change in `ec824bd` passed 57 Node tests including 37 contract checks. The command rejected 12.001 and 24 hours before launching a browser. An 11-second check completed final readback in both editions. That check only exercised startup, timing and shutdown.

See [timing measurements and downloadable synthetic logs](evidence/README.md) for confirmed incidents, recoveries, reports and memory use. Each result applies to its listed build. The dated sections below retain the earlier tests and corrections.

Reviewed 2026-12-29 UTC. Region and account unknown unless listed. The local read-only provider test and public static preview were approved separately. Credentials, monitoring changes and real account data are excluded from publication. D = documented, I = inferred, U = unknown, S = synthetic. A documented field is not an observed response.

|Assumption · plan|Source / revision|Method and evidence|State and fallback|
|---|---|---|---|
|GET routes and envelopes · v3|[API](https://uptimerobot.com/api/v3/), [CDN spec](https://cdn.uptimerobot.com/api/openapi.yaml), [CLI](https://github.com/uptimerobot/uptimerobot-cli/blob/2a8f081f6200d37413b1efc4811a6a326c32b295/openapi/openapi.yaml)|Inspected schemas, CDN SHA256 216ddf0e436f0b8a5507e3cc163a618088fff70f77343b3f8134ee6156d41cda. data and nullable nextLink, numeric monitor and opaque incident cursors. Detail can lack monitor and type.|D. Join details only by exact previously verified incident ID and onset. Reject ambiguous input.|
|Status, cause, last success, interval · all|[v3](https://uptimerobot.com/api/v3/)|Status enums in filters, loosely typed responses, numeric cause, no reliable last-success field established. Check approved account against native history, timestamps and units.|I/U. Unknown encodings stay unconfirmed. Unknown last probe stays neutral even after explicit resolution.|
|Authorization and CORS · all|[v3 announcement](https://uptimerobot.com/blog/introducing-the-uptimerobot-v3-api/)|Browser support announced. Test browser-managed OPTIONS plus authenticated lists, pagination, detail and stats, errors and exposed headers on isolated target origin in three engines. See separate local evidence below.|D/U. Keep browser gate open. No proxy.|
|Account grant · all|[API](https://uptimerobot.com/api/)|Owner confirms read-only key. Check normal authorized GETs separately for installed and browser. No introspection or attempted write.|U. Stop on denied grant.|
|Quota · Free|[announcement](https://uptimerobot.com/blog/introducing-the-uptimerobot-v3-api/)|10/min documented. Verify exposed limits on ordinary traffic only. Never force 429.|D/U. Cap at 8, reduce with lower readable limit, wait 60s or more if timing absent.|
|Statistics and history · Free|[pricing](https://uptimerobot.com/pricing/), CDN above|90-day query bound does not establish retention or entitlement. Check 24h samples against dashboard.|D/U. Statistics optional. No derived probe votes.|
|Capacity · Free|[pricing](https://uptimerobot.com/pricing/), [interval](https://help.uptimerobot.com/en/articles/11360876-what-is-a-monitoring-interval-in-uptimerobot)|50 monitors advertised, typical five-minute checks. Verify actual monitor configuration and recheck behavior.|D/U. No seconds-level detection claim.|
|Use and distribution · all|[terms §14](https://uptimerobot.com/terms/), [fair use](https://uptimerobot.com/terms-fair-use/)|Read restrictions on redistribution and standalone resale. Recheck intended market and evidence permissions before release.|D/U. Customer account only, no resale, no external sends.|
|Hosting · Pages|[limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [origin storage](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy)|The public preview is on a shared hostname. The vault entry warns about shared browser storage. Never deploy a key. Test with synthetic responses on that host.|Dedicated HTTPS origin validation remains open for production.|
|KDF · web|[OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)|PBKDF2 SHA-256 at 600000. Measure unlock on reference hardware.|D/U. No downgraded fallback.|

## Four-service patrol · 2026-12-29 UTC

An ephemeral local Chromium profile on the project path exercised the read-only v3 connection. All four selected services supplied a current UP duration and daily charts. None supplied a verified last-success timestamp. All four remained neutral. There were 13 successful GETs across two polling windows, with a peak of seven per rolling minute. The first window supplied response samples, the next added matching uptime. A complete rotation at 1366 × 768 showed four distinct charts and returned to the overview without clipping. No real outage was induced. Real names, IDs, response bodies, screenshots and secrets were excluded from the record.

One provider series had a 66-minute separation between consecutive timestamps. The cause was unknown. The graph leaves that interval blank and explains missing samples below the time axis. Synthetic tests cover gaps, fractional averages, overlapping outages, priority preemption, manual chart navigation and recovery. The [four-service demo](https://caripson.github.io/NocLoop/demo/?tour=1#en) uses entirely fictional data.

## Public preview checks · 2026-12-29 UTC

The local build at `d171b94` passed 65 Node tests and 216 browser checks on macOS, with Chromium, Firefox and WebKit. Clean source extraction reproduced the site, companion and offline HTML files byte for byte. Static checks use JavaScript-disabled browsers for canonical and language links, sitemap entries, heading structure, descriptions, link previews, icon contents and indexing exclusions. A separate check monitors policy violations while opening each tool. Zod runs with dynamic code generation disabled.

The same revision built from a tracked source archive on Docker Desktop for Linux ARM64. A disposable unprivileged container with a read-only root, no external network, no extra capabilities and private temporary storage ran the companion with synthetic provider responses. On initial start and process restart, the diagnostic reported healthy, the five local asset requests succeeded and the unpaired operator request returned HTTP 401. The anonymous snapshot contained neither the fake key nor the private fixture name. A live Docker token mount and automatic host startup remain unverified.

## NL-01 trial / Användartest

[Facilitator guide, answer key and fillable forms](trial/README.md). No participants have been tested.

Recruit five first-time operators per mode. Prepare browser, network and monitored account. Start timer at landing or install guide, stop at first fresh sync plus complete rotation. Time imaging and account preparation separately. Randomize comparable tasks on native TV mode, Grafana playlist and this demo. Consider Uptime Kuma for teams running probes. From 3 m ask “Which service is affected, who owns it and what do you do next?” Record all three answers, seconds to a correctly scoped preview, wrong recipients and whether clearer instructions alone suffice. Target ≥4/5 within 15 min and ≥4/5 correct within 10 s per mode, zero misaddressed previews. If tied, reconsider routing before adding integrations.

|Anonymous run|Mode / comparison|Setup s|Service / owner / action correct|Response s|Preview s|Errors and instructions|
|---|---|---|---|---|---|---|
|Pending / Ej genomfört|—|—|—|—|—|—|

## Approved local read on 2026-12-29 · Node 24.24.0

Observed, one owner-confirmed read-only credential, account tier and region unknown. No induced faults. First read revealed two schema differences. Short terminal pages omitted nextLink and a monitor successor used /v3/monitors/ with a numeric cursor. Regression tests cover both. A full page without a terminator remains ambiguous. The API returned no reliable success timestamp. A resolved Downtime summary had string ID, numeric cause, linked monitor and parseable timestamp strings. Detail omitted monitor and type. No open event available to verify live onset or incident transitions.

After adaptation, six authorized GETs returned HTTP 200. Time to response headers in ms, one sample each: monitors 336, open incidents 84, bounded history 204, detail 103, uptime 122, response time 150. Readable quota 10, remaining 9 to 4, reset 60. No account data, keys or bodies retained in this log. Explicitly separate local measurements from hosted CORS, provider detection and DOM paint latency.

## Approved local browser origin · 2026-12-29

Observed on this Mac with the built static project path served over loopback HTTP. Fresh ephemeral profiles created encrypted vaults and connected directly to UptimeRobot. Chromium 161, WebKit 27.2 and Firefox 162 each completed two readable list requests. No proxy or CORS override. No snapshots, HAR or traces recorded. Firefox ran with an isolated Playwright test application profile root due to [macOS 27 startup issue](https://github.com/microsoft/playwright/issues/42768). The deployed HTTPS origin, CORS on error responses and a real open incident remain unverified. These samples do not certify Pages.

## Reproduction boundaries / Upprepa säkert

Ordinary tests use synthetic responses and a local static server only. Run opt-in reads solely with current account-owner authorization. Use a private, ignored .env file in the project root containing only UPTIMEROBOT_READ_ONLY_KEY with a dedicated read-only test credential. Disable debug logging, proxies and traces. Do not copy the file to CI, containers, archives or tickets. Delete it after testing if you own the file. Wait a full provider window plus margin between commands and coordinate other clients. No command intentionally exhausts the quota. These commands do not deploy.

* `npm run smoke:provider -- --approved` checks Node-side list, history, detail if available and optional stats.
* `npm run smoke:browser -- --approved` exercises fresh profiles on a locally served build. Run `npm run build` first. The harness stops after onboarding fetches without selecting services.
* `npm run smoke:cors -- --approved --engine=chromium` checks CORS headers and GET readability for one engine at a time using a separate diagnostic inside the built app's loopback page. Other choices are firefox or webkit. Do not run these commands concurrently. Do not assume loopback evidence transfers to Pages.

Standardtester får aldrig använda en riktig nyckel. Använd separata lästester endast med kontoinnehavarens tillstånd och skrivskyddad nyckel. Inaktivera felsökningsloggar och spårning. Låt kvoten återställas mellan kommandona. Lägg aldrig någon nyckel i en ärendetråd eller en byggmiljö. Mätning från lokal dator ersätter inte prov från avsedd Pages-adress.

## Local checks · 2026-12-29

At ed25c19, a fresh local Git clone installed with npm ci --ignore-scripts on Apple Silicon. TypeScript, ESLint, Prettier, 21 Node tests, the two Vite builds, package scan, standalone simulation, 39 Playwright cases across three engines, CycloneDX generation and four checksum validations passed. Automated accessibility checks cover the landing page, initial setup and demo. The viewport matrix includes 1920 × 1080, 3840 × 2160, 1080 × 1920 and 390 × 844. Manual TV distance acceptance remains open. Ten journal reopen cycles retained synthetic active episodes. Local pairing, reconnection, stale revisions, audience export, encrypted restore and explicit deletion were exercised. An isolated CLI setup with synthetic input created a 0700 directory and 0600 files. The placeholder appeared only in the credential file. With a synthetic provider, diagnostics returned ready and invalid Host, missing file and unauthorized operator requests returned 403, 404 and 401 respectively. Docker Compose config, the LaunchAgent plist and GitHub workflow syntax validated locally. No Docker engine, production deployment or paid workflow was started.

## Local cross-origin reads · 2026-12-29

Read-only diagnostic, temporary browser contexts, built app CSP, loopback HTTP. Rows show milliseconds to headers in route order. These are single samples. No authentication material or account data is stored. Readable quota means limit, remaining and reset headers were exposed on all seven responses. The Retry-After header on failures remains a synthetic case.

|Browser|Monitors|Next page|Open|History|Detail|Uptime|Latency|Result|
|---|---:|---:|---:|---:|---:|---:|---:|---|
|Chromium|247|175|204|205|183|226|223|Seven OPTIONS observed via CDP. All seven GETs readable, HTTP 200, quota visible.|
|Firefox|345|135|134|210|161|123|134|All seven GETs readable, HTTP 200, quota visible. OPTIONS not individually counted.|
|WebKit|185|134|154|145|134|127|175|All seven GETs readable, HTTP 200, quota visible. OPTIONS not individually counted.|

The diagnostic was run once per engine in separate rate windows after correcting the TypeScript execution mode. It is an opt-in check distinct from the user-interface flow. These results verify access from the temporary loopback origin only. Error responses, plan-specific access, preflight from the final HTTPS origin and authorized observations of a real ongoing episode remain open.

## Shared synthetic rehearsal · 2026-12-29

The deterministic demo and `fixtures/v3.ts` share 50 fictional monitors, three sites, two customers and one dependency. The adapter rehearsal samples the scripted events using a controlled wall clock, with a separate quota window for each observation. It preserves incident timestamps. It does not claim that polling the real account can detect every transition at demo speed.

* `node --import tsx --test tests/replay.test.ts` starts the actual companion on loopback with an injected GET fixture. It restarts between eight scenes, checks anonymous payloads and priority, retains unresolved incidents through HTTP 429 and verifies six durable reports from three episodes.
* `npx playwright test tests/replay.spec.ts` after a build restores an encrypted fictitious configuration into the production browser entry, supplies a synthetic key, then intercepts every provider call. Chromium, Firefox and WebKit showed the suspect warning, P2, dependent, P1, explicit lock, unlock under 429, child promotion, recovery and neutral UP.
* The separate provider contract test for 50 simultaneous resolutions exercises multiple real limiter windows under a manual clock. It verifies all 50 distinct detail links, refreshes the status lists and produces one opening and one resolution per episode. The fixture never contacts a monitoring account.

Båda driftlägena har körts med samma påhittade kundunderlag via sin vanliga adapter. Testklockan ger hämtningarna var sitt anropsfönster. Låst webbläsare, omstart av den lokala tjänsten och tillfälligt stopp i datakällan ingår. Resultaten säger inget om leverantörens faktiska detekteringstid.

## Installed display heartbeat · 2026-12-29

Real elapsed time, one sample per headless engine on this Mac. The production display from 6e0a0cb received a complete synthetic snapshot from a local SSE fixture. The connection stayed open without heartbeats. The test clock started after the first visible healthy row and stopped at the disconnected warning. The second interval started when the fixture became ready and ended when a fresh P1 service name appeared. No healthy rows remained while disconnected. See `tests/local.spec.ts`.

|Engine|Warning ms|Reconnection ms|
|---|---:|---:|
|Chromium|14,449|9,006|
|Firefox|14,367|8,508|
|WebKit|14,567|8,580|

Varje prov höll 15 sekunder till varning och 10 sekunder till återanslutning. Den andra lokala testslingan använder den riktiga tjänsten med syntetisk datakälla, parkoppling, avstängning och återstart. Fysisk TV och nätverket hos användaren återstår.

## Clean build, branding and language checks · 2026-12-29

* At 81fbcaa a separate GitHub CLI clone passed the checks, 30 Node tests and 51 browser cases. Reinstalling the extracted source archive from the npm cache with scripts disabled produced the same Pages file tree and standalone demo byte for byte. The CycloneDX inventory listed 26 components.
* At 22d1913 a fresh private clone on macOS, Node 24.24.0 and npm 11.21.3 passed installation with scripts disabled, npm audit, types, lint, formatting, 35 Node tests (27 in the contract subset), builds, scans and all 60 browser cases. Verified the preview checksums, actionlint, the launchd template and Compose configuration. No container was started.
* On an isolated copy of 22d1913 a one-line test language failed the complete-language check. A full file without a registry update failed too. After registry generation a synthetic third language with selected Finnish labels rendered in the browser app, profile selector, both demos and the local display in all three engines. A projected report used the selected test label. The fixture was never included as a shipped translation. An earlier browser assertion used exact label text on a select containing options. Targeting the accessible combobox name verified the selected value.
* WebKit exposed a delayed focus change when immediately searching after pagination. The updated editor moves focus with the change. Eight repetitions of both editor cases passed in WebKit. Opening invalid drafts preserved current work. The test only reads the GitHub link target. No issue was submitted.
* At 0c77203 the theme transfer tests saved a synthetic logo, colours and title from the browser and previewed the file on an inactive local screen. It was applied only after saving, survived reopening the local journal and stayed out of the main display. Unknown fields, remote images and unsupported versions were rejected. Initial portrait tests with eight neutral readings clipped the source strip. Reflow and paging adjustments kept it visible at 1080 × 1920, 1920 × 1080, 3840 × 2160 and 1366 × 768. Two display clients shared the same monitor and open-incident calls. These are viewport tests on the Mac.

Temafiler och översättningsutkast har provats med fiktiva uppgifter. En komplett språkfil kräver dessutom mänsklig granskning. De enda medföljande språken är svenska och engelska. Prov på en fysisk skylt och med en riktig arbetsgrupp återstår.

## Standalone and report checks · 2026-12-29

The two standalone files at 9ca9521 passed their content checks and checksums. Browser tests exercised the editor with network access disabled in Chromium, Firefox and WebKit. Each test created and reopened a one-line JSON draft, checked language switching and observed zero HTTP requests. An early artifact scan flagged an ambiguous translation key. The key was renamed and the original storage-use check retained.

Report tests use mutually distinct fake operator, customer and supplier fields. Replacing hidden values left the scoped output byte-for-byte identical in the installed renderer. Altered timing or a revoked destination prevented an export. Injected rendering failures retained readable text and allowed deletion of obsolete local images. In three browsers a simulated canvas failure disabled PNG and exposed the text alternative. The JSON export still used the reviewed scope. These tests do not authorize any delivery.

## Browser vault interaction timing · 2026-12-29

Headless Apple Silicon runs, five repetitions per cell, synthetic 50-service configuration, one browser at a time. The larger fixture includes 64 synthetic 1600 × 900 PNG records and 12,934,756 bytes of Base64 ciphertext. Measured from the form click to the first operator DOM after reload, and from saving a theme to the committed success notice. These include rendering and persistence costs. They do not measure the key derivation in isolation. No provider requests.

|Engine|Small unlock / save, ms|64 images at 943097f, ms|64 images, native encoding, ms|
|---|---:|---:|---:|
|Chromium 161|47 / 12|421 / 148|222 / 68|
|Firefox 162|10 / 6|634 / 380|272 / 117|
|WebKit 27.2|88 / 156|173 / 189|121 / 182|

Values are medians. The small column uses the updated build. The change uses the browser's built-in Base64 byte conversion when available. It retains the existing fallback and round-trip validation. Encryption, key derivation and the stored format are unchanged. Reproduce after a build with `npm run benchmark:vault` in an isolated checkout with Playwright installed. The resulting times are specific to this Mac. Measure again on each intended kiosk and operator device.

## Draft collaboration, stale displays and layout · 2026-12-29

A fresh GitHub CLI checkout of c6a9f15 passed the package audit, build, 39 Node tests and 72 browser cases. Two subsequent regression tests reproduced a theme save incorrectly clearing uncertainty after a suspended poll and a clock rollback appearing to save discarded changes. At 25ee42e, six repetitions of each case per engine passed. The rollback test submits using the keyboard because the clock banner can move a pointer target. After the fix, the second display must wait for an actual new read. Denied access, a cold credential and successful list reads now have distinct diagnostics. All subsequent requests in these tests were synthetic.

At e863b69 all 15 language-editor cases passed across Chromium, Firefox and WebKit. Offline contributors combined two German drafts, cancelled review, rejected invalid data and a different language code, chose between competing versions and downloaded exactly the selected text. The check observed no HTTP traffic. A separate local accessibility inspection of the review dialog at four sizes reported no automated violations.

A disposable third-language fixture used selected longer Finnish phrases and English fallback text in its test file. Its long neutral status pushed source information 70–356 pixels below the screen on desktop and portrait layouts. The initial repair passed the 105 combinations of three engines, five viewport sizes and seven scenes, including a separate local neutral display. The phone check allows scrolling vertically. The fixture is not a distributed language pack.

A second test combined 80-character Swedish service names with long instructions, a company title and a dependency. Incident content initially extended below the display and rapid arrow keys could reuse the previous page. The new layout and input handling passed 18 repetitions across three engines. All 50 names were reachable while paused on the live display, with a single monitor-list request. The focused run at 931e8ee exercised an additional denied audio context, touch navigation, reduced motion across both languages and rejected fullscreen. Physical readability, screen power management and audio output remain unverified.

### Held incident measurements

Headless Chromium 161 on this Apple M5 Pro, 1920 × 1080, the actual companion with the synthetic scene at second 35. After one second of settling, three consecutive ten-second intervals were sampled per build. Chromium DevTools Protocol Performance counters report accumulated renderer script and task time, rounded to milliseconds. The harness counted window keydown registrations separately. These are counts of registrations during the interval, not concurrent listener counts.

|Build|Script ms per interval|Task ms per interval|New keydown registrations|
|---|---|---|---|
|c6a9f15|42, 21, 20|286, 194, 190|617, 620, 621|
|931e8ee|1, 1, 1|17, 14, 22|0, 0, 0|

The held playlist used to change its timer on each render. It now resets only at the two transitions, while the actual incident clock continues updating. These small samples on a shared machine are diagnostics. They cannot certify energy use or kiosk performance.

Testerna använder fiktiva mätvärden och företagsuppgifter. De omfattar samarbete med lokala översättningsfiler, omstart, läsbehörighet, skärmarnas sidindelning och ett avbrott med långa namn. Jämförelsen ovan gäller tre intervall om tio sekunder. Den säger inget om fysisk läsbarhet på tre till fem meters avstånd.

## Browser image storage and migration · 2026-12-29

Compared d3613fb with the split storage implementation on the same Mac. Each engine restored a single encrypted file in a temporary profile. The first theme save converted the installed layout. Rows show the median of the next five reloads and saves. The instrument counts Base64 ciphertext submitted to IndexedDB add and put calls. Browser cache behaviour, physical disk writes and flash endurance were not measured.

|Engine|64 images before, unlock / save ms|64 images after, unlock / save ms|First conversion save ms|No images after, unlock / save ms|
|---|---:|---:|---:|---:|
|Chromium 161|282 / 94|312 / 10|70|61 / 8|
|Firefox 162|334 / 141|314 / 21|244|24 / 12|
|WebKit 27.2|130 / 198|141 / 171|201|112 / 189|

With 64 unchanged pictures a routine theme edit wrote one encrypted root of 78,284 bytes, down from 12,935,616. The conversion itself wrote 65 records totalling 12,941,852 bytes. No picture bytes were rewritten on subsequent saves. Unlock still authenticates every picture. An initial sequential prototype had a WebKit median of 209 / 246 ms. A follow-up test used batches of at most eight for authentication and checked all old row keys in the transaction. Timings vary with local load. No minimum speedup is assumed.

All three browsers preserved the old envelope when an injected quota failure interrupted migration after queuing the image inserts. A later successful edit preserved all pictures. Replacing a record ID behind the editor prevented the next write, even with an unchanged root and record count. Tests cover missing, swapped and truncated rows, targeted removal, portable backups, passphrase change and full vault deletion. The test data is fictional.

Webbläsaren kan behålla oförändrade rapportbilder när ett tema sparas. Provet mäter hur mycket krypterad text som skickats till IndexedDB. Faktiska diskskrivningar och slitage har inte mätts. Vid byte till en tidigare programversion behövs en kontrollerad säkerhetskopia från före uppgraderingen.

## Editing while monitoring, offline tools and mobile preview · 2026-12-29

At dd487cb Firefox reported a revision conflict when a background read completed during a theme reset. The change in 73cfe6d scopes a theme command to one named profile. An injected pause of the monitor response forced the collision. Three repetitions each of the reset and in-flight case passed in all three engines. The new incident and the theme survived reload. The local service test held the confirming list during a paired edit, rejected a stale reset, committed all three incidents, kept the inactive profile's colours and made one monitor request. Existing shared-screen and scope checks still apply.

The new offline theme file was tested with networking disabled. Each browser saved a fictional logo and colours, reopened the file and handed it to an already loaded, unlocked browser app with no provider account. All three kept the source warning visible. The static designer was tested in Swedish and English at 320, 390, 768 and 1440 px wide. Earlier checks exposed a clipped partial row on phones and lost keyboard focus after closing an enlarged preview in WebKit. The sample now uses five services per site. Focus returns to the initiating control.

Two attempts to run the complete suite had unrelated translation test failures. An edit during a local run compared a rebuilt 370-message test catalog to a prior 360-message bundle. An isolated checkout then exposed two overlapping test handlers for WebKit's draft replacement prompt. Both dialog decisions now finish before the next import begins. Ten repetitions in WebKit passed, followed by 21 translation and designer cases across three engines.

Den fristående temaredigeraren och översättningsfilen har testats utan nätverk. Ingen fil skickades in. Den installerade redigeraren kräver fortfarande en upplåst eller parkopplad operatör för att spara ett tema på en skärm.

The clean private 2ab7dba clone passed 45 Node tests (35 in the contract subset), 108 browser cases, the package scan, all six checksum checks, actionlint, the launchd syntax check and Compose configuration. The subsequent logo size check tested PNG, two JPEG headers and three WebP headers at 16 million pixels and just above. All three engines converted an actual JPEG and WebP to bounded PNGs offline. A simulated oversized header never invoked the decoder and left the selected logo intact.

## Review a translation on the display · 2026-12-29

A clean c501f86 GitHub CLI checkout passed the audit, 48 Node tests, the 36-test contract subset, 111 browser cases, offline file checks, both builds, all six checksums, workflow syntax, plist and Compose configuration. The logo decoder checks rejected a 4,001 × 4,000 test header without replacing the prior image. An offline review dialog was added after that checkout.

A WebKit regression test found that jumping from review to a distant line displayed the field but left focus on the document. The editor now waits for the native dialog to close. Both the offline and hosted cases passed three times per engine. The offline case checks the fictional patrol, P1 and recovery wording, unmapped fallback text, searching by the contributor's spelling, editing a line outside the previous filter, preserving the draft on Escape and a JSON round trip with zero HTTP requests. The two editor suites passed all 27 cases. None of the proposed wording was registered as an application language.

Vid granskning visas användarens egna förslag med fiktiva tjänster. Finsk exempeltext används för att prova flödet. Den är inte ett nytt utgivet språk. Det går att bläddra lodrätt på små mobiler. Prov vid 320, 390, 768, 1024 och 1366 pixlars bredd i Chromium visade hela skärmbredden utan sidledsrullning.

### Contributor path and archive rebuild

At 575891a the clean private checkout passed 48 Node tests, the 36 contract cases and 114 Playwright cases. The package audit returned zero findings. The workflow, plist and Compose configuration checks and all six SHA-256 checks passed. The source and Pages archives contained the same 149 tracked files and 49 site files as their inputs. Reinstalling the extracted sources from the local npm cache with scripts disabled, checking, testing and rebuilding reproduced both directory trees and all three standalone files byte for byte. The production CycloneDX inventory had 26 components.

In a temporary copy of the same commit, a partial Finnish proposal and then a complete but unregistered language both failed validation as intended. A disposable 370-message test pack combined 37 sample substitutions and English filler. After registry generation the suite passed 117 browser cases. Separate checks exercised the temporary language in both versions of the theme designer and demo, the browser app, a saved screen profile, local wallboard and report projection. Chromium, Firefox and WebKit showed no horizontal overflow in 105 combinations of five viewport sizes and seven scenes. The small-screen check allows vertical scrolling. No extra locale or contributor text was shipped.

Språkprovet använde ett tillfälligt testpaket. Det visar att ett granskat språk kan byggas in, väljas och sparas. Språklig granskning och läsbarhet på en fysisk skylt behöver fortfarande bedömas separat. Vid ombygge från källarkivet blev webbplatsen, den lokala appen och alla tre fristående filer identiska med originalbygget.

## Installed health command and staged files · 2026-12-29

At 1909843 the health command returned exit code 0 even when a test endpoint sent HTTP 500 with a valid-looking JSON object. The Dockerfile uses this command for health checks. The command at 43932f7 now fails on non-success HTTP, invalid schemas and negative readiness. Regression tests run the CLI as a separate process against successful, denied and unavailable synthetic upstreams and against malformed local responses. Only validated diagnostics are printed. The endpoint remains readable during an upstream failure.

A local staging check built with the Dockerfile's source file selection, installed packages from the local npm cache and copied just the runtime file set to a separate directory on macOS. The first fixture accidentally modified the journal's live revision and correctly failed with a revision conflict. Using a copied fixture, the real loopback service returned all assets, a synthetic incident and successful CLI diagnostics. Reopening its journal and rendering a 1600 × 900 panel succeeded. No Docker daemon, Linux container, mounted credential or host networking was tested.

Kommandot för driftstatus kontrollerar nu även att övervakningen är aktuell. Ett svar från en tjänst som saknar läsbehörighet ger felkod. Filerna i paketeringen har provats separat på Mac. Ett riktigt containerprov återstår.

## Process restarts with a saved theme · 2026-12-29

At 1909843 the [recorded run](evidence/restarts.jsonl) used real process restarts with persistent test profiles, synthetic data and separate one-minute quota windows. Three concurrent incidents on 50 services survived ten consecutive restarts in each browser engine and the companion. The fifth restart simulated a provider rate limit. Further restarts displayed recovery and then patrol. Each locked browser had to be unlocked. The logo, public title, exact palette, scope and six report images were checked. A separate 18-service profile retained its own scope without the logo.

The 12 restart samples per engine had the following times from process launch to the expected display. These include startup and scripted entry of a test passphrase. They are separate from incident presentation latency.

|Engine on Apple M5 Pro|Median ms|Maximum ms|
|---|---:|---:|
|Chromium|892.5|1717|
|Firefox|2148.5|4817|
|WebKit|1648.5|3087|

A separate 48-minute branded diagnostic at 2ab7dba used Chromium with the browser and local editions. Both recorded five incident takeovers, a simulated network interruption and one planned restart. Both finished without a crash or a failed check. This was a short rehearsal on the development Mac.

Med en testlogotyp och tre samtidiga incidenter fick varje webbläsare starta om tolv gånger. De sista två omstarterna visade återställning och därefter patrull. Skärmprofil, färger, logotyp och rapportbilder fanns kvar. Riktiga strömavbrott och fysisk kioskdrift återstår att prova.

## Display design and appearance · 2026-12-29

At 663f800 the three engines passed 132 browser cases, including profile colours, a manual Graphite selection, reset, keyboard focus, cross-tab changes and storage isolation in hosted and offline demos. The checked-in suite covers the system preference changing while the page is open and blocked browser storage. The company logo and palette stayed in place across local operator colour changes and a reload. Automated axe checks included six dark routes. A 320 px preview initially exceeded its height by seven pixels. The corrected layout expands on small devices.

At 1920 × 1080 Chromium measured a 48.22 px main status and a 28.03 px source label in the full-size simulation. At 3840 × 2160 the same labels measured 96.43 and 56.06 px. The layout tests check both languages, text sizes and overflow, including the 429 case. These measurements do not verify readability on a TV.

A separate visual sizing pass used 13 widths from 320 to 1920 px, three engines, both home pages with each example, plus guides, app, demo and editors. The first 507 combinations found 48 cases of excess bottom padding in the same simulated patrol panel. Reducing the padding removed all 48 on repeat. Static navigation also worked with JavaScript disabled at both root and project paths in both languages.

During development a running test used the new 378-message source catalogue against a 377-message build. The WebKit progress count assertion failed. Rebuilding before starting the suite cleared the mismatch. The same count remains a required check.

Valet av ljust eller mörkt läge har provats med systembyte, tangentbord, flera flikar och blockerad lagring. Demon och de fristående filerna sparar inget utseendeval. Kvar att testa är läsavstånd, fysisk skärm, långvarig drift på målenheten och skarpa webbadressen.

## First timed synthetic baseline · 2026-12-29

On dca9661 the previous UI ran with 50 simulated monitors in headless Chromium at 1920 × 1080 on this Mac. The two processes used real timers. The fixture alternated a minute of outage and a minute of recovery. The timing starts when the fake open-incident response is available, and ends at the second animation frame after the incident appears in the DOM. These figures exclude real provider detection, internet latency and monitor hardware.

|Edition|Timed frames|p95 ms|Max ms|Median steady CPU|p95 steady RSS|Highest requests in 60 s|
|---|---:|---:|---:|---:|---:|---:|
|[Browser](evidence/baseline/web.jsonl.gz)|100|287|390|1.80%|415.75 MiB|7|
|[Companion](evidence/baseline/local.jsonl.gz)|100|58|105|1.71%|363.41 MiB|6|

Both files contain 200 minute samples with no missing minute, crash, unexpected request or reported issue. Both observed 100 timed incident frames. In that earlier harness the last frame stopped the run before the slower half-second observer sampled it. The independent observer therefore counted 99. This version did not wait for the final recovery or read back stored reports. An earlier diagnostic using an inconsistent synthetic ID at resolution was discarded. The current benchmark requires a matching ID, confirmation times, all recoveries and a final readback. Run `npm run results -- docs/evidence/baseline` to reproduce the table.

Den första serien mätte hundra visningar av simulerade avbrott per driftform. En separat kontroll var en observation efter när körningen avslutades. Resultatet gäller en äldre version av gränssnittet på utvecklingsdatorn.

## Dense displays and translated warnings · 2026-12-29

A clean GitHub CLI checkout of 37c59a2 without an environment file passed installation with lifecycle scripts disabled, audit, static checks, 49 Node tests, the 36-test contract subset, 135 cross-browser tests and six checksums. Rebuilding the source archive reproduced all three offline tools and both distribution trees byte for byte. Actionlint, plist and Compose syntax checks passed. The Docker file selection was also staged on macOS, without running a container.

A temporary third catalogue substituted 45 longer Finnish test phrases and inherited the remaining 333 English messages. This is layout test data only. At 1080p the rehearsal with a warning and 18 services overflowed by 18 pixels in English and 128 pixels in the fixture. The corrected layout keeps opposite rows aligned and reserves space for the source and warning. After correction, 630 viewport, language and frame combinations passed in Chromium, Firefox and WebKit. An additional 324 fullscreen combinations exercised a missing wake lock. These are software viewport checks. Physical TV legibility is still a separate gate.

## English defaults and language labels · 2026-12-29

The default screenshot set now comes from the English root and unqualified app entry. The generator checks the document language and the language name shown in the header before taking each screenshot. Swedish guides link to a separate Swedish set. Added browser tests exercise English defaults with a Swedish browser locale, explicit choices across reloads, preserved display preferences, local profile separation, section links, static navigation with scripts disabled, canonical and alternate links, and translated social image metadata.

The first mobile accessibility pass found a language control with a mismatched accessible name and a command block requiring sideways scrolling. The title now comes from the visible control and commands wrap. All 12 targeted browser cases passed after correction. The full run passed 50 Node tests, the 37-test contract subset and 147 browser cases. A separate layout sweep checked 840 combinations across 20 viewport widths from 320 to 1920 pixels, seven entry points, two languages and three engines. No clipped control, wrong selection or document overflow was detected.

Den svenska versionen finns kvar under `/sv/`. Språkvalet visar det aktiva språket. Webbplatsen fungerar med tangentbord och utan JavaScript. Appen och de fristående verktygen kräver JavaScript.

## Private offline kit · 2026-12-29

A clean GitHub CLI checkout of b992c4a without an environment file passed the audit, 50 Node tests, the 37-case contract subset, 147 browser tests and the then-current six checksums. Rebuilding the source archive reproduced both distributions and the three tools byte for byte. A separate disposable copy with a test-only third language passed 150 browser tests and 105 additional layout checks. Finnish examples remain test data.

The offline start page links to the demo, designer and translation editor. It has no provider, account setup, persistence or network dependency. After adding the index, a test unpacked the ZIP in a path containing spaces and non-ASCII characters, compared its exact file list and file contents to the build and opened it with network access disabled. Chromium, Firefox and WebKit each passed 90 combinations of two languages, three preview states and 15 widths from 320 to 1920 pixels. All 18 round trips into the tools and back preserved the selection. The browser suite also tests blocked storage and mobile accessibility.

Offlinepaketet har en engelsk startsida med svenskt språkval. Testet kontrollerade även att de uppackade filerna fungerar utan nätverk.

## Language, templates and sound · 2026-12-29

In the default English screenshot set the example corrections and preview are now in English. Swedish comparisons in the editor are explicitly labelled. Opening **Help translate** from the language menu keeps the chosen language and drops unrelated section links. Tests cover a successful copy to a mock clipboard, clipboard rejection, missing clipboard support under file access, and review of an existing language while the editor runs in another. No system clipboard was used. Repeating the 840 viewport checks with the menu open on site pages found no clipped controls.

A blocked fullscreen message initially remained Swedish after switching to English. Reproduced in all three engines. The wallboard, vault and settings now translate outstanding messages on each render. A clean checkout of 063562c passed 50 Node tests, 37 of them in the explicit contract run, 162 browser cases, the package audit and eight checksums. The source archive reproduced all four standalone HTML files and both distribution trees byte for byte. The extracted ZIP passed 270 offline layout checks and 18 round trips. An isolated third-language fixture passed 165 browser cases and 105 additional layout checks. Only English and Swedish ship.

At 0a7c4bc the normal two-language suite passed 165 browser cases. A mock audio device checks the user gesture, a blocked or pending resume, a lead interrupted by a higher priority incident, duplicates, acknowledgement, snooze, retry and a simulated profile update that disables sound while the display is open. This tests program behaviour. Physical playback and audibility remain unverified.

The [first-use forms](trial/README.md) are blank. Each has three A4 pages and 102 form fields. Test copies filled with synthetic values were reopened, checked against both field values and rendered widget appearances, and visually inspected. These are preparation materials. No user trial or distance test has been counted.

## Appearance across process restarts · 2026-12-29

Two separate runs from 60997a8 used 50 synthetic monitors, a real companion process and three disposable browser profiles set to a Swedish device locale. Each run started with an English login, chose dark, switched to light on restart six and verified persistence across fresh launches. The [branded display](evidence/restart-branded.jsonl) kept its own colours, title and logo. The [default display](evidence/restart-unbranded.jsonl) followed the selected appearance. The anonymous local display used the system setting on its separate origin.

Each run had one initial launch and 12 real restarts. Three concurrent incidents survived the first ten restarts, including an injected 429 on restart five. Recovery and then patrol appeared on the final two restarts. Six report images per installation were checked. Timing starts before launching the companion child process and ends after the expected browser view is observed, including browser startup, appearance checks and scripted unlock. The browsers started in parallel. Initial setup is excluded.

|Engine on Apple M5 Pro|Branded median / max ms|Default median / max ms|
|---|---:|---:|
|Chromium|1053.5 / 3437|1200.5 / 1986|
|Firefox|2334.5 / 4677|2531.5 / 4257|
|WebKit|1873 / 4176|2084 / 3225|

These are cold-start timings on the development Mac. The incident timing budget uses a different measurement. The synthetic restarts do not validate device boot or a physical screen.

Båda färglägena klarade omstarterna. Företagsprofilen behöll sina färger medan standardprofilen följde användarens val. Tangentbordsstyrning och låsning testades i webbläsare. Fysisk TV, riktiga användare och omstart av själva datorn återstår.

## Cross-engine rehearsal · 2026-12-29

The first timed WebKit browser rehearsal rejected two image loads. An isolated image test showed that Playwright in WebKit passes a page's own local `blob:` images through its request interceptor. Blocking the locally generated SVG prevented two PNG captures. The synthetic harness now allows only same-origin blob images loaded with GET and continues to block unrelated traffic. Repeating one incident and recovery in WebKit and Firefox returned one confirmed incident, two reports, two valid PNGs and zero unexpected requests in each edition. No provider traffic was used.

Cross-engine logs count the nodes attached to the document separately from Chromium's total DOM counters. Unsupported heap or listener metrics are unknown. The results command now reports failure when a finished run contains a crash, an unexpected request, an invalid readback, a fixture budget breach or another recorded error. Old logs that predate the engine field were all collected using Chromium.

A comparison with a clean clone also found user and group names in the previous local tar headers and a checkout-dependent root name in the SBOM. The package now normalises those values. Neither archive was deployed.

## Screenshot language and appearance · 2026-12-29

The [English guide](en.md) and [Swedish guide](sv.md) now link to the same set of views in their own language. Each shows the language menu, translation editor, review dialog, standalone designer and saved display settings in both light and dark mode. Screen branding keeps the selected Ocean palette in both previews.

`npm run screenshots` inspected 44 browser views. Before capture it verified the document language, checked the active language label where present and read at least two visible text samples from each screen. These include the incident text inside the designer, review and starting examples. The four report images come directly from the synthetic report renderer. The guide tests check relative links, heading anchors, image file signatures and language parity in the repository and source archive.

An independent clone of `44932dc` produced seven byte-identical distributable files. All 67 site archive entries had the expected content, timestamp and normalised ownership. The component inventory matched after excluding only its generation time and unique serial number.

## Local connection recovery and link language · 2026-12-29

On the previous build a synthetic stream announced a newer revision without sending its snapshot. A delayed signal for the old revision then postponed the next connection past ten seconds. The warning was visible throughout the gap. The regression test now requires a full update before ordinary signals can extend the connection. The viewer warns on a gap immediately, or after twelve seconds of silence. A fresh request for the local data has a six-second retry interval, independent of provider polling.

The same silence test as above was repeated three times per engine. Each row gives the full observed range in milliseconds. One update was withheld, then an in-scope P1 snapshot was offered on the next ready connection. The other test sent mismatched signals without closing the connection.

|Engine|Warning after silence|Fresh view after readiness|Skipped snapshot checks|
|---|---:|---:|---:|
|Chromium|12,495–12,496|6,494–6,495|3/3|
|Firefox|12,478–12,487|6,003–6,012|3/3|
|WebKit|12,061–12,067|6,050–6,065|3/3|

A separate local operator could switch the pairing page and tab title to Swedish and back without changing the English TV. The site checks cover all six localised descriptions, the preview language and alternative text, canonical URLs and the actual dimensions of the simulated incident images. Tests ran against a local build. No page was submitted to a sharing service.

## Packaging and reduced refresh · 2026-12-29

On `6be50a5`, the static build bundled each of the twelve referenced wallboard examples once. The web output fell from 3,439,251 to 2,468,071 bytes. A temporary copy contained additional synthetic files in the screenshot, generated metadata and artifact directories. They were absent from the site and from the nine files staged by the manual release workflow. A file added directly to the built site stopped packaging before archive creation. The workflow shell step ran locally, without uploading anything. The local service build also worked with the entire screenshot directory absent.

A local profile previously stored the low refresh choice while its display still redrew on the connection check interval. In the regression test a simulated 1.8 seconds changed the old clock. On the corrected display the clock held, a fresh incident appeared before the next five-second tick, and the next tick advanced the clock. All three engines passed this controlled-clock test three times each. The watchdog and provider schedule remain independent of the display clock.

## Vault and browser storage · 2026-12-29

The browser meter counts the encoded ciphertext in the vault and its report images. The 32 MiB application budget includes room for metadata changes. Writes stop at 98% of that budget and the browser can run out of space sooner. The [browser origin estimate](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate) covers the whole origin and can be approximate. It cannot determine the number of pictures saved or the actual size on disk.

`npm run benchmark:vault` read the encrypted database back after six small edits, compared the meter to the stored values and recorded the following sizes in bytes. The sample contains 64 fictional report pictures. Each edit wrote one record with a median of 78,312 bytes in each engine.

|Engine|Encoded ciphertext|Origin estimate|
|---|---:|---:|
|Chromium 161|12,942,600|13,053,952|
|Firefox 162|12,942,600|13,074,432|
|WebKit 27.2|12,942,600|26,290,689|

A separate isolated test overwrote a single 128 KiB IndexedDB value 260 times. All six sessions retained one record of 131,072 bytes. WebKit estimated 32.51 MiB and Firefox 16.26 MiB in both temporary and persistent contexts. Chromium estimated 0.20 and 0.36 MiB respectively. The persistent WebKit test directory occupied 688 KiB before the browser closed. This demonstrates why the two measures are recorded separately.

In a local restore rehearsal the meter matched the authenticated records in Chromium, Firefox and WebKit. Each engine covered five widths between 320 and 1440 pixels in each language and appearance. All 60 layouts fit. Chromium’s four automated accessibility checks on the vault page reported no violations. These checks cover a subset of accessibility requirements.

## Language selection and reference text · 2026-12-29

The contribution editor has three separate choices. The interface starts in English. Its language sets the primary original. The contributor chooses a target by name or enters a custom language. A second original appears only after an explicit comparison choice, including when a search has a match in another language. Changing the interface preserves the draft and clears the comparison. Image generation checks the six visible source languages, the first three original phrases, the draft language and the selected interface before capturing the editor and its review.

A layout rehearsal used Chromium, Firefox and WebKit, English and Swedish interfaces, six draft states and 26 widths from 320 to 1920 pixels. It checked the default, German, Swedish, Brazilian Portuguese, Norwegian Bokmål and manual Canadian French selections. The first design placed two names in each option. Measuring the label and arrow showed that long options could be clipped. Each option now uses the language's own name. All 936 repeated checks fit, including the estimated selected label widths. Browser-based tests cover switching the interface and comparison, searching another language by choice, and preserving the name and code in offline drafts.

## Monitor selection and feedback · 2026-12-29

On `a94c6d5` a synthetic search for North showed two names. **Select all** also selected a third monitor belonging to another fictional customer. Its name appeared on the first wallboard. The same test now selects exactly the two visible monitors. After reload and unlock the third name remains absent. A separate companion test checked the anonymous display payload before restarting the service. In both tests provider traffic was simulated.

With 201 synthetic monitors on three pages, the operator could choose any 200. A bulk action that would exceed the limit was disabled. A refresh that removed a selected monitor before the first save required a fresh selection. The interface also clears its loading message on success or a provider error and identifies failed writes as alerts. The source view with 202 monitors passed 144 layout checks across both languages and appearances, three engines and 12 widths. A manual check caught a wrapping status code and an obsolete loading indicator. Both were corrected before the repeat.

The [latest process restart drill](evidence/restart-vault.jsonl) used `24ac6ad`. Three incidents survived ten restarts, including a simulated rate limit in round five. The next two restarts showed recovery and then patrol. All six reports and images were checked. Median times from process start through scripted unlock to the expected view for the twelve restarts were 1,385 ms in Chromium, 2,930.5 ms in Firefox and 2,323.5 ms in WebKit. These include startup and are separate from incident timing.
