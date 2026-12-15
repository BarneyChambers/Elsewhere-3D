import {T,span} from './mesh.js'
import {skylineShapes} from './skyline-shapes.js'
import {add,at,basis,dist,lerp,middle,mix,normal,rect,scale,sub,unit} from './geo.js'

const ashlar=0xb7a88b,shadow=0x80725e,cap=0xd7c6a4,slate=0x455358
const oak=0x785231,teal=0x365c51,bronze=0x8b653e,iron=0x383c37,clay=0x9f4933
const pale=0xeadfbf,gold=0xd6a349

// A flight rises too far for a single bounding wall. Give every section
// its own swept height, retaining room above and below each landing.
function balustrade(tile,a,b,y,z=y,wood=false){
  const m=tile.base,n=tile.near
  const u=unit(sub(b,a)),v=normal(u),count=Math.ceil(dist(a,b)/1.45)
  span(m,a,b,v,y+1.13,z+1.13,.158,.126,wood?oak:cap,wood?T.wood:T.ashlar)
  span(m,a,b,v,y+.188,z+.188,.172,.25,wood?oak:shadow,wood?T.wood:T.stone)
  span(n,a,b,v,y+.626,z+.626,.061,.075,wood?oak:iron)
  for(let i=0;i<count;i++){
    const l=i/count,r=(i+1)/count,p=lerp(a,b,l),q=lerp(a,b,r)
    const h=mix(y,z,l),end=mix(y,z,r)
    m.box(p,h+.088,.143,.958,.143,wood?oak:iron,wood?T.wood:T.metal,u)
    if(wood)n.beam(at(p,h+.2),at(q,end+1.04),.04,oak,T.wood)
    else n.box(p,h+.86,.204,.094,.206,bronze,T.metal,u)
    tile.solid(p,q,Math.min(h,end)-.137,1.267+Math.abs(h-end),null,.117)
  }
}

