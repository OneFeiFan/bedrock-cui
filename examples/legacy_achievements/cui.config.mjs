// 国际版表单。拖动地图后切换节点详情，地图位置保持不变。
import { defineConfig } from 'bedrock-cui'
import achievements from './ui/achievements.screen.mjs'

export default defineConfig({
    namespace: 'legacy_achievements',
    screens: [achievements],
    textures: ['res'],
    preview: { viewport: [400, 300] },
})
