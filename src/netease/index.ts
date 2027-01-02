/**
 * 编译网易独立界面。此入口不加载国际版表单运行时。
 */
import { sharedPage } from './shared.js'
import { Screen } from '../core/screen.js'
import { Button, Grid, Panel, type Element } from '../core/element.js'
import { type Expr } from '../core/expr.js'
import { compileNamespace, type CompileResult } from '../mc/compile.js'
import type { LintOptions } from '../mc/lint.js'
import { ViewBindings, checkName, jsonKey, type FieldType } from './bindings.js'

export type NeteaseField = (name: string, type?: FieldType) => Expr

export interface NeteaseBindings {
    /** 数据来自客户端 SetCuiData 的第一个字典。 */
    field: NeteaseField
    /** 普通 CUI Button，点击时触发 OnAction。close 与返回键均关闭 PushScreen。 */
    button(name: string): Button
    /** item 的字段按零基索引读取。数据不足时隐藏多余的格子。 */
    grid(name: string, columns: number, rows: number, item: (field: NeteaseField) => Element): Grid
}

export interface NeteaseScreen extends CompileResult {
    /** RegisterUI 的第四个参数。 */
    screenDef: string
    /** 相对于资源包，应加入 ui/_ui_defs.json 的 ui_defs。 */
    resourcePath: string
    /** 客户端脚本模块，含可继承的 CuiScreen 类。 */
    python: string
}

/** 为网易 PushScreen 编译独立画布、网格模板和 ModSDK 绑定。 */
export function compileNeteaseScreen(screen: Screen, options?: LintOptions & { pocket?: Screen }): NeteaseScreen
export function compileNeteaseScreen(namespace: string, build: (ui: NeteaseBindings) => Element, options?: LintOptions): NeteaseScreen
export function compileNeteaseScreen(input: string | Screen, build?: LintOptions | ((ui: NeteaseBindings) => Element),
    options: LintOptions = {}): NeteaseScreen {
    if (typeof input !== 'string' && !(input instanceof Screen))
        throw new Error(`${(input as {id?: string})?.id ?? '网易画布'}：普通页面请用 defineUI，原生容器请用 compileContainer`)
    const namespace = typeof input === 'string' ? input : input.id.slice('cui_ui:'.length)
    checkName(namespace)
    const { pocket, ...lint }: LintOptions & { pocket?: Screen } = typeof build === 'object' ? build : options
    const bindings = new ViewBindings(namespace)
    const result = compileView(namespace, typeof input === 'string' ? build as (ui: NeteaseBindings) => Element : input, bindings, lint)
    const variant = input instanceof Screen ? pocket ?? input.pocket : undefined
    if (input instanceof Screen && variant) {
        if (pocket && input.pocket) throw new Error(input.id + ' 重复指定了携带版布局')
        if (variant.id !== input.id || variant.pocket) throw new Error(input.id + ' 需要同 id 的单个携带版页面')
        const touch = new ViewBindings(namespace, bindings)
        const small = compileView(namespace, variant, touch, lint)
        bindings.checkPocket(touch)
        mergeLayouts(result, small)
    }
    return { ...result, screenDef: namespace + '.main', resourcePath: 'ui/' + namespace + '.json', python: bindings.emit() }
}

function mergeLayouts(classic: CompileResult, pocket: CompileResult) {
    const { content, ...base } = classic.json
    const { content: other, ...rest } = pocket.json
    const { controls: normal, ...panel } = content as Record<string, unknown>
    const { controls: small, ...touch } = other as Record<string, unknown>
    if (!normal || !small || jsonKey([base, panel]) !== jsonKey([rest, touch])) {
        throw new Error(classic.json.namespace + ' 的两种布局模板不一致')
    }
    classic.json.content = { ...panel, controls: [
        { classic: { type: 'panel', ignored: '$pocket_screen', controls: normal } },
        { pocket: { type: 'panel', ignored: '(not $pocket_screen)', controls: small } },
    ] }
    classic.issues.push(...pocket.issues.map(i => ({ ...i, path: 'pocket/' + i.path })))
}

function compileView(namespace: string, input: Screen | ((ui: NeteaseBindings) => Element),
    bindings: ViewBindings, options: LintOptions): CompileResult {
    const roots: Record<string, Element> = {}
    const collectionRoots: Record<string, string> = {}
    const close = bindings.action('close')
    if (!(input instanceof Screen) && typeof input !== 'function') throw new Error('缺少画布构建函数')
    const view = input instanceof Screen ? sharedPage(input, bindings) : input({
        field: bindings.fields(),
        button: name => new Button().setPressedName(bindings.action(name)),
        grid(name, columns, rows, item) {
            checkName(name)
            const template = 'cell_' + name
            if (Object.hasOwn(collectionRoots, template)) throw new Error('集合名称重复 ' + name)
            if (![columns, rows].every(n => Number.isSafeInteger(n) && n > 0)) throw new Error('网格行列数须为正整数')
            const collection = namespace + '_' + name
            collectionRoots[template] = collection
            roots[template] = new Panel().setVisible(bindings.present(name)).add(item(bindings.fields(name)))
            return new Grid(columns, rows).setName(name)
                .setRaw('collection_name', collection)
                .setRaw('grid_item_template', namespace + '.' + template)
        },
    })
    roots.content = new Panel().add(view)
    const result = compileNamespace(namespace, roots, {...options, collectionRoots, resolveItem: (name, builtin) => builtin ?? bindings.item(name)})
    result.json['main@common.base_screen'] = {
        $screen_content: namespace + '.content',
        button_mappings: ['button.menu_cancel', 'button.menu_inventory_cancel'].map(from_button_id => ({
            from_button_id, to_button_id: close, mapping_type: 'global',
        })),
    }
    checkScreen(result, bindings)
    return result
}

// 默认 common.button 会派发国际版表单事件。独立画布不接收这种事件。
function checkScreen({json, issues}: CompileResult, bindings: ViewBindings) {
    function visit(obj: unknown, path: string) {
        if (!obj || typeof obj !== 'object') return
        for (const [key, value] of Object.entries(obj)) {
            if (key === '$pressed_button_name' && !bindings.actions.has(value)) {
                issues.push({rule: 'netease-action', level: 'error', path, message: '请用 button(动作名) 绑定网易按钮'})
            }
            if ((key === 'binding_name' && ['#form_text', '#title_text', '#form_button_text', '#form_button_texture'].includes(value)) ||
                (key === 'binding_collection_name' && value === 'form_buttons')) {
                issues.push({rule: 'netease-form', level: 'error', path, message: '网易独立画布没有服务端表单数据，请使用 field 或 grid'})
            }
            visit(value, path + '/' + key)
        }
    }
    visit(json, String(json.namespace))
}
