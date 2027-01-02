// 四格离线预览。实际项目使用上一级目录的配置。
import { defineConfig, defineUI } from 'bedrock-cui'
import { initialTray, tray } from '../cui.config.mjs'
import { tapSlot } from '../transfer.mjs'

// 离线预览复用同一个 page，用演示数据模拟服务端的一次确认。
const demo = defineUI({
    id: tray.id,
    page: tray.options.page,
    state: initialTray,
    methods: { tap(i) { Object.assign(this, tapSlot(this, i)) } },
})

export default defineConfig({
    namespace: 'tray',
    screens: [demo],
    textures: ['../../cui_toggle_test/vanilla'],
})
