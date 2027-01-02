import test from 'node:test'
import assert from 'node:assert/strict'
import { Item, ItemCell, ItemRenderer, Label, Page, Text, Texture, defineUI, icon, signal } from 'bedrock-cui'
import { finalize } from '../dist/core/element.js'
import { layout } from '../dist/layout/engine.js'
import { CuiApp } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'
import { runScreenInBrowser } from 'bedrock-cui/web'
import { ScreenRuntime } from '../dist/runtime/screenRuntime.js'
import config, { switcher } from '../examples/dynamic_icons/cui.config.mjs'

const tick = () => new Promise(resolve => setImmediate(resolve))

// 用预览和表单相同的集合数据计算布局，检查可见控件，避免只检查清单。
function visible(nodes, buttons, icons) {
    const result = []
    const visit = box => {
        if (box.node.type === 'item_renderer') result.push([box.rect.w, box.itemIdAux])
        if (box.node.type === 'image' && box.texture !== Texture.SOLID.path) result.push([box.rect.w, box.texture])
        box.children.forEach(visit)
    }
    layout(nodes, {
        viewport: [320, 180],
        data(name, _, scope) {
            const i = scope.collection?.index
            return (name === '#form_button_texture' ? icons : buttons)[i] ?? ''
        },
    }).forEach(visit)
    return result.sort(([a], [b]) => a - b)
}

test('国际版切换示例在主图、行内、物品格复用数据，回到起点不残留旧图', async t => {
    const result = CuiApp.fromConfig(config, 'examples/dynamic_icons').compile()
    assert.deepEqual(result.issues, [])
    const manifest = result.screens[switcher.id]
    const cube = manifest.items['demo:core']
    assert.ok(result.glyphs.some(([key]) => key === cube + '.png'))
    assert.doesNotMatch(JSON.stringify(result.files), /demo:core|textures\/demo\/spark/)
    const { root } = switcher.build()
    const nodes = finalize(root)
    const { index, tag, native } = manifest.data[0].slots[0]
    assert.equal(manifest.data.length, 1)
    assert.deepEqual([index, native.index, ...manifest.buttons.map(b => b.index)], [0, 1, 2, 3])
    const formButtons = signal([]), formButtonIcons = signal([])
    const runner = runScreenInBrowser(switcher, {
        manifest, title: signal(''), formButtons, formButtonIcons, log() {},
    })
    t.after(() => runner.stop())
    assert.deepEqual(switcher.previewForm(manifest), { buttons: formButtons.value, icons: formButtonIcons.value })
    const check = (source, count) => {
        const buttons = formButtons.value, icons = formButtonIcons.value
        assert.equal(buttons[index], count ? tag + count : '')
        assert.equal(buttons[native.index], native.tag + (typeof source === 'number' ? source : 0))
        assert.equal(icons[index], typeof source === 'string' ? source : '')
        // 空位保留格底和按钮，三处物品外观必须同时消失。
        const expected = [
            [26, 'textures/ui/cell_image'],
            [110, 'textures/ui/button_borderless_light'],
            [210, 'textures/ui/dialog_background_opaque'],
        ]
        if (source) for (const side of [16, 24, 48]) expected.push([side, source])
        assert.deepEqual(visible(nodes, buttons, icons), expected.sort(([a], [b]) => a - b))
    }
    check(cube, '3')
    for (const [button, source, count] of [
        [0, 'textures/demo/spark', '8'], [1, 3538944, '1'], [0, 'textures/demo/chip', '2'], [1, null], [0, cube, '3'],
    ]) {
        assert.equal(runner.click(manifest.buttons[button].index), true)
        await tick()
        check(source, count)
    }
})

const shared = defineUI({
    id: 'cui_ui:changing',
    props: { part: {type: Item}, parts: {type: Array, of: Item, max: 2}, aux: {type: Number, default: 3801088} },
    actions: ['pick'],
    page: ({part, parts, aux, pick}) => new Page().setSize(240, 120).add(
        new ItemRenderer(part).setRect(0, 0, 36, 36),
        new Label(part).setRect(42, 12, 48, 10),
        new Text(`合成 ${icon(part)} ${icon(parts[1], 16)} ${icon(aux)}`, 172).setRect(0, 46, 172, 16),
        ...parts.map((x, i) => new ItemCell(x, 22).setRect(30 * i, 74, 22, 22).onClick(pick, i)),
    ),
})

