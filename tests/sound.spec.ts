import { test, expect } from '@playwright/test'
import { serve } from '../scripts/server.ts'
import { screen } from '../apps/companion/screens.ts'
import { replay } from '../fixtures/scenario.ts'
import { queue } from '../packages/core/engine.ts'

type Rig = typeof window & {
  stream: EventTarget
  tones: number
  closedCount: number
  block: boolean
  late?: () => void
}

// Use an in-memory stream and count oscillator starts. No audio reaches the host.
function instrument() {
  const rig = window as Rig
  rig.tones = 0
  rig.closedCount = 0
  rig.block = false
  Object.defineProperty(window, 'EventSource', {
    value: class extends EventTarget {
      constructor() {
        super()
        rig.stream = this
      }
      close() {}
    },
  })
  Object.defineProperty(window, 'AudioContext', {
    value: class {
      state = 'running'
      currentTime = 0
      async resume() {
        if (rig.block)
          await new Promise<void>((resolve) => {
            rig.late = resolve
          })
      }
      async close() {
        this.state = 'closed'
        rig.closedCount++
      }
      createGain() {
        return { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } }
      }
      createOscillator() {
        return {
          frequency: { value: 0 },
          connect() {},
          start() {
            rig.tones++
          },
          stop() {},
        }
      }
    },
  })
}

test('the local display requires a successful test, cues each lead once and obeys live profile changes', async ({
  page,
}) => {
  const { server, origin } = await serve(0, 'dist-local')
  const failures: string[] = []
  page.on('pageerror', (err) => failures.push(err.name))
  await page.addInitScript(instrument)
  try {
    await page.goto(origin + '/local/')
    await page.waitForFunction(() => !!(window as Rig).stream)
    const send = async (second: number, setting: 'on' | 'off' | 'snooze' | 'ack' = 'on') => {
      const m = screen(replay(second, 'en', 'interrupt').m, 'fixture-only')
      m.config.profiles[0].sound = setting !== 'off'
      m.last = Date.now()
      const lead = queue(m).lead
      if (setting === 'ack') lead.ack = m.last
      if (setting === 'snooze') lead.snooze = m.last + 60000
      await page.evaluate(async (model) => {
        ;(window as Rig).stream.dispatchEvent(new MessageEvent('snapshot', { data: JSON.stringify(model) }))
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      }, m)
    }
    const tones = () => page.evaluate(() => (window as Rig).tones)
    const sound = page.getByRole('button', { name: 'Test sound' })
    await send(0)
    await expect(sound).toHaveAttribute('aria-pressed', 'false')
    await send(18)
    await expect(page.locator('.wall h1')).toHaveText('Payment gateway')
    expect(await tones()).toBe(0)
    await sound.click()
    await expect(sound).toHaveAttribute('aria-pressed', 'true')
    await send(25)
    expect(await tones()).toBe(1)
    await send(35)
    await expect.poll(tones).toBe(2)
    await send(35)
    await send(45)
    // Remove P1 from the foreground. P2 was already tested while in focus.
    await send(25)
    await expect(page.locator('.wall h1')).toHaveText('Payment gateway')
    expect(await tones()).toBe(2)
    await send(130, 'snooze')
    await expect(page.locator('.wall h1')).toHaveText('Card terminal')
    expect(await tones()).toBe(2)
    await send(130)
    await expect.poll(tones).toBe(3)
    await send(150)
    await send(160, 'ack')
    expect(await tones()).toBe(3)
    await send(160, 'off')
    await expect(sound).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => (window as Rig).closedCount)).toBe(1)
    await send(160)
    await expect(sound).toHaveAttribute('aria-pressed', 'false')
    expect(await tones()).toBe(3)
    await page.evaluate(() => {
      ;(window as Rig).block = true
    })
    await sound.click()
    await expect(sound).toBeDisabled()
    await send(160, 'off')
    await page.evaluate(() => {
      ;(window as Rig).late?.()
    })
    await send(160)
    await expect(sound).toHaveAttribute('aria-pressed', 'false')
    expect(await tones()).toBe(3)
    await sound.click()
    await expect(sound).toBeDisabled()
    await expect(page.locator('.message')).toHaveText('Audio blocked')
    await expect(sound).toBeEnabled()
    await page.evaluate(() => {
      const rig = window as Rig
      rig.late?.()
      rig.block = false
    })
    expect(await tones()).toBe(3)
    await sound.click()
    await expect(sound).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.message')).toHaveCount(0)
    await sound.click()
    await expect(sound).toHaveAttribute('aria-pressed', 'false')
    expect(await tones()).toBe(4)
    expect(failures).toEqual([])
  } finally {
    await page.close()
    server.closeAllConnections()
    server.close()
  }
})
