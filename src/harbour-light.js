import {TAU,at,add,dir,normal,random,hash,scale,segments,dist2} from './geo.js'
import {Batch,STRIDE,T} from './mesh.js'
import {stoneProfile} from './talus.js'

const iron=0x31393b,white=0xd0c9b6,red=0xa74c3a
const height=f=>+f.tags.height||22

// The close mesh, distant silhouette and their reflected views share
// exactly the same rings and paint breaks. These marks occupy two spare
// skyline codes between crown corners (8..71) and tidal samples (80+).
function lighthouse(m,p,y,h){
  for(let i=0;i<5;i++)m.pole(p,y+h*.18*i,h*.18,3.5-i*.31,i%2?red:white,T.plaster,14,3.5-(i+1)*.31)
  m.pole(p,y-.55,1.09,3.47,0x5b615d,T.ashlar,14,3.49)
  m.pole(p,y+h*.9,.62,3.2,iron,T.metal,14)
  m.pole(p,y+h*.9+.62,h*.1,1.58,0xfce0a1,T.harbourLamp,14)
  m.pole(p,y+h+.62,1.56,2.23,0x434742,T.metal,14,.14)
}

export function harbourLight(tile,f){
  const p=f.p[0],y=tile.h(p),h=height(f),m=tile.base
  lighthouse(m,p,y,h)
  const ledge=y+.9*h+.62
  // A slender gallery and mullions leave the amber lamp visible from
  // every approach without a flashing light or an extra render pass.
  for(let i=0;i<14;i++){
    const u=dir(i*TAU/14),v=dir((i+1)*TAU/14)
    const a=add(p,u,2.97),b=add(p,v,2.97)
    m.pole(a,ledge,1.04,.049,iron,T.metal,4)
    m.pole(add(p,u,1.58),ledge,h*.1,.065,iron,T.metal,4)
    for(const rise of [.49,1.04])m.beam(at(a,ledge+rise),at(b,ledge+rise),.043,iron,T.metal,4)
    if(i%2===0)m.beam(at(add(p,u,1.99),ledge-1.32),at(a,ledge-.58),.093,iron,T.metal,4)
  }
  m.pole(p,y+h+2.18,.86,.053,iron,T.metal,5)
  tile.solid(p,p,y,h,null,3.41)
  tile.lights.push({p,y:ledge+.05*h,kind:'lamp',marine:true})
}

function distantLight(f,origin,base,vertex,indices){
  const p=f.p[0]
  if(dist2(p,origin)>1640**2)return
  const mesh=new Batch(origin)
  lighthouse(mesh,p,base(p),height(f))
  const data=mesh.data
  let first
  for(let i=0;i<mesh.n;i++){
    const k=i*STRIDE,material=data[k+8],tint=data[k+9]
    const colour=material===T.plaster?scale(tint,.658):tint
    const index=vertex(data[k],data[k+1],data[k+2],colour,material===T.harbourLamp?73:74)
    first??=index
  }
  for(const i of mesh.indices)indices.push(first+i)
}

// The same station and random stream as the boulders in ways(). Carry
// only their mass and colour into the chart. Each stone costs fifteen faces.
function distantWall(f,seed,origin,box,base,vertex,indices){
  segments(f,box,(a,b,u,v,start,end,len,k)=>{
    for(let x=Math.floor(start/4)*4;x<end;x+=4){
      const p=add(a,u,x),y=base(p),r=random(hash(f.id+'/'+k+'/'+x,seed))
      const size=r(.65,1.52),{axis,h,c}=stoneProfile(r,size)
      const side=normal(axis)
      const put=(along,out,rise,tint)=>vertex(p[0]-origin[0]+(axis[0]*along+side[0]*out)*size,
        y+rise*h,p[1]-origin[1]+(axis[1]*along+side[1]*out)*size,tint,74)
      const top=put(.04,.02,1,c),low=scale(c,.69)
      for(let i=0;i<5;i++){
        const [a,b]=dir(TAU*i/5)
        put(a*.98,b*.76,-.09,low)
        put(a*.74,b*.53,.66,c)
      }
      for(let i=0;i<5;i++){
        const left=top+1+i*2,right=top+1+(i+1)%5*2
        indices.push(left,left+1,right+1,left,right+1,right,left+1,top,right+1)
      }
    }
  })
}

export function harbourSkyline(fs,seed,origin,box,base,vertex,indices){
  for(const f of fs){
    // The reclaimed lowlands and the container terminal have their
    // own engineered elevations and dedicated landmark silhouettes.
    if(f.polder||f.port||f.isle||f.hydro||f.abbey||f.delta)continue
    if(f.kind==='point'&&f.tags.man_made==='lighthouse')distantLight(f,origin,base,vertex,indices)
    if(f.kind==='line'&&f.tags.man_made==='breakwater')distantWall(f,seed,origin,box,base,vertex,indices)
  }
}
