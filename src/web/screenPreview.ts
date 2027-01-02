/**
 * 在浏览器中运行界面文件的逻辑（bedrock-cui dev 与手册网站的预览共用）：点击 → 方法 → 状态 → 重新显示；
 * 翻页、定时器照常工作；发出的事件、聊天消息与游戏 API 的调用写进日志（浏览器中没有游戏）。
 */
import type { Signal } from '../core/reactivity.js'
import { _bindPreview, formUpdates, type Screen, type ScreenManifest } from '../core/screen.js'
import type { ServerPaging } from '../core/serverPagesShared.js'
import { batch } from '../core/reactivity.js'
import { ScreenRuntime } from '../runtime/screenRuntime.js'

/** 模拟的游戏对象：读取属性、调用函数、new 都返回新的模拟对象，调用写进日志 */
function mock(path: string, log: (msg: string) => void): any {
    const fmt = (args: unknown[]) => args.map((a) => (typeof a === 'string' ? JSON.stringify(a) : typeof a === 'function' ? '函数' : String(a))).join(', ')
    return new Proxy(function () { }, {
        get: (_, key) => (key === Symbol.toPrimitive || key === 'then' || typeof key === 'symbol' ? undefined : mock(`${path}.${String(key)}`, log)),
        apply: (_, __, args) => { log(`游戏 API：${path}(${fmt(args)})`); return mock(`${path}(…)`, log) },
        construct: (_, args) => { log(`游戏 API：new ${path}(${fmt(args)})`); return mock(`new ${path}`, log) },
    })
}

export interface ScreenPreviewOptions {
    /** 第一次打开时传给界面的数据，未提供的字段沿用各自的默认值 */
    props?: Record<string, unknown>
    manifest: ScreenManifest
    paging?: ServerPaging
    /** 预览的表单数据（显示时写入） */
    title: Signal<string>
    formButtons: Signal<string[]>
    formButtonIcons: Signal<string[]>
    log(msg: string): void
    /** 每次显示时调用（动画从头播放，与游戏一致） */
    onShow?(): void
    /** 原位更新时，收到变更的按钮序号。省略时仍通过 onShow 通知。 */
    onPatch?(indices: number[]): void
}

/** 开始运行；返回 click(序号)：把预览中的点击交给运行时（被接收时返回 true），stop()：关闭界面、取消定时器 */
export function runScreenInBrowser(screen: Screen, o: ScreenPreviewOptions): { click(index: number): boolean, patch(props: Record<string, unknown>): boolean, stop(): void } {
    let pending: ((r: { canceled: boolean, selection?: number, cancelationReason?: string }) => void) | undefined
    const real = { id: 'preview', name: '玩家', sendMessage: (m: unknown) => o.log(`聊天栏：${String(m)}`) } as Record<string, unknown>
    const fake = mock('player', o.log)
    const player = new Proxy(real, { get: (t, k) => (typeof k === 'string' && k in t ? t[k] : fake[k as string]) }) as { id: string }
    let explainedPatch = false
    const rt: ScreenRuntime = new ScreenRuntime({
        show(_, spec) {
            batch(() => {
                o.title.value = spec.title
                o.formButtons.value = spec.buttons.map((b) => b.text)
                o.formButtonIcons.value = spec.buttons.map((b) => b.icon ?? '')
            })
            o.onShow?.()
            return new Promise((resolve) => { pending = resolve })
        },
        patch(_, changes, length) {
            if (!pending) return false
            if (!explainedPatch) {
                explainedPatch = true
                o.log(formUpdates(screen, o.manifest) === 'interaction'
                    ? '预览已原位更新。国际版使用 interaction，后台变化会等到提交或显式刷新时显示。'
                    : '预览已原位更新。国际版使用 auto，后台变化影响显示时会替换表单。')
            }
            const texts = o.formButtons.value.slice(0, length), icons = o.formButtonIcons.value.slice(0, length)
            for (const b of changes) {
                texts[b.index] = b.text
                icons[b.index] = b.icon ?? ''
            }
            batch(() => {
                if (texts.length !== o.formButtons.value.length || changes.some(b => texts[b.index] !== o.formButtons.value[b.index])) o.formButtons.value = texts
                if (icons.length !== o.formButtonIcons.value.length || changes.some(b => icons[b.index] !== o.formButtonIcons.value[b.index])) o.formButtonIcons.value = icons
            })
            if (o.onPatch) o.onPatch(changes.map(b => b.index))
            else o.onShow?.()
            return true
        },
        // 原生点击已经结束当前表单；刷新和主动关闭才需要平台取消等待。
        close() {
            const r = pending; pending = undefined
            r?.({ canceled: true, cancelationReason: 'UserClosed' })
        },
        // 运行时销毁界面时解除视角锁定，包含点击 Close / this.close() 的路径。
        // 浏览器没有真实视角，用这个生命周期通知宿主隐藏预览；刷新不会触发。
        lockCamera(_, locked) {
            if (!locked) queueMicrotask(() => { if (!rt.isOpen(screen, player)) o.log('界面已关闭') })
        },
        schedule: (fn) => queueMicrotask(fn),
        nextTick(fn) {
            if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => fn())
            else queueMicrotask(fn)
        },
        interval: (fn, ticks) => { const h = setInterval(fn, ticks * 50); return () => clearInterval(h) },
        timeout: (fn, ticks) => { const h = setTimeout(fn, ticks * 50); return () => clearTimeout(h) },
        warn: message => o.log(message),
        emitted: (_, event, args) => {
            const shared = screen.options.actions?.includes(event)
            const call = `${event}(${args.map(String).join(', ')})`
            o.log(`发出事件 ${call}。国际版交给 screen.on('${event}')` + (shared ? '，网易画布交给 OnAction' : ''))
        },
        mc: mock('mc', o.log),
    })
    rt.register({ [screen.id]: o.paging ? { ...o.manifest, paging: o.paging } : o.manifest })
    _bindPreview(player, rt)
    rt.open(screen, player, o.props)
    return {
        patch(props) { return rt.patch(screen, player, props) },
        click(index) {
            if (!pending) return false
            const r = pending; pending = undefined
            const b = o.manifest.buttons.find(button => button.index === index)
            const nav: Record<string, string> = { __close: '关闭界面', __back: '返回上一页', __next: '下一页', __prev: '上一页' }
            if (b && !screen.options.actions?.includes(b.method)) {
                if (b.method === '__link') o.log(`点击了跳转：到「${String(b.args[0])}」`)
                else if (nav[b.method]) o.log(`点击了按钮：${nav[b.method]}`)
                else o.log(`点击了按钮：调用 ${b.method}(${b.args.map(a => JSON.stringify(a)).join(', ')})`)
            }
            r({ canceled: false, selection: index })
            return true
        },
        stop() { if (rt.isOpen(screen, player)) rt.close(screen, player) },
    }
}
