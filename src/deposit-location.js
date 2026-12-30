import {dist2} from './geo.js'
import {sectorTerminals} from './space.js'
import {pendingDeposit,soloDeposits} from './world-depth/cash/client/deposit.js'

// A sector replacement can reuse the same address. The machine and its
// approach must belong to the same live packet at the time of the action.
export function stillInstalled(g,item){
  if(!item||!g.space?.depositMachines?.has(item))return false
  const {site,p,stand,id}=item
  const packet=g.space.get(p)
  return !!packet&&packet===g.space.get(stand)&&sectorTerminals(packet).includes(item)&&
    site.plan.seed===g.seed&&id===site.entity&&p[0]===site.at[0]&&p[1]===site.at[2]&&
    stand[0]===site.mount.stand[0]&&stand[1]===site.mount.stand[1]
}

// A verified hold can reveal the pavement where the survivor made it. A
// direction never grants permission to operate a machine from another site.
export function reservationPlace(g,site,balance){
  const hold=balance.pending
  if(!hold||!g.space?.depositMachines||site.entity===hold.entity||!soloDeposits(g)||g.depositAccount.away.includes(hold.entity))return
  let current
  for(const item of g.space.depositMachines){
    if(item.id===site.entity){current=item;break}
  }
  if(!stillInstalled(g,current))return
  const row=current.approaches?.find(a=>a.role===hold.role&&a.siteId===hold.siteId)
  if(!row||row.at?.length!==3||row.at.some((v,i)=>v!==g.depositAccount.reservation.at[i])||
    row.stand?.length!==2||!row.stand.every(Number.isFinite))return
  const p=[row.at[0],row.at[2]]
  const packet=g.space.get(p)
  const distance=dist2(p,row.stand)
  if(packet!==g.space.get(row.stand)||distance<.8**2||distance>1.8**2)return
  if(packet){
    const origin=sectorTerminals(packet).find(m=>m.id===hold.entity)
    if(!stillInstalled(g,origin)||!pendingDeposit(g,origin.site)||dist2(origin.stand,row.stand)!==0)return
  }
  return row
}
