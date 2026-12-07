import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertAssetsPrepared } from './scripts/check-assets.mjs'

const root = path.dirname(fileURLToPath(import.meta.url))
assertAssetsPrepared({ fonts: true })
const framework = path.dirname(fileURLToPath(import.meta.resolve('bedrock-cui/package.json')))
const child = spawn(process.execPath, [path.join(framework, 'bin/bedrock-cui.mjs'), 'dev', ...process.argv.slice(2)], {
  cwd: root, stdio: 'inherit', env: process.env,
})
child.on('error', (error) => { console.error(error.message); process.exitCode = 1 })
child.on('exit', (code) => { process.exitCode = code ?? 1 })
