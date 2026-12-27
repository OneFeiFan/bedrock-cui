// 测试书的目录、翻页和物品详情都使用客户端导航。背包数据只在打开时读取。
import { softWrap } from 'bedrock-cui/runtime'
import {
    Anchor, Button, Close, Color, Draggable, GlyphSheet, Image, Insets, Item, ItemRenderer,
    Label, Length, Link, Page, Panel, Paragraph, Size, Tabs, Text, TextStyle, Texture,
    defineUI, icon, local, paginate, textWidth,
} from 'bedrock-cui'

export const T = {
    book: 'textures/cui_test/book', line: 'textures/cui_test/line', rowHover: 'textures/cui_test/row_hover',
    arrowL: 'textures/cui_test/arrow_left', arrowLH: 'textures/cui_test/arrow_left_hover',
    arrowR: 'textures/cui_test/arrow_right', arrowRH: 'textures/cui_test/arrow_right_hover',
    tab: 'textures/cui_test/tab', tabHover: 'textures/cui_test/tab_hover',
    cell: 'textures/ui/cell_image', highlight: 'textures/ui/highlight_slot', purple: 'textures/ui/purpleBorder',
    sword: 'textures/items/diamond_sword', diamond: 'textures/items/diamond', stick: 'textures/items/stick', book_item: 'textures/items/book_normal',
    ruler: 'textures/cui_test/ruler', teal: 'textures/cui_test/teal_bg', paper: 'textures/items/paper', name_tag: 'textures/items/name_tag', map: 'textures/items/map_empty', emerald: 'textures/items/emerald', writable: 'textures/items/book_writable',
}
const TITLE = Color.fromJSON([0.24, 0.13, 0.03]), BODY = Color.fromJSON([0.27, 0.19, 0.11]), WHITE = Color.WHITE, GRAY = Color.fromJSON([0.67, 0.67, 0.67])
const { TOP_LEFT, TOP_CENTER, TOP_RIGHT, CENTER_LEFT } = Anchor
/** 父控件宽 / 高的百分之百 */
const FULL = Length.pct(100)

/** 运行期文字的样例（预览用；真机由脚本按玩家背包生成） */
const RUNTIME_SAMPLE = '§6Steve§r 的背包（4 种物品）：\n§8diamond_sword §0×1§8、§8diamond §0×3§8、§8stick §0×12§8、§8oak_planks §0×64\n§2这段文字由脚本在运行期生成：背包里一共 4 种物品，其中钻石有 3 个，每 2 个钻石加 1 根木棍可以合成 1 把钻石剑。'

class Title extends Panel {
    constructor(text) {
        super()
        this.setSize(FULL, 18).setAnchor(TOP_LEFT)
        this.add(new Label(text).setColor(TITLE).setAnchor(TOP_CENTER).setOffset(0, 3))
        this.add(new Image(T.line).setKeepRatio(false).setSize(FULL.minus(24), 1).setAnchor(TOP_CENTER).setOffset(0, 15))
    }
}

/**
 * 正文说明：CUI 预折行（Paragraph：按字断行、避头尾），宽 = 书页内容区 110。
 * 不交给游戏折行——游戏只在空格处换行，中英混排会折出很短的行（真机 1.23.0「页首有一张 1」；lint engine-wrap-short-line）
 */
class Body extends Paragraph {
    constructor(text, y = 22) {
        super(text, 110)
        this.setColor(BODY).setAnchor(TOP_LEFT).setOffset(0, y)
    }
}

class Side extends Panel {
    // 安全区：左右各 3 像素、底部让出翻页箭头（9 像素：小箭头画在 161–171）；contain = 内容不得越出（lint 按排版结果检查）
    constructor(side) {
        super()
        this.setSize(116, 160).setAnchor(TOP_LEFT).setOffset(side === 'L' ? 14 : 142, 10).setPadding(Insets.of(3, 0, 3, 9)).setContain()
    }
}

function entry(key, image, title, y) {
    const link = new Link(key).setName('entry_' + key).setRect(0, y, FULL, 18)
    link.hover.add(new Image(T.rowHover).setSize(Size.full()).setKeepRatio(false))
    return link.add(
        new ItemRenderer(image).setRect(3, 1, 16, 16).setLayer(2),
        new Label(title).setColor(BODY).setAnchor(CENTER_LEFT).setOffset(23, 0).setLayer(2),
    )
}

