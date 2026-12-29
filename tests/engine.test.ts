import test from 'node:test'
import assert from 'node:assert/strict'
import { replay, start, moments, branches } from '../fixtures/scenario.ts'
import { health, wall, reduce, defaults, queue, select } from '../packages/core/engine.ts'
import { availability, evidenceVotes, aggregate, rotation, playlist } from '../packages/core/rotation.ts'
import { modelSchema, configSchema } from '../packages/contracts/model.ts'
test('repagination keeps the current site, service anchor, pause and remaining dwell', () => {
  const { m, now } = replay(5)
  const display = m.config.profiles[0]
  display.views = [display.views[0], display.views[1], display.views[0]]
  const wide = playlist(m, 6)
  const index = wide.findIndex((v) => v.slot === 2 && v.page === 2)
  const initial = { ...rotation(m, now, undefined, undefined, 6), index }
  const paused = rotation(m, now + 1500, initial, 'pause', 6)
  const narrow = rotation(m, now + 50000, paused, undefined, 4)
  const current = playlist(m, 4)[narrow.index]
  assert.equal(current.slot, 2)
  assert.ok(current.items.includes(wide[index].items[0]))
  assert.equal(narrow.paused, now + 1500)
  assert.equal(narrow.since, now)
  const running = rotation(m, now + 50500, narrow, 'pause', 4)
  assert.equal(rotation(m, now + 58999, running, undefined, 4).index, narrow.index)
  assert.equal(rotation(m, now + 59000, running, undefined, 4).index, narrow.index + 1)
})
test('a held screen has a stable playlist position across monotonic renders', () => {
  const { m, now } = replay(25)
  const held = rotation(m, now, undefined, undefined, 6, 1000)
  assert.equal(held.hold, true)
  for (const tick of [1000.001, 1010, 1100, 60000, 300000]) {
    assert.deepEqual(rotation(m, now, held, undefined, 6, tick), held)
  }
  const resumed = replay(180)
  const next = rotation(resumed.m, resumed.now, held, undefined, 6, 300001)
  assert.equal(next.hold, false)
  assert.equal(next.since, 300001)
})
test('two scopes, deterministic decisions and exact hold', () => {
  const first = replay(0)
  assert.equal(first.m.observations.length, 50)
  assert.equal(first.pos.index, 0)
  assert.equal(replay(10).pos.index, 1)
  const suspect = replay(12)
  assert.equal(suspect.m.incidents.length, 0)
  assert.equal(health(suspect.m, suspect.m.config.services[16], suspect.now), 'suspect')
  assert.deepEqual(replay(18).decisions, ['pay-open'])
  assert.equal(queue(replay(25).m).parents.get('pos'), 'pay')
  assert.equal(queue(replay(35).m).roots[0].id, 'p1')
  assert.equal(queue(replay(35, 'sv', 'normal', 'B').m).all.length, 2)
  assert.equal(queue(replay(65).m).roots[0].ack, start + 45000)
  assert.equal(queue(replay(130).m).roots[0].id, 'pos')
  const last = replay(180)
  assert.equal(wall(last.m, last.now - 1).mode, 'recovery')
  assert.equal(wall(last.m, last.now).mode, 'patrol')
  assert.equal(last.pos.index, 2)
  assert.equal(wall(replay(180, 'en', 'interrupt').m, last.now).mode, 'incident')
  assert.equal(last.decisions.length, 6)
  for (const b of branches)
    for (const t of moments) {
      const r = replay(t, 'sv', b)
      assert.equal(modelSchema.safeParse(r.m).success, true)
      assert.equal(new Set(r.decisions).size, r.decisions.length)
      assert.deepEqual(r, replay(t, 'sv', b))
    }
})
test('changing source selection cannot silently broaden an existing screen or move it across customers', () => {
  const { m, now } = replay(0, 'en', 'normal', 'B')
  const p = m.config.profiles[1]
  const added = { ...m.config.services[34], id: '999' }
  const config = select(m, [...m.config.services, added])
  assert.deepEqual(config.profiles[1].scope, p.scope)
  assert.ok(config.profiles.every((v) => !v.scope.includes('999')))
  const moved = config.services.map((s) => (s.id === '22' ? { ...s, customer: 'New tenant' } : s))
  const invalid = { ...config, services: moved }
  const edit = { type: 'configure' as const, by: 'operator', note: 'tenant changed', config: invalid }
  assert.throws(() => reduce(m, edit, defaults, now), /scope/)
  const safe = select(m, moved)
  const result = reduce(m, { ...edit, config: safe }, defaults, now).next
  assert.ok(result.config.profiles.every((v) => !v.scope.includes('22')))
  assert.ok(result.samples.every((v) => v.id !== '22'))
  assert.deepEqual(p.scope, m.config.profiles[1].scope)
})
test('a more urgent dependent preempts its parent without losing the relationship or crossing scope', () => {
  const { m, now } = replay(25)
  const child = m.incidents.find((i) => i.id === 'pos')!
  const parent = m.incidents.find((i) => i.id === 'pay')!
  child.priority = 1
  parent.priority = 4
  const view = wall(m, now)
  assert.equal(view.lead.id, child.id)
  assert.equal(view.parents.get(child.id), parent.id)
  assert.deepEqual(
    view.roots.map((v) => v.id),
    [parent.id],
  )
  const isolated = queue(m, { ...m.config.profiles[0], scope: [child.monitor] })
  assert.equal(isolated.all.length, 1)
  assert.equal(isolated.parents.size, 0)
  assert.equal(isolated.lead.id, child.id)
})
test('gap, conflict, missing probe, late and failed reads never invent health', () => {
  const r = replay(150, 'sv', 'unknown')
  assert.equal(health(r.m, r.m.config.services[17], r.now), 'neutral')
  assert.equal(health(r.m, r.m.config.services[6], r.now + 90001), 'neutral')
  assert.equal(health(r.m, r.m.config.services[6], r.now + 135000), 'unknown')
  assert.equal(replay(130, 'sv', 'gap').m.incidents.find((i) => i.id === 'gap')?.historical, true)
  assert.equal(queue(replay(150, 'sv', 'conflict').m).roots[0].id, 'pay')
  assert.equal(replay(130, 'sv', 'skew').m.error, 'clock')
  const { m, now } = replay(18)
  const fail = reduce(m, { type: 'failure', error: 'network' }, defaults, now).next
  assert.equal(wall(fail, now).mode, 'incident')
  assert.equal(health(fail, fail.config.services[0], now), 'unknown')
  assert.equal(reduce(m, { type: 'sync', at: now - 1, monitors: [], events: [] }, defaults, now).next, m)
})
test('graph, maintenance, snooze, evidence votes and metrics', () => {
  const { m, now } = replay(12)
  const c = m.config
  c.services[16].dependencies = ['18']
  assert.equal(configSchema.safeParse(c).success, false)
  c.services[16].dependencies = ['35']
  assert.equal(configSchema.safeParse(c).success, false)
  c.services[16].dependencies = []
  c.services[16].maintenance = {
    from: now - 100000000,
    to: now + 10000,
    reason: 'test',
    zone: 'Europe/Stockholm',
  }
  const live = replay(18).m
  const e = { type: 'sync' as const, at: live.last!, monitors: live.observations, events: live.outages }
  const muted = reduce(m, e, defaults, live.last!).next
  assert.equal(queue(muted).all.length, 0)
  const open = reduce(muted, { ...e, at: now + 10000 }, defaults, now + 10000).next
  assert.equal(queue(open).all.length, 1)
  const held = reduce(
    open,
    { type: 'snooze', by: 'A', note: 'test', target: 'pay' },
    defaults,
    now + 20000,
  ).next
  assert.equal(queue(modelSchema.parse(JSON.parse(JSON.stringify(held)))).roots[0].snooze, now + 920000)
  const vote = { id: 'a', at: 42, ok: false }
  assert.equal(evidenceVotes([vote, vote], 50), 'unknown')
  assert.equal(evidenceVotes([vote, { ...vote, id: 'b', at: 45 }], 50), 'down')
  assert.equal(aggregate(['up', 'down'], 'redundant'), 'degraded')
  assert.deepEqual(
    availability([
      { ms: 10, state: 'up' },
      { ms: 10, state: 'gap' },
    ]),
    { uptime: 1, coverage: 0.5 },
  )
})
test('generated replay permutations preserve decisions, tenant boundaries and health', () => {
  const { m, now } = replay(12)
  const later = replay(35).m
  let seed = 814
  const rand = () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed
  }
  for (let n = 0; n < 128; n++) {
    const events = later.outages.slice()
    if (rand() % 2) events.push(events[rand() % events.length])
    for (let i = events.length - 1; i > 0; i--) {
      const j = rand() % (i + 1)
      ;[events[i], events[j]] = [events[j], events[i]]
    }
    const e = { type: 'sync' as const, events, monitors: later.observations, at: later.last! }
    const first = reduce(m, e, defaults, later.last!)
    assert.deepEqual(
      first.decisions.map((k) => k.key),
      ['pay', 'pos', 'p1'],
    )
    const again = reduce(first.next, e, defaults, later.last!)
    assert.equal(again.decisions.length, 0)
    const broken = reduce(again.next, { type: 'failure', error: 'network' }, defaults, later.last! + 1).next
    assert.equal(queue(broken).all.length, 3)
    for (const s of broken.config.services) assert.notEqual(health(broken, s, now + 60000), 'up')
  }
})
test('maintenance does not mask an earlier failure and stale observations never count as a vote', () => {
  const r = replay(12),
    s = r.m.config.services[16]
  s.maintenance = { from: start + 11000, to: start + 86400000, zone: 'Europe/Stockholm', reason: 'Work' }
  const down = replay(18).m
  const e = { type: 'sync' as const, monitors: down.observations, events: down.outages, at: down.last! }
  const next = reduce(r.m, e, defaults, down.last!).next
  assert.equal(queue(next).all.length, 1)
  assert.equal(health(next, s, down.last!), 'down')
  assert.equal(
    evidenceVotes(
      [
        { id: '1', at: 10, ok: true },
        { id: '2', at: 20, ok: true },
      ],
      200000,
    ),
    'unknown',
  )
})
test('maintenance rejects missing or ambiguous local minutes and accepts explicit UTC across midnight', async () => {
  const { civil, instantFor } = await import('../packages/core/calendar.ts')
  const zone = 'Europe/Stockholm'
  assert.throws(() => instantFor('2026-03-29T02:25', zone), /local-time/)
  assert.throws(() => instantFor('2026-10-25T02:25', zone), /local-time/)
  assert.throws(() => instantFor('2026-02-30T12:00', zone), /local-time/)
  assert.equal(instantFor('2026-10-25T01:25', 'UTC'), Date.parse('2026-10-25T02:25:00+01:00'))
  const from = instantFor('2026-03-28T23:30', zone)
  const to = instantFor('2026-03-29T03:30', zone)
  assert.equal(to - from, 3 * 3600000)
  assert.equal(civil(to, zone), '2026-03-29T03:30')
  assert.equal(civil(to, 'Asia/Kathmandu'), '2026-03-29T07:15')
})
test('DST gaps and folds retain UTC ordering', async () => {
  const { stamp } = await import('../packages/views/format.ts')
  assert.equal(stamp(Date.parse('2026-03-29T00:59:59Z'), 'Europe/Stockholm'), '01:59:59')
  assert.equal(stamp(Date.parse('2026-03-29T01:00:00Z'), 'Europe/Stockholm'), '03:00:00')
  const one = Date.parse('2026-10-25T02:30:00+02:00'),
    two = Date.parse('2026-10-25T02:30:00+01:00')
  assert.equal(stamp(one, 'Europe/Stockholm'), stamp(two, 'Europe/Stockholm'))
  assert.equal(two - one, 3600000)
})

