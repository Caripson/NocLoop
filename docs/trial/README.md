# First-use trial

[English form](../../output/pdf/NocLoop-trial-en.pdf) · [Svenskt protokoll](../../output/pdf/NocLoop-trial-sv.pdf) · [Verification register](../verification.md#nl-01-trial--användartest)

These blank forms support the first-use study. Both language versions contain a facilitator guide, an individual record and a group score sheet. No submission or calculation is automatic. **Make a private copy outside the checkout before entering any observations.** Never add participant names, keys, screenshots, recipient addresses or customer details. The PDF itself is unencrypted.

## Run the study

- Assign B01–B05 to five first-time browser users and L01–L05 to five other first-time local users. Obtain consent. Use a fresh browser profile or clean local installation per person. Record device, software version, resolution, language, light or dark appearance and any help. Use a short build identifier. Keep a separate sheet for each build.
- For the browser flow use an approved, isolated HTTPS origin. Time from the landing page. For the local flow time from the installation guide, including installation and kiosk choice. End only after a fresh sync and one complete rotation. The device, OS, network and monitoring account should be ready first. Record preparation separately. An unavailable integration leaves the corresponding test open.
- Prepare equivalent synthetic incident and handoff cases. Set a service, responsible role, next action, intended recipient and permitted fields in the answer key. Include a second fictional customer as a distractor. Keep that key off the shared screen. Confirm that the comparison tools are available. Randomise the order of NocLoop, the provider’s native TV view and a configured Grafana playlist. Rotate cases to avoid memorisation. Keep the display, distance and language constant within each comparison.
- Stand the operator three metres away. Ask the question on page 1 before takeover. Time to the last of the three answers. Record 1 or 0 for each answer. Score meaning and allow equivalent wording. Check readability at five metres in a separate exercise. Record clipping, small type or colour-only cues.
- In the operator view, ask for a supplier or customer preview. Start a new timer at the request. Stop at the first correct preview for that recipient and scope. Check every attempt against the answer key, including copied internal notes, unrelated contacts or another customer’s fields. **Do not send.** Record every wrong preview even if corrected. A missing preview is unavailable or unfinished.

## Rehearse with fictional data

Choose **Patrol** in the [local demo](http://127.0.0.1:4173/demo/) or open the offline demo. Use either row for a separate facilitator rehearsal. Select the corresponding button to pause at that example. The example clock is UTC. Measure real elapsed time with an independent timer.

|Scene|Service|Owner|Next action|
|---|---|---|---|
|P2 at 09:00:25|Payment gateway|Network on-call|Check the backup link|
|P1 at 09:00:35|Customer portal|Platform team|Review the API log|

Choose **Recovery** at 09:02:30, then play to see the next site at 09:03:00. The demo has no account connection or real operator export. Mark practice as **Rehearsal** and exclude it from the scores. The approved trial needs a live setup and a separate controlled exercise in the relevant edition.

## Score each group

1. Time at most 900 seconds to a complete first rotation in at least four of five trials.
2. All three correct answers within ten seconds in at least four of five trials. A fast incorrect answer is a failure.
3. No wrong-recipient or overbroad previews. Require complete evidence for the preview task. A blank, X or NA is never a measured zero.

Use X for an unfinished task, NA for unavailable functionality and blank for unobserved values. Never drop missed runs to improve a result. Compare correct owner counts, paired preview times, missing functions and errors using the individual sheets. Report small samples as observations. If the alternatives are equally effective, reconsider recipient routing and the instructions before adding integrations. Record the decision separately for each edition.

## Svenska

Spara en privat kopia utanför repot innan du fyller i protokollet. Filen är okrypterad. Följ anvisningarna på första sidan och använd en ny kopia av sida 2 för varje person. B01–B05 avser webbläsaren och L01–L05 fem andra personer i lokalt läge. Bedöm varje grupp för sig. Redovisa avbrott och saknade funktioner. Jämför samma slags uppgifter med TV-läget hos leverantören och en spellista i Grafana.

För en separat övning, välj **Patrull** följt av **P2** eller **P1** i [demon](http://127.0.0.1:4173/demo/#sv). P2 visar Betalväxel, Nätjour och Kontrollera reservlänken. P1 visar Kundportal, Plattformsteam och Kontrollera API-loggen. Välj **Återställning** och tryck på spela för att se nästa vy. Övningen räknas inte som ett genomfört användartest.

## Rebuild blank forms

The application and its CI do not require Python. To regenerate the templates from a checkout with Python 3.12 and ReportLab 4.4.9, run the following in the project root. Supply an empty directory.

```sh
python3 docs/trial/form.py artifacts/blank-trial
```

The [source](form.py) reads the project wordmark and [bundled Lato font](../../packages/views/fonts/OFL.txt). Check both languages, reopen a filled test copy and review every page at A4 size before replacing a blank template.
