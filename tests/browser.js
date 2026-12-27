import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' })
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const errors = []
  // Record real Web Audio starts, without replacing the sounds or the output.
  await p.addInitScript(() => {
    window.notes = []
    window.removals = []
    document.addEventListener('animationstart', (e) => {
      if (e.animationName === 'take-stone')
        window.removals.push({
          point: Number(e.target.parentElement.dataset.pos),
          duration: getComputedStyle(e.target).animationDuration,
        })
    })
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      const result = start.apply(this, args)
      window.notes.push({
        rate: this.playbackRate.value,
        duration: this.buffer.duration,
        delay: args[0] - this.context.currentTime,
        peak: this.buffer.getChannelData(0).reduce((a, x) => Math.max(a, Math.abs(x)), 0),
      })
      return result
    }
  })
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.url())
  })
  p.setDefaultTimeout(5500)
  const tap = (selector) => p.locator(selector).first().tap()
  const click = (a) => tap('[data-action="' + a + '"]')
  const cell = (i) => tap('[data-pos="' + i + '"]')
  const ready = () => p.waitForSelector('.actions [data-action="hint"]:enabled')
  const wait = (selector) => p.waitForSelector(selector)
  const state = () => p.locator('.board').innerHTML()
  async function rotate(width, height) {
    await p.setViewportSize({ width, height })
    await p.waitForFunction(
      ([w, h]) => {
        const stage = document.querySelector('#stage')
        const rect = stage.getBoundingClientRect()
        return (
          rect.width === w &&
          rect.height === h &&
          rect.x === 0 &&
          rect.y === 0 &&
          stage.offsetWidth === Math.max(w, h) &&
          stage.offsetHeight === Math.min(w, h)
        )
      },
      [width, height],
    )
  }
  const leave = async () => {
    await click('menu')
    await click('leave')
    await click('home')
  }
  const url = process.argv[2] || 'http://127.0.0.1:4173/'
  await p.goto(url)
  await p.evaluate(() => document.fonts.ready)
  await click('guide')
  await click('read-chess')
  await click('read-xiangqi')
  await click('close')
  await click('sound')
  await p.reload()
  await wait('[aria-label="开启音效"]')
  await click('sound')
  await click('pick-go')
  const panel = await p.locator('.setup').elementHandle()
  await wait('[data-action="size-13"].active')
  for (const level of [1, 2, 0]) {
    await click('size-13')
    await click('level-' + level)
    await wait('[data-action="size-13"].active')
    await click('size-19')
    await wait('[data-action="level-' + level + '"].active')
  }
  await click('side-b')
  await click('side-w')
  assert.ok(await panel.evaluate((el) => el === document.querySelector('.setup')))
  await click('start')
  assert.equal(await p.locator('.cell').count(), 361)
  assert.equal(await p.locator('.lines circle').count(), 9)
  await click('pass')
  await ready()
  assert.equal(await p.locator('.cell .stone').count(), 1)
  assert.equal(await p.locator('.result').count(), 0)
  await click('undo')
  assert.equal(await p.locator('.cell .stone').count(), 0)
  await click('redo')
  await wait('.opponent-last.last .move-dot')
  await click('undo')
  await cell(360)
  await ready()
  await wait('.opponent-last.last .move-dot')
  const reply = await p.locator('.opponent-last').getAttribute('data-pos')
  assert.equal(await p.locator('.stone.w.cell, .cell .stone.w').count(), 1)
  const previous = await state()
  await rotate(844, 390)
  await rotate(390, 844)
  assert.equal(await state(), previous)
  await tap('.cell:not(:has(.stone))')
  await ready()
  await click('undo')
  await click('undo')
  assert.equal(await p.locator('.cell .stone').count(), 0)
  assert.equal(await p.locator('.move-dot').count(), 0)
  await click('redo')
  assert.equal(await p.locator('.opponent-last').getAttribute('data-pos'), reply)
  await click('redo')
  assert.equal(await p.locator('.cell .stone').count(), 4)
  await click('undo')
  await tap('.cell:not(:has(.stone)):not([data-pos="21"]) >> nth=0')
  await ready()
  await wait('[data-action="redo"]:disabled')
  await leave()
  await p.setViewportSize({ width: 1024, height: 768 })
  for (const game of ['xiangqi', 'chess', 'go']) {
    await click('pick-' + game)
    if (game === 'go') await click('size-13')
    await click('level-2')
    await click('side-b')
    await click('start')
    await ready()
    await wait('.opponent-last.last .move-dot')
    if (game === 'go') {
      assert.equal(await p.locator('.cell').count(), 169)
      assert.equal(await p.locator('.lines circle').count(), 5)
    }
    await click('hint')
    await wait('.cell.hint')
    const id = await p.locator('.hint:not(.selected)').first().getAttribute('data-pos')
    await cell(id)
    await click('undo')
    const restored = await state()
    await p.waitForTimeout(900)
    assert.equal(await state(), restored)
    await click('redo')
    await ready()
    await click('menu')
    await click('change')
    await click('level-1')
    await click('side-w')
    await click('start')
    await p.evaluate(() => (window.notes.length = 0))
    if (game === 'go') await cell(40)
    if (game === 'xiangqi') {
      await cell(64)
      await cell(1)
    }
    if (game === 'chess') {
      await cell(52)
      await cell(36)
    }
    await ready()
    await wait('.opponent-last.last .move-dot')
    const notes = await p.evaluate(() => window.notes.filter((n) => n.delay < 0.05))
    assert.equal(notes.length, 2)
    assert.ok(notes.every((note) => note.peak > 0.2))
    assert.ok(notes[0].rate > notes[1].rate)
    await click('menu')
    await click('restart')
    await click('start')
    await ready()
    await leave()
  }
  await p.setViewportSize({ width: 1366, height: 768 })
  await click('pick-xiangqi')
  await click('start')
  for (let i = 0; i < 18; i++) {
    await click('hint')
    await wait('.hint:not(.selected)')
    await tap('.hint:not(.selected)')
    if (await p.locator('.won').count()) break
    await wait('.won,.actions [data-action="hint"]:enabled')
    if (await p.locator('.won').count()) break
  }
  await wait('.won')
  await wait('.effects.win')
  await click('home')
  // Replay legal replies so both sides get a capture in each game, independently
  // of which moves the real AI happens to choose in the tests above.
  for (const [game, replies, rounds] of [
    [
      'go',
      [{ to: 0 }, { to: 167 }, { to: 155 }],
      [
        [[1], 0, 0],
        [[13], 1, 0],
        [[168], 0, 1],
      ],
    ],
    [
      'go',
      [{ to: 0 }, { to: 1 }, { to: 167 }],
      [
        [[2], 0, 0],
        [[13], 0, 0],
        [[14], 2, 0],
      ],
    ],
    ['xiangqi', [{ from: 0, to: 1 }], [[[64, 1], 1, 1]]],
    [
      'xiangqi',
      [
        { from: 2, to: 22 },
        { from: 4, to: 13 },
      ],
      [
        [[54, 45], 0, 0],
        [[64, 1], 1, 0, true],
      ],
    ],
    [
      'xiangqi',
      [
        { from: 0, to: 9 },
        { from: 2, to: 22 },
      ],
      [
        [[64, 46], 0, 0],
        [[46, 49], 0, 0, true],
      ],
    ],
    [
      'chess',
      [
        { from: 12, to: 28 },
        { from: 3, to: 39 },
      ],
      [
        [[53, 45], 0, 0],
        [[52, 36], 0, 0, true],
      ],
    ],
    [
      'chess',
      [
        { from: 11, to: 27 },
        { from: 3, to: 27 },
      ],
      [
        [[52, 36], 0, 0],
        [[36, 27], 1, 1],
      ],
    ],
  ]) {
    await p.evaluate((queue) => {
      const Original = window.Worker
      window.Worker = class {
        postMessage() {
          this.onmessage({ data: queue.shift() })
          if (!queue.length) window.Worker = Original
        }
        terminate() {}
      }
    }, replies)
    await click('pick-' + game)
    await click('start')
    for (const [squares, playerTakes, aiTakes, check = false] of rounds) {
      await p.evaluate(() => (window.removals.length = window.notes.length = 0))
      for (const i of squares) await cell(i)
      await ready()
      if (game === 'go' && aiTakes) await p.waitForSelector('.removed-stone', { state: 'detached' })
      const removed = await p.evaluate(() => window.removals)
      assert.equal(removed.length, game === 'go' ? playerTakes + aiTakes : 0)
      assert.ok(removed.every((item) => item.duration === '0.3s'))
      if (playerTakes === 2) {
        assert.deepEqual(removed.map((r) => r.point).sort(), [0, 1])
        await click('undo')
        await click('redo')
        assert.equal(await p.locator('.removed-stone').count(), 0)
      }
      const events = await p.evaluate(() => window.notes)
      const checks = events.filter((n) => n.rate === 1 && n.duration < 0.65)
      assert.equal(checks.length, Number(check))
      if (check) assert.ok(checks[0].peak > 0.2 && checks[0].delay > (playerTakes ? 0.7 : 0.1))
      const cues = events.filter((n) => n.duration > 0.65)
      const expected = []
      if (playerTakes) expected.push(game === 'go' ? 1.56 : 0.88)
      if (aiTakes) expected.push(0.75)
      assert.equal(cues.length, expected.length)
      cues.forEach((cue, i) => {
        assert.ok(Math.abs(cue.duration - expected[i]) < 0.03 && cue.delay > 0.13 && cue.peak > 0.15, game)
      })
      const captures = events.filter((n) => n.delay > 0.08 && n.rate !== 1)
      assert.equal(captures.filter((n) => n.rate > 1).length, playerTakes)
      assert.equal(captures.filter((n) => n.rate < 1).length, aiTakes)
      assert.ok(captures.every((n) => n.peak > 0.2))
    }
    await leave()
  }
  assert.deepEqual(errors, [])
  console.log(
    'OK: portrait, landscape, guides, settings, sound, all games and levels, AI first, hints, undo/redo, restart, results',
  )
} finally {
  await browser.close()
}
