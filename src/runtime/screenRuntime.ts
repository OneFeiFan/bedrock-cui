/**
 * 界面（defineUI）的脚本端运行时：与平台无关的部分。显示表单的操作由 FormPlatform 注入——
 * 行为包中用游戏的 ActionFormData（runtime/screens.ts），测试中用模拟的平台。
 *
 * 流程：open(玩家, props) → 每个玩家一个实例（state() 初始化，onOpen）→ 按清单把 props 的值填进按钮、显示表单 →
 * 玩家点击绑定了方法的按钮（Button().onClick）→ 调用 methods 中的方法 → 以新的 props 重新打开，刚才点击的按钮获得默认焦点（真机 1.36.0）；
 * 翻页按钮按路由表翻页；玩家关闭表单 → onClose，实例销毁。设计见 docs/design/screen-api.md。
 */
import { _propDefault, writeDataSlot, type Screen, type ScreenManifest } from '../core/screen.js'
import { buttonIconOf, pageTitle, pagingButtons, pagingResponse, type FormButtonSpec, type ServerPaging } from '../core/serverPagesShared.js'
import { Effect, Signal } from '../core/reactivity.js'
import { writeRanks } from '../core/item.js'
import { progressPermille } from '../core/progress.js'

/** 玩家（只用到 id；行为包中是游戏的 Player） */
export interface ScreenPlayer { readonly id: string }

/** 要显示的表单；replace：这是刷新时替换旧表单的新表单（遇到「玩家正忙」时平台可以再关一次旧表单） */
export interface FormSpec { title: string, body: string, buttons: { text: string, icon?: string }[], replace?: boolean }

/** 表单的结果 */
export interface FormResult { canceled: boolean, selection?: number, cancelationReason?: string }

/** 平台：显示与关闭表单、锁视角、定时器 */
export interface FormPlatform<P extends ScreenPlayer = ScreenPlayer> {
    /** 显示表单；onBusy 记录重试；isActive 为假时平台停止重试已关闭或已被替换的请求 */
    show(player: P, form: FormSpec, onBusy?: () => void, isActive?: () => boolean): Promise<FormResult>
    /** 支持原位更新的平台可只接收变化的按钮。返回 false 时仍通过替换表单更新。 */
    patch?(player: P, changes: readonly { index: number, text: string, icon?: string }[], length: number): boolean
    close?(player: P): void
    lockCamera?(player: P, on: boolean): void
    /** 安排在当前代码执行完后运行（合并队列的刷新；缺省微任务） */
    schedule?(fn: () => void): void
    /** 本轮界面更新结束后的调度。浏览器使用动画帧，游戏使用脚本调度。 */
    nextTick?(fn: () => void): void
    /** 每隔 ticks 刻执行一次；返回取消函数 */
    interval?(fn: () => void, ticks: number): () => void
    /** ticks 刻后执行一次；返回取消函数 */
    timeout?(fn: () => void, ticks: number): () => void
    /** 当前时间（毫秒；缺省 Date.now()） */
    now?(): number
    /** 逻辑中的 this.mc：游戏中为 @minecraft/server，浏览器预览中为模拟对象 */
    mc?: unknown
    /** 运行时的数据提示，浏览器可显示在预览日志中。 */
    warn?(message: string): void
    /** 逻辑发出了事件（在交给脚本的处理函数之前调用；浏览器预览用来写日志） */
    emitted?(player: P, event: string, args: unknown[]): void
}

type Manifest = ScreenManifest & { paging?: ServerPaging }

