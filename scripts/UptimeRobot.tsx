import { ArrowUpRight } from 'lucide-preact'
import { brand } from '../brand.ts'
import type { SiteLanguage } from '../packages/views/Language.tsx'

export const signup = 'https://dashboard.uptimerobot.com/sign-up'
const direct = 'https://uptimerobot.com/'

// Only the approved Pages build opts in. A deployment can supply a public
// identifier, never a URL, HTML, or an arbitrary tracking query.
export function affiliateLink(site: string | undefined, id: string | undefined) {
  if (!id) return
  if (site !== 'https://caripson.github.io/NocLoop/' || !/^[a-zA-Z0-9_-]{1,48}$/.test(id))
    throw Error('Invalid UptimeRobot affiliate configuration')
  return direct + '?red=' + id
}

export function AccountSteps({ lang }: { lang: SiteLanguage }) {
  const sv = lang === 'sv'
  return (
    <>
      <h2 id="account">{sv ? 'Börja hos UptimeRobot' : 'Start with UptimeRobot'}</h2>
      <ol>
        <li>
          <a href={signup}>{sv ? 'Skapa ett UptimeRobot-konto' : 'Create an UptimeRobot account'}</a>
          {sv ? ' eller logga in på ditt befintliga konto.' : ' or sign in to your existing account.'}
        </li>
        <li>
          {sv
            ? 'Lägg till din webbplats som en HTTP(S)-mätpunkt i UptimeRobot och invänta den första mätningen.'
            : 'In UptimeRobot, add your site as an HTTP(S) monitor and wait for the first check.'}
        </li>
        <li>
          {sv ? 'Öppna ' : 'Open '}
          <a href="https://dashboard.uptimerobot.com/integrations">Integrations &amp; API</a>
          {sv ? ' och kopiera din ' : ' and copy your '}
          <strong>Read-only API Key</strong>.
          {sv ? ' Använd bara den skrivskyddade nyckeln i NocLoop.' : ' Keep your Main API Key private.'}
        </li>
      </ol>
    </>
  )
}

export function AffiliateChoice({ lang, href }: { lang: SiteLanguage; href: string }) {
  const sv = lang === 'sv'
  return (
    <section class="provider-choice" id="uptimerobot" aria-labelledby="provider-title" data-nosnippet="">
      <h2 id="provider-title">{sv ? 'Reklam för UptimeRobot' : 'Advertisement for UptimeRobot'}</h2>
      <p id="commission">
        {sv
          ? `Om du registrerar dig via annonslänken och väljer ett betalt abonnemang kan UptimeRobot betala provision till NocLoops skapare ${brand.author}.`
          : `If you sign up through the affiliate link and choose a paid plan, UptimeRobot may pay a commission to NocLoop’s creator, ${brand.author}.`}
      </p>
      <p>
        {sv
          ? 'UptimeRobot kan använda en kaka i 30 dagar för att koppla din registrering till annonslänken. Direktlänken saknar partnerkod.'
          : 'UptimeRobot may use a cookie for 30 days to link your signup to the referral. The direct link has no referral code.'}
      </p>
      <div>
        <a class="btn" href={direct} rel="noreferrer">
          {sv ? 'UptimeRobot · Direktlänk' : 'UptimeRobot · Direct link'} <ArrowUpRight aria-hidden="true" />
        </a>
        <a class="btn" href={href} rel="sponsored nofollow noreferrer" aria-describedby="commission">
          {sv ? 'UptimeRobot · Annonslänk' : 'UptimeRobot · Affiliate link'}{' '}
          <ArrowUpRight aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}
