import { Anchor, Back, Color, Label, Link, Next, Prev, Router, defineUI, Page } from 'bedrock-cui'
import { backdrop, closeButton } from '../../vanilla.mjs'

const INK = Color.hex('#3c2814')
function look(button, text, width = 60) {
    button.default.add(new Label(text).setColor(INK))
    button.hover.add(new Label('§e' + text))
    return button.setSize(width, 14)
}

// 子页面：标题与三个跳转（首页的「上一页」、末页的「下一页」自动隐藏，没有历史时「返回」自动隐藏）
const Chapter = (title) => () => new Page().add(
    new Label(title).setColor(INK).setAnchor(Anchor.TOP_CENTER).setOffset(0, 12),
    look(new Back(), '< 返回').setAnchor(Anchor.BOTTOM_LEFT).setOffset(8, -8),
    look(new Prev(), '上一页').setAnchor(Anchor.BOTTOM_CENTER).setOffset(-34, -8),
    look(new Next(), '下一页 >').setAnchor(Anchor.BOTTOM_RIGHT).setOffset(-8, -8),
)

function Home() {
    return new Page().add(
        new Label('目录（点任一条进入）').setColor(INK).setAnchor(Anchor.TOP_CENTER).setOffset(0, 12),
        look(new Link('p1'), '· 第 1 页', 80).setAnchor(Anchor.TOP_LEFT).setOffset(20, 34),
        look(new Link('p3'), '· 第 3 页', 80).setAnchor(Anchor.TOP_LEFT).setOffset(20, 52),
    )
}

// 需要返回历史时用 Router。单纯的本地翻页见 toggle-book.mjs。
function Lab() {
    return new Page().setSize(220, 110).add(
        backdrop(),
        look(new Link('home'), '目录', 30).setAnchor(Anchor.TOP_LEFT).setOffset(6, 4),        // 公共部分
        closeButton(),
        new Router({ home: Home, p1: Chapter('第 1 页'), p2: Chapter('第 2 页'), p3: Chapter('第 3 页') }).setLayer(1),
    )
}

export default defineUI({ id: 'cui_ui:pages_lab', page: Lab })
