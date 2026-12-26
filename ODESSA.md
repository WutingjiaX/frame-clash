# 02　敖德萨作战

> 本文的游戏链接指向本机。请先在项目根目录执行 `npm start`，详见[运行说明](README.md#development)。

[直接进入战役地图](http://127.0.0.1:8081/?view=odessa)　·　[用海牛从第一关出击](http://127.0.0.1:8081/?view=odessa&unit=hinu&launch=1)　·　[第一战役](CAMPAIGN.md)

按《机动战士高达》TV 版第 23 至 25 话的顺序，把米迪亚救援、黑色三连星的连携突击和敖德萨总攻串成三场任务。[BS11 的剧集梗概](https://www.bs11.jp/anime/gundam-1st/)可查这三段战事的来龙去脉。参战机体沿用机库阵容。地形、数量、攻击节奏、追击规则和星级目标按本作玩法设计。

## 选关和进度

从机库点「战役模式」，点左侧「02　敖德萨作战」，也可以按 Q / E 切换战役。用 ↑ ↓ 选任务，← → 换机体，Enter 出击或跳过片头。手柄用 LT / RT 切换战役，方向键左右选关，A 出击，B 返回。F2 切换全周天驾驶舱。Esc 暂停后可以重试本关或返回战役地图。

十章都能直接选关，详见[战役总览](CHRONICLE.md)。每关 3 星，各章单独累计 9 星。前一关拿到至少 2 星，下一关的初始必杀槽增加 25 个百分点。第一战役的星数不会解锁第二战役的补给。游戏保存每关的最高星数、最短用时和通关次数。重打失败不会覆盖通关记录。驾驶员的六维加点、经验和当前挂载跨战役共用。游客记在本机，账号由服务端复算后同步。

## 三场任务

| 任务 | 通关条件 | 额外两星 |
|---|---|---|
| [01　米迪亚救援](http://127.0.0.1:8081/?view=odessa&mission=medea) | 护送至少一架运输机抵达。 | 三架全部抵达。运输队总耐久至少保留 80%。 |
| [02　黑色三连星](http://127.0.0.1:8081/?view=odessa&mission=trinity) | 在白色基地被击沉前击破一机。 | 没有被连携突击命中。60 秒内完成。 |
| [03　敖德萨激战](http://127.0.0.1:8081/?view=odessa&mission=odessa-final) | 守住移动指挥部，在导弹命中前斩开弹头。 | 截获内应通信。提前至少 6 秒截断。 |

**护航。** 米迪亚各有独立耐久。左上角的三段短条按 01 至 03 号机排列。出现红色警报时，按 Tab 优先锁定即将开火的敌人。敌机瞄准需要 2.8 秒，打出合计 125 点实际伤害就能打断。炮弹一旦离膛，击破发射者也拦不住它。先把突击机打下飞行踏板，再拦截从后方切入的战机。清空追兵可让运输队加速进场。

**迎击。** 预警线在三机列队时就固定了。等它们拉成一列，按 A 或 D 加 Shift 横向冲刺，看到「已离开攻击线」后保持在外侧。冲锋间隔只有 0.65 秒，第三机过去再追。普通攻击受伤不影响连携突击那颗星。

**追踪与截弹。** 开局按住 W 跟踪小型机。在 18 秒内进入水平距离 38 米的圈，累计跟踪 3.35 秒，指挥部就能抓住内应并补充 22 个百分点的必杀槽。跟丢后仍可通关，敌方会有增援战车。交战中留意高热源警报。导弹升空后会自动切换锁定，按住 W 和 Shift 追击，距离进入 32 米后按住 K。手柄使用左摇杆向前、LB 和 X。每台机体都能近身截断，远程武器无效。新手、标准、精锐的拦截时限分别是 21、17、13 秒。

## 开发与复测

- `src/campaigns.js` 保存章节和关卡标识。`src/campaign.js` 负责护航炮击、结算和通用战斗流程，`src/odessa.js` 负责三场任务的状态和判定。网页和账号服务使用同一套模拟。已发布的标识与存档绑定。
- `src/campaignUI.js`、`src/campaignHUD.js` 和 `src/chase.js` 管理交互、指令和第三人称镜头。`src/odessaArt.js`、`src/odessaSky.js` 管理矿区、光照和演出。外围装甲纵队提供交火背景，只有带战斗标记的单位参与任务判定。
- Blender 源文件在 `art/foundry/scenes/odessa.blend`。直接调整模型后执行 `npm run art:export -- odessa`。如需从建模脚本完全重建，先保存手改版本，再执行 `bash art/foundry/forge.sh --generate odessa`。运行时内嵌 `assets/foundry/odessa.glb.gz`。弹头和推进段共用切割原点，飞行踏板甲板为局部零高度。
- 选关图由运行中的模型渲染。修改场景后运行 `npm run debug` 和 `node qa/bake-odessa.mjs` 重新生成三张 WebP，再构建正式包。
- `npm test` 包含十章的判定和操作复算。`npm run test:odessa` 使用 Playwright 检查隔离账号、断网游客、结算、重试和正式构建。没有随附浏览器时可用 `CHROMIUM_BIN` 指定 Chrome 可执行文件。

以下命令录制并复算 84 场第二战役操作。每次复算使用临时数据库。部署影响判定的改动时，网页和账号服务需要一起更新。

```sh
npm run debug
node qa/campaign-cross.mjs record-odessa shots/odessa-inputs.json
npm run build
node qa/campaign-cross.mjs verify shots/odessa-inputs.json server/http.mjs 'dist/机动对战 · 离线PvE.html'
CAMPAIGN_URLS=http://127.0.0.1:8081/ node qa/campaign-live.mjs --odessa
```
