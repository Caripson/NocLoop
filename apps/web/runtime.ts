import type { Command, Model } from '../../packages/contracts/model.ts'
import type { Sharing } from './mcp.ts'
export interface Operator {
  model: Model
  sharing: Sharing
  dispatch: (e: Command) => Promise<void>
  leave: () => void
  lock: () => void
  browser?: {
    connected: boolean
    bytes: number
    capacity: number
    persistent: boolean
    connect: (key: string) => Promise<void>
    backup: (phrase: string) => Promise<void>
    change: (phrase: string) => Promise<void>
    remove: () => Promise<void>
  }
}
// Refresh the wall clock independently of polling, the connection watchdog
// and incoming snapshots. All three of those must stay responsive.
export function ticker(fn: (n: number) => void, slow = false) {
  const id = setInterval(() => fn(Date.now()), slow ? 5_000 : 1_000)
  return () => clearInterval(id)
}
