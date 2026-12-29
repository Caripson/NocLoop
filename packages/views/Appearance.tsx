import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Check, ChevronDown, Monitor, Moon, Sun } from 'lucide-preact'
import { tx, type LanguageCode } from '../contracts/language.ts'

const modes = ['system', 'light', 'dark'] as const
const icons = { system: Monitor, light: Sun, dark: Moon }
type Mode = (typeof modes)[number]
function current(): Mode {
  const value = document.documentElement.dataset.appearance
  return value === 'light' || value === 'dark' ? value : 'system'
}
export function useAppearance() {
  const [mode, change] = useState(current)
  useLayoutEffect(() => {
    const update = () => change(current())
    update()
    window.addEventListener('nocloop:changed', update)
    return () => window.removeEventListener('nocloop:changed', update)
  }, [])
  return mode
}
export function useDark() {
  const mode = useAppearance()
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  useLayoutEffect(() => {
    const scheme = matchMedia('(prefers-color-scheme: dark)')
    const update = () => setDark(scheme.matches)
    update()
    scheme.addEventListener('change', update)
    return () => scheme.removeEventListener('change', update)
  }, [])
  return mode === 'system' ? dark : mode === 'dark'
}
export function Appearance({ l, custom = false }: { l: LanguageCode; custom?: boolean }) {
  const mode = useAppearance()
  const t = tx(l)
  const [open, show] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const Icon = icons[mode]
  const label = t('appearance.choose')
  const ephemeral = document.documentElement.dataset.appearanceStorage !== 'enabled'
  function close() {
    show(false)
    button.current?.focus({ preventScroll: true })
  }
  useLayoutEffect(() => {
    if (!open) return
    const node = box.current!
    const menu = node.querySelector<HTMLElement>('.look-menu')!
    function position() {
      menu.style.removeProperty('--shift')
      const r = menu.getBoundingClientRect()
      menu.style.setProperty(
        '--shift',
        (r.left < 10 ? 10 - r.left : Math.min(0, innerWidth - 10 - r.right)) + 'px',
      )
    }
    const hide = (e: Event) => {
      if (e.target instanceof Node && !node.contains(e.target)) show(false)
    }
    const cancel = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
      }
    }
    position()
    menu.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true })
    document.addEventListener('pointerdown', hide)
    document.addEventListener('focusin', hide)
    document.addEventListener('keydown', cancel)
    window.addEventListener('resize', position)
    return () => {
      document.removeEventListener('pointerdown', hide)
      document.removeEventListener('focusin', hide)
      document.removeEventListener('keydown', cancel)
      window.removeEventListener('resize', position)
    }
  }, [open])
  return (
    <div class="look" ref={box}>
      <button
        type="button"
        class="look-trigger"
        ref={button}
        aria-label={label}
        aria-expanded={open}
        title={label + ' · ' + t(`appearance.${mode}`)}
        onClick={() => show(!open)}
      >
        <Icon aria-hidden="true" />
        <ChevronDown aria-hidden="true" />
      </button>
      {open && (
        <div class="look-menu" role="group" aria-label={label}>
          <strong>{label}</strong>
          {modes.map((option) => {
            const Symbol = icons[option]
            return (
              <button
                type="button"
                key={option}
                aria-pressed={mode === option}
                onClick={() => {
                  document.documentElement.dataset.appearance = option
                  window.dispatchEvent(new Event('nocloop:choose'))
                  window.dispatchEvent(new Event('nocloop:changed'))
                  close()
                }}
              >
                <Symbol aria-hidden="true" />
                {t(`appearance.${option}`)}
                {mode === option && <Check class="end" aria-hidden="true" />}
              </button>
            )
          })}
          {custom && <small>{t('appearance.custom')}</small>}
          {ephemeral && <small>{t('appearance.ephemeral')}</small>}
        </div>
      )}
    </div>
  )
}
