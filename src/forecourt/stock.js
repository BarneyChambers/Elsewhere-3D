// Only the public, branded drive-through islands. Field pumps in military
// installations have their own layout, supply levels and service rules.
export const publicAddress=id=>typeof id==='string'&&id.length>8&&id.length<=240&&id.endsWith('/carpark')&&
  !id.startsWith('mx/')&&!/[<>"'\\\p{Cc}\p{Cf}]/u.test(id)
export const publicPump=f=>f?.type==='garage'&&publicAddress(f.station)&&
  (f.id===f.station+'/pump/-1'||f.id===f.station+'/pump/1')&&
  Number.isInteger(f.brand)&&f.brand>=0&&f.brand<3
export const pumpStock=(g,pump)=>g.garages[pump.station]||{fuel:pump.reserve,repairs:pump.limit,paint:1}
export const confirmedStock=(g,id)=>!g.serverReplica||!!g.pumpReadings?.has(id)

// Fixtures are fixed at sector generation. Both the view and the host
// can skip all further scans, including tiles with no service station.
const bySector=new WeakMap()
const none=[]
export function pumpsIn(d){
  if(!d?.fixtures)return none
  let list=bySector.get(d.fixtures)
  if(!list){
    list=d.fixtures.filter(publicPump)
    bySector.set(d.fixtures,list)
  }
  return list
}
