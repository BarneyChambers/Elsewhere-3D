import {T} from '../surfaces.js'
import {at,scale} from '../geo.js'
import {civicPorch,porchColumn} from '../landmarks.js'
import {facadeSpace} from '../facade-space.js'

const sides=[-1,1],gold=0xd8a75c,ink=0x254843

// Form a pointed or lobed arch from two sets of voussoirs. The jamb
// stays outside the full rectangular opening up to the top of the glass.
// The springing on the ground floor stays close to the wall.
function vault(tile,q,x,r,b,spring,head,top,foot,d,style,portal=false){
  const {stone,trim,square,earth}=style
  const m=tile.base,n=tile.near
  const shade=scale(stone,.689),colour=square?earth:stone
  const pad=portal?.133:.041,h=top-pad-head
  for(const sign of sides){
    const row=[[r,spring,foot],[square?r*1.023:r*.973,spring+(head-spring)*.51,foot],
      [b,head,d],[b*(square?.821:.864),head+h*(square?.613:.419),d],
      [b*(square?.436:.536),head+h*(square?.901:.753),d],[0,top-pad,d]]
    const p=(i,z,border=false)=>{
      const [dx,y,t]=row[i]
      const wide=border?(portal?.155:.071):0
      return at(q(x+sign*(dx+wide*(1-i/5)),z??t),y+wide*i/6)
    }
    const crest=i=>at(q(x+sign*row[i][0],d),top)
    for(let i=0;i<5;i++){
      const a=p(i),b=p(i+1)
      m.quad(a,b,crest(i+1),crest(i),colour,T.ashlar,.283,.371)
      n.quad(a,p(i,.048),p(i+1,.048),b,shade,T.ashlar,.245,.213)
      const z=i=>row[i][2]+.013
      n.quad(p(i,z(i)),p(i+1,z(i+1)),p(i+1,z(i+1),true),p(i,z(i),true),
        square&&i%2?stone:trim,T.ashlar,.237,.118)
    }
  }
}

function archway(tile,w,o,style,d){
  const {q,u,y,dy,len,cols}=w,{x,base,h,w:width,level}=o
  const m=tile.base,n=tile.near,half=width/2
  const foot=level?d:Math.min(.233,d)
  const head=base+h+.026,top=y+(level+1)*dy-.097
  const room=w.front&&!level?Math.abs(w.mid-x)-w.dw*.5-.111:Infinity
  const r=Math.min(len/cols*.5-.124,room),b=Math.min(r,half+.066)
  if(head<top-.141)vault(tile,q,x,r,b,base+h*.568,head,top,foot,d,style)
  const shade=scale(style.trim,.674)
  for(const s of sides){
    const x0=x+s*half
    n.wall(q(x0,.041),q(x0,foot),base,h,shade,T.ashlar)
    n.panel(q(x0+s*.051,foot),u,base,.102,h,style.trim,T.ashlar)
  }
  m.panel(q(x,foot),u,base-.136,width+.185,.134,style.stone,T.ashlar)
  n.flat(q(x,foot/2),u,base-.012,width+.183,foot,style.stone,T.ashlar)
}

// Retain the central window (a pair of lights on even frontages) in a
// deep two-storey portal. The calligraphy belongs to this actual mosque.
function portal(tile,f,w,style,depth,porch){
  const {q,u,y,top,flip,mid,dw,windows,cols,len}=w
  const {stone,trim,square}=style,m=tile.base,n=tile.near
  const step=len/cols,group=windows.filter(o=>Math.abs(o.x-mid)<step*.596)
  const clear=Math.max(dw/2+.117,...group.map(o=>Math.abs(o.x-mid)+o.w/2+.067))
  const r=Math.min(mid,len-mid,...windows.filter(o=>!group.includes(o)).map(o=>Math.abs(o.x-mid)-o.w/2))-.438
  if(r<clear){
    // On an offset entrance with no room for a full portal, keep the
    // inscription on the lintel entirely below the next window sill.
    const span=dw+.303
    m.panel(q(mid,depth+.031),u,y+2.506,span,.538,ink,T.ashlar)
    if(f.tags.name)tile.label(q(mid,depth+.054),u,y+2.539,span-.093,.473,f.tags.name,ink,flip,{ink:0xffedc3,rtl:true})
    return
  }
  const radius=Math.min(r,clear+.353)
  const d=porch?.832:depth-.077,leg=.326,bottom=y+(porch?.h??2.54),crest=top+(square?1.281:1.582)
  const head=Math.max(top-.697,...group.map(o=>o.base+o.h+.051))
  const width=2*(radius+leg)
  for(const sign of sides){
    const x=mid+sign*(radius+leg/2),foot=Math.min(.276,d)
    m.box(q(x,foot/2),y+.009,leg,bottom-y,foot,stone,T.ashlar,u)
    m.box(q(x,d/2),bottom,leg,crest-bottom,d,stone,T.ashlar,u)
    n.panel(q(x,foot+.013),u,y+.167,leg-.114,2.247,trim,T.azulejo,1,12)
    n.panel(q(x,d+.014),u,bottom+.123,leg-.074,crest-bottom-.241,trim,T.azulejo,1,19)
    for(const b of [bottom,crest-.159])n.box(q(x,d/2),b,leg+.071,.147,d+.061,trim,T.ashlar,u)
    const pier=mid+sign*(dw*.5+.089)
    m.box(q(pier,.127),y+.009,.173,2.49,.254,trim,T.woodwork,u)
    const lamp=mid+sign*(radius-.123),z=d*.666
    n.pole(q(lamp,z),bottom-.13,.171,.018,gold,T.brass,6)
    n.pole(q(lamp,z),bottom-.184,.061,.113,trim,T.brass,8,.044)
    m.pole(q(lamp,z),bottom-.409,.232,.083,0xffde95,T.light,8,.108)
    n.pole(q(lamp,z),bottom-.468,.065,.041,gold,T.brass,8,.113)
  }
  vault(tile,q,mid,radius,clear,top-1.675,head,crest,d,d,style,true)
  // A recessed tiled tympanum closes the gap between the roof and
  // the arch. Its fretwork stays above the uppermost window.
  m.panel(q(mid,.074),u,head,2*radius,crest-head,trim,T.ashlar)
  n.panel(q(mid,.089),u,head,2*radius,crest-head,gold,T.screen,6,4)
  const hood=porch?porch.depth+.35:d
  const lintel=porch?2*Math.max(...porch.posts.map(x=>Math.abs(x-mid)))+.72:2*radius
  m.box(q(mid,hood*.5),bottom,lintel,.847,hood,ink,T.ashlar,u,true)
  const sign=Math.min(lintel-.051,3.186)
  if(f.tags.name)tile.label(q(mid,hood+.019),u,bottom+.145,sign,.541,f.tags.name,ink,flip,{ink:0xffedc3,rtl:true})
  for(const b of [bottom+.041,bottom+.738])n.panel(q(mid,hood+.027),u,b,lintel,.063,gold,T.brass)
  m.box(q(mid,d*.5),crest,width+.149,.219,d+.112,trim,T.azulejo,u,true)
  n.panel(q(mid,d+.063),u,crest+.043,width,.121,gold,T.fret,Math.ceil(width/.262),1)
  for(let i=-2;i<=2;i++){
    const x=mid+i*width*.205
    m.box(q(x,d-.094),crest+.214,width*.119,.267+(i===0?.209:0),.313,stone,T.ashlar,u)
  }
  return {group,span:radius+leg*.51}
}