test('同一实例更新 props，缺失外观保留数量并提示，列表空位及有符号编号不会错位', async t => {
    const warn = t.mock.method(console, 'warn', () => {})
    const app = CuiApp.fromConfig({namespace: 'dynamic', screens: [shared],
        items: {'addon:native': -638713856, 'addon:chip': 'textures/demo/chip'} })
    const { screens, issues } = app.compile()
    assert.deepEqual(issues, [])
    const m = screens[shared.id]
    const [part, parts, aux] = m.data
    assert.equal(aux.slots[0].native, undefined)
    assert.deepEqual(m.buttons.map(b => b.args), [[0], [1]])
    const shown = [], player = {id: 'A'}
    const rt = new ScreenRuntime({
        show(_, spec) { return new Promise(resolve => shown.push({ spec, resolve })) },
        close() { shown.at(-1).resolve({canceled: true}) },
    })
    rt.register(screens)
    t.after(() => rt.close(shared, player))
    const check = (s, value, texture, id) => {
        const buttons = shown.at(-1).spec.buttons
        assert.equal(buttons[s.index].text, value == null ? '' : s.tag + value)
        assert.equal(buttons[s.index].icon, texture)
        assert.equal(buttons[s.native.index].text, s.native.tag + id)
    }
    rt.open(shared, player, {part: 'addon:chip', parts: [null, {text: '7', icon: 'addon:native'}]})
    check(part.slots[0], '', 'textures/demo/chip', 0)
    check(parts.slots[0], null, undefined, 0)
    check(parts.slots[1], '7', undefined, -638713856)
    rt.open(shared, player, {part: {text: '9', icon: 'addon:missing'}, parts: [-12910592]})
    await tick()
    check(part.slots[0], '9', undefined, 0)
    check(parts.slots[0], '', undefined, -12910592)
    check(parts.slots[1], null, undefined, 0)
    rt.open(shared, player, {part: {icon: 'addon:missing'}})
    await tick()
    assert.equal(warn.mock.callCount(), 1)
    assert.match(warn.mock.calls[0].arguments[0], /changing.*part.*addon:missing/)
    rt.open(shared, player, {part: 'minecraft:chest'})
    await tick()
    check(part.slots[0], '', undefined, 3538944)
})

test('同页多次编译，行内图标重新登记网易绑定，数字独立走原生通道', () => {
    const first = compileNeteaseScreen(shared)
    shared.build()
    const second = compileNeteaseScreen(shared)
    assert.deepEqual(first, second)
    assert.deepEqual(first.issues, [])
    assert.doesNotMatch(JSON.stringify(first.json), /form_buttons/)
    assert.match(first.python, /GetItemBasicInfo\(name, 0, False\)/)
    assert.equal(first.python.match(/def _prop_itemId_1_parts\(/g).length, 1)
    assert.match(first.python, /BF_BindInt, '#changing_prop_idAux_single_aux'/)
    const old = new ItemRenderer('minecraft:chest')
    assert.equal(finalize(old.setItem('textures/items/apple'))[0].props.texture, 'textures/items/apple')
    assert.equal(finalize(old.setItem(Texture.SOLID).setItem(3801088))[0].props.texture, undefined)
})

test('初始空物品可在首次点击后变为图标，纯数字和贴图固定写法不增加表单槽', async t => {
    const screen = defineUI({
        id: 'cui_ui:empty',
        props: { aux: { type: Number, default: 3538944 }, other: { type: Item, default: null } },
        state: () => ({ material: null }),
        methods: { load() { this.material = { icon: 'demo:spark', text: '2' } } },
        page: ({ material, aux, other, load }) => new Page().add(
            new ItemCell(material, 26).onClick(load),
            new ItemRenderer(aux), new ItemRenderer('textures/demo/spark'), new Label(other).setSize(40, 10),
        ),
    })
    const result = CuiApp.fromConfig({ ...config, screens: [screen] }, 'examples/dynamic_icons').compile()
    const m = result.screens[screen.id], buttons = signal([]), icons = signal([])
    const runner = runScreenInBrowser(screen, { manifest: m, title: signal(''), formButtons: buttons, formButtonIcons: icons, log() {} })
    t.after(() => runner.stop())
    assert.deepEqual(buttons.value, ['', '@p1|3538944', '', '@p3|0', '@b4|'])
    assert.equal(runner.click(m.buttons[0].index), true)
    await tick()
    assert.equal(icons.value[0], 'textures/demo/spark')
    assert.equal(buttons.value[0], '@p0|2')
})
