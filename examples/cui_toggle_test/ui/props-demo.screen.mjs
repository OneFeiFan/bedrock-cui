import { Anchor, Color, defineUI, Item, ItemRenderer, Label, ProgressBar, Timer, Page } from 'bedrock-cui'
import { backdrop, button, closeButton } from '../../vanilla.mjs'

const INK = Color.hex('#3c2814')
function action(handler, caption, anchor, x) {
    return button(caption).setSize(70, 18).setAnchor(anchor)
        .setOffset(x, -10).onClick(handler)
}

export default defineUI({
    id: 'cui_ui:props_demo',

    // 通过物品打开时，脚本传入 item，指令打开时使用默认值。
    props: {
        item: { type: Item, default: { text: '钻石', icon: 'textures/items/diamond' } },
    },

    state: () => ({ n: 0, countdown: Timer.idle(5) }),
    computed: {
        greeting() { return this.n === 0 ? '欢迎！点「点我」试试' : `点了 ${this.n} 次` },
        vip() { return this.n % 2 === 1 },                 // 奇数次时显示「★ 会员」
        goods() {
            return [
                { text: `绿宝石 ×${this.n + 1}`, icon: 'textures/items/emerald' },
                { text: '金锭', icon: 'textures/items/gold_ingot' },
                '第 3 项（没有图标）',
            ]
        },
    },
    methods: {
        // 事件总线：和游戏打交道的事交给脚本（脚本中 propsDemo.on('hello', …)）
        hello() { this.n += 1; this.emit('hello', this.n) },
        apple() { this.emit('apple') },
        // 计时：计时器只记开始的时刻，进度条由客户端的动画推进，计时期间不刷新界面（早期每秒刷新的做法会吞点击，已废弃）
        start() { this.countdown = this.countdown.start() },
    },
    onClose() {
        this.player.sendMessage(`[props 演示] 已关闭，共点了 ${this.n} 次`)
    },

    page({ greeting, item, goods, vip, countdown, hello, start, apple }) {
        // 同一个值同时提供物品外观和旁边的文字，纯文字项保留对齐。
        const row = (value, y) => [
            new ItemRenderer(value).setRect(12, y, 16, 16),
            new Label(value).setColor(INK).setRect(34, y + 4, 150, 10),
        ]

        return new Page().setSize(240, 170).add(
            backdrop(),
            new Label(greeting).setColor(INK).setRect(12, 10, 148, 10),
            new Label('§6★ 会员').setSize(50, 10).setAnchor(Anchor.TOP_RIGHT).setOffset(-24, 10).setVisible(vip),
            row(item, 28),
            goods.map((g, i) => row(g, 54 + i * 22)),
            new ProgressBar(countdown).setSize(90, 6).setAnchor(Anchor.BOTTOM_RIGHT).setOffset(-12, -32),
            action(hello, '点我', Anchor.BOTTOM_LEFT, 12),
            action(apple, '给我苹果', Anchor.BOTTOM_CENTER, 0),
            action(start, '开始计时', Anchor.BOTTOM_RIGHT, -12),
            closeButton(),
        )
    },
})
