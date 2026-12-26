import {sections} from './isle-craft.js'
import {add,area,bounds,dist,inShape} from './geo.js'

// Use the walkable survey, never the cropped chart line. The same
// section builder that lays the joists supplies the two mitred edges.
// Collapse only straight runs between the joints.
const complete={owns:()=>true},cache=new WeakMap()
const straight=(a,b,p)=>Math.abs((b[0]-a[0])*(p[1]-b[1])-(b[1]-a[1])*(p[0]-b[0]))<.000001
function extend(edge,p){
  const a=edge.at(-2),b=edge.at(-1)
  if(a&&straight(a,b,p))edge.pop()
  edge.push(p)
}
function closeRing(edge){
  edge.pop()
  if(edge.length>3&&straight(edge.at(-1),edge[0],edge[1]))edge.shift()
}
function strip(s,plan){
  const kind=plan?.glass?'glass':plan?.role||s.kind
  if(kind!=='glass'&&kind!=='arcade'&&kind!=='gallery'&&kind!=='bore'&&kind!=='tunnel')return
  const radius=(plan?.width??2*s.r)*.5+.42
  const left=[],right=[]
  let base=Infinity,high=-Infinity
  sections(complete,s,kind==='glass'||kind==='arcade'?5:8,e=>{
    base=Math.min(base,e.h,e.y);high=Math.max(high,e.h,e.y)
    if(!left.length){
      left.push(add(e.a,e.left,-radius))
      right.push(add(e.a,e.left,radius))
    }
    extend(left,add(e.b,e.right,-radius))
    extend(right,add(e.b,e.right,radius))
  })
  if(left.length<2)return
  let p,holes,grade
  if(dist(s.p[0],s.p.at(-1))<.001){
    // A cloister wraps an open garden. Avoid a pair of crossing edges
    // between the two rings where the survey loops back on itself.
    closeRing(left);closeRing(right)
    const outside=Math.abs(area(left))>Math.abs(area(right))
    p=outside?left:right;holes=[outside?right:left]
  }else p=left.concat(right.reverse())
  const box=bounds(p)
  if(high>base&&s.p.length===2){
    // Both ends of the graded gallery must stay open above their roof.
    const [a,b]=s.p,[h,y]=s.structure.heights
    const k=(y-h)/dist(a,b)**2
    grade=[(b[0]-a[0])*k,(b[1]-a[1])*k]
    base=high=h+grade[0]*(box[0]-a[0])+grade[1]*(box[1]-a[1])
  }
  const top=high+(kind==='arcade'?4.15:kind==='glass'?3.4:5.55)+.37
  // The glazed crossing has a second footpath underneath. A road on
  // top of a buried bore must still get rain.
  return {walk:kind,p,holes,box,grade,top,low:base-(kind==='glass'?8:.65),high:top-.4}
}

// Two same-height bores can cross. Union their parallel-sided soffits
// once so the junction is dry and each of the four corners remains open.
function junction(a,b){
  if(a.walk!=='bore'||b.walk!=='bore'||a.top!==b.top||a.grade||b.grade)return
  for(const r of [a,b]){
    if(r.p.length!==4||r.holes)return
    const [l,n,h,s]=r.box
    if(!r.p.every(([x,z])=>(x===l||x===h)&&(z===n||z===s)))return
  }
  const [east,south]=a.box[0]<b.box[0]?[a.box,b.box]:[b.box,a.box]
  const [w,n,e,s]=east,[l,t,r,h]=south
  if(!(w<l&&r<e&&t<n&&s<h))return
  const p=[[w,n],[l,n],[l,t],[r,t],[r,n],[e,n],[e,s],[r,s],[r,h],[l,h],[l,s],[w,s]]
  return {...a,p,box:bounds(p),cross:[east,south]}
}
export function walkShelters(d){
  const previous=cache.get(d)
  if(previous)return previous
  const roofs=[],plans=new Map()
  for(const f of d.features||[])if(f.isle)plans.set(f.id,f)
  for(const s of d.surfaces)if(s.isle){
    const source=plans.get(s.id),plan=source?.isle
    if(s.kind==='hall'){
      // The occupied storey is a room. Only claim the uncovered street
      // underneath a projecting workshop or a shared upper span here.
      const {p,box,holes}=s,level=s.structure.start
      roofs.push({walk:'hall',p,box,holes,top:level+(plan?.height||0),low:level-8,high:level-.46})
    }else if(s.r){
      const roof=strip(s,plan)
      if(!roof)continue
      roof.name=source?.tags?.name
      let combined
      if(roof.walk==='bore')for(let i=0;i<roofs.length;i++){
        combined=junction(roofs[i],roof)
        if(combined){roofs[i]=combined;break}
      }
      if(!combined)roofs.push(roof)
    }
  }
  cache.set(d,roofs)
  return roofs
}
export function coveredWalk(d,p,y,view){
  if(!d?.isles||!d.surfaces?.length)return
  let near,best=36
  for(const r of walkShelters(d)){
    const b=r.box,level=r.grade?y-r.grade[0]*(p[0]-b[0])-r.grade[1]*(p[1]-b[1]):y
    if(level<r.low||level>=r.high)continue
    if(inShape(p,r))return r
    if(!view)continue
    if(view.aim?.p&&inShape(view.aim.p,r)){near=r;best=-1;continue}
    const dx=Math.max(b[0]-p[0],p[0]-b[2],0),dz=Math.max(b[1]-p[1],p[1]-b[3],0)
    const d2=dx*dx+dz*dz
    if(d2<best){best=d2;near=r}
  }
  return near
}

// Island road and paving ribbons sit just above the survey datum.
// A print on the survey itself would disappear beneath the visible deck.
const paved=new Set(['path','arcade','gallery','bore','tunnel'])
export function deckHeight(g,p){
  if(!g.space.get?.(p)?.isles)return
  const floor=g.space.publicFloor(p,g.y)
  if(floor?.kind==='viaduct')return floor.y+.062
  if(floor&&paved.has(floor.kind))return floor.y+.084
}
export function printHeight(g,p,inside=false){
  return inside?g.space.ground(p,g.y):deckHeight(g,p)??g.space.height(p,g.y)
}
