import { Page, Panel, ProgressBar, defineUI, local } from 'bedrock-cui'
import { backdrop, closeButton, switchButton, text } from '../../vanilla.mjs'

// 只演示本次打开期间的计数。真实收集由服务端核对物品后更新进度。
const target = 8
export default defineUI({
    id: 'cui_ui:progress_lab',
    page() {
        const amount = local(3)
        const page = new Page().setSize(192, 86).add(backdrop(), closeButton())
        for (let i = 0; i <= target; i++) {
            const step = new Panel().setRect(12, 10, 168, 62).setVisible(amount.is(i)).add(
                text(`已收集 ${i} / ${target}`).setRect(0, 0, 148, 12),
                new ProgressBar(i, target).setRect(0, 20, 168, 8),
            )
            if (i < target) step.add(switchButton('收集一个').setRect(0, 40, 80, 22).onClick(amount.select(i + 1)))
            else step.add(text('已集满').setRect(0, 46, 80, 10).setAlign('center'))
            page.add(step)
        }
        return page.add(switchButton('重置').setRect(100, 50, 80, 22).onClick(amount.select(0)))
    },
})
