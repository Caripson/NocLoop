import { statSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { empty } from '../../packages/core/engine.ts'
import { configSchema, modelSchema, type Config } from '../../packages/contracts/model.ts'
import { open } from '../web/vault.ts'
import { Journal } from './storage.ts'

// A browser-to-companion transfer is configuration only. Validate on both sides.
export async function importSettings(path: string, phrase: string, directory: string) {
  const file = resolve(path)
  if (statSync(file).size > 32 * 1024 * 1024 + 2048) throw Error('Size')
  const { data } = await open(JSON.parse(readFileSync(file, 'utf8')), phrase)
  if (data.token) throw Error('Portable backup required')
  const config: Config = configSchema.parse(data.model.config)
  config.attended = false
  for (const s of config.services) {
    s.approved = false
    s.maintenance = null
  }
  const journal = new Journal(directory)
  try {
    const prev = journal.state.model
    if (
      prev.last !== null ||
      prev.config.services.length ||
      prev.incidents.length ||
      prev.reports.length ||
      prev.audit.length
    )
      throw Error('Empty destination required')
    const model = modelSchema.parse({ ...empty(), config, revision: prev.revision + 1 })
    journal.write({ ...journal.state, model })
  } finally {
    journal.close()
  }
}
