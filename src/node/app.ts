/**
 * CuiApp：把界面挂到服务端表单、导出翻页路由、生成字形图，并接入 Sapdon 的构建（清单、UUID、打包由 Sapdon 负责）。
 *
 *   const app = CuiApp.fromConfig(config)       // 或 new CuiApp('my_book').screen('cui_ui:my_book', root)
 *   app.compile()                               // 只编译：界面文件、翻页路由、字形图、静态检查结果
 *   app.useSapdon({ GRegistry, UISystemRegistry })
 */
import fs from 'node:fs'
import path from 'node:path'
import { serverForm, type ServerFormPanel as ServerPanel } from '../mc/serverForm.js'
import { Pages } from '../components/pages.js'
import type { Element } from '../core/element.js'
import type { GlyphSheet } from '../core/glyphs.js'
import type { LintIssue } from '../mc/lint.js'
import type { TextureInfo } from '../layout/engine.js'
import type { ServerPaging } from '../core/serverPagesShared.js'
import { screenOf, type CuiConfig, type NeteaseOptions } from '../core/config.js'
import { compileCanvas, registerCanvas, type NeteaseBundle } from './netease.js'
import { Screen, type ScreenManifest } from '../core/screen.js'
import { encodePng, renderGlyphSheet, textureInfoFrom } from './tools.js'
import { compactControls } from './compact.js'
import { itemAssets } from './items.js'
import { compileContainer, mergeContainerFiles, ContainerPage, type ContainerTarget, type CompiledContainer, type CompiledStandaloneContainer } from '../mc/container.js'
import { SOLID_TEXTURE } from '../core/values.js'

/** 编译结果 */
export interface CuiCompiled {
    /** 资源包里的界面文件（相对资源包根目录 → JSON） */
    files: Record<string, object>
    /** 界面 id → 翻页路由表（界面里有服务端翻页箭头才有） */
    paging: Record<string, ServerPaging>
    /** defineUI 定义的界面：界面 id → 清单（名字与按钮序号的对应，附翻页路由表） */
    screens: Record<string, ScreenManifest & { paging?: ServerPaging }>
    /** 自动生成的字形、方块图标和纯色贴图，每项为 [资源包路径, PNG] */
    glyphs: [string, Uint8Array][]
    issues: LintIssue[]
}

/**
 * useSapdon() 用到的 Sapdon 成员（由使用者传进来：bedrock-cui 不依赖 Sapdon）。
 * Sapdon 4：GRegistry 在 @sapdon/core，UISystemRegistry 在 @sapdon/ui——
 *   import { GRegistry } from '@sapdon/core'; import { UISystemRegistry } from '@sapdon/ui'; app.useSapdon({ GRegistry, UISystemRegistry })
 * Sapdon 3：两者都在 @sapdon/core——import * as sapdon from '@sapdon/core'; app.useSapdon(sapdon)
 */
export interface SapdonCore {
    GRegistry: {
        register(name: string, root: string, path: string, data: object): unknown
        beforeSubmit(hook: (entries: readonly { name: string, root: string, path: string, data?: unknown }[]) => void): unknown
    }
    /** 合并各方的 _ui_defs.json。纯网易工程也可交给 core 的包解析器合并。 */
    UISystemRegistry?: { addOuterUIdefs(defs: string[]): void }
    /**
     * Sapdon 的构建包解析器。网易目标用它交付 Python 绑定和 PNG，必须提供。
     * 国际版可选，提供时会将界面写成紧凑的 JSON。
     */
    addPacketResolver?(resolver: (state: { entries: readonly { name: string, root: string, path: string, data: unknown }[] }) => { files?: unknown[], consumed?: unknown[] } | void, options?: { priority?: number, id?: string }): void
}

