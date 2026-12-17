import {add,random,scale} from './geo.js'
import {T} from './mesh.js'
import {books,potPlant,vessel,fittingFrame} from './fitting-tools.js'

export function caseUse(d){
  if(d.clinic)return 'medical'
  const r=random(d.seed)
  if(d.glazed&&r()<.55)return 'alcove'
  if(d.frame==='steel'&&d.wayfinding&&r()<.37)return r()<.64?'locker':'stores'
  if(d.frame==='timber'&&!d.chest&&r()<.22)return 'shelves'
  return 'wall'
}

// A deep reveal with a built vault. The front face spans the masonry
// above the arch, with separate radial blocks and a proud keystone.
export function arcade(g,x,z,spring,radius,height,thickness,c,glazed=false){
  const {m,pt}=g,n=m.coarse?6:15
  const outer=radius+thickness,back=z-.181
  for(let i=0;i<n;i++){
    const at=(k,r,off=z)=>{
      const angle=Math.PI*k/n
      return pt(x+r*Math.cos(angle),off,spring+r*Math.sin(angle))
    }
    const a=at(i,radius),b=at(i+1,radius)
    const A=at(i,outer),B=at(i+1,outer)
    const material=glazed?T.riserTile:T.slab
    m.quad(a,b,at(i+1,radius,back),at(i,radius,back),scale(c.pale,.67),T.slab,.12,.18)
    m.quad(A,B,[B[0],height+g.y,B[2]],[A[0],height+g.y,A[2]],c.pale,T.limewash,.147,height-spring)
    const joint=m.n,tone=i%2?c.pale:scale(c.pale,.84)
    m.quad(a,A,B,b,glazed?c.accent:tone,material)
    if(!m.coarse){
      const key=i===Math.floor(n/2),r=key?outer+.047:outer
      const near=z+(key?.044:.013)
      m.quad(at(i+.025,radius,near),at(i+.025,r,near),at(i+.975,r,near),at(i+.975,radius,near),
        glazed?c.accent:tone,material)
      m.quad(a,b,at(i+1,radius,near),at(i,radius,near),tone,T.slab)
    }
    m.stairMark?.(joint,'voussoir')
  }
}