// Fill the spandrel in seven courses, leaving an actual open arch under
// each bay. Both coping and arch follow the surveyed rake of the stair.
function arch(tile,a,b,y,z,width,h,rise){
  const m=tile.base,v=normal(unit(sub(b,a)))
  const side=(t,d)=>add(lerp(a,b,t),v,width*.5*d)
  const top=t=>mix(y,z,t)
  const base=t=>top(t)-h-rise*(1-Math.sqrt(Math.max(0,1-(2*t-1)**2)))
  for(let i=0;i<7;i++){
    const l=i/7,r=(i+1)/7
    const p=side(l,-1),q=side(r,-1),s=side(l,1),t=side(r,1)
    const low=base(l),end=base(r)
    const c=scale(ashlar,.905+(i%3)*.043)
    m.quad(at(p,low),at(q,end),at(q,top(r)),at(p,top(l)),c,T.ashlar,.45,.86)
    m.quad(at(s,top(l)),at(t,top(r)),at(t,end),at(s,low),c,T.ashlar,.45,.86)
    m.quad(at(p,low),at(s,low),at(t,end),at(q,end),shadow,T.stone,width*.5,.47)
    for(const d of [-1,1])m.beam(at(side(l,d),low),at(side(r,d),end),.092,cap,T.ashlar)
  }
}
function pier(tile,p,u,h,w,d){
  const m=tile.base,rock=tile.relief.height(...p)
  const low=Math.min(rock-4,h-.82)
  m.box(p,low,w,h-low,d,0x9e9078,T.ashlar,u)
  m.box(p,h-.48,w+.28,.35,d+.28,cap,T.ashlar,u)
  if(h-low>8)m.box(p,h-4.9,w+.093,.174,d+.092,shadow,T.stone,u)
  if(h>rock+.53)tile.obstacle(p,u,w,d,low,h-low-.095)
}
function stair(tile,f){
  const [a,b]=f.p
  if(!tile.owns(middle(a,b)))return
  const m=tile.base,n=tile.near,[y,z]=f.structure.heights
  const u=unit(sub(b,a)),v=normal(u),{steps}=f.abbey
  const run=dist(a,b)/steps,drop=(y-z)/steps
  span(m,a,b,v,y-.126,z-.126,3.24,.592,shadow,T.stone)
  for(let i=0;i<steps;i++){
    const p=lerp(a,b,(i+.5)/steps),h=y-drop*(i+.5)
    m.box(p,h-.32,run+.006,.328,3.13,scale(ashlar,i%3===1?1.02:.96),T.slab,u)
    n.box(add(p,u,run*.44),h-.042,.068,.065,3.15,i%6===0?gold:cap,T.stone,u)
  }
  const count=Math.ceil(dist(a,b)/5.6)
  for(let j=0;j<=count;j++){
    const t=j/count,high=mix(y,z,t)-.57
    pier(tile,lerp(a,b,t),u,high,.92,2.73)
    if(j===count)continue
    const t2=(j+1)/count
    arch(tile,lerp(a,b,t),lerp(a,b,t2),high,mix(y,z,t2)-.57,2.57,1.07,2.36)
  }
  for(const d of [-1,1]){
    balustrade(tile,add(a,v,d*1.514),add(b,v,d*1.514),y,z)
    span(m,add(a,v,d*1.59),add(b,v,d*1.59),v,y-.42,z-.42,.18,.24,cap,T.ashlar)
  }
}
function platform(tile,f){
  const [a,b,c,d]=f.p
  if(!tile.owns(b))return
  const y=f.structure.start,m=tile.base
  const u=unit(sub(b,a)),v=unit(sub(c,b)),w=dist(b,c),q=basis(b,u)
  const local=(x,z)=>add(q(x,0),v,z)
  // The outside of the return is a continuous solid pier. Keep the
  // inside open across the full stair width at each end.
  const p=local(-.05,w/2)
  m.box(p,y-.624,3.3,.636,w+3.22,ashlar,T.ashlar,u,true)
  m.flat(p,u,y+.023,3.29,w+3.21,stoneTop,T.paving,1.1,(w+3.21)/3)
  pier(tile,p,u,y-.61,2.7,w+2.9)
  const rail=(x,z,x2,z2)=>balustrade(tile,local(x,z),local(x2,z2),y)
  rail(1.5,-1.502,1.5,w+1.502)
  rail(-1.69,-1.502,1.5,-1.502)
  rail(-1.69,w+1.502,1.5,w+1.502)
  rail(-1.59,1.5,-1.59,w-1.5)
  for(const r of [b,c,d])m.box(r,y-.55,.5,.52,.52,shadow,T.stone,u)
  const lamp=local(1.44,w*.5)
  lantern(tile,lamp,u,y)
  if(!f.abbey.index){
    const start=add(a,u,-1.6),end=local(-1.7,0)
    span(m,start,end,normal(u),y+.018,y+.018,3.2,.65,stoneTop,T.paving)
    arch(tile,a,end,y-.54,y-.54,2.62,.94,3.51)
    pier(tile,a,u,y-.53,1.71,2.47)
    rail(-15.3-1.51,1.5,-1.69,1.5)
    rail(-15.3+1.51,-1.5,-1.69,-1.5)
    rail(-15.3-1.51,-1.5,-15.3-1.51,1.5)
  }
}
const stoneTop=0x9d9077
function lantern(tile,p,u,y){
  const m=tile.base
  m.pole(p,y+.09,2.61,.069,iron,T.metal)
  m.box(p,y+2.56,.328,.53,.329,0xffcb79,T.light,u,true)
  m.pole(p,y+3.08,.261,.365,slate,T.seam,4,.041)
  tile.lights.push({p,y:y+2.79,kind:'lamp'})
}
function crossing(tile,f){
  const [a,b]=f.p
  if(!tile.owns(middle(a,b)))return
  const y=f.structure.start,u=unit(sub(b,a)),v=normal(u)
  const m=tile.base
  span(m,a,b,v,y+.036,y+.036,3.2,.26,0xab7d52,T.boards)
  for(const d of [-1,1]){
    const l=add(a,v,d*1.514),r=add(b,v,d*1.514)
    // Both crossings finish with a right-angle turn. The last 1.6 m
    // belongs to the receiving landing and has no transverse railing.
    balustrade(tile,l,add(r,u,-1.64),y,y,true)
    span(m,l,r,v,y-.18,y-.18,.27,.39,oak,T.wood)
    for(const k of [-1,1]){
      const p=add(k>0?l:r,u,k*.51)
      m.beam(at(p,y-2.88),at(add(p,u,k*3.04),y-.33),.16,oak,T.wood)
    }
  }
  for(const p of [a,b])pier(tile,p,u,y-.21,.97,3.08)
}