export function mosqueWall(tile,f,site,w,name,door){
  const {q,u,y,top,dy,levels,len,cols,front,mid,dw,windows}=w
  const style=site.model.mosque,{trim,stone,earth,square}=style
  if(front&&door)door.venueLeaf=square?'square-minaret':'friday'
  let porch
  if(front&&site.porch){
    // These posts already block movement on the small, traditional
    // drum sites. Preserve their exact positions and collision radii.
    const p=civicPorch({...w,church:true})
    if(p.posts.length)porch=p
    for(const x of p.posts)porchColumn(tile,q(x,p.depth),u,y,p.h,p.r,stone)
  }
  const {gap}=facadeSpace(f,w,tile.blocks,1.724)
  if(gap<.347)return
  const m=tile.base,n=tile.near,step=len/cols
  const depth=Math.min(gap-.097,front?1.488:.614)
  const d=Math.min(depth,front?.813:.346)
  const {group=[],span=0}=front&&portal(tile,f,w,style,depth,porch)||{}
  const central=x=>Math.abs(x-mid)<span+.138
  for(const o of windows)if(!group.includes(o))archway(tile,w,o,style,d)
  for(let i=0;i<=cols;i++){
    const edge=i===0||i===cols
    const x=edge?i?len-.113:.113:i*step
    if(front&&(central(x)||Math.abs(x-mid)<dw*.5+.183))continue
    const b=y+2.579,tone=square?earth:stone,foot=Math.min(.241,d)
    m.box(q(x,foot/2),y+.012,.221,b-y,foot,tone,T.ashlar,u)
    m.box(q(x,d/2),b,.221,top-b,d,tone,T.ashlar,u)
    n.panel(q(x,foot+.013),u,y+.095,.157,2.453,trim,T.azulejo,1,14)
    n.panel(q(x,d+.013),u,b+.032,.144,top-b-.126,trim,T.screen,1,13)
  }
  const strips=span?[[0,mid-span],[mid+span,len]]:[[0,len]]
  for(const [start,end] of strips){
    const width=end-start,x=(end+start)*.5
    for(let i=1;i<=levels;i++){
      const z=d+.025,h=y+i*dy-.116
      m.panel(q(x,z),u,h,width,.212,trim,T.azulejo,width/.621,.721)
      n.flat(q(x,z*.5),u,h,width,z,scale(stone,.716),T.ashlar)
    }
    m.box(q(x,.104),top,width,.302,.204,stone,T.ashlar,u)
    m.panel(q(x,.219),u,top+.044,width,.186,trim,T.fret,Math.ceil(width/.293),1)
  }
  for(let i=0;i<cols;i++){
    const x=(i+.5)*step
    for(const sign of sides){
      const c=x+sign*step*.25,h=square?.466:.293
      if(span&&Math.abs(c-mid)<span+.338)continue
      m.panel(q(c,.206),u,top+.298,.498,h,stone,T.ashlar)
      n.flat(q(c,.104),u,top+.298+h,.498,.204,stone,T.ashlar)
      for(const side of sides){
        const a=c+side*.249
        n.wall(q(a,.003),q(a,.206),top+.298,h,stone,T.ashlar)
      }
    }
  }
}
