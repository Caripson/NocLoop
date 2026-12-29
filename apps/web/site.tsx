import '../../packages/views/common.css'
import '../../site/site.css'
import { render } from 'preact'
import { Appearance } from '../../packages/views/Appearance.tsx'

const mount = document.getElementById('appearance')
if (mount) render(<Appearance l={document.documentElement.lang === 'sv' ? 'sv' : 'en'} />, mount)

const language = document.querySelector<HTMLDetailsElement>('details.language-picker')
if (language) {
  const outside = (e: Event) => {
    if (e.target instanceof Node && !language.contains(e.target)) language.open = false
  }
  document.addEventListener('pointerdown', outside)
  document.addEventListener('focusin', outside)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !language.open) return
    language.open = false
    language.querySelector('summary')?.focus()
  })
  const links = language.querySelectorAll<HTMLAnchorElement>('a[hreflang]')
  const preserveSection = () => {
    // Keep only public section anchors, never forward an arbitrary hash.
    const section = location.hash.slice(1)
    const known = /^[a-z-]+$/.test(section) && document.getElementById(section)
    for (const link of links) link.hash = known ? section : ''
  }
  preserveSection()
  window.addEventListener('hashchange', preserveSection)
  for (const link of links)
    link.addEventListener('click', () => {
      language.open = false
    })
}

const switches = document.querySelector<HTMLElement>('.scene-switch')
if (switches) {
  const choices = switches.querySelectorAll<HTMLButtonElement>('[data-preview]')
  const panels = document.querySelectorAll<HTMLElement>('[data-scene]')
  for (const choice of choices)
    choice.addEventListener('click', () => {
      for (const tab of choices) tab.setAttribute('aria-pressed', String(tab === choice))
      for (const panel of panels) panel.hidden = panel.dataset.scene !== choice.dataset.preview
    })
  switches.hidden = false
}