/** 一个玩家打开的一个界面 */
class Instance {
    state: Record<string, unknown>
    ctx: Record<string, any>
    openProps: Record<string, unknown> = {}
    page?: string
    dir: 'prev' | 'next' | 'back' = 'next'
    /** 多页时的历史（back() 返回用） */
    history: string[] = []
    /** 最近 10 秒内点击以外的刷新时刻（防护：过于频繁时提示一次） */
    externalRefreshes?: number[]
    warnedFrequent?: boolean
    /** 已经提示过总时长不一致的数据 */
    warnedTimer?: Set<string>
    warnedLists?: Set<string>
    warnedFields?: Set<string>
    /** 刚才点击的按钮的序号（重新打开时它获得默认焦点） */
    focus?: number
    closed = false
    /** 正在执行方法或生命周期（期间的状态变化随之后的重新打开一起生效） */
    busy = false
    /** 表单正在显示，等待玩家操作 */
    displayed = false
    /** 已在合并队列中 */
    queued = false
    /** 刷新已推迟到安静下来 */
    deferred = false
    stopDeferred?: () => void
    /** 点击与事件处理串行执行；等待表单结果不占用队列 */
    actions: (() => void | Promise<void>)[] = []
    processing = false
    callbacks: (() => void)[] = []
    /** 一批点击处理完后，只以最终状态重新显示一次 */
    needsShow = false
    /** this.emit() 发出、尚未交给脚本处理的事件 */
    emits: [string, unknown[]][] = []
    /** this.setInterval / setTimeout 创建的定时器（关闭时全部取消） */
    timers = new Set<() => void>()
    /** 第几次显示：刷新以「替换」方式发出新表单时，旧表单迟到的结果按编号忽略 */
    gen = 0
    /** 下一次显示是替换旧表单的刷新 */
    replacing = false
    /** 最近一次显示表单的时间（毫秒） */
    shownAt = 0
    /** 最近一次显示之后状态有变化（没有变化的刷新可以跳过） */
    dirty = false
    forceRefresh = false
    readonly dependencies: Effect
    shown?: FormSpec
    /** 每个图文字段只保留上一次结果，其他字段变化时复用。实例关闭时一起释放。 */
    private richText?: Map<number, { source: string, buttons: Record<number, FormButtonSpec> }>

    constructor(readonly screen: Screen, readonly manifest: Manifest, readonly player: ScreenPlayer, readonly runtime: ScreenRuntime) {
        const { state, computed = {}, methods = {}, props = {} } = screen.options
        // 深层响应式：普通对象与数组的任何修改（含 push）都触发更新；类的实例（游戏对象、Timer）不跟踪
        const proxies = new WeakMap<object, object>()
        const originals = new WeakMap<object, object>()
        const changed = () => { this.dirty = true; runtime.enqueue(this) }
        this.dependencies = new Effect(changed, true)
        const reactive = <T>(v: T): T => {
            if (!v || typeof v !== 'object') return v
            if (originals.has(v as object)) return v
            const proto = Object.getPrototypeOf(v)
            if (proto !== Object.prototype && proto !== Array.prototype && proto !== null) return v
            const hit = proxies.get(v as object)
            if (hit) return hit as T
            const p = new Proxy(v as object, {
                get: (t, k, r) => reactive(Reflect.get(t, k, r)),
                set: (t, k, val, r) => {
                    const value = val && typeof val === 'object' ? originals.get(val) ?? val : val
                    const had = Object.prototype.hasOwnProperty.call(t, k), before = Reflect.get(t, k, r)
                    const ok = Reflect.set(t, k, value, r)
                    if (ok && (!had || !Object.is(before, value))) changed()
                    return ok
                },
                deleteProperty: (t, k) => { const had = Object.prototype.hasOwnProperty.call(t, k), ok = Reflect.deleteProperty(t, k); if (ok && had) changed(); return ok },
            })
            proxies.set(v as object, p)
            originals.set(p, v as object)
            return p as T
        }
        this.state = reactive({ ...(state ? state.call({}) : {}) })
        this.page = manifest.paging?.start
        const inst = this
        // this：读写状态、读 computed、调用方法；this.player、this.close()
        this.ctx = new Proxy({}, {
            get(_, key) {
                if (typeof key === 'symbol') return undefined
                if (key === 'player') return inst.player
                if (key === 'close') return () => { if (!inst.closed) runtime.close(inst.screen, inst.player) }
                if (key === 'nextTick') return (fn: () => void) => !inst.closed && runtime.nextTick(screen, player, fn)
                if (key === 'refresh') return () => { inst.forceRefresh = true; inst.dirty = true; runtime.enqueue(inst) }
                // 事件总线：交给脚本中 screen.on(事件名, 处理函数) 登记的处理函数（合并队列中处理）
                if (key === 'emit') return (event: string, ...args: unknown[]) => { inst.emits.push([event, args]); runtime.enqueue(inst) }
                // 与界面生命周期绑定的定时器：界面关闭时自动取消；返回取消函数
                if (key === 'setInterval' || key === 'setTimeout') return (fn: () => void, ticks: number) => {
                    if (inst.closed) return () => { }
                    const make = key === 'setInterval' ? runtime.platform.interval : runtime.platform.timeout
                    if (!make) throw new Error(`当前环境不支持 this.${key}()`)
                    let cancel = () => { }
                    const wrapped = () => {
                        if (inst.closed) return
                        if (key === 'setTimeout') inst.timers.delete(stop)
                        try { fn.call(inst.ctx) } catch (e) { runtime.fail(inst, e) }
                    }
                    cancel = make(wrapped, ticks)
                    const stop = () => { cancel(); inst.timers.delete(stop) }
                    inst.timers.add(stop)
                    return stop
                }
                if (key === 'mc') return runtime.platform.mc
                if (key in props) return inst.propValue(key)
                if (key in inst.state) return inst.state[key]
                if (key in computed) return computed[key].call(inst.ctx)
                if (key in methods) return methods[key].bind(inst.ctx)
                return undefined
            },
            set(_, key, value) {
                if (typeof key === 'symbol') return false
                // 写入状态（深层响应式的 Proxy 负责触发更新）；处理点击期间的变化随之后的重新打开生效
                inst.state[key] = value
                return true
            },
            has(_, key) { return typeof key === 'string' && (key in props || key in inst.state || key in computed || key in methods) },
        })
    }

