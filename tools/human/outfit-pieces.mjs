import {fitted} from './outfit-geometry.mjs'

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

export function hairZones(source,base){
  const {links,border}=topology(source.obj),points=fitted(base,source.shape)
  const zones=new Uint8Array(links.length)
  // Only feather the edge of the continuous scalp. Floating wisps and
  // small cards already have a soft alpha authored into the diffuse map.
  const island=new Set(),seen=new Set()
  for(let i=0;i<links.length;i++)if(!seen.has(i)){
    const connected=new Set([i])
    for(const j of connected){
      seen.add(j)
      for(const sibling of links[j])connected.add(sibling)
    }
    if(connected.size>270)for(const j of connected)island.add(j)
  }
  for(const edge of border.values())for(const i of edge){
    const [,y,z]=points[i]
    if(island.has(i)&&y>6.78&&z>.37){
      zones[i]=2
      for(const j of links[i])if(!zones[j])zones[j]=1
    }
  }
  return (v,p)=>zones[v]*64+Math.round(Math.max(0,Math.min(1,(7.4-p[1])/2))*63)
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
    hidden:([x,y])=>y>.81&&Math.abs(x)<1.84,kind:'jersey'},
  {id:'pants',source:'male_casualsuit04',slot:'bottom',select:v=>v>=810,hidden:below(1.06)},
  {id:'shorts',source:'female_casualsuit02',slot:'bottom',select:v=>v<1565,hidden:below(.89)},
  {id:'skirt',source:'female_elegantsuit01',slot:'bottom',select:v=>v<395,hidden:below(1.47)},
  {id:'jacket',source:'male_casualsuit05',slot:'outer',select:v=>v<1918||v>2803,
    hidden:above(.51),zone:v=>v>=1545&&v<1918?1:0},
  {id:'coat',source:'male_elegantsuit01',slot:'outer',select:v=>v>=1357,hidden:above(.31)},
  {id:'shoes',source:'shoes02',slot:'feet'},
  {id:'boots',source:'shoes03',slot:'feet'},
  {id:'fedora',source:'fedora01',slot:'hat'},
  {id:'cap',source:'fedora01',slot:'hat',kind:'jersey'},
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
  let rim=new Set()
  for(const edge of edges.values())if(edge.every(i=>Math.abs(positions[i][0])>1.9&&positions[i][1]>3))
    for(const i of edge)rim.add(i)
  for(let row=0;row<3;row++){
    const next=new Set()
    obj.faces=obj.faces.filter(face=>{
      if(!face.some(([i])=>rim.has(i)))return true
      for(const [i] of face)if(!rim.has(i))next.add(i)
      return false
    })
    rim=next
  }
}

export function tailor(item,base){
  if(item.id==='vest')cutSleeves(item.obj,fitted(base,item.shape))
  if(item.id==='cap'){
    const points=fitted(base,item.shape)
    for(let i=0;i<points.length;i++){
      const [x,y,z]=points[i],row=item.shape.rows[i]
      const back=Math.max(0,Math.min(1,(1.52-z)*1.5)),rim=Math.max(0,Math.min(1,(8.1-y)*3))
      row[6]-=back*rim*x*.19
      row[7]-=Math.max(y-8,0)*.13
      row[8]+=rim*(.23*(1-back)-.13*back*(z-.5))
    }
  }
  return item
}

// Generate short overlapping cards directly on the adult HM08 face. Each
// root is a triangle coordinate instead of a floating point in head space.
export function facialHair({coords,faces}){
  const obj={faces:[],uv:[[0,1],[1,1],[1,0],[0,0]]},rows=[],zones=[]
  const scale=[5399,11998,.148,791,881,.23298,962,5320,.19221]
  let seed=240124
  const sample=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)

  function seedTriangle(a,b,c){
    const p=coords[a],q=coords[b],r=coords[c]
    if(p[1]<5.9||p[1]>7.65||p[2]<.28)return
    const u=q.map((v,i)=>v-p[i]),v=r.map((v,i)=>v-p[i])
    let nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0]
    const area=Math.hypot(nx,ny,nz)
    if(area<1e-8||nx*p[0]+nz*(p[2]-.71)<0)return
    nx/=area;ny/=area;nz/=area
    // Sample by area across both triangles, classifying each root at its
    // own location. A whole polygon never switches on at the beard edge.
    const count=Math.round(area*1090+sample()-.5)
    for(let j=0;j<count;j++){
      const edge=Math.sqrt(sample()),a1=1-edge,b1=edge*sample(),c1=edge-b1
      const x=a1*p[0]+b1*q[0]+c1*r[0],y=a1*p[1]+b1*q[1]+c1*r[1],z=a1*p[2]+b1*q[2]+c1*r[2]
      const ax=Math.abs(x),side=Math.sign(x)
      if(y<6.13||y>7.52||z<.53||z<1.26-.79*ax||ax>.73)continue
      const drift=(sample()-.5)*.052
      const moustache=y>6.724-.39*ax&&y<6.828-.34*ax+drift&&ax<.338&&z>1.29&&nz>.18
      const chin=ax<.31&&y<6.433+.46*ax+.083*Math.exp(-180*x*x)+drift
      const burns=ax>.54&&z<.935+drift&&z>.534&&y>6.65
      const cheek=y<6.465+.71*ax+drift&&(ax>.278||chin)&&z>.69
      const zone=burns?1:moustache?2:chin?3:cheek?4:0
      if(!zone)continue
      const refs=[a,b,c,a1,b1,c1],ratio=(sample()-.5)*.31
      const width=.021+sample()*.017,length=(moustache?.073:burns?.097:.15)*(.72+.46*sample())
      const tilt=side*(moustache?.81:burns?.05:-.21)+ratio
      const tangent=Math.max(.1,Math.hypot(nx,nz))
      const face=[]
      for(let k=0;k<4;k++){
        const tip=k>=2,dx=(k===0||k===3?-1:1)*width*(tip?.76:1)
        const t=tip?length:-.012,across=dx+t*tilt
        const lift=(tip?.019:.006)+t*(.25+.37*ny)
        const off=[across*nz/tangent+nx*lift,-t,nz*lift-across*nx/tangent]
        face.push([rows.length,k])
        rows.push([...refs,...off]);zones.push(zone)
      }
      obj.faces.push(face)
    }
  }
  for(const f of faces){
    if(f.some(([i])=>i>=13380))continue
    seedTriangle(f[0][0],f[1][0],f[2][0])
    if(f.length===4)seedTriangle(f[0][0],f[2][0],f[3][0])
  }
  return {obj,shape:{rows,scale,hide:[]},zone:v=>zones[v]}
}
