import type { Theme } from '../contracts/model.ts'
export function Identity({ theme }: { theme?: Theme }) {
  if (!theme || (!theme.logo && !theme.title)) return null
  return (
    <div class="wall-identity">
      {theme.logo && <img class={theme.plate ? 'plate' : ''} src={theme.logo} alt="" draggable={false} />}
      {theme.title && <span>{theme.title}</span>}
    </div>
  )
}
