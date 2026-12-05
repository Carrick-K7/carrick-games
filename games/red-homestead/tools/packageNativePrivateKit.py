#!/usr/bin/env python3
"""Package a private, explicitly pinned set of retained previews. No publication, player data, or downloads.

Usage: python3 packageNativePrivateKit.py KIT NEW.zip OFL.txt CODEC_SHA256 NAME:INVENTORY_SHA …
Generate KIT first using assembleNativeHomeVersions.mjs. The caller supplies the trusted inventory pins
separately and decides when the private gameplay evidence is sufficient. This is not a release gate.
"""
import hashlib, io, json, re, stat, subprocess, sys, tarfile, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
FONTSHA = '705960c3281a5765ecc0b59bd4ed7ca59eed165748076bc2fc3e8fdbfeb944b0'
FONTURL = 'https://raw.githubusercontent.com/google/fonts/main/ofl/pressstart2p/OFL.txt'
SOURCE = ['apps/shell/index.html','apps/shell/package.json','apps/shell/src','apps/shell/public','packages/game-sdk/package.json','packages/game-sdk/src','packages/lifecycle/package.json','packages/lifecycle/src','games/red-homestead/game.json','games/red-homestead/public/CREDITS.md','games/red-homestead/public/icon.svg','games/red-homestead/tools/nativeLocalPreview.mjs','games/red-homestead/tools/nativeLocalTransport.mjs','scripts/build.mjs','scripts/workspaces.mjs','scripts/check.mjs','package.json','package-lock.json','tsconfig.json','tsconfig.prod.json','vite.config.ts']
TOOLING = ['assembleNativeHomeVersions.mjs','playRetainedHome.template.mjs','retainedHomeCodecs.ts','nativeLocalTransport.mjs','retainedNativePreview.mjs','packageNativePrivateKit.py']
SERVED_EXTENSIONS = ('.exe','.dll','.mix','.map','.mpr','.yrm','.sav','.cgrsav','.ini','.iso')
HEX = re.compile('[0-9a-f]{64}')
def require(ok,msg):
    if not ok: raise ValueError(msg)
def sha(data): return hashlib.sha256(data).hexdigest()
def encoded(value):return (json.dumps(value,ensure_ascii=False,indent=2)+'\n').encode()
def regular(p,max_bytes,digest=None):
    require(p.resolve()==p and stat.S_ISREG(p.lstat().st_mode),'Expected regular, non-redirected file');s=p.stat();require(s.st_nlink==1 and 0<=s.st_size<=max_bytes,'Unexpected file/size');
    with p.open('rb') as f:b=f.read(max_bytes+1)
    require(len(b)==s.st_size and (digest is None or sha(b)==digest),'File changed or wrong digest');return b
def safe(name):
    return isinstance(name,str) and len(name)<=350 and all(re.fullmatch(r'[A-Za-z0-9_@+.-]+',part) and '..' not in part and part not in ('','.','..') and not part.endswith('.') for part in name.split('/'))

