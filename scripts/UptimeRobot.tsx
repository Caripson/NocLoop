import { ArrowUpRight, Cookie } from 'lucide-preact'
import type { ComponentChildren } from 'preact'
import type { SiteLanguage } from '../packages/views/Language.tsx'
import { destinations, referralInfo, type Destination } from '../packages/views/referrals.ts'

// A deployment may supply a public identifier, never a URL, HTML or query.
export function affiliateId(site: string | undefined, id: string | undefined) {
  if (!id) return
  if (site !== 'https://caripson.github.io/NocLoop/' || !/^[a-zA-Z0-9_-]{1,48}$/.test(id))
    throw Error('Invalid UptimeRobot affiliate configuration')
  return id
}

type Options = { lang: SiteLanguage; referral?: string }
export function ProviderLink({
  lang,
  referral,
  to,
  children,
  button,
}: Options & { to: Destination; children: ComponentChildren; button?: boolean }) {
  // The actual href defaults to the direct destination, even without JS.
  const href = destinations[to]
  return (
    <a
      href={href}
      class={button ? 'btn' : undefined}
      rel={referral ? 'sponsored nofollow noreferrer' : 'noreferrer'}
      data-provider={referral && to}
      data-affiliate={referral && href + '?red=' + referral}
    >
      {children}
      {referral && (
        <span class="ad-label" data-nosnippet="">
          {lang === 'sv' ? 'Reklam' : 'Ad'}
        </span>
      )}
    </a>
  )
}

export function AccountSteps({ lang, referral }: Options) {
  const sv = lang === 'sv'
  return (
    <>
      <h2 id="account">{sv ? 'Börja hos UptimeRobot' : 'Start with UptimeRobot'}</h2>
      <ol>
        <li>
          <ProviderLink lang={lang} referral={referral} to="signup">
            {sv ? 'Skapa ett UptimeRobot-konto' : 'Create an UptimeRobot account'}
          </ProviderLink>
          {sv ? ' eller logga in på ditt befintliga konto.' : ' or sign in to your existing account.'}
        </li>
        <li>
          {sv
            ? 'Lägg till din webbplats som en HTTP(S)-mätpunkt i UptimeRobot och invänta den första mätningen.'
            : 'In UptimeRobot, add your site as an HTTP(S) monitor and wait for the first check.'}
        </li>
        <li>
          {sv ? 'Öppna ' : 'Open '}
          <ProviderLink lang={lang} referral={referral} to="integrations">
            Integrations &amp; API
          </ProviderLink>
          {sv ? ' och kopiera din ' : ' and copy your '}
          <strong>Read-only API Key</strong>.
          {sv ? ' Använd bara den skrivskyddade nyckeln i NocLoop.' : ' Keep your Main API Key private.'}
        </li>
      </ol>
    </>
  )
}

export function LinkSettings({ lang, home }: { lang: SiteLanguage; home: string }) {
  return (
    <a class="link-settings" href={home + 'about/#uptimerobot'} data-link-settings="">
      <Cookie aria-hidden="true" />
      {referralInfo(lang === 'sv').settings}
    </a>
  )
}

export function AffiliateChoice({ lang, home, referral }: Options & { home: string }) {
  const sv = lang === 'sv'
  const info = referralInfo(sv)
  return (
    <section class="provider-choice" id="uptimerobot" aria-labelledby="provider-title" data-nosnippet="">
      <h2 id="provider-title">{sv ? 'Reklam för UptimeRobot' : 'Advertisement for UptimeRobot'}</h2>
      <p id="commission">{info.disclosure}</p>
      <p>{info.cookie}</p>
      <h3>{info.pagesTitle}</h3>
      <dl class="referral-pages">
        {info.pages.map(({ path, title, links }) => (
          <div>
            <dt>
              <a href={home + path}>{title}</a>
            </dt>
            <dd>{links}</dd>
          </div>
        ))}
      </dl>
      <p>{info.retention}</p>
      <p>
        {sv
          ? 'Ett nytt val gäller framtida klick. Kakor som UptimeRobot redan har satt kan du radera i webbläsaren.'
          : 'Changes apply to future clicks. You can clear any cookies already set by UptimeRobot in your browser.'}
      </p>
      <div>
        <ProviderLink lang={lang} referral={referral} to="website" button>
          {sv ? 'Besök UptimeRobot' : 'Visit UptimeRobot'} <ArrowUpRight aria-hidden="true" />
        </ProviderLink>
        <LinkSettings lang={lang} home={home} />
      </div>
      <noscript>
        <p>
          {sv ? 'Utan JavaScript används bara direktlänkar.' : 'With JavaScript off, all links are direct.'}
        </p>
      </noscript>
    </section>
  )
}
