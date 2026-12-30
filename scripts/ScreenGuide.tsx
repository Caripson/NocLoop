import { Activity, CircleCheck, CloudOff, FileDown, HardDrive, Monitor, ShieldCheck } from 'lucide-preact'
import type { Lang } from '../packages/contracts/model.ts'

export function Support({ lang }: { lang: Lang }) {
  const t = (sv: string, en: string) => (lang === 'sv' ? sv : en)
  return (
    <>
      <h2 id="support">{t('Det här är testat', 'What has been tested')}</h2>
      <dl class="support">
        {[
          [
            'Chromium · Firefox · WebKit',
            t(
              'Automatiska tester i tre webbläsarmotorer på Mac. En skrivskyddad nyckel har fungerat från den lokala testadressen. Verifiering med konto på en dedikerad HTTPS-värd återstår.',
              'Automated checks in three browser engines on a Mac. A read-only key worked on the local test origin. Live account verification on a dedicated HTTPS host remains open.',
            ),
          ],
          [
            'macOS · Apple Silicon',
            t(
              'Lokal tjänst, omstarter och återläsning med testdata. Autostart har inte provats vid inloggning.',
              'Local service, restarts and restore checks with test data. Startup at login remains untested.',
            ),
          ],
          [
            'Linux · Windows · Raspberry Pi',
            t(
              'Installationsanvisningar finns. Test på respektive enhet och läsbarhet på en fysisk TV återstår.',
              'Installation instructions available. Device trials and a viewing-distance test on a physical TV remain open.',
            ),
          ],
          [
            'Docker',
            t(
              'Start och omstart har testats med fiktiva data i en isolerad Linux-container på ARM64. Kontrollera filrättigheter på din värd.',
              'Startup and restart tested with fictional data in an isolated Linux ARM64 container. Check file permissions on your host.',
            ),
          ],
        ].map(([label, info]) => (
          <div>
            <dt>{label}</dt>
            <dd>{info}</dd>
          </div>
        ))}
      </dl>
      <h2 id="integrations">{t('Anslutningar och rapporter', 'Connections and reports')}</h2>
      <dl class="support">
        <div>
          <dt>
            <Activity />
            UptimeRobot v3
          </dt>
          <dd>
            {t(
              'Enda aktiva datakällan. Både webbappen och den lokala tjänsten läser med din egen nyckel. Om tidpunkten för senaste lyckade mätning saknas visas neutral status.',
              'The only live data source. Both editions use your own read-only key. Without a timestamp for the last successful probe, the wallboard shows a neutral status.',
            )}
          </dd>
        </div>
        <div>
          <dt>
            <FileDown />
            {t('Manuell export', 'Manual export')}
          </dt>
          <dd>
            {t(
              'Granska varje mottagares uppgifter och spara bara det som får lämna enheten. En exporterad rapport är okrypterad.',
              'Review the information for each recipient and only save what may leave the device. Exported reports are unencrypted.',
            )}
          </dd>
        </div>
        <div>
          <dt>
            <CloudOff />
            {t('Inga utskick', 'No outbound alerts')}
          </dt>
          <dd>
            {t(
              'Denna version har inga utskick via EmailJS, SMTP, Teams eller webhooks. Behåll leverantörens ordinarie larm.',
              'This version has no EmailJS, SMTP, Teams or webhook delivery. Keep your monitoring provider’s own alerts enabled.',
            )}
          </dd>
        </div>
      </dl>
      <h2>{t('Kostnader', 'Costs')}</h2>
      <p>
        {t(
          'Ingen avgift för programmet. Utrustning, el och eventuella abonnemang tillkommer. Läs',
          'The software is free. Hardware, electricity and any subscriptions are separate. Check',
        )}{' '}
        <a href="https://uptimerobot.com/pricing/">
          {t('UptimeRobots aktuella priser', 'UptimeRobot pricing')}
        </a>{' '}
        {t('och', 'and')} <a href="https://uptimerobot.com/terms/">{t('villkor', 'terms')}</a>.
      </p>
    </>
  )
}

