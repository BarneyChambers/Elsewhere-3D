// A rotated boot can balance on the heel, toe or outside edge. Use the
// drawn triangles and the same four weights as the GPU. Project each skin
// matrix onto the foot's support plane before the palette reaches Three.
const scratch=new Uint8Array(65536)
function contacts(geometry,ceiling){
  const {position,skinIndex,skinWeight}=geometry.attributes
  const index=geometry.index.array,limit=Math.min(index.length,geometry.drawRange.count)
  const list=[]
  for(let i=0;i<limit;i++){
    const id=index[i]
    if(scratch[id]||position.array[id*3+1]>=ceiling)continue
    scratch[id]=1
    list.push(id)
  }
  for(const id of list)scratch[id]=0
  return {list:Uint16Array.from(list),p:position.array,b:skinIndex.array,
    w:skinWeight.array,scale:skinWeight.normalized?1/65535:1}
}

export function fittedSoles(avatar){
  const {pose,body,outfit}=avatar
  const cloth=outfit.group.getObjectByName('HM08 cloth')
  const ceiling=pose.minY+pose.height*.077
  const sample=[contacts(body.geometry,ceiling),contacts(cloth.geometry,ceiling)]
  const use=new Set(),edges=pose.limbs.map(()=>({front:0,heel:0,half:0}))
  for(const {list,p,b,w} of sample)for(const i of list){
    const x=p[3*i],z=p[3*i+2],side=x>0?0:1
    const ankle=pose.limbs[side].foot.bind,edge=edges[side]
    edge.front=Math.max(edge.front,z-ankle.z)
    edge.heel=Math.max(edge.heel,ankle.z-z)
    edge.half=Math.max(edge.half,Math.abs(x-ankle.x))
    for(let k=i*4;k<i*4+4;k++)if(w[k])use.add(b[k])
  }
  const nodes=[...use].map(i=>[pose.nodes[i],4*i])
  const stride=pose.nodes.length*4,row=new Float64Array(stride*4),heights=[0,0],supported=[0,0]
  function project(base,nx,ny,nz){
    for(const [{rotation:{x,y,z,w},point,bind},offset] of nodes){
      const i=offset+base
      const u=ny*2*(x*y+w*z)+nx*(1-2*(y*y+z*z))+nz*2*(x*z-w*y)
      const v=ny*(1-2*(x*x+z*z))+nx*2*(x*y-w*z)+nz*2*(y*z+w*x)
      const t=ny*2*(y*z-w*x)+nx*2*(x*z+w*y)+nz*(1-2*(x*x+y*y))
      row[i]=u;row[i+1]=v;row[i+2]=t
      row[i+3]=ny*point.y+nx*point.x+nz*point.z-u*bind.x-v*bind.y-t*bind.z
    }
  }
  function scan(feet,clip=false){
    const split=feet&&!feet[0].normal.equals(feet[1].normal)
    project(0,feet?.[0].normal.x||0,1,feet?.[0].normal.z||0)
    if(split)project(stride,feet[1].normal.x,1,feet[1].normal.z)
    if(clip)for(let i=0;i<2;i++)if(Number.isFinite(feet[i].limit)){
      const {down}=feet[i]
      project((i+2)*stride,down.x,0,down.z)
    }
    heights[0]=heights[1]=Infinity
    supported[0]=supported[1]=Infinity
    for(const {list,p,b,w,scale} of sample){
      for(let j=0;j<list.length;j++){
        const i=list[j],a=3*i,x=p[a],y=p[a+1],z=p[a+2]
        const side=x>0?0:1,base=split?side*stride:0
        const edge=clip&&Number.isFinite(feet[side].limit)?(side+2)*stride:0
        let level=0,distance=0
        for(let k=4*i;k<4*i+4;k++){
          if(!w[k])continue
          const m=4*b[k]+base
          level+=w[k]*(row[m]*x+row[m+1]*y+row[m+2]*z+row[m+3])
          if(edge){
            const n=4*b[k]+edge
            distance+=w[k]*(row[n]*x+row[n+1]*y+row[n+2]*z+row[n+3])
          }
        }
        heights[side]=Math.min(heights[side],level*scale)
        if(edge&&distance*scale<=feet[side].limit)supported[side]=Math.min(supported[side],level*scale)
      }
    }
    // Bound the refinement even on very narrow stairs.
    if(clip)for(let i=0;i<2;i++)if(Number.isFinite(supported[i]))heights[i]=Math.min(supported[i],heights[i]+.015)
    return Math.min(heights[0],heights[1])
  }
  return {heights,edges,scan}
}
