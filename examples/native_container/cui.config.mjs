import { defineConfig } from 'bedrock-cui'
import { page } from './page.mjs'
import { picker } from './picker.mjs'

export const form = picker(page, [
    { icon: 'textures/items/diamond', text: '3' },
    { icon: 'minecraft:chest', text: '1' },
    { icon: 'textures/items/emerald', text: '8' },
], '材料选择 · 仅预览')

export default defineConfig({
    namespace: 'lab_bench_form', screens: [form], compact: true,
    netease: { scriptDir: 'demo/client' },
    textures: ['../cui_toggle_test/vanilla'], preview: { viewport: [320, 212] },
})
