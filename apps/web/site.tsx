import '../../packages/views/common.css'
import '../../site/site.css'
import { render } from 'preact'
import { Appearance } from '../../packages/views/Appearance.tsx'

const mount = document.getElementById('appearance')
if (mount) render(<Appearance l={document.documentElement.lang === 'en' ? 'en' : 'sv'} />, mount)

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
