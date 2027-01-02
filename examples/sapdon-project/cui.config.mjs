// 国际版表单。用 Tabs 在本地翻书，在 main.mjs 中接入 Sapdon。
import { defineConfig } from 'bedrock-cui'
import book from './ui/book.screen.mjs'

export default defineConfig({
    // 界面文件的命名空间（构建出 ui/book.json）
    namespace: 'book',
    // 项目中的界面
    screens: [book],
    // 仓库内的网页预览使用本地原版贴图。游戏直接读取原版资源。
    textures: ['res', '../cui_toggle_test/vanilla'],
    // 预览区域的大小
    preview: { viewport: [320, 200] },
})