    /** 一个 prop 的值：open() 传入的值，没有时取默认值 */
    propValue(name: string): unknown {
        if (name in this.openProps) {
            const v = this.openProps[name]
            return v instanceof Signal ? v.value : v
        }
        return _propDefault(this.screen.id, name, this.screen.options.props?.[name])
    }

    /** 视图读取的一项数据的当前值（按来源） */
    dataValue(d: ScreenManifest['data'][number]): unknown {
        if (d.source === 'prop') return this.propValue(d.name)
        if (d.source === 'state') return this.state[d.name]
        return this.screen.options.computed?.[d.name]?.call(this.ctx)
    }

    /** 按清单生成表单 */
    form(): FormSpec {
        return this.dependencies.track(() => this.buildForm())
    }

    private buildForm(): FormSpec {
        const m = this.manifest
        const own: Record<number, FormButtonSpec> = {}
        const items = this.screen._items(m)
        const valuesBySlot = m.progress?.length ? new Map<number, unknown>() : undefined
        for (const p of m.data) {
            const v = this.dataValue(p)
            const values = p.kind === 'list' ? (Array.isArray(v) ? v : []) : [v]
            if (values.length > p.slots.length && !this.warnedLists?.has(p.name)) {
                (this.warnedLists ??= new Set()).add(p.name)
                console.warn(`[bedrock-cui] ${this.screen.id}：列表 ${p.name} 有 ${values.length} 项，只能显示前 ${p.slots.length} 项`)
            }
            p.slots.forEach((s, i) => {
                const x = values[i]
                valuesBySlot?.set(s.index, x)
                // 计时器（Timer）：按当前时刻编码（I0 / R<千分比> / P<千分比> / D1000）
                if (x && typeof (x as { encode?: unknown }).encode === 'function') {
                    const t = x as unknown as { seconds: number, encode(now: number): string, isRunning(now: number): boolean, remaining(now: number): number }
                    const now = this.runtime.currentTime()
                    // 组件的速度按构建时的总时长决定：总时长不同时，进度条与倒计时会走得太快或太慢
                    if (p.timerSeconds !== undefined && t.seconds !== p.timerSeconds && !this.warnedTimer?.has(p.name)) {
                        (this.warnedTimer ??= new Set()).add(p.name)
                        console.warn(`[bedrock-cui] ${this.screen.id}：${p.name} 的总时长是 ${t.seconds} 秒，而界面中的组件按 ${p.timerSeconds} 秒构建（取自初始值），显示的速度会不对。总时长不同的对象，请用不同的界面或组件`)
                    }
                    own[s.index] = s.tag + t.encode(now)
                    // 进行中的计时器：记下最早结束的时刻，到时刷新一次（显示「完成」）
                    return
                }
                const cacheable = s.rich && typeof items !== 'function' && typeof x === 'string'
                const cached = cacheable && this.richText?.get(s.index)
                if (cached && cached.source === x) {
                    Object.assign(own, cached.buttons)
                    return
                }
                const buttons = cacheable ? {} : own
                const issue = writeDataSlot(buttons, p, s, x, items)
                if (cacheable) {
                    (this.richText ??= new Map()).set(s.index, { source: x, buttons })
                    Object.assign(own, buttons)
                }
                if (issue && !this.warnedFields?.has(p.name)) {
                    (this.warnedFields ??= new Set()).add(p.name)
                    const message = `[bedrock-cui] ${m.id}：${p.name} ${issue}`
                    if (this.runtime.platform.warn) this.runtime.platform.warn(message)
                    else console.warn(message)
                }
            })
            writeRanks(own, p.slots)
        }
        for (const p of m.progress ?? []) {
            const value = typeof p.value === 'number' ? p.value : valuesBySlot?.get(p.value.slot)
            const max = typeof p.max === 'number' ? p.max : valuesBySlot?.get(p.max.slot)
            own[p.index] = p.tag + progressPermille(value, max)
        }
        // 跳转按钮在无处可去时不写标记（隐藏）：Back 需要历史；公共部分的 Prev / Next 看当前页（子页面中的在构建时已处理）
        const order = m.router?.pages ?? []
        const current = this.page ?? m.paging?.start
        const usable = (b: Manifest['buttons'][number]) => {
            if (b.method === '__back') return this.history.length > 0
            if (b.page === undefined && (b.method === '__prev' || b.method === '__next')) {
                const i = order.indexOf(current ?? '')
                return b.method === '__prev' ? i > 0 : i >= 0 && i < order.length - 1
            }
            return true
        }
        for (const b of m.buttons) if (usable(b)) own[b.index] = b.index === this.focus ? b.focusTag : b.tag
        const texts = m.paging
            ? pagingButtons(m.paging, this.page ?? m.paging.start, this.dir, own)
            : Array.from({ length: Math.max(-1, ...Object.keys(own).map(Number)) + 1 }, (_, i) => (typeof own[i] === 'object' ? (own[i] as { text: string }).text : (own[i] as string | undefined) ?? ''))
        return {
            title: m.paging ? pageTitle(m.paging, this.page ?? m.paging.start) : m.id,
            body: '',
            buttons: texts.map((text, i) => { const icon = buttonIconOf(own[i]); return icon ? { text, icon } : { text } }),
        }
    }
}