// A pair of blind arches built into the return supports. The springing,
// sill, and imposts are on the same datum at opposite sides of the hall.
// Only the lip of the shelf stands proud of the collision plane.
export function stoneRecess(m,s,f,p,y,top,c){
  const g=fittingFrame(m,{p,u:f.v.map(v=>-v)},y),{box,face,pole}=g
  const start=m.n,w=f.half*2,glazed=s.design.glazed
  const radius=Math.min(w*.268,.397),ring=.092,edge=radius+ring
  const spring=top-radius-ring-.143,sill=.786
  const stone=glazed?c.pale:scale(c.tread,1.105),ink=scale(c.tread,.697)
  const back=glazed?c.accent:scale(c.under,.611),skin=glazed?T.riserTile:T.limewash
  // Behind the recess the remaining wall carries the raking slab.
  box(0,-.274,0,w,top,.127,c.under,T.limewash)
  box(0,-.121,0,w,sill-.047,.281,c.under,T.limewash)
  box(0,-.069,sill-.052,w,.052,.317,stone,T.slab,0,true)
  box(0,-.04,0,w,.117,.204,stone,T.slab)
  box(0,.02,.121,w,.027,.061,ink,T.slab)
  face(0,-.207,sill,radius*2+.04,top-sill,back,skin,0,5,7)
  for(const side of [-1,1]){
    const center=side*(radius+ring*.5),width=w*.5-edge
    box(side*(edge+width*.5),-.114,sill,width,top-sill,.269,c.under,T.limewash)
    box(center,-.115,sill,ring,spring-sill,.309,stone,T.slab)
    // Shallow pilaster with a stepped base and projecting impost.
    const shaft=m.n
    box(center,.021,.126,ring+.009,spring-.136,.081,stone,T.slab)
    box(center,.029,.107,ring+.047,.094,.116,stone,T.slab)
    m.stairMark?.(shaft,'pilaster')
    const head=m.n
    box(center,.046,spring-.075,ring+.048,.075,.101,stone,T.slab,0,true)
    m.stairMark?.(head,'impost')
    if(!m.coarse){
      box(center,.061,spring-.107,ring+.027,.031,.059,ink,T.slab)
      box(center,.036,.199,ring+.023,.034,.091,ink,T.slab)
      box(center,.062,.254,.014,spring-.392,.005,ink,T.slab)
    }
  }
  arcade(g,0,.035,spring,radius,top,ring,c,glazed)
  box(0,.042,top-.129,w,.078,.083,stone,T.slab,0,true)
  box(0,.029,top-.054,w,.093,.092,ink,T.slab)
  m.stairMark?.(start,'niche','spandrelWall')
  if(m.coarse)return
  face(0,.025,.22,radius*1.65,sill-.532,ink,T.slab)
  face(0,.027,.244,radius*1.65-.058,sill-.579,stone,T.slab)
  // Antique, glazed or plain display vessels share the centre line.
  const z=-.04,finish=glazed?T.porcelain:T.clay
  const clay=glazed?0xf8edcf:scale(c.accent,.775)
  const brass=glazed?c.accent:0xc69757,h=Math.min(.648,spring-sill-.119)
  box(0,z,sill,.31,.061,.237,ink,T.slab)
  const foot=sill+.06
  const curve=[[0,.118],[.043,.114],[.075,.071],[.169,.048],[.206,.076],[.264,.106],
    [.352,.138],[.555,.156],[.639,.139],[.731,.083],[.833,.068],[.929,.104],[1,.112]]
  for(let i=1;i<curve.length;i++){
    const [a,r]=curve[i-1],[b,t]=curve[i]
    const band=i===1||i===4||i===12
    pole(0,z,foot+h*a,h*(b-a),r,band?brass:clay,band?T.brass:finish,14,t,i===12)
  }
  pole(0,z,foot+h,.003,.098,scale(clay,.24),T.solid,14)
  for(const k of [-1,1]){
    const nodes=[[.082,.849],[.137,.885],[.178,.824],[.172,.711],[.13,.597]]
    for(let i=1;i<nodes.length;i++){
      const [a,b]=nodes[i-1],[A,B]=nodes[i]
      g.rod(k*a,z,foot+h*b,k*A,z,foot+h*B,.015,brass,T.brass,7)
    }
  }
}

function alcove(g,w,h,c,d,r){
  const {m,face,box}=g
  const spring=Math.min(1.736,h-w*.43-.309),radius=w*.378,k=.081,limit=radius+k
  const shelf=.898
  box(0,-.241,.018,w+.113,h-.044,.128,c.pale,T.limewash)
  box(0,-.061,0,w+.104,shelf,.247,c.pale,T.limewash)
  face(0,.065,.12,w,shelf-.182,c.accent,d.glazed?T.riserTile:T.wallTile,0,
    d.glazed?Math.round(w/.16):w,d.glazed?4:shelf)
  const a=w/2+.052
  for(const side of [-1,1]){
    box(side*(a+limit)/2,-.064,shelf,a-limit,h-shelf,.248,c.pale,T.limewash)
    box(side*(radius+k*.5),-.064,shelf,k,spring-shelf,.262,c.pale,T.slab)
    box(side*(radius+k*.5),-.051,spring-.06,k+.067,.071,.292,c.pale,T.slab,0,true)
  }
  arcade(g,0,.059,spring,radius,h,k,c,d.glazed)
  box(0,-.027,shelf-.043,w+.122,.065,.313,c.dark,T.wood,0,true)
  if(m.coarse)return
  face(0,-.172,shelf+.022,2*limit,spring+limit-shelf,c.accent,T.limewash)
  const floor=shelf+.022
  vessel(g,-w*.18,-.046,floor,.441,.094,0xc28847,T.clay)
  vessel(g,-w*.041,-.017,floor,.236,.063,0xeee0b8)
  potPlant(g,w*.17,-.048,floor,.767,r,true)
  box(0,-.069,spring+radius-.087,.166,.045,.123,c.dark,T.wood,0,true)
  box(0,-.049,spring+radius-.091,.127,.024,.115,0xffcf83,T.light,0,true)
}

