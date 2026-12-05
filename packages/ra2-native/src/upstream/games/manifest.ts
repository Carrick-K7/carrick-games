// Modified 2026-10-31 for Carrick RA2-only integration; see third-party/ra2vm/MODIFICATIONS.md.
/**
 * Game-file manifests: required top-level startup files, their sources, and their purposes.
 *
 * Players supply executables (game.exe) together with their installation resources. Runtime capabilities are detected from the selected executable; importing never downloads or replaces it. The manifest panel displays present/missing files. Two-stage imports start once the full directory and startup layer are ready; other resource bytes may extract in the background but must not be treated as missing.
 *
 * Required lists describe startup resource contracts, not a complete installation or proof of compatibility.
 * Optional files must still be imported when supplied; their absence does not justify skipping native imports or checks.
 * Resource-package observations and their limits are recorded in docs/RESOURCE_PACKAGE_EVIDENCE.md.
 */
import type { SupportedGameId } from './catalog';

export interface ManifestFile {
  /**
   * Top-level filename in any case; use the directory name for entries such as Taunts/.
   */
  name: string;
  /**
   * Purpose displayed in the manifest panel.
   */
  note: string;
  /**
   * Directory entry: lowercase prefix such as 'taunts/'; any filename with this prefix counts as present.
   */
  directory?: string;
}

export interface GameManifest {
  gameId: SupportedGameId;
  /**
   * Required player-supplied top-level files; startup requires every one.
   */
  playerRequired: readonly ManifestFile[];
  /**
   * Optional player-supplied top-level files, such as movies/campaigns/music; absence does not block startup.
   */
  playerOptional: readonly ManifestFile[];
}

export const GAME_MANIFESTS: Record<SupportedGameId, GameManifest> = {
  ra2: {
    gameId: 'ra2',
    playerRequired: [
      { name: 'game.exe', note: '资源包中的游戏主程序' },
      { name: 'ra2.mix', note: '游戏主数据包（单位/建筑/界面等绝大多数资源）' },
      { name: 'language.mix', note: '语言与界面字符串（CSF）' },
      { name: 'Binkw32.dll', note: 'Bink 视频解码器（电影/过场）' },
      { name: 'Blowfish.dll', note: '启动依赖（游戏读取其内容，缺失即退出）' },
    ],
    playerOptional: [
      { name: 'ra2.exe', note: '已支持旧版所需的用户自有启动程序' },
      { name: 'ra2.lcf', note: '旧版原始启动配置' },
      { name: 'Conquer.dat', note: '旧版原始启动数据，不由项目生成' },
      { name: 'ra2.ini', note: '安装目录中的原始游戏设置（可选）' },
      // Top-level MOD overrides (classic Gonghui's expand01.mix / ecache01.mix /
      // ra2.csf, plus generic rules.ini / art.ini / ai.ini): retain them on local import when present;
      // otherwise start the original game. Do not unpack MIX files or replace package executables; the manifest also extends the extraction allowlist automatically.
      { name: 'ai.ini', note: 'mod 顶层 AI 配置覆盖（可选）' },
      { name: 'art.ini', note: 'mod 顶层美术配置覆盖（可选）' },
      { name: 'ecache01.mix', note: '共和国之辉 MOD 图像资源（可选）' },
      { name: 'expand01.mix', note: '共和国之辉 MOD 规则与扩展数据（可选）' },
      { name: 'game.fnt', note: '备选字体' },
      { name: 'Maps01.mix', note: '盟军战役地图' },
      { name: 'Maps02.mix', note: '苏军战役地图' },
      { name: 'movies01.mix', note: '电影包 A' },
      { name: 'movies02.mix', note: '电影包 B' },
      { name: 'Multi.mix', note: '多人/界面补充数据' },
      { name: 'ra2.csf', note: '共和国之辉 MOD 国家、单位及界面文字（可选）' },
      { name: 'rules.ini', note: 'mod 顶层规则覆盖（可选，原版规则在 ra2.mix→local.mix 内）' },
      { name: 'subtitle.txt', note: '电影字幕' },
      { name: 'Taunts/', directory: 'taunts/', note: '多人嘲讽语音' },
      { name: 'Theme.mix', note: '游戏音乐' },
    ],
  },

};

/**
 * RA2 player-supplied manifest: obtain all required names in one archive extraction, including the original package executables. Directory entries such as Taunts/ carry lowercase prefixes; the Worker matches them and preserves directory structure.
 */
export const ARCHIVE_WANTED_NAMES: readonly string[] = [
  ...new Set(
    Object.values(GAME_MANIFESTS).flatMap((manifest) =>
      [...manifest.playerRequired, ...manifest.playerOptional].map((file) => file.directory ?? file.name),
    ),
  ),
];
