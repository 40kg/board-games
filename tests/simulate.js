import { initial, legal, play, shouldResign } from '../src/rules.js'
import { choose } from '../src/ai.js'
import { place, near } from '../src/go.js'
let seed = 20261227
Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
function novice(s) {
  const moves = legal(s)
  if (s.game === 'go') {
    if (s.seen.length > 57 || s.passes) return { to: -1 }
    const nonpass = moves.filter((m) => m.to >= 0)
    const ranked = nonpass.map((m) => {
      const b = place(s, m.to)
      const capture = b.taken[s.turn] - s.taken[s.turn]
      const contact = near[m.to].some((p) => s.b[p])
      return { ...m, value: Math.random() + 0.09 * contact + capture * (Math.random() < 0.05 ? 1 : 0) }
    })
    return ranked.sort((a, b) => b.value - a.value)[0] || { to: -1 }
  }
  const captures = moves.filter((m) => s.b[m.to])
  const pool = captures.length && Math.random() < 0.05 ? captures : moves
  return pool[Math.floor(Math.random() * pool.length)]
}
for (let game of ['go', 'xiangqi', 'chess']) {
  const counts = { win: 0, loss: 0, draw: 0, unfinished: 0 }
  for (let i = 0; i < 100; i++) {
    let s = initial(game),
      color = i % 2 ? 'b' : 'w'
    while (!s.result && s.ply < 100) {
      s = play(s, s.turn === color ? novice(s) : choose(s, 0))
      if (shouldResign(s, color)) s.result = { winner: color }
    }
    counts[
      !s.result ? 'unfinished' : !s.result.winner ? 'draw' : s.result.winner === color ? 'win' : 'loss'
    ]++
  }
  console.log(game, counts)
}
