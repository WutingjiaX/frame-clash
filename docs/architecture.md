# Frame Clash 架构导览

玩家从浏览器进入机库。服务端和浏览器共享战斗模拟，网页和离线文件共享游戏代码。要改武器或机体，先找到下表中的责任模块。

| 改动 | 从哪里读起 | 最短验证路径 |
| --- | --- | --- |
| 机体参数、别名、姿势和 CPU 倾向 | [单机体配置](../src/content/units/) → [机库顺序](../src/content/roster.js) | `npm run test:architecture` |
| 新增模式、编队、观战选项 | [模式数据](../src/content/modes.js) → [座位和候补](../src/formation.js) → [模拟构造](../src/simulation/create.js) | 构造测试及 [联机用例](../qa/online.test.mjs) |
| 新增武器、取消窗、判定 | [输入意图](../src/simulation/intent.js) → [起手](../src/simulation/weapons.js) → [动作](../src/simulation/actions.js) → [弹道](../src/simulation/projectiles.js) → [伤害](../src/simulation/damage.js) | `node --test qa/melee.test.mjs qa/links.test.mjs qa/clash.test.mjs` |
| 手臂、躯干、武装与轨迹 | [动作采样](../src/rig/drive.js) → [各部位姿态](../src/rig/) → [挂点](../src/rig/attachments.js) | `npm run debug` 后执行 `node qa/contact.mjs` 和 `node qa/bake-strikes.mjs --check` |
| 机库、指南、设置与结算 | [事件入口](../src/screens.js) → [界面分区](../src/ui/) → [样式顺序](../src/style.css) | `npm run test:roster`、`npm run test:stream`、`node qa/release.mjs` |
| 机体外形和部位碰撞 | [Blender 源工程](../art/foundry/README.md) → [模型库](../src/resources/library.js) → [讨伐战关节](../src/raidRig.js) | `node qa/foundry.mjs --data` 和 `npm run test:architecture` |
| 弹道遮挡、命中、爆炸和碎片 | [碰撞查询](../src/physics/queries.js) → [判定](../src/simulation/targeting.js) → [粒子](../src/fx/particles.js) / [碎片](../src/debris.js) | `node --test qa/physics.test.mjs qa/pipeline.test.mjs qa/raid.test.mjs` |
| 相机、粒子、音频与战斗 HUD | [帧循环](../src/runtime/tick.js) → [特效](../src/fx/) / [HUD](../src/hud/) / [音频](../src/audio.js) | `npm run test:cutins` |
| 加载、预取、资源格式 | [场景清单](../src/resources/catalog.js) → [加载边界](../src/resources/pipeline.js) → [解码](../src/resources/decode.js) | `npm run test:stream` |
| 画质、材质和帧率 | [渲染管线](../src/render/pipeline.js) → [后处理](../src/render/post.js) / [帧预算](../src/render/budget.js) | `node qa/lookdev.mjs --web`、`npm run profile:web -- <网页地址>` |
| 联机事件、观战同步、结算复算 | [快照](../src/protocol/snapshot.js) → [回放与插值](../src/protocol/playback.js) / [验证器](../server/verify.mjs) | `npm run test:online-browser` |

## 一次出击

```mermaid
flowchart TD
  H[机库、演示、观战、房间] --> P[规划出击和机体列表]
  P --> R[按需加载与后台解码]
  R --> F[创建战斗]
  F --> S[固定步长模拟]
  I[输入或 CPU 决策] --> S
  S <-->|查询和接触| Q[Rapier 碰撞]
  B[Blender 源工程] --> G[GLB 分件和挂点]
  G --> R
  G -->|Boss 部位| Q
  S --> V[事件、动作和镜头]
  V --> X[光束和粒子着色器]
  X --> D
  V --> D[WebGL 2 场景与 HUD]
  N[服务器房间] --> S
  S --> K[快照和事件]
  K --> C[客户端插值]
  C --> V
  T[战斗输入记录] --> A[服务端复算线程]
  A --> F
```

