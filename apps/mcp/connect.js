// This separate loopback window handles a single MessagePort. No connection
// to the desktop client is opened until its user confirms the displayed origin.
const openerTab = window.opener
window.opener = null
const params = new URLSearchParams(location.hash.slice(1))
const expected = params.get('from')
const sv = params.get('lang') === 'sv'
const t = (se, en) => (sv ? se : en)
const element = (id) => document.getElementById(id)
const heading = element('heading'),
  host = element('host'),
  info = element('info'),
  allow = element('allow'),
  cancel = element('cancel')
document.documentElement.lang = sv ? 'sv' : 'en'
let port,
  socket,
  ended = false
cancel.textContent = t('Stäng', 'Close')
heading.textContent = t('Anslut från NocLoop', 'Connect from NocLoop')
info.textContent = t(
  'Öppna inställningarna i NocLoop för att dela status.',
  'Open Settings in NocLoop to share status.',
)
function stop() {
  if (ended) return
  ended = true
  port?.postMessage('end')
  port?.close()
  socket?.close()
  allow.hidden = true
  cancel.textContent = t('Stäng', 'Close')
  heading.textContent = t('Delningen är avstängd', 'Sharing is off')
  info.textContent = t(
    'Starta om anslutningen från NocLoop. Bara en flik kan dela åt gången.',
    'Reconnect from NocLoop. Only one tab can share at a time.',
  )
}
cancel.onclick = () => {
  port?.postMessage('cancel')
  stop()
  window.close()
}
window.addEventListener('pagehide', stop)
if (openerTab && expected && window === window.top) {
  window.addEventListener('message', (e) => {
    if (
      port ||
      ended ||
      e.origin !== expected ||
      e.source !== openerTab ||
      e.data !== 'nocloop:link' ||
      e.ports.length !== 1
    )
      return
    const site = new URL(e.origin)
    if (
      site.protocol !== 'https:' &&
      !(site.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(site.hostname))
    )
      return
    port = e.ports[0]
    port.onmessage = (event) => {
      if (event.data === 'end') {
        stop()
        window.close()
        return
      }
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event.data))
    }
    host.textContent = e.origin
    heading.textContent = t('Dela status med din AI-klient?', 'Share status with your AI client?')
    info.textContent = t(
      'Kontrollera adressen ovan. Klienten kan läsa status, avbrott och svarstider för numrerade tjänster. Den kan spara svaren.',
      'Check the address above. Your client can read status, incidents and timings for numbered services. It may keep the answers.',
    )
    allow.textContent = t('Tillåt läsning', 'Allow read access')
    allow.hidden = false
    allow.onclick = () => {
      if (socket || ended) return
      allow.hidden = true
      const token = document.querySelector('meta[name=ticket]').content
      socket = new WebSocket('ws://' + location.host + '/connect', token)
      socket.onclose = socket.onerror = stop
      socket.onmessage = (event) => {
        try {
          port.postMessage(JSON.parse(event.data))
        } catch {
          stop()
        }
      }
      socket.onopen = () => {
        if (ended) return socket.close()
        port.postMessage('active')
        heading.textContent = t('Du delar status', 'Sharing status')
        info.textContent = t(
          'Låt det här fönstret och NocLoop-fliken vara öppna. Du kan minimera fönstret.',
          'Keep this window and the NocLoop tab open. You can minimise this window.',
        )
        cancel.textContent = t('Sluta dela', 'Stop sharing')
      }
    }
  })
  openerTab.postMessage('nocloop:ready', expected)
}
if (openerTab) {
  const watch = setInterval(() => {
    if (ended || openerTab.closed) {
      clearInterval(watch)
      stop()
    }
  }, 1000)
}