/** 同一目标的原生容器资源。方块配置与服务端模块按页面 id 取用。 */
export interface ContainerBundle {
    blocks: Record<string, Pick<CompiledContainer, 'block' | 'server'>>
    standalone: Record<string, Pick<CompiledStandaloneContainer, 'screenName' | 'slotCount'>>
    files: CompiledContainer['files']
    textures: CompiledContainer['textures']
    issues: LintIssue[]
}

function addContainerFiles(output: Record<string, object>, files: ContainerBundle['files']) {
    const used = new Set(Object.keys(output).map(path => path.toLowerCase()))
    for (const [path, file] of Object.entries(files)) {
        if (used.has(path.toLowerCase())) throw new Error('容器与普通页面的界面文件重名 ' + path)
        output[path] = file
    }
}

export class CuiApp {
    // 保留登记顺序。只有国际版表单需要调用面板工厂或分配 Screen 的表单编号。
    private readonly entries: (Screen | (() => ServerPanel))[] = []
    private readonly containers: { page: ContainerPage, target?: ContainerTarget, host: 'block' | 'standalone' }[] = []
    private netease?: NeteaseOptions
    private items?: CuiConfig['items']
    private compact = false
    private roots: string[] = []
    private textures?: (texture: string) => TextureInfo | undefined
    private readonly sheets: { sheet: GlyphSheet, resolve: (texture: string) => string }[] = []

    /** namespace = 界面 JSON 的命名空间（也是独立打包时附加包的名字） */
    constructor(readonly namespace: string) { }

    /** 复用项目的 items 和 textures，按需生成容器中使用的附加包方块图标。 */
    compileContainer(page: ContainerPage, target: ContainerTarget, host?: 'block'): CompiledContainer
    compileContainer(page: ContainerPage, target: 'netease', host: 'standalone'): CompiledStandaloneContainer
    compileContainer(page: ContainerPage, target: ContainerTarget, host: 'block' | 'standalone' = 'block') {
        const { images, resolveItem } = itemAssets(this.items, this.roots)
        const options = {items: resolveItem}
        const result = host === 'standalone' && target === 'netease'
            ? compileContainer(page, target, host, options)
            : compileContainer(page, target, host as 'block', options)
        for (const [path, png] of images) result.textures[path + '.png'] = new Uint8Array(png)
        return result
    }

    /** 仅构建项目登记的原生容器。普通页面不会在这里执行。 */
    compileContainers(target: ContainerTarget): ContainerBundle {
        if (target !== 'bedrock' && target !== 'netease') throw new Error('未知的容器平台 ' + target)
        const blocks: ContainerBundle['blocks'] = {}
        const standalone: ContainerBundle['standalone'] = {}
        const textures: ContainerBundle['textures'] = {}
        const issues: LintIssue[] = []
        const results: (CompiledContainer | CompiledStandaloneContainer)[] = []
        const { images, resolveItem } = itemAssets(this.items, this.roots)
        for (const { page, target: only, host } of this.containers) {
            if (only && only !== target) continue
            const group = host === 'block' ? blocks : standalone
            if (Object.hasOwn(group, page.id)) throw new Error(`${target}/${host} 容器页面重复登记 ${page.id}`)
            const result = host === 'standalone'
                ? compileContainer(page, 'netease', 'standalone', { items: resolveItem })
                : compileContainer(page, target, 'block', { items: resolveItem })
            if ('block' in result) blocks[page.id] = { block: result.block, server: result.server }
            else standalone[page.id] = { screenName: result.screenName, slotCount: result.slotCount }
            results.push(result)
            issues.push(...result.issues)
            Object.assign(textures, result.textures)
        }
        for (const [path, png] of images) textures[path + '.png'] = new Uint8Array(png)
        return { blocks, standalone, files: mergeContainerFiles(...results), textures, issues }
    }

    /** 登记页面，选定编译目标后才执行页面函数。 */
    addScreen(screen: Screen): this {
        if (screen instanceof ContainerPage)
            throw new Error(`${screen.id}：原生容器请登记到 containers，不能放入 screens`)
        this.entries.push(screen)
        return this
    }

