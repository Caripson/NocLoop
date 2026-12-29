# Help translate NocLoop

[English](#english) · [Svenska](#svenska) · [Maintainer review](#maintainer-review--granskning)

## English

[View an example in the editor](../docs/screens/translate-en.webp)

If you received `NocLoop-translate.html`, open it in a current browser. You can work entirely offline and return just your JSON file. The standalone version has no external links.

**One line is enough.** Choose **Help translate** from [the language menu](../docs/screens/language-en.webp) on the site, in the online demo or at the browser vault. [Open the editor](http://127.0.0.1:4173/translate/#en) while the [local preview](../README.md#start) runs. No vault or monitoring account is needed.

1. Choose **Translate into** and select your language by name. You can improve an installed language or suggest a new one. For a language or regional variant outside the list, choose **Other language…** and enter its code and native name, such as `fr-CA` and `Français (Canada)`.
2. English is the default source. Choose **Compare with…** to see a second language alongside it. Search by label or select **Wallboard**. Search covers the visible languages and message IDs. If a phrase appears only in another language, **Show matches** offers to open that comparison. Leave other rows empty. Keep `{brand}` wherever the source uses it.
3. **Save JSON file** before closing the page. Use **Open draft** to continue later. The file is unencrypted. The editor keeps drafts in memory and never reads the vault or submits a suggestion.
4. Choose **Copy JSON**. If prompted, copy the selected text manually. **Show text to copy** also lets you inspect the JSON first. Paste it into the [translation form](https://github.com/Caripson/NocLoop/issues/new?template=translation.yml) yourself. You can also enter the original phrase and your wording directly. GitHub requires repository access while the preview is private. Without access, keep your file or share it with a maintainer. A complete translation can be proposed as a pull request.

**Review my suggestions** shows only your proposed lines, each with its source. Choose **Edit** to jump to a field. Drafts with more than six lines include search. If you have contributed a wallboard phrase, try the [patrol, P1 and recovery scenes](../docs/screens/review-en.webp). These examples use fictional services and show the wallboard labels used in each scene. For corrections, the comparison and remaining preview text use the current wording in the target language. **Already in use** marks an unchanged line. For a new language, the remaining text follows the editor language. Your file contains only your proposed lines.

**Translate together.** Split up the work using the **App section** filter. Open your first file, then choose **Combine drafts** for another file with the same language code. Review new lines and choose one version of each conflicting phrase. Select **Merge** and save a new file. **Cancel** leaves your original draft unchanged. This works offline too.

Use concise text that reads well on a TV. Distinguish suspected and confirmed outages, uncertain evidence and verified recovery. Keep P1–P4, UTC and product names. Contribute your own text under the [MIT license](../LICENSE). Leave keys, company names, monitoring data and screenshots of real installations out of proposals.

## Svenska

[Se ett exempel i redigeraren](../docs/screens/translate-sv.webp)

Har du fått filen `NocLoop-translate.html`? Öppna den i en modern webbläsare. Du kan arbeta helt offline och lämna tillbaka enbart JSON-filen. Verktyget visar inga externa länkar i det läget.

**En rad räcker.** Välj **Hjälp till att översätta** i [språkmenyn](../docs/screens/language-sv.webp) på startsidan, i demon eller vid webbläsarens valv. När [förhandsvisningen](../README.md#start) körs fungerar även [översättningssidan direkt](http://127.0.0.1:4173/translate/#sv). Du kan delta utan att skapa ett valv eller ansluta en övervakningstjänst.

1. Välj språk efter namn under **Översätt till**. Du kan förbättra ett befintligt språk eller föreslå ett nytt. Saknas språket eller språkvarianten i listan väljer du **Annat språk…**. Ange koden och språkets eget namn, exempelvis `fr-CA` och `Français (Canada)`.
2. Engelska är förvalt. När du har valt svenska i sidhuvudet visas de svenska originaltexterna. Välj **Jämför med…** för att se ett språk till. Sök på en knapptext eller välj exempelvis **TV-vy**. Om du bara får träff på ett annat språk kan du välja **Visa träffar** för att öppna jämförelsen. Lämna andra fält tomma. Behåll `{brand}` där det finns i originalet.
3. Välj **Spara JSON-fil** innan du stänger sidan. **Öppna utkast** läser en fil från din enhet. Utkastet är okrypterat. Sidan läser aldrig appens valv och skickar inga förslag.
4. Välj **Kopiera JSON**. Om webbläsaren ber dig att kopiera den markerade texten själv gör du det. Med **Visa text att kopiera** kan du också kontrollera filens innehåll först. Klistra själv in texten i [ett översättningsärende](https://github.com/Caripson/NocLoop/issues/new?template=translation.yml). Det går också bra att skriva originaltexten och ditt förslag direkt i formuläret. GitHub kräver tillgång till det privata repot. Den som saknar tillgång kan behålla filen eller lämna den till en projektmedlem. En hel språkfil kan lämnas som en pull request.

**Granska mina förslag** samlar dina rader och visar originalet intill varje förslag. Välj **Ändra** för att gå till rätt fält. Med fler än sex rader kan du söka i förslagen. Har du översatt en TV-text kan du också prova [patrull, P1 och återställning](../docs/screens/review-sv.webp). De tre exemplen använder fiktiva tjänster och visar de TV-texter som hör till respektive scen. Om du rättar en befintlig översättning visas nuvarande text på målspråket både i jämförelsen och på TV:n. Om ditt förslag redan används får du veta det. För helt nya språk följer resten av texten redigerarens språk. Det är bara dina egna rader som sparas i filen.

**Översätt tillsammans.** Dela upp arbetet med filtret **Del av appen**. Öppna den första filen och välj **Kombinera utkast** för nästa fil med samma språkkod. Granska nya rader. Om två personer har valt olika formuleringar väljer du en per rad. Välj **Slå ihop** och spara en ny fil. **Avbryt** lämnar ditt tidigare utkast orört. Det fungerar även offline.

Skriv kort och tydligt. Läs högt som om du stod framför en TV. Skilj på misstänkt avbrott, bekräftat avbrott, osäkert underlag och verifierad återställning. Behåll P1–P4, UTC och produktnamn. Använd egna ord enligt [MIT-licensen](../LICENSE). Ta aldrig med nycklar, företagsnamn, övervakningsdata eller skärmbilder från en riktig miljö.

## Maintainer review · Granskning

`npm run build:demo` produces `artifacts/NocLoop-translate.html` alongside the separate demo. Both carry their own fonts, scripts, styles and license notices.

A small, illustrative draft / Ett kort exempel

```json
{
  "language": "fi",
  "name": "Suomi",
  "messages": {
    "wall.patrol": "Kierros"
  }
}
```

* A draft is a suggestion. Never load issue content into the running app. Check the context, rights, meaning, lengths, security warnings and placeholder counts with a fluent reviewer. Apply accepted corrections to the corresponding keys. Do not copy a partial file over an existing language.
* För nya språk behövs en komplett fil med samma nycklar som [en.json](en.json) och [sv.json](sv.json). Välj en kanonisk språkkod som `fi`, `pt-BR` eller `zh-Hant`. Filnamnet ska vara `locales/<kod>.json`. Granska alla texter och skilj syntaxkontroll från faktisk språkgranskning.
* Use a complete file named `locales/<code>.json` for a new language. UTF-8, plain text, no markup or control characters. Keep labels short. Sample names and defaults allow up to 80 UTF-16 units. Most other messages allow up to 480. Run the following in a clean checkout after `npm ci`.

```sh
npm run translations:sync
npm run check
npm test
npm run build
npm run test:e2e
```

* Commit the reviewed JSON and generated [catalog.ts](catalog.ts). The pull request check verifies keys, codes, metadata, placeholders and the generated registry. New languages become selectable in both runtime editions, the simulator and reports. The site, CLI, translation editor and guides have separate copy. They do not gain additional translations automatically.
* Testa språkval, sparade profiler, återläsning, incident, återställning, rapporter inklusive PNG och offlinefilen. Granska textbredd, teckenstöd, datum, läsriktning och läsbarhet på en riktig skärm innan ett språk godkänns. Ta hänsyn till sparade språkkoder vid en eventuell migration. Ändra aldrig filer för enbart språkstöd om det bryter befintliga valv.
* Verify text fit, font coverage, reading direction, report rendering, saved profiles and restore on target devices. Check the offline demo and both live layouts. The current report font and layout need a separate review before adding non-Latin or right-to-left languages. Do not drop a shipped locale without migrating stored language codes.