function arrow(to, dir) {
    const left = dir === 'left'
    const link = new Link(to).setRect(left ? 14 : 236, 160, 22, 12)
    link.default.add(new Image(left ? T.arrowL : T.arrowR).setSize(16, 10))
    link.hover.add(new Image(left ? T.arrowLH : T.arrowRH).setSize(16, 10))
    return link
}

function ingredient(image, name, hint, y, size = 20) {
    const side = size - 4
    const link = new Link('details:sword').setRect(size === 36 ? 37 : 35, y, size, size)
    link.add(new Image(T.cell).setSize(Size.full()), new ItemRenderer(image).setSize(side, side).setLayer(2))
    link.hover.add(
        new Image(T.highlight).setSize(side, side).setLayer(3).setAlpha(0.4),
        new Image(T.purple).setKeepRatio(false).setRect(size + 2, -2, 84, 32).setLayer(30).allowOverflow().add(
            new Label(name).setRect(6, 5, 72, 10).setColor(WHITE),
            new Label(hint).setRect(6, 17, 72, 10).setColor(GRAY).setLocalize(false),
        ),
    )
    return link
}

function details(hints) {
    // 透明的同页链接拦住点击，避免点到详情下方的书页。
    const close = new Link('details:none').setName('dismiss_recipe').setRect(102, 73, 40, 14)
    close.default.add(new Label('关闭'))
    close.hover.add(new Label('§e关闭'))
    return new Page().add(
        new Link('details:sword').setSize(Size.full()),
        new Image(T.purple).setKeepRatio(false).setSize(150, 92).setLayer(2).add(
            new Label('钻石剑 · 合成材料').setRect(8, 8, 134, 10),
            ['钻石剑', '钻石 ×2', '木棍 ×1'].map((name, i) => [
                new Label(name).setRect(8, 26 + 15 * i, 54, 10),
                new Label(hints[i]).setRect(66, 26 + 15 * i, 76, 10).setLocalize(false),
            ]),
            close,
        ),
    )
}

function bookPage({ hints, inventory, wrapped, icons }) {
    const pages = {}
    const home = new Page()
    pages.home = home
    home.add(new Side('L').add(new Title('文本测试'),
        entry('twrap', T.paper, '折行对比', 20),
        entry('trich', T.name_tag, '富文本', 38),
        entry('truler', T.map, '字宽标尺', 56),
        entry('tlong0', T.writable, '长文本分页', 74),
        entry('trun', T.emerald, '运行期长文本', 92),
        entry('tspecial', T.name_tag, '特殊字符', 110),
        entry('tsoft', T.writable, '软换行', 128)))
    home.add(new Side('R').add(new Title('目录'),
        entry('sword', T.sword, '钻石剑', 20),
        entry('diamond', T.diamond, '钻石', 38),
        entry('about', T.book_item, '使用说明', 56),
        entry('tlayer', T.paper, '图文叠放', 74),
        entry('tinline', T.emerald, '行内图标（Text）', 92),
        entry('tdrag', T.map, '原生拖动', 110),
        entry('ticon', T.book_item, '物品图标', 128)))
    home.add(arrow('sword', 'right'))

    // 钻石剑
    const sword = new Page()
    pages.sword = sword
    sword.add(new Side('L').add(new Title('钻石剑'),
        ingredient(T.sword, '钻石剑', hints[0], 24, 36).setName('sword_recipe'),
        new Body('悬停查看背包数量。点图标打开配方详情。', 68)))
    sword.add(new Side('R').add(new Title('合成'),
        ingredient(T.diamond, '钻石', hints[1], 24),
        ingredient(T.diamond, '钻石', hints[1], 44),
        ingredient(T.stick, '木棍', hints[2], 64)))
    sword.add(arrow('home', 'left'), arrow('diamond', 'right'))

    // 钻石
    const diamond = new Page()
    pages.diamond = diamond
    diamond.add(new Side('L').add(new Title('钻石'), new Body('这一页从目录、上一页箭头都能到达：两个入口共用一个页面。')))
    diamond.add(new Side('R').add(new Title('说明'), new Body('右下箭头打开说明，左下箭头回钻石剑页。')))
    diamond.add(arrow('sword', 'left'), arrow('about', 'right'))

    // 使用说明
    const about = new Page()
    pages.about = about
    about.add(
        new Side('L').add(new Title('本地翻页'), new Body('点右侧书签回到目录。目录、箭头和物品详情都在本次打开的书里切换。')),
        new Side('R').add(new Title('背包快照'), new Body('物品数量来自打开时的背包。关闭书本后再打开，即可读取新的数量。')),
        arrow('diamond', 'left'),
    )
    buildTextPages(pages, inventory, wrapped, icons)

    const bookmark = new Link('book:home').setName('bookmark').setRect(266, 14, 22, 18)
    bookmark.default.add(new Image(T.tab).setSize(20, 16))
    bookmark.hover.add(new Image(T.tabHover).setSize(20, 16))
    bookmark.add(new ItemRenderer(T.book_item).setSize(10, 10).setOffset(-2, 0).setLayer(2))
    const routes = Object.fromEntries(Object.entries(pages).map(([key, page]) => [key, () => page]))
    buildDragPages(routes)
    return new Page().setSize(290, 180).add(
        new Image(T.book).setRect(0, 0, 272, 180),
        new Tabs(routes).setName('book').setRect(0, 0, 272, 180).setLayer(1),
        bookmark.setLayer(2),
        new Tabs({ none: () => new Page(), sword: () => details(hints) })
            .setName('details').setRect(0, 0, 272, 180).setLayer(40),
        new Close().setRect(248, 3, 14, 14).setLayer(60).add(new Label('§4×')),
    )
}

