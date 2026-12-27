export const goSizes = [13, 19]
const layouts = new Map(
  goSizes.map((size) => {
    const points = Array.from({ length: size * size }, (_, i) => i)
    const near = points.map((i) =>
      [i - size, i + size, i % size ? i - 1 : -1, i % size < size - 1 ? i + 1 : -1].filter(
        (j) => j >= 0 && j < points.length,
      ),
    )
    const nearby = points.map((i) => {
      const area = []
      const x = i % size,
        y = Math.floor(i / size)
      for (let dx = -3; dx <= 3; dx++)
        for (let dy = -3; dy <= 3; dy++) {
          const d2 = dx * dx + dy * dy
          if (d2 && d2 <= 10 && x + dx >= 0 && x + dx < size && y + dy >= 0 && y + dy < size)
            area.push({ point: i + dy * size + dx, d2 })
        }
      return area
    })
    return [points.length, { points, near, nearby }]
  }),
)
export function layout(b) {
  return layouts.get(b.length)
}
export const pass = { to: -1 }
export function group(b, i) {
  const { near } = layout(b)
  const stones = new Set([i]),
    libs = new Set()
  for (const p of stones)
    for (const q of near[p]) {
      if (b[q] === b[i]) stones.add(q)
      else if (!b[q]) libs.add(q)
    }
  return { stones, libs }
}
// Only flag chains threatened by the latest move. The player still decides
// whether to extend, capture a surrounding stone, or give up the chain.
export function newlyThreatened(s) {
  const risk = new Set()
  if (!s.last || s.last.to < 0 || s.result) return risk
  for (const p of layout(s.b).near[s.last.to]) {
    if (s.b[p] !== s.turn || risk.has(p)) continue
    const chain = group(s.b, p)
    if (chain.libs.size === 1) for (const k of chain.stones) risk.add(k)
  }
  return risk
}
export function territory(b) {
  const { near, points } = layout(b)
  const score = { w: 0, b: 5.5 },
    seen = new Set()
  for (const p of points) {
    if (b[p]) {
      score[b[p]]++
      continue
    }
    if (seen.has(p)) continue
    const { stones } = group(b, p),
      borders = new Set()
    for (const j of stones) {
      seen.add(j)
      for (const q of near[j]) if (b[q]) borders.add(b[q])
    }
    if (borders.size === 1) score[[...borders][0]] += stones.size
  }
  return score
}
export function place(s, to) {
  const color = s.turn,
    turn = color === 'w' ? 'b' : 'w'
  if (to === -1) {
    const next = { ...s, turn, passes: s.passes + 1 }
    if (next.passes === 2) {
      const score = territory(s.b)
      next.result = {
        winner: score.w > score.b ? 'w' : 'b',
        reason: '黑棋 ' + score.w + ' 目 · 白棋 ' + score.b + ' 目（含贴目）',
      }
    }
    return next
  }
  if (to < 0 || to >= s.b.length || s.b[to]) return null
  const { near } = layout(s.b)
  const b = s.b.slice()
  b[to] = color
  let captures = 0
  for (const q of near[to])
    if (b[q] === turn) {
      const chain = group(b, q)
      if (!chain.libs.size)
        for (const j of chain.stones) {
          b[j] = ''
          captures++
        }
    }
  if (!group(b, to).libs.size) return null
  const key = b.map((p) => p || '.').join('')
  if (s.seen.includes(key)) return null
  return {
    ...s,
    b,
    turn,
    seen: [...s.seen, key],
    passes: 0,
    taken: { ...s.taken, [color]: s.taken[color] + captures },
  }
}
export function options(s) {
  const { points } = layout(s.b)
  return [...points.filter((to) => place(s, to)).map((to) => ({ to })), pass]
}
// The tutor only reads the current position. It reacts to direct threats, but
// doesn't search ladders, follow-up cuts or the opponent's best reply.
function beginnerScore(s, to, { edge, libs, captured, saved, atari, friend, enemy, links, weak }, gentle) {
  const { nearby, near } = layout(s.b)
  const x = to % s.cols,
    y = Math.floor(to / s.cols)
  const u = Math.min(x, s.cols - 1 - x),
    v = Math.min(y, s.rows - 1 - y)
  const last = s.last?.to
  let own = Infinity,
    opp = Infinity,
    recent = Infinity,
    density = 0
  for (const { point, d2 } of nearby[to]) {
    if (!s.b[point]) continue
    if (point === last) recent = d2
    if (s.b[point] === s.turn) own = Math.min(own, d2)
    else opp = Math.min(opp, d2)
    if (d2 <= 5) density++
  }

  if (gentle) {
    // Play a loose extension instead of finishing a fight. Two-liberty stones
    // are easy to surround, but never play directly into capture or fill eyes.
    if (libs < 2 || friend === near[to].length) return -Infinity
    if (captured || saved || atari) return 0
    if (own > 10 || (edge === 0 && !friend && !enemy)) return -Infinity
    const shape = own === 2 || own === 4 || own === 5 ? 5 : friend ? 3 : 1
    const local = recent <= 5 ? 5 : opp <= 5 ? 2 : 0
    const exposed = libs === 2 ? 5 : libs === 3 ? 2 : 0
    return 3 + shape + local + exposed - links - Math.max(0, density - 5)
  }

  // Secure liberties first. Do not fill eyes or put a chain in self-atari.
  if (captured || (saved && (saved > 1 || links > 1 || libs >= 3)))
    return 60 + saved * 14 + captured * 12 + Math.min(4, libs) + (recent <= 4 ? 2 : 0)
  if (libs < 2 || friend === near[to].length) return -Infinity
  // A lone stone that can only run into two liberties is expendable.
  if (saved) return 18
  if (weak && libs >= 3 && (recent <= 5 || links > 1)) return 42 + Math.min(4, libs) + links
  if (atari && own <= 2 && recent <= 5 && libs >= 3) return 35 + Math.min(3, atari)
  if (friend && recent === 2 && libs >= 4) return 30 + Math.min(2, edge)

  // Unoccupied corners: 4-4, 3-4 or 4-3. Defend first if approached.
  if (Math.max(u, v) === 3 && edge >= 2 && own > 10 && opp > 10) return edge === 3 ? 27 : 26
  if (own > 10 && opp > 10) return -Infinity
  if (edge === 0 && !(friend && enemy)) return -Infinity
  if (opp > 10 && (friend || density >= 3)) return -Infinity
  if (own > 10 && (enemy || density >= 3)) return -Infinity

  // Develop by a short jump, diagonal or knight's move. Prefer the unsettled
  // area around the last play, and leave well-connected groups alone.
  const line = [-6, 0, 7, 7, 4][edge] ?? 2
  const shape = { 1: 1, 2: 4, 4: 6, 5: 6, 8: 2, 9: 4, 10: 2 }[own] ?? 0
  const local = recent <= 5 && own <= 5 ? 8 : 0
  const contact = opp <= 5 && own <= 5 ? 4 : 0
  const connect = links >= 2 && opp <= 4 ? 6 : 0
  const defend = weak && libs >= 3 ? 8 : 0
  const crowd = Math.max(0, density - 2) * 1.6
  const pressure = enemy && !friend ? 5 : 0
  return line + shape + local + contact + connect + defend - crowd - pressure - (libs === 2 ? 3 : 0)
}
function rank(s, to, level, gentle) {
  const n = place(s, to)
  if (!n) return null
  const { libs, stones } = group(n.b, to)
  const { near } = layout(s.b)
  const x = to % s.cols,
    y = Math.floor(to / s.cols)
  const edge = Math.min(x, s.cols - 1 - x, y, s.rows - 1 - y)
  const captured = n.taken[s.turn] - s.taken[s.turn]
  let links = 0,
    weak = false,
    saved = 0,
    atari = 0,
    friend = 0,
    enemy = 0
  const inspected = new Set()
  for (const j of near[to]) {
    if (!s.b[j]) continue
    const own = s.b[j] === s.turn
    if (own) friend++
    else enemy++
    if (inspected.has(j)) continue
    const chain = group(s.b, j)
    for (const k of chain.stones) inspected.add(k)
    if (own) links++
    if (own && chain.libs.size === 2) weak = true
    if (own && chain.libs.size === 1 && libs.size > 1) saved += chain.stones.size
    if (!own && chain.libs.size === 2) atari += chain.stones.size
  }
  const eye = friend === near[to].length
  const suicide = libs.size === 1 && !captured
  const score =
    level === 0
      ? beginnerScore(s, to, { edge, libs: libs.size, captured, saved, atari, friend, enemy, links, weak }, gentle)
      : captured * 28 +
        saved * 19 +
        atari * 6 +
        (suicide ? -18 * stones.size : 0) +
        (eye ? -80 : 0) +
        Math.min(3, libs.size) * 1.6 +
        enemy * 2 +
        friend -
        Math.min(Math.abs(edge - 3), Math.abs(edge - 2)) * 1.8 +
        Math.random() * (level === 1 ? 9 : 1.7)
  return { to, score, n, urgent: captured > 0 || saved > 0 }
}
function ranked(s, level, gentle = false) {
  return layout(s.b)
    .points.map((p) => rank(s, p, level, gentle))
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
}
export function goAI(s, level) {
  // Keep the opening intact, then gradually spend more turns on quiet moves.
  // Count actual placements so passes never advance the difficulty curve.
  const played = s.seen.length
  const progress = (played - (s.cols - 1)) / (2 * s.cols)
  const late = Math.min(1, played / (s.b.length * 0.6))
  // On 13 lines fights start sooner and there is less room to escape.
  const quietRate = Math.min(progress, (s.cols === 13 ? 0.9 : 0.76) + 0.09 * late)
  const gentle = level === 0 && quietRate > 0 && Math.random() < quietRate
  let moves = ranked(s, level, gentle)
  // If there is nowhere quiet to extend, keep playing instead of passing early.
  if (gentle && moves.length && moves[0].score <= 0 && !lateBoard(s)) moves = ranked(s, level)
  // A pass gives the computer a turn. Only agree to score in a settled late position.
  if (s.passes && lateBoard(s) && !moves.some((m) => m.urgent)) return pass
  if (level === 0) {
    if (!moves.length || moves[0].score <= 0) return pass
    const similar = moves.filter((m) => m.score > 0 && m.score >= moves[0].score - 1)
    return { to: similar[Math.floor(Math.random() * similar.length)].to }
  }
  if (
    !moves.length ||
    (s.seen.length > s.b.length / 2 && moves[0].score < 0) ||
    s.seen.length > s.b.length * 1.5
  )
    return pass
  if (level === 2) {
    const shortlist = moves.slice(0, 10)
    for (const m of shortlist) {
      const reply = ranked(m.n, 2)[0]
      m.score -= Math.max(0, reply?.score || 0) * 0.72
    }
    return { to: shortlist.sort((a, b) => b.score - a.score)[0].to }
  }
  return { to: moves[0].to }
}
export function lateBoard(s) {
  return s.b.filter(Boolean).length >= s.b.length * 0.6
}
