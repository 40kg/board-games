import { test } from 'node:test'
import assert from 'node:assert/strict'
import { goAI, group, newlyThreatened, place } from '../src/go.js'
import { initial, play } from '../src/rules.js'

for (const size of [13, 19]) {
  const center = (size * size - 1) / 2
  const pos = (x, y) => y * size + x
  const corners = [pos(3, 3), pos(size - 4, 3), pos(3, size - 4), pos(size - 4, size - 4)]
  const dist = (a, b) => ((a % size) - (b % size)) ** 2 + (Math.floor(a / size) - Math.floor(b / size)) ** 2
  function board(own, opponent) {
    const s = initial('go', size)
    for (const p of own) s.b[p] = 'w'
    for (const p of opponent) s.b[p] = 'b'
    s.last = { to: opponent.at(-1) }
    return s
  }
  test(size + ' beginner opens in four distinct corners then develops from a friendly stone', () => {
    let s = initial('go', size)
    const free = new Set(corners)
    for (let i = 0; i < 4; i++) {
      const m = goAI(s, 0)
      const c = corners.find((p) => dist(p, m.to) <= 1)
      assert.ok(free.delete(c))
      s = play(s, m)
    }
    const move = goAI(s, 0)
    assert.ok(s.b.some((p, i) => p === s.turn && dist(i, move.to) <= 10))
    assert.ok(group(place(s, move.to).b, move.to).libs.size >= 2)
  })
  test(size + ' beginner responds to contact instead of taking an unrelated corner', () => {
    const p = corners[0]
    const s = board([p], [p + 1])
    assert.equal(dist(goAI(s, 0).to, p), 1)
  })
  test(size + ' beginner takes an exposed stone, including on the first line', () => {
    const s = board([1], [0])
    assert.equal(goAI(s, 0).to, size)
    const p = center
    assert.equal(goAI(board([p - 1, p + 1, p - size], [p]), 0).to, p + size)
  })
  test(size + ' beginner gradually leaves more time to save a stone', (t) => {
    const s = board([1, ...corners], [0])
    const roll = t.mock.method(Math, 'random', () => 0.5)
    const at = (count) => {
      s.seen = Array(count).fill('previous position')
      return goAI(s, 0).to
    }
    assert.equal(at(size - 1), size)
    assert.equal(at(size + 3), size)
    const quiet = at(3 * size)
    assert.ok(quiet >= 0 && quiet !== size)
    assert.ok(group(place(s, quiet).b, quiet).libs.size >= 2)
    assert.ok(s.b.some((p, i) => p === s.turn && dist(i, quiet) <= 10))
    // A move that still captures in the middle game becomes quiet near the end.
    roll.mock.mockImplementation(() => size === 13 ? 0.94 : 0.84)
    assert.equal(at(3 * size), size)
    assert.notEqual(at(Math.ceil(size * size * 0.6)), size)
    roll.mock.mockImplementation(() => 0.999)
    assert.equal(at(Math.ceil(size * size * 0.6)), size)
  })
  test(size + ' beginner rescues a chain in atari and marks only newly threatened stones', () => {
    const p = center
    const s = board([0, p, p + 1], [1, size - 1, p - 1, p - size, p + size, p + size + 1, p - size + 1])
    assert.deepEqual(newlyThreatened(s), new Set([p, p + 1]))
    const m = goAI(s, 0)
    assert.equal(m.to, p + 2)
    assert.ok(group(place(s, m.to).b, p).libs.size >= 3)
    assert.equal(newlyThreatened({ ...s, last: { to: -1 } }).size, 0)
  })
  test(size + ' beginner still plays when no friendly stones remain', (t) => {
    t.mock.method(Math, 'random', () => 0.1)
    const s = board([], [center])
    s.seen = Array(size * 3).fill('previous position')
    const m = goAI(s, 0)
    assert.ok(corners.some((p) => dist(p, m.to) <= 1))
  })
  test(size + ' beginner passes rather than filling its two remaining eyes', () => {
    const s = initial('go', size)
    s.b.fill('w')
    s.b[center - 1] = s.b[center + 1] = ''
    assert.ok(place(s, center - 1))
    assert.equal(goAI(s, 0).to, -1)
  })
}
