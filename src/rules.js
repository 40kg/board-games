import { Chess, SQUARES } from './vendor/chess.js'
import { startXQ, legalXQ, xMove, threatened } from './xiangqi.js'
import { goSizes, lateBoard, options, place } from './go.js'

// Internal w always means the first side (black stones, red pieces or white).
export const games = {
  go: { name: '围棋', sides: ['黑棋', '白棋'] },
  xiangqi: { name: '中国象棋', sides: ['红方', '黑方'], cols: 9, rows: 10 },
  chess: { name: '国际象棋', sides: ['白方', '黑方'], cols: 8, rows: 8 },
}
export const levels = ['初学者', '中等', '高等']
export const other = (c) => (c === 'w' ? 'b' : 'w')
export const side = (s, c) => games[s.game].sides[c === 'w' ? 0 : 1]
export const values = { k: 0, r: 5, q: 9, n: 3, c: 3.5, p: 1, b: 3, a: 1.5 }
export function material(b, color, game) {
  return b.reduce(
    (sum, p) =>
      !p ? sum : sum + (p[0] === color ? 1 : -1) * (game === 'xiangqi' && p[1] === 'b' ? 1.5 : values[p[1]]),
    0,
  )
}
const board = (c) =>
  c
    .board()
    .flat()
    .map((p) => (p ? p.color + p.type : ''))
const key = (s) => (s.game === 'chess' ? s.fen.split(' ').slice(0, 4).join(' ') : s.turn + s.b.join(','))
export function initial(game, size = goSizes[0]) {
  const { cols, rows } = games[game]
  const s = { game, cols, rows, turn: 'w', ply: 0, quiet: 0, check: false }
  if (game === 'go') {
    if (!goSizes.includes(size)) throw new RangeError('Unsupported Go board size')
    return {
      ...s,
      cols: size,
      rows: size,
      b: Array(size * size).fill(''),
      taken: { w: 0, b: 0 },
      passes: 0,
      seen: [],
    }
  }
  if (game === 'chess') {
    const c = new Chess()
    s.b = board(c)
    s.fen = c.fen()
  } else s.b = startXQ()
  return { ...s, seen: [key(s)] }
}
export function asMove(m) {
  return { from: SQUARES.indexOf(m.from), to: SQUARES.indexOf(m.to), promotion: m.promotion }
}
export function legal(s) {
  if (s.result) return []
  if (s.game === 'go') return options(s)
  if (s.game === 'chess') return new Chess(s.fen).moves({ verbose: true }).map(asMove)
  return legalXQ(s.b, s.turn)
}
// Only apply moves from the current legal list. Save immutable positions for undo.
export function play(s, m) {
  let n = { ...s, turn: other(s.turn) }
  let captures = 0
  if (s.game === 'go') {
    n = place(s, m.to)
    captures = n.taken[s.turn] - s.taken[s.turn]
  } else {
    let stuck, draw
    if (s.game === 'chess') {
      const c = new Chess(s.fen)
      const move = c.move({ from: SQUARES[m.from], to: SQUARES[m.to], promotion: m.promotion })
      // En passant captures a pawn on a different square from the destination.
      captures = move.captured ? 1 : 0
      n.fen = c.fen()
      n.b = board(c)
      n.check = c.inCheck()
      stuck = c.isCheckmate()
      draw = c.isStalemate()
        ? '无子可动'
        : c.isInsufficientMaterial()
          ? '子力不足'
          : c.isDrawByFiftyMoves()
            ? '五十回合无进展'
            : ''
    } else {
      captures = s.b[m.to] ? 1 : 0
      n.b = xMove(s.b, m)
      n.check = threatened(n.b, n.turn)
      stuck = !legalXQ(n.b, n.turn).length
      n.quiet = captures ? 0 : s.quiet + 1
      if (n.quiet >= 120) draw = '六十回合未吃子'
    }
    const id = key(n)
    n.seen = [...s.seen, id]
    if (n.seen.filter((k) => k === id).length >= 3) draw = '局面重复三次'
    if (stuck) n.result = { winner: s.turn, reason: n.check ? '将死对方' : '困毙对方' }
    else if (draw) n.result = { winner: null, reason: draw }
  }
  return { ...n, last: { ...m, captures }, ply: s.ply + 1 }
}
export function shouldResign(s, human) {
  if (s.result || s.turn === human) return false
  if (s.game !== 'go') return material(s.b, human, s.game) >= 6
  // Count stones still on the board, excluding captured stones and passes.
  return !s.passes && s.taken[human] - s.taken[s.turn] >= 5 && lateBoard(s)
}
