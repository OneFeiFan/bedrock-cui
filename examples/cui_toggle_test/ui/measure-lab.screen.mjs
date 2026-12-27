import { Anchor, Color, defineUI, Image, Label, Page, Panel, Texture } from 'bedrock-cui'
import { backdrop, closeButton } from '../../vanilla.mjs'

const INK = Color.hex('#3c2814')
const W = 160, H = 8

export default defineUI({
    id: 'cui_ui:measure_lab',
    // 同一个数字分别驱动偏移与裁剪，和固定值对照。
    props: {
        one: { type: Number, default: 1 },
        two: { type: Number, default: 2 },
        twentyfive: { type: Number, default: 25 },
    },

    page({ one, two, twentyfive }) {
        const X0 = 70
        /** 一条轨道：背景 + 0、¼、½、¾、满五个刻度 */
        const track = (y) => {
            const t = new Panel().setRect(X0, y, W, H)
            t.add(new Image(Texture.SOLID).setKeepRatio(false).setColor(Color.hex('#cfc3a3')).setSize(W, H).setAnchor(Anchor.TOP_LEFT))
            for (const q of [0, 1, 2, 3, 4]) t.add(new Image(Texture.SOLID).setKeepRatio(false).setColor(Color.hex('#7a6a4a')).setSize(1, H + 4).setAnchor(Anchor.TOP_LEFT).setOffset(Math.min(q * 40, W - 1), -2))
            return t
        }
        // 位置：40 像素宽的蓝条（轨道的 ¼），它的偏移由 prop 决定
        const bar = () => new Panel().setSize(40, 8).setAnchor(Anchor.TOP_LEFT).add(new Image(Texture.SOLID).setKeepRatio(false).setColor(Color.hex('#3060c0')).setSize(40, 8))
        // 裁剪：可见部分靠左（clip_direction 'left'，与原版进度箭头相同）
        const green = () => new Image(Texture.SOLID).setKeepRatio(false).setColor(Color.hex('#3fa04a')).setSize(W, H).setAnchor(Anchor.TOP_LEFT)
        const row = (name, y, child) => [new Label(name).setColor(INK).setAnchor(Anchor.TOP_LEFT).setOffset(10, y), track(y).add(child)]


        return new Page().setSize(250, 180).add(
            backdrop(),
            new Label('刻度：0  ¼  ½  ¾  满').setColor(INK).setAnchor(Anchor.TOP_LEFT).setOffset(X0, 6),
            row('P0 固定40', 22, bar().setOffset(40, 0)),
            row('P1 1', 40, bar().setOffset(one.number, 0)),
            row('P2 2', 58, bar().setOffset(two.number, 0)),
            row('P3 1÷4', 76, bar().setOffset(one.number.div(4), 0)),
            row('K1 固定¼', 100, green().setClipRatio('left', 0.25)),
            row('K2 1', 118, green().setClipRatio('left', one.number)),
            row('K3 1÷4', 136, green().setClipRatio('left', one.number.div(4))),
            row('K4 25÷100', 154, green().setClipRatio('left', twentyfive.number.div(100))),
            closeButton(),
        )
    },
})
