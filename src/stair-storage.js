import {lettering} from './interior-art.js'
import {add,normal,random,roll,scale} from './geo.js'
import {T} from './mesh.js'
import {flightList,onStair} from './stair-frame.js'
import {books,fittingFrame,vessel} from './fitting-tools.js'
import {caseUse,returnShelves} from './stair-casework.js'

// Store fronts live within the reserved stair footprint. A closed return
// faces the approach to the stair. The chest beneath a wooden flight is
// reached from the side, only if the completed floor has an open aisle.
export function returnFaces(s){
  const {half:w,run:r,length:l,turn:b,gap=0}=s
  const panel=(x,z,u,width)=>({p:onStair(s,x,z),u,w:width})
  if(s.kind==='wind')return []
  if(s.kind==='elbow')return [panel(r+b/2,-w,s.u.map(x=>-x),b)]
  if(s.kind==='straight')return [panel(l,0,s.v.map(x=>-x),2*w)]
  if(s.kind==='fork')return [-1,1].map(k=>panel(0,k*(w+s.split)/2,s.v,w-s.split))
  return [panel(0,-(w+gap)/2,s.v,w-gap)]
}

function drawers(s){
  const f=flightList(s)[0],a=f.run/f.steps,h=f.rise/f.steps
  const banks=[]
  for(let i=1;i<f.steps;i+=2){
    const w=Math.min(2,f.steps-i)*a,height=(i+1)*h-.221
    if(height<.112)continue
    const p=onStair(f,i*a+w/2,f.half)
    const n=Math.max(1,Math.floor(height/.248))
    banks.push({p,u:f.u,w,height,n})
  }
  return banks
}

export function stairStorage(tile,room,grid){
  room.stairStore=null
  const s=room.stairs
  if(!s||s.bay||room.level||!grid||!room.zones||s.kind==='wind')return
  const chest=s.design.chest
  const home=s.design.frame==='timber'&&!s.design.wayfinding
  if(home&&!chest&&(s.design.open||!['well','dogleg'].includes(s.kind)||s.half-(s.gap||0)<1.128||s.rise<3.04))return
  const mode=home?'console':caseUse(s.design)
  if(!chest&&!['medical','console','locker','shelves','stores'].includes(mode))return
  const banks=chest?drawers(s):returnFaces(s)
  for(let i=banks.length-1;i>=0;i--){
    const f=banks[i]
    if(chest&&(f.height<.478||f.height>1.614||f.w<.356))continue
    const h=mode==='console'?.694:chest?.065+f.height*(1-.5/f.n):1.158
    const p=add(f.p,normal(f.u),mode==='medical'?.169:.109)
    const control={p,u:f.u,w:Math.min(f.w,.57),d:.054}
    const stand=grid.approach(control)
    if(!stand)continue
    const id=room.id+'/stair/'+(chest?'drawers':mode)
    const stock=room.stockKeys.push(id)-1
    room.stairStore={...control,id,stock,index:i,stand}
    const [kind,name,fit]=chest?['clothes','Stair drawers','wardrobe']:{
      console:['bag','Hall drawer','cabinet'],medical:['medical','Landing first aid','locker'],shelves:['library','Stair bookshelves','bookcase'],
      stores:['bag','Landing delivery boxes','trunk'],locker:['bag','Landing locker','locker']
    }[mode]
    tile.loot(id,p,room.y+h,kind,name,room.id,{place:mode==='medical'?'medical':'home',fitting:fit})
    break
  }
}

