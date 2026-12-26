# 独立版镜面采集

五处银面在运行时使用四个照明端点，共享项目自己的房屋、木作、织物和园林。采集只处理固定物体。暂存的茶杯、收藏品、活体、动态水面、可驾驶车辆等不留在底图中。可移动收藏品另在运行时投影。旧门户版本仍使用原提交里的工具与 v1 资料。

采集使用新提交中已装好的独立 Villa 工作树，先核验场景，再单独制作素材。从仓库根目录运行以下命令。构建、浏览器和内部作者记录都留在当前工作树。

```sh
npm run build -- villa
export VILLA_AUDIT_REVISION=$(git rev-parse HEAD)
export VILLA_AUDIT_ENTRY_SHA256=$(sha256sum "out/villa/releases/$(node -p "require('./games/villa/package.json').version")/$VILLA_AUDIT_REVISION/entry.js" | cut -d' ' -f1)
node tests/with-browser-lock.mjs node games/villa/assets-sources/capture-interiors.mjs --source all
```

检查 `games/villa/test-results/room-mirrors/*-source.png` 的五个面板原点。每个房间应有完整的建筑、软装、室外植被和静态五金。准备更换素材时，在作者提交没有未提交修改的前提下单独执行一次以下命令。

```sh
node tests/with-browser-lock.mjs node games/villa/assets-sources/capture-interiors.mjs --write
```

该操作明确写入五份 WebP、运行时索引和作者记录。共 100 次实际 WebGL 取景，保留渲染和投影后的逐面摘要。记录的 `authoring.catalogSha256` 在独立版中表示作者构建的本地 `current.json`，`descriptorSha256` 对应不可变目录内的 `release.json`。入口与其他资源按本地清单核验，浏览器不连接外网。作者记录只说明素材出处。

重新构建包含新底图的应用并更新环境变量，用 `--study all` 查看从银面前方拍摄的实际倒影。原点和成品图都留在忽略的检查目录。原有像素、容量、明暗和着色器断言仍由 Villa 用例独立执行。单元、端到端及交付验证均不会调用 `--write`。
