// node examples/slot_gallery/build.mjs <新目录>，只用于空白测试世界，包会搭建平台并放置木桶。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { CuiApp } from 'bedrock-cui/node'
import config from './cui.config.mjs'
import { barrelFiles } from './barrel.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
if (!process.argv[2]) throw new Error('请提供新的输出目录')
const out = path.resolve(process.argv[2])
const { files, screens, issues, glyphs } = CuiApp.fromConfig(config, here).compile()
if (issues.length) throw Error(JSON.stringify(issues))
const barrel = barrelFiles()
Object.assign(files, barrel)
files['ui/_ui_defs.json'].ui_defs.push(...Object.keys(barrel))
const [bundle] = await build({
    root:here, configFile:false, logLevel:'error', publicDir:false,
    define:{ __GALLERY_MANIFESTS__: JSON.stringify(screens) },
    build:{ write:false, target:'es2022', minify:false,
        lib:{ entry:path.join(here, 'main.js'), formats:['es'], fileName:'main' },
        rollupOptions:{ external:['@minecraft/server', '@minecraft/server-ui'] } },
})
const chunks = bundle.output.filter(file => file.type === 'chunk')
if (chunks.length !== 1 || chunks[0].imports.some(name => !name.startsWith('@minecraft/')))
    throw Error('行为包脚本应为单个模块')
fs.mkdirSync(out)
function write(file, value) {
    const dst = path.join(out, file)
    fs.mkdirSync(path.dirname(dst), { recursive:true })
    fs.writeFileSync(dst, typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value))
}
const version = [1, 0, 6]
function pack(uuid, type, moduleId) {
    return { format_version:2, header:{ name:'CUI · 表单与原生木桶', description:'仅用于空白世界，首次进入搭建平台，桌面木桶使用整理台布局',
        uuid, version, min_engine_version:[1, 26, 70] }, modules:[{type, uuid:moduleId, version}] }
}
const rp = pack('b3703783-9d13-4cd2-872d-fabe17834ecf','resources','b30de497-f906-4441-96c4-415ad4a316b9')
const bp = pack('b39e34b2-f3c0-4b8b-9467-ac6c4615cb42','data','b392088d-7a07-4768-b5c9-c7ba0ae04120')
bp.modules.push({type:'script', language:'javascript', entry:'scripts/main.js', uuid:'b30d725d-4cba-4da9-b360-1e0e27d07ce4', version})
bp.dependencies = [{uuid:rp.header.uuid,version}, ...['@minecraft/server','@minecraft/server-ui'].map(module_name => ({module_name,version:'2.0.0'}))]
write('behavior_pack/manifest.json', bp)
write('resource_pack/manifest.json', rp)
write('behavior_pack/scripts/main.js', chunks[0].code)
for (const [key, json] of Object.entries(files)) write('resource_pack/' + key, json)
for (const [name, png] of glyphs) write('resource_pack/' + name, Buffer.from(png))
console.log(Object.keys(screens), chunks[0].imports)
