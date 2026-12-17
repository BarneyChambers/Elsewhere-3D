// The whole shape is the subject for plan terms. A component must earn
// its own vertex range from the part that built it, even for a tiny bolt.
export const stairPlans=new Set(['stairs','staircase','stairway','stairwell','straight','quarterpace','quarterTurn',
  'openNewel','halfTurn','dogleg','spiral','threeQuarter','geometrical','flying','newelStairs','doubleReturn'])
export function stairInspection(){
  const parts=new Map()
  return {parts,stairOutline:[],stairMark(first,...keys){
    if(this.n<=first)return
    for(const key of keys){
      if(!key)continue
      if(!parts.has(key))parts.set(key,[])
      parts.get(key).push([first,this.n])
    }
  }}
}
export function stairOutline(trace,key){
  if(stairPlans.has(key))return trace.stairOutline
  const outline=[]
  for(const [a,b] of trace.parts.get(key)||[])for(let i=a;i<b;i++)outline.push(i)
  return outline
}
