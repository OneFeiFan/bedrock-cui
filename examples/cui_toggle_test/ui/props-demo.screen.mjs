// 界面模型的真机验证：数据（props）、逻辑（state、computed、methods、onClose）与视图写在一个文件里
import { Anchor, Button, ButtonStyle, Close, Color, defineUI, Image, Item, ItemRenderer, Label, Page, ProgressBar, Size, Texture, Timer } from 'bedrock-cui'

const INK = Color.hex('#3c2814')
const style = new ButtonStyle({
    default: Texture.of('textures/ui/purpleBorder').withNineslice(4),
    hover: Color.hex('#6040a0'),
})

function action(handler, text, anchor, x) {
    const button = new Button().onClick(handler).setStyle(style).setSize(70, 18).setAnchor(anchor).setOffset(x, -10)
    button.default.add(new Label(text))
    button.hover.add(new Label('§e' + text))
    button.pressed.add(new Label('§e' + text))
    return button
}

export default defineUI({
    id: 'cui_ui:props_demo',

    // 脚本传入的数据：手持绿宝石打开时，脚本传入 item
    props: {
        item: { type: Item, default: { text: '钻石', icon: 'textures/items/diamond' } },
    },

    // ———— 逻辑：在游戏中运行 ————
    state() {
        return { n: 0, countdown: Timer.idle(5) }          // 点了几次「点我」；5 秒的计时（进度条显示）
    },
    computed: {
        greeting() { return this.n === 0 ? '欢迎！点「点我」试试' : `点了 ${this.n} 次` },
        vip() { return this.n % 2 === 1 },                 // 奇数次时显示「★ 会员」
        goods() { return [{ text: `绿宝石 ×${this.n + 1}`, icon: 'textures/items/emerald' }, { text: '金锭', icon: 'textures/items/gold_ingot' }, '第 3 项（没有图标）'] },
    },
    methods: {
        // 事件总线：和游戏打交道的事交给脚本（脚本中 propsDemo.on('hello', …)）
        hello() { this.n += 1; this.emit('hello', this.n) },
        // this.mc：逻辑中直接使用游戏的脚本 API（@minecraft/server）
        apple() { this.player.getComponent('minecraft:inventory')?.container?.addItem(new this.mc.ItemStack('minecraft:apple', 1)) },
        // 计时：计时器只记开始的时刻，进度条由客户端的动画推进，计时期间不刷新界面（早期每秒刷新的做法会吞点击，已废弃）
        start() { this.countdown = this.countdown.start() },
    },
    onClose() {
        this.player.sendMessage(`[props 演示] 已关闭，共点了 ${this.n} 次`)
    },

    // ———— 视图：构建时运行 ————

    page({ greeting, item, goods, vip, countdown, hello, start, apple }) {
        // 同一个值同时提供物品外观和旁边的文字，纯文字项保留对齐。
        const row = (value, y) => [
            new ItemRenderer(value).setRect(12, y, 16, 16),
            new Label(value).setColor(INK).setRect(34, y + 4, 150, 10),
        ]
        const close = new Close().setSize(12, 12).setAnchor(Anchor.TOP_RIGHT).setOffset(-6, 6)
        close.default.add(new Label('§4x'))
        close.hover.add(new Label('§cx'))

        return new Page().setSize(240, 170).add(
            new Image('textures/ui/dialog_background_opaque').setSize(Size.full()),
            new Label(greeting).setColor(INK).setSize(200, 10).setAnchor(Anchor.TOP_LEFT).setOffset(12, 10),
            new Label('§6★ 会员').setSize(50, 10).setAnchor(Anchor.TOP_RIGHT).setOffset(-24, 10).setVisible(vip),
            ...row(item, 28),
            ...goods.flatMap((g, i) => row(g, 54 + i * 22)),
            new ProgressBar(countdown).setSize(90, 6).setAnchor(Anchor.BOTTOM_RIGHT).setOffset(-12, -32),
            action(hello, '点我', Anchor.BOTTOM_LEFT, 12),
            action(apple, '给我苹果', Anchor.BOTTOM_CENTER, 0),
            action(start, '开始计时', Anchor.BOTTOM_RIGHT, -12),
            close,
        )
    },
})
