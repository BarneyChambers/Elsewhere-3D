import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {sweptEave} from './chinese-roofs.js'

// Fit two or three ordinary windows along a detached homestead flank.
// Corner bays hold rain heads, pipes and barrels. Missing ground cuts
// signal a garage or other use even when the car enters on another wall.
export function villageShade(f,a,w){
  if(a.lane!=='village'||!w.home||!w.open||!w.pitched||w.front||Math.abs(w.facing)>.05||
    w.store||w.title||w.plaza||w.bay||w.dock||w.posts?.length||w.gap<1.69||w.cols<4||
    f.p.length!==4||f.holes?.length||f.wing||f.split||f.tags.name||f.tags.artwork_type)return
  const key=(a.seed>>>6)^(a.block>>>10)^w.index*1009
  if((key>>>8)%4===3)return
  const bays=w.windows.filter(o=>!o.level)
  if(bays.length!==w.cols||w.holes.length!==w.cols||w.holes.some(o=>o.door))return
  const h=w.y+Math.min(w.dy-.304,3.01,w.top-w.y-.445)
  const available=bays.map((o,j)=>j>0&&j<w.cols-1&&!o.retail&&o.base+o.h<h-.451&&
    w.holes.some(c=>c.x===o.x&&c.w===o.w&&!c.boards?.length))
  const choice=2+((key>>>1)&1)
  for(let count=choice;count>=2;count--){
    const n=w.cols-count-1
    for(let i=0;i<n;i++){
      const first=1+((key>>>14)+i)%n,last=first+count-1
      if(!available.slice(first,last+1).every(Boolean))continue
      const l=bays[first].x-bays[first].w*.5-.414
      const r=bays[last].x+bays[last].w*.5+.414
      if(l<1||r>w.len-1)continue
      const posts=[l+.18]
      for(let j=first;j<last;j++){
        const left=bays[j],right=bays[j+1]
        posts.push((left.x+left.w*.5+right.x-right.w*.5)*.5)
      }
      posts.push(r-.18)
      if(posts.some(x=>bays.some(o=>Math.abs(o.x-x)<o.w*.5+.213)))continue
      const {hot,humid,port,frozen,mountain}=a.city
      const woven=!!(hot||humid||port)&&!frozen&&!mountain&&(key>>>11)%4!==0
      const depth=Math.min(w.gap*.433,(woven?.818:.691)+.047*(key%3))
      const roomy=bays.every(o=>Math.abs(o.x-posts[1])>o.w*.5+.396)
      const harvest=roomy&&(key>>>7)%3===0?posts[1]:undefined
      return {key,l,r,h,posts,depth,woven,harvest,lift:.133+.027*a.variant}
    }
  }
}

// Reed mats bow between paired bamboo outriggers. Each bay has its own
// roller and tied edges, with a small gap between neighbouring mats.
function reedBlinds(tile,w,s){
  const m=tile.base,n=tile.near,{h,posts,key,depth}=s
  const cane=[0xdcb072,0xb98f52,0xa48854,0xc2a271][(key>>>14)%4]
  const cord=0x504334
  const folds=[[.093,.015],[depth*.38,.126],[depth*.68,.202],[depth-.086,.227]]
  const pt=(x,[z,b],t=0)=>at(w.q(x,z),h-b+t)
  m.beam(pt(s.l,folds[0]),pt(s.r,folds[0]),.052,0x80603b,T.wood,6,.052,true)
  for(let j=1;j<posts.length;j++){
    const l=j===1?s.l:posts[j-1]+.025,r=j===posts.length-1?s.r:posts[j]-.025
    const straw=scale(cane,1-.043*((key+j)%3)),run=depth-.179
    for(let i=1;i<folds.length;i++){
      const a=folds[i-1],b=folds[i]
      m.quad(pt(l,a),pt(r,a),pt(r,b),pt(l,b),straw,T.louver,1,(b[0]-a[0])/run,null,0,(a[0]-.093)/run)
      for(const x of [l+.165,r-.165]){
        n.quad(pt(x,a,.008),pt(x+.041,a,.008),pt(x+.041,b,.008),pt(x,b,.008),cord,T.cloth)
      }
    }
    const rim=folds.at(-1)
    m.beam(pt(l,rim),pt(r,rim),.078,straw,T.wood,8,.078,true)
    for(const x of [l+.185,r-.145])n.beam(pt(x-.025,rim),pt(x+.025,rim),.082,cord,T.cloth,8)
  }
}

