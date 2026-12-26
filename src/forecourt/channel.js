import {dist2} from '../geo.js'
import {publicAddress,pumpsIn} from './stock.js'

// A ledger is shared by the two pumps. Send one row even for an untouched
// bay, so a client can discard a rejected prediction. Distant stations on
// a long drive must not force an ever-growing save into every frame.
// Counter walks search within 180 m of a face. Allow both islands,
// keeping the centre of either pair inside the authoritative readings.
const limit=12,reach=184**2,none=Object.freeze([])
const natural=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max
const valid=row=>Array.isArray(row)&&publicAddress(row[0])&&(row.length===1||
  row.length===5&&Number.isFinite(row[1])&&row[1]>=0&&row[1]<=170&&
  natural(row[2],3)&&natural(row[3],1)&&typeof row[4]==='boolean')
export function validForecourts(rows){
  if(!Array.isArray(rows)||rows.length>limit)return false
  const seen=new Set()
  for(const row of rows){
    if(!valid(row)||seen.has(row[0]))return false
    seen.add(row[0])
  }
  return true
}

export function forecourtRows(g){
  let near
  for(const sector of g.space.sectors.values()){
    for(const pump of pumpsIn(sector)){
      if(!pump.id.endsWith('/1')||dist2(pump.centre,g.p)>reach||near?.some(p=>p.station===pump.station))continue
      near??=[]
      near.push(pump)
    }
  }
  if(!near)return none
  if(near.length>limit){
    near.sort((a,b)=>dist2(a.centre,g.p)-dist2(b.centre,g.p))
    near.length=limit
  }
  const rows=[]
  for(const {station:id} of near){
    const stock=g.garages[id]
    const row=stock?[id,stock.fuel,stock.repairs,stock.paint??1,!!stock.tour]:[id]
    if(valid(row))rows.push(row)
  }
  return rows
}

export function receiveForecourts(g,rows){
  const seen=g.pumpReadings,active=new Set()
  let changed=seen?seen.size!==rows.length:rows.length>0
  for(const [id,fuel,repairs,paint,tour] of rows){
    active.add(id)
    const old=g.garages[id]
    if(!seen?.has(id))changed=true
    if(fuel===undefined?!old:old?.fuel===fuel&&old?.repairs===repairs&&old?.paint===paint&&!!old?.tour===!!tour)continue
    changed=true
    if(fuel===undefined)delete g.garages[id]
    else g.garages[id]={fuel,repairs,paint,...tour&&{tour}}
  }
  g.pumpReadings=active
  return changed
}

// Menus can leave the movement sequence unchanged. The action order is
// acknowledged separately. Keep a refusal even if stock comes in later.
export function receiptAck(pending,frame){
  pending.ack=frame.actionAck
  if(frame.decisions?.some(([order,ok])=>order===pending.seq&&!ok))pending.denied=true
}

// Wait for both halves of the transaction, even if a crowded frame had
// to omit one. A second driver's withdrawal is never our own receipt.
export function readService(g,f,context,first){
  let change=f.forecourts!==undefined&&receiveForecourts(g,f.forecourts)
  if(first&&f.forecourts===undefined){
    change=!!g.pumpReadings?.size
    delete g.pumpReadings
  }
  const pending=context.partsWait
  if(!pending||!((pending.ack??context.ack)>=pending.seq))return change
  if(pending.denied){
    pending.ok=false
    delete context.partsWait
    return true
  }
  if(f.pack)pending.pack=true
  if(f.forecourts)pending.stock=true
  if(pending.stock&&pending.pack){
    pending.ok=Object.entries(pending.after).every(([id,n])=>(g.bag[id]||0)===n)&&
      !!g.pumpReadings?.has(pending.id)&&g.garages[pending.id]?.repairs<pending.repairs
    delete context.partsWait
    change=true
  }
  return change
}