- [入口](../src/main.js) 管理对象生命周期，调用 [运行时模块](../src/runtime/)。新调用使用 `launch({networkConfig,watchConfig,practice,sortie})` 的具名选项。兼容的 `start` 包装保留给已有入口和调试用例。
- [出击规划](../src/runtime/session.js) 先计算模式、座位、地图及所需资源。资源全部就绪后才释放上一场并进入下一场。下载失败保留原界面、选中的机体和配装。当鼠标停留在出击按钮上时，会提前准备选中编队。省流量模式和极慢连接跳过该优化。联机房间按实际席位加 CPU 候补预加载。
- [模拟时钟](../src/simulation/clock.js) 为 120 Hz。客户端用累积时间推进，房间与战后复算沿用同一步长。变化的渲染帧率、分辨率和 LOD 不参与伤害判定。模拟用种子产生随机数，表现层的随机效果只影响画面。
- [Battle](../src/battle.js) 保存每场可变状态及各模式的覆写入口。[单机更新](../src/simulation/pilot.js) 串联输入缓冲、行动、移动和恢复。[回合](../src/simulation/round.js) 负责整体推进。新增系统应显式接收当前模拟或当前帧数据，避免从浏览器全局读取状态。
- [画面事件](../src/fx/events.js) 与 [HUD](../src/hud.js) 消费战斗结果。联机由房间裁决。服务器可直接运行模拟和复算，无需 Canvas、WebGL、浏览器或模型资源。

## 新机体与模式

一个机体配置导出 `unit`（数值和招式）、`art`（资源及 URL 别名）、`tactics`（AI 交战距离等）、`handling`（枪口距离与撤退速度）和 `pose`（驾驶舱高度、站姿及后坐力）。复制[游骑兵](../src/content/units/ranger.js)的结构并追加到 `roster`。特殊武器仍应单独实现行为、音效、挂点和 HUD。机库下标写入存档、房间和战斗记录，不能通过排序改号。

新增模式时，保留旧编号。将入口与观战规则放到 `content/modes.js`，将构造规则放到 `simulation/create.js`。如需联机，同时核对房间规则、快照与结算资格。新机体、新模式和退役项请同时更新根目录 README。旧输入记录的兼容分支只在服务端复算时使用。

## 网页资源与离线包

| 构建 | 入口和资产 | 用途 |
| --- | --- | --- |
| `npm run build:web` | `dist/index.html`、`dist/site.json`、整个 `dist/assets/` | 网页、账号和联机，同源服务 |
| `npm run build:offline` | `dist/机动对战 · 离线PvE.html` | 双击本地运行，不依赖服务器 |
| `npm run build` | 以上两套 | 发布与验收 |
| `npm run debug` | `test.html` | 离线调试，暴露游戏实例 |
| `npm run test:stream` | 仅测试时创建独立临时站点与数据库 | 浏览器加载、模型与场景切换 |

[网页构建](../build/site.mjs) 根据静态依赖输出模块预加载提示。首屏引导和完整设置共用[机体选择逻辑](../src/runtime/selection.js)，按存档与链接预取当前机体。下载地址只取构建清单中的文件，链接参数不能指定任意资源。原装出击只准备四个通用部件，配装、工坊和联机分别按需加载完整挂载库。两种发行方式都从 [CSS 入口](../src/style.css) 内联同一组样式规则，调整顺序要注意选择器覆盖关系。

物理引擎在首次进入战斗前准备。网页构建为其提供独立的哈希地址，下载断线时以新的模块地址自动重试一次，避免沿用当前标签页内被拒绝的导入结果。导入器仅在读取本地模型时加载。入口可用 ETag 重验证，文件名含内容哈希的资产可长期缓存。[资源服务](../server/web.mjs) 只公开清单内的资源，按请求选择预压缩副本。部署时保留 `.gzip` 旁文件，整套切换，存档数据库独立存放。

模型与武器采样在一个 Worker 内解码，按底层缓冲区去重后转交主线程。浏览器不支持 Worker 或解码失败时可回退至主线程。普通 GLB 与预编译模型共享节点、动画和挂点契约。外形修正保存在 Blender 源工程中。[编译器](../build/geometry.mjs) 按材质简化网格，生成近、中、远三档索引。龙神号的九套形态共享重复的网格数据，切换形态时同步切换反射和阴影使用的索引。高密度模型另保留原始资产供检查器加载。常规模型近景保留全部三角形。用于绘制的位置和法线按细网格舍入，挂点、动画关键帧和模拟轨迹保持原精度。