export default defineUI({
    id: 'cui_ui:toggle_test',
    props: {
        hints: { type: Array, max: 3, default: ['背包数量 1', '背包数量 3', '背包数量 12'] },
        inventory: { type: String, default: RUNTIME_SAMPLE },
        icons: { type: Array, of: Item, max: 4, default: [
            { text: '钻石', icon: T.diamond },
            { text: '草方块', icon: 'minecraft:grass_block' },
            { text: '书本', icon: T.book },
            '纯文字',
        ] },
    },
    computed: { wrapped() { return softWrap(this.inventory, 110) } },
    page: bookPage,
})

function buildDragPages(pages) {
    const fill = (color) => new Image(Texture.SOLID).setSize(Size.full()).setColor(color)
    const frame = (height, y) => new Panel().setSize(110, height).setAnchor(TOP_LEFT).setOffset(0, y).setClip()
        .add(fill(Color.hex('#c0b18d')))
    /** @param {string} caption @param {number} width @param {number} height @param {import('bedrock-cui').DragDirection} [direction] */
    const surface = (caption, width, height, direction = 'both') => new Draggable().setSize(width, height).setAnchor(TOP_LEFT).setDragDirection(direction)
        .add(fill(Color.hex('#263544')), new Label(caption).setColor(WHITE).setFontScale(0.75).setAnchor(TOP_LEFT).setOffset(4, 4))
    // 非单选开关提供可见的点击反馈，不触发表单重开，便于检查拖动后的命中位置。
    const probe = (name) => {
        const checked = local(false)
        return new Button().setName('drag_probe_' + name).setSize(44, 16).setAnchor(TOP_LEFT)
            .onClick(checked.toggle).add(
                fill(Color.hex('#685840')),
                fill(Color.hex('#386b45')).setVisible(checked.value).setLayer(1),
                new Label('点我').setVisible(checked.value.not()).setLayer(2),
                new Label('已选中').setName('probe_selected_' + name).setVisible(checked.value).setLayer(2),
            )
    }

    pages.tdrag = () => {
        const drag = new Page()
        // 大画布故意越出视口；外层裁剪控制显示范围，allowOverflow 避免安全区检查误报。
        const map = surface('双轴背景', 164, 112).setName('drag_both').setOffset(-18, -10).allowOverflow()
        map.children[1].setOffset(28, 16)
        for (let x = 24; x < 164; x += 24) map.add(new Image(Texture.SOLID).setColor(Color.hex('#405566')).setSize(1, 112).setAnchor(TOP_LEFT).setOffset(x, 0))
        for (let y = 24; y < 112; y += 24) map.add(new Image(Texture.SOLID).setColor(Color.hex('#405566')).setSize(164, 1).setAnchor(TOP_LEFT).setOffset(0, y))
        map.add(probe('both').setOffset(44, 42), new Label('终点').setColor(WHITE).setAnchor(TOP_LEFT).setOffset(126, 88))
        drag.add(new Side('L').add(new Title('双轴与子按钮'), frame(74, 24).add(map),
            new Body('拖背景：双轴移动。\n点按钮：切换选中。', 106)))
        drag.add(new Side('R').add(new Title('单轴对照'),
            frame(34, 24).add(surface('水平', 60, 20, 'horizontal').setName('drag_horizontal').setOffset(6, 7)),
            new Body('只能水平移动。', 62),
            frame(44, 84).add(surface('垂直', 40, 20, 'vertical').setName('drag_vertical').setOffset(35, 5)),
            new Body('只能垂直移动。', 132)))
        drag.add(arrow('home', 'left'), arrow('tdragbounds', 'right'))

        return drag
    }

    pages.tdragbounds = () => {
        const bounds = new Page()
        // 从零 offset 开始：原生 contained 约束的是独立的累计位移，不适合包住更大的地图。
        bounds.add(new Side('L').add(new Title('contained 边界'),
            frame(74, 24).add(surface('边界', 40, 22).setName('drag_contained').setDragContained()),
            new Body('从左上向右下拖动；到边缘应停止。', 106)))
        bounds.add(new Side('R').add(new Title('关闭拖动'),
            frame(74, 24).add(surface('none', 90, 50, 'none').setName('drag_none').setOffset(10, 10).add(probe('none').setOffset(23, 24))),
            new Body('子按钮仍可点击。', 106),
            new Label('重开书本后位移归零。').setColor(BODY).setFontScale(0.6).setAnchor(TOP_LEFT).setOffset(0, 144)))
        return bounds.add(arrow('tdrag', 'left'), arrow('home', 'right'))
    }
}

