import type { Command, Model } from '../../packages/contracts/model.ts'
export interface Operator {
  model: Model
  dispatch: (e: Command) => Promise<void>
  leave: () => void
  lock: () => void
  browser?: {
    connected: boolean
    bytes: number
    persistent: boolean
    connect: (key: string) => Promise<void>
    backup: (phrase: string) => Promise<void>
    change: (phrase: string) => Promise<void>
    remove: () => Promise<void>
  }
}
export function ticker(fn: (n: number) => void, seconds = 1) {
  const id = setInterval(() => fn(Date.now()), seconds * 1000)
  return () => clearInterval(id)
}