export function stairChest(m,s,y,c,storage,state){
  const u=s.u,w=s.half
  const f=flightList(s)[0],a=f.run/f.steps,h=f.rise/f.steps
  const side=f.half*2,r=random(s.design.seed)
  for(let i=0;i<f.steps;i++){
    const height=(i+1)*h-.073
    if(height<=.005)continue
    // Leave a proper rebate behind the vertical face of the step.
    // The drawer back and shelf lip used to occupy the same plane.
    m.box(onStair(s,a*(i+.5),w-side/2-.135),y,a-.028,height,side-.312,c.dark,T.banister,u)
    const rim=i%2?h+.16:.16
    m.box(onStair(s,a*(i+.5),w-.156),y+Math.max(0,height-rim),a-.024,Math.min(height,rim),.292,c.dark,T.banister,u)
  }
  for(const [index,d] of drawers(s).entries()){
    const g=fittingFrame(m,d,y),{box,face,rod,disc}=g
    const width=d.w-.094,delta=d.height/d.n
    const open=d.height>1.62||d.height>.914&&index!==storage?.index&&r()<.5
    const rows=open?Math.max(1,Math.floor(1.04/delta)):d.n
    const base=.061+rows*delta
    box(0,-.032,.019,width+.025,base-.025,.086,c.dark,T.wood)
    for(const side of [-1,1])box(side*(d.w-.058)/2,-.127,0,.029,d.height+.094,.29,c.dark,T.wood)
    if(open){
      const span=d.height+.077-base
      const sections=Math.max(1,Math.floor(span/.395))
      for(let j=0;j<sections;j++){
        const b=base+j*span/sections,height=span/sections
        box(0,-.126,b,width+.025,.029,.301,c.oak,T.wood,0,true)
        if(m.coarse||width<.29||height<.199)continue
        const kind=r()
        if(kind<.34&&height>.346)vessel(g,-.032,-.1,b+.029,Math.min(.304,height-.076),.095,c.accent)
        else if(kind<.76)books(g,0,-.113,b+.029,width-.044,Math.min(.26,height-.054),r)
        else{
          box(0,-.101,b+.029,width-.03,height*.61,.201,0xbc9a69,T.knit)
          face(0,.002,b+height*.46,.105,.029,c.dark)
        }
      }
    }
    for(let j=0;j<rows;j++){
      const b=.061+j*delta,at=b+delta/2
      const stocked=index===storage?.index&&j===d.n-1
      const z=stocked&&state===1?.131:stocked&&state===2?.088:.041
      const hue=scale(c.oak,.72+.32*roll(s.design.seed,991+17*index+j))
      box(0,(z+.011)/2,b,width,delta-.012,z-.011,hue,T.wood)
      if(m.coarse)continue
      face(0,z+.002,b+.027,width-.049,delta-.064,scale(hue,1.13),T.wood)
      const u=Math.min(.077,width*.283)
      for(const k of [-u,u]){
        disc(k,z+.005,at,.029,c.metal,T.metal,7)
        rod(k,z+.004,at,k,z+.036,at-.026,.008,c.edge,T.metal,5)
      }
      rod(-u,z+.036,at-.026,u,z+.036,at-.026,.009,c.metal,T.metal,6)
      if(width>.35)for(const k of [-1,1])face(k*(width/2-.027),z+.004,b+.005,.039,.045,c.metal,T.metal)
    }
  }
}

// Paper and ink share the existing stair batch. Use the board's narrow
// dimension for the illustrations so a broad landing keeps round eyes.
function notices(g,width,seed){
  const {m,face,disc,q,pt,u,y}=g,r=random(seed)
  const side=r()<.5?1:-1,w=Math.min(.354,(width-.095)*.48)
  if(w<.086)return
  const x=side*w*.54,b=1.05+r()*.107,a=1.116+r()*.078
  const ink=0x22202a,cream=0xffedc2
  const navy=r.pick([0x193959,0x214941,0x532044]),sun=r.pick([0xffb735,0xff8341])
  const size=Math.min(w,.304),h=size*.229
  const lost=r()>.42,show=r.pick(['GIG','JAZZ','LIVE'])
  // A cat with a row of tear-off tabs. Leave a few already taken.
  face(x,.058,b,w,.453,cream)
  face(x,.060,b+.343,w,.11,lost?0xb13d27:0x236053)
  const cy=b+.213
  disc(x,.061,cy,size*.273,ink,T.solid,10)
  for(const k of [-1,1]){
    const ear=(dx,dy)=>pt(x+k*dx*size,.062,cy+dy*size)
    const tip=ear(.253,.393),inner=ear(.04,.142),outer=ear(.27,.052)
    m.tri(k>0?inner:outer,k>0?outer:inner,tip,ink)
    disc(x+k*size*.108,.064,cy,size*.038,sun,T.solid,7)
  }
  const tabs=[-3,-2,0,1,2]
  for(const i of tabs)face(x+w*i/7,.058,b-.047,w*.125,.047,cream)
  // A gig poster with a pair of beamed notes against the evening sun.
  face(-x,.058,a-.057,w*.94,.445,navy)
  const gy=a+.161
  disc(-x,.06,gy,size*.375,sun,T.solid,14)
  for(const k of [-1,1]){
    const dx=-x+k*.164*size,dy=gy+size*(-.139+k*.042)
    disc(dx-.058*size,.062,dy,.086*size,ink,T.solid,8)
    face(dx,.063,dy,size*.055,size*(.362-k*.042),ink)
  }
  face(-x,.063,gy+.167*size,size*.376,size*.061,ink)
  for(const [cx,top] of [[x,b+.453],[-x,a+.388]])disc(cx,.067,top-.014,.009,0xb99d64,T.metal,6)
  if(m.lightDetail)return
  lettering(m,q(x,.064),u,y+b+.362,w*.78,h,lost?'LOST':'FOUND')
  lettering(m,q(-x,.064),u,y+a+.284,w*.73,h,show)
  lettering(m,q(-x,.064),u,y+a-.034,w*.48,.047,r.pick(['7PM','8PM','9PM']))
  m.tri(pt(x,.065,cy-.038),pt(x+.015,.065,cy-.021),pt(x-.015,.065,cy-.021),cream)
  for(const k of [-1,1]){
    face(x+k*size*.108,.066,cy-.007,size*.018,.014,ink)
    face(x+k*size*.288,.064,cy-.036,size*.164,.006,ink)
  }
  for(const i of tabs)face(x+w*i/7,.061,b-.037,w*.027,.061,ink)
  for(const dy of [0,.021])face(x,.062,b+.049+dy,w*(dy?.72:.51),.009,ink)
}

