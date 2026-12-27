# 海牛高达 · Blender 源文件

`Hi-Nu.blend` 是可编辑的硬表面模型，机身依据四面参考图制作，头部按后续提供的 2098 × 750 正、侧、背三视图重建。制作和复验使用 Blender 4.5.18 LTS。游戏使用 Three.js 渲染，桌面浏览器无需安装 Blender。

## 编辑和导出

1. 打开 `Hi-Nu.blend`。在第 0 帧检查默认站姿。每个装甲部件都是独立刚体，按原点旋转。六枚浮游炮共享炮身和翼板的网格数据。改一枚的造型会同步到其他五枚，展开和瞄准分别控制。
2. 在 NLA 编辑器按同名轨道查看动作。默认轨道静音以便编辑站姿。临时开启要预览的同名轨道，完成后恢复静音，回到第 0 帧保存。游戏把这些关键帧相对默认姿态叠加到实战关节上。持枪瞄准、近战接触、落脚与外部支援握把由游戏约束。单独播放 GLB 动画时可以看到动作层，完整表现请在游戏内查看。
3. 保留对象名称、父子关系、局部坐标轴和 `Recess` 顶点色。装甲材质使用 Principled BSDF 的底色、金属度、粗糙度和自发光。游戏里的细微漆面纹理由 `src/nuSurface.js` 计算。导出前将新增细节并入相应的活动部件。制作全新动作时同步更新 `clips.py`、`export_glb.py` 和 `src/nuMotion.js`。
4. 在仓库根目录运行以下命令。可设置 `BLENDER` 指向 Blender 可执行文件。

```sh
bash art/hi-nu/export.sh
cp art/hi-nu/out/hi-nu.glb.gz assets/
npm run test:hinu
```

导出只写到 `out/`，可用 `HINU_OUT` 改位置。`Hi-Nu.glb` 可以直接用于其他 glTF 查看器。`assets/hi-nu.glb.gz` 会随 `npm run build` 内嵌到单个 HTML 文件中。日常网页构建不调用 Blender。

头雕的最终网格保存在 `Hi-Nu.blend`。颈部的两节伸缩件是 `arsenal.blend` 中的 `NeckBearing` 和 `NeckSleeve`，装配到胸甲后由 `src/nuMotion.js` 逐帧驱动。调整颈部后运行 `npm run art:export -- arsenal`。`nu_reserve.blend` 用于本地替换机体的外挂和离线加载失败时的备用模型。

## 只更新头部

机库选「海牛高达」的原装外观，打开「机体装配台 → 头部特写」，或在游戏地址后加 `?unit=hinu&view=head`。可以切换正面、斜侧、侧面、背面，拖动旋转，滚轮缩放，Esc 返回机库。查看器复用实战模型、顶点遮蔽和表面材质，按安装面裁去伸进胸甲的轴。已装配本地替代模型时仍打开原装配台，避免改动本地文件。

- 手工改过 `Hi-Nu.blend` 的头部，按上面的常规导出流程操作。
- 修改了 `helmet.py` 的轮廓或分件时，使用下方命令。它读取当前 `Hi-Nu.blend`，仅重建 `head` 网格，保留机身、关节原点、父子关系和动作。已有同名材质沿用源文件里的设置。沿用 48 条射线烘焙头部遮蔽。重复脚本生成时，三角形次序与接缝阴影可能有细微差异。
- 坐标 `(x, v, u)` 分别是到正面中线的距离、参考图向下的纵坐标、侧面向后的横坐标。参考图一个像素对应 0.00175 游戏单位。正面和侧面无法确定的内部连接按活动空间补全。用 `build_head(mounted=False)` 可单独生成不含伸缩轴的外壳。
- `src/nuMotion.js` 在混合完头部旋转后，用后颈、下颌和下巴的最低支撑点计算轴的升程。修改下沿或领口后用下方复验检查极限角度。

```sh
HINU_RAYS=48 bash art/hi-nu/export.sh --helmet
# 在 Blender 里确认 out/ 的新造型后，更新源模型及游戏内嵌网格
cp art/hi-nu/out/Hi-Nu.blend art/hi-nu/
cp art/hi-nu/out/hi-nu.glb.gz assets/
npm run test:hinu
```

可选的逐帧复验从调试版录制实机动作。检查时使用与调试版同一次导出的 Blender 文件，只有机械轴能进入胸口轴座。六段演示覆盖冲刺、连斩、浮游炮攻击和防御、火箭筒及投影炮。录制和几何检查可以分开运行，跨机器时复制 `shots/nu-poses.json` 到同一相对路径。

```sh
npm run debug
node qa/nu-clearance.mjs
OPENBLAS_NUM_THREADS=1 "${BLENDER:-blender}" -b --factory-startup -t 6 \
  art/hi-nu/Hi-Nu.blend --python-exit-code 7 -P art/hi-nu/check_clearance.py
```

## 从脚本重建

```sh
HINU_RAYS=28 bash art/hi-nu/export.sh --generate
```

从空场景生成模型、烘焙接缝阴影，创建动作，再导出 `out/Hi-Nu.blend` 和 `out/Hi-Nu.glb`。脚本不会合并手工对源文件做的修改。确认需要采用脚本生成的新造型后，才用 `out/` 中的文件更新源文件和游戏资源。Blender 全量重建的三角形排列和少量遮蔽值可能变化。

- `forge.py` 提供坐标转换、形体工具、材质和短距离遮蔽烘焙。设计坐标为 Y 向上、机头朝 +Z，内部转换为 Blender 的 Z 向上。
- `chassis.py` 包含躯干、肩甲和四肢，调用 `helmet.py` 装配头部。`hardware.py` 包含背包、翼架和六枚浮游炮。`weapons.py` 包含步枪、盾、喷口与推进罐。
- `clips.py` 存放 60 Hz 关键帧。`Hover`、`Boost`、`Brake`、`Settle` 对应悬停、推进、制动、落地。`Fire`、`Siege`、`Guard`、`Stagger` 对应射击、重炮、格挡、受击。`Release`、`Unfold` 对应放飞和开翼。`Cross`、`Reverse`、`Breaker`、`Rising`、`Pierce` 分别用于正斩、反斩、重劈、上挑、突刺。
- 火箭筒与外部投影炮共用 `art/foundry/scenes/arsenal.blend` 导出的独立部件。`src/bazooka.js` 控制炮架、伸缩节和尾喷，`src/shoulderLauncher.js` 同步发射时刻和炮口，`src/supportRig.js` 对齐投影炮的持炮动作。光剑刃、喷焰、屏障、弹道和特效在运行时生成。

## 验证

`npm run test:hinu` 在桌面 Chromium 测试离线加载、六段演示、15 段动作、屏障离地高度、握把对齐、四机动画隔离和临时联机房间。可用 `CHROMIUM_BIN` 指定浏览器。`npm run test:hinu-perf` 在 1280×720 采样训练场和四机同场。性能数字受本机硬件和桌面刷新率影响。
