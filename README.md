# Bob（`bob`）OhMyGame 插件

基于用户本机 [Bob](https://github.com/Bndrwe/bob) 引擎（CLI + `bob-mcp.py` + 本地 `bob` Skill）的 OhMyGame 独立 3D 建模与路径追踪插件。插件本身不打包任何引擎二进制，也不依赖云端服务：所有建模、封闭性校验、三视图绘制与路径追踪渲染均在本机完成。

---

## 一、插件介绍

### 核心特性

- **本地优先与未安装引导**
  - 自动检测本机 `bob` CLI、`bob-mcp.py`、`bob-live` 与 `python3`。
  - 当本机尚未安装 Bob 时，`bob_status` 不会报错退出，而是返回官方安装命令与仓库地址；调用建模/渲染/语法工具时返回清晰的引导提示；工作台顶部横幅与「本地环境与安装引导」弹窗提供 macOS/Linux 与 Windows PowerShell 一键复制安装命令及「重新检测」按钮。
- **4 模式零依赖 WebGL2 工作台**（`pages/panel.html`、`pages/viewer.js`）
  - **材质（3D）**：原生 WebGL2 PBR 轨道预览，支持金属度/粗糙度、自发光、玻璃透射、嵌入式贴图、GPU 实例化（`EXT_mesh_gpu_instancing`）、骨骼蒙皮与 glTF 动画播放。
  - **线框（Wire）**：叠加清晰的三角面拓扑线框。
  - **渲染（Render）**：展示 Bob 生成的真实路径追踪 PNG 预览图。
  - **三视图（Plan）**：展示 Bob 生成的前视 / 右视 / 顶视正交工程蓝图 SVG。
  - 自适应亮/暗主题与中/英文双语界面，支持历史版本 `<omg-select>` 切换、拖入/发送到聊天、项目 `.glb` 自动离屏缩略图及双语提示词卡。
- **几何体检与动画保护**
  - 实时报告三角面数、部件/网格/材质数、米制包围盒尺寸、总体积、地面基准（`Y = 0`）、封闭流形状态（`WT=ok` / `WT=NO` 及 `leakyParts` 破面详情）、动画片段列表与引擎警告。
  - 当 `.pipe` 脚本包含 `frames > 1` 或 `clips()` 时，自动拆分为两步构建（先导出含完整动画的 `.glb` + `.svg`，再单帧渲染 `preview.png`），避免渲染参数截断动画片段。
- **候选版本管理与安全成对导入**
  - 每次构建生成独立候选版本，保存在 `.ohmygame/media/plugins/bob/<name>/<revision>/`（含 `model.pipe`、`model.glb`、`preview.png`、`drawing.svg` 与 `metadata.json`）。
  - 经用户确认后，由 `bob_import` 成对写入项目目录（默认 `assets/models/<name>.pipe` 与 `.glb`），内置 SHA-256 哈希校验、覆盖确认保护（`update: true`）以及写入失败自动回滚。
- **6 个内置预渲染示例**
  - 随插件附带 `lantern`（港口提灯）、`potion`（炼金药瓶）、`campfire`（营地篝火）、`anvil`（铁匠铁砧）、`chest`（黄铜宝箱）、`turret`（发条炮塔），均包含预生成的封闭零警告 `.pipe`、`.glb`、路径追踪 `.png` 与三视图 `.svg`。即使尚未安装 Bob，首次打开工作台也能直接浏览体验。

### 后端工具一览（Agent / CLI Entries）

以下 8 个工具定义在 [entries.mjs](./entries.mjs)，由 OhMyGame 暴露为 `bob_*` MCP 工具与 `omg bob <command>` CLI 命令：

| 工具名 | 作用域 / 风险 | 用途 |
| --- | --- | --- |
| `bob_status` | `global` / `read` | 检测本地 `bob` CLI、`bob-mcp.py`、`bob-live` 与渲染设备；未安装时返回官方安装命令 |
| `bob_spec` | `global` / `read` | 查询 Bob-Pipe 语法或专题（`materials`、`scene`、`anim`、`rig`、`sculta`、`cli`、`all` 或具体命令名）；优先走本地 `bob-mcp`，不可用时回退 `bob spec` |
| `bob_generate` | `project` / `write` | 由脚本代码或内置示例构建候选版本（`.pipe`、`.glb`、路径追踪 `preview.png`、三视图 `drawing.svg`） |
| `bob_export` | `project` / `write` | 将项目 `.pipe` 重建为候选版本（默认 `glb`），或直接导出 `stl` / `obj` / `3mf` / `step` / `usdz` / `svg` 到 `.ohmygame/media/plugins/bob/exports/` |
| `bob_render` | `project` / `write` | 对项目 `.pipe` 或候选版本执行路径追踪或快速光栅渲染，输出 PNG 或动画 GIF 到 `.ohmygame/media/plugins/bob/renders/`，支持视角预设（`auto`/`iso`/`front`/`back`/`left`/`right`/`top`） |
| `bob_inspect` | `project` / `read` | 检查项目 `.glb` / `.stl` / `.obj` / `.3mf` / `.ply` / `.off` 文件或已保存的候选版本统计信息 |
| `bob_list` | `project` / `read` | 列出已生成的候选版本、历史修订和项目内现有 `.glb` / `.pipe` 模型 |
| `bob_import` | `project` / `write` | 将确认通过的候选版本成对导入项目为 `.pipe` + `.glb`；覆盖已有路径须显式传 `update: true` |

### 目录结构

```text
plugin/
├── omg-plugin.json          # 插件清单、中英双语文案、programs 声明、pages/entries/skills 入口
├── entries.mjs              # 8 个后端入口（bob_status ~ bob_import）的 schema 与调度
├── lib/
│   ├── runtime.mjs          # 本地 CLI / MCP 探测、语法查询、构建、渲染、导出与检查
│   ├── assets.mjs           # 候选版本存储、项目文件扫描、SHA-256 校验与成对导入/回滚
│   ├── inspect.mjs          # 零依赖 GLB 2.0 解析器（包围盒、三角面、实例化、动画片段）
│   └── math.mjs             # 向量、矩阵、四元数与 Box3 基础数学库
├── pages/
│   ├── panel.html / .css / .js  # 工作台主界面、环境检测弹窗、历史版本与导入确认
│   ├── viewer.js            # 零依赖 WebGL2 PBR 渲染器与离屏缩略图生成
│   └── samples.js           # 6 个内置示例的预计算几何统计数据
├── skills/
│   └── bob-assets/SKILL.md  # 插件工作流编排 Skill（串联本地 bob Skill 与 bob_* 工具）
├── assets/
│   ├── icon.svg             # 64×64 全尺寸插件图标
│   └── samples/             # 6 组预生成的 .pipe / .glb / .png / .svg 示例
└── README.md                # 本文档
```

---

## 二、依赖说明

| 依赖项 | 是否必需 | 说明 |
| --- | --- | --- |
| **OhMyGame 宿主** | 必需 | 提供插件隔离沙盒、Node.js 运行时、`host.which` / `host.run` / `host.mcp` / `host.save` / `host.write` 及前端 UI Kit |
| **本地 `bob` CLI** | 建模 / 渲染 / 导出必需 | 来自 [Bndrwe/bob](https://github.com/Bndrwe/bob) 的单文件零依赖二进制，默认支持多核 CPU，视本机硬件与上游支持使用 GPU。仅浏览内置示例或读取项目 `.glb` 基础几何指标时可不安装 |
| **本地 `bob-mcp.py`（或 `bob-mcp`）** | 可选（推荐） | Bob 官方单文件 stdio MCP 服务，优先用于语法规范查询与非 GLB 网格检测；未安装或不可用时自动降级回退至 `bob` CLI |
| **Python 3.8+** | 仅运行 `bob-mcp.py` 时需要 | `bob-mcp.py` 仅使用 Python 标准库，**无需安装任何第三方 pip 包** |
| **本地 `bob-live`** | 可选 | Bob 官方浏览器实时预览辅助工具，`bob_status` 会检测并报告是否就绪 |
| **本地 `bob` Skill** | 可选（推荐） | 由官方安装脚本同步安装，向 AI 提供建模经验及 `scenes.md` 场景规范 |
| **WebGL2** | 可选（工作台 3D 交互） | 若当前环境不支持 WebGL2，自动降级为静态渲染图与三视图显示 |
| **npm / CDN 第三方依赖** | **无（零依赖）** | 后端仅使用 Node 内置模块（`node:fs/promises`、`node:path`、`node:crypto`），前端 `viewer.js` 为原生 WebGL2，不依赖 `node_modules` |

### 官方安装方式

- **macOS / Linux：**
  ```sh
  curl -fsSL https://raw.githubusercontent.com/bndrwe/bob/main/tools/install.sh | sh
  ```
- **Windows (PowerShell)：**
  ```powershell
  irm https://raw.githubusercontent.com/bndrwe/bob/main/tools/install.ps1 | iex
  ```

官方安装脚本会一并安装 `bob` CLI、`bob-mcp.py`、`bob-live` 与本地 `bob` Agent Skill。若安装在非标准目录，可在 **OhMyGame 设置 › 插件 › Bob** 中手动指定各程序路径。

---

## 三、CLI、MCP 与 Skills 从哪里读取

### 1. CLI（`bob` / `bob-live`）

在 [omg-plugin.json](./omg-plugin.json) 的 `programs` 字段声明，由 [runtime.mjs](./lib/runtime.mjs) 通过 `host.which()` 解析路径、通过 `host.run()` 无 shell 直接拉起（宿主会自动剥离 `OMG_*` 环境变量）。

查找优先级：**OhMyGame 设置 › 插件 › Bob 中的用户手动覆盖路径 → 系统 `PATH` 与 `programs.<id>.find` 候选路径**：

- **`bob`**：`bob`、`~/.local/bin/bob`、`/opt/homebrew/bin/bob`、`/usr/local/bin/bob`、`bob.exe`、`bob.cmd`、`~/.local/bin/bob.cmd`
- **`bob-live`**：`bob-live`、`~/.local/bin/bob-live`、`/opt/homebrew/bin/bob-live`、`/usr/local/bin/bob-live`

检测到 `bob` 后，`detectRuntime()` 会依次执行 `bob version` 与 `bob devices` 做健康检查并采集版本与渲染设备信息。

### 2. MCP（区分两层 MCP）

请区分本插件生态中的两层 MCP：

1. **本插件对外提供的 MCP 工具**：由 `entries.mjs` 导出，经 OhMyGame 宿主暴露为 `bob_status`、`bob_spec`、`bob_generate`、`bob_export`、`bob_render`、`bob_inspect`、`bob_list`、`bob_import`，供聊天 AI 与 `omg bob` CLI 调用。
2. **本插件后端主动消费的本地 Bob 官方 MCP（`bob-mcp.py` / `bob-mcp`）**：在 `omg-plugin.json` 的 `programs.bob-mcp` 与 `programs.python3` 中声明，查找优先级同样为「设置页覆盖路径 → `PATH` 与候选路径」：
   - **`bob-mcp`**：`bob-mcp.py`、`bob-mcp`、`~/.local/bin/bob-mcp.py`、`~/.local/bin/bob-mcp`、`/opt/homebrew/bin/bob-mcp.py`、`/usr/local/bin/bob-mcp.py`
   - **`python3`**：`python3`、`/usr/bin/python3`、`/opt/homebrew/bin/python3`、`/usr/local/bin/python3`、`python`、`python.exe`

**启动方式与环境变量**（见 `runtime.mjs` 的 `mcpServerConfig()`）：

- 若 `bob-mcp` 路径以 `.py` 结尾，使用 `python3 <mcpPath>` 以 stdio MCP 协议启动（需要检测到 `python3`）；否则直接执行 `bob-mcp`。
- 透传环境变量：`BOB=<bobPath>` 与 `BOB_MCP_DIR=<host.project || host.data>`。
- 连接由 OhMyGame 宿主按 `(cwd, program, args, env)` 池化复用。

**各工具的路由与降级策略**：

| 插件入口 | 首选通道 | 失败 / 缺失时的回退策略 |
| --- | --- | --- |
| `bob_status` | `host.mcp` 调用 `tools/list` 探测工具数量 | 标记 `mcp.kind` 为 `missing` 或 `unavailable`，不影响 CLI 状态 |
| `bob_spec` | 本地 MCP `spec` 工具 | 自动回退到 `bob spec [topic]` CLI |
| `bob_inspect` | 非 `.glb` 文件优先走本地 MCP `inspect` | 回退到 `bob inspect --json`；`.glb` 结合内置 `lib/inspect.mjs` 与 `bob inspect --json`（即使未安装 Bob 也能解析 `.glb` 基础指标） |
| `bob_generate` / `bob_export` / `bob_render` | 直接调用 `bob eval --json ...` CLI | 无（需本地安装 `bob` CLI；直接走 CLI 以精确控制多产物输出、动画两步构建和进度上报） |

### 3. Skills（区分两层 Skill）

1. **插件内置 Skill（工作流编排层）**
   - 位置：[skills/bob-assets/SKILL.md](./skills/bob-assets/SKILL.md)，通过 `omg-plugin.json` 的 `"skills": "./skills"` 注册。
   - 启用插件或通过 `omg plugin dev` 关联后，OhMyGame 会将其自动注入项目对话技能目录（例如 `.ohmygame/chat-skills/<chat-id>/bob-assets/SKILL.md`）。
   - 职责：定义 `bob_status` → `bob_spec` → `bob_list` → `bob_generate` → 人工确认后 `bob_import` 的完整建模与审核闭环，以及未安装时的引导行为。
2. **用户本机 Bob 官方 Skill（建模语法与场景指南层）**
   - 位置：由 Bob 官方安装脚本安装到本机代理技能目录（如 `~/.agents/skills/bob/SKILL.md` 及同目录的 `scenes.md`，或客户端对应的 skills 目录如 `~/.claude/skills/bob/` 等）。
   - 协同策略：`bob-assets/SKILL.md` 明确指示 AI **优先遵循本机 `bob` Skill 的建模建议**，并通过 `bob_spec` 实时从本机拉取语法规范；本插件不离线拷贝或硬编码上游完整文档。

---

## 四、后续 Bob 上游 GitHub 更新了怎么办？

上游仓库：<https://github.com/Bndrwe/bob>

### 1. 普通用户升级流程

1. 重新运行官方安装脚本覆盖升级（或从 [GitHub Releases](https://github.com/Bndrwe/bob/releases/latest) 下载新版二进制替换本地 `bob`、`bob-mcp.py`、`bob-live` 与 Skill）。
2. 在插件工作台点击右上角状态胶囊打开弹窗，点击 **「重新检测」**（或在聊天/CLI 中执行 `bob_status` / `omg bob status`），即刻生效，**无需重装或更新插件**。
3. 若曾在 **OhMyGame 设置 › 插件 › Bob** 填写过手动覆盖路径，请同步替换该路径下的文件，或清空覆盖以恢复自动检测。

### 2. 自动生效（通常无需改插件代码）的更新

- **Bob-Pipe 新语法 / 新算子 / 新材质 / 新场景特性**：`bob_spec` 每次实时读取本机 `bob-mcp` / `bob spec`，本机 Skill 同步更新后 AI 即可直接使用。
- **渲染器画质、性能与 GPU 后端改进**：构建与渲染直接调用本机 `bob` 可执行文件。
- **`bob-mcp.py` 内部协议与工具列表优化**：`bob_status` 通过 `tools/list` 动态探测。

### 3. 需要同步适配插件的破坏性变更（维护者对照表）

如果上游发生以下变更，按对应位置更新插件代码：

| 上游变更点 | 插件耦合位置 | 适配要点 |
| --- | --- | --- |
| CLI 子命令或参数变化（`version`、`devices`、`spec`、`eval --json --full --scene/--merge --no-strict --out --draw --render --size --spp --fast --preview --frames --fps`、`inspect --json`） | `plugin/lib/runtime.mjs` | 对照新版 `bob --help` 与 `bob spec cli` 调整参数拼接 |
| 动画脚本写法或 `render()` 签名变更 | `plugin/lib/runtime.mjs` | 检查 `isAnimatedScript` 正则（当前匹配 `/\b(frames\s*=\s*(?!1\b)\d+|clips\s*\()/`）及 `renderScript` 末尾追加的 `render(view="...")` |
| `--json` 输出字段结构变化（`ok`、`error`、`parts.*`、`warnings`、`log`、`render`、`elapsed_ms`、`written`） | `plugin/lib/runtime.mjs` | 检查 `parseJsonReport()` 与 `summarizeBobReport()` 的字段映射 |
| `bob-mcp.py` 工具名、入参或环境变量变化（`spec({ topic })`、`inspect({ path, cwd })`、`BOB`、`BOB_MCP_DIR`） | `plugin/lib/runtime.mjs` | 检查 `mcpServerConfig()`、`spec()`、`inspectMeshFile()` |
| 官方安装脚本 URL 或默认安装目录变化 | `plugin/omg-plugin.json`、`plugin/lib/runtime.mjs`、`plugin/pages/panel.js`、`plugin/skills/bob-assets/SKILL.md` | 同步更新 `programs.*.find`、`INSTALL_GUIDE`、`INSTALL_UNIX` / `INSTALL_WIN` 与安装提示文案 |
| 新增导出格式或 glTF 压缩扩展（如 Draco / Meshopt 等） | `plugin/entries.mjs`、`plugin/lib/runtime.mjs`、`plugin/lib/inspect.mjs`、`plugin/pages/viewer.js` | 更新 `exportFormat` 的 `allowed` 列表、`entries.mjs` 的 `enum`；若引入压缩扩展需同步适配 GLB 解析与预览 |
| 内置 6 个 `.pipe` 示例在新版语法下出现警告或变更 | `plugin/assets/samples/`、`plugin/pages/samples.js` | 用新版 `bob` 重新编译 6 个 `.pipe` 刷新 `.glb` / `.png` / `.svg`，并同步更新 `samples.js` 中的面数、体积与包围盒统计 |

### 4. 升级后的回归验证清单

1. **检查 CLI 输出**：在终端确认 `bob version`、`bob devices`、`bob --help`、`bob spec cli` 行为与参数符合预期。
2. **校验插件清单与只读示例**：运行 `omg plugin check plugin`（或在 OhMyGame 对话中调用 MCP `plugin_check`），确保无报错或警告。
3. **端到端冒烟验证**：依次验证 `bob_status`、`bob_spec`、`bob_generate`、`bob_render`、`bob_export`、`bob_inspect`、`bob_list` 与 `bob_import`。
4. **视觉回归**：若改动了工作台页面或刷新了内置示例，运行 `omg plugin shot bob` 检查浅色/深色与中/英文渲染图。
5. **发版**：如有插件代码适配，递增 [omg-plugin.json](./omg-plugin.json) 中的 `version`，确认无误后按需执行 `omg plugin publish plugin`。

---

## 五、本地开发与发布命令

- `omg plugin check plugin` — 校验清单、文件、schema、体积上限并运行只读 `examples`。
- `omg plugin dev plugin --yes` — 将当前 `plugin/` 目录关联到本地 OhMyGame 开启热重载。
- `omg plugin shot bob` — 拍摄工作台浅色/深色与中/英文截图。
- `omg plugin publish plugin` — 仅在需要发布时执行。

## License

- **Bob 引擎：** [Bndrwe/bob](https://github.com/Bndrwe/bob)（MIT License，由用户自行安装在本机）。