// Ordinary public stairs have a wall beneath the descending headroom.
// A clinic can put a shallow first-aid box on it. Keep the height of
// the handle independent of storey height, with no full-height wardrobe.
export function serviceFront(m,f,y,h,c,d,selected,state){
  const mode=caseUse(d)
  if(mode==='alcove'||mode==='shelves'||mode==='stores')
    return returnShelves(m,f,y,h,c,d,mode,selected?state:0)
  const g=fittingFrame(m,f,y),{box,face,rod,disc}=g
  const w=f.w,metal=mode==='locker'
  const paint=d.clinic?0xd5dfdb:c.under
  box(0,-.063,0,w+.083,h,.143,paint,d.clinic?T.wallTile:T.limewash)
  box(0,.012,0,w+.071,.103,.045,d.clinic?c.accent:c.metal,T.solid)
  if(!metal&&!d.clinic){
    if(!d.wayfinding)return
    // Notice board in a shared hallway. Paper cuttings vary per house.
    const width=w*.742
    box(0,.019,.964,width,.723,.066,c.handle,T.banister)
    face(0,.054,.993,width-.058,.663,0x976b4a,T.cloth)
    if(!m.coarse)notices(g,width,d.seed)
    return
  }
  const width=Math.min(metal?.775:.516,w-.193),b=metal?.138:.927,H=metal?1.682:.642
  const shell=d.clinic?0xe9efea:scale(c.accent,1.38)
  const depth=selected&&state?.163:.119
  box(0,.057,b,width,H,.108,c.metal,T.metal,0,true)
  box(0,(.089+depth)/2,b+.013,width-.024,H-.026,depth-.089,shell,T.enamel,0,true)
  if(d.clinic){
    for(const k of [.628,.72])box(0,.018,k,w+.065,.047,.057,c.accent,T.enamel)
    face(0,depth+.003,b+.104,.328,.352,0x256353)
    face(0,depth+.006,b+.141,.093,.276,0xf8faf2)
    face(0,depth+.007,b+.233,.266,.094,0xf8faf2)
  }
  if(m.coarse)return
  if(metal)for(const s of [-1,1])for(const off of [.161,H-.242]){
    for(let j=0;j<4;j++)face(s*width*.17,depth+.002,b+off+j*.032,width*.211,.014,c.metal)
  }
  const x=width*.392
  for(const side of [-1,1]){
    rod(x,depth,1.142+side*.068,x,depth+.028,1.142+side*.068,.008,c.metal,T.metal,6)
    box(-x,depth-.009,b+H*.5+side*H*.323,.036,.051,.024,c.edge,T.metal)
  }
  rod(x,depth+.028,1.068,x,depth+.028,1.219,.011,c.metal,T.metal,7)
  disc(x,depth+.006,1.278,.014,c.metal,T.metal,8)
}
