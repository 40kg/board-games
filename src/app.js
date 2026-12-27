import { games, levels, initial, legal, play, other, side, shouldResign } from './rules.js'
import { icon, piece, grid, names, chessNames } from './art.js'
import { goSizes, newlyThreatened } from './go.js'
import { soundNames, moveDuration } from './sounds.js'

const $ = (selector) => document.querySelector(selector)
const asset = (name) => globalThis.embedded?.[name] || './assets/' + name
const workerUrl = globalThis.embedded?.worker || new URL('./worker.js', import.meta.url)
const stage = $('#stage'),
  scene = $('#scene'),
  overlay = $('#overlay')
let promotionTo,
  game,
  level = 0,
  size = goSizes[0],
  human = 'w',
  positions = [],
  cursor = 0,
  moves = [],
  selected,
  hint,
  task,
  warning,
  setupReturn
const current = () => positions[cursor]
const btn = (action, label, symbol = '', css = '') =>
  '<button class="' +
  css +
  '" data-action="' +
  action +
  '">' +
  (symbol ? icon(symbol) : '') +
  label +
  '</button>'
const round = (a, s, t) =>
  '<button class="round" aria-label="' +
  t +
  '" title="' +
  t +
  '" data-action="' +
  a +
  '">' +
  icon(s) +
  '</button>'
