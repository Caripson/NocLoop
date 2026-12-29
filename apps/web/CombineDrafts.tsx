import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { catalog } from '../../locales/catalog.ts'
import { messageIds, type Proposal } from '../../packages/contracts/translation.ts'

type Lines = Proposal['messages']
type Props = {
  language: 'sv' | 'en'
  current: Lines
  other: Proposal
  finish: (lines?: Lines) => void
}

export function CombineDrafts({ language, current, other, finish }: Props) {
  const box = useRef<HTMLDialogElement>(null)
  const [picked, choose] = useState<Lines>({})
  const t = (sv: string, en: string) => (language === 'sv' ? sv : en)
  const proposed = messageIds.filter((key) => !!other.messages[key])
  const added = proposed.filter((key) => !current[key]?.trim())
  const conflicts = proposed.filter(
    (key) => current[key]?.trim() && current[key]?.trim() !== other.messages[key],
  )
  const pending = conflicts.filter((key) => !picked[key])
  const changes =
    added.length > 0 || conflicts.some((key) => picked[key] && picked[key] !== current[key]?.trim())

  useLayoutEffect(() => {
    const node = box.current!
    node.showModal()
    return () => node.close()
  }, [])

  function apply() {
    if (pending.length || !changes) return
    const next = { ...current, ...picked }
    for (const id of added) next[id] = other.messages[id]!
    finish(next)
  }
  return (
    <dialog
      class="combine"
      ref={box}
      aria-labelledby="combine-title"
      onCancel={(event) => {
        event.preventDefault()
        finish()
      }}
    >
      <div class="combine-intro">
        <h2 id="combine-title">{t('Kombinera utkast', 'Combine drafts')}</h2>
        <p>
          <bdi>{other.name}</bdi> · {other.language}
        </p>
        <p>
          {t('Nya rader', 'New lines')} {added.length} · {t('Olika förslag', 'Different suggestions')}{' '}
          {conflicts.length} · {t('Redan lika', 'Identical lines')}{' '}
          {proposed.length - added.length - conflicts.length}
        </p>
      </div>
      <div class="combine-review">
        {!added.length && !conflicts.length && (
          <p>
            {t(
              'Alla förslag i filen finns redan i ditt utkast.',
              'Your draft already includes every suggestion in this file.',
            )}
          </p>
        )}
        {!!added.length && (
          <details open={added.length <= 3}>
            <summary>{t('Rader som läggs till', 'Lines to add')}</summary>
            {added.map((id) => (
              <div class="addition" key={id}>
                <span>{catalog[language].messages[id]}</span>
                <bdi lang={other.language}>{other.messages[id]}</bdi>
              </div>
            ))}
          </details>
        )}
        {!!conflicts.length && (
          <p>{t('Välj en formulering för varje rad.', 'Choose one version of each line.')}</p>
        )}
        {conflicts.map((id) => (
          <fieldset key={id}>
            <legend>
              {catalog[language].messages[id]} <small>{id}</small>
            </legend>
            {([current[id]!.trim(), other.messages[id]!] as const).map((text, index) => (
              <label key={index}>
                <input
                  type="radio"
                  name={'choice-' + id}
                  value={index}
                  checked={picked[id] === text}
                  onChange={() => choose({ ...picked, [id]: text })}
                />
                <span>
                  <small>{index ? t('Från filen', 'From file') : t('Ditt utkast', 'Your draft')}</small>
                  <bdi lang={other.language}>{text}</bdi>
                </span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <div class="combine-actions">
        <span role="status">
          {pending.length ? t('Val kvar', 'Choices left') + ' · ' + pending.length : ''}
        </span>
        <button type="button" onClick={() => finish()}>
          {t('Avbryt', 'Cancel')}
        </button>
        <button type="button" class="primary" disabled={!!pending.length || !changes} onClick={apply}>
          {t('Slå ihop', 'Merge')}
        </button>
      </div>
    </dialog>
  )
}
