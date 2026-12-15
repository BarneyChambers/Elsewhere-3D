import {dist2} from './geo.js'
import {companies} from './companies.js'

const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)
export const bookRadius=1500
function listing(r){
  return {company:r.company,id:r.id,p:r.door.slice(),address:r.name}
}
// Remember the latest front door for each of the eight stamps. A quick trip
// upstairs, visiting a map marker and flying over a shop never count.
export function stampShop(g,room){
  const i=room?.company
  if(i==null||!companies[i]||room.level||g.flight||g.driving||!valid(room.door))return
  if(g.shopVisits[i]?.id===room.id)return
  const first=!g.shopVisits[i]
  g.shopVisits[i]={...listing(room),day:g.day}
  if(first){
    const count=companies.filter(c=>g.shopVisits[c.index]).length
    g.log('Visited '+companies[i].name+' · '+room.name)
    g.message(companies[i].name+'  ·  '+count+' of '+companies.length+' visited  [J]',3)
  }
}
export function directory(g,expanded=[]){
  const rows=companies.map(()=>[]),seen=new Set()
  const offer=record=>{
    if(!record||!rows[record.company]||!valid(record.p)||seen.has(record.id))return
    seen.add(record.id)
    rows[record.company].push(record)
  }
  for(const sector of g.space.sectors.values())for(const room of sector.rooms){
    if(room.company!=null&&!room.level&&valid(room.door))offer(listing(room))
  }
  for(const entry of expanded)offer(entry)
  for(const {index} of companies){
    const row=rows[index],last=g.shopVisits[index]
    offer(last)
    row.sort((a,b)=>dist2(a.p,g.p)-dist2(b.p,g.p)||a.id.localeCompare(b.id))
    // Always keep the last visit as a way back even in a very dense city.
    if(row.length>6){
      row.length=6
      if(valid(last?.p)&&!row.some(q=>q.id===last.id))row[5]=last
    }
  }
  return rows
}

