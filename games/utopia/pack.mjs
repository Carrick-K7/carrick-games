import fs from 'node:fs'
let raw = fs.readFileSync('dist/index.html', 'utf8')
const asset = (p) => fs.readFileSync('dist/' + p, 'utf8')
const license = fs.readFileSync('public/LICENSE-THREE.txt', 'utf8')
let js = ''
raw = raw
  .replace(/<script[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, p) => {
    js = asset(p)
    return ''
  })
  .replace(/<link[^>]*href="([^"]+\.css)"[^>]*>/g, (_, p) => '<style>' + asset(p) + '</style>')
if (!js) throw Error('Missing game')
const promo = fs.readFileSync('dist/utopia.jpg').toString('base64')
js = js.replaceAll('./utopia.jpg', 'data:image/jpeg;base64,' + promo)
raw = raw.replace(/<meta [^>]+(?:og:|twitter:)[^>]*>/g, '')
fs.writeFileSync(
  'dist/Carrick-Utopia-V' + JSON.parse(fs.readFileSync('package.json', 'utf8')).version + '.html',
  raw.replace(
    '</body>',
    () =>
      '<script type="module">\n/* Three.js\n' +
      license +
      '*/\n' +
      js.replaceAll('</script', '<\\/script') +
      '\n</script></body>',
  ),
)