// All roof pitches and bays use the axis of their source feature. No
// world-aligned proxy for a gate or wall can narrow the pilgrim route.
function roof(tile,p,u,y,w,d,rise,c=slate){
  const m=tile.base,q=basis(p,u),a=at(q(-w/2,0),y+rise),b=at(q(w/2,0),y+rise)
  for(const s of [-1,1]){
    const pt=(x,h=0)=>at(q(x,s*d/2),y+h)
    m.quad(pt(s*w/2),pt(-s*w/2),s<0?b:a,s<0?a:b,c,T.roof,w/3,d/4)
    m.tri(pt(s*w/2),at(q(s*w/2,-s*d/2),y),s<0?a:b,ashlar,T.ashlar,w/3,.9)
    m.beam(pt(-w/2),pt(w/2),.11,oak,T.wood)
  }
  m.beam(a,b,.132,cap,T.stone)
  m.box(p,y-.15,w,.15,d,oak,T.boards,u,true)
}

function belfry(tile,f){
  const p=f.p[0],{u}=f.abbey,q=basis(p,u),y=f.structure.start,m=tile.base,n=tile.near
  const top=y+Number(f.tags.height)
  tile.obstacle(p,u,5.87,5.87,y,15)
  m.box(p,y-.32,5.67,11.93,5.67,ashlar,T.ashlar,u)
  for(const h of [0,4.84,9.93,11.46,15.72]){
    const w=h?.24:.58
    m.box(p,y+h,6.02,w,6.02,cap,T.ashlar,u)
  }
  const corners=rect(p,u,5,5)
  for(let i=0;i<4;i++){
    const a=corners[i],b=corners[(i+1)%4]
    const axis=unit(sub(b,a)),mid=middle(a,b),out=unit(sub(mid,p))
    for(const x of [-.98,.98]){
      const g=add(add(mid,out,.362),axis,x)
      n.box(g,y+6.57,.52,2.27,.064,shadow,T.louver,axis)
      n.box(g,y+6.42,.71,.18,.19,cap,T.stone,axis)
    }
    m.box(a,y+.21,.92,15.52,.92,scale(ashlar,1.08),T.ashlar,u)
    m.box(a,y+13.61,1.09,.25,1.09,cap,T.ashlar,u)
    arch(tile,a,b,y+15.78,y+15.78,.82,.49,1.528)
    const left=add(a,sub(a,p),.276),right=add(b,sub(b,p),.276)
    m.tri(at(right,y+15.98),at(left,y+15.98),at(p,top-.44),slate,T.roof,2,1.4)
    m.beam(at(left,y+15.98),at(p,top-.355),.083,iron,T.metal)
  }
  // The bell mouth remains visible against the open arcade.
  m.box(p,y+14.86,5.28,.36,.42,oak,T.wood,u)
  m.pole(p,y+12.38,1.88,1.18,bronze,T.brass,16,.564)
  m.pole(p,y+12.22,.235,1.32,0x6f5437,T.brass,18,1.09)
  m.pole(p,y+14.21,.72,.208,iron,T.metal)
  m.pole(p,y+11.95,.344,.212,iron,T.metal)
  m.pole(p,top-.51,.51,.142,gold,T.brass,8,.02)
}

