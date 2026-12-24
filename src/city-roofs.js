import {courtyardQuarter} from './arabian-houses.js'
import {courtyardCrown,courtyardRoof,distantCrown} from './arabian-roofs.js'
import {officeCrown} from './commercial-towers.js'
import {distantFrame,raisedFrame} from './crown-frames.js'
import {officeHood} from './arabian-towers.js'
import {roofPlan} from './roofline.js'
import {foundryFinish} from './russian-factory-roofs.js'
import {foundryPlant} from './russian-factory-plant.js'
import {russianFoundry} from './russian-foundries.js'
import {depotFinish} from './arabian-depot-finish.js'
import {extraction} from './works-roofs.js'
import {districtRoof} from './district-roofs.js'
import {laneRoof} from './chinese-gables.js'
import {roofSection,heaterDetails} from './chinese-roofs.js'
import {T} from './mesh.js'
import {add,at,basis,clamp,contains,normal,scale,segDist2,TAU} from './geo.js'

// Measure the clearance above a flat roof before adding ornamental details.
function radiusAt(p,ps){
  if(!contains(p,ps))return 0
  let d=Infinity
  for(let i=0;i<ps.length;i++)d=Math.min(d,segDist2(p,ps[i],ps[(i+1)%ps.length]))
  return Math.sqrt(d)
}

// Occupied floors keep their map footprint and their windows. The mechanical
// floors above narrow to follow the shape of the lot. A long, narrow lot
// gets a long crown, while a square site can take a rotunda or a spire.
function towerCrown(f,a,p,u,r,levels){
  const {trim,c,ink,pattern:{crown:k}}=a
  const dark=scale(ink,.61),bronze=scale(trim,.84)
  const cap=Math.min(28,r*2.35)
  const h=clamp(levels*(.96+.22*a.variant)*(a.centre?1.4:1),Math.min(5.46,cap),cap)
  const w=r*.91
  const sides=[4,12,6,8,4,16,8,4][k]
  const bands=[[0,w],[.21,w,T.metal,dark],[.39,w,T.brass,trim]]
  const band=(y,width,mat,colour,slope=0,shift=0)=>bands.push([y*h,w*width,mat,colour,slope*h,shift*w])
  const penthouse=(start,end,width,cut=0,shift=0)=>{
    band(start,width,T.metal,ink,0,shift)
    band(end-.04,width,T.curtain,c,cut,shift)
    band(end-.012,width,T.metal,dark,cut,shift)
    band(end,width,T.brass,trim,cut,shift)
  }
  switch(k){
    case 0:
      penthouse(.099,.38,1)
      penthouse(.41,.648,.77)
      penthouse(.68,.81,.475)
      break
    case 1:
      penthouse(.096,.61,.975)
      band(.69,.89,T.metal,dark)
      band(.83,.74,T.curtain,c)
      band(.96,.45,T.curtain,c)
      band(1,.18,T.brass,bronze)
      break
    case 2:
      penthouse(.092,.51,.912,.477)
      break
    case 3:
      penthouse(.091,.425,.995)
      penthouse(.444,.718,.73)
      penthouse(.742,.98,.451)
      band(1.325,.109,T.metal,bronze)
      break
    case 4:
      penthouse(.092,.323,.98)
      penthouse(.365,.773,.75,.35,.176)
      break
    case 5:
      penthouse(.091,.405,.95)
      band(.418,.889,T.metal,dark)
      band(.52,.831,T.louver,ink)
      band(.55,.8,T.brass,trim)
      band(.934,.452,T.curtain,c)
      band(.958,.468,T.brass,trim)
      band(1.01,.38,T.metal,dark)
      break
    case 6:
      penthouse(.09,.35,.964)
      penthouse(.376,.569,.76)
      penthouse(.59,.70,.51)
      break
    case 7:
      penthouse(.091,.36,1,.692)
      break
  }
  const point=basis(p,u)
  let aspect=1,width=1
  if(f.p.length===4){
    // Test the enclosing rectangle at every extent before using extra
    // space on a long axis. The circular fallback also fits irregular lots.
    const edge=(s,t)=>[-1,1].every(i=>[-1,1].every(j=>contains(point(i*w*s,j*w*t),f.p)))
    const extent=sides===4?.72:1
    for(let i=1.12;i<2.35;i+=.12)if(edge(extent*i,extent))aspect=i
    for(let i=1.12;i<2.35;i+=.12)if(edge(extent*aspect,extent*i))width=i
  }
  if(a.quarter?.region==='ar'&&a.quarter.form==='office')return officeHood(a,p,u,w,sides,aspect,width,levels)
  return {p,u,sides,bands,aspect,width,feature:[1,3,5,6].includes(k)?'mast':'fin'}
}

