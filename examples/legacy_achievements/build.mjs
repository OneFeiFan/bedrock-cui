import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateRawSync } from 'node:zlib'
import { rollup } from 'rollup'
import { nodeResolve } from '@rollup/plugin-node-resolve'
import commonjs from '@rollup/plugin-commonjs'
import { CuiApp } from 'bedrock-cui/node'
import config from './cui.config.mjs'
import { assertAssetsPrepared } from './scripts/check-assets.mjs'

const root = path.dirname(fileURLToPath(import.meta.url))
const output = path.join(root, 'dev')
const stage = path.join(output, '.build')
const name = 'LegacyAchievements'
const minimumEngine = [1, 26, 70]
const examplePackage = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const version = examplePackage.version.split('.').map(Number)
// Check scripts against exactly the API versions requested by the shipped pack.
// Installing newer npm types does not make that module available in Minecraft.
const scriptModules = ['@minecraft/server', '@minecraft/server-ui'].map((module_name) => {
  const version = examplePackage.devDependencies[module_name]
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error('Pin a stable Script API version: ' + module_name)
  const installed = JSON.parse(fs.readFileSync(path.join(root, 'node_modules', module_name, 'package.json'), 'utf8'))
  if (installed.version !== version) throw new Error('Run npm ci: installed Script API differs from the pack dependency: ' + module_name)
  return { module_name, version }
})
const frameworkVersion = JSON.parse(fs.readFileSync(fileURLToPath(import.meta.resolve('bedrock-cui/package.json')), 'utf8')).version
const uuids = {
  behavior: 'a839f925-c4ba-4ab0-94c5-0e63b6e159d5',
  behaviorData: '0e171b44-7358-4a47-becf-cce7e4f1c78d',
  behaviorScript: '954f980d-9d28-41b8-8c13-d3b5e341fa1e',
  resource: '06a49c44-4702-478b-ad6e-cde577046f99',
  resourceModule: 'f6cc955b-201b-4bfa-ad84-47028d1c0b98',
}

// All generated paths stay under this project's dev directory.
function under(base, relative) {
  const resolved = path.resolve(base, relative)
  if (resolved !== base && !resolved.startsWith(base + path.sep)) throw new Error('Unsafe output path: ' + relative)
  return resolved
}
function removeGenerated(target) {
  under(output, path.relative(output, target))
  if (target === output) throw new Error('Refusing to delete the output root')
  fs.rmSync(target, { force: true, recursive: true })
}
function write(base, relative, data) {
  const target = under(base, relative)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, typeof data === 'string' || data instanceof Uint8Array ? data : JSON.stringify(data, null, 2) + '\n')
}
function walk(directory, relative = '') {
  if (!fs.existsSync(path.join(directory, relative))) return []
  return fs.readdirSync(path.join(directory, relative), { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
    .flatMap((entry) => {
      const file = path.posix.join(relative.replaceAll('\\', '/'), entry.name)
      return entry.isDirectory() ? walk(directory, file) : [file]
    })
}

// A small deterministic ZIP writer keeps packaging portable and requires no Python.
// The fixed DOS timestamp is 2000-01-01; all entries are sorted and UTF-8 encoded.
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  let value = n
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ value >>> 1 : value >>> 1
  return value >>> 0
})
function crc32(bytes) {
  let value = 0xffffffff
  for (const byte of bytes) value = crcTable[(value ^ byte) & 255] ^ value >>> 8
  return (value ^ 0xffffffff) >>> 0
}
function zip(entries) {
  if (entries.length > 65535) throw new Error('Too many ZIP entries')
  const local = [], central = []
  let offset = 0
  for (const [file, bytes] of entries) {
    const filename = Buffer.from(file.replaceAll('\\', '/'), 'utf8')
    const packed = deflateRawSync(bytes, { level: 9 })
    const checksum = crc32(bytes)
    if (filename.length > 65535 || bytes.length > 0xffffffff || offset > 0xffffffff) throw new Error('ZIP64 is not supported')
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50, 0)
    header.writeUInt16LE(20, 4)
    header.writeUInt16LE(0x800, 6)
    header.writeUInt16LE(8, 8)
    header.writeUInt16LE(0x2821, 12)
    header.writeUInt32LE(checksum, 14)
    header.writeUInt32LE(packed.length, 18)
    header.writeUInt32LE(bytes.length, 22)
    header.writeUInt16LE(filename.length, 26)
    local.push(header, filename, packed)
    const record = Buffer.alloc(46)
    record.writeUInt32LE(0x02014b50, 0)
    record.writeUInt16LE(20, 4)
    record.writeUInt16LE(20, 6)
    record.writeUInt16LE(0x800, 8)
    record.writeUInt16LE(8, 10)
    record.writeUInt16LE(0x2821, 14)
    record.writeUInt32LE(checksum, 16)
    record.writeUInt32LE(packed.length, 20)
    record.writeUInt32LE(bytes.length, 24)
    record.writeUInt16LE(filename.length, 28)
    record.writeUInt32LE(offset, 42)
    central.push(record, filename)
    offset += header.length + filename.length + packed.length
  }
  const directory = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...local, directory, end])
}

