import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' })
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const errors = []
  // Record real Web Audio starts, without replacing the sounds or the output.
  await p.addInitScript(() => {
    window.notes = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      const result = start.apply(this, args)
      window.notes.push({
        rate: this.playbackRate.value,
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
  await wait('.lost')
  await wait('.effects')
  await click('close')
  await click('undo')
  await click('redo')
  await wait('.lost')
  await click('start')
  await cell(360)
  await ready()
  await wait('.opponent-last.last .move-dot')
  const reply = await p.locator('.opponent-last').getAttribute('data-pos')
  assert.equal(await p.locator('.stone.w.cell, .cell .stone.w').count(), 1)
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
    const notes = await p.evaluate(() => window.notes)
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
  assert.deepEqual(errors, [])
  console.log(
    'OK: portrait, landscape, guides, settings, sound, all games and levels, AI first, hints, undo/redo, restart, results',
  )
} finally {
  await browser.close()
}
