import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defineUI, local, Button, Color, Draggable, Image, ItemRenderer, Label, Panel, Scroll, Texture, Toggle } from 'bedrock-cui'
import { CollectionItem } from 'bedrock-cui/internal'
import { PropRef } from '../dist/core/expr.js'
import { findBox } from '../dist/layout/engine.js'
import { mountPreview } from '../dist/web/index.js'

// A small event-capable DOM, exercising mountPreview itself rather than duplicating its gesture logic.
// Pointer capture delivery is simulated; native browser routing remains a separate integration check.
class FakeTarget {
    listeners = new Map()
    addEventListener(type, listener) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set())
        this.listeners.get(type).add(listener)
    }
    removeEventListener(type, listener) { this.listeners.get(type)?.delete(listener) }
    dispatchEvent(event) {
        event.target = this
        for (const listener of [...(this.listeners.get(event.type) ?? [])]) {
            if (typeof listener === 'function') listener.call(this, event)
            else listener.handleEvent(event)
        }
        return !event.defaultPrevented
    }
}
class FakeElement extends FakeTarget {
    style = {}
    dataset = {}
    children = []
    captures = new Set()
    parentElement
    nodeType = 1
    appendChild(child) { child.parentElement = this; this.children.push(child); return child }
    replaceChildren(...children) {
        for (const child of this.children) child.parentElement = undefined
        this.children = children
        for (const child of children) child.parentElement = this
    }
    contains(node) { return node === this || this.children.some((child) => child.contains(node)) }
    remove() {
        if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((child) => child !== this)
        this.parentElement = undefined
    }
    getBoundingClientRect() { return { left: 20, top: 30, width: parseFloat(this.style.width), height: parseFloat(this.style.height) } }
    setPointerCapture(id) { this.captures.add(id) }
    hasPointerCapture(id) { return this.captures.has(id) }
    releasePointerCapture(id) {
        if (this.captures.delete(id)) this.dispatchEvent(event('lostpointercapture', { pointerId: id }))
    }
}
class FakeWindow extends FakeTarget { devicePixelRatio = 1 }
const event = (type, fields = {}) => ({
    type, clientX: 20, clientY: 30, button: 0, pointerId: 1, pointerType: 'mouse', isTrusted: false, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true }, ...fields,
})
const globalNames = ['window', 'document', 'Node', 'PointerEvent', 'requestAnimationFrame', 'cancelAnimationFrame']
const at = (element, name, width, height, x = 0, y = 0) => element.set({ name, size: [width, height], anchor: 'top_left', offset: [x, y] })
function setup(t, root, options = {}) {
    const original = new Map(globalNames.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]))
    const window = new FakeWindow()
    Object.assign(globalThis, {
        window, document: { createElement: () => new FakeElement() }, Node: FakeElement, PointerEvent: class {},
        requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
    })
    const host = new FakeElement()
    const preview = mountPreview(host, { root, viewport: [200, 120], scale: 2, ...options })
    const screen = host.children[0]
    const send = (type, x, y, fields = {}) => screen.dispatchEvent(event(type, { clientX: 20 + x * 2, clientY: 30 + y * 2, ...fields }))
    const box = (name = 'drag') => findBox(preview.boxes(), name)
    t.after(() => {
        preview.dispose()
        for (const [name, descriptor] of original) {
            if (descriptor) Object.defineProperty(globalThis, name, descriptor)
            else delete globalThis[name]
        }
    })
    return { preview, screen, host, window, send, box, offset: () => box().drag.offset }
}
const rootWith = (...children) => at(new Panel(), 'root', 200, 120).add(...children)
const drag = (width = 80, height = 60) => at(new Draggable(), 'drag', width, height)