function court(tile,f){
  const {u,w,d,centre:p,kind}=f.abbey,main=kind==='court'
  const q=basis(p,u),y=f.structure.start,m=tile.base
  const a=w/2-.14,b=d/2-.14
  // Keep a slab under the paved top all the way to the surveyed edge.
  m.box(p,y-.59,w,.595,d,shadow,T.stone,u)
  m.flat(p,u,y+.012,w,d,0xbbad93,T.paving,w/3.35,d/3.35)
  const rail=(l,r)=>balustrade(tile,l,r,y)
  rail(q(-a,-b),q(a,-b))
  if(main){
    rail(q(-a,-b),q(-a,b))
    rail(q(-a,b),q(-1.51,b))
    rail(q(1.51,b),q(a,b))
    for(const d of [-1,1])rail(q(a,b*d),q(a,15.7+d*1.51))
    // Pale inlay marks the route from the gate to the church door.
    for(const s of [-1,1])m.flat(q(s*1.16,7.2),u,y+.021,.15,29.4,clay,T.tiles,1,21)
  }else{
    rail(q(a,-b),q(a,b))
    rail(q(-a,b),q(a,b))
    for(const d of [-1,1])rail(q(-a,b*d),q(-a,11.75+d*1.51))
  }
  for(const x of [-1,1])for(const z of [-1,1])lantern(tile,q(x*a,z*b),u,y)
}

function gallery(tile,f){
  const [a,b]=f.p,u=unit(sub(b,a)),p=middle(a,b),q=basis(p,u)
  const y=f.structure.start,l=dist(a,b),m=tile.base
  const pitch=(l-2.94)/4
  for(const side of [-1,1])for(let i=0;i<5;i++){
    const x=(i-2)*pitch
    const g=q(x,side*1.51)
    m.pole(g,y,3.971,.186,ashlar,T.ashlar,8,.17)
    m.box(g,y,.54,.414,.54,shadow,T.stone,u)
    m.box(g,y+2.68,.559,.189,.559,cap,T.ashlar,u)
    tile.obstacle(g,u,.54,.54,y,3.964)
    if(i<4)arch(tile,g,q(x+pitch,side*1.51),y+4.128,y+4.128,.38,.506,.915)
  }
  m.flat(p,u,y+.037,l,3.48,0x9f927a,T.tiles,l/2,2)
  roof(tile,p,u,y+4.16,l-.31,3.91,1.03,0x7d5541)
}

function garden(tile,f){
  const {u,w,d,centre:p}=f.abbey,q=basis(p,u),m=tile.base,n=tile.near
  const y=f.structure.start
  m.box(p,y,w,.21,d,0xb2a283,T.stone,u)
  m.flat(p,u,y+.212,w-.32,d-.32,0x65482e,T.gravel,3,6)
  tile.obstacle(p,u,w,d,y,.47)
  for(const s of [-1,1]){
    m.box(q(s*(w/2-.27),0),y+.21,.354,.43,d-.34,0x46542b,T.hedge,u)
    m.box(q(0,s*(d/2-.27)),y+.21,w-.36,.43,.354,0x46542b,T.hedge,u)
  }
  for(let i=-2;i<=2;i++)for(const s of [-1,1]){
    const z=i*2.04,x=s*1.29,kind=(i+(s>0?2:4))%3
    m.box(q(x,z),y+.21,1.93,.31,1.57,[0x657d4d,0x809350,0x78854b][kind],T.hedge,u)
    for(let k=0;k<9;k++){
      const a=q(x+(k%3-1)*.64,z+(Math.floor(k/3)-1)*.551)
      n.pole(a,y+.48,.221+(k%4)*.052,.243,[0xb9a8cc,0xb3be77,0xdee0a3][kind],T.leaf,5,.09)
    }
  }
}