    // 只核对项目明确声明的库存。页面同名、共用布局或出现物品图标都不能说明库存相同。
    private checkInventoryRoutes(routes: CuiConfig['inventoryRoutes']) {
        const owners = new Map<string, string>()
        for (const route of routes ?? []) {
            const {inventory, target, native, form, host} = route
            if (typeof inventory !== 'string' || !inventory.trim() || inventory !== inventory.trim())
                throw new Error('inventoryRoutes 需要非空的 inventory 库存标识，首尾不能有空格')
            if (target !== undefined && target !== 'bedrock' && target !== 'netease')
                throw new Error(`${inventory}：target 请指定 bedrock 或 netease`)
            if ((native !== undefined) === (form !== undefined) || (form !== undefined && host !== undefined))
                throw new Error(`${inventory}：请只指定一个交互入口 native 或 form，只有原生容器可以指定 host`)
            for (const platform of target ? [target] : ['bedrock', 'netease']) {
                const key = platform + '/' + inventory
                const page = native ?? form
                const entry = (native !== undefined ? 'native ' : 'form ') + (page?.id ?? '缺少页面')
                if (native !== undefined) {
                    const kind = host ?? 'block'
                    if (!(native instanceof ContainerPage) || !this.containers.some(c =>
                        c.page === native && c.host === kind && (!c.target || c.target === platform)))
                        throw new Error(`${key} 的 ${entry} 需要原生库存和拖拽。screens 不能提供原生槽位，请将同一个 ContainerPage 登记到 containers（${platform}/${kind}）`)
                } else if (!(form instanceof Screen) || !this.entries.includes(form)) {
                    throw new Error(`${key} 的 ${entry} 未登记为普通页面，请将同一个 defineUI 页面放入 screens`)
                }
                const previous = owners.get(key)
                if (previous) throw new Error(`${key} 的库存入口冲突：${previous} 与 ${entry}。同一平台的同一库存只保留一个交互入口，只读页面无需声明`)
                owners.set(key, entry)
            }
        }
    }

    /** 由项目配置创建（root = 项目根目录，贴图目录相对于它） */
    static fromConfig(config: CuiConfig, root = process.cwd()): CuiApp {
        const app = new CuiApp(config.namespace)
        app.netease = config.netease
        app.items = config.items
        for (const entry of config.containers ?? []) {
            if (entry instanceof ContainerPage) {
                app.containers.push({ page: entry, host: 'block' })
                continue
            }
            if (entry instanceof Screen) throw new Error(`${entry.id}：普通页面请登记到 screens，原生拖拽需要 ContainerPage 和 Slot/SlotGrid`)
            if (!(entry?.page instanceof ContainerPage) || !['bedrock', 'netease'].includes(entry.target)) {
                throw new Error(`${entry?.page?.id ?? 'containers'}：请登记原始 ContainerPage，或指定 page 与 target。普通页面请登记到 screens`)
            }
            if (entry.host !== undefined && entry.host !== 'block' && !(entry.host === 'standalone' && entry.target === 'netease')) {
                throw new Error(entry.page.id + '：独立原生容器仅支持网易，请指定 target 为 netease、host 为 standalone')
            }
            app.containers.push({ page: entry.page, target: entry.target, host: entry.host ?? 'block' })
        }
        app.compact = config.compact ?? false
        if (Array.isArray(config.screens)) for (const s of config.screens) app.addScreen(s)
        else for (const [panelId, s] of Object.entries(config.screens ?? {})) {
            if (s instanceof ContainerPage) throw new Error(`${panelId}：原生容器 ${s.id} 请登记到 containers，不能放入 screens`)
            if (s instanceof Screen) {
                if (s.id !== panelId) throw new Error(`配置中的界面 id「${panelId}」与 defineUI 的 id「${s.id}」不一致`)
                app.addScreen(s)
                continue
            }
            const { build, routed } = screenOf(s)
            app.entries.push(() => ({ panelId, content: build(), routed }))
        }
        app.checkInventoryRoutes(config.inventoryRoutes)
        const dirs = (config.textures ?? ['res']).map((d) => path.resolve(root, d))
        app.setTextures(dirs)
        for (const sheet of config.glyphs ?? []) {
            app.glyphSheet(sheet, (texture) => dirs.map((d) => path.join(d, `${texture}.png`)).find((f) => fs.existsSync(f)) ?? path.join(dirs[0], `${texture}.png`))
        }
        return app
    }

