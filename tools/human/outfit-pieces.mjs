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
  for(const f of faces){
    if(f.some(([i])=>i>=13380))continue
    const [a,b,c]=f.map(([i])=>i),p=coords[a],q=coords[b],r=coords[c]
    const x=(p[0]+q[0]+r[0])/3,y=(p[1]+q[1]+r[1])/3,z=(p[2]+q[2]+r[2])/3
    const ax=Math.abs(x),side=Math.sign(x)
    if(y<6.12||y>7.49||z<.44||z<1.38-.8*ax||ax>.735)continue
    const moustache=y>6.72-.45*ax&&y<6.83-.42*ax&&ax<.305&&z>1.33
    const chin=ax<.284&&y<6.42+.16*ax
    const burns=ax>.55&&z<1.09&&y>6.67
    const jaw=y<6.455+.69*ax&&(ax>.27||chin)&&z>.69
    const zone=burns?1:moustache?2:chin?3:jaw?4:0
    if(!zone)continue
    const u=q.map((v,i)=>v-p[i]),v=r.map((v,i)=>v-p[i])
    const nx=u[1]*v[2]-u[2]*v[1],nz=u[0]*v[1]-u[1]*v[0]
    if(nx*x+nz*(z-.71)<0)continue
    const n=Math.max(1,Math.min(9,Math.round(Math.hypot(nx,nz)*750)))
    for(let j=0;j<n;j++){
      const a1=sample(),b1=(1-a1)*sample(),refs=[a,b,c,a1,b1,1-a1-b1]
      const width=.031+sample()*.019,length=(moustache?.065:burns?.115:.185)*(.81+.32*sample())
      const tilt=side*(moustache?.74:burns?.07:-.17),sx=Math.max(.12,1-ax*1.18),sz=-1.25*x
      const face=[]
      for(let k=0;k<4;k++){
        const dx=k===0||k===3?-width:width,t=k>=2?length:0,lift=.009+t*.21
        const off=[(dx+t*tilt)*sx-sz*lift,.016-t,(dx+t*tilt)*sz+sx*lift]
        face.push([rows.length,k])
        rows.push([...refs,...off]);zones.push(zone)
      }
      obj.faces.push(face)
    }
  }
  return {obj,shape:{rows,scale,hide:[]},zone:v=>zones[v]}
}
