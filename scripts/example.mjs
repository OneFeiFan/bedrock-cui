// 从仓库根目录预览示例。只接受有项目配置的一级目录。
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../examples/', import.meta.url))
const names = readdirSync(root).filter(name => existsSync(join(root, name, 'cui.config.mjs')))
const name = process.argv[2]

if (!names.includes(name)) {
    if (name) {
        console.error('找不到示例 ' + name)
        process.exitCode = 1
    }
    console.log('npm run example -- <目录名>\n' + names.join('\n'))
} else if (name === 'legacy_achievements') {
    // 成就地图使用自己的预览字体和资源检查。
    await import('../examples/legacy_achievements/web.mjs')
} else {
    const { dev } = await import('../dist/cli/dev.js')
    // 四格演示在本地模拟回包。正式配置只声明 tap 动作。
    await dev({ root: join(root, name, name === 'form_slots' ? 'preview' : '.') })
}
