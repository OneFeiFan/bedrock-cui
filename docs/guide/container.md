# 原生方块容器

要让玩家直接分堆、移动物品并使用自己的背包，用 `ContainerPage` 编写容器上半部。方块持有库存，游戏负责背包、快捷栏和物品移动。只需要显示数据和按钮时用[表单界面](screens.md)或[网易独立画布](netease.md)。

## 先运行示例

本功能随源码提供。在 CUI 仓库根目录安装锁定依赖，再运行下面的命令。输出目录必须尚不存在。

```sh
npm run build
node examples/native_container/build.mjs out-native
```

`out-native/bedrock` 和 `out-native/netease` 各有一份行为包和资源包。把对应的一对包装入测试世界，用 `/give @s cui_demo:lab_bench` 取出试验台。放置后右键打开。经典布局的工作区在背包上方，Pocket 布局的工作区在背包右边。两种布局都按材料九格、中转一格、样本五格分组。示例允许自由存取，所有槽位都能放入物品。

## 编写布局

下面用四个输入位置和一个独立位置组成五格容器。`compileContainer` 直接编译同一个页面，两个目标按各自的原生集合取物品。无需注册 `ScreenRuntime` 或 `PushScreen`。

```js
import { ContainerPage, Slot, SlotGrid, compileContainer } from 'bedrock-cui'

const page = new ContainerPage('lab_box', '材料盒', 5)
    .setSize(162, 40)
    .add(
        new SlotGrid(0, 2, 2).setOffset(12, 2),
        new Slot(4).setOffset(116, 11),
    )

const bedrock = compileContainer(page, 'bedrock')
const netease = compileContainer(page, 'netease')
console.log(bedrock.block, netease.block)
```

- `ContainerPage(id, title, slotCount)` 的 `id` 在资源包内唯一，用小写字母开头，只含小写字母、数字和下划线。上半部宽度为 162，高度默认按每行九格计算。排成多行或留出文字位置时，用 `setSize(162, 高度)` 调整。
- `SlotGrid(起始索引, 列数, 行数)` 从左到右逐行编号。`Slot(索引)` 只画一格。两者都直接加入页面。`setOffset(x, y)` 相对于内容区左上角，单位为界面像素，每格 18 × 18。
- 每个索引必须出现一次。编译器拒绝重叠、越界、重复和缺号。即使页面少画一格，快捷转移仍可能把物品放到那里。
- 可以添加 `Label` 和 `Image` 等装饰。编译器接入原生标题、背包和快捷栏。Pocket 左栏使用游戏背包，右栏按可用宽度缩放同一份布局，保留槽号、间距和标签位置。槽位使用 Pocket 原生控件，工作区过高时可上下滚动。

## 接入已有方块

先选一个新的方块 ID 试装。如果已有脚本库存或拆除返还逻辑，迁移前先确定物品归属。原生容器和脚本各自保存、掉落同一批物品会造成重复。

1. 检查 `issues`。将 `block.description` 的字段合入 `minecraft:block.description`，把 `block.components` 合入 `minecraft:block.components`。保留其它属性，已有 `minecraft:block_entity` 时只合入其 `container` 字段。已有容器时先核对容量和存档。网易方块若已使用另一种 `base_block`，先查两者能否兼容。
2. 按 `files` 的相对路径将 JSON 写入资源包。将这些路径按顺序去重追加到 `ui/_ui_defs.json` 的 `ui_defs` 数组，保留原有条目。示例构建器仅面向新包。
3. 为方块添加本地化名称。国际版再为 `cui.container.<id>` 添加标题译文，原生界面回退时也能显示标题。保留生成的标题键，界面按它和槽位数匹配。

| 目标 | 方块与界面入口 | 容量 |
|---|---|---|
| 国际版 26.70 起 | `minecraft:block_entity.container`，用 `data_driven_container.screen` 的条件规则选布局，槽位集合为 `container_items` | 1–54 |
| 网易版 | `base_block` 为 `netease_container`，`netease:block_container.screen_name` 直接指定画布，槽位集合为 `netease_container` | 1–108 |

国际版示例以 26.70 为最低引擎版本，参考[正式版更新记录](https://www.minecraft.net/en-us/article/minecraft--bedrock-edition-26-70-changelog)和[原生容器画布](https://github.com/Mojang/bedrock-samples/blob/main/resource_pack/ui/data_driven_container_screen.json)。生成的规则文件单独登记，不覆盖原版 `chest_screen.json`。未命中时保留游戏默认画布。网易版参考[自定义容器](https://github.com/MCNeteaseDevs/netease-bedrock-wiki/blob/main/mcguide/20-玩法开发/15-自定义游戏内容/2-自定义方块/3-特殊方块/11-自定义容器.md)。`netease_ui_container` 和保存到方块的 `netease_container` 是不同的集合。

## 验证和限制

用八个相同物品测试。桌面端右键取半，放进右下角第 14 格。关闭后读回背包和方块，分别应有四个。重新进档后移到中间第 9 格，再合回背包。再打开相邻的另一种容器，确认它仍使用自己的界面。

切换到 Pocket 布局，确认左栏是物品栏，右栏能看见材料、中转、样本三个分区。若十五格连续平铺，即使存取成功也要判定布局失败。将八个物品从背包依次移到中转单格、样本右下角、材料九宫格中心。每次从方块读回库存，槽号应依次为 9、14、4。全部取回并关窗后，背包应有八个，容器应为空。

网易 Mod PC 3.10.0.467018 已用鼠标验证桌面分堆、合堆、换槽、重进和 Pocket 三区换槽、取回。国际版已检查编译产物与原版模板名称，仍需在游戏里确认条件规则、操作和存档。实体触屏未验。

`Slot` 只声明位置。输出限制、配方和多人结算由游戏与服务端实现。网易需要区分空槽放入、同物堆叠和快捷转移，见[物品事件](https://github.com/MCNeteaseDevs/mc-netease-sdk/blob/main/1-ModAPI/事件/物品.md)。此入口覆盖原生方块容器，未实现旧版隐形实体方案或现有多格机器的库存迁移。
