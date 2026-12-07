import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ACHIEVEMENTS } from '../data/achievements.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

/** Fail early with the same setup instructions for every public entry point. */
export function assertAssetsPrepared({ fonts = false } = {}) {
  const required = [
    'res/textures/legacy_achievements/window.png',
    'res/textures/legacy_achievements/node.png',
    'res/textures/legacy_achievements/node_special.png',
    'res/textures/legacy_achievements/background.png',
    'res/textures/legacy_achievements/button.png',
    'res/textures/legacy_achievements/button_hover.png',
    'res/textures/legacy_achievements/button_disabled.png',
    ...ACHIEVEMENTS.map((achievement) => 'res/' + achievement.icon + '.png'),
    ...(fonts ? ['preview/font/unifont.hex.gz', 'preview/font/ascii.png'] : []),
  ]
  const missing = required.filter((file) => !fs.existsSync(path.join(root, file)))
  if (missing.length) {
    throw new Error(
      'Legacy achievement assets are not prepared (' + missing.length + ' missing files).\n' +
      'From examples/legacy_achievements, run:\n' +
      '  python -m pip install -r requirements.txt\n' +
      '  npm run assets:prepare\n' +
      'The preparation command downloads the original Java 1.11.2 client and preview fonts.\n' +
      'First missing file: ' + missing[0],
    )
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { assertAssetsPrepared({ fonts: process.argv.includes('--fonts') }) }
  catch (error) { console.error(error.message); process.exitCode = 1 }
}
