import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { checkIdAux } from '../components/itemRenderer.js'
import type { CuiConfig } from '../core/config.js'
import { decodePng, encodePng } from './tools.js'

type Face = ReturnType<typeof decodePng>

/** 从像素中心反推面和纹理坐标。每个内部像素只属于一个面，共边不留缝。 */
function cube(top: Face, left: Face, right: Face): Buffer {
    const side = 64
    // 水平旋转 45°，俯视 30°。以投影半宽为单位，顶面高 2sin(30°)，竖边高 √2cos(30°)。
    // 按总高度等比放进正方形画布，左右留透明边。不能把顶面和竖边都压成半高。
    const wall = Math.sqrt(3 / 2)
    const halfWidth = side / (1 + wall)
    const pixels = new Uint8Array(side * side * 4)
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
        const x = (i + 0.5 - side / 2) / halfWidth
        const y = (j + 0.5) / halfWidth
        const edge = Math.abs(x) / 2
        if (Math.abs(x) >= 1 || y < edge || y >= 1 + wall - edge) continue
        const above = y < 1 - edge
        const face = above ? top : x < 0 ? left : right
        const u = above ? y + x / 2 : x < 0 ? 1 + x : x
        const v = above ? y - x / 2 : (y - 1 + edge) / wall
        const from = (Math.floor(v * face.height) * face.width + Math.floor(u * face.width)) * 4
        const to = (j * side + i) * 4
        const shade = above ? 1 : x < 0 ? 0.82 : 0.64
        for (let c = 0; c < 3; c++) pixels[to + c] = Math.round(face.data[from + c] * shade)
        pixels[to + 3] = 255
    }
    return encodePng(side, side, pixels)
}

/** 每次编译按需生成物品外观。预览和资源包共用相同的 PNG。 */
export function itemAssets(items: CuiConfig['items'], roots: string[]) {
    const images = new Map<string, Buffer>()
    const byName = new Map<string, string>()
    const faces = new Map<string, Face>()
    function face(texture: string) {
        const cached = faces.get(texture)
        if (cached) return cached
        if (!texture || texture.includes('\\') || texture.includes(':') || texture.split('/').some(s => !s || s === '..' || s === '.')) {
            throw new Error('需要相对于资源包的方块面贴图路径，收到 ' + texture)
        }
        const file = roots.map(d => path.join(d, texture + '.png')).find(f => fs.existsSync(f))
        if (!file) throw new Error('在 textures 指定的资源包中找不到方块面贴图 ' + texture + '.png')
        const img = decodePng(fs.readFileSync(file))
        if (!img.width || img.width !== img.height) throw new Error(texture + ' 需要一张正方形方块面贴图')
        if (img.data.some((value, i) => i % 4 === 3 && value !== 255)) {
            throw new Error(texture + ' 含透明像素，拼成立方体会露出背景。请使用铺满整面的不透明材质，或直接指定成品图标路径')
        }
        faces.set(texture, img)
        return img
    }
    function resolveItem(name: string) {
        const spec = items?.[name]
        if (spec === undefined) return
        if (typeof spec === 'number') return checkIdAux(spec)
        if (typeof spec === 'string') {
            if (!spec.trim()) throw new Error(name + ' 的图标路径为空')
            return spec
        }
        const cached = byName.get(name)
        if (cached) return cached
        const b = spec.block
        const { top, left, right } = typeof b === 'string' ? { top: b, left: b, right: b } : b
        const png = cube(face(top), face(left), face(right))
        const key = 'textures/bedrock_cui/block_' + createHash('sha256').update(png).digest('hex').slice(0, 16)
        images.set(key, png)
        byName.set(name, key)
        return key
    }
    return { images, resolveItem }
}
