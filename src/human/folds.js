// Restrict to crossings through the interior of a segment, excluding
// coincident seams and contact between immediate neighbours.
export function crosses(p,a,b,c,d,e){
  const ux=p[d]-p[c],uy=p[d+1]-p[c+1],uz=p[d+2]-p[c+2]
  const vx=p[e]-p[c],vy=p[e+1]-p[c+1],vz=p[e+2]-p[c+2]
  const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2]
  const px=dy*vz-dz*vy,py=dz*vx-dx*vz,pz=dx*vy-dy*vx
  const det=ux*px+uy*py+uz*pz
  if(Math.abs(det)<1e-14)return false
  const x=p[a]-p[c],y=p[a+1]-p[c+1],z=p[a+2]-p[c+2]
  const u=(x*px+y*py+z*pz)/det
  if(u<=0||u>=1)return false
  const qx=y*uz-z*uy,qy=z*ux-x*uz,qz=x*uy-y*ux
  const v=(dx*qx+dy*qy+dz*qz)/det
  if(v<=0||u+v>=1)return false
  const t=(vx*qx+vy*qy+vz*qz)/det
  return t>1e-6&&t<1-1e-6
}

// Fixed storage shared by all evaluations of this bank. Hashing a cell to
// the same bucket as a distant cell costs one extra box test. No candidate
// is discarded. Very large triangles use a separate exhaustive list.
export function surfaceQuery(triangles){
  const n=triangles.length/3
  const mesh=Uint16Array.from(triangles,i=>3*i)
  const bounds=new Float32Array(6*n)
  const heads=new Int32Array(16384),visited=new Int32Array(n)
  const next=new Int32Array(n*10),rows=new Uint16Array(next.length),large=new Uint16Array(n)
  let first=0,second=0
  function pair(p,i,j){
    const l=6*i,r=6*j
    if(bounds[l]>bounds[r+3]||bounds[r]>bounds[l+3]||bounds[l+1]>bounds[r+4]||bounds[r+1]>bounds[l+4]||
      bounds[l+2]>bounds[r+5]||bounds[r+2]>bounds[l+5])return false
    const k=3*i,m=3*j,a=mesh[k],b=mesh[k+1],c=mesh[k+2],d=mesh[m],e=mesh[m+1],f=mesh[m+2]
    if(a===d||a===e||a===f||b===d||b===e||b===f||c===d||c===e||c===f)return false
    if(!(crosses(p,a,b,d,e,f)||crosses(p,b,c,d,e,f)||crosses(p,c,a,d,e,f)||
      crosses(p,d,e,a,b,c)||crosses(p,e,f,a,b,c)||crosses(p,f,d,a,b,c)))return false
    first=a
    second=d
    return true
  }
  function check(p,region){
    heads.fill(-1)
    visited.fill(-1)
    let count=0,oversize=0
    for(let i=0;i<n;i++){
      if(region&&!region[i])continue
      const k=3*i,l=6*i,a=mesh[k],b=mesh[k+1],c=mesh[k+2]
      const x=Math.min(p[a],p[b],p[c]),u=Math.max(p[a],p[b],p[c])
      const y=Math.min(p[a+1],p[b+1],p[c+1]),v=Math.max(p[a+1],p[b+1],p[c+1])
      const z=Math.min(p[a+2],p[b+2],p[c+2]),w=Math.max(p[a+2],p[b+2],p[c+2])
      bounds[l]=x;bounds[l+1]=y;bounds[l+2]=z
      bounds[l+3]=u;bounds[l+4]=v;bounds[l+5]=w
      const x0=Math.floor(x*50),x1=Math.floor(u*50)
      const y0=Math.floor(y*50),y1=Math.floor(v*50)
      const z0=Math.floor(z*50),z1=Math.floor(w*50)
      const cells=(x1-x0+1)*(y1-y0+1)*(z1-z0+1)
      if(cells>64||count+cells>next.length){
        for(let j=0;j<i;j++)if((!region||region[j])&&pair(p,i,j))return true
        large[oversize++]=i
        continue
      }
      for(let j=0;j<oversize;j++)if(pair(p,i,large[j]))return true
      for(let h=x0;h<=x1;h++)for(let t=y0;t<=y1;t++)for(let s=z0;s<=z1;s++){
        const slot=(h+t*73+s*3373)&16383
        for(let at=heads[slot];at!==-1;at=next[at]){
          const j=rows[at]
          if(j===i||visited[j]===i)continue
          visited[j]=i
          if(pair(p,i,j))return true
        }
        next[count]=heads[slot]
        rows[count]=i
        heads[slot]=count++
      }
    }
    return false
  }
  check.expand=(region,rest)=>{
    // Narrow only the trial queries. A full pass verifies the accepted
    // result so an additional fold outside these patches cannot be missed.
    for(let side=0;side<2;side++){
      const v=side?first:second
      for(let i=0;i<n;i++){
        const k=mesh[i*3]
        const dx=rest[k]-rest[v],dy=rest[k+1]-rest[v+1],dz=rest[k+2]-rest[v+2]
        if(dx*dx+dy*dy+dz*dz<.0049)region[i]=1
      }
    }
  }
  return check
}

