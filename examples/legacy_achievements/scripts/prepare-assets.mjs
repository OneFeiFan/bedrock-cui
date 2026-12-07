import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { assertAssetsPrepared } from './check-assets.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const candidates = process.env.PYTHON
  ? [[process.env.PYTHON, []]]
  : [['python', []], ['python3', []], ...(process.platform === 'win32' ? [['py', ['-3']]] : [])]
const python = candidates.find(([command, args]) =>
  spawnSync(command, [...args, '-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)'], { stdio: 'ignore' }).status === 0,
)

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(command + ' exited with status ' + result.status)
}

try {
  if (!python) throw new Error('Python 3.9 or later is required. Install Python, or set PYTHON to its executable path.')
  const pillow = spawnSync(python[0], [...python[1], '-c', 'import PIL'], { stdio: 'ignore' })
  if (pillow.status !== 0) throw new Error('Pillow is required. Run: ' + python[0] + ' ' + [...python[1], '-m pip install -r requirements.txt'].join(' '))
  run(python[0], [...python[1], path.join(root, 'scripts/fetch-assets.py')])
  const framework = path.dirname(fileURLToPath(import.meta.resolve('bedrock-cui/package.json')))
  const fontArgs = [
    path.join(framework, 'scripts/fetch-fonts.mjs'),
    '--out', path.join(root, 'preview/font'),
    '--java-jar', path.join(root, '.asset-cache/client.jar'),
  ]
  // Optional local Unifont source, useful when the download mirrors are unavailable.
  const manual = process.argv.indexOf('--unifont')
  if (manual >= 0) {
    if (!process.argv[manual + 1]) throw new Error('--unifont requires a .hex/.hex.gz/.bdf/.bdf.gz path')
    fontArgs.push('--unifont', path.resolve(process.argv[manual + 1]))
  }
  if (process.argv.includes('--force-fonts')) fontArgs.push('--force')
  run(process.execPath, fontArgs)
  assertAssetsPrepared({ fonts: true })
  console.log('Achievement textures and preview fonts are ready. These generated assets are ignored by git.')
} catch (error) {
  console.error('Asset preparation failed: ' + error.message)
  process.exitCode = 1
}
