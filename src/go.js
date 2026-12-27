export const goSizes = [19, 13]
const layouts = new Map(
  goSizes.map((size) => {
    const points = Array.from({ length: size * size }, (_, i) => i)
    const near = points.map((i) =>
      [i - size, i + size, i % size ? i - 1 : -1, i % size < size - 1 ? i + 1 : -1].filter(
        (j) => j >= 0 && j < points.length,
      ),
    )
    return [points.length, { points, near }]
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
function rank(s, to, level) {
  const n = place(s, to)
  if (!n) return null
  const { libs, stones } = group(n.b, to)
  const { near } = layout(s.b)
  const x = to % s.cols,
    y = Math.floor(to / s.cols)
  const edge = Math.min(x, s.cols - 1 - x, y, s.rows - 1 - y)
  const captured = n.taken[s.turn] - s.taken[s.turn]
  let saved = 0,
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
    if (own && chain.libs.size === 1 && libs.size > 1) saved += chain.stones.size
    if (!own && chain.libs.size === 2) atari += chain.stones.size
  }
  const eye = friend === near[to].length
  const suicide = libs.size === 1 && !captured
  const loose = level === 0
  const score = loose
    ? Math.random() * 12 -
      captured * 20 -
      saved * 10 +
      (edge === 0 ? 3 : 0) +
      (suicide ? 2 : 0) -
      (eye ? 8 : 0)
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
  return { to, score, n }
}
function ranked(s, level) {
  return layout(s.b)
    .points.map((p) => rank(s, p, level))
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
}
export function goAI(s, level) {
  if (s.passes) {
    const score = territory(s.b)
    if (!level || score[s.turn] > score[s.turn === 'w' ? 'b' : 'w'] || s.seen.length >= s.b.length * 0.65)
      return pass
  }
  const moves = ranked(s, level)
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
