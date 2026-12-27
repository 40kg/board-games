import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const read = (file) => readFileSync(file, 'utf8')
function data(file, mime) {
  return 'data:' + mime + ';base64,' + readFileSync('assets/' + file).toString('base64')
}
async function bundle(file) {
  const out = await build({
    entryPoints: ['src/' + file + '.js'],
    bundle: true,
    write: false,
    minify: true,
    format: 'esm',
  })
  return out.outputFiles[0].text
}
const assets = {}
for (const id of ['chess', 'go', 'xiangqi']) assets[id + '.webp'] = data(id + '.webp', 'image/webp')
for (const name of ['move', 'wood', 'take-stone', 'take-wood', 'check', 'win', 'loss'])
  assets[name + '.mp3'] = data(name + '.mp3', 'audio/mpeg')
const css = read('style.css')
  .replace('assets/brush.woff2', data('brush.woff2', 'font/woff2'))
  .replace('assets/valley.webp', data('valley.webp', 'image/webp'))
  .replaceAll('assets/flourish.svg', data('flourish.svg', 'image/svg+xml'))
const script =
  'globalThis.embedded=' +
  JSON.stringify(assets) +
  ';globalThis.embedded.worker=URL.createObjectURL(new Blob([' +
  JSON.stringify(await bundle('worker')) +
  '],{type:"text/javascript"}));' +
  (await bundle('app'))
const licenses = ['src/vendor/chess.LICENSE', 'assets/font.LICENSE'].map(read).join('\n')
const html = read('index.html')
  .replace(/<link[^>]*rel="preload"[^>]*>/, '')
  .replace('assets/mark.svg', data('mark.svg', 'image/svg+xml'))
  .replace(/<link[^>]*rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(
    /<script[^>]*src="src\/app.js"[^>]*><\/script>/,
    () => '<script type="module">' + script.replaceAll('</script', '<\\/script') + '</script>',
  )
  .replace(
    '</body>',
    () =>
      '<template id="licenses">' +
      licenses.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</template></body>',
  )
mkdirSync('dist', { recursive: true })
writeFileSync('dist/index.html', html)
