# 机动对战的 Blender 工程

游戏使用 33 个可编辑工程。`scenes/` 内含 26 个模型库、5 个场景和 1 个材质工程，海牛单独保存在 [Hi-Nu.blend](../hi-nu/Hi-Nu.blend)。请保持目录结构。场景通过相对路径链接同目录内的模型库，多个地图可共用同一份几何体。

## 修改入口

| 在 Blender 打开 | 内容 | 浏览器中驱动它的模块 |
| --- | --- | --- |
| `scenes/dock.blend` | 机库、升降台、密封门、服务臂、桥架 | `src/terrain.js` |
| `scenes/pilot_ranger.blend`、`pilot_siege.blend`、`pilot_raptor.blend` | 游骑兵、重锤、夜隼，各自的武器、推进器和折叠背挂 | `src/frame.js`、`src/studioRig.js` |
| `../hi-nu/Hi-Nu.blend` | 海牛、盾、步枪、浮游炮和展开机构 | `src/nuModel.js`、`src/nuMotion.js`、`src/halo.js` |
| `scenes/pilot_comet.blend`、`pilot_30th.blend` | 流星 42 和援机、凶鸟 30th 和重力武装 | `src/studioRig.js`、`src/thirtyRig.js` |
| `scenes/clerk.blend` | 字节人、办公椅、键盘、咖啡和工牌 | `src/employee.js` |
| `scenes/freedom.blend`、`impulse.blend` | 强袭自由、剑装脉冲及其武装 | `src/freedomRig.js`、`src/impulseRig.js` |
| `scenes/dragon.blend` | 龙神号基础、七种技能形态与超魔神形态 | `src/dragonRig.js` |
| `scenes/viewfinder.blend` | X 机甲两队涂装、头身装甲和推进器 | `src/frame.js`、`src/xArt.js` |
| `scenes/raid_psycho.blend`、`raid_destroy.blend` | 讨伐战两台 Boss 的关节、装甲、发光件与碰撞网格 | `src/raidRig.js`、`src/raidArt.js`、`src/raidHull.js` |
| `scenes/nu_reserve.blend` | 本地替换海牛时的武器、背包和浮游炮，离线主模型异常时的备用分件 | `src/frame.js`、`src/halo.js` |
| `scenes/cockpit.blend` | 全周天驾驶舱、手臂、仪表与面板标识 | `src/cockpit.js`、`src/cabinMaterials.js` |
| `scenes/modules.blend` | 武装工坊的追加武装、展开与后坐动画、支座和伸缩杆 | `src/moduleRig.js`、`src/moduleFx.js` |
| `scenes/arsenal.blend` | 炮架、主炮、火箭筒、弹体、刀柄、轮刃、僚机、液压件、肩甲、背部进气口和颈部轴承 | `src/bazooka.js`、`src/supportRig.js`、`src/frame.js`、`src/nuModel.js` |
| `scenes/port.blend`、`terrain.blend` | 港机、楼宇、山体、挖掘机、转轮、雷达、轨道和掩体 | `src/sites.js`、`src/terrain.js` |
| `scenes/reentry.blend` | 战役战机、履带底盘、炮塔、空中母舰和舰体接合部 | `src/campaignArt.js` |
| `scenes/odessa.blend`、`chronicle.blend` | 战役中的地面装备、舰艇和任务布景 | `src/odessaArt.js`、`src/chronicle/` |
| `scenes/armada.blend` | 舰队旗舰、护卫舰的活动分件和战损内构 | `src/shipRig.js`、`src/wreckage.js` |
| `scenes/fleet.blend` | 两型巡洋舰、炮塔、两档护航机、船坞、小行星 | `src/capital.js`、`src/orbit.js`、`src/squadron.js` |
| `scenes/siegeworks.blend` | 炉心与转子、四向闸门、四类敌人和独立关节 | `src/invasionArt.js` |
| `scenes/salvage.blend` | 破片、桁架、管束、补给芯、护盾、光刃、喷焰等网格 | `src/salvage.js`、`src/effects.js` |
| `scenes/tidal.blend`、`ember.blend`、`relay.blend`、`orbital.blend`、`defense.blend` | 潮汐港、赤砂断层、静海星环、星海会战、炉心区的完整布景、定向光和相机 | `src/sites.js`、`src/reflections.js` |
| `scenes/coating.blend` | 打开 `Coupon` 的材质，进入 `Wear` 节点组调整橘皮、划痕和掉漆 | `src/nuSurface.js` |