test('表单重显切换焦点控件，鼠标停留仍高亮，离开后不会恢复', t => {
    const ui = defineUI({
        id:'cui_ui:hover_restore', actions:['pick'],
        page: d => {
            const slot = at(new Button().onClick(d.pick), 'slot', 28, 28)
            slot.hover.add(new Image(Texture.SOLID).setName('focusedFill'))
            return rootWith(slot)
        },
    })
    const {root,manifest} = ui.build()
    const {index,tag,focusTag} = manifest.buttons.find(b=>b.method==='pick')
    const frames = []
    const {preview, send, box} = setup(t, root, {
        onFormButton(i) {
            assert.equal(i,index)
            preview.formButtons.value = Object.assign([], {[index]:focusTag})
        },
    })
    globalThis.requestAnimationFrame = f => frames.push(f)
    const point = type => send(type,14,14,{pointerType:'mouse'})
    for (const leave of [false,true]) {
        preview.formButtons.value=Object.assign([], {[index]:tag})
        point('pointermove')
        assert.ok(box('focusedFill'))
        point('pointerdown')
        point('pointerup')
        if (leave) point('pointerleave')
        frames.splice(0).forEach(f=>f(1))
        assert.equal(Boolean(box('focusedFill')), !leave)
    }
})

test('web preview: built-in solid texture renders tinted pixels without a caller-supplied asset', (t) => {
    const solid=at(new Image(Texture.SOLID).setColor(Color.hex('#123456')).setAlpha(0.5),'solid',80,20)
    const unknown=at(new Image('textures/missing'),'missing',20,20,100,0)
    const {screen,preview}=setup(t,rootWith(solid,unknown))
    let rendered=screen.children.find(child=>child.style.backgroundColor)
    assert.equal(rendered.style.backgroundColor,'rgb(18,52,86)')
    assert.equal(rendered.style.opacity,'0.5')
    assert.equal(rendered.dataset.missing,undefined)
    assert.equal(screen.children.filter(child=>child.dataset.missing==='1').length,1,'ordinary unknown textures retain their diagnostic pattern')
    solid.setColor(Color.hex('#abcdef'));preview.formText.value='redraw'
    rendered=screen.children.find(child=>child.style.backgroundColor)
    assert.equal(rendered.style.backgroundColor,'rgb(171,205,239)')
})

test('web preview: explicitly supplied solid texture assets still take precedence', (t) => {
    const {screen}=setup(t,rootWith(at(new Image(Texture.SOLID),'solid',80,20)),{textures:{[Texture.SOLID.path]:{url:'custom-solid.png',size:[2,2]}}})
    assert.ok(screen.children.some(child=>child.style.backgroundImage?.includes('custom-solid.png')))
})

test('web drag: logical threshold, scaled deltas, touch capture outside the viewport, and no form action', (t) => {
    let actions = 0
    const { screen, send, offset } = setup(t, rootWith(drag()), { onFormButton: () => actions++ })
    send('pointerdown', 10, 10, { pointerType: 'touch' })
    assert.equal(screen.hasPointerCapture(1), true)
    send('pointermove', 12, 10, { pointerType: 'touch' })
    assert.deepEqual(offset(), [0, 0])
    send('pointermove', 13, 10, { pointerType: 'touch' })
    assert.deepEqual(offset(), [3, 0])
    send('pointerleave', 13, 10, { pointerType: 'touch' })
    send('pointermove', 250, 180, { pointerType: 'touch' })
    assert.deepEqual(offset(), [240, 170])
    send('pointerup', 250, 180, { pointerType: 'touch' })
    assert.equal(screen.hasPointerCapture(1), false)
    assert.equal(actions, 0)
    assert.equal(screen.children.find((child) => child.style.pointerEvents === 'auto').style.touchAction, 'none')
})

test('web drag: child form button consumes the gesture and stationary clicks fire once', (t) => {
    let presses = 0, forms = 0
    const button = at(new Button(), 'action', '100%', '100%').set({ onPress: () => presses++ })
    button.default.add(new Label('A'))
    const item = at(new CollectionItem('form_buttons', 0), 'item', 20, 20, 10, 10).add(button)
    const { send, offset } = setup(t, rootWith(drag().add(item)), { onFormButton: () => forms++ })
    send('pointerdown', 15, 15); send('pointerup', 15, 15)
    send('mousedown', 15, 15); send('mouseup', 15, 15) // Browser compatibility mouse events must not double-click.
    assert.equal(presses, 1); assert.equal(forms, 1)
    send('pointerdown', 15, 15); send('pointermove', 45, 40); send('pointerup', 45, 40)
    assert.deepEqual(offset(), [0, 0])
    assert.equal(presses, 1)
    send('pointerdown', 50, 40); send('pointermove', 65, 50); send('pointerup', 65, 50)
    assert.deepEqual(offset(), [15, 10])
    assert.equal(forms, 1)
})