// Towers use the flat roof of a wide civic hall. The corner turrets are
// separate rings so all five silhouettes survive into the distant city.
function townClock(a,p,u,span){
  const s=span/3
  const trim=0xf4dfb2,stone=0xcab189,paint=a.pattern.crown%3===0?0xce7724:0xb42e1f
  const ink=a.ink,top=a.pattern.crown%3===1?0x3c5364:0x683e33
  const band=(y,w,m,c)=>[y*s,w*span*Math.SQRT2,m,c]
  const bands=[
    band(0,1,T.slab,trim),band(.61,1,T.ashlar,stone),band(.79,.95,T.slab,trim),
    band(5.84,.95,T.plaster,paint),band(6.14,1.08,T.ashlar,trim),band(6.38,1.08,T.slab,stone),
    band(6.60,.866,T.slab,trim),band(10.78,.866,T.plaster,paint),band(10.98,.963,T.slab,trim),
    band(11.23,.963,T.ashlar,stone),band(11.36,.79,T.slab,trim),band(16.35,.79,T.plaster,paint),
    band(16.67,.88,T.ashlar,trim),band(17.01,.88,T.slab,stone),band(17.14,.844,T.slab,trim)]
  const spires=[],point=basis(p,u)
  for(const x of [-1,1])for(const z of [-1,1]){
    const q=point(span*.775*x,span*.775*z)
    spires.push({p:q,u,sides:8,bands:[
      [14.34*s,.043*s],[15.2*s,.532*s,T.ashlar,trim],[15.358*s,.549*s,T.slab,stone],
      [16.937*s,.527*s,T.plaster,paint],[17.237*s,.633*s,T.ashlar,trim],
      [17.41*s,.67*s,T.slab,stone],[19.27*s,.065*s,T.seam,top],
      [19.56*s,.032*s,T.brass,trim]]})
  }
  return {p,u,sides:4,bands,spires,feature:'clock',s,trim,stone,ink}
}

function clockDetails(tile,accent,base){
  const {p,u,s,trim,stone,ink}=accent
  const m=tile.base,n=tile.near
  let axis=u
  for(let side=0;side<4;side++){
    const pos=basis(p,axis)
    const q=(x,d)=>pos(x*s,d*s),h=z=>base+z*s
    const panel=(x,d,y,w,t,c,tex)=>m.panel(q(x,d),axis,h(y),w*s,t*s,c,tex)
    const block=(x,d,y,w,t,b,c,tex=T.ashlar)=>m.box(q(x,d),h(y),w*s,t*s,b*s,c,tex,axis)
    block(0,2.389,11.972,3.766,3.766,.124,stone)
    panel(0,2.462,12.06,3.611,3.611,trim,T.azulejo)
    panel(0,2.493,12.157,3.394,3.394,trim,T.clock)
    for(const t of [-1,1]){
      block(t*2.448,2.52,6.5,.247,4.409,.33,stone)
      block(t*2.67,2.76,.74,.31,5.276,.364,stone)
      for(const tier of [0,1]){
        const x=t*(tier?.633:1.089),d=tier?2.598:2.85,y=tier?7.297:1.23,w=tier?.774:1.117
        panel(x,d+.024,y,w,2.42,ink,T.louver)
        panel(x,d+.046,y+2.378,w+.284,.701,trim,T.arch)
        block(x,d,y-.16,w+.419,.17,.35,trim,T.slab)
        for(const edge of [-1,1])n.box(q(x+edge*(w*.5+.071),d+.053),h(y),.128*s,2.43*s,.174*s,trim,T.slab,axis)
      }
    }
    for(let i=-2;i<=2;i++)block(i*.782,2.409,17.07,.43,.549,.293,trim)
    for(let i=-3;i<=3;i++){
      block(i*.76,2.966,6.357,.409,.542,.267,trim)
      n.box(q(i*.73,2.777),h(10.631),.219*s,.302*s,.402*s,trim,T.slab,axis,true)
    }
    axis=normal(axis)
  }
}

