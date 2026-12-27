# 参与 Frame Clash 开发

欢迎贡献战斗手感、关卡、模型、音效、联机同步和性能优化。第一次运行先看 [README](README.md#development)。

## 本地迭代

1. Fork 仓库，在自己的分支开发。使用 Node.js 24，首次安装及锁文件变化后执行 `npm ci`。
2. 游戏使用原生 ES 模块和 esbuild。`npm run debug` 在根目录生成 `test.html`，可在桌面浏览器中直接打开。修改客户端后重新生成并刷新。调试页会暴露 `window.game`，发布请改用 `npm run build`。
3. 前后端一起调试用 `npm start`。修改文件后 Ctrl+C 停止进程，再次执行 `npm start`。只改后端时用 `npm run serve` 重启更快。
4. 复现联机问题可使用两个独立浏览器上下文，例如普通窗口和隐身窗口，分别注册游戏账号。自动化联机测试会单独建库。

### 常用入口

[架构导览](docs/architecture.md) 说明了每层的职责、模型预处理、切换场景的顺序、性能测量方法和跨版本对战回放。

| 开发内容 | 文件 | 建议验证 |
| --- | --- | --- |
| 机体数据、射击或近战 | `src/content/units/`、`src/simulation/`、`src/melee.js` | `node --test qa/melee.test.mjs qa/links.test.mjs` |
| 网页加载、模型与缓存 | `build/`、`src/resources/`、`server/web.mjs` | `npm run test:architecture` 和 `npm run test:stream` |
| 机库、菜单、指南、结算 | `src/screens.js`、`src/ui/`、`src/style.css` | `npm run test:stream` |
| 动作、特效和 HUD | `src/rig/`、`src/fx/`、`src/hud/` | `npm run debug` 后执行 `node qa/melee-browser.mjs` 和 `node qa/contact.mjs` |
| 画质和帧时间 | `src/render/`、`src/surfaces.js`、`src/geometry.js` | `npm run lookdev` 和 `npm run test:stream` |
| 驾驶员、成长和结算 | `src/career.js`、`src/pilotHub.js`、`server/pilots.mjs` | `node --test qa/pilots.test.mjs` |
| 联机同步 | `src/protocol/`、`src/online.js`、`server/matches.mjs`、`server/verify.mjs` | `npm run test:online-browser` |
| 武装与挂点 | `src/modules.js`、`src/auxiliary.js`、`src/moduleRig.js` | `node --test qa/modules.test.mjs` |
| 讨伐战 | `src/raid.js`、`src/raidData.js`、`src/raidArt.js`、`src/raidHUD.js` | `node --test qa/raid.test.mjs`，构建后可跑 `node qa/raid-online.mjs` |
| 战役编排 | `src/campaigns.js`、`src/chronicle/` | `node --test qa/campaign.test.mjs qa/chronicle.test.mjs` |

模拟逻辑同时供客户端、房间服务和战后复算使用。改动伤害、冷却、随机数或输入时，检查同一组输入能否在两端得到相同结果。浏览器专用的 DOM、音效和特效逻辑留在表现层。

### 自动化测试

```sh
npm test
node qa/foundry.mjs --data
npm run build
npx playwright install chromium
npm run test:offline
npm run test:stream
node qa/online-browser.mjs
```

前两项不需要浏览器。最后三项会启动 Chromium，需要可用的 WebGL 2。已有 Chrome 可以跳过 Playwright 的浏览器下载，设置 `CHROMIUM_BIN` 指向浏览器可执行文件。例如在 macOS 上可以这样设置。

```sh
export CHROMIUM_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
npm run test:offline
```

`test:offline` 在断网环境下导入模型、开战、返回机库并检查外部请求。可用 `OFFLINE_HTML` 指定从离线包解压的 HTML 完整路径。`test:stream` 使用单独的临时构建与临时数据库，覆盖按需下载、Worker 回退、不同画质、断线重试和场景切换。`node qa/online-browser.mjs` 验证已有网页构建，`npm run test:online-browser` 会先重新构建。两者都使用临时测试房间。

### 模型和资源

已导出的运行资源保存在 `assets/`。修改 3D 资产时再安装 Blender 4.5 LTS，并确保 `blender` 在 PATH 中，或设置 `BLENDER` 指向可执行文件。导出脚本使用 Bash。修改单个模型可用下面的命令。

```sh
npm run art:export -- pilot_ranger
node qa/foundry.mjs --data
npm run build
```

手工修改现有工程后执行 `npm run art:export -- 模型库名`。`--generate` 会覆盖仍由生成脚本维护的工程，只在明确需要重新生成时使用。提交源工程和对应的游戏资源，修改过生成脚本时也一并提交。讨伐战使用同一份模型生成画面和部位碰撞，运行 `npm run test:architecture` 和 `npm run build:web` 可核对浏览器与服务端的关节、顶点和索引。具体参数见[工坊说明](art/foundry/README.md)。

## 服务配置

| 环境变量 | 默认值 | 作用 |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | HTTP 监听地址 |
| `PORT` | `8081` | 页面和 API 共用的端口 |
| `DATA_DIR` | 项目根目录下的 `data/` | SQLite 数据目录 |
| `PUBLIC_ORIGIN` | 按请求主机推导 | 外部访问服务的完整源，例如 `https://game.example.org` |
| `COOKIE_SECURE` | 未开启 | 经 HTTPS 提供服务时设为 `1` |
| `STATIC_ORIGIN` | 未设置 | 可选的独立静态机库来源 |

网页部署需同时复制 `dist/index.html`、`dist/site.json` 和整个 `dist/assets/` 目录。先构建到独立目录，再一起切换入口、资源和服务端。账户数据存放在独立的 `DATA_DIR`。`test.html` 和调试构建只用于本地。

通常使用同源部署即可。使用反向代理时将 `/` 和 `/api/` 一并转发到 Node 服务，`PUBLIC_ORIGIN` 填写浏览器实际访问的源，末尾不带斜杠。若机库另设静态站点，构建和启动时都要设置 `STATIC_ORIGIN` 与 `PUBLIC_ORIGIN`。两者分别对应机库和房间服务，建议使用同站点的两个来源。机库只共享账号与驾驶员接口，进入联机大厅会切换至房间服务。离线包使用默认配置构建。

## 常见问题

- **启动时报找不到 `node:sqlite`**　执行 `node -v`，切换到 Node.js 24 后重新执行 `npm ci`。
- **启动时报 `EADDRINUSE`**　端口已被占用。macOS/Linux 用 `PORT=8090 npm start`，PowerShell 用 `$env:PORT = "8090"` 后执行 `npm start`。
- **双击页面后卡在加载**　确认打开的是 `dist/机动对战 · 离线PvE.html` 或已经解压的离线包。`dist/index.html` 需要通过 HTTP 服务访问，检查浏览器硬件加速、WebGL 2 和 WebAssembly。`src/index.html` 只是构建模板。
- **另一台电脑连不上**　确认使用了局域网监听选项、主机的实际局域网地址，以及系统防火墙允许该端口。对方电脑上的 `127.0.0.1` 指向对方自己。

## 提交改动

新增、改名或移除机体、模式时，请在同一个 PR 里更新 [README](README.md)，核对首页数量和游戏内名称。机体写明定位与招牌打法，模式写明入口、人数、目标及联机或观战支持。讨伐战 Boss 列在对应模式下，单独统计。

Pull Request 请写明改动目的、复现步骤和验证结果。画面或动作调整请附同机位对比，最好注明机体、地图和触发方式。新增美术或音频请记录来源和许可，勿提交个人存档、账号数据、密钥、构建目录或临时录屏。
