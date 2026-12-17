import {guns} from './field-kit.js'

// The palm frame is shared by the mesh, sight line, effects and both rigs.
// These are art-space proportions for the fictional silhouettes.
const proportions={
  //               nose  heel  axis  crown  cradle  feed  feed height
  pistol:          [147,  52,   54,   70,     18,   -17, -67],
  revolver:        [215,  68,   58,   78,     19,    39,  47],
  machinepistol:   [204,  66,   64,   83,    136,   -14, -91],
  smg:             [322, 254,   66,   91,    196,    94, -90],
  pdw:             [300, 215,   67,   95,    184,   -97, -66],
  carbine:         [472, 289,   65,   91,    218,    99, -77],
  assault:         [551, 306,   63,   96,    223,   104, -98],
  bullpup:         [408, 319,   65,   99,    189,  -134, -81],
  support:         [654, 322,   71,  105,    236,   104, -88],
  lever:           [553, 333,   54,   76,    204,    22, -38],
  bolt:            [634, 335,   53,   76,    216,    29,  46],
  marksman:        [704, 349,   66,   93,    232,    98, -47],
  pump:            [536, 329,   56,   76,    230,   101,  10],
  double:          [615, 337,   53,   74,    204,   129,  52],
  launcher:        [488, 368,   89,  153,    186,    93,  62]
}
const originals={courier:144,warden:619,grouse:518,burst:288,falcon:562,comet:472}
// Authored silhouette lengths in list order. Compact, full-stock and
// integral-shroud outlines don't scale uniformly around the hand.
const outlines=[
  0,139,147,124,107,158,164,181,228,144,146,111,138,154,159,152,149,194,119,148,220,
  226,254,291,271,181,264,234,315,258,269,239,191,205,308,342,365,417,385,314,348,337,
  561,569,589,584,378,673,471,506,558,434,429,607,394,463,629,423,565,603,527,477,522,574,
  491,419,746,712,779,627,656,618,821,997,798,926,751,843,556,773,739,762,687,858,579,
  601,616,573,564,638,586,574,438,491,709,813,862,864,737,698,658
]
const specials=[655,451,589,565,697,682,479,362,336,481,554,953,647,133,563]
const optics=new Set([51,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,190])
const dots=new Set([10,12,16,17,29,30,34,35,39,40,45,48,49,50,54,55,58,61,62,63,64,65,89,91,92,94,99])
const designs=new Map()
const fixed=['iron'],compact=[...fixed,'reflex'],carbine=[...compact,'scope'],long=[...carbine,'precision']
// These are equipment slots in the game. All variants share the same
// grip and barrel frames, so changing a sight cannot move the hit ray.
export function opticChoices(id){
  if(!Object.hasOwn(guns,id))return []
  const {family,number:n}=guns[id]
  if(family==='launcher'||[93,100,187,189].includes(n))return fixed
  if(['bolt','marksman','lever','assault','bullpup','carbine'].includes(family))return long
  if(family==='support'||family==='smg'&&![31,32,33].includes(n)||family==='pdw'||[88,89,90,91,92].includes(n))return carbine
  return compact
}
export function cleanOptics(value){
  const result={}
  if(value&&typeof value==='object'){
    for(const id of Object.keys(guns)){
      if(Object.hasOwn(value,id)&&opticChoices(id).includes(value[id])&&weaponFit(id).opticKey!==value[id])result[id]=value[id]
    }
  }
  return result
}
export function gunSight(g){
  const id=g.equip.gun
  return id&&weaponFit(id,g.gunOptics?.[id])
}
export function weaponFit(id,choice){
  if(choice&&!opticChoices(id).includes(choice))choice=undefined
  const key=choice?id+'/'+choice:id
  if(designs.has(key))return designs.get(key)
  const {family,variant:v,action,number:i}=guns[id]
  const [length,rear,axis,top,palm,feedZ,feedY]=proportions[family]
  const legacy=Object.hasOwn(originals,id)
  const sidearm=family==='pistol'||family==='revolver'||i===2
  const short=sidearm||family==='machinepistol'
  const traditional=['bolt','lever','double','pump'].includes(family)&&![72,74,75,79,82,83,90,91,92].includes(i)||[68,84].includes(i)
  const tube=family==='launcher'
  const nose=originals[id]??(i>=176?specials[i-176]:outlines[i])??length
  const heel=legacy?rear:[31,32,33].includes(i)?77:Math.round(rear*(short?1:.94+.026*(v%6)))
  const cradle=sidearm?palm:Math.min(nose-38,palm+(legacy?0:(v%4-2)*8))
  const opticKey=choice||(optics.has(i)?'scope':dots.has(i)?'reflex':'iron')
  const optic=opticKey==='precision'?'scope':opticKey
  const magnification=opticKey==='precision'?8:optic==='scope'?4:1
  const sight=top+(optic==='scope'?38:optic==='reflex'?27:short?8:traditional?10:18)
  const feed=i===30?[0,.096,.028]:i===37?[0,.006,.21]:[29,31,32,33].includes(i)?[0,-.086,-.017]:
    [74,82,92].includes(i)?[0,-.052,-.12]:[88,89,90,91].includes(i)?[0,-.075,.093]:
    [72,75,79,83].includes(i)?[-.04,.047,.036]:[action==='bolt'?-.04:0,feedY*.001,feedZ*.001]
  const fit={family,action,variant:v,legacy,nose,heel,axis,top,optic,opticKey,magnification,short,sidearm,traditional,tube,
    support:[sidearm?.016:.003,sidearm?-.022:family==='machinepistol'?-.018:.002,cradle*.001],
    feed,
    muzzle:[0,axis*.001,nose*.001],sight:sight*.001}
  designs.set(key,fit)
  return fit
}
