import {add,at,normal,scale,TAU} from './geo.js'
import {T} from './surfaces.js'

// The ring apertures are fixed panels over solid masonry. Dress both
// faces in the entrance hall. A backing and an inset leaf distinguish
// these from the breakable windows in the outer walls.
function leaf(tile,s,{q,u},{x,w,h,base,level,k},side){
  const n=tile.near,m=tile.base
  const outside=side===1
  const back=outside?.071:-.046,face=outside?.087:-.059
  const wood=s.wood
  const tint=s.work?0x799193:outside&&(s.seed+k+level)%3?0x726962:0xc6b999
  const rail=(dx,b,a,height,c=wood,t=T.woodwork,z=face,uw=1,vh=1)=>
    n.panel(q(x+dx,z),u,base+b,a,height,c,t,uw,vh)
  m.panel(q(x,back),u,base,w,h,tint,T.frosted)
  const transom=h*(s.work?.749:s.stone?.734:.701)
  const toe=s.work?.058:s.stone?.203:.278
  for(const sign of [-1,1])rail(sign*(w*.5-.044),-.02,.098,h+.049)
  rail(0,0,w,toe,s.shade,T.wood)
  rail(0,transom,w,.067)
  rail(0,h-.047,w,.053)
  rail(0,toe,.046,transom-toe)
  if(s.work){
    rail(0,h*.354,w,.032)
    rail(0,transom+.067,.036,h-transom-.108)
    return
  }
  const trim=scale(wood,1.331),relief=face+side*.008
  for(const sign of [-1,1]){
    rail(sign*w*.249,.048,w*.344,toe-.102,trim,T.woodwork,relief)
    rail(sign*w*.23,toe,.027,transom-toe)
  }
  rail(0,transom+.067,w-.176,h-transom-.114,wood,s.stone?T.fret:T.screen,face,4,1)
  if(!s.stone)rail(0,toe+.043,w-.176,.197,wood,T.fret,relief,6,1)
}

// Carry the head through to the entrance room. The 1.64 m opening and
// the existing underside of the lintel remain completely clear.
function gate(tile,s,{q,u,y},x){
  const m=tile.base,n=tile.near
  const casing=s.stone||s.work?s.trim:s.wood
  const skin=s.stone?T.ashlar:s.work?T.wallTile:T.woodwork
  for(const sign of [-1,1]){
    const jamb=x+sign*.904
    m.box(q(jamb,0),y+.006,.161,2.535,.253,casing,skin,u)
    n.box(q(jamb,0),y+.013,.167,.303,.282,s.edge,T.slab,u)
    n.box(q(jamb,0),y+2.317,.166,.116,.302,s.trim,T.slab,u,true)
    for(const side of [-1,1]){
      n.panel(q(jamb,side*.136),u,y+.359,.103,1.927,s.wood,T.wood)
      n.panel(q(jamb,side*.141),u,y+.432,.021,1.763,s.trim,T.brass)
    }
  }
  m.box(q(x,0),y+2.44,2.04,.206,.295,s.wood,T.wood,u,true)
  m.box(q(x,0),y+2.646,2.227,.117,.378,casing,skin,u,true)
  for(const side of [-1,1]){
    n.panel(q(x,side*.153),u,y+2.478,1.907,.13,s.trim,s.work?T.slab:T.fret,9,1)
    if(s.work)continue
    for(const sign of [-1,1]){
      const p=q(x+sign*.62,side*.17)
      n.box(p,y+2.533,.089,.084,.101,s.shade,T.wood,u,true)
      n.panel(q(x+sign*.62,side*.227),u,y+2.552,.05,.048,s.trim,T.brass)
    }
  }
  if(s.stone||s.work)return
  // A pair of lamp shades hang from the projecting bracket ends.
  for(const dir of [-1,1]){
    const xx=x+dir*.962,pt=q(xx,.418)
    n.box(q(xx,.268),y+2.67,.099,.109,.569,s.wood,T.wood,u,true)
    n.pole(pt,y+2.553,.121,.023,s.shade,T.metal,5)
    n.pole(pt,y+2.483,.07,.123,s.wood,T.wood,6,.044)
    n.pole(pt,y+2.212,.271,.096,s.river?0xe6a452:0xbc391e,T.cloth,6,.121)
    n.pole(pt,y+2.18,.037,.108,s.shade,T.woodwork,6)
    n.pole(pt,y+2.095,.09,.014,0x962912,T.cloth,4)
  }
}