### 常用操作

在源码根目录运行。建议使用 Blender 4.5 LTS。可让 `blender` 位于 PATH 或将 `BLENDER` 指向 Blender 可执行文件。使用 Node.js 24 LTS，并先执行 `npm ci`。用浏览器验证时，可将 `CHROMIUM_BIN` 指向桌面 Chrome。

```bash
# 只重新导出修改过的模型库
npm run art:export -- pilot_ranger arsenal
# 重新导出龙神号与两台 Boss 后，核对关节和碰撞
npm run art:export -- dragon raid_psycho raid_destroy
npm run test:architecture
# 修改 modules.blend 后，连同武器缩略图一起重建（需要 Chromium）
npm run art:modules
# 编辑地图或移动灯光后，重新读取全部地图与烘焙环境反射
npm run art:export -- sites
# 编辑涂装材质后
npm run art:export -- coating
# 从现有的全部工程重新导出，包含海牛、场景、涂层与六份环境光
npm run art:export

# 校验数据、单机与联机逻辑，生成可离线运行的单文件
node qa/foundry.mjs --data
npm test
npm run build

# 桌面实机回归
npm run test:foundry
npm run test:foundry-perf
npm run test:browser
npm run test:hinu
npm run test:online-browser
```

`npm run test:foundry` 离线加载所有原装机、切换五个环境、检查三组破碎反弹和太空残骸，并在低、中、高、中四次画质切换过程中读取 WebGL 错误。`node qa/stages.mjs --save` 可在调试构建之后用实机渲染刷新四张选图缩略图。刷新后记得再次构建。`qa/perf.mjs --foundry` 采样 1920×1080 高画质四机对战，记录渲染帧间隔、调用次数和三角形数量。

### 分件、换装与命中

- 在 `dragon.blend` 编辑对应形态的集合。基础部件、各形态的 `_skin` 网格和关节使用相同的局部坐标。镜像手腕保留负缩放，导出时不要对全部空物体批量应用变换。模型的实际显示面数随形态和距离变化。
- `viewfinder.blend` 中 `blue_` 和 `red_` 对应两队。它和 `arsenal.blend` 的 `Linkage` 集合共用三组 UV。`Stencil` 的 U 为 −1 表示无贴花，−2 表示使用队伍或任务配色，`EdgeAB` 和 `EdgeCD` 存放到四条原始面边的距离。`NeckBearing` 和 `NeckSleeve` 分别是海牛的颈部底座和滑套。
- Boss 的每个关节是独立空物体，保留名称、父子关系和局部位移。装甲与发光件对齐到关节原点，应用网格对象的变换。导出普通、带索引的三角网格 GLB，避免合并不同可破坏部位。动作由 `src/raidRig.js` 驱动，`npm run build:web` 会核对服务端与浏览器解码的关节和网格是否一致。
- 新增模型时同步登记 `src/foundry.js` 和 `art/foundry/forge.sh`。可驾驶机体在 `src/content/units/` 选择通用骨架 `art.deck` 或自定义控制器 `art.model`，Boss 在 `src/raidData.js` 填 `model`。核对关节、原装武器、阵营色、驾驶舱、远距离和阴影，再对照设计图检查轮廓。

### 凶鸟 30th

模型源文件是 `scenes/pilot_30th.blend`，保留 13 段 NLA 动作。日常手工修模后，在仓库根目录执行以下命令。

```bash
npm run art:export -- pilot_30th
npm run test:thirty
```