test('web drag: pointer cancellation, capture loss and foreign pointer IDs cannot click or continue dragging', (t) => {
    let presses = 0
    const button = at(new Button(), 'action', 20, 20, 10, 10).set({ onPress: () => presses++ })
    const { send, offset, screen } = setup(t, rootWith(drag().add(button)))
    send('pointerdown', 15, 15); send('pointercancel', 15, 15); send('pointerup', 15, 15)
    assert.equal(presses, 0)
    send('pointerdown', 50, 40)
    send('pointermove', 80, 50, { pointerId: 2 })
    assert.deepEqual(offset(), [0, 0])
    send('pointermove', 60, 45)
    assert.deepEqual(offset(), [10, 5])
    screen.releasePointerCapture(1)
    send('pointermove', 80, 50); send('pointerup', 80, 50)
    assert.deepEqual(offset(), [10, 5])
    assert.equal(presses, 0)
})

test('web drag: axis and contained limits match layout; reversing at the limit responds immediately', (t) => {
    const d = drag(80, 60).setDragDirection('horizontal').setDragContained()
    const { send, offset, screen } = setup(t, rootWith(d))
    send('pointerdown', 10, 10); send('pointermove', 10, 80)
    assert.deepEqual(offset(), [0, 0])
    send('pointermove', 180, 80)
    assert.deepEqual(offset(), [120, 0])
    send('pointermove', 175, 80)
    assert.deepEqual(offset(), [115, 0])
    send('pointermove', -100, 80); send('pointerup', -100, 80)
    assert.deepEqual(offset(), [0, 0])
    assert.equal(screen.children.find((child) => child.style.pointerEvents === 'auto').style.touchAction, 'pan-y')
})

test('web drag: none and disabled controls never accumulate a drag offset', (t) => {
    const d = drag().setDragDirection('none')
    const { send, offset, preview, screen } = setup(t, rootWith(d))
    send('pointerdown', 10, 10); send('pointermove', 30, 30); send('pointerup', 30, 30)
    assert.deepEqual(offset(), [0, 0])
    d.setDragDirection('both').setEnabled(false)
    preview.formText.value = 'refresh'
    send('pointerdown', 10, 10); send('pointermove', 30, 30); send('pointerup', 30, 30)
    assert.deepEqual(offset(), [0, 0])
    assert.equal(screen.children.find((child) => child.style.pointerEvents === 'auto').style.touchAction, 'auto')
})

test('web drag: prop enabled follows its collection scope and changing formButton data cancels an active drag', (t) => {
    const canDrag = new PropRef('canDrag', 1, 'CAN:')
    const { send, preview, box, screen } = setup(t, rootWith(drag().setEnabled(canDrag.eq('yes'))))
    const current = () => box('drag/value') // PropRef transparently wraps the draggable in its collection item.
    preview.formButtons.value = ['CAN:yes', 'CAN:no']
    assert.equal(current().enabled, false)
    send('pointerdown', 10, 10); send('pointermove', 30, 20); send('pointerup', 30, 20)
    assert.deepEqual(current().drag.offset, [0, 0])
    preview.formButtons.value = ['CAN:no', 'CAN:yes']
    assert.equal(current().scope.collection.index, 1)
    assert.equal(current().enabled, true)
    send('pointerdown', 10, 10); send('pointermove', 30, 20)
    assert.deepEqual(current().drag.offset, [20, 10])
    preview.formButtons.value = ['CAN:yes', 'CAN:no']
    assert.equal(current().enabled, false)
    send('pointermove', 50, 40); send('pointerup', 50, 40)
    assert.deepEqual(current().drag.offset, [20, 10])
    assert.equal(screen.hasPointerCapture(1), false)
})

