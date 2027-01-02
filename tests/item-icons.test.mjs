import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ItemRenderer, Page, Text, defineUI, icon } from 'bedrock-cui'
import { compileNamespace } from '../dist/mc/compile.js'
import { CuiApp } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'
import { encodePng, decodePng } from '../dist/node/tools.js'

const block = 'sample:core', item = 'sample:spark'
const page = defineUI({
    id: 'cui_ui:icons',
    page: () => new Page().add(new ItemRenderer(block), new ItemRenderer(item),
        new Text(`需要 ${icon(block, 16)} × 2 和 ${icon(item)} × 1`, 160)),
})
const app = (items, root) => CuiApp.fromConfig({ namespace: 'icons', screens: [page], items, textures: ['.'] }, root)
const compile = (source, resolveItem) => compileNamespace('t', { root: source }, { resolveItem }).json.root

test('附加包名称按编译目标解析，缺失时绝不猜注册顺序', () => {
    assert.throws(() => app().compile(), /sample:core.*config.items/)
    const original = new ItemRenderer(block)
    assert.equal(compile(original, () => 'textures/test').type, 'image')
    assert.equal(compile(original, () => -638713856).property_bag['#item_id_aux'], -638713856)
    assert.equal(compile(original.clone().setItem(0)).property_bag['#item_id_aux'], 0)
    assert.equal(compile(original.setItem('minecraft:chest')).property_bag['#item_id_aux'], 3538944)
    assert.throws(() => compile(original.setItem(block)), /sample:core/)
    assert.throws(() => app({ [block]: 2147483648 }).compile(), /idAux/)
    const out = JSON.stringify(app({ [block]: -638648320, [item]: 'textures/items/spark' }).compile().files)
    assert.equal(out.match(/"#item_id_aux":-638648320/g).length, 2)
    assert.equal(out.match(/textures\/items\/spark/g).length, 2)
    assert.equal(icon(block, 16).marker, icon(block, 16).marker)
    assert.equal(icon('textures/items/test').texture.path, 'textures/items/test')
    const row = JSON.stringify(compile(new Text(`A${icon('minecraft:chest')} B${icon(3801088, 16)}`)))
    assert.match(row, /"#item_id_aux":3538944/)
    assert.match(row, /"#item_id_aux":3801088/)
})

test('网易两种布局共用按名称查询的绑定，重复行内图标只查一次', () => {
    const pocket = defineUI({ id: page.id, page: () => new Page().add(new Text(`产出${icon('other:gear')}`), new ItemRenderer(item)) })
    const { json, python, issues } = compileNeteaseScreen(page, { pocket })
    assert.deepEqual(issues.filter(i => i.level === 'error'), [])
    assert.equal(python.match(/return self\._cui_item\(/g).length, 3)
    assert.match(python, /GetItemBasicInfo\(name, 0, False\)/)
    assert.match(python, /self\._cui_item\("other:gear"\)/)
    assert.equal(JSON.stringify(json).match(/"renderer":"inventory_item_renderer"/g).length, 6)
    assert.doesNotMatch(JSON.stringify(json), /form_buttons/)
})

test('立方体面无缝拼接，材质去重，透明面和缺图报错', t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cui-icons-'))
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
    function write(name, color) {
        fs.writeFileSync(path.join(dir, name + '.png'), encodePng(2, 2, Uint8Array.from(Array(4).fill(color).flat())))
    }
    write('top', [255,0,0,255])
    write('left', [0,255,0,255])
    write('right', [0,0,255,255])
    write('cutout', [0,0,255,0])
    const make = spec => app({ [block]: { block: spec }, [item]: 'right' }, dir).compile()
    const compiled = make({ top: 'top', left: 'left', right: 'right' })
    const [[key, png]] = compiled.glyphs
    assert.equal(compiled.glyphs.length, 1)
    assert.equal(JSON.stringify(compiled.files).split(key.slice(0, -4)).length, 3)
    const { width, height, data } = decodePng(png)
    const pixel = (x,y) => data.slice((y * width + x) * 4, (y * width + x + 1) * 4)
    assert.ok(pixel(32, 10)[0] && pixel(10, 32)[1] && pixel(54, 32)[2])
    // 64 × 64 的图标中，高度填满，轮廓宽 58。顶面中线占 29 像素，竖边占 35。
    assert.deepEqual([width, height], [64, 64])
    assert.deepEqual([pixel(32,28)[0],pixel(32,29)[0]], [255,0])
    const walls = new Set()
    for (let x = 0; x < width; x++) {
        const alpha = Array.from({length: height}, (_, y) => pixel(x, y)[3])
        if (x < 3 || x >= width - 3) {
            assert.ok(alpha.every(a => a === 0))
            continue
        }
        const side = x < width / 2 ? 1 : 2
        walls.add(alpha.filter((_,y) => pixel(x,y)[side] > 0).length)
        const inset = Math.floor(Math.abs(x + 0.5 - width / 2) / 2 + 0.5)
        assert.equal(alpha.indexOf(255), inset)
        assert.equal(alpha.lastIndexOf(255), height - 1 - inset)
        assert.equal(alpha.filter(a => a === 255).length, height - inset * 2)
    }
    assert.ok([...walls].every(n => n === 35 || n === 36))
    assert.deepEqual(make('top').glyphs, make({ top: 'top', left: 'top', right: 'top' }).glyphs)
    assert.throws(() => make('cutout'), /透明像素/)
    assert.throws(() => make('../top'), /相对于资源包/)
    assert.throws(() => make('missing'), /missing.png/)
})

test('RGB 和灰度 PNG 的 tRNS 透明色也要识别', () => {
    // 两张 2 × 1 的 PNG，左边的像素分别使用灰度和 RGB 透明色。
    for (const png of [
        'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAAAAADRSSBWAAAAAnRSTlMAgJsrThgAAAALSURBVHicY2j4DwACAgGAblaLEwAAAABJRU5ErkJggg==',
        'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAABnRSTlMAgABAACCUtBoLAAAAD0lEQVR4nGNocFBgYGAAAATHAOEp77F7AAAAAElFTkSuQmCC',
    ]) {
        const { data } = decodePng(Buffer.from(png, 'base64'))
        assert.deepEqual([data[3], data[7]], [0, 255])
    }
})

test('配方示例在独立控件和文字中复用同一组物品', async () => {
    const { default: config, recipe } = await import('../examples/item_icons/cui.config.mjs')
    const result = CuiApp.fromConfig(config, 'examples/item_icons').compile()
    assert.deepEqual(result.issues, [])
    const cubes = result.glyphs.filter(([file]) => file.startsWith('textures/bedrock_cui/block_'))
    assert.equal(cubes.length, 2)
    for (const [file] of cubes) assert.equal(JSON.stringify(result.files).split(file.slice(0, -4)).length, 3)
    const net = compileNeteaseScreen(recipe)
    assert.equal(net.python.match(/return self\._cui_item\(/g).length, 4)
    assert.equal(JSON.stringify(net.json).match(/"renderer":"inventory_item_renderer"/g).length, 8)
})

test('同一个图标切换静态来源时清除旧字段，非法编号不会破坏当前外观', () => {
    const cell = new ItemRenderer('minecraft:chest')
    cell.setItem('textures/items/apple')
    assert.equal(compile(cell).texture, 'textures/items/apple')
    cell.setItem(-2147483648)
    assert.equal(compile(cell).property_bag['#item_id_aux'], -2147483648)
    for (const bad of [-2147483649, NaN, null, {}]) assert.throws(() => cell.setItem(bad), /idAux/)
    assert.equal(compile(cell).property_bag['#item_id_aux'], -2147483648)
})
