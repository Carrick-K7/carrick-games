from pathlib import Path
import sys
base=Path(sys.argv[1] if len(sys.argv)>1 else '.')/'src'
file=Path(__file__).resolve().with_name('cafeArt.ts')
(base/'cafeArt.ts').write_text(file.read_text())
def fix(name,imp,*changes):
    p=base/(name+'.ts')
    s=p.read_text()
    if "from './cafeArt.ts'" in s:return
    for a,b in changes:
        assert a in s,(name,a)
        s=s.replace(a,b,1)
    p.write_text(imp+'\n'+s)
fix('residents',"import { cafeArm, type CafeHands } from './cafeArt.ts'",('rain: boolean, time: number) {','rain: boolean, time: number,hands?:CafeHands) {'),('    const hold = wet','    if(hands) {cafeArm(k,hands,s,skin,cloth); continue}\n    const hold = wet'))
fix('interiors',"import { cafeArt } from './cafeArt.ts'",('  if (style && style !== 3)','  if (!lib && style === 0) return\n  if (style && style !== 3)'),('    k.base.elements[13] -= 0.107','    if(l.kind===\'shop\' && !design(l)){ cafeArt(k,!section||section.rear,!!section);k.near=false;return }\n    k.base.elements[13] -= 0.107'))
imp="""import { cafeMotion, cafePose } from './cafeArt.ts'"""
fix('motion',imp+"\nimport {lotAngle} from './curves.ts'",('  if (enclosed) {',"""  const shop=w.breakfast.shop
  const cafe=shop && ((enclosed && shop===enclosed) || (!enclosed && Math.hypot(eye.x-shop.x,eye.z-shop.z,eye.y)<18)) ? w.breakfast.scene(w) : undefined
  if(cafe&&shop){k.at(shop.x,0,shop.z,lotAngle(shop));cafeMotion(k,cafe);k.at()}
  const hands=cafe?.worker!==undefined?cafePose(cafe).hands:undefined
  if (enclosed) {"""),('pedestrian(k, p, 4, false, w.t)','pedestrian(k, p, 4, false, w.t,cafe?.worker===p.id?hands:undefined)'),('        w.t,\n      )\n  if (visible','        w.t,cafe?.worker===p.id?hands:undefined,\n      )\n  if (visible'))
fix('sectionView',imp,('    this.peopleKit.reset()',"""    this.peopleKit.reset()
    const cafe=!f && l===w.breakfast.shop?w.breakfast.scene(w):undefined
    if(cafe){cafeMotion(this.peopleKit,cafe);this.shadowDirty=true}"""),('pedestrian(this.peopleKit, local, 1, false, w.t)','pedestrian(this.peopleKit, local, 1, false, w.t,cafe?.worker===p.id?cafePose(cafe).hands:undefined)'))
