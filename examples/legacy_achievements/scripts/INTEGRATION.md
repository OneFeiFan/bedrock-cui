# 游戏触发器与存档

当前版本提供 34 项旧成就界面、玩家存档和 14 项原条件的事件处理器；其余 20 项保留可信玩法脚本接入接口。物品栏打开与反弹火球的原生事件表现仍待目标客户端确认，合成等条件尚无等价检测。普通生存游玩仍不能自然推进整棵树。

界面演示：`/scriptevent legacy:preview`。该入口以 `demo:true` 打开同一个界面，只读显示 8 项示例进度，不读取、不写入玩家真实存档。控制台/命令方块可用 `/execute as <玩家名> run scriptevent legacy:preview`。演示期间，游戏检测器的存档更新不会把演示界面替换为真实存档。窗口只保留右上角关闭符号，地图靠拖动浏览，点击成就查看详情，点击空白处收起详情。

行为包使用稳定 `@minecraft/server` **2.10.0**、`@minecraft/server-ui` **2.0.0**，无需开启测试版 API。1.1.3 修正了 1.1.2 请求客户端不可用的 server 2.11.0 而无法创建脚本上下文的问题；开发类型与包清单现使用同一组固定版本。以客户端可用模块为准，不能仅凭“26.x”判断兼容性。玩家存档保存在动态属性 `legacy:achievements_v1`，包含版本、已获得成就的时间戳和可选部分进度。重进世界后仍可读取。损坏或更新版本的存档会明确报错并保留原数据。

正式界面：`/scriptevent legacy:open`，末尾不加 `ui`；也可潜行、手持指南针与方块交互。控制台/命令方块可用 `/execute as <玩家名> run scriptevent legacy:open`。指南针在空气中没有稳定的物品使用动作，因此使用方块交互作为入口。

## 已接入的原条件

1.1.2 起，命令入口先注册，各项检测器分别初始化。`/scriptevent legacy:status` 显示当前包版本、命令接收确认、初始化失败项和存档读取结果，不修改存档。事件不可用或订阅失败时仅停用对应检测器，保留可信接入点，不替换原条件；失败项和完整调用栈写入内容日志。初始化正常也不代表已在原生客户端验证该事件语义。

| ID | 条件 |
| --- | --- |
| `openInventory` | 监听容器打开事件，仅在容器实体是玩家自身、打开者也为该玩家时授予；自身背包是否发出该通知仍需实机确认，打开箱子或马匹背包不计 |
| `mineWood` | 原生确认拾取橡木、云杉、白桦、丛林木、金合欢或深色橡木原木；不计去皮原木及新增树种 |
| `killCow` | 原生确认拾取皮革；不要求杀牛，不按背包持有授予 |
| `diamonds` | 原生确认拾取钻石 |
| `blazeRod` | 原生确认拾取烈焰棒 |
| `diamondsToYou` | 玩家活着时丢出的钻石，由另一玩家实际拾取，授予在线的原投掷者；须能唯一关联投掷实体与拾取事件 |
| `onARail` | 同一维度持续乘坐普通矿车，首个移动采样点到当前方块坐标的三维直线距离至少 1000；不是累计轨道长度。下车、换车、换维度或死亡后重置 |
| `ghast` | 原生伤害来源将恶魂的火球击杀归属于玩家；反弹后是否保留该归属仍需实机确认，缺少玩家或火球来源时跳过 |
| `killWither` | 凋灵死亡时，向其包围盒水平扩展 50、垂直扩展 100 格范围内包围盒相交的玩家授予，不要求是击杀者 |
| `killEnemy` | 玩家击杀对应旧版 IMob 的原版怪物；不把动物或新增怪物混入旧规则 |
| `snipeSkeleton` | 箭击杀骷髅、流浪者或凋灵骷髅，击杀时玩家与目标的水平距离至少 50 格；1.11.2 原条件位于共同的 AbstractSkeleton 基类 |
| `portal` | 进入下界 |
| `theEnd` | 进入末地 |
| `overpowered` | 完成食用附魔金苹果 |

拾取处理使用稳定 API 的 `entityItemPickup`，不扫描背包差量。钻石投掷归属保存在物品实体动态属性 `legacy:diamond_thrower`；拾取前记录候选，拾取后确认结果。同一玩家同一 tick 出现多个钻石候选、交易量不匹配、事件取消或过期、归属不明、投掷者离线时，跳过赠送成就并保留接入点，不猜测归属。

全部成就都要求前置已经获得；先完成后置行为不会排队补发。一次远距离骷髅击杀可以先获得 `killEnemy`，再获得其子项 `snipeSkeleton`，与原有触发顺序一致。

1.1.1 起，拾取与丢弃事件的 `items` 先按 `length` 和索引读取为脚本数组，不依赖输入集合的迭代器或数组方法。官方类型仍声明拾取列表为 `ItemStack[]`、丢弃列表为 `Entity[]`；无迭代器的集合属于兼容性回归用例，不是已经捕获并确认的客户端数据。缺失列表、无效长度或空缺条目会报告具体事件名和调用栈，保留原存档。若仍出现 `value is not iterable`，请保留完整日志中的事件名、调用栈及游戏完整版本号。

## 可信玩法事件接口

其余 20 项：`buildWorkBench`、`buildPickaxe`、`buildFurnace`、`acquireIron`、`buildHoe`、`makeBread`、`bakeCake`、`buildBetterPickaxe`、`cookFish`、`buildSword`、`flyPig`、`potion`、`theEnd2`、`enchantments`、`overkill`、`bookcase`、`breedCow`、`spawnWither`、`fullBeacon`、`exploreAllBiomes`。所有 34 项均可由确认原条件的玩法逻辑调用同一可信接口，包含原生事件未能覆盖的情况。

合成、熔炉结果取出等原始条件不能由背包差量证明。`theEnd2` 保留旧末地离开/字幕条件，不按获得龙蛋、单纯杀龙或任意末地传送替代；`spawnWither` 不按任意凋灵生成替代，避免将命令召唤误认为搭建凋灵。

经玩法脚本确认原条件后调用：

```js
import { recordCriterion, recordAchievementProgress } from './tracker.js'

// 仅示意：由可信玩法逻辑确认玩家确实合成了工作台。
const result = recordCriterion(player, 'buildWorkBench')
// { ok:true,id } 或 { ok:false,reason,parent? }。
// 根据实际玩法，可以保存进度；达到 target 不会隐式授予。
recordAchievementProgress(player, 'onARail', 500, 1000)
```

管理员可验证树及存档：`/scriptevent legacy:criterion openInventory`，再依次确认 `mineWood`、`buildWorkBench` 等。该命令是有权限的调试/接入桥；游戏界面不会调用授予命令。`/scriptevent` 的权限由游戏命令系统控制。

事件回归测试使用模拟宿主，验证规则和状态，不能证明目标客户端确实发送自身背包通知、保留反弹火球归属或按预期关联拾取事件。发布前的网页与打包验证不等于 Minecraft 实机验证。这些是附加包自定义成就，不向微软账户发放原生平台成就。