export function courtWall(tile,s,w){
  const m=tile.base,n=tile.near
  const {q,u,len,y,dy,levels,top,windows,passage}=w
  for(const cut of windows){
    leaf(tile,s,w,cut,1)
    if(passage&&!cut.level)leaf(tile,s,w,cut,-1)
  }
  const opening=len*.5+(s.offset||0)
  if(passage)gate(tile,s,w,opening)
  const edges=passage?[[0,opening-.986],[opening+.986,len]]:[[0,len]]
  for(const [left,right] of edges){
    const size=right-left,mid=(left+right)*.5
    m.panel(q(mid,.094),u,y+.016,size,.52,s.edge,s.work?T.wallTile:T.ashlar,size/2,.23)
    n.box(q(mid,.078),y+.532,size,.081,.142,s.trim,T.slab,u,true)
  }
  for(const x of [.095,len-.095]){
    m.box(q(x,.107),y+.023,.169,top-y-.125,.127,s.work?s.trim:s.wood,s.work?T.plaster:T.wood,u)
    n.box(q(x,.125),y+.017,.182,.452,.151,s.edge,T.slab,u)
  }
  for(let i=1;i<=levels;i++){
    const h=y+dy*i
    const cap=s.work?s.edge:s.wood
    m.box(q(len*.5,.133),h-.327,len,.172,.248,cap,s.work?T.slab:T.wood,u,true)
    n.panel(q(len*.5,.265),u,h-.298,len,.031,s.trim,T.woodwork)
    if(!s.work&&i<levels){
      n.panel(q(len*.5,.087),u,h+.134,len,.212,s.shade,T.fret,Math.round(len/.254),1)
    }
  }
}

// Match the generic plant centres and obstacle radii exactly. Bent
// stems and clipped groups of leaves fit over each existing stone pot.
export function courtPot(tile,s,p,y,k,u){
  const n=tile.near,glaze=s.river?0x406974:s.work?0x984b34:0x4c655e
  const pot=(a,b,r,t,c,skin=T.ceramic)=>n.pole(p,y+.015+a*k,b*k,r*k,c,skin,8,t*k)
  pot(0,.094,.22,.22,s.edge,T.slab)
  pot(.094,.257,.197,.318,glaze)
  pot(.351,.066,.335,.334,s.trim,T.porcelain)
  pot(.417,.013,.286,.286,0x594634,T.gravel)
  const v=normal(u),phase=(s.seed+Math.round(k*68))%7
  const hand=phase%2?-1:1,flower=!s.work&&phase<3
  const pt=(x,h,z=0)=>at(add(add(p,u,hand*x*k),v,z*k),y+.015+h*k)
  const trunk=0x58432f
  n.beam(pt(0,.417),pt(-.099,.853),k*.055,trunk,T.bark,5,k*.038)
  n.beam(pt(-.099,.853),pt(.021,1.152),k*.041,trunk,T.bark,5,k*.027)
  // Solid clipped pads carry smaller cut-out sprays. The leaf texture
  // on its own disappears when seen edge-on from the entrance.
  const shoots=[[.181,.747,-.086,.233],[-.195,.921,.068,.245],[.031,1.097,.006,.293]]
  for(let j=0;j<3;j++){
    const [x,h,z,r]=shoots[j],c=flower?0x627432:s.work?0x527039:0x45633e
    const tip=(dx,dy,dz)=>pt(x+dx*r,h+dy*r,z+dz*r*.88)
    const crown=tip(.098,.802,-.041),low=tip(0,-.149,0)
    const bend=j===2?pt(-.05,.975):pt(-.062,.702)
    n.beam(bend,tip(0,.132,0),.023*k,trunk,T.bark,5)
    const edge=(i,upper)=>{
      const angle=TAU*i/7+phase
      const radius=upper?.708+.127*Math.sin(angle*3):.947+.103*Math.cos(angle*2)
      return tip(radius*Math.cos(angle),upper?.591+.066*Math.sin(angle*2):.092,radius*Math.sin(angle))
    }
    for(let i=0;i<7;i++){
      const a=edge(i,false),b=edge(i+1,false),d=edge(i,true),e=edge(i+1,true)
      n.tri(low,b,a,scale(c,.683),T.hedge)
      n.quad(a,b,e,d,c,T.hedge,.38,.324)
      n.tri(crown,d,e,scale(c,1.172),T.hedge)
      if(i%2)continue
      const angle=TAU*(i+.5)/7+phase
      const leaf=(l,k,d)=>tip(d*Math.cos(angle)-l*Math.sin(angle),k,d*Math.sin(angle)+l*Math.cos(angle))
      n.quad(leaf(-.52,.078,.793),leaf(.52,.078,.793),leaf(.491,.565,1.096),leaf(-.491,.565,1.096),scale(c,1.37),T.leaf)
      if(flower){
        const petals=j===1?0xc75250:0xe29686
        n.tri(leaf(0,.484,.771),leaf(-.181,.763,.918),leaf(.223,.723,.914),petals,T.cloth)
        n.tri(leaf(0,.484,.771),leaf(-.143,.776,.691),leaf(.19,.876,.845),scale(petals,1.163),T.cloth)
      }
    }
  }
}