// Bands are [height above eaves, radius, material, colour, slope, offset]. A single
// section produces solid geometry up close and a few rings on the horizon.
function rooftop(f,a,p,plan,levels){
  if(plan.rise||plan.main||plan.utility||levels<2||f.holes?.length)return
  const {family:g,c,ink,trim,roof,pattern:{crown:k},seed}=a
  if(k===0&&g!=='glass'||(g==='brick'||g==='stone'||g==='timber'))return
  const r=radiusAt(p,f.p)
  if(r<2.17)return
  const dark=scale(roof,.74)
  const cap=(sides,bands,feature)=>({p,u:plan.u,sides,bands,feature})
  const b=Math.min(r*.63,3.14)
  if(a.medina&&(a.publicHall||a.office&&k<=3)){
    // An octagonal drum and a shallow ribbed dome above the old exchange.
    // Fit each one to the available roof, including the distant profile.
    const w=Math.min(r*.823,4.05),h=w*.438+.83
    const shell=a.city.port?0x477568:scale(trim,.879)
    return cap(16,[[0,w*.913],[h-.5,w*.913,T.ashlar,c],[h,w*.913,T.louver,ink],
      [h+.196,w,T.ashlar,trim],[h+.232+w*.257,w*.963,T.plaster,shell],
      [h+.232+w*.524,w*.846,T.plaster,shell],[h+.232+w*.716,w*.623,T.plaster,shell],
      [h+.232+w*.869,w*.297,T.plaster,shell],[h+.232+w*.891,w*.041,T.plaster,shell],
      [h+.879+w*.891,.035,T.brass,ink]],'dome')
  }
  if(!a.medina&&g==='glass'&&(a.office&&levels>=5||levels>=8))return towerCrown(f,a,p,plan.u,r,levels)
  if(g==='tile'&&k===1&&(a.office||levels>=3)){
    const z=b*1.72
    return cap(4,[[0,b],[z,b,T.plaster,c],[z+.241,b*1.09,T.ashlar,trim],
      [z+.411,b*.83,T.ashlar,trim],[z+b*1.127,.055,T.clay,roof]],'bell')
  }
  if(g==='court'||a.medina){
    // Savanna towns share a climate palette. A Russian estate keeps
    // its surveyed outlet without a second tower on the same deck.
    if(a.quarter?.region==='ru')return
    const w=Math.min(1.66,b),z=w*(2+k*.19)
    return cap(k%3?4:8,[[0,w],[z*.51,w,T.plaster,c],[z*.6,w*1.065,T.ashlar,trim],
      [z,w,T.louver,ink],[z+.24,w*1.109,T.plaster,c]],'wind')
  }
  if(g==='gallery'||g==='veranda'){
    if(seed%4===0||levels<3)return
    const w=Math.min(1.33,b)
    return cap(k%2?12:8,[[0,w*.73],[.33,w*.73,T.slab,dark],[.475,w,T.metal,ink],
      [1.64,w,T.metal,ink],[1.75,w*1.08,T.metal,dark],[1.91,w*.821,T.metal,ink]],'cistern')
  }
  if(a.chinese&&a.chinese!=='avenue')return roofSection(a,p,plan.u,r)
  if(g==='panel'||g==='lantern'||g==='glass'){
    const w=Math.min(r*.645,1.86+k*.22),z=k===4?4.43:2.17+k*.103
    return cap(4,[[0,w],[z-.38,w,a.tex,c],[z-.128,w,T.louver,dark],[z,w*1.048,T.slab,trim]],
      k%3===1?'array':'lift')
  }
}
export function cityRoof(f,p,a,levels){
  const plan=roofPlan(f,p)
  if(plan.shire)return plan
  const clock=f.campus?.clock
  if(clock){
    // The model's highest finial is 19.56 m above a six metre base.
    const scale=(clock.top-clock.base)/19.56
    plan.utility=undefined
    plan.accent=townClock({pattern:{crown:1},ink:0x173e43},p,f.campus.u,3*scale)
    return plan
  }
  if(!a)return plan
  if(a.works){
    if(a.works==='ar'){
      const finish=depotFinish(f,a,plan)
      if(finish)plan.finish=finish
    }
    if(plan.shell?.cover==='metal'){
      plan.colour=a.roof
      plan.extraction=extraction(f,a,plan)
      if(russianFoundry(f,a)){
        plan.finish=foundryFinish(f,a,plan)
        if(plan.extraction)plan.extraction.foundry=foundryPlant(f,a,plan.extraction)
      }
    }
    return plan
  }
  const finish=districtRoof(f,a,plan)
  if(finish)plan.finish=finish
  if(plan.utility?.type==='tank'&&a.quarter?.region==='ru'&&
      (f.tags.building==='apartments'||a.quarter.district==='exchange'))plan.utility.russian=a.quarter.form
  if(a.quarter?.form==='tower'&&!plan.rise&&!plan.main&&plan.ps.length===4){
    plan.utility=undefined
    plan.accent=officeCrown(a,p,plan,levels)
    return plan
  }
  if(a.family==='tile'&&a.publicHall&&a.pattern.crown%2===1&&levels>=2&&
      !f.holes?.length&&!f.tags.historic&&!plan.main&&!plan.rise){
    const r=radiusAt(p,f.p)
    if(r>5.26){
      plan.utility=undefined
      plan.accent=townClock(a,p,plan.u,clamp(r*.43,2.3,3.88))
      return plan
    }
  }
  if(!a.medina&&a.family==='glass'&&a.office&&levels>=5&&!a.publicHall)plan.utility=undefined
  const court=courtyardQuarter(a)
  if(plan.utility&&!court)return plan
  if(!plan.utility&&!f.tags['roof:material']){
    plan.colour=a.roof
    for(const part of plan.parts||[])part.colour=a.roof
    if(plan.rise)plan.skin=a.family==='tile'||a.chinese?T.clay:['timber','stone','veranda'].includes(a.family)?T.seam:null
  }
  if(a.lane||a.quay)laneRoof(f,a,plan)
  if(a.quay&&plan.rise&&f.tags['roof:material']==='metal'){
    plan.colour=a.roof
    for(const part of plan.parts||[])part.colour=a.roof
  }
  plan.accent=court?courtyardRoof(f,a,plan,levels):rooftop(f,a,p,plan,levels)
  return plan
}

