# 游戏触发器与存档

当前版本提供 34 项旧成就界面、玩家存档和 5 项自动检测；其余 29 项**当前尚未实现自动检测**，保留可信玩法脚本接入接口。空白玩家的 `openInventory` 及后续多项前置没有自动触发，因此普通游玩无法自然推进整棵成就树。这不是即装即玩的完整自动成就系统。

先看游戏内界面演示：`/scriptevent legacy:preview ui`。该入口以 `demo:true` 打开同一个界面，使用独立示例数据；演示按钮只改变界面状态，不读取、不写入玩家真实存档，也不授予真实成就。控制台/命令方块可用 `/execute as <玩家名> run scriptevent legacy:preview ui`。演示期间，游戏检测器的存档更新不会把演示界面替换为真实存档。

行为包使用稳定的 `@minecraft/server` 2.0.0；不要求测试版脚本 API。玩家存档保存在动态属性 `legacy:achievements_v1`，包含版本、已获得成就的时间戳和可选部分进度。重进世界后仍可读取。损坏或更新版本的存档会明确报错并保留原数据。

打开：潜行，手持指南针，与一个方块交互；也可运行 `/scriptevent legacy:open ui`。控制台/命令方块可用 `/execute as <玩家名> run scriptevent legacy:open ui`。指南针在空气中没有稳定的物品使用动作，因此不以普通右键空气作为入口。

本包自动检测 5 项可直接观测的原条件：

| ID | 条件 |
| --- | --- |
| `killEnemy` | 玩家击杀对应旧版 IMob 的原版怪物；不把动物或新增怪物混入旧规则 |
| `snipeSkeleton` | 箭击杀骷髅、流浪者或凋灵骷髅，击杀时玩家与目标的水平距离至少 50 格；1.11.2 原条件位于共同的 AbstractSkeleton 基类 |
| `portal` | 进入下界 |
| `theEnd` | 进入末地 |
| `overpowered` | 完成食用附魔金苹果 |

全部成就都要求前置已经获得；先完成后置行为不会排队补发。一次远距离骷髅击杀可以先获得 `killEnemy`，再获得其子项 `snipeSkeleton`，与原有触发顺序一致。

其余 29 项保留真实条件，由有权确认该行为的玩法脚本接入。稳定 2.0.0 没有“打开物品栏”“合成结果取出”“熔炉结果取出”等等价通知；扫描背包无法区分合成、拾取、交易或命令给予，因此本包不会擅自按持有物品授予。`killCow` 实际是拾取皮革，`diamonds` 是拾取钻石，`blazeRod` 是拾取烈焰棒，也不会因杀死对应生物或背包已有物品而冒充完成。`theEnd2` 是旧末地离开/字幕条件，不按获得龙蛋或单纯杀龙替代。

经玩法脚本确认原条件后调用：

```js
import { recordCriterion, recordAchievementProgress } from './tracker.js'

// 仅示意：必须由你自己的真实“已打开物品栏”事件调用。
const result = recordCriterion(player, 'openInventory')
// { ok:true,id } 或 { ok:false,reason,parent? }。
// 根据实际玩法，可以保存进度；达到 target 不会隐式授予。
recordAchievementProgress(player, 'onARail', 500, 1000)
```

管理员可验证树及存档：`/scriptevent legacy:criterion openInventory`，再依次确认 `mineWood`、`buildWorkBench` 等。该命令是有权限的调试/接入桥；游戏界面不会调用授予命令。`/scriptevent` 的 Game Directors 权限由游戏命令系统控制，API 2.0.0 没有另一个可复用的玩家 OP 查询。

这些是附加包自定义成就，不向微软账户发放原生平台成就。浏览器演示状态独立于游戏玩家存档。
