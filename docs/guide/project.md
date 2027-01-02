# 项目配置与编译

项目根目录的 `cui.config.mjs` 同时供预览和构建读取。普通页面放进 `screens`，原生容器放进 `containers`。只用其中一种时，省略另一项即可。

## 把两种页面登记在一起

下面的材料架有两个真实槽位。说明页只显示文字，可以由脚本单独打开。两者放进同一个项目，分别由游戏的容器系统和页面脚本打开。

```js
import { ContainerPage, Image, Label, Page, Size, SlotGrid, Texture, Color, defineConfig, defineUI } from 'bedrock-cui'

const help = defineUI({
    id: 'cui_ui:rack_help',
    props: { title: { type: String, default: '材料架有两个槽位' } },
    page: ({ title }) => new Page().setSize(156, 36).add(
        new Image(Texture.SOLID).setColor(Color.hex('#383838')).setSize(Size.full()),
        new Label(title).setSize(136, 12),
    ),
})

const rack = new ContainerPage('rack', '材料架', 2)
    .setSize(36, 18).add(new SlotGrid(0, 2, 1))

export default defineConfig({
    namespace: 'workshop',
    screens: [help],
    containers: [rack],
    netease: { scriptDir: 'demo/client' },
    textures: ['res'],
})
```

启动预览，左边会列出 `cui_ui:rack_help` 和“容器 · rack”。切换到容器后能看到 0、1 两个槽号。要把它接到机器上，还需要把[方块配置](container.md#接入已有方块)合入项目。

需要专门的平台或宿主时，把 `rack` 换成带选项的登记项。

| `containers` 中的一项 | 生成目标 |
|---|---|
| `rack` | 国际版和网易版方块 |
| `{ page: rack, target: 'bedrock' }` | 仅国际版方块 |
| `{ page: rack, target: 'netease' }` | 仅网易版方块 |
| `{ page: rack, target: 'netease', host: 'standalone' }` | 仅网易独立容器 |

同一个平台和宿主下，一个容器 id 只登记一次。方块和网易独立容器可以登记同一个页面，二者的物品存放位置不同。

## 选择构建入口

**已有 Sapdon 项目**。在构建入口调用一次 [useSapdon](sapdon.md)。它按 `netease` 是否存在选择平台。国际版传入去掉 `netease` 的配置，网易传入完整配置。网易纯容器工程写 `netease: {}` 即可，有普通页面时填写 `scriptDir`。

**自行构建**。在项目根目录创建 `build.mjs`，按需保留下列调用。显式调用哪个编译方法就生成哪个目标，与 `useSapdon` 选择平台的方式不同。

```js
import { CuiApp } from 'bedrock-cui/node'
import config from './cui.config.mjs'

const app = CuiApp.fromConfig(config, import.meta.dirname)
const bedrock = app.compile()
const netease = app.compileNetease()
console.log(Object.keys(bedrock.files))
console.log(Object.keys(netease.ui))
```

执行 `node build.mjs` 会列出资源包中的界面路径。以上方法只返回内存结果。`import.meta.dirname` 适用于构建脚本和配置文件同目录的情况，换目录时要把第二个参数改为项目根目录。

| 需要的产物 | 读取哪些字段 | 怎样接入 |
|---|---|---|
| 国际版全部页面 | `files`、`glyphs`、`screens`、`paging`、`issues` | 写入界面、登记清单和贴图，按[脚本端](runtime.md)登记表单清单 |
| 网易全部页面 | `ui`、`textures`、`python` | 合并界面清单，写入资源，并为普通画布[注册客户端类](netease.md#让客户端提供数据) |
| 只取容器或方块配置 | `app.compileContainers(target)` | 通过 `blocks.rack` 取得方块配置与服务端模块，按需读取 `standalone.rack`，参照[完整构建脚本](../../examples/native_container/build.mjs) |

前两种结果已经含有登记的原生界面。需要额外取方块配置时，避免把同一套界面写入两次。只编译一个未登记的布局可以用 [compileContainer](container.md#编写布局)。

## 资源路径和常用选项

| 配置 | 何时填写 |
|---|---|
| `namespace` | 指定国际版普通页面的界面命名空间。它与页面 id、方块标识符分别使用 |
| `textures` | 预览和构建查找贴图的目录，相对项目根目录。默认 `['res']` |
| `items` | [附加包物品外观](components/item-renderer.md#显示附加包里的物品)，可用贴图、方块面材质或完整编号 |
| `preview.viewport` | 预览区域的宽和高，默认 `[400, 240]` |
| `scripts` | 国际版 Sapdon 构建写出 `cui.generated.js` 的目录，默认 `scripts` |
| `compact` | 国际版普通页面复用重复控件定义，默认关闭 |

构建成功后，仍需要在目标版本核对资源包加载、脚本入口和实际交互。国际版最低版本和打包步骤见[构建与打包](packaging.md)。
