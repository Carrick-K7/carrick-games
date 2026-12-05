# 本地原版预览（封存分支）

直接使用[双版本启动包和说明](archive/README.md)。玩家选择自己合法持有的安装目录，网站不提供原游戏文件。本地 R3/R4 都是原程序实验，不是直接可上线的发行版。旧模拟器的存档不会自动转换为原程序存档。

**保存边界：** 在原 Save 菜单保存，再结束会话；Stop 不等于 Save。R3 盟军已经真实导出、冷读、续建、再存。R4 苏军可冷读已有手档并续建，但续建后的第二次另存没有通过持久文件核验。不要覆盖唯一备份。详见[阶段交接](../../packages/ra2-native/PHASE-CLOSE-20261203.md)。

开发用的[准备工具](tools/prepareNativeAssets.mjs)、[本地预览工具](tools/nativeLocalPreview.mjs)和[私用包组装工具](tools/assembleNativeHomeVersions.mjs)与运行时源码一并保留。启动归档包不需要 Git、npm、原开发机上的目录或测试回执。私有安装、存档、浏览器状态和测试许可没有上传。
