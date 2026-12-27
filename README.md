<div align="center">

# FRAME // CLASH　机动交锋

**开源 3D 机甲对战游戏 · 单文件离线 PvE · 自建联机 PvP**

操纵机体从低轨突入大气层，贴近敌舰破坏护航编队，或交给两队 AI 决出胜负。

[选择模式](#modes)　·　[机体一览](#roster)　·　[从源码运行](#development)　·　[下载离线版](https://github.com/WutingjiaX/frame-clash/releases/latest/download/Frame-Clash-offline.zip)　·　[实机宣传片](#films)　·　[参与开发](CONTRIBUTING.md)

[![点击下载《全线出击》实机宣传片，太空编队交战](docs/media/duel.webp)](https://github.com/WutingjiaX/frame-clash/releases/download/v1.0.0/All-Fronts-1080p60.mp4)

**11 架机体　/　4 张对战地图　/　10 个战役　/　30 个任务**

</div>

<a id="modes"></a>

## 模式选择

在机库打开「模式选择」。以下介绍对应 `main` 分支，离线包的内容以对应发布版本为准。

- **自由对战**　双方各选 1 至 4 架机体。带上僚机打 2v2，也可以挑战 1v4。击破敌方全队即可获胜。
- **自由训练**　靶机反复重生，武装快速冷却。按 T 在静止、移动、反击和近战连段之间切换，练习追击或精准格挡。
- **舰队决战**　每局在地球圈和巨行星轨道之间等概率随机选择，联机双方看到相同的战区。先击沉敌方全部 7 艘护航舰，解除旗舰保护，再集中火力或登舰引爆反应堆。
- **讨伐战**　1 至 4 机合力在 4 分钟内击破精神力高达 Mk-II 或毁灭高达。可带 CPU 僚机或联机组队。按 Z 或 Tab 切换锁定部位。打中头部、躯干或腿脚会削减本体耐久，打中炮臂、背部装备或腰部装甲会同时削减对应部位耐久。看到驾驶员特写后，及时击破部位可中断齐射，核心在 2.65 秒内受到 1.6 倍基础伤害。
- **战役模式**　从「大气层突入战」到「拉普拉斯之箱」，提供新手、标准、精锐、王牌四档难度。每关有独立任务与星级条件，详见[完整任务表](CHRONICLE.md)。
- **电子斗蛐蛐**　全员由电脑驾驶，可观战自由对战、四机混战、自由训练、舰队决战、讨伐战和战役任务。挑选机体与配装，观战时可切换跟随机体。
- **联机对战**　在同一台服务器建房、入房，支持每队 1 至 4 人的自由对战、1v1 或 2v2 的舰队决战，以及 1 至 4 人合作讨伐。房主可选择是否启用驾驶员成长加成。

<a id="roster"></a>

## 可驾驶机体

| 机体 | 定位 | 招牌打法 |
| --- | --- | --- |
| 游骑兵 | 中距牵制 | 光束步枪点射，浮游炮两侧夹击，突进刺接三段光剑。 |
| 重锤 | 远程封锁 | 用榴弹和扇形迫击炮封路，近身时用液压打桩机击退对手。 |
| 夜隼 | 近距突袭 | 弧线绕后，贴身打双持霰弹枪，再用交错双刃背击。 |
| 海牛高达 | 全域攻防 | 点按 U 派两枚浮游炮，长按派六枚，格挡加 U 召回结盾。觉醒后可自动闪避或拦截远程攻击。空中按 O 可在原位投影、架设并发射超绝米加粒子炮。 |
| 流星 42 | 机动围攻 | 左右掌心炮交替压制，呼叫钢铁军团从五个方向围攻。 |
| 字节人 | 工位突击 | 用键盘拍击让对手承受更多伤害，再用「求真务实」消耗积累的样本打出数据光束。 |
| 凶鸟30th | 重力突袭 | 两招必杀独立蓄能。黑洞加农炮远程压制，32 米内可用零度分子剑·超限轰击突进三连斩。超出距离不消耗能量。 |
| X 机甲 | 影像干扰 | 快门弹让敌机像素化，卸甲后用必杀让对方反复吃到自己的大招。 |
| 强袭自由高达 | 全域机动射击 | 放出超级龙骑兵交叉夹击，按 L 展开双腰炮，长按 O 对多个目标全弹齐射。 |
| 剑装脉冲高达 | 重装近战 | 60 米内按 I 直冲上挑，按 `. + J`（句号键加 J）接短刀四连，再按住 K 可打满 11 击。短刀也能在 20 米内起手，末刺后可接 O 终结。 |
| 龙神号 | 超力变身 | J 狮子光龙拳定身，K 剑王登龙剑三连，U 凤凰火炎弹，I 白虎冰牙拳，L 月光波恢复，M/G 冰牙雷龙拳，句号 + J 白虎冰牙弹。O 必胜登龙剑锁定必中。 |

普通形态下，按住句号键再按 J（Xbox 默认 RT + B）释放白虎冰牙弹。双手聚冰后三波各射出 19 枚冰弹，弹道仅短暂微调，适合中近距离封路，独立冷却 8 秒。月光波分三次共恢复最大耐久的 15%，第三次回满推进并获得 6 秒 25% 减伤，可被打断。

龙神号可在自由对战、训练、联机和电子斗蛐蛐中选择。普通武器出招变身，收招复原。Ctrl 的蓄能速度为常规的 65%，从零开始，训练可直接使用。超魔神龙神号持续至本局结束，复活保留。觉醒后使用剑王之剑，J 剑尖突刺、K 双手连斩、U 连续斩击、I 突进上挑、L 持剑防御、M/G 回旋横扫，O 仍为必胜登龙剑。觉醒操作名描述游戏动作，按键、数值和必中规则为本作设计。形态参考[动画官网](https://www.mashin-eiyuuden-wataru.net/chowataru/mashin/01.php)，武装和招式见[各形态的剧中记录](https://w.atwiki.jp/aniwotawiki/pages/52482.html)。

剑装脉冲的必杀槽充满后，锁定目标按 O，机体会自动冲刺，跟随目标转向和升降，贴近后发动三连击。目标倒地或被掩体挡住时无法发动，保留必杀槽。

觉醒槽充满后，点按 Ctrl 进入 12 秒「SEED · 赤影」，获得霸体并减伤 45%。冲刺和追斩突进时，原有的 12% 远程减伤继续生效，合计减免 51.6% 的远程伤害。

长按 K 打出连结五连斩，单按 O 发动合刀三连击。要复现演示中的「觉醒手动连段」，依次按 `U → I → K（点按）→ L → O`。如果长按 K 打到第五击，敌机会倒地，需等它起身后才能再放 O。

在机库点「实机演示」查看所选机体的招式。按 B 打开武装工坊，3 个槽位共用 10 点预算，可交换配装码。自动装备满足条件后自行触发，被动装备常驻生效。驾驶员升级后可给六维属性加点。

<a id="development"></a>

## 从源码构建与运行

使用 **Node.js 24 LTS** 和随附的 npm。服务端使用 Node 内置的 SQLite。桌面浏览器需支持 WebGL 2 和 WebAssembly，推荐 Chrome 或 Edge。仓库已包含运行所需的模型、音效和贴图，普通开发无需安装 Blender。

### 1. 克隆并启动

在 macOS、Linux 终端或 Windows PowerShell 运行以下命令。

```sh
git clone https://github.com/WutingjiaX/frame-clash.git
cd frame-clash
npm ci
npm start
```

`npm start` 会先构建，再启动本地服务。看到监听地址后打开 **[http://127.0.0.1:8081/](http://127.0.0.1:8081/)**。在机库点选机体，或用左右键逐架切换、上下键跨排选择。选好模式后按 Enter 出击。按 Ctrl+C 停服。

第一次下载依赖需要联网。之后本地服务同时提供游戏页面、账号和对战接口，无需配置外部数据库或连接作者的服务器。

### 2. 修改后重新构建

| 命令 | 作用 |
| --- | --- |
| `npm run build` | 同时生成网页版与离线单文件，使用同一份游戏代码 |
| `npm run build:web` | 仅生成网页入口 `dist/index.html`、资源清单 `dist/site.json` 和分包 `dist/assets/` |
| `npm run build:offline` | 仅生成可以双击运行的 `dist/机动对战 · 离线PvE.html` |
| `npm run serve` | 使用已有构建启动服务，跳过构建 |
| `npm run debug` | 生成带调试入口的 `test.html`，仅用于本地开发 |
| `npm run package:offline` | 重新构建并生成 `dist/Frame-Clash-offline.zip` |
| `npm test` | 运行模拟、战斗规则、账号与联机测试 |

网页版先加载当前机库，出击时按地图和编队补齐模型、音效与物理引擎。入口每次检查更新，未变的资源可复用浏览器缓存。请整套发布网页入口、清单和资源目录，保留其中的 `.gzip` 文件。服务启动时会读取入口和清单。修改客户端后，停止进程并重新执行 `npm start`。只修改服务端时，重启 `npm run serve` 即可。当前没有热更新。

### 3. 让局域网内的朋友加入

在运行游戏的电脑上选择对应命令，其他玩家用这台电脑的**局域网 IP** 和端口 `8081` 打开页面。所有人进入「联机对战」，在同一服务注册游戏账号，由一人建房，其他人加入。

**macOS / Linux**

```sh
HOST=0.0.0.0 PORT=8081 npm start
```

**Windows PowerShell**

```powershell
$env:HOST = "0.0.0.0"
$env:PORT = "8081"
npm start
```

默认只监听本机。账号和驾驶员数据保存在 `data/accounts.sqlite`，可用 `DATA_DIR` 更换目录。房间和进行中的战斗仅保存在内存。服务状态见 [`/healthz`](http://127.0.0.1:8081/healthz)。部署参数与调试方法见[开发指南](CONTRIBUTING.md)。

## 只想玩单机

1. 从 [Releases](https://github.com/WutingjiaX/frame-clash/releases/latest) 下载 **[Frame-Clash-offline.zip](https://github.com/WutingjiaX/frame-clash/releases/latest/download/Frame-Clash-offline.zip)**。
2. 解压，双击 `Frame-Clash.html`，用桌面浏览器打开。无需 Node.js，断网可玩。
3. 游客进度保存在当前浏览器。联机和账号同步需要通过上面的服务地址进入。

GitHub 自动生成的 `Source code` 压缩包提供源文件。若下载了它，请先按[构建步骤](#development)运行。`src/index.html` 是打包模板，直接双击会缺少脚本和游戏资源。

<a id="films"></a>

## 实机宣传片

点击画面下载 MP4。以下均为游戏实录，早期片尾沿用项目旧名「机动对战 / Mecha Arena」。界面和操作以当前版本为准。

| [![舰队与驾驶舱](docs/media/cockpit.jpg)](https://github.com/WutingjiaX/frame-clash/releases/download/v1.0.0/All-Fronts-1080p60.mp4) | [![凶鸟 30th 觉醒与必杀](docs/media/cutin.jpg)](https://github.com/WutingjiaX/frame-clash/releases/download/v1.0.0/Four-Awakenings-720p.mp4) |
| :---: | :---: |
| **全线出击** · 60 秒 · 1080p60<br>从驾驶舱到舰队战场 | **四机觉醒** · 60 秒 · 720p<br>觉醒、驾驶员特写与必杀 |
| [![战役大气层突入](docs/media/reentry.jpg)](https://github.com/WutingjiaX/frame-clash/releases/download/v1.0.0/Gameplay-1080p60.mp4) | [![强袭自由全弹齐射](docs/media/burst.jpg)](https://github.com/WutingjiaX/frame-clash/releases/download/v1.0.0/Twin-Aces-1080p60.mp4) |
| **全游戏实机宣传片** · 60 秒 · 1080p60<br>近战、编队、战役与舰队 | **双机觉醒与必杀** · 18 秒 · 1080p60<br>海牛与强袭自由 |

## 第一次出击

| 动作 | 键盘 | Xbox 默认 |
| --- | --- | --- |
| 移动 / 冲刺 | WASD / 按住 Shift | 左摇杆 / 按下左摇杆 |
| 上升 / 下降 | 空格 / C | RB / 方向键下 |
| 切换锁定 / 格挡 | Tab / F | 按下右摇杆 / LT |
| 主射击 / 近战 | J / K | X / A |
| 副武器 / 特殊武器 | U / I | Y / B |
| 机体专属武装 | L | LB |
| 觉醒 / 必杀 | Ctrl / O | LT + RT / LB + RB |
| 凶鸟第二必杀 · 零度分子剑 | 分号 + O（也可用 F + O） | RT + A |
| 追加武装 | 7 / 8 / 9 | 方向键左 / 上 / 右 |
| 切换驾驶舱 | F2 | View |

锁定后按住 W + Shift 追击有高度差的目标。不同机体的武器和组合键以机库的操作指南为准。

在设置中开启「必杀立绘与觉醒演出」，可看到海牛、凶鸟 30th、强袭自由、剑装脉冲和龙神号的专属演出。自己出击时显示本机演出，电子斗蛐蛐会展示各参战机的演出。讨伐战还会显示 Boss 蓄力预警。其他机体可通过「选择立绘」添加本地必杀图片。

### 战场无线电

机库右上角的「系统选项」可试听日语男声管制员和机师的出击通话。用「战场无线电」单独调整音量，拉到 0 即可关闭。中文字幕可以独立开关，战役的任务目标和操作提示始终保留。

- 自由对战、训练、战役、舰队决战和讨伐战会根据实际战况通话。电子斗蛐蛐跟随当前观战机体，联机时各自听到本方频道。
- 注意导弹接近、敌方高能反应和装甲告急等预警。战役切换目标时会有简短口令，舰队和讨伐战另有护航舰沉没、旗舰失去掩护、巨型机蓄力和部位破坏通报。
- 配音随游戏提供，浏览器无需安装日语音色。网页版按模式加载，离线版已内置。暂停单机战斗、切到后台或返回机库会中止当前通话。

### 先手与防守

- 双方正面挥刃，接触时间相差不超过 25 毫秒且剑刃够得着时触发拼刀。短暂停顿后，重新按 K 消耗 15% 冲刺条抢攻，也可以按 F 格挡或 Shift 脱离。短时间内连续拼刀会将双方震开。重刃角力还会比较招式、机体质量、前冲速度和冲刺余量。
- 正面对射的步枪光束可以互相抵消。持续炮击迎面相撞时对顶 0.4 秒，火力接近就消散，火力更强的一方贯穿。强袭自由齐射时只有腹部主炮参与，海牛的必中炮保留贯穿能力。
- 在机库的「操作指南」里点「练习拼刀」或「练习对射」，和同型镜像机同步出招。也可直接在游戏地址后加 `?view=clash&unit=impulse`，按 K 拼刀，或先按 Ctrl 再按 K 体验重刃角力。加 `?view=clash&unit=freedom&range=far` 后按 I 练习对炮。T 可切换靶机。

- 普通步枪命中能打断没有霸体保护的近战起手和部分武器的架炮动作。23 米内可以接 K 追斩，中远距离连续命中两枪能争取更长的追击时间。已经离膛的弹丸仍会飞行。
- 近战先命中后，按住 K 及时追击，对手很难在两刀之间开枪。收刀、挥空或追击太晚都会让对手有机会反打。
- 挨到普通近战时，按住 F 格挡正面的下一刀，或在提示出现时点按 Shift 紧急脱身。剑装脉冲的连续命中会封住脱身窗口，尽量在第一刀前格挡或侧闪。

## 从哪里开始改

| 想改什么 | 入口 |
| --- | --- |
| 架构与性能 | [架构导览](docs/architecture.md) · [加载](src/resources/) · [动作](src/rig/) · [特效](src/fx/) · [战斗界面](src/hud/) |
| 战场无线电 | [战况与任务映射](src/radio/orders.js) · [混音和优先级](src/radio/channel.js) · [时间码与字幕](src/radio/cues.js) · `npm run test:radio` |
| 机体数值、战斗、连段 | [机体表](src/content/roster.js) · [单机体配置](src/content/units/) · [战斗模拟](src/simulation/) · [连段](src/links.js) |
| 武装工坊 | [配装规则](src/modules.js) · [战斗效果](src/auxiliary.js) · [工坊界面](src/outfit.js) |
| 战役与舰队 | [任务](src/campaigns.js) · [战役逻辑](src/campaign.js) · [舰队](src/armada.js) |
| 渲染、操作与镜头 | [入口](src/main.js) · [运行时](src/runtime/) · [渲染管线](src/render/) · [键鼠](src/input.js) · [手柄](src/gamepad.js) · [驾驶舱](src/cockpit.js) |
| 讨伐战 | [目标与武装](src/raidData.js) · [战斗判定](src/raid.js) · [模型命中](src/raidHull.js) · [机体建模](src/raidModels) · [动作与弹幕](src/raidArt.js) · [驾驶员演出](src/raidCutin.js) · [状态显示](src/raidHUD.js) |
| 联机和账号 | [HTTP 服务](server/http.mjs) · [房间](server/matches.mjs) · [驾驶员](server/pilots.mjs) |
| 3D 美术 | [Blender 工程与导出](art/foundry/README.md) · [海牛工程](art/hi-nu/README.md) · [运行资源](assets/) |

准备提交改动前，请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。遇到问题可以[提交 Issue](https://github.com/WutingjiaX/frame-clash/issues)，请附操作步骤、浏览器、机体、地图和复现条件。

## 许可与素材

本项目为非官方同人作品。项目自有代码使用 [Apache License 2.0](LICENSE)。第三方库、字体、角色、机体设计、图像和影音素材各自保留原有权利。请勿将代码许可视为对第三方内容的授权。署名与来源见 [NOTICE](NOTICE)，运行库和字体许可随构建产物一同提供。
