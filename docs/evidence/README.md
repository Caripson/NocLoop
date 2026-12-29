# NocLoop test evidence

These measurements use fictional services. The [verification register](../verification.md) separates them from the authorised read-only provider test. All times are UTC. Each compressed log contains the tested commit, platform, engine, fixture seed, viewport, minute samples and a concluding record. No account data, machine name, logs from a live provider or report contents belong in this directory.

## Incident timing

The tests use 50 simulated monitors, real polling intervals and 100 outage and recovery cycles per edition. Each cycle includes a confirming response and a separately observed recovery. **p95** is the 95th smallest of 100 timed takeovers. The time starts at the accepted confirmation stored with the incident. It ends on the second animation frame after the view changes. Physical screen latency and detection time at a real provider are outside that interval.

|Run|Edition|Takeovers / recoveries|p95 / max (ms)|Reports / images|Peak requests per minute|
|---|---|---:|---:|---:|---:|
|Chromium · company theme · `37c59a2`|[Browser](transitions/web.jsonl.gz)|100 / 100|26 / 43|200 / 64|8|
|Chromium · company theme · `37c59a2`|[Local](transitions/local.jsonl.gz)|100 / 100|76 / 142|200 / 200|6|
|Firefox · automatic appearance · `13ea168`|[Browser](firefox/web.jsonl.gz)|100 / 100|38 / 112|200 / 64|8|
|Firefox · automatic appearance · `13ea168`|[Local](firefox/local.jsonl.gz)|100 / 100|71 / 103|200 / 200|6|

The first two rows used an Ocean palette, a fictional company name and a test logo. Both editions kept the saved identity in view. All opening and recovery reports were checked after the last transition. Image counts follow the respective retention settings. The browser keeps the most recent 64 encrypted pictures. The companion retains pictures within its disk budget.

The automatic appearance runs start in English with a Swedish browser locale. Light and dark alternate every three minutes. Each Firefox run recorded 66 switches and checked the display header and source strip throughout.

### Resources on the development Mac

Apple M5 Pro, macOS 27 arm64, Node 24.24.0, headless browsers at 1920 × 1080. The first 60 minutes are excluded. The process tree includes the test harness and, where applicable, the local service. RSS can count shared pages more than once. Tests shared the development machine with other activity.

|Run|Edition|Median CPU|p95 RSS (MiB)|First / last hour median RSS (MiB)|Change|
|---|---|---:|---:|---:|---:|
|Chromium · company theme|Browser|1.62%|433.86|367.81 / 375.16|+2.00%|
|Chromium · company theme|Local|1.61%|391.03|358.03 / 327.41|−8.55%|
|Firefox · automatic appearance|Browser|0.01%|472.44|422.94 / 408.39|−3.44%|
|Firefox · automatic appearance|Local|0.01%|429.61|393.63 / 374.39|−4.89%|

One Firefox 162.0.1 sample per process tree before navigation measured 1,066 and 1,080 MiB, respectively, including the harness and an empty tab. Budget for startup separately. The CPU column uses periodic samples from `ps` and includes idle periods. It cannot describe brief spikes.

Each file in `transitions/` and `firefox/` has 201 minute samples. No minute was skipped. No crashes, unexpected requests, readback mismatches or thermal warnings were recorded. Numeric temperatures were unavailable. No Raspberry Pi, physical TV or end-user performance claim follows from these numbers.

## Interrupted measurements · 29 December 2026

All six active rehearsals were stopped together at 21:51 UTC when the owner shortened the test policy. The longest accumulated 8 hours and 43 minutes. No run exceeded 12 hours. Earlier log headers retain the originally requested durations. **Every run below is partial.** None reached its final report and image readback. The numbers are never added together to claim a longer test.

|Fixture|Build|Minutes sampled per edition|Planned restarts observed per edition|Raw logs|
|---|---|---:|---:|---|
|Outages and partitions|`afc5877`|524|9|[Browser](interrupted/endurance/web.jsonl.gz) · [Local](interrupted/endurance/local.jsonl.gz)|
|Company theme|`43932f7`|346|6|[Browser](interrupted/branded/web.jsonl.gz) · [Local](interrupted/branded/local.jsonl.gz)|
|Light and dark|`60997a8`|288|5|[Browser](interrupted/appearance/web.jsonl.gz) · [Local](interrupted/appearance/local.jsonl.gz)|
|WebKit transitions|`f7dfcd2`|111|0|[Browser](interrupted/webkit/web.jsonl.gz) · [Local](interrupted/webkit/local.jsonl.gz)|
|Logo, appearance and reduced refresh|`f7dfcd2`|53|1|[Browser](interrupted/combined/web.jsonl.gz) · [Local](interrupted/combined/local.jsonl.gz)|
|Chromium transitions|`67f8d0b`|20|0|[Browser](interrupted/chromium/web.jsonl.gz) · [Local](interrupted/chromium/local.jsonl.gz)|

Sampling starts at minute zero. The first pair recorded 53 takeovers per edition. Nine local age readings in this earlier build were negative because sampling began before the restart delay. Exclude these from freshness estimates. No sampled minute was missing and no unexpected traffic or crash was counted before the stop. On shutdown the browser runs for `endurance`, `branded` and `webkit` recorded a closed page or browser. Their original failure records are preserved. The results command returns a failure for these files. All twelve logs have `finished: false` in the summary, including those without a final error.

## Reproduce the summaries

After `npm ci`, run from the project root.

```sh
npm run --silent results -- docs/evidence/transitions docs/evidence/firefox
npm run --silent results -- --mode web docs/evidence/baseline
```

The [earlier baseline](../verification.md#first-timed-synthetic-baseline--2026-12-29) used a different timing interval and stopped at the last incident frame. Compare its source-to-frame times separately. The appearance and hardware test commands are in the [operations guide](../operations.md#rehearse-a-restart-or-change-of-display-colours).

The [initial restart drill](restarts.jsonl) and the [branded](restart-branded.jsonl) and [unbranded](restart-unbranded.jsonl) repeats each contain thirteen rounds. The [vault readback repeat](restart-vault.jsonl) used `24ac6ad` and verified all six saved images after the final restart. These are separate process tests, independent of the timing runs.

## Svenska

Mätningarna använder fiktiva tjänster. Den första tabellen visar tid från sparad bekräftelse till den andra bildrutan efter att incidentvyn visats. Den andra visar utvecklingsdatorns resursanvändning efter en timmes uppvärmning. Loggarna innehåller mätvärden och antal rapporter. Inga kunduppgifter ingår. Prov på en fysisk skärm, stabilitetsprov på referenshårdvara och test med förstagångsanvändare återstår.
