# 在 Sapdon 中使用

bedrock-cui 通过 [Sapdon](https://github.com/Meteage/sapdon) 构建附加包。本节介绍在已有的 Sapdon 项目中接入 bedrock-cui 的步骤，以及接入之后构建时发生的事。

## 两种方式

新项目按[快速上手](quick-start.md#创建项目)创建，模板已经登记了两页小书。已有项目按下面的步骤接入。

Sapdon 负责项目结构、清单、UUID、脚本打包与部署，bedrock-cui 负责界面与预览。

下文默认构建国际版服务端表单。网易工程请看[登记网易画布](#登记网易画布)，两种目标使用同一个 `useSapdon()` 入口。

## 接入已有的项目

先按[快速上手](quick-start.md#运行仓库里的示例)编译框架。假设项目目录与 `bedrock-cui` 源码目录同级，在项目根目录安装本地构建。

```bash
npm install --install-links ../bedrock-cui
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

// ……项目中其他 Sapdon 内容的登记

useSapdon(config, { GRegistry, UISystemRegistry, addPacketResolver })
registry.submit()
```

`addPacketResolver` 可以省略：传入时，bedrock-cui 编译出的 JSON UI 文件写成紧凑的 JSON；省略时由 Sapdon 按缩进写出，内容相同，但文件大得多（嵌套很深的组件树中，缩进约占八成）。

行为包脚本的写法与新建的项目相同：

```js
import './cui.generated.js'
import book from '../ui/book.screen.mjs'

book.open(player)
```

预览使用 `npx bedrock-cui dev`。

## useSapdon 做的事

`useSapdon()` 登记提交前钩子，提交时只编译所选目标。配置了 `netease` 时，使用[网易画布](#登记网易画布)的编译路径，跳过国际版表单构建。未配置时，钩子为国际版执行以下步骤。

- 编译界面，输出静态检查结果，存在错误时构建失败；
- 将编译出的 JSON UI 文件登记到注册表，与 Sapdon 的其他界面合并；
- 有普通页面时，将 `cui.generated.js` 与其类型声明写入配置的 `scripts` 目录（默认为 `scripts/`）；
- 将字形图写入 `res/`。

`cui.generated.js` 与 `cui.generated.d.ts` 每次构建时重新生成，可以加入 `.gitignore`。

## 登记原生容器

把页面放进 [containers](container.md#在项目里登记容器)。只含容器的项目，国际版省略 `netease`，网易填写 `netease: {}` 即可。混合项目有网易普通画布时仍需指定 `scriptDir`。

`useSapdon` 会登记目标平台的界面和贴图。方块标识、行为包和库存仍由项目管理。可以用返回的 `app.compileContainers(target).blocks` 取得方块配置和可选的服务端模块。已有国际版 `ui/_ui_defs.json` 时传入 `UISystemRegistry` 合并清单。其他包已经登记了同名界面时，先解决文件冲突再构建。

## 登记网易画布

使用含网易适配器的 CUI 源码构建。把 `defineUI` 页面放进 `screens`，在 `netease.scriptDir` 填行为包内的 Python 包目录。下面的代码放在 Sapdon 4 的构建入口。项目同时登记物品、方块时，把唯一一次 `registry.submit()` 留到最后。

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

bedrock-cui 依赖 Sapdon 4。完整的示例见仓库的 `examples/sapdon-project`。
