import JSONbig from 'json-bigint'
const strict = JSONbig({ strict: true })

// Keep native JSON types, but refuse ambiguous duplicate keys in user-selected files.
export function uniqueJSON(raw: string): unknown {
  const parsed = JSON.parse(raw)
  strict.parse(raw)
  return parsed
}