// ───────────── 文本测试 ─────────────

/** 一段跨行的富文本：颜色 / 粗体跨过折行点、英文单词、引号、句读 */
export const SAMPLE = '§2绿色开头的一段文字会跨过好几行，看看§c红色§2在引擎自动折行后会不会延续。英文 Minecraft Bedrock 不应被拆开，标点「引号」、句号。逗号，都要看位置。§l粗体也要延续到下一行吗？§r最后恢复普通。'

/** 长文本（分页用）：几段带颜色的说明 */
export const LONG = [
    '§6第一章 · 关于这本书§r',
    '这是一段用来测试长文本分页的文字。CUI 会先按字宽表把文字折成行（避头尾、中英文之间留空），再按每页能放下的行数切成若干页，每页一个段落。§9换页时颜色会在新页开头补上§r，所以跨页的§c红色句子在下一页§r也不会丢掉颜色。',
    '',
    '§6第二章 · 折行规则§r',
    '英文单词（例如 Minecraft、Bedrock Edition、JSON UI）不会被拆开；句号、逗号这类标点不会出现在行首；左括号「与左引号」不会留在行尾。§l粗体字更宽，§r折行时会按粗体的宽度计算。',
    '',
    '§6第三章 · 运行期文字§r',
    '背包内容由脚本在打开时传入。打开「运行期长文本」页，左侧是游戏直接折行的结果，右侧是脚本先做软换行的结果。',
    '',
    '§6第四章 · 结尾§r',
    '如果你读到了这里，说明分页、翻页箭头与页码都正常工作。§a谢谢测试！',
].join('\n')

