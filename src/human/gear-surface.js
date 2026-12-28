import {Vector3} from 'three'

// Sample the fitted garment in rest space. Build only the bands actually
// needed by a contact and discard them with the temporary tailor. A needle
// through a jacket must not attach a pocket to the sleeve in front of it.
export class ClothSurface{
  constructor(pose,outfit){
    this.cloth=outfit?.group.getObjectByName('HM08 cloth')?.geometry
    this.pose=pose
    this.stitches=[]
  }

  index(){
    const {position,skinIndex}=this.cloth.attributes
    const groups=this.pose.nodes.map(j=>/^(spine_|clavicle_|neck_|pelvis)/.test(j.name)?1:
      /^thigh_/.test(j.name)?2:0)
    const points=position.array,index=this.cloth.index.array
    this.bands=new Map()
    this.widths=new Map()
    this.shoulder=[]
    const collar=this.pose.at.upperarm_l.bind.y-.083
    this.points=points
    for(let k=0;k<index.length;k+=3){
      const a=index[k],b=index[k+1],c=index[k+2]
      const region=groups[skinIndex.getX(a)]||groups[skinIndex.getX(b)]||groups[skinIndex.getX(c)]
      if(!region)continue
      const low=Math.floor(Math.min(points[3*a+1],points[3*b+1],points[3*c+1])*32)
      const high=Math.floor(Math.max(points[3*a+1],points[3*b+1],points[3*c+1])*32)
      if(region===1&&high+1>collar*32)this.shoulder.push(a,b,c)
      for(let y=low;y<=high;y++){
        const key=2*y+region
        let band=this.bands.get(key)
        if(!band)this.bands.set(key,band=[])
        band.push(a,b,c)
      }
    }
  }

  // Intersect the row with the actual triangles. A radius inferred from a
  // neighbouring vertex can step outside the armhole or miss a trouser leg.
  extent(y,side=0){
    if(!this.cloth?.attributes.skinIndex)return
    if(!this.bands)this.index()
    const key=y+'/'+side
    if(this.widths.has(key))return this.widths.get(key)
    y*=.001
    const band=this.bands.get(Math.floor(y*32)*2+(side?2:1))
    if(!band)return
    let lo=Infinity,hi=-Infinity
    const p=this.points,h=side?2:0
    for(let j=0;j<band.length;j+=3){
      for(let k=0;k<3;k++){
        const a=3*band[j+k],b=3*band[j+(k+1)%3]
        if(side&&p[a]*side<=0)continue
        const ay=p[a+1],by=p[b+1]
        if((ay>y)===(by>y))continue
        const x=p[a+h]+(p[b+h]-p[a+h])*(y-ay)/(by-ay)
        lo=Math.min(x,lo);hi=Math.max(x,hi)
      }
    }
    if(!(hi>lo))return
    const ext={lo:lo*1000,hi:hi*1000}
    this.widths.set(key,ext)
    return ext
  }

  // millimetres, before the tailor's vertical shift. A side pocket is
  // measured from the outer thigh and a bib from the front of the chest.
  hit(x,y,sign=1,thigh=false){
    if(!this.cloth?.attributes.skinIndex)return
    if(!this.bands)this.index()
    const band=this.bands.get(Math.floor(y*.032)*2+(thigh?2:1))
    return this.ray(band,x,y,sign,thigh?2:0,1,thigh?0:2)
  }

  flank(z,y,sign){
    return this.ray(this.bands.get(Math.floor(y*.032)*2+1),z,y,sign,2,1,0)
  }

  crest(x,z){
    return this.ray(this.shoulder,x,z,1,0,2,1)
  }

