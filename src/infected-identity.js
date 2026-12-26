// Model numbers 1–8 are already carried by saves, fragments and co-op.
// Each row of four is a different tint of these same animation skeletons.
// Rig 3 uses the tall bind pose with a newly fitted female silhouette.
// Neither the skeleton asset's filename nor an occupation defines the look.
export const infectedBuilds=[
  {label:'Male · Regular',female:false},
  {label:'Female · Compact',female:true},
  {label:'Male · Broad',female:false},
  {label:'Female · Tall',female:true}
]
export const infectedRig=model=>(model-1)%infectedBuilds.length
export const infectedFemale=rig=>infectedBuilds[rig].female

// Heavy plate, a bomb suit or the engineer's full blast kit. A plain
// vest, an occupation or a base address confers no bonus.
export function heavyInfected(attire){
  const preset=attire&1023
  return preset===48||preset===49||preset===60
}

// Preserve the established random stream including yaw, alert and gait
// rolls after these three. Two female and two male rigs are equiprobable.
export function rollInfectedBody(r){
  return {swift:r()<.23,scale:r(.91,1.095),model:r.int(1,2*infectedBuilds.length)}
}
