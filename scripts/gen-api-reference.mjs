/**
 * 生成手册的 API 参考（docs/guide/reference/api-*.md）：逐项核对手写说明与入口导出。
 *   node scripts/gen-api-reference.mjs
 * API 改动后重新运行一次，参考页与源码保持一致。
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const ts = require('typescript')
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'docs', 'guide', 'reference')

/**
 * 参考页的条目与说明由人工整理（手册的笔调）；脚本核对：每个名称都必须是该模块的导出；
 * 根入口和网易入口必须全部列入参考，工具模块允许排除仅供内部使用的实现。
 */
const PAGES = [
    { file: 'api-core.md', title: 'bedrock-cui', intro: '写普通页面从 [defineUI](../screens.md) 开始，原生槽位见 [ContainerPage 与 SlotGrid](../components/slots.md)。数据变化后如何刷新见[本地交互和数据更新](../interaction.md)。', modules: [['bedrock-cui', 'src/index.ts', [
        ['控件', [
            ['Element', '所有控件的基类：名称、尺寸、位置、层级、显示条件，以及 add()、remove()、clone()、find()、set()。'],
            ['Panel', '容器，没有外观。子控件按各自的锚点与偏移定位。'],
            ['Image', '图片。支持九宫格、染色、透明度、取样区域与按比例裁剪。'],
            ['Label', '文字。未设置宽度时不折行，设置宽度后由游戏折行。'],
            ['Flow', '按列数排列等尺寸控件，跳过页面列表的空项或本地条件为假的项。'],
            ['Row', '横向排列子控件，支持间距、对齐、伸展和按固定宽度换行。'],
            ['Column', '纵向排列子控件，支持间距、对齐和伸展。'],
            ['Grid', '按列排布子控件，可自动补行、设置间距和跨格。'],
            ['Stack', '对应原生 stack_panel，供依赖直接子控件层级的布局使用。'],
            ['Scroll', '可滚动的区域，子控件纵向排列。'],
            ['Draggable', '可拖动的容器。累计位移保留在客户端，子按钮优先处理点击。'],
            ['Button', '按钮。外观由 default、hover、pressed 三个状态面板组成。'],
            ['ButtonStyle', '普通、悬停和按下时的按钮背景，支持贴图和纯色。'],
            ['ItemRenderer', '按名称、贴图、idAux、页面数据或原生槽位显示物品外观。'],
            ['RenderItem', 'ItemRenderer 接受的物品标识符、贴图、整数 idAux、页面属性或 SlotItem。'],
            ['ItemCell', '显示物品和数量的按钮，空位仍可点击。setSlotStyle(selected) 添加原版格底和高亮。'],
            ['Toggle', '开关。同组互斥；外观由四个状态面板组成。'],

            ['Raw', '原样输出的 JSON UI 元素。'],
        ]],
        ['容器', [
            ['defineContainer', '在页面函数里组合本地开关、说明和真实槽位。返回 ContainerPage。'],
            ['ContainerPage', '声明工作区和容量。setPocketLayout 指定携带版排布，renderFormSlots 只为普通页面复用布局与槽号，setHopper 设置网易方块漏斗权限。'],
            ['HopperRules', '网易方块的静态漏斗规则。input 接受布尔值或按面列出的槽号，output 控制能否从底部漏出。'],
            ['SlotGrid', '从指定槽号开始按行排列。setCellSize、setGap、setBackground 分别设置边长、间距和格底。'],
            ['Slot', '指定槽号的单格，尺寸和格底沿用 SlotGrid 的写法。'],
            ['SlotData', '容器页面中 slot(i) 返回的选中状态、数量文字、物品外观、耐久和储量读数。'],
            ['SlotItem', '原生物品的只读外观。传给 ItemRenderer 或 icon。'],
            ['compileContainer', '编译原生容器。默认生成方块容器，网易独立原生容器用 standalone。'],
            ['mergeContainerFiles', '合并多个容器的界面文件，给同一资源包中的国际版方块生成共用入口。'],
            ['ContainerTarget', '编译目标，取 bedrock 或 netease。'],
            ['CompiledContainer', '方块配置、界面文件、内置贴图和检查结果。server 是可选接入的 BlockSlots 服务端模块源码。'],
            ['CompiledStandaloneContainer', '网易独立容器的 screenName、槽位数、界面文件、内置贴图和检查结果。'],
        ]],
        ['组件', [
            ['Paragraph', '较长的文字。默认软换行：交给游戏折行，调整汉字与英文、数字交界处的间隔。'],
            ['RichText', '按本地条件切换两段图文。国际版表单还可在运行时排版脚本传来的整段文字。'],
            ['RichTextOptions', 'RichText 的像素宽度、行数上限、图标数量上限和行间距。'],
            ['Text', '可插入行内图标的文字，由 bedrock-cui 排版。'],
        ]],
        ['图标', [

            ['icon', '在 Text 中插入物品、贴图或随页面数据切换的图标。'],
            ['GlyphSheet', '一张字形图（emoji 页 E2–F8），用于在运行期文字中显示图标。'],
            ['Glyph', 'GlyphSheet 中的一个图标，转换为字符串即其字符。'],
        ]],
        ['值类型', [
            ['Length', '一个方向上的尺寸：像素、百分比、子控件之和、填满等，可加减像素。'],
            ['Size', '宽与高。'],
            ['Vec2', '二维偏移。'],
            ['Anchor', '锚点，共九个。'],
            ['Color', '颜色。'],
            ['Insets', '内边距：左、上、右、下。'],
            ['Texture', '贴图路径，可附带尺寸与九宫格信息。'],
            ['TextStyle', '文字样式：颜色、阴影、字号、对齐。'],
            ['Justify', '弹性布局主轴方向的分布方式。'],
            ['Align', '弹性布局交叉轴方向的对齐方式。'],
        ]],
        ['界面文件（defineUI）', [
            ['defineUI', '用 id、props、actions 和 page 定义共用页面。网易携带版可另写 pocket。国际版可用 state、computed、methods 和生命周期，界面对象提供 open / patch / nextTick / close / isOpen / on / off。'],
            ['PageFunction', '页面函数接收数据和动作，返回一个控件，通常是 Page。'],
            ['Page', '一页内容；放在页面组中时缺省铺满页面组。'],
            ['Router', '一组子页面，由服务端切换（界面以那一页重新打开，鼠标不动也能连续点击）；startAt(名称)。每个界面最多一个。'],
            ['Tabs', '一组子页面，由客户端切换（表单不关闭）；startAt(名称)。界面重新打开后回到起始的一块。'],
            ['Link', '跳转元素：到某个子页面（new Link(名称) 或 new Link(组名:名称)）；selected 为目标页正在显示时的外观。'],
            ['Back', '跳转元素：返回上一次所在的页（Router）；没有历史时自动隐藏。'],
            ['Prev', '跳转元素：按定义的顺序到上一页；没有上一页时自动隐藏。'],
            ['Next', '跳转元素：按定义的顺序到下一页；没有下一页时自动隐藏。'],
            ['NavButton', 'Link、Back、Prev、Next 的共同父类：按钮的三个状态与 selected。'],
            ['Close', '关闭界面的按钮。在原生容器中使用引擎退出动作。'],
            ['PropSpec', '属性的完整声明支持 type、default、of、max。无需指定默认值时，String、Number、Boolean、Item 可以直接写在 props 中。'],
            ['Item', '用于声明物品属性，可传物品名、贴图路径、完整 idAux 或 { icon, text }。'],
            ['MethodRef', '视图中方法的引用（从视图参数中解构得到），用于 new Button().onClick(方法, …参数)。'],
            ['Screen', 'defineUI() 返回的界面对象：id；行为包脚本中的 open(玩家, props)、patch(玩家, 部分属性)、nextTick(玩家, 回调)、close(玩家)、isOpen(玩家)、on(事件名, 处理函数) / off()；构建时的 build()、previewForm()。'],
        ]],
        ['计时显示', [
            ['Timer', '记录开始时刻与总时长，驱动 ProgressBar 的动画。'],
            ['ProgressBar', '按数值、表达式和原生读数显示进度。timed 从控件创建时计时，国际版表单还可传入脚本计时器。'],
        ]],
        ['动画', [
            ['Anim', '动画（客户端播放）：alpha、offset、size、color、clip（裁剪比例）、wait；then() 串成动画链，loop() 循环，setEasing() 设置缓动。用 setAnims() 加到任何控件上。'],
        ]],
        ['项目配置', [
            ['defineConfig', '定义项目配置（cui.config.mjs）：命名空间、界面、贴图目录、预览数据。bedrock-cui dev 与 useSapdon() 共用。'],
        ]],
        ['表达式与响应式', [
            ['local', '在页面函数中创建客户端开关或单选组。'],
            ['LocalAction', '交给 Button.onClick 的本地动作。'],
            ['ref', '读取已有 JSON UI 绑定，如原生页面代理提供的字段。需要目标界面提供数据源。'],
            ['toggleState', '某个开关是否选中的表达式。'],
            ['Expr', '表达式。编译为 JSON UI 的绑定，由游戏在运行时求值。'],
            ['reactive', '让普通对象和数组支持响应式更新。把返回值交给 open 后，直接修改用到的字段，脚本按页面更新策略处理。'],
            ['signal', '创建一个信号。界面读取的信号变化时，脚本端和网页预览自动安排更新。'],
            ['Signal', '信号。'],
            ['batch', '合并一组信号写入，结束时通知订阅者。'],
            ['computed', '由读取到的信号计算派生值。'],
        ]],
        ['文字与字宽', [
            ['measureText', '模拟游戏的折行，返回各行、宽度与高度。'],
            ['textWidth', '一段文字的宽度（界面像素）。'],
            ['wrapText', '按当前字宽计算每一行（硬换行）。'],
            ['paginate', '长文本分页，默认按安卓字宽计算。'],
            ['autoSpace', '在汉字与英文、数字之间加空格。'],
            ['setMetricsProfile', '切换全局的字宽档案：pc 或 android。'],
            ['withMetricsProfile', '在回调期间使用指定的字宽档案。'],
        ]],
        ['类型', [
            ['DragDirection', "客户端拖动方向：'both'、'horizontal'、'vertical' 或 'none'。"],
            ['ServerPaging', '一个界面的翻页路由表。'],
            ['LintIssue', '静态检查的一项结果：rule、level、path、message。'],
            ['TextureInfo', '贴图信息：size、nineslice、baseSize。'],
            ['MetricsProfile', "字宽档案：'pc' 或 'android'。"],

            ['WrapOptions', 'wrapText() 的选项。'],
            ['PaginateOptions', 'paginate() 的选项。'],
            ['CuiConfig', '项目配置。screens 登记普通页面，containers 登记原生容器。'],
            ['ContainerEntry', '直接传入页面时生成双端方块容器。限定单端时写 page 和 target，网易独立容器还要写 host 为 standalone。'],
            ['InventoryRoute', 'inventoryRoutes 的一项。按平台和库存标识检查原生容器或普通页面是否登记，防止重复接管同一库存。'],
            ['NeteaseOptions', '网易画布的 Python 包目录、模块名和携带版页面。'],
            ['CuiPreviewForm', '预览中某个界面的表单数据：title、text、buttons。'],
            ['CuiScreen', '配置中的一个界面：返回根控件的函数，或 { build, routed }。'],
            ['ScreenOptions', 'defineUI() 的选项。'],
            ['AnimType', '动画的类型。'],
            ['AnimEasing', '动画的缓动方式。'],
            ['ScreenManifest', '界面的清单：props 与按钮的名字及其对应的表单按钮序号。'],
            ['TextMetrics', 'measureText() 的结果：lines、width、height。'],
            ['LengthLike', '数字（像素）或 Length。'],
            ['ExprLike', '表达式，或字符串、数字、布尔等字面值。'],
            ['TextAlign', "文字对齐：'left'、'center'、'right'。"],
            ['InlineIconSize', '行内图标的尺寸：8 或 16。'],
            ['GlyphIconOptions', 'GlyphSheet.icon() 的选项。'],
        ]],
    ]]] },
    { file: 'api-netease.md', title: 'bedrock-cui/netease', intro: '编译网易普通画布。多页项目用 [CuiApp.compileNetease()](api-node.md)，真实槽位用 [原生容器](../container.md)。', modules: [['bedrock-cui/netease', 'src/netease/index.ts', [
        ['单页编译', [
            ['compileNeteaseScreen', '传入 defineUI 返回的页面，生成 JSON UI 和 Python 绑定。需要网易专用集合时可传命名空间和构建函数。见[网易 ModSDK 界面](../netease.md)。'],
            ['NeteaseScreen', '单页编译结果，包括 json、python、screenDef、resourcePath 和 issues。'],
            ['NeteaseBindings', '专用构建函数的参数。field 绑定数据，button 绑定动作，grid 创建原生集合网格。'],
            ['NeteaseField', '按字段名和可选类型读取网易画布数据的函数。'],
        ]],
    ]]] },
    { file: 'api-node.md', title: 'bedrock-cui/node', intro: '构建工具只在 Node.js 中使用。先按[项目配置与编译](../project.md)选择目标，已有项目可直接[接入 Sapdon](../sapdon.md)。', modules: [['bedrock-cui/node', 'src/node/index.ts', [
        ['构建', [
            ['useSapdon', '按项目配置接入 Sapdon 的构建（在 Sapdon 项目的入口文件中调用）。'],
            ['CuiApp', 'fromConfig() 读取项目配置，compile() 和 compileNetease() 分别生成两端的普通页面和原生容器资源。compileContainers(target) 只生成容器，useSapdon() 接入 Sapdon 构建。'],
            ['checkScripts', '对行为包中的脚本做类型检查，返回错误信息。'],
        ]],
        ['资源', [
            ['copyRuntime', '将脚本端运行时复制到指定目录。'],
        ]],
        ['类型', [
            ['CuiCompiled', 'CuiApp.compile() 的结果。'],
            ['ContainerBundle', 'compileContainers(target) 的结果。files 与 textures 合并资源，blocks 和 standalone 按页面 id 保存方块配置、可选服务端模块与独立容器信息。'],
            ['NeteaseBundle', 'CuiApp.compileNetease() 返回的界面、Python 绑定与贴图。'],
            ['NeteaseOptions', '网易画布的 Python 包目录、模块名和携带版页面。'],
            ['SapdonCore', 'useSapdon() 所需的 Sapdon 模块成员。'],
        ]],
    ]]] },
    { file: 'api-runtime.md', title: 'bedrock-cui/runtime', intro: '国际版行为包脚本使用的运行时。见[脚本接入](../runtime.md)。', modules: [
        ['bedrock-cui/runtime', 'src/runtime/index.ts', [
            ['文字', [
                ['softWrap', '软换行：返回交给游戏折行的文字。结果缓存。'],
                ['preWrap', '按 PC 字宽计算每一行，返回以换行符连接的文字。'],
            ['paginate', '长文本分页：按每页可用的高度切分，返回各页的文字；默认按安卓字宽折行。'],
            ['PaginateOptions', 'paginate() 的选项：height（必需）、firstHeight、profile，以及折行的选项。'],
                ['wrapText', '按当前字宽计算每一行。'],
                ['autoSpace', '在汉字与英文、数字之间加空格。'],
                ['measureText', '模拟游戏的折行。'],
                ['textWidth', '一段文字的宽度。'],
                ['setMetricsProfile', '切换全局的字宽档案。'],
                ['withMetricsProfile', '在回调期间使用指定的字宽档案。'],
            ]],
            ['类型', [['SoftWrapOptions', 'softWrap() 的选项。'], ['WrapOptions', 'preWrap() 的选项。'], ['MetricsProfile', "字宽档案：'pc' 或 'android'。"]]],
        ]],
    ] },
    { file: 'api-web.md', title: 'bedrock-cui/web', intro: '把页面放进自己的网页，见[嵌入预览](../preview.md#在网页中嵌入预览)。', modules: [['bedrock-cui/web', 'src/web/index.ts', [
        ['预览', [
            ['mountPreview', '在网页元素中按游戏的规则绘制界面。'],
            ['runScreenInBrowser', '在浏览器中运行界面文件的逻辑（bedrock-cui dev 与手册网站的预览共用）：点击 → 方法 → 重新显示；游戏 API 为模拟对象。'],
            ['ScreenPreviewOptions', 'runScreenInBrowser 的选项包含清单、路由表、初始 props、表单数据、局部更新回调和日志。'],
        ]],
        ['类型', [['PreviewOptions', 'mountPreview() 的选项。'], ['PreviewTexture', '预览使用的贴图：地址与贴图信息。'], ['Preview', 'mountPreview() 的返回值。用 inspectAt(x, y) 检查控件，用 resetToggles() 和 resetDrags() 重置状态，卸载时调用 dispose()。']]],
    ]]] },
    { file: 'api-dom.md', title: 'bedrock-cui/dom', intro: '将组件树渲染为静态 HTML，见[生成普通网页](../web-output.md)。', modules: [['bedrock-cui/dom', 'src/dom/index.ts', [
        ['渲染', [
            ['renderHtml', '将组件树渲染为 HTML 字符串。'],
        ]],
        ['网页专用的元素', [
            ['Link', '链接。'],
            ['Html', '原样插入的 HTML 片段。'],
        ]],
        ['类型', [['RenderHtmlOptions', 'renderHtml() 的选项：assetUrl。']]],
    ]]] },
]