/** 字宽标尺：每行一串字符 + 下面一把刻度尺（每 10 像素一根长刻度）；右边灰字是 CUI 的估计宽度 */
// 左页纯 ASCII（Minecraft 字体），右页含汉字（整段 Unifont）；右边灰字是 CUI 按规则算的宽度
const RULER_ROWS_L = ['Il!.,;:|', 'kfkf<><>', '[](){}"*', '~~~~~~~~', 'Hello World', '§lBold Text', 'mmmmmmmmmm', '#$%&+=?/']
// ───────────── 字形图标（emoji 字形页 font/glyph_E2.png，构建时自动生成）：服务端运行期文字里显示图标 ─────────────
// 16 高、以文字行为中心（真机 1.17.0），配合 setLineSpacing(6) 不压行。构建时确定的文字用行内图标（Text + icon()，下面的 II）。
export const GLYPHS = new GlyphSheet('E2')
export const GI = {
    SWORD: GLYPHS.icon('diamond_sword', T.sword, { ink: [0, 16] }),
    DIAMOND: GLYPHS.icon('diamond', T.diamond, { ink: [2, 12] }),
}
/** 字形采样（60 个）：常用中文标点、括号、引号、全角符号 / 数字 / 字母，再加几个常见汉字对照 */
export const SAMPLE_CHARS = [...'，。、；：？！…—～·「」『』（）《》〈〉【】“”‘’％＋－＝×÷＃＆＊＠／０１２３４５６ＡＢＣａｂｃ一二三中国人口日月']
if (SAMPLE_CHARS.length < 60) throw new Error(`字形采样不足 60 个：${SAMPLE_CHARS.length}`)

/** 行内图标（Text 用）：真正的图片控件，8×8 与文字同高；SWORD_L 16×16 */
export const II = {
    SWORD: icon(T.sword), DIAMOND: icon(T.diamond), STICK: icon(T.stick), BOOK: icon(T.book_item),
    SWORD_L: icon(T.sword, 16),
}
const RULER_ROWS_R = ['钻石剑钻石剑钻石剑钻', 'abc 中文 xyz', '中一二三十口日', '，。、；：！？', '「引号」（括号）', '§l粗体钻石剑', '背包里有 12 个', '§oitalic 斜体']

class RulerRow extends Panel {
    constructor(text, y) {
        super()
        this.setSize(FULL, 15).setAnchor(TOP_LEFT).setOffset(0, y)
        this.add(new Label(text).setColor(BODY).setAnchor(TOP_LEFT))
        this.add(new Image(T.ruler).setSize(101, 5).setAnchor(TOP_LEFT).setOffset(0, 9))
        this.add(new Label(`§8${textWidth(text)}`).setFontScale(0.75).setAnchor(TOP_RIGHT).setOffset(-2, 0))
    }
}

/**
 * 颜色样例：深色底（浅色字在米黄纸上看不清）。文字是底板图片的**子元素**——
 * 真机 1.3.0：文字与底板作为同层兄弟时整块不见了（被底板盖住），子元素的写法（提示框、弹层）一直正常。
 */
class Swatches extends Panel {
    constructor(codes, y, height) {
        super()
        this.setSize(FULL, height).setAnchor(TOP_LEFT).setOffset(0, y)
        const bg = new Image(T.purple).setSize(Size.full())
        codes.forEach((c, i) => bg.add(new Label(`§7${c} §${c}示例Ab`).setShadow().setAnchor(TOP_LEFT).setOffset(6 + (i % 2) * 52, 5 + Math.floor(i / 2) * 10)))
        this.add(bg)
    }
}

/** 特殊字符：左边原样输出（绕过编译器的保护），右边经编译器处理（# / $ 开头补 §r） */
const SPECIAL = ['#abc', '$abc', 'a#b$c', '100%', 'a%b%c', '%s %d %%', '&+=?/', '@abc']
function buildSpecialPage(page) {
    const row = (i, text, raw) => {
        const label = new Label(text).setColor(BODY).setAnchor(CENTER_LEFT).setOffset(12, 0)
        if (raw) label.setRaw('text', text)
        return new Panel().setSize(FULL, 12).setAnchor(TOP_LEFT).setOffset(0, 22 + i * 15)
            .add(new Label(`§8${i + 1}`).setAnchor(CENTER_LEFT), label)
    }
    page.add(new Side('L').add(new Title('原样输出'), SPECIAL.map((t, i) => row(i, t, true))))
    page.add(new Side('R').add(new Title('CUI 处理后'), SPECIAL.map((t, i) => row(i, t, false))))
}