导出的通用 GLB 在 `art/foundry/out/`。游戏用的 `assets/foundry/pilot_30th.glb.gz` 另经 `pack-rigid.mjs` 打包。该脚本使用 meshopt 压缩并回读核对顶点位置、索引次序及法线误差。浏览器测试从 WebGL 绘制记录读取各部位面数，验证双手握点、三条发射轴、轮刃回收、近战轨迹和双端联机。测试联机使用临时本地实例。

- 正常展示隐藏两只手下的步枪挂件，整机 745,386 个三角面。右手持枪时是 774,690 个。两侧共享枪体网格。头部 51,692 个。机库、鉴赏和实战读取同一份资产。
- 六个 `petal` 挂在两侧 `vanes` 下。轮刃发射时复用这六片网格，落座时恢复挂点显示。主炮及两副炮的安装位置来自静止姿态。修改后同步检查 `src/thirtyRig.js` 的把手与炮口坐标、`src/frame.js` 的腿长和 `src/thirtyStudio.js` 的取景。
- `thirtieth/` 保留早期建模脚本。手工修正的造型保存在 `pilot_30th.blend` 中。请从该文件导出。

### 共创中的约定

- 先改现有工程。保留脚本引用的物体名和旋转中心，建模单位是米。GLB 导出自动把 Blender 的 Z 朝上转为游戏的 Y 朝上、前方为 +Z。模型库内的陈列位置与游戏中的挂点分开。修改关节中心时，同时检查 `frame.js`、武器握点和出射点。
- 角色动作在 NLA 编辑器中保存。海牛有 15 段，字节人有 5 段，通用骨架读取约定的动作名。龙神号与 X 机甲直接控制分件姿态。相同骨架可同时按不同进度采样。游戏用输入、受击、脚底约束和瞄准方向叠加动作，命中时间由战斗模拟决定。材质读取 Principled BSDF 的基色、粗糙度、金属度和自发光，顶点颜色的绿色通道记录局部遮蔽。变更拓扑时保留颜色属性。
- 地图中的普通布景可以移动、旋转、缩放或复制链接对象。`Transit` 和 `Shipyard` 是转轴。`Sun`、`Rim`、`Fill` 的方向、颜色和强度进入导出数据。舰队初始编队、平面和炉心所在的 `Simulation guides` 集合用于核对比例。船只实际位置由 `src/fleet.js` 同步。服务器使用 `src/layout.js` 的掩体编号与包围盒，修改掩体位置时同步更新源布局并重建对应地图。3 张地面地图共有 36 个掩体。炉心底座与地面标记为装饰，独立的炉心碰撞见 `src/invasion.js`。
- `.blend` 与相应的 `assets/foundry/` 文件一起交付。`.blend` 为二进制，建议认领不同文件分别编辑。冲突时保留两份再用 Blender 的 Append 合并物体。程序侧做实时天空、水面、雨雾、镜头、刀光轨迹、粒子、动态指示灯、HUD 与碰撞。客户端只读取打包后的数据，玩家无需安装 Blender。

### 从生成脚本重建

下列命令会覆盖指定的源工程。手工改过的工程请先留存副本。日常重新导出直接使用上面的 `npm run art:export`。

```bash
cd art/foundry
export BLENDER="${BLENDER:-blender}"
bash forge.sh --generate pilot_siege
bash sites.sh new ember
"$BLENDER" -b --factory-startup --python-exit-code 9 --python coating.py -- new
```

`bash forge.sh --generate` 未指定名称时遍历全部模型库。`arsenal`、`nu_reserve`、`pilot_30th`、`freedom`、`impulse`、`viewfinder`、`dragon` 和两台 Boss 只从现有工程导出，保护手工修改。`bash sites.sh new` 不加地图名时会根据当前布局重建全部地图。海牛流程见 [独立说明](../hi-nu/README.md)。重新生成与重新导出的用途不同，只有重新导出会沿用手工调整好的场景。