function brackets(tile,a,w,s){
  const {h,l,r,depth:d,posts,lift,woven}=s,m=tile.base,n=tile.near
  const end=Math.min(1.07,(r-l)*.211)
  for(const x of posts){
    const up=lift*Math.max(0,1-Math.min(x-l,r-x)/end)
    // Meet the actual bend in the soffit, including the raised ends.
    const arm=woven?d*.68:d*.47
    const tip=h-(woven?.235:d*.171+.128-up*.47*.47)-.031
    const foot=h-.573,wood=scale(a.ink,1.32)
    const pt=(z,y)=>at(w.q(x,z),y)
    m.box(w.q(x,.076),foot-.024,.143,h-foot-.037,.149,wood,T.wood,w.u)
    m.beam(pt(.104,foot+.034),pt(arm,tip),.047,a.ink,T.wood,4,.061)
    n.beam(pt(.079,tip),pt(arm+.04,tip),.043,wood,T.wood,4,.043,true)
    n.box(w.q(x,.083),foot-.074,.191,.083,.187,a.ink,T.wood,w.u,true)
    if(woven)n.beam(pt(.097,h-.086),pt(arm,tip),.036,wood,T.wood,5)
  }
}

// Tie small bundles of peppers or maize on the free masonry either
// side of a bracket. Keep the tips above the walkway and off the glazing.
function harvestRail(n,w,s){
  const {harvest:x,depth:d,h,key}=s
  const z=d*(s.woven?.68:.47),y=h-.294
  const pt=(dx,drop,dz=0)=>at(w.q(x+dx,z+dz),y-drop)
  n.beam(pt(-.282,0),pt(.282,0),.027,0x92613a,T.wood,5,.027,true)
  const corn=(key&2)!==0
  for(const side of [-1,1]){
    const t=side*.19
    n.beam(pt(t-.019,0),pt(t+.019,0),.031,0x967144,T.cloth,5)
    n.beam(pt(t,0),pt(t,.196),.009,0x967144,T.cloth,4)
    for(let i=0;i<4;i++){
      const b=.034+.047*i,angle=i*1.76+side*.71
      const dx=Math.cos(angle)*.079,dz=Math.sin(angle)*.07
      const size=.141+.011*((i+key+side)%4)+(corn?.027:0)
      const stalk=pt(t,b),tip=pt(t+dx,b+size,dz)
      const c=corn?[0xd99025,0xe1ac3b][i%2]:[0x932315,0xc1381c][i%2]
      const ring=(d,k,r)=>{
        const x=t+dx*k,z=dz*k
        return [pt(x-r,b+d,z),pt(x,b+d,z+r),pt(x+r,b+d,z),pt(x,b+d,z-r)]
      }
      const a=ring(.035,.472,corn?.035:.029),end=ring(size*.776,.938,corn?.031:.016)
      for(let j=0;j<4;j++){
        const k=(j+1)%4
        n.tri(stalk,a[j],a[k],corn?0xb19954:0x68713c,T.cloth)
        n.quad(a[j],a[k],end[k],end[j],c,corn?T.louver:T.cloth,1,.643)
        n.tri(end[k],end[j],tip,c,T.cloth)
      }
    }
  }
}

// Trees, roadside posts and signs arrive after the buildings. Their
// final positions take precedence over an optional domestic awning.
function occupied(tile,{q,u,out,y},{l,r,depth,h}){
  const p=q(0,0)
  const along=(v,axis)=>(v[0]-p[0])*axis[0]+(v[1]-p[1])*axis[1]
  for(const o of tile.solids){
    if(o.y>h+.09||o.y+o.h<h-.75)continue
    const pad=o.sign?1.46:o.r+(o.tree?.19:.057)
    const x=along(o.a,u),t=o.a===o.b?x:along(o.b,u)
    if(Math.max(x,t)<l-pad||Math.min(x,t)>r+pad)continue
    const a=along(o.a,out),b=o.a===o.b?a:along(o.b,out)
    // The host wall itself owns the glazing cut and receives the brackets.
    if(o.glazing&&Math.abs(a)+Math.abs(b)<.002)continue
    if(Math.max(a,b)>-pad&&Math.min(a,b)<depth+pad)return true
  }
  for(const fixture of tile.fixtures){
    if(!fixture.p||fixture.y<y-.26||fixture.y>h+.41)continue
    const x=along(fixture.p,u),z=along(fixture.p,out)
    if(x>l-.39&&x<r+.39&&z>-.075&&z<depth+.39)return true
  }
  return false
}

export function villageSide(tile,f,a,w){
  const s=villageShade(f,a,w)
  if(!s)return
  const {q}=w,{l,r,h,depth:d,lift}=s
  // A steep shoulder can rise between the posts. Allow for the
  // full bundle and the roller before accepting the lowest clearance.
  const steps=Math.ceil(r-l)
  for(let j=0;j<=steps;j++)for(const z of [.079,d]){
    if(tile.h(q(l+(r-l)*j/steps,z))>h-.719-2.12)return
  }
  ;(tile.exteriorDetails??=[]).push(t=>{
    if(occupied(t,w,s))return
    if(s.woven)reedBlinds(t,w,s)
    else sweptEave(t,{...w,flare:0,cover:T.greyTile},(l+r)*.5,r-l,h,d,lift,a.roof,a.ink)
    brackets(t,a,w,s)
    if(s.harvest)harvestRail(t.near,w,s)
  })
}