    /** 挂一个界面：脚本用 `<panelId>…` 作表单标题打开服务端表单时显示 content（例如 'cui_ui:my_book'） */
    screen(panelId: string, content: Element, options: Omit<ServerPanel, 'panelId' | 'content'> = {}): this {
        this.entries.push(() => ({ ...options, panelId, content }))
        return this
    }
    /** 贴图信息（尺寸、九宫格；静态检查与预览用）：函数，或资源包目录列表（读 PNG 尺寸与 .json） */
    setTextures(textures: ((texture: string) => TextureInfo | undefined) | string[]): this {
        if (Array.isArray(textures)) this.roots = textures
        this.textures = Array.isArray(textures) ? textureInfoFrom(textures) : textures
        return this
    }
    /** 字形图（emoji 页）：resolve = 贴图路径 → 本机 PNG 文件 */
    glyphSheet(sheet: GlyphSheet, resolve: (texture: string) => string): this {
        this.sheets.push({ sheet, resolve })
        return this
    }

    /** 编译项目的国际版表单和方块容器，不写文件。 */
    compile(): CuiCompiled {
        const result: CuiCompiled = this.entries.length ? this.compileForms()
            : { files: {}, paging: {}, screens: {}, glyphs: [], issues: [] }
        if (this.containers.length) {
            const native = this.compileContainers('bedrock')
            addContainerFiles(result.files, native.files)
            const defs = (result.files['ui/_ui_defs.json'] ??= { ui_defs: [] }) as { ui_defs: string[] }
            defs.ui_defs.push(...Object.keys(native.files))
            const textures = new Map(result.glyphs)
            for (const [file, png] of Object.entries(native.textures)) {
                if (!textures.has(file)) textures.set(file, png)
            }
            result.glyphs = [...textures]
            result.issues.push(...native.issues)
        }
        if (!this.entries.length && !Object.keys(result.files).some(file => file !== 'ui/_ui_defs.json')) {
            throw new Error('CuiApp：没有国际版页面，请登记 screens 或方块容器')
        }
        return result
    }

