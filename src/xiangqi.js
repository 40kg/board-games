const rookDirs = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]
const diagonals = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
]
const horse = rookDirs.flatMap(([x, y]) => [
  [2 * x + y, 2 * y + x],
  [2 * x - y, 2 * y - x],
])
export function startXQ() {
  const rows = ['rnbakabnr', '.........', '.c.....c.', 'p.p.p.p.p', '.........']
  return rows
    .concat(rows.slice().reverse())
    .join('')
    .split('')
    .map((p, i) => (p === '.' ? '' : (i < 45 ? 'b' : 'w') + p))
}
function pseudo(b, color) {
  const moves = [],
    red = color === 'w'
  for (let from = 0; from < 90; from++) {
    if (b[from][0] !== color) continue
    const x = from % 9,
      y = Math.floor(from / 9),
      p = b[from][1]
    const inside = (a, c) => a >= 0 && a < 9 && c >= 0 && c < 10
    function step(a, c) {
      const to = c * 9 + a
      if (inside(a, c) && b[to][0] !== color) moves.push({ from, to })
    }
    if (p === 'r' || p === 'c' || p === 'k') {
      for (const [dx, dy] of rookDirs) {
        let screen = false
        for (let a = x + dx, c = y + dy; inside(a, c); a += dx, c += dy) {
          const target = b[c * 9 + a]
          if (p === 'k') {
            if (Math.abs(a - 4) <= 1 && (red ? c >= 7 : c <= 2) && Math.abs(a - x) + Math.abs(c - y) === 1)
              step(a, c)
            else if (!dx && target[1] === 'k') step(a, c)
            if (target) break
          } else if (p === 'c') {
            if (!target && !screen) step(a, c)
            if (target && screen) {
              step(a, c)
              break
            }
            if (target) screen = true
          } else {
            step(a, c)
            if (target) break
          }
        }
      }
    } else if (p === 'n') {
      for (const [dx, dy] of horse) {
        if (!b[from + Math.trunc(dx / 2) + 9 * Math.trunc(dy / 2)]) step(x + dx, y + dy)
      }
    } else if (p === 'p') {
      step(x, y + (red ? -1 : 1))
      if (red ? y < 5 : y >= 5) {
        step(x + 1, y)
        step(x - 1, y)
      }
    } else
      for (const [dx, dy] of diagonals) {
        if (p === 'b') {
          if ((red ? y + dy * 2 >= 5 : y + dy * 2 < 5) && !b[from + dx + dy * 9]) step(x + dx * 2, y + dy * 2)
        } else if (Math.abs(x + dx - 4) <= 1 && (red ? y + dy >= 7 : y + dy <= 2)) step(x + dx, y + dy)
      }
  }
  return moves
}
export function xMove(b, { from, to }) {
  const next = b.slice()
  next[to] = b[from]
  next[from] = ''
  return next
}
export function threatened(b, color) {
  const k = b.indexOf(color + 'k')
  return k < 0 || pseudo(b, color === 'w' ? 'b' : 'w').some((m) => m.to === k)
}
export function legalXQ(b, color) {
  return pseudo(b, color).filter((m) => !threatened(xMove(b, m), color))
}