export function returnShelves(m,f,y,h,c,d,mode,state){
  const g=fittingFrame(m,f,y),{box,face}=g,w=f.w-.14,r=random(d.seed)
  if(mode==='alcove')return alcove(g,w,h,c,d,r)
  const supplies=mode==='stores',iron=supplies||c.steel
  const edge=iron?c.metal:c.dark,skin=iron?T.metal:T.wood
  const top=Math.min(2.08,h-.381)
  box(0,-.259,.017,w+.105,h-.03,.066,edge,skin)
  for(const sign of [-1,1])box(sign*(w/2+.017),-.083,0,.057,h,.298,edge,skin)
  box(0,-.089,top,w+.07,h-top,.282,edge,skin,0,true)
  const tiers=4,space=(top-.107)/tiers
  for(let i=0;i<=tiers;i++)box(0,-.077,.064+space*i,w,.042,.309,iron?c.metal:c.oak,skin,0,true)
  if(m.coarse)return
  for(let j=0;j<tiers;j++){
    const b=.106+j*space,room=space-.045
    if(supplies){
      const n=j===2?3:2
      for(let i=0;i<n;i++){
        if(j===2&&(state===2||state===1&&i===1))continue
        const x=w*((i+.5)/n-.5),width=w/n-.036,height=room*r(.51,.946)
        const tone=r.pick([0xa27143,0xba8752,0x9f8058,0x56716a])
        box(x,-.07,b,width,height,.267,tone,T.paper)
        face(x,.065,b+height*.44,width,.031,scale(tone,.75))
        face(x,.067,b,width*.18,height,0xcfae71)
        face(x-width*.218,.069,b+.038,width*.27,.072,0xf2e3ba,T.paper)
      }
    }else if(j===2){
      if(state!==2)books(g,-w*.241,-.069,b,w*(state?.25:.413),room*.767,r)
      vessel(g,w*.144,-.085,b,room*.831,.103,c.accent)
      vessel(g,w*.33,-.042,b,room*.61,.066,0xdbc296)
    }else if(j===3){
      potPlant(g,-w*.299,-.074,b,.626,r,true)
      books(g,w*.164,-.091,b,w*.57,room*.838,r)
    }else if(j===0){
      for(const sign of [-1,1]){
        box(sign*w*.25,-.064,b,w*.456,room*.8,.263,0xb08856,T.cloth)
        face(sign*w*.25,.071,b+room*.51,.104,.036,c.dark)
      }
    }else books(g,0,-.054,b,w-.083,room*.796,r)
  }
  box(0,.009,top-.045,w*.89,.012,.041,0xffd497,T.light,0,true)
}

