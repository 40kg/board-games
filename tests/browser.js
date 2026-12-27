import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' })
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const errors = []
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
  await click('start')
  await click('pass')
  await wait('.lost')
  await wait('.effects')
  await click('close')
  await click('undo')
  await click('redo')
  await wait('.lost')
  await click('start')
  await cell(20)
  await ready()
  assert.equal(await p.locator('.stone.w.cell, .cell .stone.w').count(), 1)
  await cell(21)
  await ready()
  await click('undo')
  await click('undo')
  assert.equal(await p.locator('.cell .stone').count(), 0)
  await click('redo')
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
    await click('level-2')
    await click('side-b')
    await click('start')
    await ready()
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