def package(kit,out,font,codec_pin,pins):
    require(kit.is_absolute() and kit.resolve()==kit and kit.is_dir(),'Use a trusted extracted local kit directory');require(out.is_absolute() and out.parent.resolve()==out.parent and out.parent.is_dir() and not out.exists() and out.suffix=='.zip','Output must be a NEW private zip');require(1<=len(pins)<=8 and all(re.fullmatch(r'prepared-[1-9][0-9]{0,3}',v) and HEX.fullmatch(h) for v,h in pins.items()),'Pass explicit named inventory pins');
    contents={};total=0
    def add(path,b):
        nonlocal total
        require(safe(path) and path.lower() not in {n.lower() for n in contents},'Unsafe/colliding archive member');total+=len(b);require(total<=384*1024*1024 and len(contents)<4096,'Kit size/member limit');contents[path]=b
    for base in ['play-local.mjs','known-builds.json','home-codec.mjs','codec-provenance.json','nativeLocalTransport.mjs','retainedNativePreview.mjs']: add(base,regular(kit/base,1024*1024))
    known=json.loads(contents['known-builds.json']);versions=known['versions'];require(known['schema']==1 and len(versions)==len(pins) and {v['version']:v['inventorySha256'] for v in versions}==pins,'Known versions disagree with the independent pins');
    # Compare every script to trusted tooling/independent digest before running any code out of KIT.
    tool_dir=Path(__file__).resolve().parent
    require(HEX.fullmatch(codec_pin) and sha(contents['home-codec.mjs'])==codec_pin,'Wrong independent home-codec digest')
    provenance=json.loads(contents['codec-provenance.json']);require(provenance['sha256']==codec_pin and provenance['bytes']==len(contents['home-codec.mjs']),'Wrong codec provenance')
    for n in ['retainedNativePreview.mjs','nativeLocalTransport.mjs']:require(contents[n]==regular(tool_dir/n,512*1024),'Unrecognized server or retained reader')
    bindings={n:sha(contents[n]) for n in sorted(['known-builds.json','home-codec.mjs','retainedNativePreview.mjs','nativeLocalTransport.mjs'])}
    template=regular(tool_dir/'playRetainedHome.template.mjs',512*1024);token=b'/* retained-file-digests */ null';require(template.count(token)==1 and template.replace(token,json.dumps(bindings,separators=(',',':')).encode())==contents['play-local.mjs'],'Unrecognized launcher source')
    probe=subprocess.run(['node',str(kit/'play-local.mjs'),'--list'],cwd=kit,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=20);require(probe.returncode==0,'Bound launcher/helpers failed self-check');
    for version in versions:
        name=version['version'];revision=version['revision'];require(name==version['subdirectory'] and re.fullmatch('[0-9a-f]{40}',revision),'Invalid version/revision');vdir=kit/name
        raw=regular(vdir/'inventory.json',1024*1024,pins[name]);inventory=json.loads(raw);summary=inventory['summary'];objects=inventory['objects'];require(summary['revision']==revision and summary['runtime']==version['runtime'] and 0<len(objects)==summary['routes']<=256,'Invalid build identity');add(name+'/inventory.json',raw)
        # The retained server verifier independently checks route ownership/shape and reads every byte. Never listen.
        checked=subprocess.run(['node',str(kit/'play-local.mjs'),'--version',name,'--check'],cwd=kit,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=30);require(checked.returncode==0 and b'"checkedRoutes"' in checked.stdout,'Retained route integrity failed');
        seen={};u=set()
        for r in objects:
            h=r['sha256'];route=r['url'];require(HEX.fullmatch(h) and route not in u and route.startswith('/') and (route=='/' or safe(route[1:])) and not route.lower().endswith(SERVED_EXTENSIONS),'Unexpected retained route');u.add(route)
            if h not in seen:
                b=regular(vdir/'objects'/h,32*1024*1024,h);seen[h]=b;add(f'{name}/objects/{h}',b)
            b=seen[h];require(len(b)==r['bytes'],'Wrong object length')
            if '/native/licenses/' in route: add('NOTICES/'+name+'/'+route.split('/native/licenses/',1)[1],b)
            if route.endswith('/CREDITS.md'):add('NOTICES/'+name+'/CREDITS.md',b)
            if route.endswith('/'+summary['sourceArchive']['path']):require(sha(b)==summary['sourceArchive']['sha256'],'Missing source bytes');add('SOURCE/'+name+'/'+summary['sourceArchive']['path'],b)
        require(set(x.name for x in (vdir/'objects').iterdir())==set(seen),'Unexpected private object in kit');require('SOURCE/'+name+'/'+summary['sourceArchive']['path'] in contents,'Missing corresponding source');
        selected=subprocess.run(['git','ls-tree','-r','--name-only','-z',revision,'--',*SOURCE],cwd=ROOT,check=True,stdout=subprocess.PIPE).stdout.decode().split('\0')[:-1]
        require(0<len(selected)<150 and all(safe(n) and any(n==p or n.startswith(p+'/') for p in SOURCE) for n in selected),'Unexpected shell source selection')
        # The old retained build predates the separate local transport file; never substitute a newer file into its source.
        require(all(p.endswith('/nativeLocalTransport.mjs') or any(n==p or n.startswith(p+'/') for n in selected) for p in SOURCE),'Missing expected source path')
        tar=subprocess.run(['git','archive','--format=tar',revision,'--',*selected],cwd=ROOT,check=True,stdout=subprocess.PIPE).stdout
        with tarfile.open(fileobj=io.BytesIO(tar)) as t:
            entries=t.getmembers();require(all(e.isdir() or e.isfile() for e in entries) and len(entries)<=160,'Unexpected shell source');files={e.name for e in entries if e.isfile()};require('apps/shell/src/main.ts' in files and 'apps/shell/index.html' in files,'Incomplete shell source');
            for f in files:require(safe(f) and not f.lower().endswith(SERVED_EXTENSIONS) and (not f.startswith('games/') or f.startswith('games/red-homestead/')),'Unexpected source archive member')
        add('SOURCE/'+name+'/carrick-shell-and-preview-'+revision[:7]+'.tar',tar)
    add('NOTICES/PressStart2P-OFL.txt',regular(font,8192,FONTSHA));add('NOTICES/font-source.txt',('Unmodified Press Start 2P. Its copyright and complete SIL Open Font License accompany this kit. Notice source: '+FONTURL+'\n').encode());
    for s in TOOLING:add('SOURCE/kit-tools/'+s,regular(Path(__file__).resolve().parent/s,256*1024))
    readme='''红色家园 · 本地原版建设试玩（不是完整和平版）
EA has not endorsed and does not support this product.

解压整个目录。用 Node.js 22 或更新版本在此目录打开终端。无需 npm、Git、联网下载原件或安装服务。
  node play-local.mjs --list
  node play-local.mjs --version VERSION --listen
将 VERSION 换成列表中要玩的版本（包括 prepared-3、prepared-4 时，苏军建设只能在较新的 prepared-4 选）。然后手动打开 http://127.0.0.1:43730/#/red-homestead 。原游戏须使用自己合法持有的匹配本地安装；包内不含 EA 游戏文件、地图、截图、玩家存档或配置。

新开家园：选择与阵营对应的实验建设场景、持久存储、完整原目录，再手动运行。原版 Single Player → New Campaign 中选择与你所选场景相同的 Allied（盟军）或 Soviet（苏军）；原版诊断模式为临时会话。此工具不会跳过原本的游戏资源和光盘要求。不能声称支持所有合法发行版。

回到自己的家园：同一浏览器配置和站点地址下，选择原来的运行版本，列出家园并选择同一行和匹配安装；启动原程序后从原 Load 菜单选择手动档。换浏览器配置时需同时导入对应备份和配套配置。独立备份检查示例（两路径换成自己的文件）：
  node play-local.mjs --config "home.configuration.json" --backup "home.cgrsav" --check
  node play-local.mjs --config "home.configuration.json" --backup "home.cgrsav" --listen
这只核对文件内容与运行身份，并选择完全相同的已保留版本。它不会替你导入存档、取得写入权或改写文件；仍需在游戏面板手动导入这两份文件。相同游戏和配方的不同家园也能共用配置，实际家园由备份决定。找不到确切版本、输入损坏或两个身份不一致时会拒绝；不会把旧存档改成新版。若两个版本都不能从列表找到你以前的家园，先核查原浏览器配置、站点端口和原始导出。千万不要因此清除已有浏览器数据。

先在原版 Save 菜单保存并看见 Mission Saved，再在管理面板结束会话，必要时分别下载备份和配套配置。最后 Ctrl+C 可关闭本机监听。预览只提供回环地址，不要暴露到公网。此包不等于全面禁火、所有地图支持、跨引擎/Windows 原生存档兼容，也不是已公开发布的版本。

SOURCE 内为各版本的对应源归档、单独的 Shell 源码及本地启动器源码，NOTICES 保留相应开源/字体许可。这些许可不授予原游戏及宣传图的再发行权。
'''
    add('LOCAL-README.txt',readme.encode());add('CHECKSUMS.json',encoded({'scope':'Local-only handoff. SHA-256 values check the other ZIP members; not an authenticity signature.','files':[{'path':n,'bytes':len(b),'sha256':sha(b)}for n,b in sorted(contents.items())]}));top='Red-Homestead-Local/'
    with zipfile.ZipFile(out,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for n,b in sorted(contents.items()):
            i=zipfile.ZipInfo(top+n,(2026,1,1,0,0,0));i.external_attr=(stat.S_IFREG|0o644)<<16;i.compress_type=zipfile.ZIP_DEFLATED;z.writestr(i,b,compresslevel=6)
    with zipfile.ZipFile(out) as z:
        require(z.testzip() is None and len(z.namelist())==len(contents) and all(z.read(top+n)==b for n,b in contents.items()),'ZIP verification failed')
    return dict(path=str(out),bytes=out.stat().st_size,sha256=sha(out.read_bytes()),members=len(contents),versions=pins,sourceDelivery='corresponding source and separate shell source included',originalInstallations=0,userBackups=0)

if __name__=='__main__':
    require(len(sys.argv)>=6,__doc__);specs=[s.split(':') for s in sys.argv[5:]];require(all(len(x)==2 for x in specs) and len(dict(specs))==len(specs),'Provide unique NAME:INVENTORY_SHA pairs');print(json.dumps(package(Path(sys.argv[1]),Path(sys.argv[2]),Path(sys.argv[3]),sys.argv[4],dict(specs)),ensure_ascii=False))
