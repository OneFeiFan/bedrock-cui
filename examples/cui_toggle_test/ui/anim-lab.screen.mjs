import { Anchor, Anim, Color, defineUI, Image, Label, Panel, Size, Texture, Page } from 'bedrock-cui'
import { backdrop, button, closeButton } from '../../vanilla.mjs'

const INK = Color.hex('#3c2814')

/** 第 k 秒到第 k+1 秒之间显示（k 从 0 起）：先透明 k 秒，显示 1 秒，再隐藏 */
const showDuring = (k) => (k === 0 ? Anim.alpha(1, 1, 1) : Anim.alpha(0, 0, k).then(Anim.alpha(1, 1, 1))).then(Anim.alpha(0, 0, 0.05))

export default defineUI({
    id: 'cui_ui:anim_lab',

    // 点击重播会重新显示表单，动画本身无需脚本逐帧更新。
    methods: { replay() {} },
    page({ replay }) {
        const title = (text, y) => new Label(text).setColor(INK).setAnchor(Anchor.TOP_LEFT).setOffset(12, y)

        // A 数字倒计时：6 个文字叠在同一位置
        const digits = new Panel().setRect(120, 24, 80, 12)
        digits.add(['5', '4', '3', '2', '1'].map((digit, i) =>
            new Label('§l' + digit).setColor(INK).setAnchor(Anchor.TOP_LEFT).setAnims(showDuring(i))))
        digits.add(new Label('§2时间到').setAnchor(Anchor.TOP_LEFT).setAnims(Anim.alpha(0, 0, 5).then(Anim.alpha(1, 1, 0.05))))

        // B 进度条：5 秒内从 120 像素缩到 0
        const track = new Panel().setRect(120, 46, 120, 6).add(
            new Image(Texture.SOLID).setKeepRatio(false).setColor(Color.hex('#cfc3a3')).setSize(Size.full()),
            new Image(Texture.SOLID).setKeepRatio(false).setColor(Color.hex('#3fa04a')).setSize(120, 6).setAnchor(Anchor.TOP_LEFT)
                .setAnims(Anim.size([120, 6], [0, 6], 5)),
        )

        // B2 进度条（裁剪比例）：5 秒内从满到空，图片不变形
        const track2 = new Panel().setRect(120, 54, 120, 6).add(
            new Image(Texture.SOLID).setKeepRatio(false).setColor(Color.hex('#cfc3a3')).setSize(Size.full()),
            new Image(Texture.SOLID).setKeepRatio(false).setColor(Color.hex('#c08030')).setSize(Size.full()).setClipRatio('right', 0)
                .setAnims(Anim.clip(0, 1, 5)),
        )

        // E 进度箭头与 F 燃烧的火焰：照 Sapdon 指导书的做法（原版贴图，裁剪比例循环）
        const arrow = new Panel().setRect(200, 100, 22, 15).add(
            new Image('textures/ui/arrow_inactive').setSize(22, 15),
            new Image('textures/ui/arrow_active').setSize(22, 15).setClipRatio('left', 1).setLayer(2).setAnims(Anim.clip(1, 0, 3).loop()),
        )
        const flame = new Panel().setRect(230, 100, 14, 14).add(
            new Image('textures/ui/flame_empty_image').setSize(14, 14),
            new Image('textures/ui/flame_full_image').setSize(14, 14).setClipRatio('down', 0).setLayer(2).setAnims(Anim.clip(0, 1, 3).loop()),
        )

        // C 呼吸：透明度在 1 与 0.2 之间循环
        const breathe = new Label('§5呼吸中').setAnchor(Anchor.TOP_LEFT).setOffset(120, 64)
            .setAnims(Anim.alpha(1, 0.2, 1).setEasing('in_out_sine').then(Anim.alpha(0.2, 1, 1).setEasing('in_out_sine')).loop())

        // D 移动：小方块左右往返
        const square = new Image(Texture.SOLID).setKeepRatio(false).setColor(Color.hex('#4060c0')).setSize(10, 10)
            .setAnchor(Anchor.TOP_LEFT).setOffset(120, 84)
            .setAnims(Anim.offset([120, 84], [230, 84], 1.5).setEasing('in_out_quad').then(Anim.offset([230, 84], [120, 84], 1.5).setEasing('in_out_quad')).loop())

        return new Page().setSize(260, 156).add(
            backdrop(),
            title('A 数字倒计时', 26), digits,
            title('B 进度条（尺寸）', 44), track, track2,
            title('C 呼吸', 64), breathe,
            title('D 移动', 84), square,
            title('E 箭头  F 火焰', 102), arrow, flame,
            button('重播动画').setRect(88, 124, 84, 22).onClick(replay),
            closeButton(),
        )
    },
})
