import { Color, Page, ProgressBar, Timer, defineUI } from 'bedrock-cui'
import { backdrop, button, closeButton, text } from '../../vanilla.mjs'

// 运行期间由客户端推进动画。按下按钮时，脚本才更新计时状态。
export default defineUI({
    id: 'cui_ui:timer_lab',
    state: () => ({ cooldown: Timer.idle(10) }),
    timerEndRefresh: false,
    methods: {
        start() { this.cooldown = this.cooldown.start() },
        pause() { this.cooldown = this.cooldown.isRunning() ? this.cooldown.pause() : this.cooldown.resume() },
        reset() { this.cooldown = Timer.idle(10) },
    },
    page({ cooldown, start, pause, reset }) {
        const action = (x, method, label) => button(label).setRect(x, 54, 62, 22).onClick(method)
        return new Page().setSize(222, 88).add(
            backdrop(), closeButton(),
            text('冷却计时 · 10 秒').setRect(12, 10, 170, 12),
            new ProgressBar(cooldown).setHead(Color.WHITE, 2, 2, 4).setRect(12, 32, 198, 8),
            action(12, start, '开始'), action(80, pause, '暂停/继续'), action(148, reset, '重置'),
        )
    },
})
