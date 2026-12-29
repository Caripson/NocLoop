import { useMemo } from 'preact/hooks'
import { replay } from '../../fixtures/scenario.ts'
import type { Lang, Theme } from '../../packages/contracts/model.ts'
import { tx } from '../../packages/contracts/language.ts'
import { Wall } from '../../packages/views/Wall.tsx'

export function Example({
  l,
  at,
  theme,
  previewText,
}: {
  l: Lang
  at: number
  theme?: Theme
  previewText?: ReturnType<typeof tx>
}) {
  // Snapshot of the fictional rehearsal only. Never open a vault or a service session here.
  const snapshot = useMemo(() => {
    const snapshot = replay(at, l)
    // Keep a representative five services per site. This includes all three
    // affected services and avoids clipping the preview on a phone.
    const config = snapshot.m.config
    for (const profile of config.profiles)
      profile.scope = profile.views.flatMap((view) =>
        config.services
          .filter((s) => s.site === view.site && profile.scope.includes(s.id))
          .slice(0, 5)
          .map((s) => s.id),
      )
    return snapshot
  }, [at, l])
  const m = !theme
    ? snapshot.m
    : {
        ...snapshot.m,
        config: {
          ...snapshot.m.config,
          profiles: snapshot.m.config.profiles.map((profile) => ({ ...profile, theme })),
        },
      }
  return (
    <Wall
      m={m}
      mode="demo"
      capture
      locked
      previewText={previewText ?? tx(l)}
      now={snapshot.now}
      position={snapshot.pos}
    />
  )
}
