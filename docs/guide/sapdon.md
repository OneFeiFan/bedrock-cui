# 在 sapdon 中使用

bedrock-cui 通过 [sapdon](https://github.com/Meteage/sapdon) 构建附加包。本节介绍在已有的 sapdon 项目中接入 bedrock-cui 的步骤，以及接入之后构建时发生的事。

## 两种方式

- **新建项目**：`npx bedrock-cui create <名字>` 生成的就是一个 sapdon 项目，已经配置好，见[快速上手](quick-start.md)。
- **已有的 sapdon 项目**：按本节的步骤接入。

sapdon 负责项目结构、清单、UUID、脚本打包与部署，bedrock-cui 负责界面与预览。

下文默认构建国际版服务端表单。网易工程请看[登记网易画布](#登记网易画布)，两种目标使用同一个 `useSapdon()` 入口。

## 接入已有的项目

安装 bedrock-cui：

```bash
npm install bedrock-cui
```

在项目根目录添加配置 `cui.config.mjs`：

```js
import { defineConfig } from 'bedrock-cui'
import book from './ui/book.screen.mjs'

export default defineConfig({
    namespace: 'book',
    screens: [book],          // 项目中的界面（界面文件的写法见「界面文件」一章）
    textures: ['res'],        // 存放资源包文件的目录
})
```

在构建入口（`main.mjs` 或 `main.ts`）中，提交之前调用 `useSapdon()`：

```js
import { GRegistry, addPacketResolver, registry } from '@sapdon/core'
import { UISystemRegistry } from '@sapdon/ui'
import { useSapdon } from 'bedrock-cui/node'
import config from './cui.config.mjs'

// ……项目中其他 sapdon 内容的登记

useSapdon(config, { GRegistry, UISystemRegistry, addPacketResolver })
registry.submit()
```

`addPacketResolver` 可以省略：传入时，bedrock-cui 编译出的 JSON UI 文件写成紧凑的 JSON；省略时由 sapdon 按缩进写出，内容相同，但文件大得多（嵌套很深的组件树中，缩进约占八成）。

行为包脚本的写法与新建的项目相同：

```js
import './cui.generated.js'
import book from '../ui/book.screen.mjs'

book.open(player)
```

预览使用 `npx bedrock-cui dev`。

## useSapdon 做的事

`useSapdon()` 在 sapdon 注册表的提交前钩子中执行：

- 编译界面，输出静态检查结果，存在错误时构建失败；
- 将编译出的 JSON UI 文件登记到注册表，与 sapdon 的其他界面合并；
- 将 `cui.generated.js` 与其类型声明写入配置的 `scripts` 目录（默认为 `scripts/`）；
- 将字形图写入 `res/`。

`cui.generated.js` 与 `cui.generated.d.ts` 每次构建时重新生成，可以加入 `.gitignore`。

## 登记网易画布

使用含网易适配器的 CUI 源码构建。把 `defineUI` 页面放进 `screens`，在 `netease.scriptDir` 填行为包内的 Python 包目录。下面的代码放在 SAPDon 4 的构建入口。项目同时登记物品、方块时，把唯一一次 `registry.submit()` 留到最后。

```js
import { GRegistry, addPacketResolver, registry } from '@sapdon/core'
import { defineUI, Label, Page } from 'bedrock-cui'
import { useSapdon } from 'bedrock-cui/node'

const status = defineUI({
    id: 'cui_ui:status_panel',
    props: { title: { type: String, default: '空闲' } },
    page: ({ title }) => new Page().add(new Label(title).setSize(100, 14)),
})
const config = {
    namespace: 'example',
    screens: [status],
    netease: { scriptDir: 'demo_script/client' },
}
useSapdon(config, { GRegistry, addPacketResolver })
registry.submit()
```

执行 `sapdon compile` 后，资源包的 `ui/_ui_defs.json` 应包含 `ui/status_panel.json`，行为包的 `demo_script/client/status_panel.py` 提供 `CuiScreen`。在手写客户端模块中继承这个类，按[网易客户端示例](netease.md#让客户端提供数据)注册界面和处理动作。构建只生成画布和绑定，游戏中的库存与结算由模组负责。

- `netease.moduleName` 可按页面指定 Python 模块名，如 `screen => 'StatusScreen'`。省略时取界面 id 去掉 `cui_ui:` 的部分。目录和模块名使用 Python 标识符，目录用 `/` 分隔。
- 可以在 [defineUI 中直接写 pocket](netease.md#两种布局共用数据和动作)，也可以给 `netease.pocket` 传入同 id 的携带版页面数组。同一界面只选一种。编译器核对绑定和模板，游戏按 `$pocket_screen` 选择布局。未提供第二种布局的页面共用原布局。
- 已经使用 `@sapdon/ui` 的项目可以同时传入 `UISystemRegistry` 合并登记。只用画布时传上例的两个成员即可，避免引入该包默认登记的箱子与 HUD。

要独立编译同一份配置，将最后两行换成下面的调用。它只返回内存中的文件，保存时需把 `ui` 的相对路径合入资源包的 `ui/_ui_defs.json`。

```js
// 接上例
import { CuiApp } from 'bedrock-cui/node'
const { ui, python, textures } = CuiApp.fromConfig(config).compileNetease()
```

`ui` 和 `textures` 分别按资源包相对路径提供 JSON 对象和 PNG 字节，`python` 按行为包相对路径提供源码。单个页面也可直接调用 [compileNeteaseScreen](netease.md#编写画布)。国际版仍用 `CuiApp.compile()`，或省略 `netease` 再调用 `useSapdon()`。

## 注意事项

- 不应同时使用 `@sapdon/ui` 中的服务端表单界面（`ServerFormUI`、`SapdonFormUI`、`SapdonGuideBook`）。它们与 bedrock-cui 都改写 `ui/server_form.json`，构建时报错。

bedrock-cui 依赖 sapdon 4。完整的示例见仓库的 `examples/sapdon-project`。
