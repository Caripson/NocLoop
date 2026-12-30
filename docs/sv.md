# Startguide

[Öppna NocLoop på svenska](https://caripson.github.io/NocLoop/sv/) eller [prova fyra fiktiva tjänster](https://caripson.github.io/NocLoop/demo/?tour=1#sv).

För egna mätningar följer du [guiden för UptimeRobot-kontot](https://caripson.github.io/NocLoop/sv/guide/#account). Skapa ett konto eller logga in. Lägg till din webbplats som en HTTP(S)-mätpunkt. Kopiera din skrivskyddade nyckel, **Read-only API Key**, under **Integrations & API**.

Flera projekt på den här GitHub Pages-värden delar webbläsarens lagring. Använd en egen HTTPS-värd eller en lokal installation för känsliga driftdata.

NocLoop öppnas på engelska. Språkvalet i sidhuvudet visar det aktiva språket. Välj **Svenska** eller öppna [den svenska startsidan](http://127.0.0.1:4173/sv/) när förhandsvisningen körs. På en smal skärm står det EN eller SV. Efter upplåsning gäller skärmprofilens språk. Ändra det under **Inställningar → Skärmar → Språk**.

## Starta förhandsvisningen

Installera Git, GitHub CLI, Node.js 24.24.0 och npm 11.21.3. Kör följande i en katalog där du vill lägga projektet.

```sh
gh repo clone Caripson/NocLoop
cd NocLoop
npm ci
npm run dev:pages
```

Öppna [startsidan](http://127.0.0.1:4173/sv/), [webbappen](http://127.0.0.1:4173/app/#sv) eller [demon](http://127.0.0.1:4173/demo/#sv) medan servern körs. För en fristående version av demon, temaredigeraren och översättningsverktyget kör du `npm run build:demo`. Öppna sedan en av HTML-filerna i `artifacts/` och välj **Svenska**.

## Välj driftform

| | Webbapp | Lokal tjänst |
|---|---|---|
|Första start|Öppna appen på en betrodd HTTPS-adress eller den lokala förhandsvisningen|Installera på en dator med Node.js 24|
|När fliken stängs|All hämtning upphör|Tjänsten fortsätter om processen och datorn körs|
|Efter omstart|Lås upp igen. Invänta aktuell hämtning.|Starta tjänsten eller använd autostart. Skärmen hämtar en ny ögonblicksbild.|
|Lagring|Krypterad IndexedDB|Privat katalog och separat nyckelfil. Använd diskkryptering.|
|Larm i denna version|Visuellt, testat ljud och manuell export|Samma, plus rapporter när fliken är stängd|

Har du bara behov av en statuslista kan leverantörens egen TV-vy räcka. För egen mätning kan du jämföra Uptime Kuma. Grafana passar om du redan har färdiga paneler. NocLoop läser befintliga mätningar och startar inga egna nätverkskontroller.

### Lokal tjänst

Kör `npm run setup:local` och ange en skrivskyddad nyckel när terminalen frågar. Starta tjänsten med `npm run start:local`. Kör `npm run pair` i en andra terminal och öppna [tjänsten](http://127.0.0.1:4178/) i en separat operatörsprofil. Välj **Pair** och ange engångskoden. Välj svenska i skärmprofilens inställningar. Visa TV-vyn i en separat webbläsarprofil som inte är parkopplad. Dela anropsbudgeten om flera enheter använder samma konto.

## Prova demon

Har du fått en ZIP-fil med offlineversionen? Packa upp den och öppna **Start.html** i en webbläsare. Välj **Svenska** i menyn till höger. Språkvalet följer med till verktyget du öppnar. Behåll de fyra HTML-filerna i samma mapp. Spara dina ändringar i en fil innan du går tillbaka. [Se startsidan i ljust läge](screens/offline-sv-light.webp) eller [i mörkt läge](screens/offline-sv-dark.webp).

Kör `npm run dev:demo` efter installation enligt [README](../README.md). Du kan också dubbelklicka på den byggda filen `artifacts/NocLoop-demo.html`. Den fristående filen innehåller sina egna resurser. Öppna språkvalet i sidhuvudet och välj **Svenska**. Klicka på nästa händelse för att stega fram, eller spela hela förloppet på 100 sekunder i 2×.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../screens/patrol-sv.webp">
  <img src="../screens/patrol-sv-light.webp" alt="Patrull med fiktiva mätpunkter">
</picture>

I Göteborg får betalväxeln en misstänkt observation. En matchande öppen incident gör att P2 tar över. Kortterminalen grupperas utifrån sitt beroende. Ett annat företags P1 går först på den gemensamma skärmen. Välj **Bara B** för att visa den lokala avgränsningen. Vid kvotfel ligger tidigare avbrott kvar. När betalväxeln är återställd syns kortterminalen tills dess egen återställning är bekräftad.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../screens/incident-sv.webp">
  <img src="../screens/incident-sv-light.webp" alt="Bekräftat avbrott">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../screens/recovery-sv.webp">
  <img src="../screens/recovery-sv-light.webp" alt="Återställd tjänst">
</picture>

## Anslut mätpunkter

1. Kontrollera webbplatsens adress och vem som kan publicera där. Sökvägar på samma värdnamn delar lagringsutrymme. Använd en separat profil på en betrodd dator.
2. Välj **Öppna appen**. Skapa en unik lösenfras med minst 12 tecken. Den kan inte återställas. Kontrollera tillståndet för beständig lagring under **Valv**.
3. I **Källa** anger du din egen skrivskyddade UptimeRobot v3-nyckel. Bekräfta behörigheten. NocLoop kan inte avgöra om nyckeln också ger skrivåtkomst. En huvudnyckel ska aldrig läggas in.
4. Välj ett fåtal tjänster och starta driftvyn på en privat skärm. Kontrollera därefter **Inställningar → Tjänster** med din lösenfras. Endast korta, publika alias, leverantörsnamn, roller, platser och instruktioner hör hemma på skärmen. Lägg aldrig adresser eller kundnummer i dem.
5. Under **Skärmar** väljer du tjänster, språk, IANA-tidszon, ordning, 5–300 sekunder per vy och återställningstid. Ny profil börjar utan tjänster. Profilbyte låser valvet. Välj bemannad TV enbart om en ansvarig kan låsa skärmen. Tillåt ljudtest i profilen och tryck på TV:ns högtalarknapp. Efter ett godkänt test hörs en signal när ett nytt okvitterat avbrott hamnar i fokus. Kvitterade och tillfälligt tystade avbrott förblir tysta. Tryck igen för att stänga av ljudet. Om ljudet blockeras visas en varning och du kan prova igen. Stänger du av ljudtestet i profilen tystnar anslutna skärmar. Testa på nytt efter omladdning eller upplåsning. Kvittenser och ljud påverkar aldrig bevisläget.
6. Kontrollera senaste hämtning och gå ett helt varv med piltangenterna. Mellanslag pausar. Klicka på klockan för UTC. Helskärm kan nekas, tryck Escape för att lämna. Lås när du går.

Du kan välja upp till 200 tjänster. När du söker gäller **Välj träffar** och **Avmarkera träffar** bara raderna du ser. Räknaren inkluderar tidigare val utanför sökningen. Välj **Rensa sökning** för att kontrollera hela urvalet innan du startar. Om alla träffar inte ryms kan du begränsa sökningen eller välja enstaka mätpunkter.

Första urvalet fyller den första skärmen. Därefter påverkar nya mätpunkter bara tjänstekatalogen. Lägg till dem i rätt profil under **Skärmar**. Ett kundbyte tar bort tjänsten från alla skärmar och rensar tidigare mätserier. Tjänster med bevarade incidenter får inte flyttas mellan kunder.

På en långsammare dator kan du välja **Låg uppdateringsfrekvens** under **Skärmar**. Klockan uppdateras då var femte sekund i båda versionerna. Nya mätvärden och anslutningsvarningar visas fortfarande direkt. Inställningen påverkar inte anropsbudgeten.

## Följ patrullen eller stanna på en tjänst

Öppna **Inställningar → Skärmar → Visningsläge** och välj **Översikt och en graf per tjänst**, **Endast listor** eller **En tjänst**. Med fyra tjänster visas först översikten i åtta sekunder och därefter varje graf i tio sekunder. En tjänst som ingår i flera grupper får en graf per varv. Egna listor behåller sina inställningar tills du väljer grafer. Du kan välja mellan 5 och 300 sekunder per vy.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screens/tour-sv-dark.webp">
  <img src="screens/tour-sv.webp" alt="Fyra tjänster med rapporterat läge, upptid och svarstider">
</picture>

Välj en rad för att stanna på grafen. Växla mellan 1, 6 och 24 timmar. Peka på kurvan eller använd piltangenterna i grafen för att läsa av ett mätvärde. Siffrorna ovanför grafen gäller fortfarande dygnet. Välj **Fortsätt patrull** för att växla igen eller tryck **Escape** för att gå tillbaka till listan. I helskärm kan webbläsaren först lämna helskärmsläget.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screens/chart-sv-dark.webp">
  <img src="screens/chart-sv.webp" alt="Webbutikens svarstid under ett dygn med en lucka där mätvärden saknas">
</picture>

**Rapporterad uppe** betyder att UptimeRobot har svarat UP. **Uppe i** är tiden med den statusen. Saknas en verifierad tid för senaste lyckade kontrollen visas den som okänd. Det senaste mätvärdet är en svarstid. En lucka i grafen betyder att mätvärden saknas. Hämtningstiden gäller den senaste fullständiga statuskontrollen. Grafer och upptid hämtas när det finns ledig anropsbudget och kan därför komma vid olika tillfällen.

Bekräftade avbrott inom skärmens urval tar över även en fast vy. Högsta prioritet visas först. Därefter växlar skärmen mellan öppna avbrott var tionde sekund. Välj ett avbrott för att ge det en hel visningsperiod. När alla är lösta visas återställningen innan patrullen går vidare. En pausad eller fast graf förblir vald.

## Ljust och mörkt läge

Öppna **Utseende** i sidhuvudet. Symbolen visar skärm, sol eller måne. **Följ systemet** är förvalt och reagerar direkt om enheten byter läge. Du kan också välja [Ljust](screens/home-sv-light.webp) eller [Mörkt](screens/home-sv-dark.webp). Escape stänger menyn. Lämna helskärmsläge för att komma åt sidhuvudet.

Ett manuellt val gäller för flikarna på samma webbplats och sparas i den webbläsarprofilen. **Följ systemet** rensar valet. Demon och de fristående HTML-filerna är separata. Där gäller valet fram till nästa omladdning. Det gäller även om webbläsaren blockerar lagring.

Skärmar utan eget tema följer valet. Ett sparat skärmtema har företräde, så operatören kan arbeta i mörkt läge medan en kundskärm fortfarande använder företagets ljusa färger. Välj **Återställ standard** och **Spara tema** om skärmen ska följa utseendet igen. Det tar även bort logotyp och företagsnamn från profilen.

### Jämför verktygen i båda lägena

|Vy|Ljust|Mörkt|
|---|---|---|
|Temaredigerare|[Ljust](screens/designer-sv.webp)|[Mörkt](screens/designer-sv-dark.webp)|
|Skärminställningar|[Ljust](screens/theme-sv.webp)|[Mörkt](screens/theme-sv-dark.webp)|
|Språkmeny|[Ljust](screens/language-sv.webp)|[Mörkt](screens/language-sv-dark.webp)|
|Översättningsverktyg|[Ljust](screens/translate-sv.webp)|[Mörkt](screens/translate-sv-dark.webp)|
|Granska på en TV|[Ljust](screens/review-sv.webp)|[Mörkt](screens/review-sv-dark.webp)|

## Eget skärmtema

**Utan driftkonto** kan du välja **Prova ett tema** på startsidan eller öppna `artifacts/NocLoop-theme.html` på datorn. Välj färger, lägg in logotypen och växla mellan patrull, P1 och återställning med exempeltjänster. Förstora vyn för att granska den på skärmen. Välj **Ladda ned temafil** för att behålla ändringarna. Den fristående redigeraren sparar inget när fliken stängs. [Se ett exempel](screens/designer-sv.webp).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screens/designer-sv-dark.webp">
  <img src="screens/designer-sv.webp" width="800" alt="Temaredigeraren med en fiktiv logotyp och ett betalningsavbrott">
</picture>

Öppna **Inställningar → Tema** i webbappen eller **Tema** som parkopplad lokal operatör. Välj profil och ett färgpar, eller ange bakgrund och accent med färgväljaren eller hexkod. Förhandsvisningen visar om kontrasten behöver justeras. Statusfärger för avbrott och återställning styrs av driftläget. Lägg till ett publikt företagsnamn och en logotyp som du har rätt att visa. Välj vit bakgrund om logotypen är mörk. Tryck **Spara tema**. **Återställ standard** följt av **Spara tema** tar bort anpassningen.

Bilden läses på enheten. Använd PNG, JPEG eller WebP upp till 4 MiB och 16 megapixlar. En ny PNG på högst 480 × 128 pixlar och 24 KiB sparas i det krypterade IndexedDB-valvet eller i den lokala tjänstens privata datakatalog. Den ingår i konfigurationskopior och visas på just den profilens skärmar. Originalfil, metadata och filnamn sparas inte. Logotypen ingår aldrig i incidentrapporter. Nya profiler börjar utan företagsmärkning.

### Flytta ett tema

Öppna **Flytta tema till en annan skärm** och välj **Ladda ned temafil**. Den okrypterade JSON-filen innehåller enbart formatversion, visningsnamn, färger, logotyp och valet av vit bakgrund. Granska den innan du delar den. På nästa enhet väljer du rätt skärmprofil, öppnar filen och granskar förhandsvisningen. Tryck **Spara tema** för att tillämpa ändringen. Fungerar mellan webbappen och den lokala tjänsten. Det behövs ingen kopia av valvet.

## Testa på avstånd

I [testguiden](trial/README.md#svenska) finns ett svenskt protokoll och två fiktiva övningsfall. Övningar hålls åtskilda från riktiga förstagångstest. Spara ifyllda kopior utanför repot.

## Bidra med ditt språk

Med **Granska mina förslag** kan du hitta dina ändringar, hoppa tillbaka till en rad och [se dina TV-texter med fiktiva tjänster](screens/review-sv.webp). Prova till exempel de första tre raderna i patrull, avbrott och återställning.

Välj **Hjälp till att översätta** i [språkmenyn](screens/language-sv.webp) på startsidan, i webbdemon eller vid valvet. Välj språk efter namn under **Översätt till** och skriv en eller flera rader. Engelska är förvalt. Välj **Jämför med…** om du vill se ett språk till bredvid originalet. **Spara JSON-fil** sparar ett utkast på enheten. Välj **Öppna utkast** för att fortsätta senare. Välj **Granska mina förslag** för att jämföra dina ändringar med den nuvarande texten. Med **Kopiera JSON** kan du klistra in förslagen i ett GitHub-ärende när du vill dela dem. Du behöver tillgång till repot för att lämna ärendet. Verktyget läser inga driftdata och skickar inga förslag automatiskt. [Se redigeraren](screens/translate-sv.webp) · [Guide och exempel](../locales/README.md).

## Åtgärder och rapporter

P1 går före P2–P4. **Incidenter** innehåller kvittens med ansvarig och anteckning, tystnad i 15 minuter och historik. Vid underhåll väljer du tidszonen och anger både start och slut. Kontrollera den visade tiden i UTC och fönstrets längd. Tidpunkter som hoppas över eller inträffar två gånger vid tidsomställning behöver anges i UTC. Byter du zon tolkas båda klockslagen i den valda zonen. Motivera alla ändringar. Ett tidigare avbrott ligger kvar under underhållet.

Granska **Rapporter** efter ny upplåsning. Välj operatör, personal eller en i förväg godkänd extern vy. Externa vyer kräver mottagare, supportväg och godkännande före händelsen. Kontrollera rättigheter och mottagare före varje export. Nedladdade filer saknar kryptering. Bilden återges från rapportens egna fält. Ingen skärmdump tas. Om bilden inte kan skapas finns texten kvar. Ingen fil skickas automatiskt.

Jämför [operatörens rapport](screens/report-operator-sv.webp) och [kundens rapport](screens/report-customer-sv.webp) för samma fiktiva händelse. Bara operatören ser tidpunkter för kvittens och tystnad. Åldern på API-svaret anger tiden mellan en komplett hämtning och rapportens skapande. Den säger inget om när tjänsten senast testades. Mätvärden kan saknas. Läs alltid hela textversionen eftersom långa namn kan bli förkortade i bilden.

## Integritet och återställning

GitHub Pages tar emot vanliga webbfrågor och loggar IP-adresser. NocLoop samlar inte in telemetri, nycklar eller incidenter på en server. Nyckeln skickas direkt till UptimeRobot via HTTPS. [UptimeRobots villkor](https://uptimerobot.com/terms/) gäller för dina mätningar. En upplåst profil kan läsas av den som kontrollerar datorn, tillägg eller webbplatsens kod.

Mätaren under **Valv** visar hur mycket av valvets 32 MiB som används för krypterade uppgifter och rapportbilder. Webbläsaren kan visa en annan storlek för hela webbplatsen. Gränsen reserverar inget diskutrymme. Lämna plats för uppdateringar och säkerhetskopior.

Spara en krypterad kopia under **Valv**, med nuvarande lösenfras. En ny lösenfras låser inte upp gamla kopior. Testa återläsning i en tom profil, ange samma kontos nya läsnyckel och granska tjänster, mottagare och profiler. Godkännanden för externa vyer måste göras om. Radering lämnar filkopior orörda. Utan lösenfras och giltig kopia kan data gå förlorade vid rensning, gallring eller byte av webbplats. För lokal drift, se [driftguiden](operations.md).

## AI och MCP

Välj **Inställningar → AI och MCP** och kontrollera tjänstenumren. Anslut en betrodd AI-klient enligt [installationsguiden](https://caripson.github.io/NocLoop/sv/guide/#mcp). Klienten får läsa driftstatus, avbrott och svarstider för den aktiva skärmen. Den kan spara eller skicka vidare svaren. Nyckeln ingår aldrig i ett MCP-svar. Avsluta med **Stoppa MCP**. [Läs om verktygen och felsökning](mcp.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screens/mcp-sv-dark.webp">
  <img src="screens/mcp-sv.webp" alt="Inställningarna för AI och MCP med delningen avstängd och nummer för fyra fiktiva tjänster">
</picture>

## Övervakning och anslutningar

NocLoop är en gratis statuspanel för UptimeRobot. Din plan hos UptimeRobot avgör hur ofta dina tjänster kan kontrolleras. Att uppdatera NocLoop oftare ger inga nya mätvärden. Behåll UptimeRobots egna larm.

Första gången du klickar på en UptimeRobot-länk på projektets webbplats kan du välja mellan annonslänkar och direktlänkar. Se [vilka sidor det gäller](https://caripson.github.io/NocLoop/sv/about/#uptimerobot) eller ändra ditt val under **Kakor och annonslänkar** i sidfoten. Om du registrerar dig via en annonslänk och sedan väljer ett betalt abonnemang kan UptimeRobot betala provision till Johan Caripson.

I en senare version kan ett kundägt EmailJS-konto lämna godkända fält vidare till vald e-posttjänst medan fliken är aktiv. Leverantörerna hanterar då innehåll enligt sina lagringsregler. Direkt SMTP, Teams och webhooks hör till lokal installation i en senare milstolpe. Inga sådana utskick finns nu.
