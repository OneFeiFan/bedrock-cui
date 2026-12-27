import { Color, Image, Page, Texture, defineUI } from 'bedrock-cui'
import { backdrop, closeButton, text } from '../../vanilla.mjs'

export default defineUI({
    id: 'cui_ui:compare_lab',
    props: {
        amount: { type: Number, default: 5 },
        name: { type: String, default: '钻石剑' },
    },
    // 同时读两个字段的条件先在脚本里算好，页面只绑定结果。
    computed: {
        ready() { return this.amount >= 2 && this.name.includes('剑') },
    },
    page({ amount, name, ready }) {
        const n = amount.number
        const rows = [
            ['数量大于 3', n.gt(3)],
            ['数量小于 2', n.lt(2)],
            ['数量等于 5', n.eq(5)],
            ['数量在 1 到 9 之间', n.gte(1).and(n.lt(10))],
            ['名称含有“剑”或“斧”', name.contains('剑').or(name.contains('斧'))],
            ['名称不含“钻石”', name.contains('钻石').not()],
            ['名称含“剑”且数量至少为 2', ready],
        ]
        return new Page().setSize(200, 158).add(
            backdrop(), closeButton(),
            text('条件成立时亮起绿灯').setRect(12, 9, 156, 12),
            text(name).setRect(12, 26, 112, 10),
            text('数量').setRect(128, 26, 24, 10),
            text(amount).setRect(156, 26, 32, 10),
            rows.map(([label, visible], i) => [
                text(label).setRect(12, 46 + i * 15, 154, 10),
                new Image(Texture.SOLID).setRect(176, 46 + i * 15, 10, 10)
                    .setColor(Color.hex('#31833a')).setVisible(visible),
            ]),
        )
    },
})
