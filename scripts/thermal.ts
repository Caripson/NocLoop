import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { platform } from 'node:os'
import { promisify } from 'node:util'

const run = promisify(execFile)
const piUtility =
  platform() === 'linux'
    ? ['/usr/bin/vcgencmd', '/opt/vc/bin/vcgencmd'].find((name) => existsSync(name))
    : undefined

async function read(executable: string, ...args: string[]) {
  try {
    const { stdout } = await run(executable, args, { encoding: 'utf8', timeout: 1500, maxBuffer: 16384 })
    return stdout.trim()
  } catch {
    // No installation, privilege changes or command output in test evidence.
    return ''
  }
}

// Raspberry Pi OS documents active flags in bits 0–3. Bits 16–19 record
// history, potentially from before the start of this run.
export function readPiSample(temp: string, throttled: string) {
  const match = /^temp=(-?\d{1,3}(?:\.\d+)?)'C$/.exec(temp.trim())
  const mask = /^throttled=0x([0-9a-f]{1,8})$/i.exec(throttled.trim())
  const piFlags = mask ? Number.parseInt(mask[1], 16) : null
  return {
    temperature: match ? Number(match[1]) : null,
    piFlags,
    thermal: piFlags === null ? null : piFlags & 8 ? 'warning' : 'no-warning',
  }
}

export function macThermalStatus(result: string) {
  if (/no thermal warning level has been recorded/i.test(result)) return 'no-warning'
  return /thermal warning (?:level|state)\s*[:=]\s*[1-9]/i.test(result) ? 'warning' : null
}

export async function thermalSample() {
  if (piUtility) {
    const [temp, flags] = await Promise.all([
      read(piUtility, 'measure_temp'),
      read(piUtility, 'get_throttled'),
    ])
    return readPiSample(temp, flags)
  }
  const thermal =
    platform() === 'darwin' ? macThermalStatus(await read('/usr/bin/pmset', '-g', 'therm')) : null
  return { temperature: null, thermal }
}