// 显式设置层级，保证图标和文字始终画在底图上。
function buildLayerTest(page) {
    const badge = (texture, image, title, y) => new Panel().setRect(0, y, 110, 24).add(
        new Image(texture).setSize(Size.full()).setKeepRatio(false),
        new ItemRenderer(image).setRect(5, 4, 16, 16).setLayer(1),
        new Label(title).setColor(WHITE).setRect(26, 7, 80, 10).setLayer(2),
    )
    page.add(
        new Side('L').add(new Title('图文叠放'),
            badge(T.purple, T.sword, '钻石剑', 26),
            badge(T.teal, T.diamond, '钻石', 56),
            badge(T.purple, T.stick, '木棍', 86)),
        new Side('R').add(new Title('设置层级'),
            new Body('底图使用默认层级。图标设置为第 1 层，文字设置为第 2 层。两种底图上的文字都应清晰可读。')),
    )
}

function buildSoftWrapTest(page) {
    const sample = '§2背包里有 11 种物品。合成 1 把钻石剑需要 2 颗钻石和 1 根木棍。'
    page.add(
        new Side('L').add(new Title('构建时换行'),
            new Paragraph(sample, 110).setAnchor(TOP_LEFT).setOffset(0, 24),
            new Body('Paragraph 适用于固定文案。这里的宽度设为 110。', 92)),
        new Side('R').add(new Title('脚本软换行'),
            new Label(softWrap(sample, 110)).setRect(0, 24, 110, 64),
            new Body('拿到文字后调用 softWrap，再交给 Label。打开背包示例可以对照实际数据。', 92)),
    )
}