export function courtPaving(tile,s,{q,u,w,h,width,depth,center,y}){
  const m=tile.base,n=tile.near
  const stone=s.work?0xb4b09d:s.river?0xa8aca2:0xbab09f
  const ink=scale(s.edge,.701),tex=s.work?T.precast:T.ashlar
  m.box(center,y-.155,w,.156,h,s.edge,tex,u)
  n.flat(center,u,y+.013,w-.297,h-.297,stone,tex,w/2.26,h/2.26)
  // The two courses border the drainage run. Continue a pale approach
  // between the pots up to the threshold, centred on the passage itself.
  for(const sign of [-1,1]){
    n.flat(q(sign*width*.5,0),u,y+.018,.138,depth+.138,ink,T.slab)
    n.flat(q(0,sign*depth*.5),u,y+.018,width-.138,.138,ink,T.slab)
    n.flat(q(sign*(width*.5+.119),0),u,y+.018,.04,depth+.278,s.edge,T.slab)
    n.flat(q(0,sign*(depth*.5+.119)),u,y+.018,width+.197,.04,s.edge,T.slab)
  }
  const r=Math.min(.923,width*.261,depth*.274),count=s.work?4:8
  const ring=(factor,k)=>q(Math.sin((k+.5)*2*Math.PI/count)*r*factor,Math.cos((k+.5)*2*Math.PI/count)*r*factor)
  for(const [z,d,c] of [[.02,1,ink],[.023,.872,stone],[.026,.751,s.edge],[.029,.572,stone]]){
    n.poly(Array.from({length:count},(_,i)=>ring(d,i)),y+z,c,T.slab,[],1,u)
  }
  for(let i=0;i<count;i++){
    n.tri(at(ring(.186,i-.487),y+.032),at(ring(.186,i+.487),y+.032),at(ring(.537,i),y+.032),ink,T.slab)
  }
  const half=Math.min(width*.217,.737),start=r*Math.cos(Math.PI/count),end=h*.5-.041
  // The passage wall runs opposite the paving axis. A shifted gate
  // gets a lateral landing between the last pair of pots and the wall.
  const offset=-(s.offset||0),turn=offset?.662:0
  const rows=Math.max(1,Math.round((end-start-turn)/.552)),step=(end-start-turn)/rows
  for(let i=0;i<rows;i++){
    n.flat(q(0,start+(i+.5)*step),u,y+.022,half*2,step-.023,i%2?0xc7beab:0xc3baa9,T.slab)
  }
  if(offset){
    const length=Math.abs(offset)+2*half,count=Math.ceil(length/.84),span=length/count
    for(let i=0;i<count;i++){
      const x=Math.min(0,offset)-half+(i+.5)*span
      n.flat(q(x,end-turn*.5),u,y+.022,span-.018,turn-.023,i%2?0xc7beab:0xc3baa9,T.slab)
    }
  }
}
