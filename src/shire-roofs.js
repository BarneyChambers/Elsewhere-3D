import {at,basis,scale} from './geo.js'
import {T} from './surfaces.js'
import {browX,hasBrow,joinRows,pitches,reedSet,sections,tileSlope} from './shire-roof-form.js'
import {drawFlues,flueSkyline} from './shire-roof-flues.js'
import {lightSkyline,roofLights} from './shire-roof-lights.js'
import {roofEdges} from './shire-roof-verges.js'
import {shireLining} from './shire-interiors-vault.js'

export {shireRoof,shireRoofColour} from './shire-roof-form.js'

const coverings={thatch:T.thatch,stone:T.stoneTile,slate:T.roof,roof_tiles:T.clay}

// One triangulation supplies the worker's deck and the surface used by
// roofHeight. Rebuild only on demand from the room's compact recipe.
// In particular the seam through a curved eyebrow must not change when
// the centre crosses the boundary between two sectors.
function pitch(f,{xs,bands},side,emit,indices){
  const q=basis(f.p,f.u),brow=hasBrow(f,side)
  let last
  for(let j=0;j<bands.length;j++){
    const [z,h,gain]=bands[j],row=[]
    for(let i=0;i<xs.length;i++){
      const [x,lift,sag]=xs[i]
      row.push(emit(q(x,side*z),h+sag+(brow?gain*lift:0),i,j))
    }
    // The first strip projects beyond the building. Where a front
    // gable reaches the wall, retain the pitch only up to that wall.
    if(last)joinRows(last,row,side,indices,j===1&&bands[0][0]>f.d&&f.eaveCuts&&side===f.face)
    last=row
  }
}

export function shireSupport(room,vertex,indices){
  const f=room.roof,grid=sections(f)
  for(const side of pitches)pitch(f,grid,side,(p,h)=>vertex(p,h),indices)
}

// Smooth combed reed across the shoulders of a brow. The dry edges of
// stone courses keep a constant fall, with a harder crease at the cap.
function facing(f,xs,bands,side,brow,i,j){
  const crest=j===bands.length-1
  const [x0,h0,s0]=xs[Math.max(0,i-1)],[x1,h1,s1]=xs[Math.min(i+1,xs.length-1)]
  const [a,h,A]=bands[Math.max(j-1,0)],[b,l,B]=bands[Math.min(j+1,bands.length-1)]
  const dx=((brow?(h0-h1)*bands[j][2]:0)+s0-s1)/(x1-x0)
  const dy=crest?0:side*(l-h+(brow?(B-A)*xs[i][1]:0))/(a-b)
  const r=1/Math.hypot(dx,1,dy),[u,v]=f.u
  return [(dx*u-dy*v)*r,r,(dx*v+dy*u)*r]
}

function coat(m,shire,grid,side,y,skin){
  const {form:f,colour}=shire,{xs,bands}=grid
  const thatch=f.cover==='thatch',brow=hasBrow(f,side)
  const tile=skin===T.stoneTile
  const width=thatch||tile?1:skin===T.clay?3.69:3.18
  const height=thatch||tile?1:skin===T.clay?2.81:2.56
  const reaches=[0]
  for(let j=1;j<bands.length;j++){
    const [z,h]=bands[j],[a,b]=bands[j-1]
    reaches.push(reaches[j-1]+Math.hypot(z-a,h-b))
  }
  // Cotswold stone slates diminish from the large eave courses to
  // narrower pieces by the ridge. Keep the mortar lines level through
  // both changes of gauge and use the same pitch on the opposite face.
  const cap=scale(colour,thatch?1.155:1.127),edge=scale(colour,thatch?.89:.94)
  const uv=reaches.map(d=>tile?d*(.748+.502*d/reaches.at(-1)):d/height)
  pitch(f,grid,side,(p,h,i,j)=>{
    const c=j>=bands.length-2?cap:j===0?edge:colour
    const n=facing(f,xs,bands,side,brow,i,j)
    return m.vertex(at(p,y+h),n,(xs[i][0]+f.w)/width,uv[j],skin,c)
  },m.indices)
}

export function drawShireRoof(tile,plan,y,style,room,reserve){
  const {shire}=plan,{form:f}=shire
  const grid=sections(f),skin=coverings[f.cover]
  room.roof=f
  delete room.flueTargets
  for(const side of pitches)coat(tile.base,shire,grid,side,y,skin)
  if(room.shireVault)shireLining(tile.base,room)
  roofEdges(tile,shire,grid,y,style)
  roofLights(tile,shire,y,style,skin,reserve)
  drawFlues(tile,shire,grid,y,reserve)
}

function outline(f){
  const {brows,w,d,rise}=f
  const xs=[[-w,0,0]]
  if(brows)for(let i=0;i<brows.count;i++){
    const x=browX(f,i),a=brows.half
    xs.push([x-2.09*a,0,0],[x-.67*a,.907*brows.lift,0],[x+.67*a,.907*brows.lift,0],[x+2.09*a,0,0])
  }
  if(f.cover==='thatch'){
    if(!brows)xs.push([0,0,0])
    for(const a of xs)a[2]=reedSet(f,a[0])
  }
  xs.push([w,0,0])
  const {lip,edge,slope}=tileSlope(f)
  const bands=[[d,f.cover==='thatch'?.283:lip+slope*(edge-d),1]]
  if(brows)bands.push([d*.47,rise*.527+.149,.264])
  bands.push([0,rise,0])
  return {xs,bands}
}

// The distant roof carries each actual pot group's location and maximum
// height. Collapse only the small mouldings, clipped verges and flashings.
export function shireSkyline(plan,base,origin,vertex,indices){
  const {shire}=plan,{form:f,colour,wall}=shire
  const put=(p,h,c,kind)=>vertex(p[0]-origin[0],base+h,p[1]-origin[1],c,kind)
  const grid=outline(f),q=basis(f.p,f.u),[eave,edge]=grid.bands[0]
  for(const side of pitches){
    const brow=hasBrow(f,side),low=[],high=[]
    pitch(f,grid,side,(p,h)=>put(p,h,colour,4),indices)
    for(const [x,lift,sag] of grid.xs){
      const p=q(x,side*eave),ink=lift&&brow?0x49443c:wall
      low.push(put(p,0,ink,78))
      high.push(put(p,edge+sag+(brow?lift:0),ink,78))
    }
    joinRows(low,high,side,indices)
    for(const end of pitches){
      const foot=[],top=[]
      for(const [z,h] of grid.bands){
        const p=q(f.w*end,z*side)
        foot.push(put(p,0,wall,78))
        top.push(put(p,h,wall,78))
      }
      joinRows(foot,top,side*end,indices)
    }
  }
  lightSkyline(shire,put,indices)
  flueSkyline(shire,put,indices)
}