/** 运行时：登记清单，打开、关闭界面 */
export class ScreenRuntime<P extends ScreenPlayer = ScreenPlayer> {
    private manifests = new Map<string, Manifest>()
    /** 每个玩家只有一个界面实例占用表单，包括正在尝试显示的请求。 */
    private instances = new Map<string, Instance>()
    /**
     * 表单显示后的这段时间内（毫秒）推迟刷新。刷新是「关闭再打开」，两者之间若恰好发生点击，点击会丢失（客户端没有可点的表单）；
     * 玩家连续点击时，每次点击本来就会以最新的状态重新打开，不需要再刷新——推迟到安静下来，碰撞的机会就小得多（真机 1.40.0：仍偶尔丢点击）
     */
    quietMs = 400
    private now(): number { return this.platform.now ? this.platform.now() : Date.now() }
    /** @internal 当前时刻（毫秒；计时器编码用） */
    currentTime(): number { return this.now() }

    /** 诊断记录：最近 60 条关键步骤（显示、结果、合并、推迟、替换、重试、关闭），出现异常后用 trace() 取出 */
    private traceLog: string[] = []
    private log(inst: Instance, msg: string): void {
        this.traceLog.push(`${String(this.now() % 100000).padStart(5, '0')} ${inst.screen.id.replace('cui_ui:', '')} ${msg}`)
        if (this.traceLog.length > 60) this.traceLog.shift()
    }
    /** 取出诊断记录（最近的在后） */
    trace(): string[] { return [...this.traceLog] }

