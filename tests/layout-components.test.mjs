import test from 'node:test'
import assert from 'node:assert/strict'
import { Align, Anchor, Button, Column, Grid, ItemRenderer, Justify, Label, Page, Panel, Row, Size, defineUI } from 'bedrock-cui'
import { compileNamespace } from '../dist/mc/compile.js'
import { finalize } from '../dist/core/element.js'
import { findBox, layout } from '../dist/layout/engine.js'
import { CuiApp } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'
import config, { gallery } from '../examples/layout_gallery/cui.config.mjs'

const panel = name => new Panel().setName(name)
const view = (root, viewport = [100, 60], data) => layout(finalize(root), { viewport, data })
function rect(boxes, name) {
    const { x, y, w, h } = findBox(boxes, name).rect
    return [x, y, w, h].map(v => Math.round(v * 100) / 100)
}

test('Grid 根据跨度补行，窗口变宽时保持内边距和两种间距', () => {
    const grid = new Grid(3).setSize(Size.full()).setGap(4, 2).setPadding(2)
        .add(panel('big').setGridSpan(2, 2), panel('top'), panel('bottom'))
    assert.deepEqual(grid.dims, [3, 2])
    const small = view(grid, [126, 66])
    assert.deepEqual(rect(small, 'big'), [2, 2, 80, 62])
    assert.deepEqual(rect(small, 'top'), [86, 2, 38, 30])
    assert.deepEqual(rect(small, 'bottom'), [86, 34, 38, 30])
    const wide = view(grid, [186, 106])
    assert.deepEqual(rect(wide, 'big'), [2, 2, 120, 102])
    assert.deepEqual(rect(wide, 'bottom'), [126, 54, 58, 50])
    assert.deepEqual(finalize(grid.clone()), finalize(grid))
    assert.deepEqual(grid.children[0].gridSpan, [2, 2])
})

test('Grid 先留手动位置，自动排布跳过连续的跨行区域，不改变原有顺序', () => {
    const grid = new Grid(3).setSize(90, 60).setAnchor(Anchor.TOP_LEFT).add(
        panel('auto'), panel('fixed').setGridPos(0, 0).setGridSpan(2, 2),
        panel('right').setGridPos(2, 0).setGridSpan(1, 2), panel('next').setGridSpan(2))
    assert.deepEqual(grid.dims, [3, 3])
    const boxes = view(grid)
    assert.deepEqual(rect(boxes, 'auto'), [0, 40, 30, 20])
    assert.deepEqual(rect(boxes, 'next'), [30, 40, 60, 20])
    assert.deepEqual(rect(boxes, 'fixed'), [0, 0, 60, 40])
    assert.deepEqual(grid.children.map(c => c.name), ['auto', 'fixed', 'right', 'next'])
    assert.throws(() => finalize(grid.clone().setDims(3, 2)), /行数不足/)
    assert.throws(() => finalize(grid.clone().add(panel('dupe').setGridPos(1, 1))), /dupe.*重叠/)
    assert.throws(() => finalize(new Grid(2).add(panel('bad').setGridSpan(3))), /bad.*跨格/)
    assert.throws(() => finalize(new Grid(2).add(panel('bad').setGridPos(-1, 0))), /位置越界/)
    assert.throws(() => new Grid(0), /正整数/)
    assert.throws(() => new Grid(2, 1).setGap(1, -1), /间距/)
})

test('Grid 指定行列数时保留原生 grid 和集合模板', () => {
    const grid = new Grid(2, 3).setRaw('collection_name', 'items').setRaw('grid_item_template', 'demo.slot')
    const [node] = finalize(grid)
    assert.equal(node.type, 'grid')
    assert.deepEqual(node.props.dims, [2, 3])
    assert.equal(node.props.raw.grid_item_template, 'demo.slot')
    assert.throws(() => finalize(grid.setGap(1)), /原生集合网格/)
})

test('Row 换行时扣除内边距，逐行对齐，改变宽度后重新算出高度', () => {
    const row = new Row().setName('tags').setAnchor(Anchor.TOP_LEFT).setWidth(60).setPadding(2)
        .set({ wrap: true, gap: 3, lineGap: 5, align: Align.START })
        .add(panel('a').setSize(26, 15), panel('b').setSize(27, 10).setAlignSelf(Align.END), panel('c').setSize(25, 10))
    let boxes = view(new Column().setSize(Size.full()).setGap(1).add(row, panel('after').setHeight(10)))
    assert.deepEqual(rect(boxes, 'tags'), [0, 0, 60, 34])
    assert.deepEqual(rect(boxes, 'b'), [31, 7, 27, 10])
    assert.deepEqual(rect(boxes, 'c'), [2, 22, 25, 10])
    assert.deepEqual(rect(boxes, 'after'), [0, 35, 100, 10])
    boxes = view(row.setWidth(100))
    assert.deepEqual(rect(boxes, 'tags'), [0, 0, 100, 19])
    assert.deepEqual(rect(boxes, 'c'), [61, 2, 25, 10])
    assert.deepEqual(row.props.size, [100, 'default'])
})