function buildTextPages(pages, inventory, wrapped, icons) {
    const chain = ['twrap', 'trich', 'truler']
    /** 一段由 CUI 预折行的文字，放在 (0, y) */
    const paragraph = (text, y, color = BODY) => new Paragraph(text, 110).setColor(color).setAnchor(TOP_LEFT).setOffset(0, y)
    /** 一段由游戏折行的文字（宽 = 父控件、高按内容） */
    const engineText = (text, y) => new Label(text).setColor(BODY).setSize(FULL, Length.auto()).setAnchor(TOP_LEFT).setOffset(0, y)
    // 折行对比
    const wrap = new Page()
    pages.twrap = wrap
    wrap.add(new Side('L').add(new Title('引擎自动折行'), engineText(SAMPLE, 22)))
    wrap.add(new Side('R').add(new Title('CUI 软换行'), paragraph(SAMPLE, 22)))
    // 富文本
    const rich = new Page()
    pages.trich = rich
    const at = (label, x, y) => label.setAnchor(TOP_LEFT).setOffset(x, y)
    rich.add(new Side('L').add(new Title('颜色代码 0–f'), new Swatches('0123456789abcdef'.split(''), 22, 90)))
    rich.add(new Side('R').add(new Title('基岩版独有 + 格式'), new Swatches('ghijmnpqstuv'.split(''), 22, 70),
        paragraph('§l粗体 Bold§r  §o斜体 Italic§r\n§c红§l红粗§9蓝粗§r普通', 94),
        // 将混淆字符放进单独的 ASCII 文本框。
        at(new Label('§kabcdefgh').setColor(BODY), 0, 116),
        at(new Label('§8← 纯英文乱码'), 52, 116),
        at(new Label('§8混淆字符单独排版'), 0, 130)))
    // 字宽标尺
    const ruler = new Page()
    pages.truler = ruler
    ruler.add(new Side('L').add(new Title('字宽标尺'), RULER_ROWS_L.map((t, i) => new RulerRow(t, 20 + i * 15))))
    ruler.add(new Side('R').add(new Title('字宽标尺（续）'), RULER_ROWS_R.map((t, i) => new RulerRow(t, 20 + i * 15))))
    // 长文本分页：每页 = 半边书页（标题下 22 起，到翻页箭头上方，约 12 行）
    const chunks = paginate(LONG, 110, { height: 120, firstHeight: 120 })
    const spreads = Math.ceil(chunks.length / 2)
    for (let s = 0; s < spreads; s++) {
        const key = `tlong${s}`
        chain.push(key)
        const page = new Page()
        pages[key] = page
        for (const [side, k] of [['L', 2 * s], ['R', 2 * s + 1]]) {
            if (k >= chunks.length) continue
            page.add(new Side(side).add(new Title(`长文本 ${k + 1} / ${chunks.length}`), engineText(chunks[k], 22)))
        }
    }
    chain.push('trun')
    const runtimeText = value => new Panel().setRect(0, 22, 110, 129).setClip().add(
        new Label(value).setColor(BODY).setRect(0, 0, 110, 129).setLocalize(false))
    pages.trun = new Page().add(
        new Side('L').add(new Title('运行期：游戏折行'), runtimeText(inventory)),
        new Side('R').add(new Title('运行期：软换行'), runtimeText(wrapped)),
    )
    // 特殊字符、叠放顺序
    chain.push('tspecial')
    pages.tspecial = new Page()
    buildSpecialPage(pages.tspecial)
    chain.push('tsoft')
    pages.tsoft = new Page()
    buildSoftWrapTest(pages.tsoft)
    chain.push('ticon')
    pages.ticon = new Page().add(
        new Side('L').add(new Title('物品图标'), icons.map((item, i) => [
            new ItemRenderer(item).setRect(0, 24 + i * 20, 16, 16),
            new Label(item).setRect(20, 27 + i * 20, 90, 10).setColor(BODY),
        ])),
        new Side('R').add(new Title('图标来源'), new Body('钻石使用原版贴图，草方块使用物品标识符，书本使用项目贴图。最后一行只显示文字。')))
    chain.push('tlayer')
    pages.tlayer = new Page()
    buildLayerTest(pages.tlayer)
    // 行内图标（Text）：图标是真正的图片控件，与文字同高、清晰、颜色正确；折行 / 行高 / 样式延续由 CUI 排版
    chain.push('tinline')
    const inlinePage = new Page()
    pages.tinline = inlinePage
    const BODY_STYLE = TextStyle.of(BODY), TITLE_STYLE = TextStyle.of(TITLE)
    inlinePage.add(new Side('L').add(new Title('行内图标'),
        new Text(`合成钻石剑：工作台中间一列放 ${II.DIAMOND}${II.DIAMOND}，下面放 ${II.STICK}，得到 ${II.SWORD}。附魔台旁放满 ${II.BOOK} 书架能提高附魔等级；耐久快用尽时，在铁砧上用 ${II.DIAMOND} 修复。`, 110, BODY_STYLE).setAnchor(TOP_LEFT).setOffset(0, 22),
        new Text(`§c红色 ${II.DIAMOND} 仍是红色§r，§l粗体 ${II.STICK} 仍是粗体§r，普通 abc ${II.SWORD} xyz`, 110, BODY_STYLE).setAnchor(TOP_LEFT).setOffset(0, 96)))
    inlinePage.add(new Side('R').add(new Title('大图标 · 运行期文字'),
        new Text(`${II.SWORD_L} §l钻石剑§r 这一行有 16 高的图标，自动加高。`, 110, TITLE_STYLE).setAnchor(TOP_LEFT).setOffset(0, 22),
        engineText(`§8字形图标§r\n${GI.DIAMOND} 钻石 ×3\n${GI.SWORD} 钻石剑 ×1`, 62).setLineSpacing(6),
        // 运行期文字高 = 3 行 × (10 + 6) = 48（line_padding：每行都多占 6，真机 1.20.0）→ 62–110，说明放在 114
        new Body('§8字形高 16 像素。行距增加 6 像素后，图标不会压住下一行。', 114)))
    // 字形采样：常用标点 / 符号按 2 倍字号排成网格（每个点阵格子 = 1 界面像素），截图后逐格还原游戏的点阵、与 Unifont 比较
    chain.push('tsample')
    const samplePage = new Page()
    pages.tsample = samplePage
    const grid = (chars) => chars.map((ch, i) => at(new Label(ch).setColor(BODY).setFontScale(2), (i % 5) * 22, 20 + Math.floor(i / 5) * 20))
    samplePage.add(new Side('L').add(new Title('字形采样 1'), grid(SAMPLE_CHARS.slice(0, 30))))
    samplePage.add(new Side('R').add(new Title('字形采样 2'), grid(SAMPLE_CHARS.slice(30, 60))))
    // 文本页之间的箭头
    chain.forEach((key, i) => {
        const page = pages[key]
        page.add(arrow(i === 0 ? 'home' : chain[i - 1], 'left'))
        if (i < chain.length - 1) page.add(arrow(chain[i + 1], 'right'))
    })
}
