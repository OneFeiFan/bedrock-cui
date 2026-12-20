import { isDeepStrictEqual } from 'node:util'
import path from 'node:path'
import type { SapdonCore } from './app.js'
import type { NeteaseOptions } from '../core/config.js'
import type { Screen } from '../core/screen.js'
import { SOLID_TEXTURE } from '../core/values.js'
import { compileNeteaseScreen } from '../netease/index.js'
import { checkName } from '../netease/bindings.js'
import { encodePng } from './tools.js'

/** 路径分别相对资源包、行为包。独立编译和 SAPDon 共用同一批输出。 */
export interface NeteaseBundle {
    ui: Record<string, object>
    python: Record<string, string>
    textures: Record<string, Uint8Array>
}

export function compileCanvas(screens: readonly Screen[], options: NeteaseOptions): NeteaseBundle {
    if (!screens.length) throw new Error('网易画布至少需要一个 defineUI 页面')
    const { scriptDir, moduleName, pocket = [] } = options
    if (!scriptDir || !scriptDir.split('/').every(part => /^[A-Za-z_]\w*$/.test(part))) {
        throw new Error('scriptDir 应为行为包内的 Python 包路径')
    }
    const variants = new Map(pocket.map(screen => [screen.id, screen]))
    if (variants.size !== pocket.length) throw new Error('携带版界面 id 重复')
    const bundle: NeteaseBundle = { ui: {}, python: {}, textures: {} }
    const claimed = new Set<string>()
    function compile(screen: Screen) {
        const result = compileNeteaseScreen(screen)
        for (const issue of result.issues) {
            const message = [screen.id, issue.rule, issue.path, issue.message].join(' ')
            if (issue.level === 'error') throw new Error(message)
            console.warn('[bedrock-cui]', message)
        }
        return result
    }
    for (const screen of screens) {
        const { json, python, resourcePath } = compile(screen)
        const name = moduleName ? moduleName(screen) : screen.id.slice('cui_ui:'.length)
        checkName(name)
        const script = scriptDir + '/' + name + '.py'
        for (const path of [resourcePath, script]) {
            const key = path.toLowerCase()
            if (claimed.has(key) || key === 'ui/_ui_defs.json' || key.endsWith('/__init__.py')) {
                throw new Error('网易界面输出重名或占用保留文件 ' + path)
            }
            claimed.add(key)
        }
        const other = variants.get(screen.id)
        if (other) {
            const touch = compile(other)
            const { controls: normal, ...base } = json.content as Record<string, unknown>
            const { controls: small, ...rest } = touch.json.content as Record<string, unknown>
            if (touch.python !== python || !normal || !small || !isDeepStrictEqual(base, rest)
                || !isDeepStrictEqual({ ...json, content: null }, { ...touch.json, content: null })) {
                throw new Error(screen.id + ' 的两种布局绑定或模板不一致')
            }
            json.content = { ...base, controls: [
                { classic: { type: 'panel', ignored: '$pocket_screen', controls: normal } },
                { pocket: { type: 'panel', ignored: '(not $pocket_screen)', controls: small } },
            ] }
            variants.delete(screen.id)
        }
        bundle.ui[resourcePath] = json
        bundle.python[script] = python
    }
    if (variants.size) throw new Error('缺少对应的经典版界面 ' + [...variants.keys()].join(', '))
    if (JSON.stringify(bundle.ui).includes(SOLID_TEXTURE)) {
        bundle.textures[SOLID_TEXTURE + '.png'] = encodePng(2, 2, new Uint8Array(16).fill(255))
    }
    return bundle
}

// 只通过 SAPDon 构建包交付文件。网易端无需生成国际版的表单与 JS 入口。
export function registerCanvas(sapdon: SapdonCore, namespace: string, compile: () => NeteaseBundle) {
    if (!sapdon.addPacketResolver) throw new Error('网易画布需要 SAPDon 的 addPacketResolver')
    const isIndex = (e: { root: string, path: string, name: string }) =>
        e.root === 'resource' && /^ui\/?$/.test(e.path) && e.name === '_ui_defs'
    let canvas: NeteaseBundle
    sapdon.GRegistry.beforeSubmit(entries => {
        canvas = compile()
        for (const [file, data] of Object.entries(canvas.ui)) {
            const name = path.posix.basename(file, '.json')
            if (entries.some(e => e.root === 'resource' && /^ui\/?$/.test(e.path) && e.name === name)) {
                throw new Error('界面已经登记 ' + file)
            }
            sapdon.GRegistry.register(name, 'resource', 'ui/', data)
        }
        if (sapdon.UISystemRegistry) {
            const index = entries.filter(isIndex).at(-1)?.data as { ui_defs?: string[] } | undefined
            const known = new Set(index?.ui_defs)
            sapdon.UISystemRegistry.addOuterUIdefs(Object.keys(canvas.ui).filter(file => !known.has(file)))
        }
    })
    sapdon.addPacketResolver(({ entries }) => {
        const files: { root: string, path: string, name: string, ext: string, format: 'text' | 'base64', data: string }[] = []
        function emit(root: string, file: string, data: string | Uint8Array) {
            const { dir, name, ext } = path.posix.parse(file)
            const text = typeof data === 'string'
            files.push({ root, path: dir + '/', name, ext: ext.slice(1), format: text ? 'text' : 'base64',
                data: text ? data : Buffer.from(data).toString('base64') })
        }
        const consumed = entries.filter(e => e.root === 'resource' && Object.hasOwn(canvas.ui, e.path + e.name + '.json'))
        for (const e of consumed) emit('resource', e.path + e.name + '.json', JSON.stringify(e.data) + '\n')
        for (const [file, data] of Object.entries(canvas.python)) emit('behavior', file, data)
        for (const [file, data] of Object.entries(canvas.textures)) emit('resource', file, data)
        // @sapdon/ui 在导入时会登记箱子和 HUD。纯画布工程只传 core，合并已有登记并保留其他字段。
        if (!sapdon.UISystemRegistry) {
            const index: Record<string, unknown> = {}
            const defs = new Set<string>()
            for (const entry of entries.filter(isIndex)) {
                const data = entry.data as { ui_defs: string[] }
                if (!Array.isArray(data?.ui_defs)) throw new Error('无效的 ui/_ui_defs.json')
                Object.assign(index, data)
                for (const name of data.ui_defs) defs.add(name)
                consumed.push(entry)
            }
            for (const name of Object.keys(canvas.ui)) defs.add(name)
            emit('resource', 'ui/_ui_defs.json', JSON.stringify({ ...index, ui_defs: [...defs] }, null, 2) + '\n')
        }
        return { files, consumed }
    }, { id: 'bedrock-cui:netease:' + namespace, priority: 10 })
}
