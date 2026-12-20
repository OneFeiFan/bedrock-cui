// node examples/native_container/build.mjs <新目录>
import fs from 'node:fs'
import path from 'node:path'
import { compileContainer } from 'bedrock-cui'
import { page } from './page.mjs'

const destination = process.argv[2]
if (!destination) throw new Error('请指定一个尚不存在的输出目录')
fs.mkdirSync(destination)
const id = 'cui_demo:lab_bench'
const version = [1, 0, 1]

for (const target of ['bedrock', 'netease']) {
    const native = compileContainer(page, target)
    const netease = target === 'netease'
    const min = netease ? [1, 21, 0] : [1, 26, 70]
    const root = path.join(destination, target)
    function write(relative, data) {
        const file = path.join(root, relative)
        fs.mkdirSync(path.dirname(file), {recursive: true})
        fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n', {flag:'wx'})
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
    write('resource_pack/manifest.json', rp)
    write('behavior_pack/manifest.json', {...bp, dependencies:[{uuid: rp.header.uuid, version}]})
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
    write('resource_pack/ui/_ui_defs.json', {ui_defs: Object.keys(native.files)})
    for (const [name, file] of Object.entries(native.files)) write('resource_pack/' + name, file)
    write('resource_pack/texts/languages.json', ['en_US','zh_CN'])
    for (const lang of ['en_US','zh_CN']) {
        const title = lang === 'zh_CN' ? page.title : 'Native container lab'
        write('resource_pack/texts/' + lang + '.lang', 'tile.' + id + '.name=' + title + '\ncui.container.' + page.id + '=' + title + '\n')
    }
    console.log(target, id, page.slotCount, Object.keys(native.files))
}