    constructor(readonly platform: FormPlatform<P>) { }

    /** 登记构建生成的清单（cui.generated.js 中的 screens） */
    register(manifests: Record<string, Manifest>): void {
        for (const [id, m] of Object.entries(manifests)) this.manifests.set(id, m)
    }

    /** 清单由 id 查找，运行中的界面属于打开它的 Screen 对象。 */
    isOpen(screen: Screen, player: P): boolean { return this.instances.get(player.id)?.screen === screen }

    /** 等待本次动作、异步事件及合并更新，随后只执行一次。 */
    nextTick(screen: Screen, player: ScreenPlayer, callback: () => void): boolean {
        const inst = this.instances.get(player.id)
        if (!inst || inst.closed || inst.screen !== screen) return false
        inst.callbacks.push(callback)
        this.enqueue(inst)
        return true
    }

    private scheduleCallbacks(inst: Instance) {
        if (!inst.callbacks.length || inst.closed || inst.deferred) return
        const callbacks = inst.callbacks.splice(0)
        const run = () => {
            for (const cb of callbacks) {
                if (inst.closed) break
                try { Promise.resolve(cb.call(inst.ctx)).catch(e => this.warn(inst, e)) }
                catch (e) { this.warn(inst, e) }
            }
        }
        if (this.platform.nextTick) this.platform.nextTick(run)
        else if (this.platform.schedule) this.platform.schedule(run)
        else void Promise.resolve().then(run)
    }

    /** 合并属性，不会唤起已关闭的界面，也不会替换玩家正在看的其他页面。 */
    patch(screen: Screen, player: P, props: Record<string, unknown>, options?: { defer?: boolean }): boolean {
        const inst = this.instances.get(player.id)
        if (!inst || inst.closed || inst.screen !== screen) return false
        inst.openProps = { ...inst.openProps, ...props }
        if (!options?.defer) {
            inst.dirty = true
            this.enqueue(inst)
        }
        return true
    }

    /** 为玩家打开界面；props 为传给界面的数据（未传的取 computed 或默认值）。已打开时更新 props 并重新显示 */
    open(screen: Screen, player: P, props: Record<string, unknown> = {}): void {
        const manifest = this.manifests.get(screen.id)
        if (!manifest) throw new Error(`界面 ${screen.id} 没有登记清单：在行为包脚本的入口导入构建生成的 ./cui.generated.js`)
        const current = this.instances.get(player.id)
        if (current?.screen === screen) { this.patch(screen, player, props); return }
        // 已有表单请求时保留原界面；按钮返回结果之后，可以直接打开另一个界面。
        if (current?.displayed) return
        const inst = new Instance(screen, manifest, player, this as unknown as ScreenRuntime)
        inst.openProps = props
        this.instances.set(player.id, inst)
        if (current) this.dispose(current)                    // 取消旧界面的自动重开，视角锁交给新界面
        if (inst.closed) return
        inst.busy = true
        try { screen.options.onOpen?.call(inst.ctx) } catch (e) { this.fail(inst, e); return } finally { inst.busy = false }
        if (inst.closed) return
        try { this.platform.lockCamera?.(player, true) } catch (e) { this.fail(inst, e); return }
        void this.show(inst)
        this.enqueue(inst)                                   // onOpen 中发出的事件
    }

