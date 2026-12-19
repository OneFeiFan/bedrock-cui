import { Button, Element } from '../core/element.js'
import { DataRef, type Expr } from '../core/expr.js'
import { Close, NavButton, Router, Tabs } from '../core/pageElements.js'
import { Item, Screen, _propDefault } from '../core/screen.js'
import { checkName, ViewBindings } from './bindings.js'

// 用与国际版 PropRef 相同的访问方式，按用到的属性登记客户端回调。
class BoundValue extends DataRef {
    constructor(private readonly read: (part: 'text' | 'icon' | 'present' | 'number') => Expr) {
        super(read('text').node)
    }
    get present() { return this.read('present') }
    get icon() { return this.read('icon') }
    get number() { return this.read('number') }
}

export function sharedPage(screen: Screen, bindings: ViewBindings): Element {
    const {props = {}, actions = [], methods = {}, page, ...rest} = screen.options
    if (rest.state || rest.computed || rest.onOpen || rest.onUpdate || rest.onClose ||
        Object.keys(methods).some(name => !actions.includes(name))) {
        throw new Error('跨端页面请用 props 提供数据、actions 接收点击。JS 状态、方法与生命周期不能在网易客户端执行')
    }
    const values: Record<string, unknown> = Object.create(null)
    for (const name of actions) {
        checkName(name)
        values[name] = {__method:name}
    }
    for (const [name, spec] of Object.entries(props)) {
        checkName(name)
        if (name in values) throw new Error('动作与属性重名 ' + name)
        if (![String, Boolean, Number, Item, Array].some(t => spec.type === t)) {
            throw new Error('不支持的跨端属性 ' + name)
        }
        const fallback = _propDefault(screen.id, name, spec)
        const channel = (index?: number) => new BoundValue(part =>
            bindings.prop(name, part, index, fallback))
        values[name] = spec.type === Array ? Array.from({length:spec.max!}, (_, i) => channel(i)) : channel()
    }
    const root = page(new Proxy(values, {
        get(target, key) {
            if (typeof key !== 'string' || key === 'then' || key === 'toJSON') return undefined
            if (!(key in target)) throw new Error('未定义的跨端页面属性或动作 ' + key)
            return target[key]
        },
    }))
    if (!(root instanceof Element)) throw new Error('page 必须返回控件')
    function connect(el: Element) {
        if (el instanceof Router || el instanceof Tabs || el instanceof NavButton) {
            throw new Error('跨端页面暂不支持路由和选项卡')
        }
        if (el instanceof Close) el.setPressedName(bindings.action('close'))
        else if (el instanceof Button && el.binding) {
            const {method,args} = el.binding
            if (!actions.includes(method)) throw new Error('未声明跨端动作 ' + method)
            el.setPressedName(bindings.event(method,args))
        }
        el.children.forEach(connect)
        for (const state of Object.values(el.slots() ?? {})) connect(state)
    }
    connect(root)
    return root
}