test('factory patrol shows an overview then one chart per scoped service, with a timed wrap', async () => {
  const { tour } = await import('../fixtures/patrol.ts')
  const { m, now } = tour(0, 'en')
  const p = m.config.profiles[0]
  delete p.tour
  for (const seconds of [8, 20]) {
    if (seconds === 8) p.tour = true
    else delete p.tour
    p.views = [{ site: '*', seconds }]
    const list = playlist(m, 4)
    assert.deepEqual(
      list.map((v) => v.detail?.id ?? '*'),
      ['*', '1', '2', '3', '4'],
    )
    assert.deepEqual(
      list.map((v) => v.seconds),
      [8, 10, 10, 10, 10],
    )
    let pos = rotation(m, now, undefined, undefined, 4)
    for (const [second, expected] of [
      [7, 0],
      [8, 1],
      [18, 2],
      [28, 3],
      [38, 4],
      [48, 0],
      [106, 1],
    ]) {
      pos = rotation(m, now + second * 1000, pos, undefined, 4)
      assert.equal(pos.index, expected)
    }
  }
  p.tour = false
  assert.equal(playlist(m, 4).length, 1)
  p.tour = true
  p.views = [
    { site: '*', seconds: 14 },
    { site: 'Stockholm', seconds: 15 },
  ]
  p.chartSeconds = 7
  p.scope = ['1', '3', '4']
  const choices = playlist(m, 2)
  assert.deepEqual(
    choices.map((v) => v.detail?.id ?? v.site),
    ['*', '*', '1', '3', '4', 'Stockholm'],
  )
  assert.deepEqual(
    choices.map((v) => v.seconds),
    [14, 14, 7, 7, 7, 15],
  )
  const position = rotation(m, now, undefined, undefined, 2)
  const detail = rotation(m, now + 1000, position, { index: 3, pause: true }, 2)
  const moved = rotation(m, now + 9000, detail, undefined, 6)
  assert.equal(playlist(m, 6)[moved.index].detail?.id, '3')
  assert.equal(moved.paused, now + 1000)
})
test('unattended patrol advances once across an incident group and recovery, an inspected chart stays pinned', async () => {
  const { tour } = await import('../fixtures/patrol.ts')
  const a = tour(0, 'en'),
    b = tour(53, 'en'),
    c = tour(68, 'en'),
    d = tour(150, 'en'),
    e = tour(180, 'en')
  for (const pause of [false, true]) {
    let pos = rotation(a.m, a.now)
    pos = rotation(a.m, a.now + 1000, pos, { index: 2, pause })
    for (const item of [b, c, d, e]) {
      pos = rotation(item.m, item.now, pos)
      assert.equal(pos.index, pause ? 2 : 3)
      assert.equal(pos.hold, item !== e)
    }
    assert.equal(pos.paused !== null, pause)
    assert.equal(pos.since, e.now)
    assert.equal(rotation(e.m, e.now + 10000, pos).index, pause ? 2 : 4)
  }
  assert.equal(wall(b.m, b.now).mode, 'incident')
  assert.equal(wall(d.m, d.now).mode, 'recovery')
  assert.equal(wall(e.m, e.now).mode, 'patrol')
})
test('multiple outages get turns, including related services, with immediate P1 and no reset on refresh', async () => {
  const { incidentPosition } = await import('../packages/core/rotation.ts')
  const all = queue(replay(35).m).all
  const pair = queue(replay(25).m).all
  const first = incidentPosition(pair, undefined, 0, 10)!
  assert.equal(first.id, 'pay')
  assert.equal(incidentPosition(structuredClone(pair), first, 9999, 10), first)
  const second = incidentPosition(pair, first, 10000, 10)!
  assert.equal(second.id, 'pos')
  let pos = incidentPosition(all, second, 11000, 10)!
  assert.equal(pos.id, 'p1')
  for (const [step, id] of ['pay', 'pos', 'p1'].entries()) {
    pos = incidentPosition(all, pos, 21000 + step * 10000, 10)!
    assert.equal(pos.id, id)
  }
  const jump = incidentPosition(all, pos, 41500, 7, 'pos')!
  assert.equal(jump.id, 'pos')
  assert.equal(incidentPosition(all, jump, 48500, 7)?.id, 'p1')
  const down = incidentPosition([all[1]], jump, 42000, 7)!
  assert.equal(down.id, 'pay')
  assert.equal(incidentPosition([], down, 50000, 7), undefined)
  assert.equal(incidentPosition(all, down, 100, 7, 'missing')?.id, 'p1')
})
test('fixed chart must be in scope and a local TV never receives the raw monitor ID', async () => {
  const { screen } = await import('../apps/companion/screens.ts')
  const { tour } = await import('../fixtures/patrol.ts')
  const { m } = tour(0, 'en')
  const p = m.config.profiles[0]
  p.fixed = '3'
  assert.equal(playlist(m, 4).length, 1)
  assert.equal(playlist(m, 4)[0].detail?.id, '3')
  const safe = screen(m, 'SYNTHETIC')
  assert.equal(safe.config.profiles[0].fixed, safe.config.services[2].id)
  assert.notEqual(safe.config.profiles[0].fixed, '3')
  assert.equal(playlist(safe, 4)[0].detail?.alias, m.config.services[2].alias)
  assert.ok(modelSchema.safeParse(safe).success)
  assert.equal(select(m, m.config.services.slice(0, 2)).profiles[0].fixed, undefined)
  p.scope = ['1', '2']
  assert.equal(configSchema.safeParse(m.config).success, false)
  assert.equal(
    playlist(m, 4).some((v) => v.detail?.id === '3'),
    false,
  )
  delete p.fixed
  p.incidentSeconds = 4
  assert.equal(configSchema.safeParse(m.config).success, false)
  p.incidentSeconds = 300
  p.chartSeconds = 301
  assert.equal(configSchema.safeParse(m.config).success, false)
})
