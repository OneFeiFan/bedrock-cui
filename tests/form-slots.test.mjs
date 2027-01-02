import test from 'node:test'
import assert from 'node:assert/strict'
import { signal, defineUI, Item, ItemCell, local, Page } from 'bedrock-cui'
import { _setScreenRuntime } from '../dist/core/screen.js'
import { finalize } from '../dist/core/element.js'
import { walk } from '../dist/core/node.js'
import { runScreenInBrowser } from 'bedrock-cui/web'
import { ScreenRuntime } from 'bedrock-cui/runtime/core'
import { CuiApp } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'
import config, { tray } from '../examples/form_slots/cui.config.mjs'
import { openTray } from '../examples/form_slots/bedrock.mjs'
import { tapSlot } from '../examples/form_slots/transfer.mjs'

test('两端共用槽号、原版格底、按下和选中外观，禁用格保留数量', () => {
    const app = CuiApp.fromConfig(config, 'examples/form_slots')
    const bed = app.compile()
    const net = compileNeteaseScreen(tray)
    assert.deepEqual(bed.issues, [])
    assert.deepEqual(net.issues, [])
    assert.deepEqual(app.compileNetease().ui['ui/tray.json'], net.json)
    const buttons = bed.screens[tray.id].buttons.filter(b => b.method === 'tap')
    assert.deepEqual(buttons.map(b => b.args), [[0], [1], [2], [3]])
    for (const [i] of buttons.entries())
        assert.ok(net.python.includes(`self.OnAction('tap', json.loads("[${i}]"))`))
    for (const file of [bed.files['ui/tray.json'], net.json]) {
        const json = JSON.stringify(file)
        assert.ok(json.includes('textures/ui/cell_image'))
        assert.ok(json.includes('textures/ui/highlight_slot'))
        assert.ok(json.includes('"enabled":false'))
        assert.doesNotMatch(json, /netease_ui_container|common.container_item/)
    }
    const nodes = []
    walk(finalize(tray.build().root), n => { if (n.type === 'button') nodes.push(n) })
    assert.equal(nodes.filter(n => n.props.enabled === false).length, 2)
    const first = nodes.find(n => n.slots.hover.some(c => c.props.alpha === 0.24))
    assert.ok(first.slots.pressed.some(c => c.props.alpha === 0.38))
    assert.equal(first.slots.default.length, 1)
    const ui = defineUI({ id:'cui_ui:local_slot', props:{ item:{type:Item} }, page({ item }) {
        const selected = local(false)
        return new Page().add(new ItemCell(item).setSlotStyle().setSlotStyle(selected.value).onClick(selected.toggle))
    } })
    assert.deepEqual(ui.build().manifest.buttons, [])
    assert.deepEqual(compileNeteaseScreen(ui).issues, [])
})

test('离线预览复用同一页面，点击空位后图标和数量一起移到目标', async t => {
    const { default: preview } = await import('../examples/form_slots/preview/cui.config.mjs')
    const [screen] = preview.screens
    assert.equal(screen.options.page, tray.options.page)
    const { manifest } = screen.build()
    const buttons = signal([]), icons = signal([])
    const runner = runScreenInBrowser(screen, { manifest, title:signal(''), formButtons:buttons,
        formButtonIcons:icons, log() {} })
    t.after(() => runner.stop())
    for (const n of [0, 1]) {
        await new Promise(resolve => setImmediate(resolve))
        assert.ok(runner.click(manifest.buttons.find(b => b.args[0] === n).index))
    }
    await new Promise(resolve => setImmediate(resolve))
    const [a,b] = manifest.data.find(d => d.name === 'cells').slots
    assert.equal(icons.value[a.index], '')
    assert.equal(icons.value[b.index], 'textures/items/diamond')
    assert.equal(buttons.value[b.index], b.tag + '3')
})

test('国际版模拟实际点击并重新显示，选择和取消不扣物品，确认后可取回', async t => {
    const shown = []
    const runtime = new ScreenRuntime({
        show: (_, form) => new Promise(resolve => shown.push({form, resolve})),
        close() {}, lockCamera() {},
    })
    _setScreenRuntime(runtime)
    t.after(() => _setScreenRuntime(undefined))
    const { manifest } = tray.build()
    runtime.register({ [tray.id]: manifest })
    const player = { id: 'one' }
    openTray(player)
    const tick = () => new Promise(resolve => setImmediate(resolve))
    await tick()
    const click = async i => {
        const selection = manifest.buttons.find(b => b.method === 'tap' && b.args[0] === i).index
        const before = shown.length
        shown.at(-1).resolve({canceled:false, selection})
        await tick()
        assert.equal(shown.length, before + 1)
    }
    const read = (name, i=0) => {
        const slot = manifest.data.find(d => d.name === name).slots[i]
        const b = shown.at(-1).form.buttons[slot.index]
        return [b.text.slice(slot.tag.length), b.icon]
    }
    const item = read('cells')
    assert.deepEqual(item, ['3', 'textures/items/diamond'])
    await click(1)
    assert.match(read('hint')[0], /空槽/)
    await click(0)
    assert.equal(read('selected')[0], '0')
    assert.deepEqual(read('cells'), item)
    await click(0)
    assert.equal(read('selected')[0], '-1')
    assert.deepEqual(read('cells'), item)
    await click(0)
    await click(1)
    assert.deepEqual(read('cells', 1), item)
    assert.equal(read('cells')[0], '')
    await click(1)
    await click(0)
    assert.deepEqual(read('cells'), item)
    assert.equal(read('cells', 1)[0], '')
    runtime.close(tray, player)
    await tick()
    openTray(player)
    await tick()
    await click(0)
    assert.equal(read('selected')[0], '0', '重开后首次点击只处理一次')
    assert.equal(tray._listeners('tap').length, 0, '不会在公共页面累积玩家监听')
    runtime.close(tray, player)
    const snapshot = {cells:['a','b',null,'c'], selected:0}
    for (const i of [1, 3, -1, 4, '1']) assert.deepEqual(Object.keys(tapSlot(snapshot, i)), ['hint'])
    assert.deepEqual(snapshot.cells, ['a','b',null,'c'])
})
