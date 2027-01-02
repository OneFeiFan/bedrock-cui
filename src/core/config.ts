/**
 * 项目配置（cui.config.mjs）：bedrock-cui dev（预览）、useSapdon()（嵌入 Sapdon 构建）共用的唯一依据。
 * 只依赖 bedrock-cui 本身，浏览器里也能加载。
 *
 *   import { defineConfig } from 'bedrock-cui'
 *   import book from './ui/book.screen.mjs'
 *   export default defineConfig({
 *       namespace: 'book',
 *       screens: [book],
 *       textures: ['res'],
 *   })
 */
import type { Element } from './element.js'
import type { GlyphSheet } from './glyphs.js'
import type { ContainerPage, ContainerTarget } from '../mc/container.js'
import type { Screen } from './screen.js'

/** 一个界面：返回根控件的函数，或 { build, routed }（routed：路由方式，见手册「服务端表单」） */
export type CuiScreen = (() => Element) | { build: () => Element, routed?: boolean }

/** 界面的构建函数与选项 */
export function screenOf(s: CuiScreen | Screen): { build: () => Element, routed: boolean } {
    if ('options' in s && typeof (s as Screen).build === 'function' && 'id' in s) return { build: () => (s as Screen).build().root, routed: false }
    return typeof s === 'function' ? { build: s, routed: false } : { build: (s as { build: () => Element }).build, routed: !!(s as { routed?: boolean }).routed }
}

/** 预览时某个界面的表单数据 */
export interface CuiPreviewForm {
    /** 表单标题（缺省 = 界面 id） */
    title?: string
    /** 表单正文 */
    text?: string
    /** 表单按钮，按序号：文字，或 { text, icon }（图标路径，界面中用 form.buttonTexture 读取） */
    buttons?: (string | { text: string, icon?: string })[]
}

/** 指定后，useSapdon 输出网易画布和客户端绑定，目录相对于行为包。 */
export interface NeteaseOptions {
    /** 普通画布必填。仅含原生容器时可用 netease: {} 选择网易构建。 */
    scriptDir?: string
    /** Python 模块名，不带 .py。缺省取界面命名空间。 */
    moduleName?: (screen: Screen) => string
    /** 可选的携带版布局，与 screens 通过同一 id 对应。 */
    pocket?: readonly Screen[]
}

/** 直接登记页面时生成两端方块容器。独立容器须明确指定网易目标。 */
export type ContainerEntry = ContainerPage
    | { page: ContainerPage, target: ContainerTarget, host?: 'block' }
    | { page: ContainerPage, target: 'netease', host: 'standalone' }

/** 按实际库存检查已登记的交互入口。省略 target 时检查两端方块或普通页面。 */
export type InventoryRoute = { inventory: string } & (
    | { native: ContainerPage, form?: never, target?: ContainerTarget, host?: 'block' }
    | { native: ContainerPage, form?: never, target: 'netease', host: 'standalone' }
    | { form: Screen, native?: never, target?: ContainerTarget, host?: never }
)

export interface CuiConfig {
    /** 界面文件的命名空间（ui/<namespace>.json） */
    namespace: string
    /** 界面：defineUI 定义的界面对象的数组；或「界面 id → 返回根控件的函数」（需要路由方式时写成 { build, routed: true }） */
    screens?: Screen[] | Record<string, CuiScreen | Screen>
    /** 原生容器。一个资源包的多个页面由 CUI 合并路由。 */
    containers?: readonly ContainerEntry[]
    /** 可选的库存入口约束。只读预览无需声明。 */
    inventoryRoutes?: readonly InventoryRoute[]
    netease?: NeteaseOptions
    /** 国际版让相同的控件定义和表单网格外框共用模板，默认关闭。 */
    compact?: boolean
    /** 存放贴图的资源包目录（相对项目根目录），用于预览、静态检查和生成方块图标，缺省 ['res'] */
    textures?: string[]
    /** 国际版和预览共用的物品外观。按标识符指定贴图路径、方块面材质或当前包组合的完整 idAux。 */
    items?: Record<string, string | number | { block: string | { top: string, left: string, right: string } }>
    /** 字形图（GlyphSheet），图标贴图从 textures 目录中查找 */
    glyphs?: GlyphSheet[]
    /** 行为包脚本目录（相对项目根目录），翻页路由表 cui.generated.js 写在这里；缺省 'scripts' */
    scripts?: string
    preview?: {
        /** 模拟的屏幕尺寸（界面像素），缺省 [400, 240] */
        viewport?: [number, number]
        /** 各界面在预览中的表单数据 */
        forms?: Record<string, CuiPreviewForm>
    }
}

/** 定义项目配置（只做类型提示，原样返回） */
export function defineConfig(config: CuiConfig): CuiConfig {
    return config
}
