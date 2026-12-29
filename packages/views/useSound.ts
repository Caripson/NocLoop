import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Episode } from '../contracts/model.ts'

function cue(c: AudioContext) {
  if (c.state !== 'running') throw Error('audio')
  const tone = c.createOscillator(),
    gain = c.createGain()
  gain.gain.setValueAtTime(0.06, c.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.38)
  tone.frequency.value = 740
  tone.connect(gain)
  gain.connect(c.destination)
  tone.start()
  tone.stop(c.currentTime + 0.4)
}

/** A display preference allows the test. Only a successful gesture arms this tab. */
export function useSound(allowed: boolean, open: readonly Episode[], now: number) {
  const [state, set] = useState<'off' | 'testing' | 'on' | 'blocked'>('off')
  const player = useRef<AudioContext | null>(null)
  const timeout = useRef<number | undefined>(undefined)
  const heard = useRef(new Set<string>())
  const lead = open[0]
  const current = useRef(lead?.id)
  function stop() {
    window.clearTimeout(timeout.current)
    const previous = player.current
    player.current = null
    if (previous) void previous.close().catch(() => {})
  }
  useLayoutEffect(() => {
    set('off')
    return stop
  }, [allowed])
  useLayoutEffect(() => {
    current.current = lead?.id
    // Keep an interrupted incident while a higher priority one is in focus.
    // Once closed it never needs another entry in the cue history.
    if (!heard.current.size) return
    const active = new Set(open.map((i) => i.id))
    for (const id of heard.current) if (!active.has(id)) heard.current.delete(id)
  }, [open])
  function blocked() {
    stop()
    set('blocked')
  }
  async function toggle() {
    if (!allowed || state === 'testing') return
    if (state === 'on') {
      stop()
      set('off')
      return
    }
    let test: AudioContext | undefined
    try {
      if (player.current) return
      test = new AudioContext()
      player.current = test
      set('testing')
      // Some browsers leave resume pending indefinitely while sound is blocked.
      timeout.current = window.setTimeout(blocked, 3000)
      await test.resume()
      if (test !== player.current) return
      window.clearTimeout(timeout.current)
      cue(test)
      if (current.current) heard.current.add(current.current)
      set('on')
    } catch {
      if (!test || test === player.current) blocked()
    }
  }
  useEffect(() => {
    if (
      !allowed ||
      state !== 'on' ||
      !player.current ||
      !lead ||
      lead.ack !== null ||
      (lead.snooze !== null && lead.snooze > now) ||
      heard.current.has(lead.id)
    )
      return
    try {
      cue(player.current)
      heard.current.add(lead.id)
    } catch {
      blocked()
    }
  }, [allowed, state, lead?.id, lead?.ack, lead?.snooze, now])
  return {
    toggle,
    active: allowed && state === 'on',
    testing: state === 'testing',
    blocked: allowed && state === 'blocked',
  }
}
