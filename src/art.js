const icons = {
  sound: '<path d="M11 4 5.5 9H2v6h3.5l5.5 5z" fill="currentColor"/><path d="M15 8q4 4 0 8M18 4q8 8 0 16"/>',
  mute: '<path d="M11 4 5.5 9H2v6h3.5l5.5 5z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6"/>',
  expand: '<path d="M3 9V4q0-1 1-1h5m6 0h5q1 0 1 1v5m0 6v5q0 1-1 1h-5m-6 0H4q-1 0-1-1v-5"/>',
  shrink: '<path d="M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3"/>',
  book: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  back: '<path d="m14.5 5-7 7 7 7"/>',
  play: '<path d="M7 5Q7 2.5 9 4l11 7q1.5 1 0 2L9 20q-2 1.5-2-1Z" fill="currentColor" stroke-width="1"/>',
  undo: '<path d="M4 10h10q7 0 7 6t-7 5H9M9 4l-6 6 6 6"/>',
  redo: '<path d="M20 10H10q-7 0-7 6t7 5h5m0-17 6 6-6 6"/>',
  hint: '<path d="M9 17c0-4-4-4-4-9a7 7 0 0114 0c0 5-4 5-4 9zM10 21h4"/>',
  pass: '<path d="m4 5 11 7-11 7zM20 5v14"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  replay: '<path d="M4 10a8.5 8.5 0 118 11 9 9 0 01-8-5M4 4v6h6"/>',
  check: '<path d="m4 13 5 5L20 6"/>',
  star: '<path fill="currentColor" d="M12 2l3 6.5 7 1-5 5 1.2 7-6.2-3.4L5.8 22 7 14.5l-5-5 7-1z"/>',
}
export function icon(name) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">' +
    icons[name] +
    '</svg>'
  )
}
const forms = {
  p: '<path d="M15 35Q21 30 21 22a8 8 0 1 1 8 0q0 8 6 13Z"/>',
  r: '<path d="M13 35l3-16-5-4V6h7v6h4V6h6v6h4V6h7v9l-5 4 3 16ZM16 19h18"/>',
  n: '<path d="M12 35c1-6 11-9 11-16l-8 6-6-5L19 9l-1-6 7 4 5-3v5q12 6 8 26Z"/><path d="M29 13q8 5 4 16M19 15h1"/>',
  b: '<circle cx="25" cy="6" r="3"/><path d="M17 29q-11-10 8-22 19 12 8 22l4 6H13ZM17 29h16M19 13l7 8"/>',
  k: '<path d="M25 3v10M20 7h10M15 35 9 21q-1-12 11-7l5 5 5-5q12-5 11 7l-6 14ZM25 19v9m-11 2q11-5 22 0"/>',
  q: '<path d="M15 35 8 11l10 10 7-14 7 14 10-10-7 24ZM14 29q11-4 22 0"/><circle cx="8" cy="10" r="3"/><circle cx="25" cy="6" r="3"/><circle cx="42" cy="10" r="3"/>',
}
export const names = {
  wr: '车',
  wn: '马',
  wb: '相',
  wa: '仕',
  wk: '帅',
  wc: '炮',
  wp: '兵',
  br: '车',
  bn: '马',
  bb: '象',
  ba: '士',
  bk: '将',
  bc: '炮',
  bp: '卒',
}
export const chessNames = { k: '王', q: '后', n: '马', r: '车', p: '兵', b: '象' }
export function piece(game, p) {
  if (!p) return ''
  if (game === 'go') return '<span class="stone ' + p + '"></span>'
  if (game === 'xiangqi') return '<span class="man ' + p[0] + '">' + names[p] + '</span>'
  return (
    '<svg class="figure ' +
    p[0] +
    '" viewBox="0 0 50 50" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.2">' +
    forms[p[1]] +
    '<path d="M13 35h24l4 6v3H9v-3ZM11 41h28"/></svg>'
  )
}
export function grid({ game, cols, rows }) {
  if (game === 'chess') return ''
  const xq = game === 'xiangqi'
  let lines = '',
    marks = ''
  for (let x = 0; x < cols; x++) {
    lines += 'M' + x + ' 0v' + (xq && x > 0 && x < cols - 1 ? '4m0 1v4' : rows - 1)
    lines += 'M0 ' + x + 'h' + (cols - 1)
  }
  if (xq) {
    lines += 'M0 9h8M3 0l2 2M5 0 3 2M3 7l2 2M5 7 3 9'
    for (const y of [2, 3, 6, 7])
      for (const x of y === 2 || y === 7 ? [1, 7] : [0, 2, 4, 6, 8]) {
        for (const a of [-1, 1])
          if (x + a >= 0 && x + a <= 8)
            for (const d of [-1, 1])
              lines += 'M' + (x + a * 0.21) + ' ' + (y + d * 0.075) + 'h' + -a * 0.135 + 'v' + d * 0.135
      }
    marks = '<text x="1.05" y="4.75">楚 河</text><text x="5.1" y="4.75">汉 界</text>'
  } else {
    const mid = (cols - 1) / 2
    for (const x of [3, mid, cols - 4])
      for (const y of [3, mid, cols - 4]) {
        if (cols === 13 && (x === mid) !== (y === mid)) continue
        marks += '<circle cx="' + x + '" cy="' + y + '" r=".092"/>'
      }
  }
  return (
    '<svg class="lines" viewBox="-.5 -.5 ' +
    cols +
    ' ' +
    rows +
    '" preserveAspectRatio="none"><path fill="none" stroke="currentColor" stroke-width=".025" d="' +
    lines +
    '"/>' +
    marks +
    '</svg>'
  )
}
