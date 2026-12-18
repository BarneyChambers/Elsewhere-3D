import {clamp,mix} from '../../Elsewhere/src/math.js'
import {hullSection} from './plan.js'
import {ink,tint} from './finish.js'

// Loft the keel, chine, waterline, painted courses and sheer around one
// local centreline. The same moulds can form two separated demi-hulls.
export function sideAt(p,row,side,t){
  const {y,bottom,z,x,cx=0}=row
  const ratio=clamp((z-p.bow)/(p.stern-p.bow))
  const chine=.8-.18*p.v-.18*Math.max(0,1-ratio*3)
  const shape=t<.3?chine*t/.3:mix(chine,1,Math.pow((t-.3)/.7,.67))
  const lift=p.v*.727*(-bottom)
  const h=t<.3?bottom+lift*t/.3:mix(bottom+lift,y,(t-.3)/.7)
  return [cx+side*x*shape,h,z+p.rake*(1-t)*Math.max(0,1-ratio*2.6)**2]
}
function deckSide(row,s){
  return (row.cx||0)+s*row.x
}
// The stem leans aft below the sheer. End each floor plank on that
// inclined surface, a short distance inside the actual outer moulding.
function foot(p,row,s=1){
  const base=row.bottom*(1-p.v*.727)
  const t=.3+.7*(p.floor-base)/(row.y-base)
  const [x,,z]=sideAt(p,row,s,t)
  return [x*.946,p.floor,clamp(z,p.bow+.01,p.stern-.009)]
}
function skin(m,rows,c,multi=false){
  const {p}=m,clinker=p.details.includes('clinker')||p.details.includes('timber')
  const plank=p.details.includes('mahogany')
  const top=plank?c.wood:c.hull
  const finish=plank?'wood':p.details.includes('alloy')?'plate':'paint'
  const courses=[[0,c.bottom],[.3,c.bottom],[.52,top]]
  if(m.near){
    if(clinker||plank)for(let i=1;i<=4;i++)courses.push([.52+.074*i,tint(top,i%2?.87:1.06)])
    else courses.push([.69,top])
    courses.push([.853,c.stripe],[.881,c.variant%2?c.accent:top],[.936,top])
  }else courses.push([.82,c.stripe],[.92,top])
  courses.push([1,c.base])
  for(const side of [-1,1]){
    for(let j=1;j<courses.length;j++){
      const [a,colour]=courses[j-1],[b]=courses[j]
      const band=rows.map(row=>[sideAt(p,row,side,a),sideAt(p,row,side,b)])
      m.grid(band,colour,j<=2?'flat':finish,false,p.length*.65,b-a)
    }
    if(!multi){
      const lip=rows.map(row=>sideAt(p,row,side,1))
      m.grid(rows.map((r,i)=>[lip[i],[r.x*side*.90,r.y-.018,r.z],foot(p,r,side)]),
        tint(c.base,.74),'flat',false,p.length,.5)
      if(m.near){
        const r=p.length<5?.023:.037
        const cap=lip.map(([x,y,z])=>[side*Math.min(Math.abs(x)*.981,p.beam*.5-r),
          y+.008,clamp(z,p.bow+r,p.stern-r)])
        m.tube(cap,r,c.timber?c.wood:c.rub,c.timber?'wood':'flat',7)
        if(m.fine)m.tube(cap.map(([x,y,z])=>[x*.99,y+.029,z]),.012,c.rail,'metal',6)
      }
    }
    if(m.fine){
      for(const t of clinker?[.594,.668,.742,.816]:[.55]){
        const edge=rows.map(row=>sideAt(p,row,side,t))
        m.tube(edge,clinker?.009:.012,clinker?tint(top,.69):tint(top,1.26),'paint',5)
      }
      if(!multi&&p.hull!=='rib'&&!clinker)flash(m,side,c)
    }
  }
  for(const row of [rows[0],rows.at(-1)]){
    const at=(s,t)=>sideAt(p,row,s,t)
    m.tri(at(-1,.3),at(0,0),at(1,.3),c.bottom,'flat')
    for(let j=2;j<courses.length;j++){
      const [a,col]=courses[j-1],[b]=courses[j]
      m.quad(at(-1,a),at(1,a),at(1,b),at(-1,b),col,j===2?'flat':finish)
    }
    if(!multi){
      m.quad(at(-1,1),at(1,1),foot(p,row,1),foot(p,row,-1),tint(c.base,.87),'flat')
    }
  }
}

