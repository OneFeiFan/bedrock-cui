// 两端普通页面。查看行程只切换本地显示，报名才提交 join。
import { Page, Panel, defineConfig, defineUI, local } from 'bedrock-cui'
import { backdrop, button, closeButton, switchButton, text } from '../vanilla.mjs'

// 返回一组同级控件。显隐条件和提示文字可来自不同的属性。
function details({ steps, hint, showHint }) {
    return [
        steps.map((step, i) => text(step).setRect(0, i * 15, 188, 12)),
        text(hint).setRect(0, 31, 188, 12).setVisible(showHint),
    ]
}

export const notice = defineUI({
    id: 'cui_ui:notice',
    props: {
        title: { type: String, default: '村庄夜游' },
        summary: { type: String, default: '跟随灯笼，沿河岸走到山顶。' },
        steps: { type: Array, max: 2, default: ['日落前在广场集合', '看完烟花后从码头返回'] },
        hint: { type: String, default: '雨天改在图书馆集合' },
        showHint: { type: Boolean, default: true },
        joined: Boolean,
    },
    actions: ['join'],
    page({ title, summary, joined, join, ...info }) {
        const expanded = local(false)
        return new Page().setSize(216, 112).add(
            backdrop(),
            text(title).setRect(14, 12, 164, 12),
            closeButton(),
            text(summary).setRect(14, 43, 188, 12).setVisible(expanded.value.not()),
            new Panel().setRect(14, 32, 188, 44).setVisible(expanded.value).add(details(info)),
            switchButton(
                text('查看行程').setVisible(expanded.value.not()),
                text('返回简介').setVisible(expanded.value),
            ).setRect(14, 80, 90, 22).onClick(expanded.toggle),
            button('报名').setRect(112, 80, 90, 22).setVisible(joined.not()).onClick(join),
            text('已报名').setRect(112, 85, 90, 12).setAlign('center').setVisible(joined),
        )
    },
})

export default defineConfig({
    namespace: 'notice_board',
    screens: [notice],
    netease: { scriptDir: 'demo/client' },
    textures: ['../cui_toggle_test/vanilla'],
    preview: { viewport: [280, 160] },
})
