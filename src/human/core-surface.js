// A physical point can have several UVs. Compute normals on the welded
// topology, then copy each result to every corner of that point. Coarser
// levels reference a subset of the exact same vertices. Keep source normals
// there too, so angular cheek triangles do not introduce new shading creases
// when a character crosses a distance threshold. One graph serves all LODs.
const cache=new WeakMap()
function topology(core,lod){
  if(!core.lods[lod])throw Error('Unknown human surface level')
  // The local overlay shares this immutable index set. Never key the
  // retained graph by an optional expression or displacement bank.
  if(cache.has(core.lods))return cache.get(core.lods)
  const n=core.base.length/3,vertices=core.vertex,index=core.lods[0]
  const first=new Uint16Array(n),next=new Uint16Array(vertices.length)
  for(let i=0;i<vertices.length;i++){
    const v=vertices[i]
    next[i]=first[v]
    first[v]=i+1
  }
  // Incident triangle offsets in source order, also the one-ring normal
  // neighbourhood for changed points. Helpers have no render corners.
  const triangles=index.map(i=>vertices[i]),starts=new Uint32Array(n+1)
  for(let k=0;k<triangles.length;k++)starts[triangles[k]+1]++
  for(let i=1;i<=n;i++)starts[i]+=starts[i-1]
  const write=starts.slice(),faces=new Uint32Array(triangles.length)
  for(let k=0;k<triangles.length;k++)faces[write[triangles[k]]++]=k-k%3
  const ids=[]
  for(let i=0;i<n;i++)if(first[i])ids.push(i)
  const graph={first,next,triangles,starts,faces,ids:new Uint16Array(ids)}
  cache.set(core.lods,graph)
  return graph
}

export function surfacePositions(core,points,out=new Float32Array(core.vertex.length*3)){
  for(let i=0;i<core.vertex.length;i++){
    const from=core.vertex[i]*3,to=i*3
    out[to]=points[from]
    out[to+1]=points[from+1]
    out[to+2]=points[from+2]
  }
  return out
}

// Recompute an exact area-weighted sum in the same order on full and partial
// updates. Incremental subtraction of old face normals would drift over time.
function updatePoints(graph,points,normal,position,ids,count,blocks){
  const {first,next,triangles,starts,faces}=graph
  for(let k=0;k<count;k++){
    const id=ids[k]
    let x=0,y=0,z=0
    for(let i=starts[id];i<starts[id+1];i++){
      const t=faces[i],a=3*triangles[t],b=3*triangles[t+1],c=3*triangles[t+2]
      const ux=points[b]-points[a],uy=points[b+1]-points[a+1],uz=points[b+2]-points[a+2]
      const vx=points[c]-points[a],vy=points[c+1]-points[a+1],vz=points[c+2]-points[a+2]
      x+=uy*vz-uz*vy
      y+=uz*vx-ux*vz
      z+=ux*vy-uy*vx
    }
    const len=Math.sqrt(x*x+y*y+z*z)
    if(len>1e-16){
      x/=len
      y/=len
      z/=len
    }else{
      x=0
      y=1
      z=0
    }
    for(let p=first[id];p;p=next[p-1]){
      const dst=(p-1)*3
      normal[dst]=x
      normal[dst+1]=y
      normal[dst+2]=z
      if(position){
        const src=id*3
        position[dst]=points[src]
        position[dst+1]=points[src+1]
        position[dst+2]=points[src+2]
      }
      if(blocks)blocks[(p-1)>>>7]=1
    }
  }
}

export function surfaceNormals(core,points,out=new Float32Array(core.vertex.length*3),lod=0){
  const graph=topology(core,lod)
  updatePoints(graph,points,out,null,graph.ids,graph.ids.length,null)
  return out
}

export function patchNormals(core,points,corners,count){
  const ids=new Uint16Array(count)
  for(let k=0;k<count;k++)ids[k]=core.vertex[corners[k]]
  const out=new Float32Array(core.vertex.length*3)
  updatePoints(topology(core,0),points,out,null,ids,count,null)
  return out
}

// Intervals are in attribute components, matching BufferAttribute.addUpdateRange.
// Merge adjacent 128-vertex blocks to bound driver calls, even for sparse UVs.
export function createSurface(core,lod=0){
  const graph=topology(core,lod)
  const dirty=[],pool=[],blocks=new Uint8Array(Math.ceil(core.vertex.length/128))
  const pending=new Uint16Array(graph.first.length),marked=new Uint8Array(pending.length)
  const position=new Float32Array(core.vertex.length*3),normal=new Float32Array(position.length)
  const actions=core.expressions.map(id=>({id,last:0,targets:core.expressive.filter(e=>e.id===id).map(e=>e.target.ids)}))
  let prior=null,lastVersion=-1,count=0

  function add(id){
    if(!marked[id]&&graph.first[id]){
      marked[id]=1
      pending[count++]=id
    }
  }
  function touch(ids,length){
    const {triangles,starts,faces}=graph
    for(let i=0;i<length;i++){
      const id=ids[i]
      add(id)
      for(let j=starts[id];j<starts[id+1];j++){
        const t=faces[j]
        add(triangles[t])
        add(triangles[t+1])
        add(triangles[t+2])
      }
    }
  }
  function range(start,end){
    const index=dirty.length,slot=pool[index]??={start:0,count:0}
    slot.start=start
    slot.count=Math.min(position.length,end)-start
    dirty.push(slot)
  }
  function update(morph,expression){
    dirty.length=0
    surface.fullRest=false
    const body=prior!==morph||morph.version!==lastVersion
    const full=body&&(prior!==morph||morph.version!==lastVersion+1||!morph.changedCount||morph.changedCount>graph.ids.length/4)
    if(body&&!full)touch(morph.changes,morph.changedCount)
    let animated=false
    for(const action of actions){
      const v=expression?.[action.id],next=Number.isFinite(v)?Math.max(0,Math.min(1,v)):0
      if(next) animated=true
      if(!full&&(action.last!==next||(body&&next)))for(const ids of action.targets)touch(ids,ids.length)
      action.last=next
    }
    if(!full&&!count)return surface
    prior=morph
    lastVersion=morph.version
    const points=animated?morph.pose(expression):morph.positions
    surface.points=points
    if(full){
      surface.fullRest=!animated
      updatePoints(graph,points,normal,position,graph.ids,graph.ids.length,null)
      range(0,position.length)
    }else{
      updatePoints(graph,points,normal,position,pending,count,blocks)
      for(let i=0;i<count;i++)marked[pending[i]]=0
      count=0
      for(let i=0;i<blocks.length;i++)if(blocks[i]){
        const start=i
        while(blocks[i])blocks[i++]=0
        range(start*384,i*384)
      }
      if(dirty.length>12){
        dirty.length=0
        range(0,position.length)
      }
    }
    surface.version++
    return surface
  }
  const surface={update,position,normal,index:core.lods[lod],uv:core.uv,lod,dirty,version:0,points:null}
  return surface
}
