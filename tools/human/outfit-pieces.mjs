import {bodyCount} from '../../src/human/outfit-pack.js'
import {fitted} from './outfit-geometry.mjs'
import {comb} from './outfit-groom.mjs'
import {trim} from './outfit-trim.mjs'

export const hairIds=['short01','short02','short03','short04','bob01','bob02','braid01','long01','ponytail01','afro01']
export const range=(n,prefix)=>Array.from({length:n},(_,i)=>prefix+String(i+1).padStart(2,'0'))
export function lashZones({faces}){
  // The adapters carry separate upper and lower strips. Propagate from
  // one upper corner on each eye, even when OBJ vertices are interleaved.
  const upper=new Set([0,125])
  let length=0
  while(upper.size!==length){
    length=upper.size
    for(const face of faces)if(face.some(([i])=>upper.has(i)))for(const [i] of face)upper.add(i)
  }
  if(upper.size!==130)throw Error('Unexpected eyelash topology')
  return v=>upper.has(v)?1:0
}

function topology(obj){
  const links=Array.from({length:obj.coords.length},()=>new Set()),border=new Map()
  for(const face of obj.faces)for(let i=0;i<face.length;i++){
    const a=face[i][0],b=face[(i+1)%face.length][0],key=Math.min(a,b)*65536+Math.max(a,b)
    links[a].add(b);links[b].add(a)
    if(!border.delete(key))border.set(key,[a,b])
  }
  return {links,border}
}

export function hairZones(source,id,base,tile){
  const {links,border}=topology(source.obj)
  return comb(source,id,base,links,border,tile)
}

export function trimLashes(source,base){
  const {links}=topology(source.obj),points=fitted(base,source.shape)
  const upper=lashZones(source.obj)
  // Each of the four lash strips is five vertices deep. Follow the short
  // cross-sections from the eyelid edge to the tip. Keep the eyelid roots
  // in their original cages and shorten the overhang on the lower lid most.
  const corners=[...links.keys()].filter(i=>links[i].size===2)
  const seen=new Set()
  for(const a of corners)if(!seen.has(a)){
    const rows=[new Set([a])],visited=new Set([a])
    for(const layer of rows){
      const next=new Set()
      for(const i of layer)for(const j of links[i])if(!visited.has(j)){next.add(j);visited.add(j)}
      if(next.size)rows.push(next)
    }
    for(const i of visited)seen.add(i)
    const b=[...rows[4]].find(i=>links[i].size===2)
    if(b==null)throw Error('Unknown lash strip')
    const start=points[a][2]<points[b][2]?a:b
    const opposite=start===a?b:a
    const root=[start]
    const allowed=new Set()
    for(const i of visited)if(links[i].size<4)allowed.add(i)
    // The longer edge has > 5 points. Walk both directions from the corner
    // and choose the edge opposite the short row.
    for(const neighbour of links[start]){
      const path=[start,neighbour]
      while(links[path.at(-1)].size!==2){
        const next=[...links[path.at(-1)]].find(i=>allowed.has(i)&&i!==path.at(-2))
        if(next==null||path.includes(next))throw Error('Invalid lash edge')
        path.push(next)
      }
      if(path.at(-1)!==opposite)root.push(...path.slice(1))
    }
    let strip=root
    const applied=new Set(root)
    for(let row=1;row<5;row++){
      const next=strip.map(v=>[...links[v]].find(j=>!applied.has(j)))
      for(let k=0;k<next.length;k++){
        const i=next[k],p=points[i],q=points[root[k]]
        const factor=upper(i)?.45:.54
        for(let j=0;j<3;j++)source.shape.rows[i][6+j]+=factor*(q[j]-p[j])
        applied.add(i)
      }
      strip=next
    }
  }
  return upper
}
const above=y=>([,height])=>height>y
const below=y=>([,height])=>height<y