// Blind tracery in the high walls above the single habitable floor.
// The windows at street level still use the ordinary glass and cuts.
function clerestory(tile,f){
  const {u,w,d,centre:p}=f.abbey,y=f.structure.start,m=tile.base,n=tile.near
  const panes=[0x23565e,0x6b3344,0x365e88,0x374f6d,0x8f3939,0x427971]
  for(const s of [-1,1]){
    const wall=add(p,normal(u),d*s/2),axis=u.map(k=>k*s),q=basis(wall,axis)
    const disc=(t,r,angle,h=6.82)=>at(q(Math.cos(angle)*r,t),y+h+Math.sin(angle)*r)
    m.box(q(0,.083),y+3.86,w+.156,.189,.36,cap,T.ashlar,axis)
    m.box(q(0,.073),y+10.22,w+.24,.327,.386,cap,T.ashlar,axis)
    m.box(q(0,.092),y+10.09,w+.19,.156,.317,shadow,T.stone,axis)
    m.beam(disc(.049,0,0),disc(.258,0,0),2.572,cap,T.ashlar,24,2.442,true)
    m.beam(disc(.247,0,0),disc(.29,0,0),2.254,iron,T.metal,24,2.212,true)
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12,b=(i+1)*Math.PI/12
      m.quad(disc(.307,.468,a),disc(.307,2.149,a),disc(.307,2.149,b),disc(.307,.468,b),panes[i%6],T.solid)
      m.beam(disc(.343,.286,a),disc(.343,2.218,a),i%2?.036:.066,i%2?bronze:cap,T.stone)
      for(const r of [1.259,2.164])n.beam(disc(.373,r,a),disc(.373,r,b),.057,r>2?gold:cap,T.stone)
    }
    m.beam(disc(.305,0,0),disc(.391,0,0),.528,gold,T.brass,12,.393,true)
    for(const k of [-1,1])for(const offset of [4.91,8.04,11.21]){
      const x=k*offset,pos=(a,z=.108,r=.78)=>at(q(x+Math.cos(a)*r,z),y+7.931+Math.sin(a)*r*1.47)
      m.box(q(x,.061),y+4.86,1.562,3.084,.09,0x304656,T.pane,axis)
      m.box(q(x,.127),y+4.619,2.061,.254,.38,cap,T.ashlar,axis)
      for(const i of [-1,0,1]){
        m.box(q(x+i*.797,.136),y+4.82,i?.171:.103,3.13,.228,cap,T.stone,axis)
      }
      for(let j=0;j<8;j++){
        const a=j*Math.PI/8,b=(j+1)*Math.PI/8
        m.tri(pos(0,.104,0),pos(a),pos(b),panes[j%6])
        m.beam(pos(a,.224,.824),pos(b,.224,.824),.112,cap,T.stone)
        if(j%2)n.beam(pos(0,.129,0),pos(a,.142),.036,gold,T.brass)
      }
      n.box(q(x,.137),y+6.18,1.58,.109,.098,shadow,T.stone,axis)
      n.box(q(x,.141),y+7.84,1.58,.137,.143,cap,T.stone,axis)
    }
  }
}

function gateway(tile,f){
  const p=f.p[0],{u}=f.abbey,q=basis(p,u),y=f.structure.start,m=tile.base
  for(const side of [-1,1]){
    const g=q(side*3.278,0)
    m.box(g,y,2.433,5.83,4.06,ashlar,T.ashlar,u)
    tile.obstacle(g,u,2.433,4.06,y,5.83)
    for(const k of [-1,1]){
      m.box(q(side*3.278,k*2.052),y+1.92,.547,1.19,.082,iron,T.louver,u)
      m.box(q(side*3.278,k*2.091),y+1.71,.78,.22,.37,cap,T.stone,u)
    }
  }
  arch(tile,q(-2.16,0),q(2.16,0),y+5.83,y+5.83,4.058,1.39,1.462)
  m.box(p,y+5.695,9.18,.277,4.32,cap,T.ashlar,u)
  roof(tile,p,u,y+6.03,9.61,4.68,1.564)
  for(const d of [-1,1]){
    const board=q(0,d*2.064)
    m.box(board,y+4.581,4.52,.862,.116,teal,T.wood,u)
    tile.label(q(0,d*2.126),u,y+4.64,4.41,.73,d>0?f.abbey.name:f.tags.name,teal,d,{ink:pale})
  }
}

