// A rotated boot can balance on the heel, toe or outside edge. Use the
// drawn triangles and the same four weights as the GPU. Only the Y row of
// each skin matrix is needed, before the pose palette reaches Three.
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
  const use=new Set()
  for(const {list,b,w} of sample)for(const i of list)
    for(let k=i*4;k<i*4+4;k++)if(w[k])use.add(b[k])
  const nodes=[...use].map(i=>[pose.nodes[i],4*i])
  const row=new Float64Array(pose.nodes.length*4),heights=[0,0]
  function scan(){
    for(const [{rotation:{x,y,z,w},point,bind},i] of nodes){
      const u=2*(x*y+w*z),v=1-2*(x*x+z*z),t=2*(y*z-w*x)
      row[i]=u;row[i+1]=v;row[i+2]=t
      row[i+3]=point.y-u*bind.x-v*bind.y-t*bind.z
    }
    heights[0]=heights[1]=Infinity
    for(const {list,p,b,w,scale} of sample){
      for(let j=0;j<list.length;j++){
        const i=list[j],a=3*i,x=p[a],y=p[a+1],z=p[a+2]
        let level=0
        for(let k=4*i;k<4*i+4;k++){
          if(!w[k])continue
          const m=4*b[k]
          level+=w[k]*(row[m]*x+row[m+1]*y+row[m+2]*z+row[m+3])
        }
        const side=x>0?0:1
        heights[side]=Math.min(heights[side],level*scale)
      }
    }
    return Math.min(heights[0],heights[1])
  }
  return {heights,scan}
}
