# 居民美术重做记录

居民功能自 1.25.1 起挂起。呼呼第 5 版保存在[独立草稿目录](../../games/villa/assets-sources/residents/draft_huhu_v5/)。默认构建仍使用两位居民的原版模型。

## 离线导出

从仓库根目录运行以下命令。草稿与原版使用同一个角色 ID，构建脚本会为草稿在两个输出目录下分别增加一层 `huhu-v5/`。

```sh
blender --background --factory-startup --python-exit-code 1 --python games/villa/assets-sources/residents/build_residents.py -- --out .tmp/art/export --blend .tmp/art/blend --only huhu-v5
blender --background --factory-startup --python-exit-code 1 --python games/villa/assets-sources/residents/render_previews.py -- --blend .tmp/art/blend/huhu-v5 --out .tmp/art/previews/huhu-v5
```

2026-12-13 用 Blender 5.2.1 LTS 复核。默认导出通过[打包器](../../games/villa/assets-sources/prepare_resident_meshes.mjs)与已提交数据的逐字节比较。草稿导出与[原分支提交](https://github.com/Carrick-K7/carrick-games/commit/1ea5bb44898acdac73c7d970079f30c0225ea442)的导出一致。

| 模型 | 顶点 | 三角形 | 骨骼 | 动作 |
|---|---:|---:|---:|---:|
| 呼呼原版 | 4,490 | 8,342 | 24 | 8 |
| 啾啾原版 | 5,681 | 10,858 | 24 | 8 |
| 呼呼第 5 版草稿 | 6,597 | 11,248 | 24 | 8 |

## 暂停时的评审记录

- 眨眼已修正。上眼睑球冠改为每 12° 一圈，半径为 `EYE_R × 1.05`。`cap_rings` 去掉了 0° 的退化环。原评审记录中，第 30 和 32 帧的眼睑分别在瞳孔前 3.0 和 3.3 mm。
- 表情仍显困倦，眉毛下压，吻部轮廓过于简单。体型和站姿偏僵，毛发质感不足。
- 领口需要罗纹平领，胸徽需要清晰的叶片轮廓，肩部三条白纹需要连贯。短裤侧条、鞋头、鞋带、鞋底、鞋标和左手腕手表仍待调整。
- 继续评审时对照全身、头部与眨眼帧。参考图仅在本地查看，不入库、不发布、不上传第三方。
- 继续使用调色板顶点色、向外的面、原骨架和八段动作。预算以打包器为准。若以后恢复角色，再核对相机眼高、步幅、行走速率和座位适配，并复测终端开关与扮演流程。