test('Row 支持静态字宽与像素上下限，构建时拒绝不确定的尺寸', () => {
    const tags = () => new Row().setWidth(30).setWrap().setGap(2)
    const row = tags().add(new Label('甲'), panel('two').setSize(10, 12).setMinSize(24, 10))
    assert.equal(rect(view(row), 'line1')[3], 12)
    assert.throws(() => finalize(new Row().setWrap()), /像素宽度/)
    assert.throws(() => finalize(tags().add(panel('x').setSize(Size.full()))), /换行项/)
    assert.throws(() => finalize(tags().add(panel('x').setSize(10, 10).setGrow())), /setGrow/)
    assert.throws(() => finalize(tags().add(panel('x').setSize(31, 10))), /超过可用行宽/)
    assert.throws(() => finalize(tags().add(new Label('key').setLocalize(true))), /静态文字/)
})

test('Row 与 Column 可以均分空白、单独对齐，有伸展项则优先分给它', () => {
    const row = new Row().setSize(Size.full()).add(panel('a').setSize(20, 10), panel('b').setSize(20, 10))
    for (const [justify, left, right] of [[Justify.SPACE_EVENLY, 20, 60], [Justify.SPACE_AROUND, 15, 65]]) {
        const boxes = view(row.set({ justify }))
        assert.equal(rect(boxes, 'a')[0], left)
        assert.equal(rect(boxes, 'b')[0], right)
    }
    row.children[0].setGrow()
    assert.deepEqual(rect(view(row), 'a'), [0, 0, 80, 10])
    const column = new Column().setAlign(Align.CENTER).add(panel('only').setSize(30, 10).setAlignSelf(Align.END))
    assert.deepEqual(rect(view(column), 'only'), [70, 0, 30, 10])
})

test('ItemRenderer 独立显示，数字属性在两端编译为对应的 idAux 绑定', () => {
    const icon = new ItemRenderer('minecraft:grass_block').setName('icon')
    assert.equal(findBox(view(icon), 'icon').itemIdAux, 131072)
    assert.equal(findBox(view(icon.clone().setItem(-12910592)), 'icon').itemIdAux, -12910592)
    for (const bad of ['no_namespace', 'demo:', 'demo:x/../y', 1.25, 2147483648, -2147483649]) {
        assert.throws(() => new ItemRenderer(bad), /idAux/)
    }
    const screen = defineUI({
        id: 'cui_ui:display',
        props: { block: { type: Number, default: 3801088 } },
        actions: ['pick'],
        page: ({ block, pick }) => new Page().add(new Row().setWidth(45).setWrap().setGap(3).add(
            new Button().setSize(40, 20).setVisible(false).onClick(pick, 0),
            new Button().setSize(40, 20).onClick(pick, 1).add(new ItemRenderer(block)))),
    })
    const b = new CuiApp('demo').addScreen(screen).compile()
    const n = compileNeteaseScreen(screen)
    assert.deepEqual([...b.issues, ...n.issues], [])
    assert.deepEqual(b.screens[screen.id].buttons.map(b => b.args), [[0], [1]])
    assert.match(n.python, /BF_BindInt, '#display_prop_idAux_single_block'/)
    assert.match(n.python, /_cui_prop\('block', None, 'idAux'\)/)
    for (const json of [b.files['ui/demo.json'], n.json]) {
        const text = JSON.stringify(json)
        assert.match(text, /"renderer":"inventory_item_renderer"/)
        assert.match(text, /"target_property_name":"#item_id_aux"/)
    }
    const { root, manifest } = screen.build()
    const prop = manifest.data[0].slots[0]
    const boxes = view(root, [100, 80], (_, __, scope) => {
        const index = scope.collection?.index
        return index === prop.index ? prop.tag + '3538944' : manifest.buttons.find(b => b.index === index)?.tag ?? ''
    })
    assert.equal(findBox(boxes, 'value').itemIdAux, 3538944)
})

test('方块图鉴不依赖机器或容器，两端的卡片和动作顺序一致', () => {
    const app = CuiApp.fromConfig(config)
    const b = app.compile()
    const n = compileNeteaseScreen(gallery)
    assert.deepEqual([...b.issues, ...n.issues], [])
    const names = ['crafting_table', 'furnace', 'chest', 'stonecutter_block', 'grass_block']
    const { buttons } = b.screens[gallery.id]
    assert.deepEqual(buttons.map(button => button.args), names.map(name => ['minecraft:' + name]))
    for (const name of names) assert.ok(n.python.includes('minecraft:' + name))
    for (const json of [b.files['ui/demo.json'], n.json]) {
        const text = JSON.stringify(json)
        for (const id of [3801088, 3997696, 3538944, -12910592, 131072]) assert.ok(text.includes('"#item_id_aux":' + id))
    }
    const boxes = view(gallery.build().root, [204, 158], (_, __, scope) => buttons[scope.collection?.index]?.tag ?? '')
    assert.deepEqual(rect(boxes, 'card0'), [10, 26, 121, 40])
    assert.deepEqual(rect(boxes, 'card4'), [136, 71, 58, 40])
    assert.deepEqual(rect(boxes, 'line1'), [10, 134, 184, 14])
})

test('Row 指定总高度不足时沿用 flex-overflow 报警', () => {
    const tags = new Row().setWrap().setSize(40, 20).setGap(4).add(panel('a').setSize(32, 10), panel('b').setSize(32, 10))
    const { issues } = compileNamespace('demo', { tags })
    assert.equal(issues.filter(i => i.rule === 'flex-overflow').length, 1)
})