  ray(band,x,y,sign,h,vAxis,d,p=this.points){
    if(!band)return
    x*=.001;y*=.001
    let depth=-Infinity,hit
    for(let j=0;j<band.length;j+=3){
      const a=3*band[j],b=3*band[j+1],c=3*band[j+2]
      const ax=p[a+h]-x,bx=p[b+h]-x,cx=p[c+h]-x
      if(ax<0&&bx<0&&cx<0||ax>0&&bx>0&&cx>0)continue
      const ay=p[a+vAxis]-y,by=p[b+vAxis]-y,cy=p[c+vAxis]-y
      const u=bx*cy-by*cx,v=cx*ay-cy*ax,w=ax*by-ay*bx
      if((u<0||v<0||w<0)&&(u>0||v>0||w>0))continue
      const sum=u+v+w
      if(!sum)continue
      const z=(p[a+d]*u+p[b+d]*v+p[c+d]*w)/sum
      if(z*sign<=depth)continue
      depth=z*sign
      hit={depth:1000*z,a:a/3,b:b/3,c:c/3,u:u/sum,v:v/sum,w:w/sum}
    }
    return hit
  }

  // Use the same corner coefficients for the rest point and the influences.
  // Collapse duplicate joints before taking the strongest four skin weights.
  bind(indices,weights){
    if(!this.stitches.length)return
    const {skinIndex,skinWeight}=this.cloth.attributes
    const joint=new Uint16Array(12),value=new Float32Array(12)
    let count
    function blend(vertex,t){
      for(let i=4*vertex;i<4*vertex+4;i++){
        const w=skinWeight.array[i]*t
        if(!w)continue
        const id=skinIndex.array[i]
        let k=0
        while(k<count&&joint[k]!==id)k++
        if(k===count){joint[k]=id;value[k]=0;count++}
        value[k]+=w
      }
    }
    for(const [vertex,hit] of this.stitches){
      count=0
      blend(hit.a,hit.u);blend(hit.b,hit.v);blend(hit.c,hit.w)
      if(!count)continue
      let sum=0
      for(let k=4*vertex;k<4*vertex+4;k++){
        let best=0
        for(let i=1;i<count;i++)if(value[i]>value[best])best=i
        indices[k]=count?joint[best]:0
        weights[k]=count?value[best]:0
        sum+=weights[k]
        if(count){count--;value[best]=value[count];joint[best]=joint[count]}
      }
      for(let k=4*vertex;k<4*vertex+4;k++)weights[k]/=sum
    }
  }
}

const devices={
  radio:[-152,1297,150,-.61,.84],
  bodyCam:[65,1295,130.5,.38,.87],
  torch:[-107,1150,100,-.56,.87],
  medal:[104,1319,159,.53,.87]
}
const limit=n=>Math.max(-.58,Math.min(.58,n))

// A case, lens and fasteners all use one tangent frame. Mapping each
// corner separately folds the lens over individual loops in the webbing.
export function chestMount(b,id){
  const spec=devices[id]
  if(!spec)return
  const [u,v,w,reach,size]=spec
  const {surface,sections,plate}=b
  const x=1000*surface.pose.at.upperarm_l.bind.x*reach,y=sections.base+(v-990)/440*sections.span
  if(plate&&!plate.points){
    plate.points=new Float32Array(plate.vertices*3)
    for(let i=0;i<plate.vertices;i++){
      const p=b.points[i]
      plate.points[3*i]=.001*p.x
      plate.points[3*i+1]=.001*(p.y-b.shift)
      plate.points[3*i+2]=.001*p.z
    }
    plate.index=b.triangles.slice(0,plate.count)
  }
  const depth=(x,y)=>(plate&&surface.ray(plate.index,x,y,1,0,1,2,plate.points)||surface.hit(x,y))?.depth
  const z=depth(x,y)
  if(z===undefined)return
  const dx=limit(((depth(x+21,y)??z)-(depth(x-21,y)??z))/42)
  const dy=limit(((depth(x,y+35)??z)-(depth(x,y-35)??z))/70)
  const out=new Vector3(-dx,-dy,1).normalize(),right=new Vector3(1,0,dx).normalize()
  const up=new Vector3().crossVectors(out,right)
  const origin=new Vector3(x,y+b.shift,z+2),scale=size*(.55+.45*b.scale)
  return (p,a,h,d)=>p.copy(origin).addScaledVector(right,(a-u)*scale)
    .addScaledVector(up,(h-v)*scale).addScaledVector(out,(d-w)*scale)
}
