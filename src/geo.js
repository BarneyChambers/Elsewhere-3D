// Horizontal coordinates are always Elsewhere metres [east, south]. Rebase only on the GPU.
export * from '../Elsewhere/src/math.js'
import { clamp, mix, contains, inside, dist, add, sub, unit, normal, segDist2, roll, TAU } from '../Elsewhere/src/math.js'
import {walkConnection} from '../Elsewhere/src/topology.js'
import {roadWidth,canStripe,roadMaterials,roadSurface} from './road-profile.js'
import {sectorMetres,sectorIndex,sectorId} from '../Elsewhere/src/world-contract.js'
export const SIZE = sectorMetres
export const HALF = SIZE / 2
export const tile = sectorIndex
export const tileKey = sectorId
export const tileAt = p => tileKey(tile(p[0]), tile(p[1]))
export const at = (p, y) => [p[0], y, p[1]]
export const facing = a => [Math.sin(a), -Math.cos(a)]
export const right = a => [Math.cos(a), Math.sin(a)]
// The long-term wind follows a fixed angle from east towards south.
export const prevailingWind = seed => TAU*roll(seed,6371)
export const heading = v => Math.atan2(v[0], -v[1])
export const turn = (a,b) => Math.atan2(Math.sin(b-a),Math.cos(b-a))
export const decay = (a,b,k,dt) => mix(a,b,1-Math.exp(-k*dt))
export const inShape = (p,f) => inside(p,f.box) && contains(p,f.p) && !f.holes?.some(h=>contains(p,h))
export const middle = (a,b) => [(a[0]+b[0])/2,(a[1]+b[1])/2]
export const pad2 = n => String(n).padStart(2,'0')
export const scale = (color,f) => (clamp((color>>16)*f,0,255)<<16) |
 (clamp(((color>>8)&255)*f,0,255)<<8) | (clamp((color&255)*f,0,255)|0)
export function basis(p,u) {
  const v=normal(u)
  return (x,y)=>[p[0]+u[0]*x+v[0]*y,p[1]+u[1]*x+v[1]*y]
}
export function rect(p,u,w,d){
  const q=basis(p,u)
  return [q(-w/2,-d/2),q(w/2,-d/2),q(w/2,d/2),q(-w/2,d/2)]
}
export function width(t) {
  if (+t.width>0) return +t.width
  if (t.aeroway) return t.aeroway==='runway'?38:16
  if (t.railway) return 3.4
  if (t.man_made) return t.man_made==='pier'?5:3
  if (t.waterway) return t.waterway==='river'?16:2
  return roadWidth(t)??({cycleway:2,footway:1.65,steps:2})[t.highway]??6.2
}
export const street = t => !!t.highway && !['steps','footway','cycleway','path','track'].includes(t.highway)
export const lane = t => street(t) && t.highway!=='service'
// Reprojected lamps and prop bounds can occupy a passenger approach even
// when their map pins sit on clear pavement. Include the final kerb link.
export function blocksBoarding(f,p,margin){
  if(!f.roadAnchor&&!f.boarding)return false
  return blocksWalk(f,p,margin)
}
// Signed sidewalks and tracks need the same clear width as a station
// approach. Allow narrow poles on the outer strip behind a pavement.
export function blocksWalk(f,p,margin,pathMargin=margin){
  const corner=f.rotary?.kind==='walk'
  if(!f.roadAnchor&&!f.boarding&&!f.pavement&&!corner)return false
  // A return bends continuously around the kerb. Keep the walking
  // centre free even on the narrow noses between adjacent lanes.
  const path=walkConnection(f).p
  const gap=corner?.48+pathMargin:width(f.tags)*.5+(f.pavement?pathMargin:margin)
  for(let i=1;i<path.length;i++)if(segDist2(p,path[i-1],path[i])<gap*gap)return true
  return false
}
// Mapped sidewalks are separate Elsewhere ways. Do not assume an urban
// pavement on every residential street, pass and intercity link.
export const pavedRoute=t=>lane(t)&&canStripe(t)
export const linedRoute=t=>pavedRoute(t)&&t.lane_markings!=='no'&&
  (t.lane_markings==='yes'||!['residential','living_street'].includes(t.highway))
// A narrow paved route draws over a wide loose approach. Tyre contact
// must choose the same top stroke, including ties resolved by draw order.
export function roadLayer(f){
  const t=f.tags
  if(f.atGrade)return lane(t)?9:6
  if(t.bridge)return 12
  if(!street(t))return 6
  if(!lane(t))return 7
  const rank=roadMaterials[f.roadSurface||roadSurface(t)]>=24?9.5:linedRoute(t)?11:10
  return rank+Math.min(width(t),24)*.01
}
// Full span between the outside edges of the two white shoulder lines.
export const stripeSpan=(t,w)=>w-(t.highway==='motorway'&&w>15?2.68:w>=12?1.36:.84)
export const vergeWalk=(t,atGrade=false)=>lane(t)&&(!t.bridge||atGrade)&&!t.tunnel&&t.sidewalk!=='no'&&t.sidewalk!=='separate'&&
  (['yes','both','left','right'].includes(t.sidewalk)||linedRoute(t)&&+t.maxspeed<=50)
export const water = t => !!(t.water || t.natural==='water' || t.waterway && t.waterway!=='waterfall'&&t.waterway!=='dam')
// Clip long intercity ways before placing individual objects at metre intervals.
export function clip(a,b,box) {
  let lo=0,hi=1
  for(let k=0;k<2;k++){
    const d=b[k]-a[k]
    if(Math.abs(d)<1e-9){ if(a[k]<box[k]||a[k]>box[k+2]) return; continue }
    const p=(box[k]-a[k])/d, q=(box[k+2]-a[k])/d
    lo=Math.max(lo,Math.min(p,q)); hi=Math.min(hi,Math.max(p,q))
    if(lo>=hi) return
  }
  return [lo,hi]
}
export function segments(f,box,fn) {
  for(let i=1;i<f.p.length;i++){
    const a=f.p[i-1], b=f.p[i], span=clip(a,b,box)
    if(!span) continue
    const len=dist(a,b)
    if(len<.02) continue
    const u=unit(sub(b,a))
    fn(a,b,u,normal(u),len*span[0],len*span[1],len,i)
  }
}
export const roofHeight = t => clamp((parseFloat(t.height)||(+t['building:levels']||1)*3.18+.24),2.4,560)
export const GRID = 64
// The same triangular interpolation runs on both sides of the worker boundary.
export function surface(heights,origin,x,z) {
  const f=clamp((x-origin[0]+HALF)*GRID/SIZE,0,GRID-.000001)
  const g=clamp((z-origin[1]+HALF)*GRID/SIZE,0,GRID-.000001)
  const i=Math.floor(f), j=Math.floor(g), k=i+j*(GRID+1), dx=f-i,dz=g-j
  const a=heights[k],b=heights[k+1],c=heights[k+GRID+1],d=heights[k+GRID+2]
  return dx+dz<=1 ? a+(b-a)*dx+(c-a)*dz : d+(b-d)*(1-dz)+(c-d)*(1-dx)
}
export function readableDistance(m){return m>=1000?(m/1000).toFixed(m>50000?0:1)+' km':Math.round(m)+' m'}

