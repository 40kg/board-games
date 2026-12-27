import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, play, legal, shouldResign } from '../src/rules.js'
import { place, pass, territory } from '../src/go.js'
import { legalXQ, xMove, threatened } from '../src/xiangqi.js'
import { choose } from '../src/ai.js'
import { Chess } from '../src/vendor/chess.js'

function position(game, white, black) {
  const s = initial(game)
  s.b.fill('')
  for (const i of white) s.b[i] = 'w'
  for (const i of black) s.b[i] = 'b'
  return s
}
function advance(s, from, to, promotion) {
  const m = legal(s).find((m) => m.from === from && m.to === to && m.promotion === promotion)
  assert.ok(m, 'Expected legal move ' + from + '→' + to)
  return play(s, m)
}
test('Go captures chains and rejects suicide, occupied points and ko', () => {
  const s = position('go', [2, 9], [0, 1])
  const n = place(s, 10)
  assert.equal(n.taken.w, 2)
  assert.equal(s.b[0], 'b')
  assert.equal(place(s, 1), null)
  assert.equal(place(position('go', [], [1, 9]), 0), null)
  const ko = position('go', [1, 9, 19], [10, 2, 12, 20])
  ko.seen.push(ko.b.map((p) => p || '.').join(''))
  const taken = place(ko, 11)
  assert.equal(taken.taken.w, 1)
  assert.equal(place(taken, 10), null)
})
test('Go counts area with komi only after consecutive passes', () => {
  const s = position('go', [1, 9], [71, 79])
  assert.deepEqual(territory(s.b), { w: 3, b: 8.5 })
  const after = play(play(s, pass), { to: 40 })
  assert.equal(after.passes, 0)
  assert.equal(play(after, pass).result, undefined)
  assert.equal(play(play(s, pass), pass).result.winner, 'b')
})
test('Xiangqi move counts at depths 1, 2, 3', () => {
  function count(b, c, d) {
    if (!d) return 1
    return legalXQ(b, c).reduce((n, m) => n + count(xMove(b, m), c === 'w' ? 'b' : 'w', d - 1), 0)
  }
  assert.deepEqual(
    [1, 2, 3].map((d) => count(initial('xiangqi').b, 'w', d)),
    [44, 1920, 79666],
  )
})
test('Xiangqi flying generals and horse leg', () => {
  const b = Array(90).fill('')
  b[4] = 'bk'
  b[85] = 'wk'
  b[49] = 'wr'
  assert.equal(
    legalXQ(b, 'w').some((m) => m.from === 49 && m.to === 48),
    false,
  )
  b[49] = ''
  assert.ok(threatened(b, 'w'))
  b[49] = 'wp'
  b[58] = 'wn'
  assert.equal(
    legalXQ(b, 'w').some((m) => m.from === 58 && m.to === 39),
    false,
  )
})
test('Chess checkmate, repetition and immutable move history', () => {
  const s = initial('chess')
  let n = s
  for (const m of [
    [53, 45],
    [12, 28],
    [54, 38],
    [3, 39],
  ])
    n = advance(n, ...m)
  assert.equal(n.result.winner, 'b')
  assert.equal(legal(n).length, 0)
  assert.equal(s.b[53], 'wp')
  n = s
  for (let i = 0; i < 2; i++)
    for (const m of [
      [62, 45],
      [6, 21],
      [45, 62],
      [21, 6],
    ])
      n = advance(n, ...m)
  assert.equal(n.result.winner, null)
})
test('Chess castling, en passant and four promotion choices', () => {
  let s = initial('chess')
  for (const m of [
    [52, 36],
    [8, 16],
    [36, 28],
    [11, 27],
    [28, 19],
  ])
    s = advance(s, ...m)
  assert.equal(s.b[27], '')
  s = { ...initial('chess'), fen: '4k3/P7/8/8/8/8/8/4K2R w K - 0 1' }
  assert.equal(legal(s).filter((m) => m.from === 8).length, 4)
  assert.equal(advance(s, 60, 62).b[61], 'wr')
  assert.equal(new Chess(advance(s, 8, 0, 'n').fen).get('a8').type, 'n')
})
test('Beginner concession only favors human', () => {
  const s = initial('chess')
  s.b[59] = ''
  assert.ok(shouldResign(s, 'b'))
  assert.ok(!shouldResign(s, 'w'))
})
for (const game of ['chess', 'go', 'xiangqi'])
  test(game + ' bots return legal moves at all levels', () => {
    let s = initial(game)
    for (const level of [0, 1, 2]) {
      const m = choose(s, level)
      s = advance(s, m.from, m.to, m.promotion)
    }
  })
