import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { active, reliable } from '../../packages/core/engine.ts'
import { displayScope, readDisplay } from '../../packages/core/mcp.ts'
import {
  annotations,
  tools,
  toolNames,
  toolRequest,
  unavailable,
  type ToolName,
  type Reading,
} from '../../packages/contracts/mcp.ts'
import type { Lang, Model } from '../../packages/contracts/model.ts'

type Read = (name: ToolName) => Reading | null
type Manager = { registerTool(tool: object, options?: { signal: AbortSignal }): Promise<void> | void }
type Mode = 'off' | 'waiting' | 'desktop' | 'web' | 'failed'
const connector = 'http://127.0.0.1:4197/'

function manager() {
  const current = (window as Window & { toolManager?: Manager }).toolManager
  const preview = (document as Document & { modelContext?: Manager }).modelContext
  return { api: current ?? preview, current: !!current }
}

async function register(read: Read, signal: AbortSignal) {
  const { api, current } = manager()
  if (!api) throw Error()
  await Promise.all(
    toolNames.map(async (name) => {
      const { description, output } = tools[name]
      const inputSchema = { type: 'object', properties: {}, additionalProperties: false }
      const execute = async (args: unknown) => {
        if (signal.aborted || !args || typeof args !== 'object' || Object.keys(args).length)
          throw Error(unavailable)
        const result = read(name)
        if (!result) throw Error(unavailable)
        return result
      }
      const definition = current
        ? {
            name,
            execute,
            signal,
            naturalLanguageProperties: { description, inputSchema, outputSchema: output.toJSONSchema() },
          }
        : { name, description, execute, signal, annotations, inputSchema }
      await api.registerTool(definition, { signal })
    }),
  )
}

// A user opens a separate loopback window. The vault page makes no network
// requests to it and keeps its original CSP. Only the exact window we opened
// can receive a new MessagePort. No general RPC or operator commands.
function desktop(
  lang: Lang,
  read: Read,
  signal: AbortSignal,
  ready: () => void,
  stop: (failed?: boolean) => void,
) {
  const url = new URL(connector)
  url.hash = new URLSearchParams({ from: location.origin, lang }).toString()
  const popup = window.open(url.href, '_blank', 'popup,width=470,height=530')
  if (!popup) return stop(true)
  let port: MessagePort | undefined
  let linked = false
  // Distinguish an unavailable helper from a user still reviewing consent.
  let timeout = setTimeout(() => stop(true), 6000)
  const watch = setInterval(() => {
    if (popup.closed) stop(!linked)
  }, 1000)
  signal.addEventListener(
    'abort',
    () => {
      clearInterval(watch)
      clearTimeout(timeout)
      port?.postMessage('end')
      port?.close()
      popup.close()
    },
    { once: true },
  )
  window.addEventListener(
    'message',
    (e) => {
      if (port || e.origin !== url.origin || e.source !== popup || e.data !== 'nocloop:ready') return
      clearTimeout(timeout)
      timeout = setTimeout(() => stop(true), 110000)
      const channel = new MessageChannel()
      port = channel.port1
      port.onmessage = (event) => {
        if (signal.aborted) return
        if (event.data === 'cancel') return stop()
        if (event.data === 'end') return stop(!linked)
        if (event.data === 'active') {
          linked = true
          clearTimeout(timeout)
          ready()
          return
        }
        const request = toolRequest.safeParse(event.data)
        if (!request.success || !linked) return stop(true)
        const { id, name } = request.data
        const reading = read(name)
        if (!signal.aborted) port?.postMessage({ id, reading })
      }
      popup.postMessage('nocloop:link', url.origin, [channel.port2])
    },
    { signal },
  )
}

export function useSharing(model: Model | undefined, lang: Lang, current: () => Model | undefined) {
  const [mode, show] = useState<Mode>('off')
  const [lastRead, record] = useState<{ at: number; name: ToolName; count: number }>()
  const session = useRef<AbortController | null>(null)
  const source = useRef(current)
  source.current = current
  const scope = model && displayScope(model)
  function stop(failed = false) {
    session.current?.abort()
    session.current = null
    record(undefined)
    show(failed ? 'failed' : 'off')
  }
  useLayoutEffect(() => {
    const reset = () => stop()
    window.addEventListener('pagehide', reset)
    return () => {
      window.removeEventListener('pagehide', reset)
      if (session.current) stop()
    }
  }, [scope])
  function start(target: 'desktop' | 'web') {
    const initial = current()
    if (
      !initial ||
      !active(initial).scope.length ||
      !scope ||
      displayScope(initial) !== scope ||
      window.self !== window.top ||
      !reliable(initial, Date.now())
    )
      return stop(true)
    stop()
    const control = new AbortController()
    session.current = control
    const signal = control.signal
    const ready = () => {
      if (!signal.aborted) show(target)
    }
    const close = (failed = false) => {
      if (!signal.aborted) stop(failed)
    }
    const read: Read = (name) => {
      const m = source.current()
      if (signal.aborted || !m || displayScope(m) !== scope) return null
      try {
        const result = readDisplay(m, name, Date.now())
        if (result)
          record((previous) => ({ name, at: result.generatedAtMs, count: (previous?.count ?? 0) + 1 }))
        return result
      } catch {
        return null
      }
    }
    show('waiting')
    if (target === 'web') void register(read, signal).then(ready, () => close(true))
    else {
      try {
        desktop(lang, read, signal, ready, close)
      } catch {
        close(true)
      }
    }
  }
  const enabled = mode === 'desktop' || mode === 'web' || mode === 'waiting'
  const live = current()
  const canStart =
    !!live && !!active(live).scope.length && reliable(live, Date.now()) && window.self === window.top
  return {
    mode,
    enabled,
    canStart,
    lastRead,
    hasWeb: !!manager().api?.registerTool,
    start,
    stop: () => stop(),
  }
}
export type Sharing = ReturnType<typeof useSharing>