    /** 关闭界面（onClose 之后实例销毁） */
    close(screen: Screen, player: ScreenPlayer): void {
        const inst = this.instances.get(player.id)
        if (inst?.screen === screen) this.dispose(inst)
    }

    private dispose(inst: Instance): void {
        if (inst.closed) return
        const { player, screen, displayed } = inst
        const ownsForm = this.instances.get(player.id) === inst
        if (ownsForm) this.instances.delete(player.id)
        inst.closed = true
        inst.displayed = false
        inst.gen++
        inst.actions.length = 0
        inst.callbacks.length = 0
        inst.emits.length = 0
        this.log(inst, '关闭界面')
        // 清理中的某一步出错，仍继续取消定时器、解除视角锁定与执行 onClose。
        inst.dependencies.stop()
        const cleanup = [...inst.timers, inst.stopDeferred,
            () => { if (ownsForm && displayed && !this.instances.has(player.id)) this.platform.close?.(player as P) },
            () => { if (ownsForm && !this.instances.has(player.id)) this.platform.lockCamera?.(player as P, false) },
            () => screen.options.onClose?.call(inst.ctx)]
        for (const fn of cleanup) {
            try { fn?.() } catch (e) { this.warn(inst, e) }
        }
    }

    /**
     * 合并队列：状态修改、this.refresh()、this.emit()、对已打开界面的 open() 都只是标记并入队；
     * 当前代码执行完后（微任务）一次处理：先把事件交给脚本，再在有变化时刷新一次。处理点击期间不入队（点击处理完本来就会重新打开）。
     * @internal
     */
    enqueue(inst: Instance): void {
        if (inst.closed || inst.busy || inst.queued) return
        inst.queued = true
        const run = () => { inst.queued = false; this.run(inst, () => this.flush(inst)) }
        if (this.platform.schedule) this.platform.schedule(run); else Promise.resolve().then(run)
    }

    private warn(inst: Instance, error: unknown): void {
        this.log(inst, `运行出错：${error}`)
        console.warn(`[bedrock-cui] ${inst.screen.id} 运行出错：${error}`)
    }

    /** @internal 运行出错后销毁实例，避免残留定时器与视角锁定 */
    fail(inst: Instance, error: unknown): void {
        this.warn(inst, error)
        this.dispose(inst)
    }

    /** 每个实例只执行一个异步处理，旧表单迟到的点击也进入同一队列。 */
    private run(inst: Instance, action: () => void | Promise<void>): void {
        if (inst.closed) return
        inst.actions.push(action)
        if (inst.processing) return
        inst.processing = true
        void (async () => {
            inst.busy = true
            try {
                while (!inst.closed && inst.actions.length) {
                    const pending = inst.actions.shift()!()
                    if (pending) await pending
                }
                if (inst.closed) return
                if (inst.needsShow) {
                    inst.needsShow = false
                    if (inst.displayed) this.replaceNow(inst)
                    else void this.show(inst)
                }
            } catch (e) { this.fail(inst, e) } finally {
                inst.busy = false
                inst.processing = false
                if (!inst.closed && (inst.emits.length || (inst.dirty && inst.displayed && !inst.deferred))) this.enqueue(inst)
                else this.scheduleCallbacks(inst)
            }
        })()
    }

    /** 把 this.emit() 发出的事件交给脚本登记的处理函数（依次执行，可为异步；出错不影响界面） */
    private async deliver(inst: Instance): Promise<void> {
        while (!inst.closed && inst.emits.length) {
            const [event, args] = inst.emits.shift()!
            this.platform.emitted?.(inst.player as P, event, args)
            for (const handler of inst.screen._listeners(event)) {
                if (inst.closed) return
                try { await handler(inst.player, ...args) } catch (e) { console.warn(`[bedrock-cui] ${inst.screen.id} 的事件 ${event} 处理出错：${e}`) }
            }
        }
    }