async function build() {
  assertAssetsPrepared()
  const compiled = CuiApp.fromConfig(config, root).compile()
  for (const issue of compiled.issues) console[issue.level === 'error' ? 'error' : 'warn']('[bedrock-cui] ' + issue.level + ' ' + issue.rule + ' ' + issue.path + ': ' + issue.message)
  const errors = compiled.issues.filter((issue) => issue.level === 'error')
  if (errors.length) throw new Error('UI compilation failed with ' + errors.length + ' error(s)')

  // Manifest registration is written before bundling the behavior script.
  write(root, 'scripts/cui.generated.js',
    '// Generated by build.mjs.\n' +
    'import { registerScreens } from "bedrock-cui/runtime/screens"\n' +
    'export const packVersion = ' + JSON.stringify(examplePackage.version) + '\n' +
    '/** @type {Record<string, import("bedrock-cui").ScreenManifest & { paging?: import("bedrock-cui").ServerPaging }>} */\n' +
    'export const screens = ' + JSON.stringify(compiled.screens) + '\n' +
    '/** @type {Record<string, import("bedrock-cui").ServerPaging>} */\n' +
    'export const paging = ' + JSON.stringify(compiled.paging) + '\n' +
    'registerScreens(screens)\n')

  const bundle = await rollup({
    input: path.join(root, 'scripts/index.js'),
    external: (id) => id.startsWith('@minecraft/'),
    plugins: [nodeResolve({ preferBuiltins: true }), commonjs()],
    onwarn(warning, warn) {
      if (warning.code === 'UNRESOLVED_IMPORT' || warning.code === 'MISSING_EXPORT') throw new Error(warning.message)
      warn(warning)
    },
  })
  let behaviorCode
  try {
    const generated = await bundle.generate({ format: 'es', sourcemap: false })
    if (generated.output.length !== 1 || generated.output[0].type !== 'chunk') throw new Error('Expected one portable behavior script')
    behaviorCode = generated.output[0].code
    if (/from\s+["']node:/.test(behaviorCode)) throw new Error('Node.js module leaked into the game script')
  } finally { await bundle.close() }

  fs.mkdirSync(output, { recursive: true })
  removeGenerated(stage)
  const bpName = name + '_BP', rpName = name + '_RP'
  const bp = under(stage, bpName), rp = under(stage, rpName)
  fs.mkdirSync(bp, { recursive: true })
  fs.mkdirSync(rp, { recursive: true })
  for (const directory of config.textures ?? ['res']) {
    const source = path.resolve(root, directory)
    for (const file of walk(source)) write(rp, file, fs.readFileSync(path.join(source, file)))
  }
  for (const [file, bytes] of compiled.glyphs) write(rp, file, bytes)
  for (const [file, json] of Object.entries(compiled.files)) write(rp, file, JSON.stringify(json))

  // Catch missing images before producing an apparently successful addon.
  const referenced = new Set()
  function textures(value) {
    if (typeof value === 'string' && value.startsWith('textures/')) referenced.add(value)
    else if (Array.isArray(value)) value.forEach(textures)
    else if (value && typeof value === 'object') Object.values(value).forEach(textures)
  }
  textures(compiled.files)
  for (const texture of referenced) if (!fs.existsSync(under(rp, texture + '.png'))) throw new Error('Missing resource texture: ' + texture)

  const description = 'Java 1.11.2 旧版成就图 · bedrock-cui 基岩版复刻'
  write(bp, 'manifest.json', {
    format_version: 2,
    header: { name: '旧日成就 · 行为包', description, uuid: uuids.behavior, version, min_engine_version: minimumEngine },
    modules: [
      { type: 'data', uuid: uuids.behaviorData, version },
      { type: 'script', language: 'javascript', entry: 'scripts/index.js', uuid: uuids.behaviorScript, version },
    ],
    dependencies: [
      { uuid: uuids.resource, version },
      ...scriptModules,
    ],
    metadata: { authors: ['bedrock-cui achievement replica'], generated_with: { 'bedrock-cui': [frameworkVersion] } },
  })
  write(rp, 'manifest.json', {
    format_version: 2,
    header: { name: '旧日成就 · 资源包', description, uuid: uuids.resource, version, min_engine_version: minimumEngine },
    modules: [{ type: 'resources', uuid: uuids.resourceModule, version }],
    dependencies: [{ uuid: uuids.behavior, version }],
    metadata: { authors: ['bedrock-cui achievement replica'], generated_with: { 'bedrock-cui': [frameworkVersion] } },
  })
  write(bp, 'scripts/index.js', behaviorCode)
  for (const pack of [bp, rp]) {
    if (fs.existsSync(path.join(root, 'THIRD_PARTY_NOTICES.md'))) write(pack, 'THIRD_PARTY_NOTICES.md', fs.readFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md')))
    if (fs.existsSync(path.join(root, 'licenses/bedrock-cui-MIT.txt'))) write(pack, 'licenses/bedrock-cui-MIT.txt', fs.readFileSync(path.join(root, 'licenses/bedrock-cui-MIT.txt')))
  }

  const entries = walk(stage).map((file) => [file, fs.readFileSync(path.join(stage, file))])
  const archive = zip(entries)
  // Replace prior generated packs only once compilation and archive creation pass.
  for (const directory of [bpName, rpName]) {
    const target = under(output, directory)
    removeGenerated(target)
    // Copy rather than rename: Windows preview watchers can keep directory
    // handles open and reject renaming an otherwise complete resource pack.
    fs.cpSync(path.join(stage, directory), target, { recursive: true })
  }
  removeGenerated(stage)
  write(output, name + '.mcaddon', archive)
  write(output, 'build-report.json', {
    pack: name + '.mcaddon',
    version, minimumEngine,
    serverApi: scriptModules.find((module) => module.module_name === '@minecraft/server').version,
    serverUiApi: scriptModules.find((module) => module.module_name === '@minecraft/server-ui').version,
    frameworkVersion,
    uiFiles: Object.keys(compiled.files),
    screens: Object.fromEntries(Object.entries(compiled.screens).map(([id, manifest]) => [id, {
      actions: manifest.buttons.length,
      dataSlots: manifest.data.reduce((total, item) => total + item.slots.length, 0),
    }])),
    textureCount: walk(path.join(output, rpName)).filter((file) => file.endsWith('.png')).length,
    archiveEntries: entries.length, archiveBytes: archive.length,
    warnings: compiled.issues.filter((issue) => issue.level === 'warning'),
  })
  console.log('Built ' + path.join(output, name + '.mcaddon') + ' (' + archive.length + ' bytes; ' + entries.length + ' files)')
}

const lock = path.join(output, '.build.lock')
let lockHandle
try {
  fs.mkdirSync(output, { recursive: true })
  try { lockHandle = fs.openSync(lock, 'wx') } catch (error) {
    if (error.code === 'EEXIST') throw new Error('Another addon build is running. If a previous build was interrupted, remove dev/.build.lock and retry.')
    throw error
  }
  fs.writeFileSync(lockHandle, String(process.pid))
  await build()
} catch (error) {
  console.error(error.stack ?? error)
  process.exitCode = 1
} finally {
  if (lockHandle !== undefined) {
    fs.closeSync(lockHandle)
    fs.rmSync(lock, { force: true })
  }
}