test('web drag: reflow preserves client offsets; resize cancels capture; resetDrags resets only client offsets', (t) => {
    const { send, offset, preview, screen } = setup(t, rootWith(drag()))
    send('pointerdown', 10, 10); send('pointermove', 30, 20); send('pointerup', 30, 20)
    preview.formText.value = 'new server data'
    assert.deepEqual(offset(), [20, 10])
    send('pointerdown', 30, 20); preview.resize(250, 150)
    assert.equal(screen.hasPointerCapture(1), false)
    send('pointermove', 80, 60); send('pointerup', 80, 60)
    assert.deepEqual(offset(), [20, 10])
    send('pointerdown', 30, 20); preview.resetDrags()
    assert.equal(screen.hasPointerCapture(1), false)
    assert.deepEqual(offset(), [0, 0])
    assert.equal(preview.formText.value, 'new server data')
    send('pointermove', 60, 60); send('pointerup', 60, 60)
    assert.deepEqual(offset(), [0, 0])
})

test('web drag: visible overlays block lower branches, empty panels do not, and inherited clips prevent input', (t) => {
    const d = drag()
    const empty = at(new Panel(), 'empty', 200, 120).setLayer(20)
    const overlay = at(new Image('overlay'), 'overlay', 80, 60).setLayer(30).setVisible(false)
    const clipped = at(new Panel(), 'clip', 30, 30).setClip().add(d)
    const { send, offset, preview } = setup(t, rootWith(clipped, empty, overlay))
    send('pointerdown', 40, 10); send('pointermove', 50, 10); send('pointerup', 50, 10)
    assert.deepEqual(offset(), [0, 0])
    send('pointerdown', 10, 10); send('pointermove', 15, 10); send('pointerup', 15, 10)
    assert.deepEqual(offset(), [5, 0])
    overlay.setVisible(true); preview.formText.value = 'overlay'
    send('pointerdown', 15, 10); send('pointermove', 25, 10); send('pointerup', 25, 10)
    assert.deepEqual(offset(), [5, 0])
})

test('web drag: child toggle remains clickable and child scroll consumes pointer and wheel input', (t) => {
    const toggle = at(new Toggle('test', 0), 'switch', 20, 20, 40, 0).setRadio(false)
    toggle.unchecked.add(new Label('off')); toggle.checked.add(new Label('on'))
    const scroll = at(new Scroll(), 'scroll', 30, 40).add(at(new Panel(), 'content', 20, 120))
    const { send, offset, box } = setup(t, rootWith(drag().add(toggle, scroll)))
    send('pointerdown', 45, 10); send('pointerup', 45, 10)
    assert.ok(box('switch').children.some((child) => child.lines?.includes('on')))
    send('pointerdown', 10, 10); send('pointermove', 20, 20); send('pointerup', 20, 20)
    assert.deepEqual(offset(), [0, 0])
    send('wheel', 10, 10, { deltaY: 1 })
    assert.equal(box('scroll').scroll.offset, 10)
    assert.deepEqual(offset(), [0, 0])
})

test('web drag: legacy synthetic mouse input works outside capture and dispose releases global listeners', (t) => {
    let presses = 0
    const button = at(new Button(), 'action', 20, 20, 10, 10).set({ onPress: () => presses++ })
    const { send, offset, window, preview, host, screen } = setup(t, rootWith(drag().add(button)))
    send('mousedown', 15, 15); send('mouseup', 15, 15)
    assert.equal(presses, 1)
    send('mousedown', 50, 40)
    window.dispatchEvent(event('mousemove', { clientX: 20 + 240 * 2, clientY: 30 + 160 * 2 }))
    window.dispatchEvent(event('mouseup', { clientX: 20 + 240 * 2, clientY: 30 + 160 * 2 }))
    assert.deepEqual(offset(), [190, 120])
    send('pointerdown', 195, 125)
    assert.equal(screen.hasPointerCapture(1), true)
    preview.dispose()
    assert.equal(screen.hasPointerCapture(1), false)
    assert.equal(host.children.length, 0)
    for (const name of ['mousemove', 'mouseup', 'blur', 'resize']) assert.equal(window.listeners.get(name)?.size, 0)
    send('pointerup', 205, 135)
    assert.equal(presses, 1)
})

test('检查控件按界面像素返回最上层可见子节点和祖先，不触发动作', t => {
    const button = new Button().setName('pick').setRect(5, 6, 30, 20)
    button.add(new Image(Texture.SOLID).setName('icon').setRect(2, 2, 8, 8))
    const { preview } = setup(t, rootWith(button))
    assert.deepEqual(preview.inspectAt(9, 10).map(b => b.node.name), ['icon', 'pick', 'root'])
    assert.deepEqual(preview.inspectAt(60, 60), [])
})