function rings(accent,put,outline){
  const {p,u,sides,bands,aspect=1,width=1}=accent,point=basis(p,u)
  // A hexagonal plant has vertices at full radius along its depth.
  // Its roof reservation uses the distance to the sides on both axes.
  const depth=width*(accent.depthScale??1)
  const step=outline&&sides>=12?2:1
  for(let j=0;j<(outline||bands).length;j++){
    const [h,r,material,c,cut=0,offset=0]=bands[outline?outline[j]:j]
    const ring=[]
    for(let i=0;i<sides;i+=step){
      const t=-(i+.5)*TAU/sides
      ring.push(at(point((r*Math.cos(t)+offset)*aspect,r*Math.sin(t)*depth),h+cut*(.5+.5*Math.cos(t))))
    }
    put(ring,material,c)
  }
}
export function distantRoof(accent,y,origin,vertex,indices){
  if(accent.feature==='barjeel'||accent.feature==='summerRoom')return distantCrown(accent,y,origin,vertex,indices)
  if(accent.spires)for(const s of accent.spires)distantRoof(s,y,origin,vertex,indices)
  let prev,last
  const glow=[]
  rings(accent,(ring,material,c)=>{
    const next=ring.map(q=>vertex(q[0]-origin[0],q[1]+y,q[2]-origin[1],c??0x494942,accent.region?78:material===T.curtain?5:4))
    if(accent.region&&material===T.tube)glow.push([last,ring,c])
    last=ring
    if(prev)for(let i=0;i<ring.length;i++){
      const j=(i+1)%ring.length
      indices.push(prev[i],prev[j],next[j],prev[i],next[j],next[i])
    }
    prev=next
  },accent.outline)
  for(let i=2;i<prev.length;i++)indices.push(prev[0],prev[i-1],prev[i])
  // Separate the light strips from their unlit neighbours. The ridge can
  // be only a fraction of a pixel across on the far side of the district.
  for(const [lo,hi,c] of glow){
    const strip=(q,dy)=>vertex(q[0]-origin[0]+(q[0]-accent.p[0])*.006,
      q[1]+y+dy,q[2]-origin[1]+(q[2]-accent.p[1])*.006,c,79)
    const a=lo.map(q=>strip(q,-.116)),b=hi.map(q=>strip(q,.116))
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      indices.push(a[i],a[j],b[j],a[i],b[j],b[i])
    }
  }
  if(accent.frame)distantFrame(accent,y,origin,vertex,indices)
  if(accent.feature==='mast'){
    const x=accent.p[0]-origin[0],z=accent.p[1]-origin[1]
    const h=accent.bands.at(-1)[0],col=0x9d9da2
    const apex=vertex(x,y+h+Math.min(24,h*1.04),z,col,4)
    for(let i=0;i<2;i++){
      const dx=i*.214,dz=(1-i)*.214
      indices.push(vertex(x-dx,y+h,z-dz,col,4),apex,vertex(x+dx,y+h,z+dz,col,4))
    }
  }
}
export function raisedRoof(tile,accent,base){
  const {p,u,bands,sides,feature}=accent,m=tile.base,n=tile.near
  if(feature==='barjeel'||feature==='summerRoom')return courtyardCrown(tile,accent,base)
  let prev
  rings(accent,(ring,mat,c)=>{
    for(const q of ring)q[1]+=base
    if(prev)for(let i=0;i<ring.length;i++){
      const j=(i+1)%ring.length,a=prev[i],b=prev[j]
      const w=Math.hypot(a[0]-b[0],a[2]-b[2])
      const h=ring[i][1]-a[1]
      m.quad(a,b,ring[j],ring[i],c,mat,w/2.55,Math.max(h/2.55,.052))
      if((feature==='fin'||feature==='mast'&&sides<=8)&&h>2.17){
        m.beam(a,ring[i],.117,accent.light??0xcdad72,T.brass,4)
        if(sides<=6)n.beam(b,ring[j],.079,0x6f7574,T.metal,4)
      }
    }
    prev=ring
  })
  if(accent.frame)raisedFrame(tile,accent,base)
  const atTop=bands.at(-1),top=base+atTop[0]
  for(let i=2;i<prev.length;i++)m.tri(prev[0],prev[i-1],prev[i],feature==='solar'?0x174569:0x535b61,T.metal)
  if(feature==='dome'){
    const r=bands[0][1],h=base+bands[2][0]
    for(let i=0;i<8;i++){
      const t=i*TAU/8,d=add(add(p,u,Math.cos(t)*r),normal(u),Math.sin(t)*r)
      n.pole(d,h-.581,.624,.076,0xe7cba6,T.ashlar,5)
    }
    n.pole(p,top-.354,.163,.142,0xc79453,T.brass,7,.131)
  }else if(feature==='solar')heaterDetails(tile,accent,base)
  else if(feature==='clock'){
    clockDetails(tile,accent,base)
    for(const s of accent.spires)raisedRoof(tile,s,base)
  }else if(feature==='mast'||feature==='array'){
    const h=feature==='array'?3.14:Math.min(24,atTop[0]*1.04)
    m.pole(p,top,h,.138,0x999388,T.metal,6,.036)
    m.pole(p,top+h,.152,.10,0xc14329,T.red,5)
    if(feature==='array')for(let i=0;i<3;i++)n.box(p,top+h-.46-i*.288,1.52-i*.179,.055,.05,0x353c41,T.metal,u)
  }else if(feature==='cistern'){
    for(const h of [.69,.81,1.385,1.529])n.pole(p,base+h,.05,bands[2][1]*1.034,0x444344,T.metal,sides,undefined,false)
    n.pole(add(p,u,bands[2][1]),base,1.42,.052,0x908674,T.metal,5)
  }else if(feature==='bell'||feature==='wind'){
    for(const v of prev.slice(0,4)){
      const q=[v[0],v[2]],d=normal(u)
      if(feature==='bell'){
        const pt=add(p,d,bands[0][1]*.72)
        n.panel(pt,u,base+bands[1][0]*.246,bands[0][1]*.67,bands[1][0]*.59,0x373842,T.louver)
        break
      }
      n.box(q,top-.02,.168,.45,.168,0xc4a98b,T.plaster,u)
    }
  }
  if(accent.region&&accent.spires)for(const s of accent.spires)raisedRoof(tile,s,base)
}
