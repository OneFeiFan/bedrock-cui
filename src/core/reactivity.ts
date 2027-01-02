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

function subscribe(dep: Set<Effect>) {
    if (!activeEffect || dep.has(activeEffect)) return
    dep.add(activeEffect)
    activeEffect.deps.push(dep)
}
function schedule(dep: Set<Effect>) {
    for (const e of dep) (e instanceof Computation ? derived : pending).add(e)
}

export class Signal<T> {
    private _value: T
    private readonly subs = new Set<Effect>()
    constructor(value: T) { this._value = value }
    get value(): T {
        subscribe(this.subs)
        return this._value
    }
    set value(v: T) {
        if (Object.is(v, this._value)) return
        this._value = v
        if (!this.subs.size) return
        batch(() => schedule(this.subs))
    }
    peek(): T { return this._value }
    update(fn: (v: T) => T) { this.value = fn(this._value) }
}
export const signal = <T>(v: T) => new Signal(v)

// 只代理数据对象。计时器、游戏对象、Signal 和其他类实例保留原有方法与身份。
const proxies = new WeakMap<object, object>()
const originals = new WeakMap<object, object>()
const keys = Symbol('keys')

function observe<T>(value: T): T {
    if (!value || typeof value !== 'object' || originals.has(value)) return value
    const cached = proxies.get(value)
    if (cached) return cached as T
    const proto = Object.getPrototypeOf(value)
    if ((proto !== Object.prototype && proto !== Array.prototype && proto !== null) || Object.isFrozen(value)) return value

    // 每个被读取的字段一个依赖。枚举、数组长度和下标分别跟踪。
    const deps = new Map<PropertyKey, Set<Effect>>()
    const track = (key: PropertyKey) => {
        if (!activeEffect) return
        let dep = deps.get(key)
        if (!dep) deps.set(key, dep = new Set())
        subscribe(dep)
    }
    const notify = (key: PropertyKey) => {
        const dep = deps.get(key)
        if (dep) schedule(dep)
    }
    const proxy = new Proxy(value, {
        get(target, key, receiver) {
            track(key)
            const result = Reflect.get(target, key, receiver)
            if (result && typeof result === 'object') {
                const d = Reflect.getOwnPropertyDescriptor(target, key)
                if (d && !d.configurable && 'value' in d && !d.writable) return result
            }
            return observe(result)
        },
        has(target, key) { track(key); return Reflect.has(target, key) },
        ownKeys(target) { track(keys); return Reflect.ownKeys(target) },
        set(target, key, next, receiver) {
            const raw = originals.get(next) ?? next
            const had = Object.hasOwn(target, key), before = Reflect.get(target, key, receiver)
            const length = Array.isArray(target) ? target.length : 0
            const ok = Reflect.set(target, key, raw, receiver)
            if (!ok || (had && Object.is(before, raw))) return ok
            batch(() => {
                notify(key)
                if (!had) notify(keys)
                if (!Array.isArray(target) || target.length === length) return
                if (key !== 'length') notify('length')
                if (target.length < length) {
                    notify(keys)
                    for (const index of deps.keys()) {
                        if (typeof index === 'string' && Number(index) >= target.length && Number(index) < length) notify(index)
                    }
                }
            })
            return true
        },
        deleteProperty(target, key) {
            const had = Object.hasOwn(target, key)
            const ok = Reflect.deleteProperty(target, key)
            if (ok && had) batch(() => { notify(key); notify(keys) })
            return ok
        },
    })
    proxies.set(value, proxy)
    originals.set(proxy, value)
    return proxy
}

/** 跟踪普通对象与数组。把返回的对象直接交给 open，再修改它的字段即可。 */
export function reactive<T extends object>(value: T): T {
    const result = observe(value)
    if (!originals.has(result)) throw new Error('reactive 需要可修改的普通对象或数组')
    return result
}

/** @internal patch 合并字段时保留响应式数据源。 */
export const isReactive = (value: object) => originals.has(value)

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
