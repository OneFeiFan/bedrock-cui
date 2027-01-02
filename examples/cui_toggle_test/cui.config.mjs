// 国际版表单。九个页面共用一份配置，游戏入口见 scripts/index.js。
import { defineConfig } from 'bedrock-cui'
import book, { GLYPHS } from './ui/toggle-book.mjs'
import responsive from './ui/responsive-demo.mjs'
import propsDemo from './ui/props-demo.screen.mjs'
import animLab from './ui/anim-lab.screen.mjs'
import progressLab from './ui/progress-lab.screen.mjs'
import measureLab from './ui/measure-lab.screen.mjs'
import compareLab from './ui/compare-lab.screen.mjs'
import timerLab from './ui/timer-lab.screen.mjs'
import pagesLab from './ui/pages-lab.screen.mjs'

export default defineConfig({
    namespace: 'cui_toggle_test',
    screens: [book, responsive, propsDemo, pagesLab, animLab, progressLab, timerLab, measureLab, compareLab],
    compact: true,
    // res：测试书自己的贴图（进资源包）；vanilla：原版贴图（预览与字形图用，不进资源包，fetch-vanilla-textures 下载）
    textures: ['res', 'vanilla'],
    glyphs: [GLYPHS],
    preview: { viewport: [320, 220] },
})