export function ScreenGuide({ lang, root }: { lang: Lang; root: string }) {
  const t = (sv: string, en: string) => (lang === 'sv' ? sv : en)
  return (
    <>
      <h2 id="display">{t('Förbered skärmen', 'Prepare your display')}</h2>
      <ol>
        <li>
          {t(
            'I Inställningar → Skärmar → Visningsläge väljer du översikt och grafer, enbart listor eller en enda tjänst. Förvalet visar översikten i åtta sekunder och varje graf i tio.',
            'In Settings → Displays → Display mode, choose overview and charts, lists only or a single service. The default shows the overview for eight seconds and each chart for ten.',
          )}
        </li>
        <li>
          {t(
            'Välj en rad för att stanna på en graf. Jämför 1, 6 eller 24 timmar. Välj Fortsätt patrull för att växla igen. En lucka betyder att mätvärden saknas. Uppe i anger hur länge leverantören rapporterat samma status.',
            'Select a row to hold its chart. Compare 1, 6 or 24 hours. Choose Resume patrol to rotate again. Gaps indicate missing samples. Up for is the duration of the status reported by the provider.',
          )}
        </li>
        <li>
          {t(
            'Avbrott tar över även en pausad vy. Vid flera avbrott visas ett i taget med högsta prioritet först. Patrullen fortsätter efter att alla avbrott är lösta och återställningen visats.',
            'Incidents take over even a paused display. Multiple incidents rotate in priority order. Once they all resolve, the recovery view appears before patrol resumes.',
          )}
        </li>
        <li>
          {t(
            'Öppna Utseende i sidhuvudet. Välj Ljust, Mörkt eller Följ systemet.',
            'Open Appearance in the header. Choose Light, Dark or Use system setting.',
          )}
        </li>
        <li>
          {t(
            'Gå till Inställningar och välj Tema. Ett sparat företagstema gäller för just den skärmprofilen och behåller sina färger när operatören byter läge.',
            'In Settings, choose Theme. A saved company theme belongs to that display profile and keeps its colours when the operator changes modes.',
          )}
        </li>
        <li>
          {t(
            'Prova hela förloppet med testdata innan ni sätter upp skärmen. Kontrollera från arbetsplatsen att ni kan läsa tjänst, ansvarig och nästa åtgärd.',
            'Try the full sequence with sample services before mounting the display. From your desk, check that you can read the service, owner and next action.',
          )}
        </li>
      </ol>
      <div class="guide-actions">
        <a class="btn" href={root + 'theme/#' + lang}>
          {t('Prova ett tema', 'Try a theme')}
        </a>
        <a class="btn" href={root + 'demo/#' + lang}>
          {t('Prova demo', 'Try demo')}
        </a>
      </div>
      <h2 id="recover">{t('Efter en omstart', 'After a restart')}</h2>
      <dl class="support">
        <div>
          <dt>
            <Monitor />
            {t('Webbapp', 'Browser app')}
          </dt>
          <dd>
            {t(
              'Använd samma webbläsarprofil och adress. Lås upp valvet och kontrollera hämtningstiden. Om valvet är borta kan du återläsa en krypterad kopia i en tom profil och ange din läsnyckel igen.',
              'Use the same browser profile and address. Unlock the vault and check the last fetch. If the vault is missing, restore an encrypted backup in an empty profile and re-enter your read-only key.',
            )}
          </dd>
        </div>
        <div>
          <dt>
            <HardDrive />
            {t('Lokal tjänst', 'Local service')}
          </dt>
          <dd>
            {t(
              'Starta med samma datakatalog. Kontrollera status med',
              'Start the service with the same data directory. Check readiness with',
            )}{' '}
            <code>npm run diagnostics</code>.{' '}
            {t(
              'Öppna skärmen på nytt och parkoppla operatören med en ny kod.',
              'Reopen the display and pair the operator using a new code.',
            )}
          </dd>
        </div>
        <div>
          <dt>
            <ShieldCheck />
            {t('Om källan inte svarar', 'If the source stops responding')}
          </dt>
          <dd>
            {t(
              'Kontrollera anslutning, klocka och nyckelns läsrättighet. Respektera angiven väntetid vid anropsbegränsning. Kontrollera läget hos leverantören under tiden.',
              'Check the connection, clock and read permission. Honour any retry time shown for rate limits. Check provider status directly while waiting.',
            )}
          </dd>
        </div>
      </dl>
      <p class="guide-note">
        <CircleCheck aria-hidden="true" />
        {t(
          'Kontrollera alltid att tjänsterna och tiderna på skärmen stämmer med kontot efter omstart.',
          'After restarting, check the services and times on screen against the provider account.',
        )}
      </p>
    </>
  )
}
export function McpGuide({ lang, git }: { lang: Lang; git: string }) {
  const t = (sv: string, en: string) => (lang === 'sv' ? sv : en)
  return (
    <>
      <h2 id="mcp">{t('Anslut en AI-klient via MCP', 'Connect an AI client with MCP')}</h2>
      <p>
        {t(
          'Med Model Context Protocol (MCP) kan en AI-klient läsa status, öppna avbrott och svarstider för tjänster på den aktiva skärmen. Tjänsterna har nummer. Du ser vilket nummer som hör till vilken tjänst under Inställningar → AI och MCP.',
          'With Model Context Protocol (MCP), your assistant can read status, open incidents and response times for services on the active display. Look up service numbers in Settings → AI & MCP.',
        )}
      </p>
      <h3>{t('Datorprogram med stöd för stdio', 'Desktop clients with stdio support')}</h3>
      <p>
        {t(
          'Använd samma dator för webbläsaren och AI-klienten. Detta fungerar både med GitHub Pages och en lokal installation. Första gången behöver du Git och Node.js 24. Har du redan installerat NocLoop kör du bara sista raden i projektmappen.',
          'Use the same computer for the browser and the AI client. This works with GitHub Pages and local installations. Start with Git and Node.js 24. If you already installed NocLoop, run just the last line in the project folder.',
        )}
      </p>
      <pre>
        {'git clone ' + git + '.git\ncd NocLoop\nnpm ci --ignore-scripts\nnpm run --silent mcp:config'}
      </pre>
      <ol>
        <li>
          {t(
            'Lägg till kommandot och argumenten från JSON-utskriften i klientens MCP-inställningar. Starta NocLoop-servern i klienten. Ingen UptimeRobot-nyckel behövs i klienten.',
            'Add the command and arguments from the JSON output to your client’s MCP settings. Start the NocLoop server in the client. Keep your UptimeRobot key out of the client.',
          )}
        </li>
        <li>
          {t(
            'Öppna Inställningar → AI och MCP när skärmen har aktuella mätningar. Välj Öppna anslutningsfönstret. Kontrollera adressen och välj Tillåt läsning.',
            'Once you have current readings, go to Settings → AI & MCP → Open connector. Check the address and choose Allow read access.',
          )}
        </li>
        <li>
          {t(
            'Låt båda fönstren vara öppna. Fråga till exempel ”Vilka tjänster har pågående avbrott?” Du kan minimera anslutningsfönstret.',
            'Keep both windows open. You can minimise the connector. Try asking “Which services have open incidents?”',
          )}
        </li>
      </ol>
      <h3>{t('WebMCP i webbläsaren', 'WebMCP in the browser')}</h3>
      <p>
        {t(
          'Om alternativet Aktivera WebMCP visas kan en kompatibel webbläsarassistent läsa samma uppgifter direkt i fliken. Stödet är experimentellt. Välj bara den här funktionen i en betrodd webbläsare på en betrodd värd.',
          'If Enable WebMCP appears, a compatible browser assistant can read the same information directly in this tab. Support is experimental. Use this option only in a trusted browser on a trusted host.',
        )}
      </p>
      <p class="guide-note">
        {t(
          'Delningen är avstängd från början. Dela bara uppgifter du får lämna ut. Klienten kan spara eller skicka vidare svar. Välj Stoppa MCP, lås eller stäng fliken för att avsluta. Frågor ger inget mätvärde om källan är inaktuell.',
          'Sharing is off by default. Share only data you may disclose. Your client may save or forward replies. Choose Stop MCP, lock NocLoop or close the tab to end access. Stale data is unavailable to the assistant.',
        )}
      </p>
      <p>
        <a href={git + '/blob/main/docs/mcp.md'}>
          {t('Verktyg, behörigheter och felsökning', 'Tools, permissions and troubleshooting')}
        </a>
      </p>
    </>
  )
}
