import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { brand } from '../brand.ts'
import { catalog } from '../locales/catalog.ts'
import { languages, tx, type LanguageCode } from '../packages/contracts/language.ts'
import {
  messageIds,
  parseProposal,
  validCode,
  validMessage,
  validName,
} from '../packages/contracts/translation.ts'
import { locale } from '../packages/contracts/model.ts'
import { empty, active } from '../packages/core/engine.ts'
import { replay } from '../fixtures/scenario.ts'

const draft = { language: 'fi', name: 'Suomi', messages: { 'wall.patrol': 'Kierros' } }
test('English is the first choice and the implicit language of new displays and rehearsals', () => {
  assert.equal(languages[0], 'en')
  assert.equal(active(empty()).lang, 'en')
  assert.equal(active(replay(0).m).lang, 'en')
  assert.equal(active(empty('sv')).lang, 'sv')
})
test('a short proposal can be opened locally but only reviewed, complete languages can ship', () => {
  const raw = JSON.stringify(draft)
  assert.deepEqual(parseProposal(raw), draft)
  assert.throws(() => parseProposal(raw, true), /Incomplete/)
  assert.equal(locale.safeParse('not-a-language').success, false)
  assert.ok(messageIds.length > 300)
  for (const lang of languages) {
    const copy = parseProposal(readFileSync('locales/' + lang + '.json', 'utf8'), true)
    assert.deepEqual(copy, catalog[lang])
    assert.equal(locale.parse(lang), lang)
    for (const key of messageIds) {
      const rendered = tx(lang)(key)
      assert.ok(rendered.trim())
      assert.doesNotMatch(rendered, /[{}]/)
    }
    assert.ok(tx(lang)('source.readOnlyKeyNotice').includes(brand.name))
  }
})
test('untrusted proposals cannot add metadata, duplicate keys, change markup or drop the brand name', () => {
  const raw = JSON.stringify(draft)
  const bad = [
    raw.replace('{"wall.patrol"', '{"wall.patrol":"X","wall.patrol"'),
    raw.replace('{"wall.patrol"', '{"__proto__":{},"wall.patrol"'),
    raw.replace('{"wall.patrol"', '{"constructor":{},"wall.patrol"'),
    raw.replace('"Kierros"', '123456789123456789'),
    raw.replace('"Kierros"', '"\\uD800"'),
    ' '.repeat(1024 * 1024) + raw,
    JSON.stringify({ ...draft, email: 'name' }),
    JSON.stringify({ ...draft, language: '../fi' }),
    JSON.stringify({ ...draft, name: 42 }),
    ...[
      {},
      [],
      { 'wall.missing': 'Text' },
      { 'source.readOnlyKeyNotice': 'Text' },
      { 'source.readOnlyKeyNotice': '{brand} {brand}' },
    ].map((messages) => JSON.stringify({ ...draft, messages })),
  ]
  for (const candidate of bad) assert.throws(() => parseProposal(candidate))
  for (const value of [
    ' x',
    '',
    null,
    4,
    true,
    {},
    'L\nR',
    '<img>',
    'Some@thing',
    'https://invalid',
    '{name}',
    'text\u202e',
    'a'.repeat(481),
  ])
    assert.equal(validMessage('wall.patrol', value), false)
  assert.ok(validMessage('source.readOnlyKeyNotice', '{brand} · Text'))
  assert.ok(!validMessage('sample.apiGateway', 'Å'.repeat(81)))
  assert.ok(!validMessage('defaults.main', '192.0.2.1'))
})
test('locale metadata accepts native labels and canonical language, script and region codes', () => {
  for (const lang of ['sv', 'nb', 'pt-BR', 'es-419', 'zh-Hant-TW', 'fil']) assert.ok(validCode(lang))
  for (const lang of ['x', 'EN', 'fi.json', 'en-us', 'sv_SE', '../../sv', 'en\\x', ''])
    assert.ok(!validCode(lang))
  for (const name of ['Svenska', 'Norsk bokmål', 'Français', 'Português (Brasil)', '日本語', 'العربية'])
    assert.ok(validName(name))
  for (const name of ['', ' ', '<script>', 'x\u2066y', 'a/b', 'a'.repeat(49)]) assert.ok(!validName(name))
  const localeKeys: LanguageCode[] = Object.keys(catalog) as LanguageCode[]
  assert.deepEqual(languages, localeKeys)
})
