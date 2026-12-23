import {districtFor} from '../Elsewhere/src/districts.js'
import {dist,hash,scale} from './geo.js'
import {T} from './surfaces.js'
import {gateCoping} from './chinese-garden-gates.js'
import {clayVerge,gateScreen,plasterWindow} from './chinese-garden-screens.js'

const ink=0x394447,brick=0x9e5e47,jade=0x3d625d,elm=0x734835,bronze=0xb18c5c

// Neighbours share a coursing colour. Keep the underlying rail, masonry
// and hedge choices so vaulting, breakage and letterbox rolls stay local.
export function gardenFinish(g,seed,fs){
  let tags=g.f.tags
  const wing=g.id.endsWith('/court/wing')
  if(!wing&&!tags['elsewhere:district']?.startsWith('zh/'))return
  // A shared court's rear wing carries a dwelling address but no district.
  // Read only the outer row of this exact block, never the street opposite.
  const block=wing?g.id.slice(0,-11):g.id.split('/lot')[0]
  if(wing&&!tags['elsewhere:district']){
    const prefix=block+'/lot'
    const lot=fs?.find(f=>f.tags.building&&f.id.startsWith(prefix)&&f.tags['elsewhere:district'])
    if(!lot)return
    tags=lot.tags
  }
  const district=districtFor(tags)
  if(district?.region!=='zh')return
  const area=district.district
  const waterside=area==='quay',lane=waterside||area==='lilong'
  const work=area==='workUnits'
  if(!lane&&!work&&area!=='gardens')return
  const h=hash(block,seed)
  const stone=lane?[0xe2d9c7,0xcec4b4,0xe9e1cb][h%3]:work?brick:[0xc6ae91,0xc4bfb2,0xd5cabb,0xbda281][h%4]
  const trim=lane?ink:work?jade:[0x514945,0x4a5356,0x684f3a,0x405759][(h>>>7)%4]
  return {wing,lane,water:waterside,work,stone,trim,rail:lane?elm:work?jade:ink,motif:waterside||(h&8)?T.screen:T.fret}
}

export function gardenPier(tile,p,u,style,y,gate){
  const {kind,h,finish}=style
  if(kind==='hedge'&&!gate)return
  const {stone,trim,lane,work,rail}=finish
  const m=tile.base,n=tile.near
  const solid=kind==='brick'||kind==='stone'||kind==='iron'
  const w=solid?(gate?.367:.283):gate?.181:.116
  const top=y+h+(gate?.152:.014)
  m.box(p,y-.115,w,top-y+.115,w,solid?stone:rail,solid?(work?T.brick:lane?T.limewash:T.dressedStone):T.wood,u)
  m.box(p,top,w+.061,.067,w+.061,trim,T.slab,u)
  if(!gate)return
  n.box(p,y-.041,w+.037,.267,w+.036,trim,T.dressedStone,u)
  n.box(p,top-.081,w+.023,.032,w+.022,work?ink:bronze,T.metal,u)
  if(lane)gateCoping(tile,p,u,top,w,trim,finish.water)
  else{
    m.box(p,top+.066,w*.812,.103,w*.812,work?stone:0xd7b37c,work?T.brick:T.frosted,u)
    m.box(p,top+.167,w+.016,.041,w+.016,trim,T.metal,u)
  }
}

export function gardenPanel(tile,a,b,y,z,style,v,shade,street){
  const {kind,h,finish}=style
  const {lane,work,stone,trim,rail,motif}=finish
  const n=tile.near,m=tile.base,len=dist(a,b)
  const point=(x,h,d=0)=>{
    const t=x/len
    return [a[0]+(b[0]-a[0])*t+v[0]*d,y+(z-y)*t+h,a[1]+(b[1]-a[1])*t+v[1]*d]
  }
  const panel=(batch,w,low,top,c,skin,u=len*.413,ht=(top-low)*.433)=>{
    const l=w<0?len:0,r=len-l
    batch.quad(point(l,low,w),point(r,low,w),point(r,top,w),point(l,top,w),c,skin,u,ht)
  }
  const cap=(w,h,c,skin)=>m.quad(point(0,h,-w),point(0,h,w),point(len,h,w),point(len,h,-w),c,skin,w,len*.41)
  const timber=kind==='rail'||kind==='picket',wood=scale(rail,shade)
  const screen=street&&(lane||work)&&len>1.026
  if(timber){
    const frame=lane?trim:scale(wood,.744)
    for(const lift of [.126,h-.113]){
      for(const side of [-.043,.043])panel(m,side,lift,lift+.081,frame,T.wood)
      cap(.043,lift+.081,frame,T.wood)
    }
    if(screen)gateScreen(tile,point,len,.199,h-.103,finish,wood)
    else panel(m,0,.198,h-.101,work?wood:scale(wood,1.11),motif,Math.max(2,Math.round(len/.351)),1)
    return
  }
  const open=kind==='iron',base=open?h*.394:h-(lane?.109:.064)
  const skin=work?T.brick:lane?T.limewash:T.dressedStone
  const w=kind==='brick'?.103:.114
  for(const s of [-1,1]){
    if(lane&&street){
      panel(m,s*w,-.157,.144,trim,T.ashlar)
      panel(m,s*w,.144,base,scale(stone,shade),skin)
    }else{
      panel(m,s*w,-.157,base,scale(stone,shade),skin)
      panel(n,s*(w+.007),-.101,.167,trim,T.ashlar)
    }
    panel(m,s*(w+.024),base-.003,base+(lane?.047:.064),trim,T.slab)
    if(!lane&&!work){
      panel(n,s*(w+.0248),base+.012,base+.027,bronze,T.brass)
      if(!open)panel(n,s*(w+.012),base-.262,base-.084,trim,T.fret,Math.max(2,Math.round(len/.237)),1)
    }
  }
  if(lane)clayVerge(m,point,len,w+.024,base,trim)
  else cap(w+.024,base+.064,trim,T.slab)
  if(open){
    const low=base+(lane?.097:.061),top=h-.059
    if(screen)gateScreen(tile,point,len,low,top,finish,wood)
    else{
      const repeats=Math.max(2,Math.round(len/(lane?.443:.363)))
      panel(m,0,low,top,wood,work?T.iron:motif,work?repeats*2:repeats,2)
    }
    for(const side of [-.041,.041])panel(m,side,h-.072,h,wood,T.metal)
    cap(.041,h,wood,T.metal)
  }else if(lane&&street&&len>1.22)plasterWindow(tile,point,len,w,base,finish,v)
}
