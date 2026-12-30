import * as Consent from 'vanilla-cookieconsent'
import 'vanilla-cookieconsent/dist/cookieconsent.css'
import '../../site/referrals.css'
import {
  destinations,
  preferenceDays,
  referralInfo,
  type Destination,
} from '../../packages/views/referrals.ts'

const sv = document.documentElement.lang === 'sv'
const info = referralInfo(sv)
const language = sv ? 'sv' : 'en'
const storage = 'nocloop.uptimerobot.v1'
const root = document.documentElement
const settings = document.querySelectorAll<HTMLAnchorElement>('[data-link-settings]')
const links = [...document.querySelectorAll<HTMLAnchorElement>('a[data-provider]')].map((anchor) => {
  const name = anchor.dataset.provider as Destination
  const direct = destinations[name]
  const affiliate = anchor.dataset.affiliate ?? ''
  const code = new URL(affiliate).searchParams.get('red') ?? ''
  if (
    !direct ||
    anchor.href !== direct ||
    !/^[a-zA-Z0-9_-]{1,48}$/.test(code) ||
    affiliate !== direct + '?red=' + code
  )
    throw Error('Invalid UptimeRobot destination')
  return { anchor, name, direct, affiliate }
})

type Link = (typeof links)[number]
let pending: Link | undefined
let ready = false
let expires = 0

function choice() {
  if (!ready || !Consent.validConsent() || (expires && expires <= Date.now())) return 'ask'
  return Consent.acceptedCategory('affiliate') ? 'affiliate' : 'direct'
}
function updateLinks() {
  const state = choice()
  root.dataset.referrals = state
  for (const { anchor, direct, affiliate } of links) {
    anchor.href = state === 'affiliate' ? affiliate : direct
    if (state === 'ask' && ready) anchor.setAttribute('aria-haspopup', 'dialog')
    else anchor.removeAttribute('aria-haspopup')
  }
}
function open(link?: Link) {
  pending = link
  Consent.showPreferences()
}
function showContext() {
  const line = document.getElementById('referral-context')
  if (!line) return
  const status = {
    affiliate: sv ? 'Du använder annonslänkar' : 'You’re using affiliate links',
    direct: sv ? 'Du använder direktlänkar' : 'You’re using direct links',
    ask: sv ? 'Välj hur UptimeRobot-länkar ska öppnas' : 'Choose how UptimeRobot links open',
  }
  line.textContent = pending ? 'UptimeRobot · ' + info.names[pending.name] : status[choice()]
  const body = line.closest<HTMLElement>('.pm__body')
  if (body) {
    body.scrollTop = 0
    body.tabIndex = body.scrollHeight > body.clientHeight ? 0 : -1
  }
}

function closeDialog() {
  const link = pending
  pending = undefined
  // The library updates its decision synchronously before closing the
  // preferences panel. Escape, the close icon and the backdrop make no choice.
  expires = Consent.getCookie('expirationTime') || 0
  updateLinks()
  if (link && choice() !== 'ask') location.assign(link.anchor.href)
}

const config: Consent.CookieConsentConfig = {
  mode: 'opt-in',
  autoShow: false,
  hideFromBots: false,
  manageScriptTags: false,
  autoClearCookies: false,
  revision: 1,
  cookie: { name: storage, useLocalStorage: true, expiresAfterDays: preferenceDays },
  categories: { necessary: { enabled: true, readOnly: true }, affiliate: { enabled: false } },
  guiOptions: { preferencesModal: { layout: 'box', equalWeightButtons: true } },
  language: {
    default: language,
    translations: {
      [language]: {
        consentModal: {},
        preferencesModal: {
          title: info.settings,
          closeIconLabel: sv ? 'Stäng utan att ändra' : 'Close without changing',
          acceptAllBtn: sv ? 'Använd annonslänkar' : 'Use affiliate links',
          acceptNecessaryBtn: sv ? 'Använd direktlänkar' : 'Use direct links',
          sections: [
            { description: '<span id="referral-context"></span>' + info.disclosure },
            { description: info.cookie },
            {
              title: info.pagesTitle,
              description: info.pages
                .map(
                  ({ title, links }) =>
                    '<span class="referral-row"><strong>' +
                    title +
                    '</strong><span>' +
                    links +
                    '</span></span>',
                )
                .join(''),
            },
            { description: info.retention },
          ],
        },
      },
    },
  },
  onModalShow: showContext,
  onModalHide: closeDialog,
}

async function initialise() {
  // A grant belongs to the stored choice, not a tab. Drop stale decisions
  // before the library imports changes from another tab or the back cache.
  pending = undefined
  if (ready) Consent.reset(false)
  ready = false
  updateLinks()
  await Consent.run(config)
  expires = Consent.getCookie('expirationTime') || 0
  ready = true
  updateLinks()
}

function primary(event: MouseEvent) {
  return event.button === 0 && !event.altKey && !event.ctrlKey && !event.shiftKey && !event.metaKey
}
function start() {
  for (const trigger of settings) {
    trigger.setAttribute('aria-haspopup', 'dialog')
    trigger.addEventListener('click', (event) => {
      if (!ready || !primary(event)) return
      event.preventDefault()
      open()
    })
  }
  for (const link of links) {
    link.anchor.addEventListener('click', (event) => {
      if (!ready || !primary(event) || choice() !== 'ask') return
      event.preventDefault()
      open(link)
    })
  }
  window.addEventListener('storage', (event) => {
    if (event.key === storage || event.key === null) void initialise()
  })
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) void initialise()
  })
  const expire = () => {
    if (expires && expires <= Date.now()) void initialise()
  }
  document.addEventListener('visibilitychange', expire)
  window.addEventListener('focus', expire)
  document.addEventListener('pointerdown', expire, true)
}

void initialise().then(start)
