import { Button, Element, Panel, Toggle } from './element.js'
import { propIndices, toggleState, type Expr } from './expr.js'
import { Size } from './values.js'

/** 点击在当前客户端完成。每个动作对应一个开关，不占服务端表单按钮。 */
export interface LocalAction {
    readonly __local: string
    readonly group: string
    readonly index: number
    readonly initial: string | number | boolean
}

type Choice<T> = { select(value: T): LocalAction, is(value: T): Expr }
type Switch = { readonly toggle: LocalAction, readonly value: Expr }

interface Scope {
    prefix: string
    groups: number
    controls: Map<string, LocalAction>
}
let current: Scope | undefined

/** 在页面函数里创建本地开关或单选组，生成 JSON UI 绑定。每次打开从初值开始。 */
export function local(initial: boolean): Switch
export function local(initial: number): Choice<number>
export function local(initial: string): Choice<string>
export function local(initial: boolean | number | string): Switch | Choice<number | string> {
    const scope = current
    if (!scope) throw new Error('请在 defineUI 或 defineContainer 的页面函数内调用 local()')
    const group = scope.prefix + '_' + scope.groups++
    const options = new Map<string | number | boolean, LocalAction>()
    const action = (value: typeof initial) => {
        if (typeof value !== typeof initial || !(typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value))) {
            throw new Error('local 的选项需要与初始值同类型的字符串或有限数字')
        }
        const found = options.get(value)
        if (found) return found
        const index = options.size
        const entry = { __local: group + '_' + index, group, index, initial }
        options.set(value, entry)
        scope.controls.set(entry.__local, entry)
        return entry
    }
    const first = action(initial)
    if (typeof initial === 'boolean') return { toggle: first, value: toggleState(first.__local) }
    return { select: action, is: value => toggleState(action(value).__local) }
}

/** @internal 数据绑定包裹的是开关本身，保留原按钮的像素尺寸。 */
export function bindToggle(src: Button, toggle: Toggle) {
    toggle.enabled = src.enabled
    if (propIndices(src.enabled).size) toggle.size = src.size
    if (src.focusPrecedence !== undefined) toggle.setFocusPrecedence(src.focusPrecedence)
}

// 保留原控件的外层几何和条件，开关始终拥有独立名称。图标、文字等公共子树只生成一次。
function asToggle(src: Button, action: LocalAction) {
    const { group, index, initial } = action
    const t = new Toggle(group, index).setName(action.__local).setSize(Size.full())
    if (typeof initial === 'boolean') t.setRadio(false).setDefaultState(initial)
    else t.setDefaultSelected(0)
    bindToggle(src, t)
    const copy = (from: Panel, to: Panel) => to.add(...from.children.map(c => c.clone()))
    copy(src.default, t.unchecked)
    copy(src.hover, t.uncheckedHover)
    copy(src.pressed.children.length ? src.pressed : src.default, t.checked)
    if (!src.pressed.children.length) copy(src.hover, t.checkedHover)
    for (const child of [...src.children]) {
        src.remove(child)
        t.add(child)
    }
    const result = new Panel()
    result.name = src.name
    result.props = { ...src.props }
    delete result.props.enabled
    return result.add(t)
}

/** @internal 每次构建重新分配名字。嵌套构建在返回时恢复外部页面的作用域。 */
export function pageBuilder(onLocal?: () => void, screenIndex: number | string = 0) {
    const prefix = screenIndex ? `cui_local_s${screenIndex}_` : 'cui_local_'
    let next = 0
    return (page: (data: any) => Element, data: unknown) => {
        const scope: Scope = { prefix: prefix + next++, groups: 0, controls: new Map() }
        const before = current
        current = scope
        let root: Element
        try { root = page(data) } finally { current = before }
        if (!(root instanceof Element) || !scope.groups) return root
        const visit = (el: Element): Element => {
            if (el instanceof Button && el.localAction) {
                const action = el.localAction
                if (scope.controls.get(action.__local) !== action) throw new Error('同一个本地选项只能绑定一个按钮')
                scope.controls.delete(action.__local)
                el = asToggle(el, action)
            }
            for (const [i, child] of el.children.entries()) {
                const next = visit(child)
                if (next !== child) {
                    child.parent = undefined
                    el.children[i] = next
                    next.parent = el
                }
            }
            for (const slot of Object.values(el.slots() ?? {})) visit(slot)
            return el
        }
        onLocal?.()
        const result = visit(root)
        if (scope.controls.size) throw new Error('local 的初始值和每个选项都需要在同一页面中绑定按钮')
        return result
    }
}