    private flush(inst: Instance): void | Promise<void> {
        if (inst.closed) return
        if (inst.emits.length) return this.deliver(inst).then(() => this.refresh(inst))
        this.refresh(inst)
    }

    private refresh(inst: Instance): void {
        if (inst.closed || inst.needsShow || !inst.displayed || !inst.dirty || inst.deferred) return
        // 保留原生客户端的开关状态。能原位更新的平台仍立即接收变更。
        const interaction = (inst.screen.options.updates ?? (inst.manifest.local ? 'interaction' : 'auto')) === 'interaction'
        if (!inst.forceRefresh && interaction && !this.platform.patch) {
            inst.dirty = false
            return
        }
        // 表单刚显示不久：推迟到安静下来（期间若玩家点击，重新打开时就带上了最新的状态，到时 dirty 为 false 就跳过）
        const wait = this.platform.patch ? 0 : this.quietMs - (this.now() - inst.shownAt)
        if (wait > 0 && this.platform.timeout) {
            inst.deferred = true
            this.log(inst, `推迟刷新 ${Math.round(wait)} 毫秒`)
            inst.stopDeferred = this.platform.timeout(() => { inst.stopDeferred = undefined; inst.deferred = false; this.enqueue(inst) }, Math.max(1, Math.ceil(wait / 50)))
            return
        }
        // 比较实际发给客户端的内容，包括 computed、进度、图标与空位。显式 refresh 保留重开语义。
        const before = inst.shown
        inst.dirty = false
        const next = inst.form()
        if (inst.closed) return
        if (!inst.forceRefresh && before && before.title === next.title && before.body === next.body) {
            const changes = []
            for (let index = 0; index < next.buttons.length; index++) {
                const a = before.buttons[index], b = next.buttons[index]
                if (!a || a.text !== b.text || a.icon !== b.icon) changes.push({ index, ...b })
            }
            if (!changes.length && before.buttons.length === next.buttons.length) {
                this.log(inst, '跳过刷新：表单内容相同')
                return
            }
            if (this.platform.patch?.(inst.player as P, changes, next.buttons.length)) {
                inst.shown = next
                this.log(inst, `局部更新 ${changes.length} 个按钮`)
                return
            }
        }
        if (interaction && !inst.forceRefresh) return
        // 防护：点击以外的刷新过于频繁（例如每秒修改状态的倒计时）。每次刷新有约 150 毫秒的过渡，其间的点击会落空（真机 1.39–1.43）
        const now = this.now()
        inst.externalRefreshes = (inst.externalRefreshes ?? []).filter((t) => now - t < 10000)
        inst.externalRefreshes.push(now)
        if (inst.externalRefreshes.length >= 3 && !inst.warnedFrequent) {
            inst.warnedFrequent = true
            console.warn(`[bedrock-cui] ${inst.screen.id}：10 秒内因点击以外的原因刷新了 ${inst.externalRefreshes.length} 次。每次刷新要关闭并重新打开表单，过渡期间玩家的点击会落空。随时间连续变化的显示请用 Timer 与 ProgressBar，它由客户端的动画推进，计时期间不刷新`)
        }
        this.replaceNow(inst, next)
    }