// 仅工具模块可省略辅助函数。根入口与网易画布入口不设例外。
const OMIT = new Map([
    ['bedrock-cui/node', new Set(['decodePng', 'downscaleIcon', 'encodePng', 'inkOf', 'pngSize', 'runtimeFiles', 'textureInfoFrom', 'renderGlyphSheet'])],
    ['bedrock-cui/runtime', new Set(['softWrapText'])],
    ['bedrock-cui/web', new Set(['drawText', 'PixelFonts', 'mountDevtools', 'loadPixelFonts'])],
    ['bedrock-cui/dom', new Set(['cssLength', 'formatCodesToHtml'])],
])

const files = PAGES.flatMap((p) => p.modules.map(([, f]) => path.join(root, f)))
const program = ts.createProgram(files, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, strict: true, skipLibCheck: true })
const checker = program.getTypeChecker()

const KIND = [
    [ts.SymbolFlags.Class, '类'], [ts.SymbolFlags.Function, '函数'], [ts.SymbolFlags.Enum, '枚举'],
    [ts.SymbolFlags.Interface, '接口'], [ts.SymbolFlags.TypeAlias, '类型'], [ts.SymbolFlags.Variable, '常量'],
]

let problems = 0
for (const page of PAGES) {
    let md = `# ${page.title}\n\n${page.intro}\n\n本页由 \`scripts/gen-api-reference.mjs\` 生成并与源码核对。详细用法见指南中的相关章节。\n`
    for (const [name, file, sections] of page.modules) {
        const sf = program.getSourceFile(path.join(root, file))
        const exported = new Map(checker.getExportsOfModule(checker.getSymbolAtLocation(sf)).map(e => [e.name, e]))
        if (page.modules.length > 1) md += `\n## ${name}\n`
        const documented = new Set()
        for (const [title, entries] of sections) {
            md += `\n${page.modules.length > 1 ? '###' : '##'} ${title}\n\n| 名称 | 种类 | 说明 |\n|---|---|---|\n`
            for (const [n, text] of entries) {
                const symbol = exported.get(n)
                if (!symbol) { console.error(`✗ ${name} 没有导出 ${n}`); problems++; continue }
                if (documented.has(n)) { console.error(`✗ ${name} 的参考重复列出 ${n}`); problems++ }
                documented.add(n)
                const sym = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol
                const typeOnly = symbol.declarations?.some(d => ts.isExportSpecifier(d) && (d.isTypeOnly || d.parent.parent.isTypeOnly))
                const kind = typeOnly && (sym.flags & ts.SymbolFlags.Value) ? '仅类型' : KIND.find(([f]) => sym.flags & f)?.[1] ?? '—'
                md += `| \`${n}\` | ${kind} | ${text.replace(/\|/g, '\\|')} |\n`
            }
        }
        for (const n of exported.keys()) if (!documented.has(n) && !OMIT.get(name)?.has(n)) {
            console.error(`✗ ${name} 的导出 ${n} 缺少参考说明`)
            problems++
        }
    }
    fs.writeFileSync(path.join(out, page.file), md)
    console.log(`${page.file}：${(md.match(/^\| `/gm) ?? []).length} 项`)
}
if (problems) process.exit(1)