function well(tile,f){
  const p=f.p[0],{u}=f.abbey,y=f.structure.start,m=tile.base,q=basis(p,u)
  tile.obstacle(p,u,2.54,2.54,y,2.65)
  m.pole(p,y,.87,1.18,ashlar,T.ashlar,14)
  m.pole(p,y+.857,.167,1.243,cap,T.stone,14)
  m.pole(p,y+1.016,.012,.892,0x24373c,T.water,14)
  for(const s of [-1,1])m.box(q(s*1.245,0),y,.162,2.736,.231,oak,T.wood,u)
  m.beam(at(q(-1.545,0),y+1.721),at(q(1.42,0),y+1.721),.108,oak,T.wood)
  m.pole(q(0,.115),y+1.02,.79,.034,bronze,T.wood)
  roof(tile,p,u,y+2.664,3.18,2.96,.94,clay)
}
function trailhead(tile,f){
  const {u,name}=f.abbey,q=basis(f.p[0],u),m=tile.base,y=f.structure.start
  const site=tile.world.monastery(f.p[0])
  const text=site.steps+' STEPS  /  '+Math.round(site.rise)+' m ASCENT'
  for(const x of [2.212,5.36]){
    m.box(q(x,0),y,.162,2.3,.16,oak,T.wood,u)
    tile.obstacle(q(x,0),u,.16,.16,y,2.3)
  }
  m.box(q(3.786,0),y+.997,3.904,1.213,.14,teal,T.wood,u)
  tile.solid(q(1.834,0),q(5.738,0),y+.99,1.22)
  for(const d of [-1,1]){
    tile.label(q(3.786,d*.077),u,y+1.597,3.764,.564,name,teal,d,{ink:pale})
    tile.label(q(3.786,d*.077),u,y+1.155,3.633,.338,text,teal,d,{ink:gold})
  }
}

export function buildAbbey(tile){
  for(const f of tile.fs){
    if(!f.abbey)continue
    const k=f.abbey.kind
    if(k==='turn')platform(tile,f)
    else if(k==='bridge')crossing(tile,f)
    else if(k==='flight'||k==='shelf-steps')stair(tile,f)
    else if(tile.owns(f.abbey.centre||f.p[0])){
      if(k==='church')clerestory(tile,f)
      else if(k==='belfry')belfry(tile,f)
      else if(k==='court'||k==='shelf')court(tile,f)
      else if(k==='gallery')gallery(tile,f)
      else if(k==='herbs')garden(tile,f)
      else if(k==='gate')gateway(tile,f)
      else if(k==='well')well(tile,f)
      else if(k==='trailhead')trailhead(tile,f)
    }
  }
}
export function abbeySkyline(s,origin,vertex,indices){
  const {put,quad,block}=skylineShapes(origin,vertex,indices)
  for(const f of s.flights){
    const [a,b]=f.p,n=normal(unit(sub(b,a))),[y,z]=f.structure.heights
    const p=(q,x,h)=>put(add(q,n,x),h,ashlar)
    quad(p(a,-1.6,y),p(a,1.6,y),p(b,1.6,z),p(b,-1.6,z))
    for(const side of [-1.6,1.6])quad(p(a,side,y-2),p(b,side,z-2),p(b,side,z+1),p(a,side,y+1))
  }
  const p=s.bell.p[0]
  block(rect(p,s.u,5.88,5.88),s.summit,s.summit+16.11,ashlar,slate)
  block(rect(p,s.u,3.87,3.87),s.summit+16,s.summit+19.1,slate,clay)
}