[属性编码](../build/streams.mjs) 对已经舍入的坐标和法线选择可逆的定点表示，对重复的材质值使用小型索引表。不适合压缩的属性保留原数组。[解码](../src/resources/packet.js) 后的数值类型与源数据一致。增添工坊通用部件时，同步更新 `compileHardware` 中共享部件的名称并用原装、配装两份存档出击。

## 从模型到命中

1. **外形和挂点**在 [Blender 工程](../art/foundry/README.md) 中维护。`art.deck` 使用通用动作，`art.model` 对应独立的动作控制器。[资源表](../src/resources/catalog.js) 确定一次出击需要哪些原装零件和 Boss。解码后只注册一次，每个玩家持有独立的姿态、武装状态和动作进度。
2. **接触判断**由[统一查询](../src/physics/queries.js)提供。先按包围盒筛掉不可能相交的目标，再把完整线段变换到 Rapier 的局部坐标。站立和倒地机体用不同的胶囊体，掩体用盒，舰体部位用椭球。返回值为线段上的比例，未命中返回 `Infinity`。机体受击点沿用线段最接近身体轴线的位置，保留爆风、格挡和连段的既有时序。攻击范围、无敌、格挡、命中顺序和伤害仍由战斗模拟决定。
3. **讨伐战**中，[关节树](../src/raidRig.js) 驱动模型与[部位碰撞](../src/raidHull.js)。浏览器从解码的 GLB 取得完整网格，复算服务从同一份 GLB [读取顶点和索引](../src/physics/raidSource.js)。每种 Boss 只建立一次 Rapier 三角网格，查询时将攻击扫掠到当前关节局部空间。画质、镜面和阴影使用的简化网格不会改变命中。多部位同时接触时按固定部位顺序判定。[网页构建校验](../build/raidModels.mjs) 会逐个检查关节和碰撞数据。单独打包服务端时也须提供 `dist/site.json` 和清单中的 Boss 资源。
4. **命中反馈**只消费模拟事件。[武器光束和讨伐战预警](../src/beamFx.js)、[爆炸粒子](../src/fx/particleField.js) 共用[实例四边形](../src/render/quadStream.js)。火花、闪光、火焰共用 1,280 个槽，烟雾另有 500 个槽。生成和回收时更新实例数据，位移、阻力、反弹、扩张和消散由[着色器](../src/fx/particleShaders.js)按特效时钟计算。实体残骸保留限量的 Rapier 刚体。只改光效时无须修改模拟或联机协议。

## 画面与性能

- [刚性装甲合批](../src/render/plates.js)将每个关节的世界矩阵写进四个浮点纹素，顶点着色器从同一矩阵求法线变换。相机和主光使用当前姿势下所有可见分件的包围范围。近、中、远档按投影像素选择，阈值带有回差。破洞所在的分件单独画，其余装甲继续合批。浮游炮使用实例绘制，驾驶舱保留独立的手臂和武器遮罩。
- [材质](../src/render/finish.js) 用法线变化抑制细小高光闪烁，环境光来自 Blender 探针。主光阴影按纹素对齐。[环境](../src/render/air.js) 和后处理从场景深度恢复空间信息，光束单独采样已解析的深度。低画质可以跳过 HDR 管线。
- 港口和峡谷共享[随风移动的云场](../src/render/clouds.js)。高画质沿视线分五层累积云的透光率，中档取两层，低档使用平面云。地表通过同一云场计算云影。该近似控制了着色成本，暂不模拟完整大气散射。轨道战区在星球切换时生成一次环境反射，避免逐帧重绘六面探针。
- [建筑窗格](../src/render/facade.js) 在每栋楼的局部坐标内计算室内视差，复用已有实例绘制。节能档跳过视差。[太阳能电池片](../src/render/solar.js) 根据像素覆盖面积弱化亚像素细线，避免远处摩尔纹。
- 动态分辨率连续观察帧时间，低于目标才逐档降低场景分辨率，恢复稳定后逐档回升。浏览器提供 GPU 计时扩展时，管线异步读取耗时，避免因纯 CPU 瓶颈牺牲清晰度。HUD 在独立画布上保持清晰。
- 架构测试扫描实际依赖图，检查静态循环、服务端依赖表现层、冷启动意外引入导入器等问题。测试站点会冻结模拟，对同一机位的逐件与合批渲染做逐像素比较。发布包不暴露调试实例。

