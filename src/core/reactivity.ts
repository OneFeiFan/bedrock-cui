/**
 * 脚本端与预览共用信号。游戏客户端的本地交互由 local 编译为 JSON UI 绑定。
 */
export let activeEffect: Effect | null = null
let batchDepth = 0
const derived = new Set<Effect>()
const pending = new Set<Effect>()

export class Effect {
    deps: Set<Effect>[] = []
    private stopped = false
    constructor(public fn: () => void, lazy = false) {
        if (!lazy) {
            try { this.run() } catch (error) { this.stop(); throw error }
        }
    }
    run() {
        if (!this.stopped) this.track(this.fn)
    }
    /** @internal 在渲染时记录依赖，下次写入只通知调度器。 */
    track<T>(read: () => T): T {
        if (this.stopped) return read()
        for (const set of this.deps) set.delete(this)
        this.deps = []
        const prev = activeEffect
        activeEffect = this
        try { return read() } finally { activeEffect = prev }
    }
    stop() { this.stopped = true; for (const set of this.deps) set.delete(this); this.deps = [] }
}
export const effect = (fn: () => void) => new Effect(fn)
class Computation extends Effect {}

export class Signal<T> {
    private _value: T
    private readonly subs = new Set<Effect>()
    constructor(value: T) { this._value = value }
    get value(): T {
        if (activeEffect && !this.subs.has(activeEffect)) { this.subs.add(activeEffect); activeEffect.deps.push(this.subs) }
        return this._value
    }
    set value(v: T) {
        if (Object.is(v, this._value)) return
        this._value = v
        if (!this.subs.size) return
        batch(() => {
            for (const e of this.subs) (e instanceof Computation ? derived : pending).add(e)
        })
    }
    peek(): T { return this._value }
    update(fn: (v: T) => T) { this.value = fn(this._value) }
}
export const signal = <T>(v: T) => new Signal(v)

/** 派生值：依赖变化时重新计算 */
export function computed<T>(fn: () => T): { readonly value: T } {
    const s = new Signal<T>(undefined as T)
    new Computation(() => { s.value = fn() })
    return s
}

/** 先更新派生值，再通知同时依赖原值与派生值的页面。 */
export function batch(fn: () => void) {
    if (batchDepth) return fn()
    const errors: unknown[] = []
    const run = (e: Effect) => {
        try { e.run() } catch (error) { errors.push(error) }
    }
    batchDepth++
    try {
        try { fn() } catch (error) { errors.push(error) }
        // 派生值写回信号时，新的依赖也进入当前批次。单个计算失败不丢弃其他更新。
        for (const e of derived) {
            derived.delete(e)
            run(e)
        }
    } finally { batchDepth-- }
    const list = [...pending]
    pending.clear()
    for (const e of list) run(e)
    if (errors.length) throw errors[0]
}
