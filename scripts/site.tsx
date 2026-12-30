import { mkdirSync, writeFileSync } from 'node:fs'
import { renderToString } from 'preact-render-to-string'
import { alternates, pages, sections, siteAssets } from './site-assets.ts'
import {
  ArrowRight,
  ArrowUpRight,
  Cable,
  Monitor,
  ShieldCheck,
  HardDrive,
  Play,
  Check,
  Download,
  ChevronRight,
  MonitorCheck,
  FolderLock,
  Languages,
  Palette,
} from 'lucide-preact'
import { Preview } from '../apps/web/DemoPreview.tsx'
import { McpGuide, ScreenGuide, Support } from './ScreenGuide.tsx'
import { AccountSteps, AffiliateChoice, affiliateId, ProviderLink, LinkSettings } from './UptimeRobot.tsx'
import { brand as b } from '../brand.ts'
import { Mark } from '../packages/views/Mark.tsx'
import { LanguageFace, siteLanguages, type SiteLanguage } from '../packages/views/Language.tsx'
import { languageName } from '../packages/contracts/language.ts'
import type { Lang } from '../packages/contracts/model.ts'
const git = 'https://github.com/' + b.repo
const tx = (lang: Lang) => (sv: string, en: string) => (lang === 'sv' ? sv : en)
const base = process.env.SITE_URL ?? 'https://' + b.repo.split('/')[0].toLowerCase() + '.github.io' + b.base
if (!/^https:\/\/[a-zA-Z0-9._/-]+\/$/.test(base)) throw Error('SITE_URL')
function introduction(lang: SiteLanguage) {
  return tx(lang)(
    'Samla era tjänster från UptimeRobot på en skärm. Vid ett avbrott ser ni direkt vad som hänt, vem som ansvarar och nästa åtgärd.',
    'Connect your UptimeRobot monitors to one shared display. When a service goes down, see who owns it and what to do next.',
  )
}
function site(lang: SiteLanguage, page: string, root: string, referral?: string) {
  const t = tx(lang),
    en = lang === 'en'
  const home = root + (en ? '' : 'sv/')
  const app = root + 'app/#' + lang,
    demo = root + 'demo/#' + lang,
    guide = home + 'guide/'
  const open = t('Öppna appen', 'Open app'),
    install = t('Installera lokalt', 'Install locally'),
    tour = t('Prova demo', 'Try demo')
  const privacy = t('Integritet', 'Privacy'),
    modes = t('Jämför driftformer', 'Compare modes')
  const logo = (
    <a class="brand" href={home}>
      <img class="mark" src={root + 'mark.svg'} alt="" width="40" height="32" />
      {b.name}
    </a>
  )
  const hero = (
    <a class="btn primary" href={app}>
      {open}
      <ArrowRight />
    </a>
  )
  const images = (mode: string, light: boolean) =>
    root + 'screens/' + mode + '-' + lang + (light ? '-light' : '') + '.webp'
  const credit = t('Skapad av', 'Created by') + ' ' + b.author
  const copy = t(
    'Webbappen kräver en modern webbläsare med säker lagring, en egen skrivskyddad UptimeRobot-nyckel och en öppen, upplåst flik. En stängd eller fryst flik kan inte bevaka dina tjänster. Behåll leverantörens egna larm.',
    'The web app needs a modern browser with secure storage, your own read-only UptimeRobot key and an open, unlocked tab. A closed or frozen tab cannot watch services. Keep provider alerts enabled.',
  )
  const privacyText = t(
    b.name +
      ' har ingen server för dina uppgifter och ingen telemetri. Nyckeln går direkt till UptimeRobot över HTTPS. Leverantörens egna villkor gäller. GitHub Pages tar emot vanliga webbförfrågningar och loggar IP-adresser. Lösenfrasen stannar på din enhet.',
    b.name +
      ' operates no data backend and collects no analytics. Your key goes directly to UptimeRobot over HTTPS under its terms. GitHub Pages receives normal hosting requests and logs IP addresses. Your passphrase stays on your device.',
  )
  const steps = [
    [
      t('Patrull', 'Patrol'),
      t(
        'Se översikten följd av en svarstidsgraf per tjänst. Välj en rad för att stanna på grafen.',
        'See the overview, then a response time chart for each service. Select a row to hold its chart.',
      ),
      'patrol',
    ],
    [
      t('Incident', 'Incident'),
      t(
        'Vid flera bekräftade avbrott växlar skärmen mellan dem. Det mest akuta visas först.',
        'Confirmed outages take over the screen. Each gets a turn, starting with the most urgent.',
      ),
      'incident',
    ],
    [
      t('Återställning', 'Recovery'),
      t(
        'Se hur länge avbrottet varade. Efter 30 sekunder fortsätter nästa vy.',
        'Check the duration. After 30 seconds the next view resumes.',
      ),
      'recovery',
    ],
  ]
  return (
    <>
      <a class="skip" href="#main">
        {t('Till innehållet', 'Skip to content')}
      </a>
      <header class="mast wrap">
        {logo}
        <nav>
          <a href={home + '#loop'}>{t('Så fungerar det', 'How it works')}</a>
          <a href={home + '#compare'}>{t('Driftformer', 'Modes')}</a>
          <a href={guide}>{t('Guide', 'Guide')}</a>
          <a href={git}>
            GitHub <ArrowUpRight />
          </a>
        </nav>
        <div class="end flex">
          <div id="appearance"></div>
          <details class="language-picker">
            <summary title={languageName(lang)}>
              <span class="language-caption">{t('Språk', 'Language')}</span>
              <LanguageFace lang={lang} />
            </summary>
            <div class="language-list">
              {siteLanguages.map((code) => (
                <a
                  lang={code}
                  hreflang={code}
                  aria-current={lang === code ? 'page' : undefined}
                  href={root + (code === 'sv' ? 'sv/' : '') + page}
                >
                  {languageName(code)}
                  {lang === code && <Check aria-hidden="true" />}
                </a>
              ))}
              <div class="language-contribute">
                <a href={root + 'translate/#' + lang}>
                  <Languages aria-hidden="true" />
                  {t('Hjälp till att översätta', 'Help translate')}
                </a>
              </div>
            </div>
          </details>
          {hero}
        </div>
      </header>
      <main id="main">
        {!page ? (
          <>
            <div class="hero-back">
              <section class="hero wrap">
                <div class="pitch">
                  <span class="eyebrow">
                    {t('Öppen källkod · Driftövervakning', 'Open source · Operations display')}
                  </span>
                  <h1>
                    {t('Se avbrottet.', 'Spot outages.')}
                    <br />
                    <em>{t('Agera direkt.', 'Act quickly.')}</em>
                  </h1>
                  <p>{introduction(lang)}</p>
                  <p class="account-note">
                    {t(
                      'För egna mätningar krävs ett konto hos UptimeRobot.',
                      'Live monitoring requires an UptimeRobot account.',
                    )}{' '}
                    <ProviderLink lang={lang} referral={referral} to="signup">
                      {t('Skapa konto', 'Sign up')} <ArrowUpRight aria-hidden="true" />
                    </ProviderLink>
                  </p>
                  <div class="actions">
                    {hero}
                    <a class="btn" href={demo}>
                      <Play />
                      {tour}
                    </a>
                  </div>
                  <a class="install" href={guide + '#local'}>
                    <Download />
                    {install}
                    <ChevronRight />
                  </a>
                </div>
                <Preview lang={lang} />
              </section>
            </div>
            <div class="band">
              <div class="wrap features">
                <div>
                  <Monitor />
                  <span>{t('Direkt i webbläsaren', 'Runs in your browser')}</span>
                </div>
                <div>
                  <FolderLock />
                  <span>{t('Krypterad lokal lagring', 'Encrypted browser storage')}</span>
                </div>
                <div>
                  <ShieldCheck />
                  <span>{t('Ingen telemetri', 'No telemetry')}</span>
                </div>
              </div>
            </div>
            <section class="wrap block" id="loop">
              <span class="eyebrow">{t('Så fungerar det', 'How it works')}</span>
              <h2>{t('Från överblick till åtgärd', 'From overview to action')}</h2>
              <div class="steps">
                {steps.map(([title, text, mode], i) => (
                  <article>
                    {[false, true].map((light) => (
                      <a class={light ? 'mode-light' : 'mode-dark'} href={images(mode, light)}>
                        <img
                          loading="lazy"
                          src={images(mode, light)}
                          width="1600"
                          height="900"
                          alt={t('Simulerad TV-vy för ', 'Simulated TV showing ') + title}
                        />
                      </a>
                    ))}
                    <h3>
                      <span>0{i + 1}</span> {title}
                    </h3>
                    <p>{text}</p>
                  </article>
                ))}
              </div>
            </section>
            <section class="wrap block" id="compare">
              <span class="eyebrow">{modes}</span>
              <h2>{t('Var ska skärmen köras?', 'Where will your display run?')}</h2>
              <div class="modes">
                {[true, false].map((browser) => (
                  <article>
                    {browser ? <MonitorCheck /> : <HardDrive />}
                    <h3>
                      {browser
                        ? t('I webbläsaren', 'In the browser')
                        : t('På en lokal enhet', 'On a local device')}
                    </h3>
                    <p>
                      {browser
                        ? copy
                        : t(
                            'En bakgrundstjänst på din dator eller Raspberry Pi fortsätter läsa mätpunkterna när webbläsaren stängs. Kräver Node.js och en lokal installation.',
                            'A companion on your computer or Raspberry Pi continues reading monitors with the browser closed. Requires Node.js and local installation.',
                          )}
                    </p>
                    <ul>
                      {(browser
                        ? [
                            t('Ingen installation', 'No installation'),
                            t('Krypterat valv i webbläsarprofilen', 'Encrypted profile vault'),
                            t('Lås upp efter omstart', 'Unlock after restart'),
                          ]
                        : [
                            t('Starta med operativsystemet', 'Start with your operating system'),
                            t('Privat journal på disk', 'Private on-disk journal'),
                            t(
                              'Skrivskyddad skärm och parkopplad operatör',
                              'Read-only display and paired operator',
                            ),
                          ]
                      ).map((s) => (
                        <li>
                          <Check />
                          {s}
                        </li>
                      ))}
                    </ul>
                    {browser ? (
                      hero
                    ) : (
                      <a href={guide + '#local'} class="btn">
                        {install}
                        <ArrowRight />
                      </a>
                    )}
                  </article>
                ))}
              </div>
              <p class="footnote">
                {t(
                  'NocLoop är gratis i båda lägena. Incidenter och rapporter lagras på enheten. UptimeRobot har egna villkor och kontrollintervall. Tätare hämtning ger inte fler mätningar.',
                  'NocLoop is free in both modes. Incidents and reports are stored on your device. UptimeRobot plans and check intervals vary. More frequent polling does not create new probes.',
                )}{' '}
                <ProviderLink lang={lang} referral={referral} to="pricing">
                  {t('Se aktuella priser', 'Check current plans')}
                </ProviderLink>
                .
              </p>
            </section>
            <section class="wrap block tools">
              <article>
                <div class="tool-illustration">
                  <Palette aria-hidden="true" />
                  <div aria-hidden="true" class="swatches">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
                <h2>{t('Era färger. Er logotyp.', 'Your colours. Your logo.')}</h2>
                <p>
                  {t(
                    'Prova en egen profil med fiktiva tjänster. Spara en temafil och läs in den på valfri skärm.',
                    'Try a custom look with fictional services. Save your design as a theme file and import it on any display.',
                  )}
                </p>
                <a href={root + 'theme/#' + lang}>
                  {t('Öppna temaverktyget', 'Open the theme designer')} <ArrowRight />
                </a>
              </article>
              <article>
                <div class="tool-illustration">
                  <Languages aria-hidden="true" />
                  <div aria-hidden="true" class="examples">
                    <i>Sv</i>
                    <i>En</i>
                    <i>+</i>
                  </div>
                </div>
                <h2>{t('Bidra med ditt språk.', 'Add your language.')}</h2>
                <p>
                  {t(
                    'Börja med en knapptext eller översätt hela driftvyn. Granska förslagen på skärmen innan du delar dem.',
                    'Start with one button or translate the entire wallboard. Preview your suggestions on screen before you share them.',
                  )}
                </p>
                <a href={root + 'translate/#' + lang}>
                  {t('Föreslå en översättning', 'Suggest a translation')} <ArrowRight />
                </a>
              </article>
              <article id="mcp">
                <div class="tool-illustration">
                  <Cable aria-hidden="true" />
                  <span class="mcp-label">MCP · {t('Skrivskyddat', 'Read-only')}</span>
                </div>
                <h2>{t('Fråga din AI om avbrott.', 'Ask your AI about outages.')}</h2>
                <p>
                  {t(
                    'Dela status, avbrott och svarstider via MCP medan fliken är öppen. AI:n får tjänstenummer och mätvärden. Din API-nyckel förblir privat.',
                    'Share status, incidents and response times through MCP while your tab is open. Your assistant sees numbered services and readings. Your API key stays private.',
                  )}
                </p>
                <a href={guide + '#mcp'}>
                  {t('Anslut en AI-klient', 'Connect an AI client')} <ArrowRight />
                </a>
              </article>
            </section>
            <section id="privacy" class="wrap block prose">
              <h2>{privacy}</h2>
              <p>{privacyText}</p>
              <p>
                {t(
                  'Inställningar, nyckel, mätvärden och incidenter lagras krypterat i IndexedDB i webbappen. Rensar du webbplatsdata eller glömmer lösenfrasen kan du förlora åtkomsten. Spara en krypterad säkerhetskopia.',
                  'Settings, key, readings and incidents are encrypted in IndexedDB in the web edition. Clearing site data or forgetting the passphrase can cost you access. Keep an encrypted backup.',
                )}
              </p>
              <p>
                {t(
                  'Väljer du ett ljust eller mörkt utseende sparas bara det valet separat i webbläsaren. Välj Följ systemet för att rensa det.',
                  'If you choose light or dark mode, just that choice is saved separately in your browser. Select Use system setting to clear it.',
                )}
              </p>
              <a href={home + 'about/'}>{t('Mer om ' + b.name, 'About ' + b.name)}</a>
            </section>
          </>
        ) : (
          <article class="wrap prose block reading">
            <a href={home}>← {t('Till startsidan', 'Back home')}</a>
            {page === 'guide/' ? (
              <>
                <h1>{t('Kom igång', 'Getting started')}</h1>
                <nav aria-label={t('I guiden', 'In this guide')} class="guide-index">
                  <a href="#account">{t('Konto och API-nyckel', 'Account and API key')}</a>
                  <a href="#browser">{t('Webbappen', 'Browser')}</a>
                  <a href="#local">{install}</a>
                  <a href="#display">{t('Skärm och tema', 'Display and theme')}</a>
                  <a href="#mcp">{t('AI och MCP', 'AI & MCP')}</a>
                  <a href="#recover">{t('Omstart', 'Restart')}</a>
                  <a href={home + 'about/#support'}>{t('Testade miljöer', 'Tested platforms')}</a>
                </nav>
                <AccountSteps lang={lang} referral={referral} />
                <h2 id="browser">{t('Webbappen', 'Browser')}</h2>
                <p>{copy}</p>
                <p>
                  {t(
                    'Projekt på samma GitHub Pages-värd delar webbläsarlagring. Använd en egen HTTPS-värd eller installera lokalt för känsliga driftdata.',
                    'Projects on the same GitHub Pages host share browser storage. For sensitive monitoring data, use a dedicated HTTPS host or install locally.',
                  )}
                </p>
                <ol>
                  {(en
                    ? [
                        'Open the app and create a passphrase of at least 12 characters. There is no password reset.',
                        'Enter your own read-only v3 token. Review monitors, select services and replace labels with public aliases before TV use.',
                        'Set owners and actions. Choose the rotation, start the wall and keep it unlocked. A missing successful probe time remains neutral.',
                        'Export an encrypted backup before clearing site data or switching origins. Restore into an empty profile and re-enter your token.',
                      ]
                    : [
                        'Öppna appen och välj en lösenfras med minst 12 tecken. Den kan inte återställas.',
                        'Ange din skrivskyddade v3-nyckel. Välj tjänster och byt ut privata namn mot publika alias före TV-visning.',
                        'Ange ansvariga och åtgärder. Välj rotation, starta driftvyn och håll fliken upplåst. Utan mättid visas neutral status.',
                        'Exportera en krypterad kopia innan du rensar data eller byter webbplats. Återläs i en tom profil och ange nyckeln igen.',
                      ]
                  ).map((s) => (
                    <li>{s}</li>
                  ))}
                </ol>
                {hero}
                <h2 id="local">{install}</h2>
                <p>
                  {t(
                    'Du behöver Git, Node.js 24 och npm. Kör i en terminal på enheten. Ange bara en skrivskyddad nyckel vid den dolda frågan.',
                    'You need Git, Node.js 24 and npm. Run these commands on the display device. Enter only a read-only token at the hidden prompt.',
                  )}
                </p>
                <pre>
                  {'git clone ' +
                    git +
                    '.git\ncd ' +
                    b.name +
                    '\nnpm ci\nnpm run setup:local\nnpm run start:local'}
                </pre>
                <p>
                  {t(
                    'Öppna http://127.0.0.1:4178 på samma enhet. Använd en separat webbläsarprofil för operatören. Kör följande i en andra terminal för engångskoden.',
                    'Open http://127.0.0.1:4178 on the same device. Use a separate operator profile. Run this in another terminal for a pairing code.',
                  )}
                </p>
                <pre>npm run pair</pre>
                <p>
                  <a href={git + '/blob/main/docs/operations.md'}>
                    {t('Autostart, Docker, Pi och återställning', 'Startup, Docker, Pi and recovery')}
                  </a>
                </p>
                <ScreenGuide lang={lang} root={root} />
                <McpGuide lang={lang} git={git} />
                <h2>{privacy}</h2>
                <p>{privacyText}</p>
              </>
            ) : (
              <>
                <h1>
                  {t('Om', 'About')} {b.name}
                </h1>
                <p>
                  {b.name}{' '}
                  {t('är en gratis statuspanel för UptimeRobot.', 'is a free dashboard for UptimeRobot.')}
                </p>
                <p>
                  {credit}. MIT · {b.version}
                </p>
                <h2>{t('Arkitektur och stöd', 'Architecture and support')}</h2>
                <p>
                  {t(
                    'Webbläsaren och den lokala tjänsten använder samma incidentregler och samma TV-vy. UptimeRobot v3 är den enda skarpa källan. Inga utskick finns i den här versionen. För obemannad drift krävs den lokala tjänsten.',
                    'The browser and companion share incident rules and a TV view. UptimeRobot v3 is the only live source. This version sends no alerts externally. Unattended operation requires the companion.',
                  )}
                </p>
                <p>
                  {t(
                    'Publik förhandsversion. Inför obemannad drift återstår bland annat tester på fysiska skärmar och med en egen HTTPS-värd.',
                    'Public preview. Checks on physical TVs and a dedicated HTTPS host are still needed before unattended deployment.',
                  )}
                </p>
                <p>{privacyText}</p>
                <Support lang={lang} />
                <h2>{t('Anpassa era skärmar', 'Brand your displays')}</h2>
                <p>
                  {t(
                    'Välj färger, lägg in en logotyp och prova temat med fiktiva mätvärden. Du kan lämna över en temafil utan att dela kontot.',
                    'Choose colours, add a logo and preview a theme with fictional readings. Pass the file to an operator without sharing account access.',
                  )}
                </p>
                <p>
                  <a class="btn" href={root + 'theme/#' + lang}>
                    {t('Prova ett tema', 'Try a theme')}
                  </a>
                </p>
                <h2>{t('Saknar du ditt språk?', 'Missing your language?')}</h2>
                <p>
                  {t(
                    'Föreslå en bättre knapptext eller översätt hela TV-vyn. Du kan spara ett utkast på datorn och fortsätta senare.',
                    'Suggest a clearer button label or translate the entire wallboard. You can save a draft on your device and continue later.',
                  )}
                </p>
                <p>
                  <a class="btn" href={root + 'translate/#' + lang}>
                    {t('Öppna översättningsverktyget', 'Open the translation editor')}
                  </a>
                </p>
                <p>
                  <a href={git + '/blob/main/CHANGELOG.md'}>{t('Versionshistorik', 'Release notes')}</a> ·{' '}
                  <a href={git + '/blob/main/CONTRIBUTING.md'}>{t('Bidra', 'Contribute')}</a> ·{' '}
                  <a href={git + '/blob/main/docs/verification.md'}>{t('Verifiering', 'Verification')}</a>
                </p>
                {referral && <AffiliateChoice lang={lang} home={home} referral={referral} />}
              </>
            )}
          </article>
        )}
      </main>
      <footer class="wrap site-footer">
        {logo}
        <span>
          {credit} · <a href={root + 'licenses.txt'}>{t('MIT och licenser', 'MIT and licenses')}</a>
        </span>
        <a href={home + '#compare'}>{modes}</a>
        <a href={home + '#privacy'}>{privacy}</a>
        <a href={guide}>{t('Guide', 'Guide')}</a>
        <a href={guide + '#mcp'}>{t('AI och MCP', 'AI & MCP')}</a>
        <a href={home + 'about/'}>{t('Om', 'About')}</a>
        <a href={root + 'theme/#' + lang}>{t('Prova ett tema', 'Try a theme')}</a>
        <a href={root + 'translate/#' + lang}>{t('Hjälp till att översätta', 'Help translate')}</a>
        {referral && <LinkSettings lang={lang} home={home} />}
        <a href={root + 'sitemap.xml'}>{t('Webbplatskarta', 'Sitemap')}</a>
      </footer>
    </>
  )
}
function siteMeta(lang: SiteLanguage, page: string, title: string) {
  const t = tx(lang)
  const home = base + (lang === 'sv' ? 'sv/' : '')
  const canonical = home + page
  const description =
    page === 'guide/'
      ? t(
          'Skapa ett UptimeRobot-konto, anslut en skrivskyddad API-nyckel och välj tjänster i NocLoop. Lär dig hur du delar driftstatus med en AI-klient via MCP.',
          'Set up an UptimeRobot account, connect a read-only API key and choose services for your NocLoop display. Learn how to share status with an AI client via MCP.',
        )
      : page === 'about/'
        ? t(
            'Läs om hur ' +
              b.name +
              ' hanterar driftdata, vilka plattformar som har testats och hur du kan bidra med översättningar.',
            'Learn how ' +
              b.name +
              ' handles monitoring data, which platforms have been tested and how to contribute translations.',
          )
        : t(
            'Följ UptimeRobot på en gemensam skärm med NocLoop. Växla mellan svarstider för varje tjänst och se avbrott, ansvariga och nästa åtgärd.',
            'Turn UptimeRobot monitors into a shared status dashboard. NocLoop cycles through response time charts and brings outages, owners and next steps into focus.',
          )
  const image = base + 'screens/incident-' + lang + '.webp'
  const alt = t(
    'Simulerat avbrott i en betalväxel i Göteborg med ansvarig och nästa åtgärd på skärmen.',
    'Simulated payment gateway outage in Gothenburg showing the owner and next action.',
  )
  const schema = {
    '@context': 'https://schema.org',
    '@type': page === 'about/' ? 'AboutPage' : 'WebPage',
    '@id': canonical + '#page',
    url: canonical,
    name: title,
    description,
    inLanguage: lang,
    ...(page
      ? {
          about: { '@id': base + '#app', name: b.name },
          breadcrumb: {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: b.name, item: home },
              {
                '@type': 'ListItem',
                position: 2,
                name: page === 'guide/' ? t('Kom igång', 'Getting started') : t('Om ', 'About ') + b.name,
                item: canonical,
              },
            ],
          },
        }
      : {
          mainEntity: {
            '@type': 'SoftwareApplication',
            '@id': base + '#app',
            name: b.name,
            url: base,
            description: introduction(lang),
            applicationCategory: 'UtilitiesApplication',
            featureList: [
              t('Automatisk växling mellan tjänster', 'Automatic service rotation'),
              t('Svarstidsgrafer och incidenter', 'Response time charts and incidents'),
              t('Skärmteman', 'Display themes'),
              t('Valfri skrivskyddad delning via MCP', 'Optional read-only MCP tools'),
            ],
            softwareVersion: b.version,
            isAccessibleForFree: true,
            offers: { '@type': 'Offer', price: 0 },
            author: { '@type': 'Person', name: b.author },
            license: git + '/blob/main/LICENSE',
            screenshot: image,
            image: base + 'favicon-96.png',
          },
        }),
  }
  return (
    renderToString(
      <>
        <meta name="description" content={description} />
        <meta name="author" content={b.author} />
        <meta name="robots" content="index,follow,max-image-preview:large" />
        <link rel="canonical" href={canonical} />
        <link rel="sitemap" type="application/xml" href={base + 'sitemap.xml'} />
        {alternates(base, page).map(([code, url]) => (
          <link rel="alternate" hreflang={code} href={url} />
        ))}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={b.name} />
        <meta property="og:locale" content={t('sv_SE', 'en_GB')} />
        <meta property="og:locale:alternate" content={t('en_GB', 'sv_SE')} />
        <meta property="og:url" content={canonical} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:image" content={image} />
        <meta property="og:image:alt" content={alt} />
        <meta property="og:image:type" content="image/webp" />
        <meta property="og:image:width" content="1600" />
        <meta property="og:image:height" content="900" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={image} />
        <meta name="twitter:image:alt" content={alt} />
      </>,
    ) +
    '<script type="application/ld+json">' +
    JSON.stringify(schema).replaceAll('<', '\\u003c') +
    '</script>'
  )
}
// Keep earlier English bookmarks working without duplicating sitemap entries.
const aliases = sections.map((page) => 'en/' + page)
const mark = renderToString(<Mark />)
writeFileSync('mark.svg', mark)
const icon = renderToString(
  <svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 80 80">
    <rect width="80" height="80" fill="#080e1b" />
    <g transform="translate(10 16)">
      <Mark />
    </g>
  </svg>,
)
siteAssets(base, icon)
const referral = affiliateId(process.env.SITE_URL, process.env.NOCLOOP_UPTIMEROBOT_AFFILIATE_ID)
for (const route of [...pages, ...aliases, 'app/', 'demo/', 'theme/', 'translate/', 'local/']) {
  const isSite = pages.includes(route) || aliases.includes(route),
    lang = route.startsWith('sv/') ? 'sv' : 'en',
    t = tx(lang)
  const page = route.replace(/^(en|sv)\//, '')
  const root = '../'.repeat(route.split('/').length - 1) || './'
  const entry = isSite ? 'site' : page === 'app/' ? 'browser' : page.slice(0, -1)
  const title =
    b.name +
    ' · ' +
    (page === 'guide/'
      ? t('Guide till UptimeRobot, driftvyn och MCP', 'UptimeRobot dashboard and MCP setup guide')
      : page === 'about/'
        ? t('Om projektet, integritet och stöd', 'About the project, privacy and support')
        : isSite
          ? t('Driftövervakning med UptimeRobot på TV', 'UptimeRobot dashboard and incident wallboard')
          : entry === 'translate'
            ? t('Översätt', 'Translate')
            : entry === 'theme'
              ? t('Skärmtema', 'Display theme')
              : entry)
  // Allow same-origin robots.txt checks on the public documentation. The
  // live vault and the offline tools retain their separate, narrower policies.
  const connect =
    entry === 'browser' ? 'https://api.uptimerobot.com' : entry === 'local' || isSite ? "'self'" : "'none'"
  const csp =
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; font-src 'self' data:; connect-src " +
    connect +
    "; base-uri 'none'; form-action 'none'; object-src 'none'; worker-src 'none'"
  const meta = isSite ? siteMeta(lang, page, title) : '<meta name="robots" content="noindex">'
  const body = isSite
    ? renderToString(site(lang, page, root, referral))
    : '<div id="root"></div><noscript>JavaScript required</noscript>'
  if (route) mkdirSync(route, { recursive: true })
  writeFileSync(
    route + 'index.html',
    '<!doctype html><html lang="' +
      lang +
      '"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' +
      csp +
      '"><meta name="referrer" content="no-referrer"><meta name="color-scheme" content="light dark"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
      title +
      '</title>' +
      meta +
      (entry === 'local' ? '<link rel="icon" href="/mark.svg">' : '') +
      '<link rel="apple-touch-icon" sizes="180x180" href="/touch.png"></head><body>' +
      body +
      '<script type="module" src="/apps/web/' +
      entry +
      '.tsx"></script>' +
      (isSite && referral ? '<script type="module" src="/apps/web/referrals.ts"></script>' : '') +
      '</body></html>',
  )
}

// GitHub serves this document at any nesting depth. Its links must resolve
// against the reviewed project address, even for an arbitrarily deep URL.
writeFileSync(
  'site/generated/404.html',
  '<!doctype html>' +
    renderToString(
      <html lang="en">
        <head>
          <meta charSet="utf-8" />
          <meta
            http-equiv="Content-Security-Policy"
            content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'"
          />
          <meta name="color-scheme" content="light dark" />
          <meta name="referrer" content="no-referrer" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="robots" content="noindex" />
          <title>Page not found · {b.name}</title>
          <link rel="icon" href={base + 'favicon.ico'} />
          <link rel="stylesheet" href={base + '404.css'} />
        </head>
        <body>
          <main>
            <a href={base}>
              <Mark />
              {b.name}
            </a>
            <p>404</p>
            <h1>Page not found</h1>
            <nav>
              <a href={base}>Home</a>
              <a href={base + 'guide/'}>Setup guide</a>
              <a href={base + 'sv/'} lang="sv" hreflang="sv">
                Svenska
              </a>
            </nav>
          </main>
        </body>
      </html>,
    ),
)
