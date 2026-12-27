import { Chess } from './vendor/chess.js'
import { legalXQ, xMove, threatened } from './xiangqi.js'
import { goAI } from './go.js'
import { other, material, asMove, values } from './rules.js'

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
const value = (p) => values[p?.[1]] || 0
function positional(b, color, game) {
  let score = material(b, color, game) * 100
  const width = game === 'chess' ? 8 : 9
  for (let i = 0; i < b.length; i++) {
    const p = b[i]
    if (!p) continue
    const x = i % width,
      y = Math.floor(i / width),
      w = p[0] === 'w'
    const center = width - Math.abs(x - (width - 1) / 2) - Math.abs(y - (width - 1) / 2)
    const advance = w ? (game === 'chess' ? 7 : 9) - y : y
    const bonus =
      p[1] === 'k'
        ? -center * 3
        : p[1] === 'p'
          ? advance * (game === 'chess' ? 8 : 12) + center * 2
          : center * 5
    score += p[0] === color ? bonus : -bonus
  }
  return score
}
function chessPosition(fen) {
  const c = new Chess(fen)
  return {
    list: () =>
      c.moves({ verbose: true }).sort((a, b) => (values[b.captured] || 0) - (values[a.captured] || 0)),
    move: (m) => c.move(m),
    undo: () => c.undo(),
    check: () => c.inCheck(),
    score: () =>
      positional(
        c
          .board()
          .flat()
          .map((p) => (p ? p.color + p.type : '')),
        c.turn(),
        'chess',
      ),
    convert: asMove,
    quiet: (m) => !m.captured && !m.promotion && !/[+#]/.test(m.san),
  }
}
function xqPosition(s) {
  let { b, turn } = s
  const stack = []
  return {
    list: () => legalXQ(b, turn).sort((a, d) => value(b[d.to]) - value(b[a.to])),
    move(m) {
      stack.push(b)
      b = xMove(b, m)
      turn = other(turn)
    },
    undo() {
      b = stack.pop()
      turn = other(turn)
    },
    check: () => threatened(b, turn),
    score: () => positional(b, turn, 'xiangqi'),
    convert: (m) => m,
    quiet: (m) => !b[m.to] && !threatened(xMove(b, m), other(turn)),
  }
}
export function choose(s, level) {
  if (s.game === 'go') return goAI(s, level)
  const chess = s.game === 'chess',
    pos = chess ? chessPosition(s.fen) : xqPosition(s)
  const moves = pos.list()
  if (!moves.length) return null
  if (!level) {
    const gentle = moves.filter(pos.quiet)
    return pos.convert(pick(gentle.length && Math.random() < (chess ? 0.58 : 0.78) ? gentle : moves))
  }
  const end = performance.now() + (level === 1 ? 320 : 1350)
  const timeout = Symbol()
  function search(depth, alpha, beta) {
    if (performance.now() > end) throw timeout
    if (!depth) return pos.score() - (pos.check() ? 26 : 0)
    const replies = pos.list()
    if (!replies.length) return !chess || pos.check() ? -99999 - depth : 0
    for (const m of replies) {
      pos.move(m)
      const score = -search(depth - 1, -beta, -alpha)
      pos.undo()
      if (score >= beta) return beta
      alpha = Math.max(alpha, score)
    }
    return alpha
  }
  let best = moves[0]
  try {
    for (let depth = 1; depth <= (level === 1 ? 2 : 4); depth++) {
      let high = -Infinity
      for (const m of moves) {
        pos.move(m)
        let score = -search(depth - 1, -Infinity, Infinity)
        if (depth === 1 && pos.check() && !pos.list().length) score = 100000
        pos.undo()
        m.rank = score + Math.random() * (level === 1 ? 36 : 4)
        if (m.rank > high) {
          high = m.rank
          best = m
        }
        if (score > 90000) return pos.convert(m)
      }
      moves.sort((a, b) => b.rank - a.rank)
    }
  } catch (e) {
    if (e !== timeout) throw e
  }
  return pos.convert(best)
}