function flash(m,s,c){
  const {p}=m
  const race=p.details.includes('race')||p.details.includes('rescue')
  const base=race?.609:.68,count=race?3:1+p.equipment.stripe
  const w=race?.043:.016
  const marker=(q,t)=>{
    const row=hullSection(p,mix(p.bow,p.stern,q))
    const a=sideAt(p,row,s,t)
    a[0]+=s*.006
    return a
  }
  for(let j=0;j<count;j++){
    const a=base+j*(w+.008),b=a+w,h=race?.119:.083
    const colour=j===0||j===2?c.accent:c.stripe
    // Cross the stations with the moulded curve instead of projecting
    // one long flat decal through the side of the boat.
    m.grid([0,.2,.4,.6,.8,1].map(t=>[marker(a+h*t,.549+t*.276),marker(b+h*t,.549+t*.276)]),colour)
  }
}

function floor(m,c,rows,raised){
  const {p}=m
  const line=rows.map(r=>raised?[r.x*.97,r.y+.008,r.z]:foot(p,r))
  const surface=line.map(([x,y,z])=>[[-x,y,z],[x,y,z]])
  m.grid(surface,c.deck,c.timber?'wood':'flat',false,p.length,p.beam)
  if(m.fine&&c.timber){
    // The king plank widens towards midships with its neighbours.
    const n=Math.max(6,Math.round(p.beam/.149))
    for(let i=1;i<n;i++){
      const k=i/n*2-1
      m.grid(line.map(([w,y,z])=>[[k*w-.003,y+.003,z],[k*w+.003,y+.003,z]]),tint(c.deck,.46),'flat')
    }
  }
}

function multihull(m,c){
  const {p}=m
  const pontoon=p.hull==='pontoon',hydro=p.hull==='hydro'
  const passage=Math.max(...p.seats.map(s=>Math.abs(s.p[0])))+.278
  for(const s of [-1,1]){
    const rows=p.sections.map((row,i)=>{
      const end=hydro?Math.max(.18,1-Math.max(0,i-5)*.225):1
      // The inner gunwales close against the deck outside the seat
      // frames. Keep their outer edges at the planned beam stations.
      const size=pontoon?Math.min(p.beam*.168,(p.floor+p.draft-.062)*.5):
        Math.min(p.beam*(hydro?.096:.142),Math.max(.117,(row.x-passage)*.5))
      const x=size*(i===0?.18:i===1?.66:1)*end
      return {...row,x,cx:s*(row.x-x),y:pontoon?p.floor-.052:row.y}
    })
    if(pontoon){
      const path=rows.map((r,i)=>[r.cx,r.y-r.x,r.z+(i===0?r.x:0)])
      const radii=rows.map(r=>r.x)
      m.tube(path,radii,0x9fa7a6,'metal',14)
      if(m.near)for(let i=2;i<rows.length;i+=2)m.ring(path[i],[0,0,1],radii[i]-.008,.015,ink.iron,'metal',14)
    }else{
      skin(m,rows,c,true)
      m.grid(rows.map(row=>[-1,1].map(k=>[deckSide(row,k),row.y,row.z])),c.base)
    }
  }
  if(hydro||p.key==='trimaran'){
    const rows=p.sections.map(({x,y,z,bottom},i)=>({
      x:x*(hydro?.57:.264),y:i<2?y-.094:p.floor-.032,z,bottom
    }))
    skin(m,rows,c,true)
    m.grid(rows.map(row=>[[-row.x,row.y,row.z],[row.x,row.y,row.z]]),c.base)
  }
  const bridgeY=p.floor
  const deck=p.sections.slice(pontoon?0:2)
  const corners=(s,h)=>deck.map(r=>[s*r.x*.949,h,r.z])
  const top=corners(-1,bridgeY),edge=corners(1,bridgeY)
  const left=corners(-1,bridgeY-.079),right=corners(1,bridgeY-.079)
  m.grid(deck.map((r,i)=>[top[i],edge[i]]),c.deck,'flat')
  m.grid(deck.map((r,i)=>[left[i],right[i]]),c.bottom,'flat')
  for(const end of [0,deck.length-1])m.quad(top[end],edge[end],right[end],left[end],c.hull)
  for(const s of [-1,1]){
    m.grid(deck.map(r=>[[s*r.x*.949,bridgeY,r.z],[s*r.x*.949,bridgeY-.079,r.z]]),c.hull)
    if(!pontoon)m.grid(deck.map(r=>[[s*r.x*.74,r.y,r.z],[s*r.x*.718,bridgeY,r.z]]),c.base)
  }
}

