import {basis,scale} from './geo.js'
import {T} from './mesh.js'
import {surfaces} from './furnishings.js'

const paper=0xdbc9a6,steel=0x454947,sienna=0x975739
const spines=[0x72806e,0xaf884b,0x783632,0x67747b,0x354f52,0x744e34,0x695840]

// Make each bay read as a single category at the door, with short runs
// of matching packets, gaps and a few remaining singles at closer range.
function stock(scene,row,library,bulk){
  if(library||scene==='books'||scene==='school')return 'books'
  if(bulk||['hardware','electronics','auto','clocks','lateShow'].includes(scene))return row%2?'hardware':'parcel'
  if(['office','civic','bank','transit','painter','birdwatch'].includes(scene))return row===0?'parcel':'records'
  if(scene==='medical'||scene==='medic')return row%2?'cartons':'pharmacy'
  if(['clothes','salon','hotel','sewingRoom','departure'].includes(scene))return row%2?'linen':'cartons'
  if(['florist','garden','farm','seedlings'].includes(scene))return row%2?'pottery':'parcel'
  if(['coffee','pub','bakery','grocery','restaurant','butcher','bottling','pieDay'].includes(scene))return row%2?'cartons':'preserves'
  if(row===0)return 'parcel'
  if(row===2||scene==='letters')return 'books'
  return row===1?'preserves':'cartons'
}

export function shelves(m,f,y,style,r,timber){
  const {u,p,w,h,d,type}=f,pt=basis(p,u)
  const library=type==='bookcase',bulk=type==='industrial',rack=type==='rack'
  const box=(x,z,b,width,height,depth,c,t)=>m.box(pt(x,z),y+b,width,height,depth,c,t,u)
  const tag=(x,z,b,width,height,c)=>m.panel(pt(x,z),u,y+b,width,height,c)
  const levels=surfaces[type]||[.14,.564,.988,1.412]
  if(!f.model){
    const c=rack?steel:timber,t=rack?T.metal:T.wood
    if(!rack)box(0,-d*.46,.08,w,h-.09,.031,scale(c,.54),T.wood)
    for(const s of [-1,1])box(s*(w*.5-.027),0,0,.054,h,d,c,t)
    // Reserve the narrow gap below the cornice for a fascia.
    for(const top of levels)m.box(p,y+top-.044,w,.044,d,c,t,u,true)
    m.box(p,y+h-.072,w,.072,d,c,t,u,true)
    if(rack){
      tag(0,d*.5+.002,h-.06,w-.114,.041,style.ink)
      for(const x of [-.643,.227,.582])tag(x,d*.5+.004,h-.056,.123,.033,paper)
    }
  }
  if(f.counter){
    // A red enamel exchange plate, brass scales and a coin return drawer.
    const z=d*.5+.016,h=1.253,gold=0xf1bb55,bg=0x962f23
    box(0,z,h-.162,.623,.562,.055,0x2a3336,T.metal)
    tag(0,z+.032,h-.04,.574,.414,gold)
    tag(0,z+.034,h-.026,.547,.386,bg)
    tag(0,z+.036,h,.265,.023,gold)
    tag(0,z+.038,h,.026,.318,paper)
    tag(0,z+.04,h+.243,.378,.022,gold)
    for(const side of [-1,1]){
      tag(side*.163,z+.042,h+.103,.012,.143,paper)
      for(let i=0;i<4;i++)tag(side*.163,z+.042,h+.042+i*.017,.059+i*.032,.018,gold)
      tag(side*.236,z+.038,h+.292,.018,.018,paper)
    }
    box(0,z+.042,h-.143,.534,.082,.092,steel,T.metal)
    tag(-.127,z+.091,h-.124,.18,.028,0x101414)
    tag(.137,z+.091,h-.12,.092,.032,gold)
  }
  for(const [row,base] of levels.entries()){
    const kind=stock(style.scene,row,library,bulk)
    const tint=r.pick([style.ink,style.spot,sienna,0x6a7860])
    const count=kind==='books'?Math.floor((w-.17)/.084):
      kind==='parcel'||kind==='linen'||kind==='hardware'?Math.floor((w-.16)/.435):Math.floor((w-.17)/.183)
    const width=(w-.17)/count
    const gap=r.int(-1,count-1),voids=style.sparse?Math.ceil(count*.48):r.int(0,1)
    for(let i=0;i<count;i++){
      if(i>=gap&&i<gap+voids||r()<.073)continue
      const x=width*(i-(count-1)/2),c=i<count*.55?tint:scale(tint,.68)
      const z=r(-.021,.028)
      if(kind==='books'||kind==='records'){
        const files=kind==='records',height=files?.302:r(.21,.304)
        box(x,z,base,width-.005,height,.222,files?c:r.pick(spines),T.cloth)
        tag(x,z+.113,base+height*.62,width*.76,files?.074:.014,paper)
        if(files)tag(x,z+.115,base+.054,.024,.024,steel)
      }else if(kind==='parcel'||kind==='hardware'){
        const crate=kind==='hardware',height=crate?.208:r(.189,.317),depth=d*.715
        box(x,z,base,width-.04,height,depth,crate?c:r.pick([0xa8855f,0x8f724e,0xb59570]),crate?T.metal:T.cloth)
        const front=z+depth/2+.002
        tag(x,front,base+height*.6,crate?width*.54:.085,crate?.053:height*.4,crate?steel:0x7d5d3b)
        if(!crate)m.flat(pt(x,z),u,y+base+height+.002,.085,depth,0x916a43)
        tag(x-width*.225,front,base+.032,.135,.063,paper)
      }else if(kind==='linen'){
        const folds=r.int(2,3)
        for(let j=0;j<folds;j++)box(x+z*j*.5,z,base+j*.084,width-.095,.082,.321,
          j===1?paper:c,j===1?T.knit:T.plaid)
      }else if(kind==='cartons'){
        const height=r()<.8?.247:.156
        box(x,z,base,width-.012,height,.19,paper,T.cloth)
        tag(x,z+.098,base+.029,width-.012,.057,c)
        tag(x,z+.098,base+height-.05,width*.6,.016,steel)
      }else{
        const jar=kind==='preserves',pot=kind==='pottery',height=pot?.172:jar?.134:.184
        const center=pt(x,z)
        m.pole(center,y+base,height,.065,pot?sienna:jar?c:0x704329,T.slab,7,pot?.087:.065)
        m.pole(center,y+base+height,pot?.024:.032,pot?.092:jar?.068:.044,pot?0x995331:jar?0x827155:paper,T.metal,7)
        if(!pot)tag(x,z+.066,base+.037,.085,.058,jar?paper:0xa9cebb)
      }
    }
  }
}
