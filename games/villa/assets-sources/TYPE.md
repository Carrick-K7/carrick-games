# Villa 字体

房间名、首屏、图鉴和各级标题搭配宋体与 Fraunces。操作说明用黑体与 DM Sans。楼层、时间、仪表读数和快捷键使用等宽数字。五个子集均重命名，随 Villa 独立版本分发，见[版权与 SIL OFL 1.1](../public/fonts/OFL.txt)。游戏无需访问字体服务。

| 文件 | 原始字体 | 输入文件 SHA-256 |
| --- | --- | --- |
| display.woff2 | [Fraunces](https://github.com/google/fonts/tree/main/ofl/fraunces) 1.000，直立可变字体 | `177ff6c0f14e5550a3c624247cd1189611d4eb65d000b14944c63d967958abbb` |
| sans.woff2 | [DM Sans](https://github.com/google/fonts/tree/main/ofl/dmsans) 4.004，直立可变字体 | `8cd08d97e89c24d0aa92edd2f0f4c8ee6195eee9b7c9f154865a58b02f0c1c0d` |
| mono.woff2 | [IBM Plex Mono Medium](https://github.com/google/fonts/tree/main/ofl/ibmplexmono) 2.3 | `a9b4c49bb299e05b5f6c481e7fb5e78943d2793249a0c8874ab574a2d1ea6755` |
| song.woff2 | [Noto Serif CJK SC Bold](https://github.com/notofonts/noto-cjk/tree/main/Serif) 2.002 | `9d3c0d769c703cfe41c49cbe2b14d4718e26545593dc247485486335b783fe94` |
| hei.woff2 | [Noto Sans CJK SC Regular](https://github.com/notofonts/noto-cjk/tree/main/Sans) 2.004 | `b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a` |

## 重建字形

更新中文文案或公共操作说明时，在仓库根目录运行[离线裁剪脚本](prepare_type.py)，检查输出差异并一起提交。只在制作字体时需要 Python 3、fontTools 4.69.1 和 Brotli 1.2.1。将前三个输入文件依次命名为 `fraunces.ttf`、`dmsans.ttf`、`ibmplexmono.ttf`，放在本工作树的 `.ci/type-src/`。第二个参数指向含 `NotoSerifCJK-Bold.ttc` 和 `NotoSansCJK-Regular.ttc` 的目录。

```sh
python3 games/villa/assets-sources/prepare_type.py .ci/type-src /usr/share/fonts/opentype/noto
```

[入口](../src/main.ts)并行加载字体和场景模块。字体逐份解码、注册，场景模块下载完成后最多再等 1.5 秒即开始绘制茶签、书脊和设备贴图。慢连接和未收录字符使用本机回退字体。浏览器冷启动测试检查已解码的字体与界面样式，沉浸模式测试检查画布实际使用的字体。