### 调整机体材质

1. 在 Blender 调整底色、金属度、粗糙度、自发光和遮蔽。没有预烘焙遮蔽的旧模型由[构建脚本](../build/occlusion.mjs)补上可见度属性，原始工程、顶点位置和碰撞索引保持不变。发光片单独保留。
2. 在[材质图集](../src/render/finishMaps.js)登记机体的漆面粗糙度、旧化强度、印刷色和检修线。所有机体共用一张图集，四个通道依次表示刻痕高度、拉丝、印刷和露底。近景另采样 Blender 烘焙的漆面纹理。流畅档省略微法线和精细阴影，保留预烘焙遮蔽和跟随脚底的[接触阴影](../src/render/contacts.js)。
3. 新挂点名称在[部件分类](../src/render/partLayout.js)中核对受击区和表面类型。局部坐标在关节变换前取样。镜像和复用的网格共享顶点，各自保留挂点编号。[命中位置](../src/render/impactMarks.js)投到当前姿势下的装甲，每区保留最近一处有效弹痕。掉漆和焦化由部位损伤驱动，修复时清除对应痕迹。只影响外观。
4. 机库、地面三图和地球、木星轨道的反射色与亮度见[环境光](../src/render/stageLight.js)。[武器光照](../src/render/combatLights.js)按相机距离、朝向和强度分配两个点光源，保留独立喷口灯。检查同机型对战时的弹痕隔离、机体变形与第一人称遮罩，运行 `node --test qa/finish-checks.mjs` 验证材质和合批。

### 复现与比较

在同一设备、浏览器版本、画质和分辨率下比较。先测首次加载，再测缓存命中。战斗同时看帧时间 P95/P99、超过 35 ms 的帧、提交次数和三角形数。GPU 完成时间与提交的几何量含义不同，帧率受屏幕刷新率和负载影响。

```sh
npm run test:architecture
npm run test:stream
npm run test:parity -- /path/to/trusted-baseline
node qa/lookdev.mjs --web
npm run profile:web -- "$GAME_URL"
WIDTH=2560 HEIGHT=1440 QUALITY=2 THROTTLE=4 CASES=pressure,teams,fleet npm run profile:web -- "$GAME_URL"
```

`test:parity` 会执行给定目录中的源码，请使用已安装相应依赖的可信旧版本。固定种子和输入，逐个模拟步比较状态、快照、事件与结果。画面对照输出到 `shots/plates`。基准测试需要已启动的游戏服务地址，写入 `shots/profile`，无需注册账号。CPU 限速只模拟主线程压力，无法复现另一块显卡和驱动。

### 设计参考

- 网页交付参考 [web.dev 的 HTTP 缓存说明](https://web.dev/articles/http-cache) 与 [JavaScript 按需拆分](https://web.dev/articles/reduce-javascript-payloads-with-code-splitting)。
- 解码参考 [MDN 的可转移对象](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects) 和 [meshoptimizer 的 JavaScript 接口](https://github.com/zeux/meshoptimizer/tree/master/js)。
- 云层的光照与多档采样参考 [Guerrilla 的实时云渲染分享](https://www.guerrilla-games.com/read/the-real-time-volumetric-cloudscapes-of-horizon-zero-dawn) 和 [Unreal 的体积云说明](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-cloud-component-in-unreal-engine)。
- 建筑细节参考 Joost van Dongen 的 [Interior Mapping](https://www.proun-game.com/Oogst3D/CODING/InteriorMapping/InteriorMapping.pdf)。
- 绘制参考 [Three.js 的实例绘制](https://threejs.org/docs/pages/InstancedMesh.html) 和 [PMREM](https://threejs.org/docs/pages/PMREMGenerator.html)，帧预算参考 [Unreal 动态分辨率](https://dev.epicgames.com/documentation/en-us/unreal-engine/dynamic-resolution-in-unreal-engine)。考虑到 [WebGPU 的安全上下文要求](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API)，当前保留普通 HTTP 和离线可用的 WebGL 2 路径。
