import test from 'node:test'
import assert from 'node:assert/strict'
import { Button, Close, Label, Page, defineUI, local, signal } from 'bedrock-cui'
import { runScreenInBrowser } from '../dist/web/index.js'

const tick = () => new Promise(resolve => setTimeout(resolve, 0))
function preview(options = {}) {
    const screen = defineUI({
        id: 'cui_ui:preview_lifecycle',
        state() { return { count: 0 } },
        computed: { countText() { return String(this.count) } },
        methods: { change() { this.count++ }, leave() { this.close() } },
        page: d => new Page().setSize(100, 60).add(
            new Label(d.countText), new Button().onClick(d.change),
            new Button().onClick(d.leave), new Close()),
        ...options,
    })
    const { manifest } = screen.build(), logs = [], shows = []
    let nextShow
    const form = { title: signal(''), formButtons: signal([]), formButtonIcons: signal([]) }
    const runner = runScreenInBrowser(screen, {
        manifest, ...form, log: message => logs.push(message),
        onShow: () => { shows.push([...form.formButtons.value]); nextShow?.(); nextShow = undefined },
    })
    const click = async method => {
        const action = manifest.buttons.find(button => button.method === method)
        assert.equal(runner.click(action.index), true)
        await tick(); await tick()
    }
    const closes = () => logs.filter(message => message === '界面已关闭')
    return { runner, click, closes, shows, logs, nextShow: () => new Promise(resolve => { nextShow = resolve }) }
}

test('nextTick 在预览更新后的动画帧运行，停止预览取消待执行的回调', async t => {
    const frames = [], counts = []
    const original = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame')
    globalThis.requestAnimationFrame = fn => frames.push(fn)
    t.after(() => {
        if (original) Object.defineProperty(globalThis, 'requestAnimationFrame', original)
        else delete globalThis.requestAnimationFrame
    })
    const h = preview({ methods: {
        change() {
            this.count++
            this.nextTick(() => counts.push(this.count))
        },
        leave() { this.close() },
    } })
    t.after(() => h.runner.stop())
    await h.click('change')
    assert.equal(h.shows.length, 2)
    assert.deepEqual(counts, [])
    frames.shift()()
    assert.deepEqual(counts, [1])
    await h.click('change')
    h.runner.stop()
    frames.shift()()
    assert.deepEqual(counts, [1])
})

test('browser screen lifecycle: Close reports closure once and rejects further clicks', async t => {
    const h = preview()
    t.after(() => h.runner.stop())
    await h.click('__close')
    assert.equal(h.closes().length, 1)
    assert.equal(h.shows.length, 1)
    assert.equal(h.runner.click(0), false)
    h.runner.stop(); await tick()
    assert.equal(h.closes().length, 1)
})

test('browser screen lifecycle: this.close() reports closure and runs the user hook', async t => {
    let closed = 0
    const h = preview({ onClose() { closed++ } })
    t.after(() => h.runner.stop())
    await h.click('leave')
    assert.equal(h.closes().length, 1)
    assert.equal(closed, 1)
    assert.equal(h.shows.length, 1)
})

test('browser screen lifecycle: button and external refreshes stay open; stop reports closure once', { timeout: 3000 }, async t => {
    let ctx
    const h = preview({ onOpen() { ctx = this } })
    t.after(() => h.runner.stop())
    await h.click('change')
    assert.equal(h.shows.length, 2)
    const refreshed = h.nextShow()
    ctx.count++; await refreshed
    assert.equal(h.shows.length, 3)
    assert.equal(h.closes().length, 0)
    h.runner.stop(); await tick()
    assert.equal(h.closes().length, 1)
    assert.equal(h.runner.click(0), false)
})

test('预览样例传给运行时，未指定字段取默认值', t => {
    const screen = defineUI({
        id: 'cui_ui:props', props: { title: { type: String }, count: { type: Number, default: 2 } },
        page: ({ title, count }) => new Page().add(new Label(title), new Label(count)),
    })
    const formButtons = signal([])
    const runner = runScreenInBrowser(screen, {
        manifest: screen.build().manifest, props: { title: '样例' }, title: signal(''), formButtons,
        formButtonIcons: signal([]), log() {},
    })
    t.after(() => runner.stop())
    assert.deepEqual(formButtons.value, ['@p0|样例', '@p1|2'])
})

test('原位更新只解释一次表单策略，共用动作只记一次并指出两端接收位置', async t => {
    for (const updates of [undefined, 'auto']) {
        const { runner, click, logs } = preview({
            state: undefined, computed: undefined, methods: undefined, updates,
            props: { title: String }, actions: ['pick'],
            page: ({ title, pick }) => new Page().add(new Label(title),
                new Button().onClick(local(false).toggle), new Button().onClick(pick, 4)),
        })
        t.after(() => runner.stop())
        for (const title of ['a', 'b']) {
            assert.ok(runner.patch({ title }))
            await tick()
        }
        const hints = logs.filter(message => message.includes('原位更新'))
        assert.equal(hints.length, 1)
        assert.ok(hints[0].includes(updates ?? 'interaction'))
        await click('pick')
        assert.equal(logs.filter(message => message.includes('pick')).length, 1)
        assert.match(logs.at(-1), /pick.*4.*screen\.on.*OnAction/)
    }
})