    private async show(inst: Instance, prepared?: FormSpec): Promise<void> {
        if (inst.closed) return
        const gen = ++inst.gen
        try {
            inst.shownAt = this.now()
            inst.dirty = false
            const replace = inst.replacing
            inst.replacing = false
            this.log(inst, `显示 #${gen}${replace ? '（替换）' : ''}`)
            inst.forceRefresh = false
            const spec = prepared ?? inst.form()
            if (inst.closed) return
            inst.shown = spec
            inst.displayed = true
            const r = await this.platform.show(inst.player as P, { ...spec, replace },
                () => this.log(inst, `#${gen} 玩家正忙，重试`), () => !inst.closed && gen === inst.gen)
            const stale = gen !== inst.gen                        // 已被「替换」：这是旧表单迟到的结果
            this.log(inst, `结果 #${gen}${stale ? '（旧）' : ''}：${r.canceled ? `取消 ${r.cancelationReason ?? ''}` : `点击 ${r.selection}`}`)
            if (!stale) inst.displayed = false
            if (inst.closed) return
            const clicked = !r.canceled && r.selection !== undefined
            // 刷新会取消旧表单，保留玩家在替换前已经点下的按钮。
            if (stale && !clicked) return
            if (!clicked) { this.dispose(inst); return }
            this.run(inst, async () => {
                if (await this.handle(inst, r.selection!)) inst.needsShow = true
            })
        } catch (e) {
            // 已被替换或关闭的表单失败，不应关闭之后打开的界面。
            if (!inst.closed && gen === inst.gen) this.fail(inst, e)
            else this.warn(inst, e)
        }
    }

    /** 处理一次点击：跳转元素跳转；绑定了方法的按钮调用方法、获得焦点、onUpdate。返回是否需要重新打开 */
    private async handle(inst: Instance, selection: number): Promise<boolean> {
        if (inst.closed) return false
        const m = inst.manifest
        let index = selection
        if (m.paging) {
            const next = pagingResponse(m.paging, selection, inst.page ?? m.paging.start, inst.dir)
            if (next.kind === 'turn') inst.history.push(inst.page ?? m.paging.start)      // 跳到别的页：记下来处
            if (next.kind !== 'own') { inst.page = next.page; inst.dir = next.dir; inst.focus = undefined; return true }
            index = next.index
        }
        const b = m.buttons.find(button => button.index === index)
        if (b) {
            inst.focus = b.index
            if (b.method === '__close') { this.close(inst.screen, inst.player); return false }
            if (b.method === '__link' || b.method === '__back' || b.method === '__next' || b.method === '__prev') { this.navigate(inst, b); return true }
            await inst.screen.options.methods?.[b.method]?.call(inst.ctx, ...b.args)
        }
        if (inst.closed) return false
        await this.deliver(inst)                          // 方法中发出的事件：交给脚本处理完再重新打开（期间的更新合并为一次）
        if (inst.closed) return false
        inst.screen.options.onUpdate?.call(inst.ctx)
        return !inst.closed
    }

    /**
     * Router 的跳转：__link 跳到 args[0]，__back 回到上一次所在的页，__next / __prev 按定义的顺序。
     * 焦点：公共部分的按钮在每一页都是同一个（序号不变）；子页面中的按钮，给新页中动作相同的那个——鼠标不动也能连续点击
     */
    private navigate(inst: Instance, b: Manifest['buttons'][number]): void {
        const m = inst.manifest
        const order = m.router?.pages ?? []
        const current = inst.page ?? m.paging?.start ?? order[0]
        let target: string | undefined
        if (b.method === '__link') target = String(b.args[0])
        else if (b.method === '__back') target = inst.history.pop()
        else target = order[order.indexOf(current) + (b.method === '__next' ? 1 : -1)]
        if (target !== undefined && target !== current && order.includes(target)) {
            if (b.method !== '__back') inst.history.push(current)
            inst.page = target
        }
        inst.dir = 'back'                                  // 没有翻页箭头获得聚焦版（焦点由下面决定）
        const now = inst.page ?? current
        inst.focus = b.page === undefined ? b.index
            : m.buttons.find((x) => x.page === now && x.method === b.method && JSON.stringify(x.args) === JSON.stringify(b.args))?.index
        this.log(inst, `跳到「${now}」`)
    }

    /** 立即替换正在显示的表单（处理完旧表单上的点击后用） */
    private replaceNow(inst: Instance, prepared?: FormSpec): void {
        if (inst.closed) return
        inst.gen++
        inst.replacing = true
        this.log(inst, '替换：关闭旧表单')
        this.platform.close?.(inst.player as P)
        void this.show(inst, prepared)
    }
}
