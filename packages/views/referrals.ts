import { brand } from '../../brand.ts'

// Only destinations a reader can open from the information pages. The API
// and private app have no part in the referral flow.
export const destinations = {
  signup: 'https://dashboard.uptimerobot.com/sign-up',
  pricing: 'https://uptimerobot.com/pricing/',
  integrations: 'https://dashboard.uptimerobot.com/integrations',
  website: 'https://uptimerobot.com/',
} as const
export type Destination = keyof typeof destinations
export const referralPages = [
  { path: '', links: ['signup', 'pricing'] },
  { path: 'guide/', links: ['signup', 'integrations'] },
  { path: 'about/', links: ['website'] },
] as const

export const preferenceDays = 180
export function referralInfo(sv: boolean) {
  const pageNames = sv ? ['Startsidan', 'Guiden', 'Om'] : ['Home', 'Guide', 'About']
  const names: Record<Destination, string> = {
    signup: sv ? 'Skapa konto' : 'Sign up',
    pricing: sv ? 'Priser' : 'Pricing',
    integrations: 'Integrations & API',
    website: 'UptimeRobot.com',
  }
  return {
    settings: sv ? 'Kakor och annonslänkar' : 'Cookies & affiliate links',
    pagesTitle: sv ? 'Sidor med annonslänkar' : 'Pages with affiliate links',
    pages: referralPages.map(({ path, links }, index) => ({
      path,
      title: pageNames[index],
      links: links.map((key) => names[key]).join(' · '),
    })),
    disclosure: sv
      ? `Om du registrerar dig via en annonslänk och väljer ett betalt abonnemang kan UptimeRobot betala provision till NocLoops skapare ${brand.author}.`
      : `If you sign up through an affiliate link and choose a paid plan, UptimeRobot may pay a commission to NocLoop’s creator, ${brand.author}.`,
    cookie: sv
      ? 'UptimeRobot kan använda en kaka i 30 dagar för att koppla din registrering till annonslänken. Direktlänkar går till samma sidor utan partnerkod.'
      : 'UptimeRobot may use a 30-day cookie to link your signup to the referral. Direct links go to the same pages without a referral code.',
    retention: sv
      ? `NocLoop sparar ditt val i webbläsaren i ${preferenceDays} dagar. Du kan ändra det i sidfoten.`
      : `NocLoop stores your choice in this browser for ${preferenceDays} days. You can change it in the footer.`,
    names,
  }
}