// Source suits carry a single delete mask and multiple disconnected garments.
// Keep the authored index and trim the mask at the opening of the chosen piece.
export const garments=[
  {id:'shirt',source:'male_casualsuit06',slot:'top',select:v=>v<2822,hidden:above(.65),kind:'jersey'},
  {id:'longshirt',source:'male_casualsuit03',slot:'top',select:v=>v<1613,hidden:above(.65)},
  {id:'vest',source:'male_casualsuit04',slot:'top',select:v=>v<810,
    // Keep the side seam and the back panel under the arm opening
    // inside the source deletion mask. The upper arm stays exposed.
    hidden:([x,y,z])=>y>.81&&y<5.22&&Math.abs(x)<(y<3.81?1.66:y<4.58&&z<-.03?1.61:1.35),kind:'jersey'},
  {id:'pants',source:'male_casualsuit04',slot:'bottom',select:v=>v>=810,hidden:below(1.06)},
  {id:'shorts',source:'female_casualsuit02',slot:'bottom',select:v=>v<1565,hidden:below(.89)},
  {id:'skirt',source:'female_elegantsuit01',slot:'bottom',select:v=>v<395,hidden:()=>false,
    zone:(_,[x,y])=>y< -1.02?128+Math.round(127*Math.max(0,Math.min(1,.5+x/.97))):0},
  {id:'jacket',source:'male_casualsuit05',slot:'outer',select:v=>v<1918||v>2803,
    hidden:above(.51),zone:v=>v>=1545&&v<1918?1:0},
  {id:'coat',source:'male_elegantsuit01',slot:'outer',select:v=>v>=1357,hidden:above(.31)},
  {id:'shoes',source:'shoes02',slot:'feet'},
  {id:'boots',source:'shoes03',slot:'feet'},
  {id:'fedora',source:'fedora01',slot:'hat'},
  {id:'cap',source:'HM08',slot:'hat',kind:'jersey'},
  {id:'undershirt',source:'female_sportsuit01',slot:'top',select:v=>v<871||v>1756,
    hidden:above(3.4),kind:'jersey'},
  {id:'briefs',source:'female_casualsuit02',slot:'bottom',select:v=>v<422||v>=667&&v<1565,
    hidden:below(.89),kind:'jersey'}
]

// Cut the sleeves back by complete edge loops; trimming by x alone produces
// a serrated edge on raised arms. Only the sleeve openings have all points
// more than 19 cm from the center in this source shirt.
function cutSleeves(obj,positions){
  const edges=new Map()
  for(const f of obj.faces)for(let i=0;i<f.length;i++){
    const a=f[i][0],b=f[(i+1)%f.length][0],key=Math.min(a,b)*65536+Math.max(a,b)
    if(!edges.delete(key))edges.set(key,[a,b])
  }
  function trimRings(depth,match){
    let rim=new Set()
    for(const edge of edges.values())if(edge.every(i=>match(...positions[i])))
      for(const i of edge)rim.add(i)
    for(let row=0;row<depth;row++){
      const next=new Set()
      obj.faces=obj.faces.filter(face=>{
        if(!face.some(([i])=>rim.has(i)))return true
        for(const [i] of face)if(!rim.has(i))next.add(i)
        return false
      })
      rim=next
    }
  }
  trimRings(5,(x,y)=>Math.abs(x)>1.9&&y>3)
  trimRings(3,(x,y)=>Math.abs(x)<1&&y>5)
}

export function tailor(item,base){
  if(item.id==='pants'){
    // The source deletion mask stops in the middle of the calf. Under
    // simplification a long edge can then cross the back of the trousers.
    // Extend the covered ring in source decimetres, well above the cuff.
    const covered=new Set(item.shape.hide)
    for(let i=0;i<bodyCount;i++){
      const y=base[i][1]
      if(y< -5&&y> -6.4)covered.add(i)
    }
    item.shape.hide=[...covered]
  }
  if(item.id==='vest')cutSleeves(item.obj,fitted(base,item.shape))
  if(item.slot==='top'&&item.kind==='jersey')trim(item,base)
  if(item.id==='skirt'){
    const points=fitted(base,item.shape)
    for(let i=0;i<points.length;i++){
      const [x,y,z]=points[i],row=item.shape.rows[i]
      const clearance=.041+.087*Math.max(0,Math.min(1,(.45-y)*.67))
      row[6]+=x*clearance
      row[8]+=(z-.14)*clearance
    }
  }
  return item
}

