import {preserves} from '../food/preserves.js'

// Keep the save small and the wall clock out of it. A rack stores a
// built-in recipe, the number of trays and a finish minute. The fire's
// own expiry stops the clock, including when it is doused deliberately.
export const rackDishes=['driedfish',...Object.keys(preserves).filter(id=>preserves[id].kind==='dried')]
export const rackMinutes=(id,n)=>(id==='driedfish'||id==='pumpkinChips'?120:90)+(n-1)*30

export function validRack(s){
  const r=s?.rack
  return s?.type==='fire'&&Number.isFinite(s.until)&&!!r&&typeof r==='object'&&!Array.isArray(r)&&
    Object.keys(r).length===3&&rackDishes.includes(r.id)&&(r.n===1||r.n===2)&&
    Number.isFinite(r.end)&&r.end>=rackMinutes(r.id,r.n)&&r.end<=Number.MAX_SAFE_INTEGER&&
    r.end-s.until<=rackMinutes(r.id,r.n)+.00001
}
export function rackLeft(g,s){
  const r=s.rack
  return Math.min(rackMinutes(r.id,r.n),Math.max(0,r.end-Math.min(g.clock,s.until)))
}
export function feedHearth(g,s){
  if(s.rack&&s.until<g.clock&&s.rack.end>s.until){
    s.rack={...s.rack,end:g.clock+rackLeft(g,s)}
  }
  s.until=Math.max(s.until,g.clock)+420
}
