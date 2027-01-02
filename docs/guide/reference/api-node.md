# bedrock-cui/node

构建工具只在 Node.js 中使用。先按[项目配置与编译](../project.md)选择目标，已有项目可直接[接入 Sapdon](../sapdon.md)。

本页由 `scripts/gen-api-reference.mjs` 生成并与源码核对。详细用法见指南中的相关章节。

## 构建

| 名称 | 种类 | 说明 |
|---|---|---|
| `useSapdon` | 函数 | 按项目配置接入 Sapdon 的构建（在 Sapdon 项目的入口文件中调用）。 |
| `CuiApp` | 类 | fromConfig() 读取项目配置，compile() 和 compileNetease() 分别生成两端的普通页面和原生容器资源。compileContainers(target) 只生成容器，useSapdon() 接入 Sapdon 构建。 |
| `checkScripts` | 函数 | 对行为包中的脚本做类型检查，返回错误信息。 |

## 资源

| 名称 | 种类 | 说明 |
|---|---|---|
| `copyRuntime` | 函数 | 将脚本端运行时复制到指定目录。 |

## 类型

| 名称 | 种类 | 说明 |
|---|---|---|
| `CuiCompiled` | 接口 | CuiApp.compile() 的结果。 |
| `ContainerBundle` | 接口 | compileContainers(target) 的结果。files 与 textures 合并资源，blocks 和 standalone 按页面 id 保存方块配置、可选服务端模块与独立容器信息。 |
| `NeteaseBundle` | 接口 | CuiApp.compileNetease() 返回的界面、Python 绑定与贴图。 |
| `NeteaseOptions` | 接口 | 网易画布的 Python 包目录、模块名和携带版页面。 |
| `SapdonCore` | 接口 | useSapdon() 所需的 Sapdon 模块成员。 |
