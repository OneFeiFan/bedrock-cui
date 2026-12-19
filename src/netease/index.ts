/**
 * 编译网易独立界面。此入口不加载国际版表单运行时。
 */
import { sharedPage } from './shared.js'
import { Screen } from '../core/screen.js'
import { Button, Grid, Panel, type Element } from '../core/element.js'
import { type Expr } from '../core/expr.js'
import { compileNamespace, type CompileResult } from '../mc/compile.js'
import type { LintOptions } from '../mc/lint.js'
import { ViewBindings, checkName, type FieldType } from './bindings.js'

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
export function compileNeteaseScreen(screen: Screen, options?: LintOptions): NeteaseScreen
export function compileNeteaseScreen(namespace: string, build: (ui: NeteaseBindings) => Element, options?: LintOptions): NeteaseScreen
export function compileNeteaseScreen(input: string | Screen, build?: LintOptions | ((ui: NeteaseBindings) => Element),
    options: LintOptions = {}): NeteaseScreen {
    const namespace = typeof input === 'string' ? input : input.id.slice('cui_ui:'.length)
    checkName(namespace)
    if (typeof build === 'object') options = build
    const bindings = new ViewBindings(namespace)
    const roots: Record<string, Element> = {}
    const collectionRoots: Record<string, string> = {}
    const close = bindings.action('close')
    if (typeof input === 'string' && typeof build !== 'function') throw new Error('缺少画布构建函数')
    const view = input instanceof Screen ? sharedPage(input, bindings) : (build as (ui: NeteaseBindings) => Element)({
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
    const result = compileNamespace(namespace, roots, {...options, collectionRoots})
    result.json['main@common.base_screen'] = {
        $screen_content: namespace + '.content',
        button_mappings: ['button.menu_cancel', 'button.menu_inventory_cancel'].map(from_button_id => ({
            from_button_id, to_button_id: close, mapping_type: 'global',
        })),
    }
    checkScreen(result, bindings)
    return {...result, screenDef: namespace + '.main', resourcePath: 'ui/' + namespace + '.json',
        python: bindings.emit()}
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