test('ItemRenderer 在预览里标明 idAux、允许点击父按钮，清空时移除占位图', t => {
    const icon = new ItemRenderer('minecraft:chest')
    let clicks = 0
    const { screen, preview, send } = setup(t, rootWith(at(new Button(), 'slot', 40, 40)
        .setOnPress(() => clicks++).add(icon)))
    const cube = () => screen.children.find(c => c.dataset.itemIdAux)
    assert.equal(cube().dataset.itemIdAux, '3538944')
    assert.equal(cube().style.pointerEvents, 'none')
    send('pointerdown', 20, 20)
    send('pointerup', 20, 20)
    assert.equal(clicks, 1)
    icon.setItem(0)
    preview.formText.value = 'refresh'
    assert.equal(cube(), undefined)
})

test('物品标识符使用配置中的预览图，未映射的名称保留占位', t => {
    const pane = rootWith(at(new ItemRenderer('sample:core'), 'named', 40, 40),
        at(new ItemRenderer('sample:other'), 'other', 40, 40))
    const { screen } = setup(t, pane, { textures: { 'sample:core': { url: '/core.png', size: [64,64] } } })
    assert.ok(screen.children.some(c => c.style.backgroundImage?.includes('core.png')))
    assert.ok(screen.children.some(c => c.title?.includes('sample:other')))
})

test('客户端选择、开合与图文切换不发出表单点击', t => {
    const ui = defineUI({
        id: 'cui_ui:tap',
        page() {
            const picked = local('a'), details = local(false)
            return rootWith(
                at(new Button().onClick(picked.select('a')), 'a', 40, 20),
                at(new Button().onClick(picked.select('b')).add(new Label('B')), 'b', 40, 20, 50),
                at(new Button().onClick(details.toggle), 'toggle', 40, 20, 100),
                at(new Label('A').setVisible(picked.is('a')), 'first', 60, 10, 0, 35),
                at(new Image(Texture.SOLID).setVisible(picked.is('b')), 'second', 60, 10, 0, 35),
                at(new Label('notes').setVisible(details.value.and(picked.is('b'))), 'notes', 60, 10, 0, 55),
            )
        },
    })
    const { root, manifest } = ui.build()
    assert.equal(manifest.buttons.length, 0)
    const { send, box, preview } = setup(t, root, { onFormButton(){ assert.fail('unexpected submit') } })
    const tap = x => { send('pointerdown',x,10); send('pointerup',x,10) }
    assert.ok(box('first'))
    tap(70)
    assert.ok(!box('first') && box('second') && !box('notes'))
    tap(115)
    assert.ok(box('second') && box('notes'))
    tap(20)
    assert.ok(box('first') && !box('notes'))
    tap(70)
    assert.ok(box('notes'))
    preview.resetToggles()
    assert.ok(box('first') && !box('notes'))
})

test('示例书的目录、详情、书签和拖动区按钮都在本地响应', async t => {
    const { default: book } = await import('../examples/cui_toggle_test/ui/toggle-book.mjs')
    const { root, manifest } = book.build()
    assert.deepEqual(manifest.buttons.map(b => b.method), ['__close'])
    const calls = []
    const { box, send } = setup(t, root, { viewport: [320, 220], onFormButton: i => calls.push(i) })
    // 点每行中央的留白也要命中，不能只让图标和文字可点。
    async function click(name) {
        const { x, y, w, h } = box(name).rect
        for (const event of ['pointermove', 'pointerdown', 'pointerup']) send(event, x + w / 2, y + h / 2)
        await new Promise(resolve => setImmediate(resolve))
    }
    await click('entry_sword')
    await click('sword_recipe')
    assert.ok(box('dismiss_recipe'))
    await click('dismiss_recipe')
    assert.ok(!box('dismiss_recipe'))
    await click('bookmark')
    await click('entry_tdrag')
    assert.ok(box('drag_both'))
    assert.ok(!box('probe_selected_both'))
    await click('drag_probe_both')
    assert.ok(box('probe_selected_both'))
    assert.deepEqual(calls, [])
})
