# ContainerPage、SlotGrid 与 Slot

要让玩家在背包与工作区之间拖放物品，使用原生槽位。只需展示、选中或确认材料时，用 [ItemCell](button.md)。放大显示某一格时，用 [ItemRenderer](item-renderer.md) 读取只读镜像。

## 一组槽位和一个单格

下面的材料盒有五格。左边四格按行编号，右边单格编号为 4。布局只规定槽号和位置，右边一格仍然允许正常存取。

```js
import { ContainerPage, Slot, SlotGrid, defineConfig } from 'bedrock-cui'

const box = new ContainerPage('parts', '材料盒', 5)
    .setSize(96, 46)
    .add(
        new SlotGrid(0, 2, 2).setCellSize(22).setGap(2),
        new Slot(4).setCellSize(26).setOffset(62, 10),
    )

export default defineConfig({ namespace: 'parts_lab', containers: [box] })
```

左边每行宽度为 `22 × 2 + 2 = 46` 像素。右边单格从工作区的 `(62, 10)` 开始。用 `npm run example -- native_container` 查看[更完整的工作区](../../../examples/native_container/page.mjs)和对应的普通选择页。

## 选择声明方式

| 需要什么 | 写法 |
|---|---|
| 固定排布 | `new ContainerPage(id, title, slotCount)`，用 `add` 加入槽位和说明 |
| 切换本地开关、显示指定槽的耐久 | [defineContainer](../container.md#容器里的本地开关和进度条) 的 `page(profile, slot)` 返回独立的 `Panel`，`profile` 为 `'classic'` 或 `'pocket'` |
| 携带版单独排布 | 直接声明时用 `setPocketLayout(panel)`，页面函数中按 `profile` 返回不同排布。每种排布都必须包含所有槽号 |
| 普通页面沿用排布 | [renderFormSlots](../container.md#在普通页面中复用布局) 逐格调用 `(index, side, background) => 控件`，保留原槽号和尺寸，无法拖拽物品 |

国际版工作区容量为 1–54，网易版为 1–108。每个编号从 0 开始，在每种布局中出现一次。槽位不能重叠、越界、隐藏或放在选项卡里。分组与说明区的约束见[编写布局](../container.md#编写布局)。

## ContainerPage

`setSize` 只设置工作区尺寸。`setHopper` 仅用于网易方块，不能附在还要编译到其他目标的声明上。见[漏斗权限](../container.md#限制漏斗)。

<!-- api: ContainerPage -->
**创建**

- `new ContainerPage(id: string, title: string, slotCount: number)`

**属性**

| 属性 | 设置方法 | 类型 | 说明 |
|---|---|---|---|
| `hopper` | `setHopper(rules: HopperRules)` | `NativeHopper \| undefined` | 返回独立的网易方块配置，避免多个方块共用可变的槽号数组 |

**方法**

| 方法 | 说明 |
|---|---|
| `setPocketLayout(panel: Panel)` | 可选的携带版工作区 |
| `renderFormSlots(render: RenderSlot, profile: Profile = 'classic')` | 普通页面只复用布局与槽号 |
| `layoutFor(profile: Profile)` | 返回指定工作区的原始声明 |

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->

## SlotGrid

`first` 是左上格的槽号。第 `r` 行、第 `c` 列对应 `first + r * columns + c`，行列都从 0 开始。格子默认边长 18，间距为 0。`setGap(x)` 同时设置横向和纵向间距。不要直接给槽位组添加其他子控件。

<!-- api: SlotGrid -->
**创建**

- `new SlotGrid(first: number, columns: number, rows: number)`

**属性**

| 属性 | 设置方法 | 类型 | 说明 |
|---|---|---|---|
| `gap` | `setGap(x: number, y = x)` | `readonly [number, number]` | 横向与纵向间距，单位为像素，默认均为 0 |
| `cellSize` | `setCellSize(side: number)` | `number` | 单格的像素边长，默认 18，须为正整数 |
| `slotBackground` | 只读 | `Texture \| undefined` | 整组共用的格底贴图，未设置时沿用原生外观 |

**方法**

| 方法 | 说明 |
|---|---|
| `setBackground(texture: Texture \| string)` | 用贴图路径或 Texture 设置整组格底 |

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->

## Slot

`new Slot(index)` 等价于 `new SlotGrid(index, 1, 1)`。边长、间距和格底沿用上表的方法。想限制结果格写入时，先核对[结果格权限](../container.md#结果格只取不放)。