    private compileForms(): CuiCompiled {
        const manifests: ScreenManifest[] = []
        const panels = this.entries.map(entry => {
            if (typeof entry === 'function') return entry()
            const { root, manifest } = entry.build(manifests.length)
            manifests.push(manifest)
            return { panelId: entry.id, content: root }
        })
        const { images, resolveItem } = itemAssets(this.items, this.roots)
        const { files, issues } = serverForm({ namespace: this.namespace, panels, resolveItem,
            textures: key => images.has(key) ? { size: [64, 64] } : this.textures?.(key) })
        if (this.compact) compactControls(files[`ui/${this.namespace}.json`] as Record<string, unknown>)
        const paging: Record<string, ServerPaging> = {}
        for (const p of panels) {
            const found: ServerPaging[] = []
            const walk = (el: Element) => {
                if (el instanceof Pages) { const r = el.serverPaging(p.panelId); if (r.arrows.length || r.stay !== undefined) found.push(r) }
                el.children.forEach(walk)
            }
            walk(p.content)
            if (found.length > 1) throw new Error(`界面 ${p.panelId} 里有 ${found.length} 组带服务端翻页的 Pages：表单按钮序号会冲突，一个界面只放一组（或用 setButtonBase 错开并自己写脚本）`)
            if (found.length) paging[p.panelId] = found[0]
        }
        const glyphs: [string, Uint8Array][] = []
        for (const { sheet, resolve } of this.sheets) {
            const g = renderGlyphSheet(sheet, resolve)
            if (g.issues.length) issues.push(...g.issues.map((message) => ({ rule: 'glyph-sheet', level: 'error' as const, path: g.file, message })))
            glyphs.push([g.file, g.png])
        }
        // 运行时才知道具体名称。只在使用动态图标的页面挂载同一份外观表。
        const screens: CuiCompiled['screens'] = {}
        let items: ScreenManifest['items']
        for (const m of manifests) {
            const id = m.id
            const entry: CuiCompiled['screens'][string] = { ...m }
            if (paging[id]) entry.paging = paging[id]
            screens[id] = entry
            if (this.items && m.data.some(d => d.kind === 'item' || d.itemList || d.slots.some(s => s.native || s.rich?.some(p => p.icons)))) {
                items ??= Object.fromEntries(Object.keys(this.items).map(name => [name, resolveItem(name)!]))
                entry.items = items
            }
        }
        for (const [key, png] of images) glyphs.push([key + '.png', png])
        // 内置纯白贴图：界面用到时才写进资源包
        if (JSON.stringify(files).includes(SOLID_TEXTURE)) glyphs.push([`${SOLID_TEXTURE}.png`, new Uint8Array(encodePng(2, 2, new Uint8Array(16).fill(255)))])
        return { files: files as Record<string, object>, paging, screens, glyphs, issues }
    }

    /** 编译网易画布和原生容器。只有普通画布需要 Python 包路径。 */
    compileNetease(options = this.netease): NeteaseBundle {
        if (!options?.scriptDir && this.entries.length) throw new Error('请指定 netease.scriptDir')
        const pages = this.entries.map(entry => {
            if (typeof entry === 'function') throw new Error('网易画布需要 defineUI 页面，不能使用国际版表单面板')
            return entry
        })
        const result: NeteaseBundle = pages.length ? compileCanvas(pages, options!)
            : { ui: {}, python: {}, textures: {} }
        if (this.containers.length) {
            const native = this.compileContainers('netease')
            this.report(native.issues)
            addContainerFiles(result.ui, native.files)
            Object.assign(result.textures, native.textures)
        }
        if (!Object.keys(result.ui).length) throw new Error('CuiApp：没有网易页面，请登记 screens 或网易原生容器')
        return result
    }

    private writeScripts(dir: string | undefined, c: CuiCompiled) {
        const scriptsDir = path.resolve(dir ?? 'scripts')
        fs.mkdirSync(scriptsDir, { recursive: true })
        fs.writeFileSync(path.join(scriptsDir, 'cui.generated.js'), this.generatedModule(c.paging, 'bedrock-cui', c.screens))
        fs.writeFileSync(path.join(scriptsDir, 'cui.generated.d.ts'),
            `// 由 bedrock-cui 生成，请勿手改\nimport type { ScreenManifest, ServerPaging } from 'bedrock-cui'\n/** 界面 id → 翻页路由表 */\nexport declare const paging: Record<string, ServerPaging>\n/** 界面文件定义的界面：界面 id → 清单 */\nexport declare const screens: Record<string, ScreenManifest & { paging?: ServerPaging }>\n`)
    }

    /** 打印检查结果；有错误就抛出（构建失败） */
    private report(issues: LintIssue[]): void {
        for (const i of issues) (i.level === 'error' ? console.error : console.warn)(`[bedrock-cui] ${i.level === 'error' ? '错误' : '警告'} ${i.rule} ${i.path}：${i.message}`)
        const errors = issues.filter((i) => i.level === 'error')
        if (errors.length) throw new Error(`bedrock-cui：界面有 ${errors.length} 个错误（见上）`)
    }

