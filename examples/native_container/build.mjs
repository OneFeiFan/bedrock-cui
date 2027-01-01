// node examples/native_container/build.mjs <新目录> [--wide | --local | --inspect | --channel]
import fs from 'node:fs'
import path from 'node:path'
import { compileContainer } from 'bedrock-cui'
import { page as original } from './page.mjs'
import { wide } from './wide.mjs'
import { checklist } from './local.mjs'
import { inspector } from './inspect.mjs'
import { channelPage } from './channel/page.mjs'

const variants = { '--local': checklist, '--wide': wide, '--inspect': inspector }
const channel = process.argv[3] === '--channel'
const selected = Object.hasOwn(variants, process.argv[3]) ? variants[process.argv[3]] : original
const destination = process.argv[2]
if (!destination || destination.startsWith('--')) throw new Error('请指定一个尚不存在的输出目录')
fs.mkdirSync(destination)
const id = 'cui_demo:lab_bench'
const version = [1, 0, 3]

for (const target of ['bedrock', 'netease']) {
    const page = channel ? channelPage(target) : selected
    const native = compileContainer(page, target, 'block')
    const netease = target === 'netease'
    const min = netease ? [1, 21, 0] : [1, 26, 70]
    const root = path.join(destination, target)
    function write(relative, data) {
        const file = path.join(root, relative)
        fs.mkdirSync(path.dirname(file), {recursive: true})
        fs.writeFileSync(file, typeof data === 'string' || data instanceof Uint8Array ? data : JSON.stringify(data, null, 2) + '\n', {flag:'wx'})
    }
    for (const issue of native.issues) {
        if (issue.level === 'error') throw new Error(issue.message)
        console.warn(issue.message)
    }
    const pack = (type, uuid, moduleId) => ({
        format_version: 2, header: {
            name: 'CUI Lab ' + target + ' ' + type, description: page.title,
            min_engine_version: min, version, uuid,
        },
        modules: [{type, uuid: moduleId, version}],
    })
    const rp = pack('resources', 'b1fb7136-376e-4735-816f-e2050d369319', 'ce7348e0-967f-4707-a2dd-f88c893fd135')
    const bp = pack('data', '93278d9e-4547-48b6-9e01-28183309c560', '6940a364-6766-41a5-881d-8b753d4fedb6')
    bp.dependencies = [{uuid: rp.header.uuid, version}]
    if (channel && !netease) {
        bp.modules.push({type:'script', language:'javascript', entry:'scripts/main.js',
            version, uuid:'e1db0c9d-ec12-4821-b59a-afa59723920a'})
        bp.dependencies.push({module_name:'@minecraft/server', version:'2.10.0'})
        write('behavior_pack/scripts/main.js', fs.readFileSync(new URL('./channel/server.js', import.meta.url), 'utf8'))
    }
    write('resource_pack/manifest.json', rp)
    write('behavior_pack/manifest.json', bp)
    // 生成可导入的服务端模块。通信示例只读，不会自动锁住玩家放入的物品。
    if (channel) write(netease ? 'behavior_pack/cuiLabScripts/cui_slots.py' : 'behavior_pack/scripts/cui_slots.js', native.server)
    const folder = netease ? 'netease_blocks' : 'blocks'
    write('behavior_pack/' + folder + '/lab_bench.json', {
        format_version: min.join('.'),
        'minecraft:block': {
            description: {identifier: id, menu_category:{category:'construction'}, ...native.block.description},
            components: {
                'minecraft:geometry': 'minecraft:geometry.full_block',
                'minecraft:material_instances': {'*': {texture: 'iron_block', render_method:'opaque'}},
                ...native.block.components,
            },
        },
    })
    write('resource_pack/blocks.json', {format_version:[1,1,0], [id]:{sound:'metal'}})
    const files = {...native.files}
    const textures = {...native.textures}
    if (netease) {
        // 通信测试只代理方块自身的画布，不附加独立容器。
        let screen = native.block.components['netease:block_container'].screen_name
        if (!channel) {
            const ui = compileContainer(page, 'netease', 'standalone')
            for (const issue of ui.issues) {
                if (issue.level === 'error') throw new Error(issue.message)
                console.warn(issue.message)
            }
            Object.assign(files, ui.files)
            Object.assign(textures, ui.textures)
            screen = ui.screenName
        }
        for (const name of ['__init__.py', 'modMain.py', 'server.py', 'client.py']) {
            const source = channel && ['server.py', 'client.py'].includes(name) ? 'channel' : 'cuiLabScripts'
            write('behavior_pack/cuiLabScripts/' + name, fs.readFileSync(new URL('./' + source + '/' + name, import.meta.url), 'utf8'))
        }
        write('behavior_pack/cuiLabScripts/page.py',
            'SCREEN = ' + JSON.stringify(screen) + '\nSLOTS = ' + page.slotCount + '\n')
    }
    if (Object.keys(files).length) write('resource_pack/ui/_ui_defs.json', {ui_defs: Object.keys(files)})
    for (const [name, file] of Object.entries(files)) write('resource_pack/' + name, file)
    for (const [name, bytes] of Object.entries(textures)) write('resource_pack/' + name, bytes)
    write('resource_pack/texts/languages.json', ['en_US','zh_CN'])
    for (const lang of ['en_US','zh_CN']) {
        const title = lang === 'zh_CN' ? page.title : 'Native container lab'
        const hint = channel ? page.title : page === inspector ? (lang === 'zh_CN' ? '材料 9 格 · 工具 1 格 · 样本 5 格' : '9 inputs / 1 tool / 5 samples')
            : (lang === 'zh_CN' ? '材料 9 格 · 中转 1 格 · 样本 5 格' : '9 inputs / 1 buffer / 5 samples')
        write('resource_pack/texts/' + lang + '.lang',
            'tile.' + id + '.name=' + title + '\ncui.container.' + page.id + '=' + (netease ? title : hint) + '\n')
    }
    console.log(target, id, page.slotCount, Object.keys(files))
}
