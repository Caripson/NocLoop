import { Check, Copy } from 'lucide-preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { SiteLanguage } from '../../packages/views/Language.tsx'

export function CopyDraft({ raw, language }: { raw: string; language: SiteLanguage }) {
  const t = (en: string, sv: string) => (language === 'sv' ? sv : en)
  const details = useRef<HTMLDetailsElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const revision = useRef(0)
  const [state, report] = useState<'idle' | 'pending' | 'copied' | 'manual'>('idle')
  useLayoutEffect(() => {
    report('idle')
    return () => {
      revision.current++
    }
  }, [raw])
  async function copy() {
    const current = revision.current
    report('pending')
    try {
      await navigator.clipboard.writeText(raw)
      if (revision.current === current) report('copied')
    } catch {
      if (revision.current !== current || !details.current || !field.current) return
      details.current.open = true
      field.current.focus()
      field.current.select()
      report('manual')
    }
  }
  const Icon = state === 'copied' ? Check : Copy
  return (
    <div class="copy-draft">
      <button type="button" disabled={state === 'pending'} onClick={copy}>
        <Icon aria-hidden="true" />
        {t('Copy JSON', 'Kopiera JSON')}
      </button>
      <p aria-live="polite">
        {state === 'copied' && t('Copied. Nothing was sent.', 'Kopierat. Inget har skickats.')}
        {state === 'manual' &&
          t(
            'Copy the selected text using your device’s Copy command.',
            'Använd Kopiera på din enhet för att kopiera den markerade texten.',
          )}
      </p>
      <details ref={details}>
        <summary>{t('Show text to copy', 'Visa text att kopiera')}</summary>
        <textarea
          ref={field}
          aria-label={t('JSON to copy', 'JSON att kopiera')}
          rows={8}
          value={raw}
          readOnly
          onFocus={(e) => e.currentTarget.select()}
        />
      </details>
    </div>
  )
}