function collar(m,c){
  const {p}=m
  const points=[],rad=[]
  const passage=Math.max(...p.seats.map(s=>Math.abs(s.p[0])))+.26
  for(const s of [-1,1]){
    const rows=s===1?p.sections:p.sections.slice().reverse()
    for(const row of rows){
      const r=Math.min(p.beam*.109,row.x*.401,Math.max(.104,(row.x-passage)*.5))
      points.push([s*(row.x-r),row.y-.018,Math.max(row.z,p.bow+r+.01)])
      rad.push(r)
    }
  }
  m.tube(points,rad,c.rub,'flat',16)
  if(m.near){
    for(let i=1;i<points.length-1;i+=2){
      const a=points[i-1],b=points[i+1]
      m.ring(points[i],[b[0]-a[0],b[1]-a[1],b[2]-a[2]],rad[i]-.009,.013,c.stripe,'flat',16)
    }
    for(const s of [-1,1]){
      const rope=p.sections.slice(2).map(({x,y,z})=>[s*x*.939,y+p.beam*.089,z])
      m.tube(rope,.015,ink.rope,'cloth',6)
    }
  }
}

function hatch(m,c,z,w,d,y){
  m.box([0,y+.018,z],w,.032,d,tint(c.deck,.65),'flat',.043)
  m.box([0,y+.035,z],w-.036,.027,d-.047,c.base,'paint',.032)
  if(m.fine){
    for(const s of [-1,1])m.box([s*w*.307,y+.054,z-d*.41],.095,.011,.052,ink.steel,'metal')
    m.box([0,y+.057,z+d*.36],.109,.022,.044,ink.iron,'metal')
  }
}

export function hull(m,c){
  const {p}=m
  if(['cat','tunnel','pontoon','hydro'].includes(p.hull))multihull(m,c)
  else{
    skin(m,p.sections,c)
    floor(m,c,p.sections,false)
    if(p.hull==='rib')collar(m,c)
  }
  const race=p.layout==='race',cab=p.layout==='cuddy'||p.layout==='double'
  const open=p.layout==='bench'||p.layout==='bowrider'||p.hull==='pontoon'
  const forefoot=Math.min(...p.seats.map(s=>s.feet[2]))
  const count=open||forefoot<p.sections[3].z+.184?3:race||cab?5:4
  const section=p.sections.slice(0,count)
  if(!race&&!['cat','tunnel','hydro','pontoon'].includes(p.hull)){
    floor(m,c,section,true)
    const r=section.at(-1),w=r.x*.97,z=r.z
    m.quad([-w,r.y,z],[w,r.y,z],foot(p,r,1),foot(p,r,-1),tint(c.base,.83))
    if(m.near&&p.details.some(k=>['bowbox','hatch','anchor'].includes(k))){
      const f=section.at(-2),span=z-f.z
      hatch(m,c,z-span*.49,Math.min(.71,f.x*1.43),Math.min(.67,span*.72),(r.y+f.y)*.5+.029)
    }
  }
  if(p.layout==='aft'){
    const z=p.helm.p[2],h=p.platform-p.floor
    m.box([0,p.floor+h*.5,z-.36],p.beam*.76,h,1.74,c.deck,'wood')
  }
  if(m.near&&p.details.includes('casting')){
    const z=mix(p.bow,p.stern,.246),w=hullSection(p,z).x*1.48
    m.box([0,p.floor+.083,z],w,.162,.734,c.rub,'cloth',.041)
    hatch(m,c,z,w*.66,.594,p.floor+.164)
  }
}