// Optional torso combinations can fold against one another even when
// each isolated offset is safe. Watch only the affected triangles and
// helpers. The public bank never allocates this scratch storage.
const guards=new WeakMap()
export function foldGuard(core){
  const choices=new Set(core.modifiers.filter(m=>m.adult&&!['buttocks','genitals','pelvis'].includes(m.category)).map(m=>m.id))
  const slots=new Set()
  for(const {slot,id} of core.detail)if(choices.has(id))slots.add(slot)
  for(const {slot,parts} of core.macro)if(parts.some(p=>p.endsWith('cup')))slots.add(slot)
  const keys=Uint16Array.from(slots)
  let last=false,guard
  return {
    check(weights,changed,count){
      if(!count)return
      const any=keys.some(i=>weights[i]!==0)
      if(!last&&!any)return
      last=any
      if(!guard){
        guard=guards.get(core)
        if(!guard)guards.set(core,guard=compileGuard(core,keys))
      }
      for(let i=0;i<count;i++)if(guard.watch[changed[i]])return guard
    }
  }
}

function compileGuard(core,slots){
  const {base,vertex,index,targets}=core
  const watch=new Uint8Array(base.length/3)
  for(const i of slots)for(const v of targets[i].ids)watch[v]=1
  const map=new Uint16Array(watch.length),points=[]
  for(let i=0;i<watch.length;i++)if(watch[i]){
    map[i]=3*points.length
    points.push(i)
  }
  const ids=Uint16Array.from(points),faces=[]
  for(let i=0;i<index.length;i+=3){
    const a=vertex[index[i]],b=vertex[index[i+1]],c=vertex[index[i+2]]
    if(watch[a]!==1&&watch[b]!==1&&watch[c]!==1)continue
    // The pelvic midline has its own contact projection.
    if(Math.max(base[3*a+1],base[3*b+1],base[3*c+1])<.1)continue
    faces.push(a,b,c)
    if(!watch[a])watch[a]=2
    if(!watch[b])watch[b]=2
    if(!watch[c])watch[c]=2
  }
  const collides=surfaceQuery(faces),region=new Uint8Array(faces.length/3)
  const delta=new Float64Array(ids.length*3)
  function project(p,weights,sum,scale){
    if(!collides(p))return 1
    delta.fill(0)
    for(const slot of slots){
      const w=weights[slot]
      if(!w)continue
      const {ids,x,y,z}=targets[slot]
      for(let i=0;i<ids.length;i++){
        const k=map[ids[i]]
        delta[k]+=w*x[i]
        delta[k+1]+=w*y[i]
        delta[k+2]+=w*z[i]
      }
    }
    function interpolate(t){
      for(let i=0;i<ids.length;i++){
        const v=3*ids[i],j=3*i
        p[v]=base[v]+(sum[v]-delta[j]*(1-t))*scale
        p[v+1]=base[v+1]+(sum[v+1]-delta[j+1]*(1-t))*scale
        p[v+2]=base[v+2]+(sum[v+2]-delta[j+2]*(1-t))*scale
      }
    }
    region.fill(0)
    let hi=128
    for(let pass=0;pass<3;pass++){
      const local=pass<2
      if(local)collides.expand(region,base)
      let lo=0
      while(hi-lo>1){
        const mid=(lo+hi)>>1
        interpolate(mid/128)
        if(collides(p,local?region:null))hi=mid
        else lo=mid
      }
      interpolate(lo/128)
      if(!local||!lo||!collides(p))return lo/128
      hi=lo
    }
    return 0
  }
  return {watch,ids,project}
}