function fit() {
  const w = window.innerWidth,
    h = window.innerHeight
  stage.style.width = Math.max(w, h) + 'px'
  stage.style.height = Math.min(w, h) + 'px'
  stage.style.transform = w < h ? 'translateX(' + w + 'px) rotate(90deg)' : 'none'
}
window.addEventListener('resize', fit)
fit()
let enabled = true
try {
  enabled = localStorage.getItem('sound') !== 'off'
} catch {}
let audio, output
const clips = new Map()
function loadClip(name) {
  if (!clips.has(name)) {
    const pending = fetch(asset(name + '.mp3'))
      .then((r) => r.arrayBuffer())
      .then((b) => audio.decodeAudioData(b))
      .catch(() => {
        clips.delete(name)
        return null
      })
    clips.set(name, pending)
  }
  return clips.get(name)
}
function initAudio() {
  const Context = window.AudioContext || window.webkitAudioContext
  if (!enabled || !Context) return
  if (!audio) {
    try {
      audio = new Context()
      output = audio.createGain()
      output.connect(audio.destination)
      for (const name of soundNames) loadClip(name)
    } catch {
      audio = null
      return
    }
  }
  if (audio.state !== 'running') audio.resume().catch(() => {})
}
async function sound(name = 'move', rate = 1, volume = 0.16, delay = 0) {
  if (!enabled) return
  const clip = audio && (await loadClip(name))
  if (!enabled) return
  if (!clip) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay * 1000))
    if (!enabled) return
    const fallback = new Audio(asset(name + '.mp3'))
    fallback.volume = volume
    fallback.preservesPitch = false
    fallback.playbackRate = rate
    fallback.play().catch(() => {})
    return
  }
  const node = audio.createBufferSource(),
    gain = audio.createGain()
  node.buffer = clip
  node.playbackRate.value = rate
  gain.gain.value = volume
  node.connect(gain).connect(output)
  node.start(audio.currentTime + delay)
}
function playPlacement(player, captures, check) {
  const stone = game === 'go'
  const mine = player === human
  sound(stone ? 'move' : 'wood', mine ? 1.09 : 0.88, stone ? 0.62 : 0.78)
  if (captures) {
    const rate = mine ? 1.12 : 0.93
    sound(stone ? 'take-stone' : 'take-wood', rate, 0.37, 0.1)
    // Cap the extra rattle so taking a large group never piles up dozens of clips.
    if (captures > 1) sound('take-stone', rate * 1.13, 0.23, 0.21)
    if (mine) sound(stone ? 'go-reward' : 'chess-reward', 1, stone ? 0.7 : 0.86, 0.2)
    else sound('piece-lost', 1, 0.84, 0.19)
  }
  if (check) sound('check', 1, 0.55, captures ? 0.78 : 0.17)
}
function tools() {
  const full = !!document.fullscreenElement
  $('#tools').innerHTML =
    round('sound', enabled ? 'sound' : 'mute', enabled ? '关闭音效' : '开启音效') +
    (document.fullscreenEnabled
      ? round('expand', full ? 'shrink' : 'expand', full ? '退出全屏' : '全屏')
      : '')
}
document.addEventListener('fullscreenchange', tools)
tools()
function toast(message) {
  clearTimeout(warning)
  $('#toast').textContent = message
  warning = setTimeout(() => ($('#toast').textContent = ''), 1900)
}
function home() {
  stop()
  positions = []
  game = null
  overlay.innerHTML = ''
  stage.classList.remove('playing')
  scene.innerHTML =
    '<div class="home"><header><h1>棋趣乐园</h1></header><div class="choices">' +
    Object.entries(games)
      .map(
        ([id, g]) =>
          '<button data-action="pick-' +
          id +
          '" class="tile ' +
          id +
          '"><img src="' +
          asset(id + '.webp') +
          '" alt=""><span class="tile-label">' +
          g.name +
          '<i>' +
          icon('play') +
          '</i></span></button>',
      )
      .join('') +
    '</div><footer>' +
    btn('guide', '玩法指南', 'book', 'guide') +
    '</footer></div>'
}
function dialog(content, css = '', exit = 'close') {
  overlay.innerHTML =
    '<div class="shade"><section role="dialog" aria-modal="true" class="panel ' +
    css +
    '">' +
    (exit ? round(exit, 'close', '关闭') : '') +
    content +
    '</section></div>'
  overlay.querySelector('button')?.focus({ preventScroll: true })
}
const ruleText = {
  go: [
    '可选 19 路标准棋盘或 13 路小棋盘。黑棋先行，落在交叉点上。横竖相连的同色棋子是一组，旁边的空点叫「气」。',
    '堵住对手一组棋的所有气，就能提走它们。不能自杀，也不能让棋盘回到之前的局面。',
    '停一手就是这回合不落子，换对方走。双方连续停手才会计分，请先提完死子。每颗在盘棋子和每个单色围住的空点算 1 目，白棋加 5.5 目。',
  ],
  xiangqi: [
    '红方先行。点自己的棋子，再点亮起的位置。让对方的将或帅无法逃脱，或者让对方无棋可走，就赢了。',
    '车走直线，马走日，象走田且不过河。马腿、象眼被挡时不能走。炮走直线，吃子要隔一枚棋。',
    '将帅在九宫内走直线一步，不能照面。士斜走一步。兵卒只能前进，过河后还能左右移一步。',
  ],
  chess: [
    '白方先行。点棋子查看能走的位置，点目标格移动。攻击国王叫将军，让它无路可逃就赢了。不能让自己的王受到攻击。',
    '车走直线，象走斜线，后都能走。马走日，可以跳过其他棋子。王每次走一格，满足条件时可横移两格与车易位。',
    '兵向前走一格，首次可走两格，斜前方吃子。对方兵刚跨两格经过你的攻击格时，可以立即吃过路兵。走到尽头可升变。',
  ],
}
function guide(id = game || 'go') {
  dialog(
    '<h2>玩法指南</h2><div class="row">' +
      Object.entries(games)
        .map(([k, g]) => btn('read-' + k, g.name, '', k === id ? 'active' : ''))
        .join('') +
      '</div><article>' +
      ruleText[id].map((s, i) => '<p><b>' + (i + 1) + '</b>' + s + '</p>').join('') +
      '</article>' +
      btn('close', '知道了', '', 'primary'),
    'help',
  )
}
function updateSetup() {
  const active = new Set(['level-' + level, 'size-' + size, 'side-' + human])
  for (const button of overlay.querySelectorAll('.row button')) {
    const on = active.has(button.dataset.action)
    button.classList.toggle('active', on)
    button.setAttribute('aria-pressed', String(on))
  }
  overlay.querySelector('.note').textContent = [
    game === 'go' ? '电脑会占角、救棋。红圈提醒你的棋只剩一口气' : '电脑很少主动吃子，明显落后时会认输',
    '电脑会寻找吃子和进攻的机会',
    '电脑会预判你的下一步',
  ][level]
}
function setup() {
  const g = games[game]
  const sizes =
    game === 'go'
      ? '<h3>选择棋盘</h3><div class="row sizes">' +
        goSizes
          .map((n) => btn('size-' + n, n + ' 路<small>' + (n === 19 ? '标准棋盘' : '小棋盘') + '</small>'))
          .join('') +
        '</div>'
      : ''
  dialog(
    '<h2>' +
      g.name +
      '</h2><h3>选择难度</h3><div class="row levels">' +
      levels
        .map((name, i) => btn('level-' + i, '<span>' + icon('star').repeat(i + 1) + '</span>' + name))
        .join('') +
      '</div>' +
      sizes +
      '<h3>选择执子</h3><div class="row sides">' +
      g.sides
        .map((name, i) => {
          const c = i ? 'b' : 'w'
          return btn(
            'side-' + c,
            piece(game, game === 'go' ? c : c + 'k') + name + '<small>' + (i ? '后手' : '先手') + '</small>',
          )
        })
        .join('') +
      '</div><div class="note" aria-live="polite"></div>' +
      btn('start', '开始对局', 'play', 'primary'),
    game === 'go' ? 'setup go-setup' : 'setup',
    'cancel',
  )
  updateSetup()
}
function start() {
  stop()
  overlay.innerHTML = ''
  positions = [initial(game, size)]
  cursor = 0
  setupReturn = null
  stage.classList.add('playing')
  refresh()
}
function refresh(animate = false) {
  selected = hint = null
  moves = legal(current())
  render(animate)
  if (current().result) finish()
  else if (current().turn !== human) think(false)
}
function render(animate = false) {
  const s = current(),
    g = games[game],
    ai = other(human)
  const risk = game === 'go' && level === 0 && s.turn === human ? newlyThreatened(s) : new Set()
  const role = (color, text) =>
    '<div class="player ' +
    (s.turn === color && !s.result ? 'turn' : '') +
    '">' +
    piece(game, game === 'go' ? color : color + 'k') +
    '<div>' +
    text +
    '<small>' +
    side(s, color) +
    (s.taken ? ' · 提 ' + s.taken[color] + ' 子' : '') +
    '</small></div></div>'
  const state = s.result
    ? '已结束'
    : s.turn !== human
      ? '电脑思考中…'
      : s.check
        ? '被将军了！'
        : s.last?.to === -1
          ? '电脑已停手'
          : hint
            ? '试试标记处'
            : risk.size
              ? '红圈只剩一口气'
              : '轮到你了'
  const undo = cursor > (human === 'w' ? 0 : 1)
  const passLabel =
    s.passes === 1 && s.turn === human
      ? '<span>停手计分<small>电脑已停手</small></span>'
      : '<span>停一手<small>双方连续停手后计分</small></span>'
  const control = (a, title, sym, disabled = false) =>
    '<button data-action="' + a + '" ' + (disabled ? 'disabled' : '') + '>' + icon(sym) + title + '</button>'
  scene.innerHTML =
    '<div class="match ' +
    game +
    '-match"><aside class="info"><h2>' +
    g.name +
    (game === 'go' ? '<small>' + s.cols + ' 路</small>' : '') +
    '</h2><p>' +
    levels[level] +
    ' · 第 ' +
    (Math.floor(s.ply / 2) + 1) +
    ' 回合</p>' +
    role(ai, '电脑') +
    '<strong role="status">' +
    state +
    '</strong>' +
    role(human, '我') +
    '</aside>' +
    '<div class="board ' +
    game +
    '" style="--cols:' +
    s.cols +
    ';--rows:' +
    s.rows +
    '">' +
    grid(s) +
    '</div>' +
    '<aside class="actions">' +
    control('undo', '悔棋', 'undo', !undo) +
    control('redo', '恢复', 'redo', cursor === positions.length - 1) +
    control('hint', '提示', 'hint', s.turn !== human || s.result) +
    (s.taken ? control('pass', passLabel, 'pass', s.turn !== human || s.result) : '') +
    control('menu', '菜单', 'menu') +
    '</aside></div>'
  draw(animate, risk)
}
function draw(animate = false, risk = new Set()) {
  const s = current(),
    board = $('.board')
  const flipped = human === 'b' && game !== 'go'
  const reply = s.turn === human ? s.last : positions[cursor - 1]?.last
  const targets = moves.filter((m) => m.from === selected).map((m) => m.to)
  const beforeCapture =
    animate && game === 'go' && s.last?.captures && !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? positions[cursor - 1].b
      : null
  board.querySelectorAll('button').forEach((el) => el.remove())
  let html = ''
  for (let j = 0; j < s.b.length; j++) {
    const i = flipped ? s.b.length - j - 1 : j,
      p = s.b[i],
      x = i % s.cols,
      y = Math.floor(i / s.cols)
    const name = p
      ? side(s, p[0]) + (game === 'go' ? '' : game === 'xiangqi' ? names[p] : chessNames[p[1]])
      : '空位'
    const marked = reply?.to === i && p && p[0] !== human
    const classes = [
      'cell',
      (x + y) % 2 ? 'dark' : '',
      selected === i ? 'selected' : '',
      s.last?.to === i ? 'last' : '',
      marked ? 'opponent-last' : '',
      s.last?.from === i ? 'source' : '',
      targets.includes(i) ? (p ? 'capture' : 'target') : '',
      hint && (hint.to === i || hint.from === i) ? 'hint' : '',
      animate && s.last?.to === i ? 'placed' : '',
      s.check && p === s.turn + 'k' ? 'danger' : '',
      risk.has(i) ? 'atari' : '',
    ].join(' ')
    html +=
      '<button aria-label="' +
      (x + 1) +
      ' 列 ' +
      (y + 1) +
      ' 行 ' +
      name +
      (marked ? '，电脑最近落子' : '') +
      '" class="' +
      classes +
      '" data-pos="' +
      i +
      '">' +
      piece(game, p) +
      (beforeCapture?.[i] && !p
        ? '<span class="stone removed-stone ' + beforeCapture[i] + '" aria-hidden="true"></span>'
        : '') +
      (marked ? '<span class="move-dot" aria-hidden="true"></span>' : '') +
      '</button>'
  }
  board.insertAdjacentHTML('beforeend', html)
  for (const stone of board.querySelectorAll('.removed-stone')) {
    stone.addEventListener('animationend', () => stone.remove(), { once: true })
  }
}
function tap(i) {
  const s = current()
  if (s.turn !== human || s.result) return
  if (game === 'go') {
    const move = moves.find((m) => m.to === i)
    if (move) commit(move)
    else toast(s.b[i] ? '这里已经有棋子了' : '这里会自杀或重复局面，请换个位置')
    return
  }
  hint = null
  if (s.b[i][0] === human) {
    selected = selected === i ? null : i
    if (selected !== null && !moves.some((m) => m.from === i)) toast('这枚棋子暂时不能动')
    draw()
    return
  }
  const list = moves.filter((m) => m.from === selected && m.to === i)
  if (list.length > 1) {
    promotionTo = i
    dialog(
      '<h2>兵的升变</h2><div class="row promotion">' +
        list
          .map((m) =>
            btn('promote-' + m.promotion, piece(game, human + m.promotion) + chessNames[m.promotion]),
          )
          .join('') +
        '</div>',
    )
  } else if (list.length) commit(list[0])
  else toast(selected === null ? '先点自己的棋子' : '请选择标记的位置')
}
function commit(move) {
  stop()
  const before = current(),
    next = play(before, move)
  if (level === 0 && shouldResign(next, human))
    next.result = { winner: human, reason: '你取得了明显优势，电脑认输了！' }
  positions.splice(cursor + 1, Infinity, next)
  cursor++
  if (move.to === -1) sound('move', 1.4)
  else playPlacement(before.turn, next.last.captures, next.check)
  refresh(true)
  if (!next.result) {
    const count = next.last.captures
    if (next.taken && count) toast((before.turn === human ? '你' : '电脑') + '提走了 ' + count + ' 子')
    if (next.check && next.turn !== human) toast('将军！')
  }
}
function stop() {
  if (task) {
    task.worker?.terminate()
    clearTimeout(task.timer)
    task = null
  }
  toast('')
}
function think(forHint) {
  stop()
  const s = current()
  const job = (task = { start: performance.now() })
  function respond(m) {
    if (task !== job || job.done) return
    job.done = true
    job.worker?.terminate()
    const move =
      moves.find((x) => x.from === m?.from && x.to === m?.to && x.promotion === m?.promotion) || moves[0]
    job.timer = setTimeout(
      () => {
        if (task !== job) return
        task = null
        if (forHint) {
          hint = move
          selected = move.from ?? null
          render()
          if (move.to === -1) toast('可以试试停一手')
        } else commit(move)
      },
      Math.max(0, (forHint ? 80 : moveDuration(s) * 1000) + job.start - performance.now()),
    )
  }
  async function local() {
    const { choose } = await import('./ai.js')
    if (task === job) respond(choose(s, forHint ? 1 : level))
  }
  try {
    job.worker = new Worker(workerUrl, { type: 'module' })
    job.worker.onmessage = (e) => respond(e.data)
    job.worker.onerror = local
    job.worker.postMessage({ state: s, level: forHint ? 1 : level })
  } catch {
    local()
  }
}
function travel(direction) {
  stop()
  overlay.innerHTML = ''
  do {
    cursor += direction
  } while (cursor > 0 && cursor < positions.length - 1 && current().turn !== human && !current().result)
  refresh()
}
function menu() {
  stop()
  dialog(
    '<h2>对局菜单</h2><div class="menu">' +
      btn('guide', '玩法指南', 'book') +
      btn('restart', '重新开始', 'replay') +
      btn('change', '对局设置', 'menu') +
      btn('leave', '返回选棋', 'back') +
      '</div>' +
      btn('close', '继续对局', 'play', 'primary'),
  )
}
function finish() {
  const r = current().result,
    won = r.winner === human,
    drawn = !r.winner
  if (!drawn)
    sound(
      won ? 'win' : 'loss',
      1,
      0.46,
      current().check || current().last?.captures ? moveDuration(current()) : 0.22,
    )
  const effects = Array.from(
    { length: 32 },
    (_, i) =>
      '<i style="--x:' +
      Math.random() * 100 +
      '%;--d:' +
      Math.random() * 1.2 +
      's;--c:' +
      ['#ffd17b', '#80cdb7', '#ff9067', '#fff6d6'][i % 4] +
      '"></i>',
  ).join('')
  dialog(
    '<div class="medal">' +
      icon(won ? 'star' : drawn ? 'check' : 'replay') +
      '</div><h2>' +
      (drawn ? '和局' : won ? '胜利' : '再接再厉') +
      '</h2><p>' +
      (drawn ? '' : won ? '你赢了！' : '电脑获胜。') +
      r.reason +
      '</p><div class="row">' +
      btn('home', '返回选棋') +
      btn('start', '再来一局', 'replay', 'primary') +
      '</div>',
    'result ' + (won ? 'won' : 'lost'),
  )
  // Let the final captured group leave the board before covering it with the result.
  if (scene.querySelector('.removed-stone')) overlay.querySelector('.shade').classList.add('after-capture')
  overlay.insertAdjacentHTML(
    'beforeend',
    '<div class="effects ' + (won ? 'win' : 'fall') + '">' + effects + '</div>',
  )
}
function close() {
  overlay.innerHTML = ''
  if (current() && !current().result && current().turn !== human && !task) think(false)
}
stage.addEventListener('pointerdown', initAudio)
stage.addEventListener('click', async (e) => {
  const button = e.target.closest('button')
  if (!button || button.disabled || (overlay.childElementCount && !overlay.contains(button))) return
  initAudio()
  if (button.dataset.pos !== undefined) return tap(+button.dataset.pos)
  const [a, arg] = button.dataset.action.split('-')
  if (a === 'sound') {
    enabled = !enabled
    try {
      localStorage.setItem('sound', enabled ? 'on' : 'off')
    } catch {}
    if (output) output.gain.value = enabled ? 1 : 0
    if (enabled) {
      initAudio()
      sound()
    }
    tools()
    return
  }
  if (a === 'expand') {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      toast('当前浏览器无法开启全屏')
    }
    return
  }
  if (a !== 'pass' && a !== 'score' && a !== 'promote') sound('move', 1.55)
  switch (a) {
    case 'pick':
      game = arg
      size = goSizes[0]
      level = 0
      human = 'w'
      setupReturn = null
      setup()
      break
    case 'level':
      level = +arg
      updateSetup()
      break
    case 'size':
      size = +arg
      updateSetup()
      break
    case 'side':
      human = arg
      updateSetup()
      break
    case 'change':
      setupReturn = { human, level, size }
      setup()
      break
    case 'cancel':
      if (setupReturn) {
        ;({ human, level, size } = setupReturn)
        setupReturn = null
        menu()
      } else {
        game = null
        close()
      }
      break
    case 'start':
      start()
      break
    case 'undo':
      travel(-1)
      break
    case 'redo':
      travel(1)
      break
    case 'hint':
      think(true)
      break
    case 'pass':
      if (current().passes === 1) {
        dialog(
          '<h2>结束对局？</h2><p>电脑刚刚停了一手。你也停手，就会结束对局并计分。</p><div class="row">' +
            btn('close', '继续下棋') +
            btn('score', '停手计分', '', 'primary') +
            '</div>',
        )
      } else commit({ to: -1 })
      break
    case 'score':
      close()
      commit({ to: -1 })
      break
    case 'promote':
      close()
      commit(moves.find((m) => m.from === selected && m.promotion === arg && m.to === promotionTo))
      break
    case 'menu':
      menu()
      break
    case 'read':
      guide(arg)
      break
    case 'guide':
      guide()
      break
    case 'close':
      close()
      break
    case 'home':
      home()
      break
    case 'leave':
    case 'restart':
      dialog(
        '<h2>' +
          (a === 'leave' ? '返回选棋' : '重新开始') +
          '？</h2><p>当前棋局将结束。</p><div class="row">' +
          btn('close', '继续对局') +
          btn(a === 'leave' ? 'home' : 'start', '确定', '', 'primary') +
          '</div>',
      )
  }
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') overlay.querySelector('.round')?.click()
})
home()