    /** cui.generated.js 的内容：界面 id → 翻页路由表。runtimeType = JSDoc 里 ServerPaging 类型的来源 */
    private generatedModule(paging: Record<string, ServerPaging>, runtimeType: string, screens: CuiCompiled['screens'] = {}): string {
        const dynamic = Object.keys(screens).filter(id => screens[id].items)
        const manifests = Object.fromEntries(Object.entries(screens).map(([id, { items, ...rest }]) => [id, rest]))
        const catalog = dynamic.length ? `const items = ${JSON.stringify(screens[dynamic[0]].items, null, 2)}\n` +
            dynamic.map(id => `screens[${JSON.stringify(id)}].items = items\n`).join('') : ''
        return `// 由 bedrock-cui 生成，请勿手改（每次构建覆盖）\n` +
            `/** 界面 id → 翻页路由表（new ServerPagesForm(paging[界面 id])） @type {Record<string, import('${runtimeType}').ServerPaging>} */\n` +
            `export const paging = ${JSON.stringify(paging, null, 2)}\n` +
            `/** defineUI 定义的界面：界面 id → 清单（名字与按钮序号的对应） @type {Record<string, import('bedrock-cui').ScreenManifest & { paging?: import('${runtimeType}').ServerPaging }>} */\n` +
            `export const screens = ${JSON.stringify(manifests, null, 2)}\n` + catalog +
            (Object.keys(screens).length ? `// 登记清单：之后界面的 open() / close() 可用\nimport { registerScreens } from 'bedrock-cui/runtime/screens'\nregisterScreens(screens)\n` : '')
    }

