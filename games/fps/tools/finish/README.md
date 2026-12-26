# M4A1 金属粗糙度

[oxide.ptex](oxide.ptex) 是本项目为 M4A1 枪身金属创建的 Material Maker 1.8 节点图。使用固定种子的各向异性噪声和分形噪声混合生成拉丝与表面变化，只导入粗糙度通道。没有使用第三方贴图。Material Maker 只用于离线制作。

## 离线重建

在 Windows 端安装目录运行 Material Maker。输出目录与输入文件均使用 Windows 绝对路径，输出放在应用目录以外。已在 WSL 的游戏目录下用以下步骤复核。

```bash
out=$(mktemp -d)
source_file=$(wslpath -w "$PWD/tools/finish/oxide.ptex")
target_dir=$(wslpath -w "$out")
(
  cd '/mnt/d/Program Files/Material Maker' || exit 1
  ./material_maker.exe --export-material --target 'Godot/Godot 4 Standard' --size 512 -o "$target_dir" "$source_file"
)
node tools/finish/bake.mjs "$out/oxide_orm.png" --check
```

Windows 环境需要等待 CLI 渲染设备初始化。当前安装已启用该设置。导出结束时仍可能有对象释放提示，检查实际产物后再判断结果。上述模板直接生成打包的 ORM 图和材质说明，游戏仅读取烘焙后的绿色通道。重新制作时去掉 `--check`，生成结果会更新 [models.js](../../dist/models.js) 中的 `oxideTile`。开发工具依赖现有的 `@napi-rs/canvas`。

## 运行和对照

- 512 × 512 的绿色通道按 16 × 16 像素分区取均值，量化为 32 × 32、每像素 4 位的平铺纹理，原始值共 512 字节。数据随模型脚本发送。M4A1 首次出现时才解码并创建粗糙度贴图。
- 只为 M4A1 两档模型中 `body` 的 `blued` 网格创建独立材质。保留颜色、法线、金属度和 UV。附件、手臂和其他武器继续使用原材质。WebGL 使用线性数据及多级渐远纹理。软件渲染在顶点上缓存同一通道的双线性采样结果，按粗糙度调节已有反射带的强度。
- 用 `node tests/oxide.test.mjs` 验证材质隔离、纹理范围和轮廓。比较实机时在临时基线中去掉 `if(id===14)anodize(gun,m)` 一行，保留相同枪械配装、相机、光照、回放帧和画质。重点查看检视时掠过枪身的反光、开镜和换弹。模型导出时无需改动网格。
