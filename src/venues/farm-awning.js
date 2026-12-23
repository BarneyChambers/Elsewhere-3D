// Rain shelter and sign share the same overhang. In particular, the field
// station's span is fixed by the catalogue title even under a shorter or
// longer local inscription. Both ends sample the actual sloping apron.
export function farmAwning(tile,model,{q,y,mid,len}){
  const {house,field,title,id,storageFor}=model
  const depth=field?((id||storageFor)==='sawmill'?1.261:.821):house?1.319:1.767
  const span=field?Math.min(5.593,Math.max(2.977,title.length*.259+.47),len-.283):
    Math.min(len*.601,house?5.973:7.378)
  const p=q(mid,depth),left=tile.h(q(mid-span*.5,depth)),right=tile.h(q(mid+span*.5,depth))
  return field?{p,y:y+2.45,depth,span,left,right}:{p,y:y+2.419,span,depth,left,right}
}