    /**
     * 在入口的 registry.submit() 之前调用。提供 netease 时将画布与绑定交给 Sapdon。
     * 缺省生成国际版服务端表单，并把 cui.generated.js 与声明写进脚本目录。
     */
    useSapdon(sapdon: SapdonCore, options: { scriptsDir?: string, resDir?: string, netease?: NeteaseOptions } = {}): this {
        // Sapdon 4 提交构建内容时用 JSON.rawJSON / JSON.isRawJSON（Node 21 起才有）。旧版 Node 上提交会出错，而 Sapdon 只打印
        // 「Dev server not running」、构建照样成功——包里缺了全部界面文件却毫无提示。所以在这里先拦住
        if (typeof (JSON as unknown as { rawJSON?: unknown }).rawJSON !== 'function') {
            throw new Error(`bedrock-cui：Sapdon 4 需要 Node.js 22.12 或更高版本（当前 ${process.version} 没有 JSON.rawJSON，提交构建内容会失败，界面文件不会写出）`)
        }
        const netease = options.netease ?? this.netease
        if (netease) {
            registerCanvas(sapdon, this.namespace, () => this.compileNetease(netease))
            return this
        }
        // 界面文件写成紧凑的 JSON：认领 bedrock-cui 登记的界面文件，以文本写出（Sapdon 缺省按缩进 2 格写 JSON）
        const ours = new Set<string>()
        sapdon.addPacketResolver?.(({ entries }) => {
            const mine = entries.filter((e) => e.root === 'resource' && ours.has(`${e.path}${e.name}`))
            return {
                files: mine.map((e) => ({ root: 'resource', path: e.path, name: e.name, ext: 'json', format: 'text', data: JSON.stringify(e.data) })),
                consumed: mine,
            }
        }, { id: 'bedrock-cui:compact-ui', priority: 10 })
        sapdon.GRegistry.beforeSubmit((entries) => {
            const c = this.compile()
            this.report(c.issues)
            // Sapdon 自己的服务端表单界面也写 ui/server_form.json：两边会互相覆盖
            if (c.files['ui/server_form.json'] && entries.some((e) => e.root === 'resource' && /^ui\/?$/.test(e.path) && e.name === 'server_form')) {
                throw new Error('bedrock-cui：项目里同时用了 Sapdon 的服务端表单界面（ServerFormUI）与 bedrock-cui——两者都改写 ui/server_form.json，会互相覆盖。请只用一种')
            }
            for (const e of entries) {
                if (e.root !== 'resource' || !/^ui\/?$/.test(e.path)) continue
                if (e.name === '_ui_defs' && sapdon.UISystemRegistry) continue
                if (e.name === '_ui_defs') throw new Error('项目已有 ui/_ui_defs.json，请传入 UISystemRegistry 合并界面登记')
                if (Object.hasOwn(c.files, 'ui/' + e.name + '.json')) throw new Error('界面已经登记 ui/' + e.name + '.json')
            }
            for (const [file, data] of Object.entries(c.files)) {
                if (file === 'ui/_ui_defs.json') {
                    const defs = (data as { ui_defs: string[] }).ui_defs
                    if (sapdon.UISystemRegistry?.addOuterUIdefs) {
                        const existingDefs = entries.filter((e) => e.root === 'resource' && /^ui\/?$/.test(e.path) && e.name === '_ui_defs').at(-1)?.data as { ui_defs?: string[] } | undefined
                        const known = new Set(existingDefs?.ui_defs ?? [])
                        sapdon.UISystemRegistry.addOuterUIdefs(defs.filter((name) => !known.has(name)))
                        continue
                    }
                }
                ours.add(`${path.posix.dirname(file)}/${path.posix.basename(file, '.json')}`)
                sapdon.GRegistry.register(path.posix.basename(file, '.json'), 'resource', path.posix.dirname(file) + '/', data)
            }
            if (this.entries.length) this.writeScripts(options.scriptsDir, c)
            // 字形图：写进 res/（以后的构建由 Sapdon 同步）；Sapdon 4 通过 SAPDON_BUILD_CONTEXT 告知本次构建的输出目录，
            // 同时直接写进本次输出的资源包——res/ 在运行构建入口之前就同步完了，否则新生成的字形图要再构建一次才进包
            let ctx: { projectName?: string, projectPath?: string, buildDir?: string } | undefined
            try { ctx = process.env.SAPDON_BUILD_CONTEXT ? JSON.parse(process.env.SAPDON_BUILD_CONTEXT) : undefined } catch { ctx = undefined }
            const rpOut = ctx?.projectName && ctx.projectPath ? path.join(ctx.projectPath, ctx.buildDir ?? 'dev', `${ctx.projectName}_RP`) : undefined
            for (const [file, png] of c.glyphs) {
                if (rpOut) { const out = path.join(rpOut, file); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, png) }
                const to = path.resolve(options.resDir ?? 'res', file)
                if (fs.existsSync(to) && Buffer.compare(fs.readFileSync(to), Buffer.from(png)) === 0) continue
                fs.mkdirSync(path.dirname(to), { recursive: true })
                fs.writeFileSync(to, png)
                if (!rpOut) console.warn(`[bedrock-cui] 生成的贴图已更新：${path.relative(process.cwd(), to)}——res/ 在项目代码运行之前同步，请再构建一次`)
            }
        })
        return this
    }
}

/**
 * 嵌入 Sapdon 的构建（Sapdon 项目的入口文件 main.mjs 中调用）：
 *   import config from './cui.config.mjs'
 *   import { GRegistry, registry } from '@sapdon/core'
 *   import { UISystemRegistry } from '@sapdon/ui'
 *   useSapdon(config, { GRegistry, UISystemRegistry })
 *   registry.submit()
 */
export function useSapdon(config: CuiConfig, sapdon: SapdonCore, root = process.cwd()): CuiApp {
    return CuiApp.fromConfig(config, root).useSapdon(sapdon, {
        scriptsDir: path.resolve(root, config.scripts ?? 'scripts'), resDir: path.resolve(root, 'res'),
    })
}