// Sample adult HM08 triangles by area. These are rest-space distances
// in the source mesh. Translate the whole lock with its barycentric root.
export function facialHair({coords,faces}){
  const obj={faces:[],uv:[[0,1],[1,1],[1,0],[0,0]]},rows=[],zones=[]
  const scale=[5399,11998,.148,791,881,.23298,962,5320,.19221]
  let seed=240124
  const sample=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const fade=(x,a,b)=>{
    const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
    return t*t*(3-2*t)
  }
  const bell=x=>Math.exp(-x*x)
  // Depth-writing translucent cards need the shorter foundation first.
  // Group by layer so every detail level keeps all three lengths.
  const locks=[[],[],[]]

  function seedTriangle(a,b,c){
    const p=coords[a],q=coords[b],r=coords[c]
    if(p[1]<5.9||p[1]>7.88||p[2]<.28)return
    const u=q.map((v,i)=>v-p[i]),v=r.map((v,i)=>v-p[i])
    let nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0]
    const area=Math.hypot(nx,ny,nz)
    if(area<1e-8||nx*p[0]+nz*(p[2]-.71)<0)return
    nx/=area;ny/=area;nz/=area
    const lipBand=p[1]>6.49&&p[1]<6.91&&Math.abs(p[0])<.32&&p[2]>1.345
    const count=Math.floor(area*(lipBand?2200:1508)+sample())
    for(let j=0;j<count;j++){
      const edge=Math.sqrt(sample()),a1=1-edge,b1=edge*sample(),c1=edge-b1
      const x=a1*p[0]+b1*q[0]+c1*r[0],y=a1*p[1]+b1*q[1]+c1*r[1],z=a1*p[2]+b1*q[2]+c1*r[2]
      const ax=Math.abs(x),side=Math.sign(x)
      if(y<6.1||y>7.71||z<.65||ax>.747)continue

      // Twin rounded lobes follow the upper lip. Soften the philtrum and
      // fan out gradually towards the corners of the lips.
      const corner=fade(ax,.102,.329)
      const top=6.78+.013*bell((ax-.116)/.092)-.092*corner
      const lip=6.687+.016*bell((ax-.08)/.07)-.119*corner
      const moustache=z>1.304&&nz>.18?fade(y,lip-.017,lip+.021)*fade(y,top+.014,top-.019)*fade(ax,.368,.296):0
      const chin=6.424+.12*fade(ax,.115,.297)+.056*bell(ax/.093)
      const cheek=6.574+.359*fade(ax,.26,.747)+.014*Math.sin(x*14)
      const line=chin+(cheek-chin)*fade(ax,.19,.32)
      const jaw=fade(y,line+.044,line-.054)*fade(z,1.125-.68*ax,1.257-.66*ax)
      const ear=fade(z,.68,.747)*fade(z,1.023+.121*fade(y,7.13,6.81),.867+.106*fade(y,7.12,6.91))
      const burns=fade(ax,.553,.64)*fade(ax,.747,.698)*fade(y,6.62,6.89)*fade(y,7.71,7.41)*ear
      const density=Math.max(moustache,jaw*.819,burns*.799)
      if(sample()>density)continue
      const goatee=ax<.306-.064*fade(y,6.48,6.17)+.021*(sample()-.5)
      const zone=burns>jaw&&y>6.71+.58*(z-.688)+.088*sample()?1:moustache>jaw?2:goatee?3:4
      const lipHair=zone===2,temple=zone===1
      const root=[a,b,c,a1,b1,c1]
      const layer=sample()<.53?0:sample()<.84?1:2
      const width=(layer===0?.034:.02)+sample()*.011
      const size=lipHair?.072:temple?.086:.156-.042*fade(ax,.215,.57)
      const length=size*[.54,1,1.207][layer]*(.84+.31*sample())*(.7+.3*density)*(.77+.23*fade(y,6.13,6.3))
      const curl=.12*Math.sin(38*x+13*z+16*y)+.064*Math.sin(83*x-27*y)
      const tilt=(lipHair?.435*Math.tanh(x*12):temple?-.081*side:-.4*Math.tanh(x*5))+curl+(sample()-.5)*.33
      const tangent=Math.max(.1,Math.hypot(nx,nz))
      const face=[]
      for(let k=0;k<4;k++){
        const tip=k>=2,dx=(k===0||k===3?-1:1)*width*(tip?.81:1)
        const t=tip?length:-.006,across=dx+t*tilt
        const rise=tip?[.005,.013,.018][layer]:(lipHair?.009:.003)
        const lift=rise+t*(.216+.32*ny)
        const off=[across*nz/tangent+nx*lift,-t,nz*lift-across*nx/tangent]
        face.push([rows.length,k])
        rows.push([...root,...off]);zones.push(zone)
      }
      locks[layer].push(face)
    }
  }
  for(const f of faces){
    if(f.some(([i])=>i>=bodyCount))continue
    seedTriangle(f[0][0],f[1][0],f[2][0])
    if(f.length===4)seedTriangle(f[0][0],f[2][0],f[3][0])
  }
  obj.faces=locks.flat()
  return {obj,shape:{rows,scale,hide:[]},zone:v=>zones[v]}
}