// A plaster finish on the continuous structure behind the cantilever.
// Align the end of each steel socket with a horizontal oak tread. Close
// the reveal back to the existing wall even on an oblique frontage.
function bearingWall(g,s,f,c){
  const {box,m}=g,r=f.run,h=s.rise
  const gap=f.base?(s.kind==='elbow'?s.abut.rear:s.abut.left):s.abut.right
  const depth=Math.max(.214,gap+.036),z=depth*.5-.049
  box(.5*r,z,0,r+.052,h,depth,c.under,T.limewash)
  box(.5*r,z,.008,r+.07,.074,depth+.012,c.metal,T.metal)
  box(.5*r,z,h-.081,r+.07,.081,depth+.012,c.metal,T.metal)
  // Recess the bearing plate behind the plaster line. Exposed steel is
  // visible only at the root of each step and under the shadow gap.
  for(let i=0;i<f.steps;i++){
    const x=(i+.461)*r/f.steps,y=f.base+(i+1)*f.rise/f.steps
    box(x,-.054,y-.116,.221,.12,.022,c.metal,T.metal)
    if(!m.coarse&&s.design.year>=2005&&i%3===1){
      box(x,-.058,y+.072,.129,.042,.019,c.metal,T.metal)
      box(x,-.069,y+.081,.101,.01,.006,0xffdda1,T.light)
    }
  }
  if(gap||m.coarse)return
  const face=z+depth*.5
  const sections=Math.max(2,Math.round(r/.816)),panel=r/sections
  for(let j=0;j<sections;j++){
    const x=(j+.5)*panel
    box(x,face,.089,panel-.014,h-.184,.026,c.enamel,T.limewash)
  }
}

// Sills follow the climb. The solid parts carry the ends of the treads
// and leave a pier at each wall rail bracket. The upper flight is read
// in the other direction, so the two profiles meet at the same landing.
export function sideWall(m,s,f,y,c){
  const origin=add(f.p,f.v,f.half*f.outer),u=f.outer<0?f.u.map(x=>-x):f.u
  const g=fittingFrame(m,{p:origin,u},y),{face,box}=g
  if(s.design.frame==='folded')return bearingWall(g,s,f,c)
  const n=f.run>4.22?4:2,w=f.run/n,d=s.design
  const radius=w*.5-.163,stone=c.solid,coat=stone?T.limewash:T.wood
  const cove=stone?.082:.048
  const edge=stone?c.accent:c.dark,tint=stone?c.pale:scale(c.oak,.868)
  const spring=s.rise-radius-cove-.179
  const depth=stone?.146:.109
  for(let i=0;i<n;i++){
    const x=w*(i+.5)
    const sill=Math.min(s.rise,.205+f.base+f.rise*(f.outer<0?1-i/n:(i+1)/n))
    if(sill>=spring-.14){
      box(x,.028,0,w,s.rise,depth,tint,coat)
      if(!m.coarse){
        face(x,.107,.205,w-.138,s.rise-.41,scale(edge,.83),coat)
        face(x,.112,.255,w-.232,s.rise-.51,tint,coat)
        const count=3
        for(let j=0;j<count;j++){
          const X=x+(j-(count-1)/2)*(w-.28)/count
          box(X,.117,.31,.024,s.rise-.622,.021,edge,coat)
        }
      }
    }else{
      box(x,.024,0,w,sill,depth,tint,coat)
      box(x,.037,sill-.069,w,.069,depth+.085,edge,T.wood)
      if(stone){
        arcade(g,x,.093,spring,radius,s.rise,cove,c,d.glazed)
        for(const k of [-1,1]){
          const inner=x+(radius+cove*.5)*k,border=.163-cove
          box(inner,.013,sill,cove,spring-sill,.169,c.pale,T.slab)
          box(x+(w/2-border/2)*k,.013,sill,border,s.rise-sill,.169,c.pale,T.limewash)
          box(inner,.019,spring-.076,cove+.096,.082,.196,c.pale,T.slab,0,true)
        }
      }else{
        box(x,.031,s.rise-.164,w,.164,.136,c.dark,T.wood,0,true)
        for(const k of [-1,1])box(x+(w/2-.068)*k,.017,sill,.136,s.rise-sill,.131,c.dark,T.wood)
      }
      if(!m.coarse&&d.glazed)face(x,.105,.209,w-.104,Math.min(.863,sill-.327),c.accent,T.riserTile,0,
        Math.max(2,Math.round(w/.19)),Math.max(1,Math.round((sill-.273)/.17)))
    }
  }
  box(f.run/2,.041,0,f.run,.161,depth+.05,edge,T.wood)
  box(f.run/2,.051,s.rise-.147,f.run,.113,depth+.06,edge,T.wood,0,true)
}
