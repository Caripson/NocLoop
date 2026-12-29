import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { ArrowUpRight, List, Monitor, X } from 'lucide-preact'
import { catalog } from '../../locales/catalog.ts'
import { languages, languageName, type Message, tx } from '../../packages/contracts/language.ts'
import type { Proposal } from '../../packages/contracts/translation.ts'
import { Example } from './ExampleDisplay.tsx'

type Props = {
  language: 'sv' | 'en'
  draft: Proposal
  finish: (line?: Message) => void
}

export function ReviewDraft({ language, draft, finish }: Props) {
  const box = useRef<HTMLDialogElement>(null)
  const requested = useRef<Message | undefined>(undefined)
  const [at, select] = useState<number | null>(null)
  const [query, search] = useState('')
  const t = (sv: string, en: string) => (language === 'sv' ? sv : en)
  const lines = Object.keys(draft.messages) as Message[]
  // Corrections should be compared with the text readers actually see.
  // A new language has no installed copy, so keep the editor as its reference.
  const installed = languages.find((code) => code === draft.language)
  const reference = installed ?? language
  const find = (value: string) => value.normalize('NFC').toLowerCase()
  const matches = lines.filter((key) =>
    [key, catalog[language].messages[key], catalog[reference].messages[key], draft.messages[key]!].some((v) =>
      find(v).includes(find(query.trim())),
    ),
  )
  const canPreview = lines.some((key) => key.startsWith('wall.'))
  const scenes = [
    { time: 0, name: t('Patrull', 'Patrol') },
    { time: 35, name: t('P1 · Avbrott', 'P1 · Outage') },
    { time: 150, name: t('Återställning', 'Recovery') },
  ]
  const fallback = tx(reference)
  // The dialog receives a snapshot of the validated draft. Only wall labels
  // on the locked fictional example can use its plain text, never controls.
  const text = (id: Message) => (id.startsWith('wall.') ? (draft.messages[id] ?? fallback(id)) : fallback(id))
  useLayoutEffect(() => {
    const node = box.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      class="draft-review"
      aria-labelledby="review-title"
      ref={box}
      onClose={() => finish(requested.current)}
    >
      <div class="review-heading">
        <div>
          <h2 id="review-title">{t('Mina förslag', 'My suggestions')}</h2>
          <p>
            <bdi lang={draft.language}>{draft.name}</bdi> · {draft.language} · {lines.length} /{' '}
            {Object.keys(catalog.en.messages).length}
          </p>
        </div>
        <button
          type="button"
          aria-label={t('Stäng granskning', 'Close review')}
          onClick={() => box.current?.close()}
        >
          <X aria-hidden="true" />
        </button>
      </div>
      {canPreview && (
        <div class="review-scenes" role="group" aria-label={t('Granska på TV', 'Preview on a TV')}>
          <button type="button" aria-pressed={at === null} onClick={() => select(null)}>
            <List aria-hidden="true" />
            {t('Lista', 'List')}
          </button>
          {scenes.map((scene) => (
            <button
              type="button"
              key={scene.time}
              aria-pressed={at === scene.time}
              onClick={() => select(scene.time)}
            >
              {scene.name}
            </button>
          ))}
        </div>
      )}
      {at === null ? (
        <div class="review-list">
          {lines.length > 6 && (
            <label>
              {t('Sök i mina förslag', 'Search my suggestions')}
              <input
                type="search"
                autoComplete="off"
                value={query}
                onInput={(e) => search(e.currentTarget.value)}
              />
            </label>
          )}
          {!matches.length && <p role="status">{t('Inga träffar', 'No results')}</p>}
          {matches.map((key) => (
            <div class="review-line" key={key}>
              <div>
                <small>{key}</small>
                <p class="review-reference">
                  {installed ? t('Nuvarande text', 'Current wording') : t('Original', 'Source')} ·{' '}
                  <span lang={reference}>{languageName(reference)}</span>
                </p>
                <p lang={reference}>{catalog[reference].messages[key]}</p>
                <p class="review-reference">{t('Ditt förslag', 'Your suggestion')}</p>
                <bdi lang={draft.language}>{draft.messages[key]}</bdi>
                {installed && draft.messages[key] === catalog[installed].messages[key] && (
                  <p class="review-reference">{t('Texten är redan densamma.', 'Already in use.')}</p>
                )}
              </div>
              <button
                type="button"
                aria-label={t('Ändra ', 'Edit ') + key}
                onClick={() => {
                  requested.current = key
                  box.current?.close()
                }}
              >
                {t('Ändra', 'Edit')} <ArrowUpRight aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <figure class="review-example">
          <figcaption>
            <Monitor aria-hidden="true" />
            <span>
              {t(
                'Fiktiva tjänster med dina förslag. Övrig text visas på följande språk',
                'Fictional services with your suggestions. Remaining text',
              )}{' '}
              · <span lang={reference}>{languageName(reference)}</span>
            </span>
          </figcaption>
          <div inert lang={reference}>
            <Example at={at} l={reference} previewText={text} />
          </div>
        </figure>
      )}
    </dialog>
  )
}
