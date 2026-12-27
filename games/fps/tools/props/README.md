# Carrick FPS 武器外观原稿

[来源清单](originals.json)按游戏的固定编号记录文件名或工程名和源文件的 SHA-256。项目方提供了 13 份 Blender 原稿并授权将衍生外观用于本游戏及其发布版本。

- AK47 和莫辛纳甘沿用项目方已批准公开的两个 GLB。这两份文件与此次提供的导出件逐字节相同。保留原材质、贴图坐标和动作节点，本版重新生成战斗模型，并增加展示用镜座细节。
- PPSh-41、毛瑟 C96、M1 加兰德和 QBZ-191 改用项目方提供的 Blender 造型。PPSh-41 使用原稿弹鼓，普通弹匣沿用现有配装。M4A1、AUG A1、MP5K、P90、QBU-191、QBU-88 和 QJY-201 为新增型号。仅随游戏分发烘焙后的外观。工程、编辑器数据、独立建模脚本、参考照片与摄影棚环境留在原素材库。
- AWP、MG42、MP40 和沙漠之鹰继续使用本项目的原创模型。原稿可拆件、手部动画、饰面、扩展配件、界面图形和角色改进由本项目适配或制作。外观和动画仅用于游戏展示，型号和厂牌仅用于识别。未引入其他游戏的模型、贴图、音效或界面素材。

## 离线重建

正常运行、验证和发布均使用已入库的资源，无需 Blender 或原稿目录。仅在重新烘焙时从 `games/fps` 操作。此次使用 Blender 5.2.1 后台模式和本游戏的环境光遮蔽工具。将项目方原稿库的根目录设为 `FPS_STUDIO_ROOT`，路径结构为 `<工程名>/blend/<工程名中的连字符改为下划线>.blend`。输出到独立工作树的临时目录。重建 kit 也会一并烘焙 VMX。请将 `BUILD123D_PYTHON` 指向已安装 build123d 0.15.0 的 Python，详见[外观生成脚本](../vmx.py)。

```sh
export FPS_STUDIO="$PWD/../../.ci/studio"
blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python tools/props/studio.py -- "$FPS_STUDIO_ROOT" "$FPS_STUDIO"
sh tools/rebuild.sh kit recon arms
node tools/compact.mjs --models
node tools/resources.mjs
```

已导出时可以直接从第二步重建。使用分离的编辑器环境时，可预先用同一后台模式运行 `tools/props/read.py`，将 `--` 后的输出文件路径提供给 `FPS_GLB_DATA`。脚本不保存、修改或执行原工程中的脚本。更新原稿时按实际交付范围复核来源，再更新清单。

`dist/rigs.js` 记录镜头轴线，`tools/props/studio.mjs` 处理游戏坐标、材质和可动组件。镜头和动作共用两档模型。首局低细节贴图投影由客户端还原，原始图集保留纹理坐标。近景与首局模型使用相同的可逆压缩。可通过 `tests/imported.test.mjs`、`tests/assets.test.mjs`、`tests/attachments.test.mjs`、`tests/arsenal.test.mjs` 和 `tests/compact.test.mjs` 检查贴图、几何、配装、回放及加载预算。
