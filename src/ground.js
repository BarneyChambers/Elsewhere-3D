import {paintMilitary} from './military-ground.js'
import {paintHolding} from './outskirts/paint.js'
import {turfGrade} from './shire-landscape.js'
import {area,hits,dist,noise,clamp,dot,SIZE,HALF,GRID,width,street,roadLayer,lane,water,hash,random,add,sub,unit,normal,inside,inShape,centerBox,dist2,segDist2,segments,pad,rect,linedRoute,stripeSpan,basis} from './geo.js'
import {blendApproaches,refuge} from './roundabout-paving.js'
import {roadEdge,gravelPixels,openVerge} from './road-edge.js'
import {parkPaving} from './park-courts.js'
import {pavedWell} from './chinese-court-roofs.js'
import {paveYard} from './chinese-rear-plan.js'
import {marketInlay} from './chinese-market-paving.js'
import {cityAt} from './regions.js'

import {courtLines} from './pitch-layout.js'
import {fieldCode} from './furrows.js'
import {paintAirfield} from './airfield-paint.js'
import {riverEdge} from '../Elsewhere/src/drainage.js'
import {softGround,stationAprons} from './ground-cover.js'
import {paintBanks} from './waterscapes.js'
import {paintFormations} from './geomorphology.js'
import {dryWash} from './shore.js'
import {motorSite,forecourtAxis} from './motor-sites.js'
import {groundJoint,roadMaterials,roadSurface,villageLane,villageTarBlue} from './road-profile.js'

// Splat field. Red selects a material, green is occlusion and blue is painted
// markings. The shader samples full resolution repeating textures in metres.
export const mats={soil:0,grass:1,leaves:2,paving:3,asphalt:4,water:5,rock:6,sand:7,snow:8,
  mud:9,field:10,court:11,pitch:12,concrete:13,rail:14,runway:15,timber:16,flowers:17,wetland:18,blend:19}
const {soil,grass,leaves,paving,asphalt,water:sea,rock,sand,snow,mud,field,court,pitch,concrete,rail,runway,timber,flowers,wetland}=mats
const biome={
  ice:snow,alpine:rock,tundra:soil,taiga:leaves,forest:grass,grass,steppe:soil,desert:sand,dunes:sand,savanna:soil,
  rainforest:grass,scrub:soil,upland:grass,wetland,pond:sea,lake:sea,ocean:sea
}
const landuse={residential:grass,commercial:concrete,retail:paving,industrial:concrete,religious:grass,meadow:grass,grass,forest:leaves,farmland:field,farmyard:soil,orchard:grass,vineyard:field,allotments:field,recreation_ground:grass,flowerbed:flowers,military:soil}
const natural={wood:leaves,scrub:soil,heath:grass,grassland:grass,beach:sand,sand,bare_rock:rock,scree:rock,glacier:snow,wetland,water:sea}
// Signed coverage keeps antialiased yellow edges yellow. 128 is unpainted,
// dark blue values represent ivory and light blue values represent gold.
// Five material bits and three guard bits for resolving antialiased edges.
export const groundInk=m=>m*8+4
const macadamLine=(128-villageTarBlue)/.497
const groundColor=(m,a=195,line=0)=>'rgb('+groundInk(m)+','+Math.round(a)+','+Math.round(128-line*.497)+')'
export const roadInk=(t,surface)=>!street(t)&&t.highway!=='track'&&
  !(t['elsewhere:village']==='english'&&t.surface==='fine_gravel')?paving:roadMaterials[surface||roadSurface(t)]
export function groundType(t){
  if(t['elsewhere:site'])return soil
  if(t.water||t.natural==='water')return sea
  if(t.aeroway)return t.aeroway==='aerodrome'?grass:t.aeroway==='runway'?runway:concrete
  if(t.amenity==='parking')return asphalt
  if(t.landuse==='religious'&&['paved','paving_stones','cobblestone','concrete'].includes(t.surface))return paving
  if(t.amenity==='fountain'||t.leisure==='marina')return sea
  if(t.leisure==='pitch')return t.sport==='soccer'?pitch:court
  if(t.leisure==='playground')return sand
  if(t.leisure)return grass
  if(t['area:highway']||t.highway)return paving
  if(t.man_made==='pier')return timber
  if(t.railway)return concrete
  return landuse[t.landuse]??natural[t.natural]??(t.amenity?grass:undefined)
}
export function layer(f){
  const t=f.tags
  if(f.atGrade)return lane(t)?9:6
  if(t.bridge || t.man_made==='pier'||t.man_made==='breakwater')return 12
  if(f.kind==='area'){
    if(water(t)) return 5
    if(f.delta)return f.delta.kind==='dune'||f.delta.kind==='levee'?4.7:4.6
    if(f.campus?.kind==='campus')return 2.8
    if(f.campus?.kind==='grove')return 3
    if(f.fringe?.part==='yard')return 3.3
    if(f.yard)return f.yard.type==='lot'?3.2:4.1
    if(f.ghost)return f.ghost.kind==='town'?3:f.ghost.kind==='pit'?4.8:4
    if(t.building)return 14
    if(t.aeroway && t.aeroway!=='aerodrome')return 9
    if(t.leisure||t.amenity||t['area:highway'])return 4
    if(t.natural)return 1
    return t.landuse==='flowerbed'?4:2
  }
  if(t.waterway)return 3
  if(t.railway)return 8
  return roadLayer(f)
}

export function path(f,o,rings=[f.p,...(f.holes||[])]){
  const p=new Path2D()
  for(const ring of rings){
    if(!ring.length)continue
    p.moveTo(ring[0][0]-o[0],ring[0][1]-o[1])
    for(let i=1;i<ring.length;i++)p.lineTo(ring[i][0]-o[0],ring[i][1]-o[1])
    if(f.kind==='area')p.closePath()
  }
  return p
}
function stroke(ctx,p,m,w,a=195,line=0,dash=[]){
  ctx.lineWidth=w;ctx.strokeStyle=groundColor(m,a,line);ctx.setLineDash(dash);ctx.stroke(p)
}
function strip(ctx,p,w,len,m,a,line=0,angle=0){
  ctx.save();ctx.translate(...p);ctx.rotate(angle);ctx.fillStyle=groundColor(m,a,line);ctx.fillRect(-w/2,-len/2,w,len);ctx.restore()
}
// Use the original line and a bounded mitre at bends. Rebuilding the same
// path in neighbouring sectors keeps both lane offsets and dash phase.
function laneDividers(f,o,offset){
  const left=new Path2D(),right=new Path2D()
  let end
  for(let i=0;i<f.p.length;i++){
    const a=f.p[i],start=end
    if(i+1<f.p.length)end=normal(unit(sub(f.p[i+1],a)))
    const b=start||end,k=offset/Math.max(.8,1+b[0]*end[0]+b[1]*end[1])
    const dx=(b[0]+end[0])*k,dz=(b[1]+end[1])*k,x=a[0]-o[0],z=a[1]-o[1]
    if(i){
      left.lineTo(x-dx,z-dz);right.lineTo(x+dx,z+dz)
    }else{
      left.moveTo(x-dx,z-dz);right.moveTo(x+dx,z+dz)
    }
  }
  return [left,right]
}
// Track the surveyed edge with one pair of strokes per sector. Half-metre
// stations share a global tangent phase even when the road is clipped.
function wornShoulder(ctx,f,o,half){
  const trace=new Path2D()
  segments(f,centerBox(o,HALF+half+3),(a,b,u,v,s,e,len)=>{
    const origin=dot(a,u),first=Math.floor((origin+s)*2),last=Math.ceil((origin+e)*2)
    for(const side of [-1,1]){
      for(let j=first;j<=last;j++){
        const q=add(a,u,clamp(j*.5-origin,0,len))
        const [x,z]=add(q,v,side*half)
        const bank=noise(11381,x/6,z/6),chips=noise(11382,x*1.61,z*1.61)
        const d=side*clamp(.19+.29*bank+.16*chips,-.08,.43)
        const p=x-o[0]+v[0]*d,r=z-o[1]+v[1]*d
        if(j===first)trace.moveTo(p,r)
        else trace.lineTo(p,r)
      }
    }
  })
  // Fade into the existing soil. Antialias only occlusion, never the
  // numeric material or paint channels (sand mixed with mud reads as ice).
  ctx.save()
  ctx.globalCompositeOperation='multiply'
  ctx.setLineDash([])
  ctx.strokeStyle='#ffdfff';ctx.lineWidth=1.04;ctx.stroke(trace)
  ctx.strokeStyle='#ffc9ff';ctx.lineWidth=.51;ctx.stroke(trace)
  ctx.restore()
}
function curve(ctx,f,p,stage,o){
  const t=f.tags,w=width(t)
  if(f.fringe?.part==='trail'){
    if(stage!==1)return
    if(t.highway==='path'){
      stroke(ctx,p,soil,w,182)
      stroke(ctx,p,roadMaterials.dirt,.72,193)
    }else{
      stroke(ctx,p,roadMaterials.compacted,w,193)
      for(const rut of laneDividers(f,o,.78))stroke(ctx,rut,roadMaterials.compacted,.46,146)
    }
    return
  }
  // The junction pass supplies the approach markings on a dry span.
  if(f.atGrade&&stage===2)return
  if(f.abbey&&['bridge','turn','flight','shelf-steps'].includes(f.abbey.kind))return
  if(f.polder&&['pipe','waterbus','bridge','gangway'].includes(f.polder.kind))return
  if(f.hydro&&['dam','crest','penstock','catwalk'].includes(f.hydro.kind))return
  if(f.p.length<2||t.route==='ferry'||t.barrier||t.boundary||t.power||t.railway==='subway'||t.tunnel||f.pass&&t.bridge)return
  if(t.aeroway||t.railway==='platform_edge')return
  const m=t.railway?rail:t.man_made==='pier'?timber:
    t.man_made==='breakwater'?rock:t.waterway?sea:roadInk(t,f.roadSurface)
  if(!t.highway&&!t.railway&&!t.waterway&&!t.man_made)return
  if(villageLane(t)&&m<27){
    // One continuous unpainted surface from verge to verge. A little
    // silt gathers in the channels at the edges of the worn crown.
    if(stage===1){
      // Keep the registered surface for tyres and snow but use a finer,
      // rolled aggregate. Keep this pigment through all overlaid strokes.
      const macadam=m===roadMaterials.worn_asphalt?macadamLine:0
      stroke(ctx,p,m,w,163,macadam)
      stroke(ctx,p,m,w-.24,187,macadam)
      stroke(ctx,p,m,w-.71,197,macadam)
      if(macadam&&w>4){
        // Faint wheel paths where the traffic wears the lighter chips.
        // The centre is still one continuous piece of unmarked tarmac.
        stroke(ctx,p,m,w*.81,190,macadam)
        stroke(ctx,p,m,w*.65,199,macadam)
        stroke(ctx,p,m,w*.34,189,macadam)
        stroke(ctx,p,m,w*.18,196,macadam)
      }
    }
    return
  }
  if(stage===0){
    const edge=roadEdge(f)
    if(edge.walk){
      // Keep the dark verge from looping across the pavement where
      // two lengths of the same mapped street join end to end.
      if(f.source)ctx.lineCap='butt'
      // Darken the verge without cutting an unpaved strip across
      // each driveway and snow-covered doorstep.
      ctx.save()
      ctx.globalCompositeOperation='multiply'
      ctx.lineWidth=w+2*(edge.margin+.275)
      ctx.setLineDash([])
      ctx.strokeStyle='#ffaaff'
      ctx.stroke(p)
      ctx.restore()
      ctx.lineCap='round'
      stroke(ctx,p,paving,w+2*edge.margin,202)
      // Light kerb lip and a narrow occlusion line against the carriageway.
      stroke(ctx,p,paving,w+.65,247)
      stroke(ctx,p,paving,w+.25,103)
    }else if(lane(t)&&!t.bridge&&!edge.gravel&&edge.margin){
      if(openVerge(f)){
        wornShoulder(ctx,f,o,w*.5)
      }else{
        stroke(ctx,p,soil,w+2*(edge.margin+.285),169)
        stroke(ctx,p,mud,w+2*(edge.margin-.04),181)
        stroke(ctx,p,mud,w+.26,117)
      }
    }
    return
  }
  if(stage===1){
    if(f.ghost?.kind==='tram'){
      stroke(ctx,p,mud,1.94,147)
      stroke(ctx,p,rail,.67,144,0,[3.13,1.41])
      return
    }
    // The kerb stones straddle the surveyed edge, with a 55 mm lip
    // over the road and a 214 mm crown on the sidewalk. Hide the
    // raster join underneath the stone, including oblique streets.
    const kerb=t.highway&&w>=5&&roadEdge(f).walk
    stroke(ctx,p,m,kerb?w+.16:w,t.waterway?185:t.railway?157:174)
    if(f.ghost?.kind==='lane'){
      stroke(ctx,p,soil,w-.46,152)
      stroke(ctx,p,grass,1.08,129,0,[7.76,3.15])
    }
    if(m>=27&&w>=2.5&&!f.ghost){
      // A light shoulder and softer paired wheel ruts in loose aggregate.
      stroke(ctx,p,m,w-.42,206)
      const gauge=w>5.6?w*.5:1.62
      stroke(ctx,p,m,gauge+.39,146)
      stroke(ctx,p,m,gauge-.39,201)
    }else if(lane(t)){
      stroke(ctx,p,m,w-.54,202)
      if(w>5&&linedRoute(t)&&f.rotary?.kind!=='ring'){
        const edge=stripeSpan(t,w)
        // The asphalt overlaps at joins. End both strokes of the edge
        // marking squarely so the white line never loops across the mouth.
        ctx.lineCap='butt'
        stroke(ctx,p,m,edge,193,w>=12?224:151)
        stroke(ctx,p,m,edge-.36,195)
        ctx.lineCap='round'
      }
    }
    return
  }
  ctx.lineCap='butt'
  if(m<24&&linedRoute(t)&&w>=6.3&&+t.lanes!==1){
    const oneWay=t.oneway==='yes',lanes=+t.lanes||(t.highway==='motorway'?4:2)
    if(lanes>=3&&w>=9){
      const offset=lanes===3?(w-1)/6:(w-(w>15?2.68:1.36))/4
      const turning=lanes===3&&!oneWay
      for(const divider of laneDividers(f,o,offset)){
        stroke(ctx,divider,m,.185,195,turning?-231:223,turning?[3,3]:[4.1,7.3])
      }
    }
    if(!oneWay&&lanes!==3&&w>=8){
      stroke(ctx,p,m,lanes>=4?.86:.52,195,-251)
      stroke(ctx,p,m,lanes>=4?.46:.149,188)
    }else if(lanes%2===0)stroke(ctx,p,m,.202,195,oneWay?179:-247,[3.13,5.263])
  }
  else if(t.railway&&!f.ghost)stroke(ctx,p,m,2.7,101,0,[.22,.49])
  ctx.lineCap='round'
}
export function brookPath(f,o){
  return path({kind:'area',p:riverEdge(f,-1).concat(riverEdge(f,1).reverse())},o)
}
function paintBeds(ctx,beds,o){
  // Rock and sand have no lane markings. Their blue channel can
  // distinguish the exposed formation, worn path and seasonal wash.
  for(const {ring,code} of beds){
    ctx.fillStyle='rgb('+groundInk(rock)+',193,'+(166+8*code)+')'
    ctx.fill(path({kind:'area',p:ring},o))
  }
}
function paintWash(ctx,f,p){
  const trail=f.canyon.part==='trail'
  if(!trail&&!dryWash(f))return
  ctx.setLineDash([])
  const w=trail?1.34:width(f.tags)
  ctx.lineWidth=w+.32
  ctx.strokeStyle='rgb('+groundInk(sand)+',168,174)'
  ctx.stroke(p)
  ctx.lineWidth=w*.81
  ctx.strokeStyle=trail?'rgb('+groundInk(sand)+',218,234)':'rgb('+groundInk(sand)+',192,184)'
  ctx.stroke(p)
}
// The sheet itself is a mesh. Expose the wet rock behind the spray,
// leaving the ordinary stream above the lip and the pool at the foot.
function fallBed(ctx,f,o){
  const {lip,foot,steps}=f.cataract
  const point=basis(sub(lip,o),unit(sub(foot,lip)))
  const bed=new Path2D()
  for(const side of [-1,1])for(let i=0;i<steps.length;i++){
    const [along,,span]=steps[side===1?steps.length-1-i:i]
    const q=point(along,side*(span/2+.72))
    if(!i&&side===-1)bed.moveTo(...q)
    else bed.lineTo(...q)
  }
  bed.closePath()
  ctx.fillStyle=groundColor(rock,142)
  ctx.fill(bed)
}
// Bring both pavements up to each tangent. At a close pair of mouths
// the return can be a shared nose only a metre wide. Fold the paving
// no farther than its centre and keep both carriageways clear.
function paintRoundabout(ctx,j,o){
  const asphalt=roadMaterials[j.surface]
  const fill=(p,m,shade)=>{
    ctx.fillStyle=groundColor(m,shade)
    ctx.fill(path({kind:'area',p},o))
  }
  const stripe=(p,w=.16,colour=202,dash=[])=>stroke(ctx,path({p},o),asphalt,w,193,colour,dash)
  for(const c of j.corners){
    const outer=c.p.map((p,i)=>add(p,c.normals[i],Math.min(2.09,c.r*.98)))
    fill(c.p.concat(outer.reverse()),paving,202)
    stroke(ctx,path(c,o),paving,.57,231)
  }
  for(const a of j.arms){
    const q=basis(a.origin,a.u)
    for(const [i,start] of a.edges.entries()){
      const d=i?1:-1
      const end=Math.max(start,a.depth,a.crossing+.56)
      fill([q(start,a.w*d),q(start,(a.w+2.07)*d),q(end,(a.w+2.07)*d),q(end,a.w*d)],paving,202)
    }
  }
  fill(j.p,asphalt,197)
  // Paint the rim first. The circulating lane, cobbled truck apron and
  // planted core all use the radii also used by the tyre simulation.
  const disc=(radius,m,shade)=>{
    ctx.beginPath()
    ctx.arc(...sub(j.centre,o),radius,0,Math.PI*2)
    ctx.fillStyle=groundColor(m,shade)
    ctx.fill()
  }
  disc(j.apron,roadMaterials.cobblestone,187)
  disc(j.core,grass,180)
  for(const c of j.corners){
    stroke(ctx,path(c,o),asphalt,.24,133)
    stripe(c.p.map((p,i)=>add(p,c.normals[i],-.51)),.18,164)
  }
  for(const a of j.arms){
    const q=basis(a.origin,a.u)
    for(const [i,start] of a.edges.entries()){
      const y=(i?1:-1)*(a.w-a.inset)
      const end=a.marked?a.depth:Math.min(a.depth,a.crossing-1.24)
      if(end>start+.025)stripe([q(start,y),q(end,y)],.18,164)
    }
    const {front,back,raised,crossing}=refuge(a)
    const x=front-.21,end=crossing?Math.min(a.depth-.12,a.crossing-1.29):a.depth-.12
    if(raised){
      const edge=s=>[q(x+.37,s*.49),q(back-.41,s*.257)]
      stripe([q(end,0),...edge(-1).reverse(),q(x,0),...edge(1),q(end,0)],.145,211)
    }else if(end-x>1.25){
      const wide=Math.min(.43,(end-x)*.156)
      stripe([q(end,0),q(x+.24,-wide),q(x,0),q(x+.24,wide),q(end,0)],.145,211)
    }
  }
}

function doubleLine(ctx,p,m){
  stroke(ctx,p,m,.52,195,-251)
  stroke(ctx,p,m,.149,188)
}

// Carry the outer kerbs around the whole fan. A single centre stripe
// separates directions until the splitter islands, with short white
// guides aligned to the streets beyond. Anchor everything in world space.
function paintFan(ctx,j,index,m,o){
  const first=j.arms[index],{count,end,controlled,tip}=first.fan
  const {origin,u,w,line:mouth}=first.branch
  const at=i=>j.arms[(index+i)%j.arms.length],point=basis(origin,u)
  const from=point(mouth,0)
  const taper=Math.min(9,(end-mouth)*.5)
  const centre=tip?add(tip,u,-taper):add(at(1).origin,at(1).u,at(1).depth)
  doubleLine(ctx,path({p:[from,centre]},o),m)
  if(controlled)stroke(ctx,path({p:[point(mouth,.6-w),point(mouth,-.34)]},o),m,.36,198,235)
  if(tip){
    // A painted nose widens into the actual island between the two roads.
    const q=basis(centre,u),v=x=>.21+.43*x/taper
    for(let x=1.6;x<taper-.45;x+=1.6)
      stroke(ctx,path({p:[q(x,-v(x)),q(x-.43,0),q(x,v(x))]},o),m,.14,195,186)
    for(const side of [-1,1])
      stroke(ctx,path({p:[q(0,side*v(0)),q(taper,side*v(taper))]},o),m,.17,195,204)
  }
  for(const side of [-1,1]){
    const a=at(side<0?0:count-1)
    const to=add(a.origin,a.u,a.depth)
    const sep=(w-.6)*.5
    const bend=(end-mouth)*.34
    const guide=new Path2D()
    guide.moveTo(...sub(point(mouth,side*sep),o))
    guide.bezierCurveTo(...sub(point(mouth+bend,side*sep),o),...sub(add(to,a.u,-bend),o),...sub(to,o))
    stroke(ctx,guide,m,.186,195,206,[2.2,2.7])
  }
}

// Overwrite the independent road strokes with one unmarked turning area.
// Shoulder lines stop at the mouth and the paving follows the kerb returns.
function paintJunctions(ctx,junctions,o){
  if(!junctions?.length)return
  ctx.save()
  ctx.lineCap='butt'
  for(const j of junctions){
    if(j.circle){paintRoundabout(ctx,j,o);continue}
    const m=roadMaterials[j.surface],village=j.arms.every(a=>a.village)
    for(const c of j.corners){
      const arc=path(c,o)
      if(c.walkA||c.walkB){
        // Wrap the pavement round the outside radius. Where the side
        // street has only a shoulder, narrow the footway into that verge.
        const outer=c.p.map((p,i)=>{
          const t=i/(c.p.length-1)
          const w=.32+1.76*((c.walkA?1-t:0)+(c.walkB?t:0))
          return add(p,sub(c.centre,p),Math.min(.98,w/c.r))
        })
        ctx.fillStyle=groundColor(paving,202)
        ctx.fill(path({kind:'area',p:c.p.concat(outer.reverse())},o))
        stroke(ctx,arc,paving,.61,236)
      }else if(!village)stroke(ctx,arc,mud,.88,155)
    }
    const macadam=village&&m===roadMaterials.worn_asphalt?macadamLine:0
    ctx.fillStyle=groundColor(m,199,macadam)
    ctx.fill(path({kind:'area',p:j.p},o))
    for(const c of j.corners)stroke(ctx,path(c,o),m,.33,136,macadam)
    for(const [index,a] of j.arms.entries()){
      const centre=sub(a.origin||j.centre,o)
      let point=basis(centre,a.u)
      // At a skew crossing one edge continues farther than the other.
      // Run each white line exactly to the start of its own bend.
      if(a.edges)for(let i=0;i<2;i++){
        const start=a.edges[i],wide=a.w>=6
        if(a.depth-start<.03)continue
        const y=(i?1:-1)*(a.stripe/2-.09),edge=new Path2D()
        edge.moveTo(...point(start,y));edge.lineTo(...point(a.depth,y))
        stroke(ctx,edge,m,.18,193,wide?224:151)
      }
      // On wide skew turns one kerb may run several car lengths beyond
      // the other. Bring the dashed divider to the short side, then leave
      // the shared turning space clear.
      if(a.fan)paintFan(ctx,j,index,m,o)
      if(a.divider)doubleLine(ctx,path({p:[add(a.origin,a.u,a.line),add(a.origin,a.u,a.depth)]},o),m)
      if(!a.branch&&a.origin&&a.edges&&a.w<4&&a.lanes===2&&!a.oneWay){
        const start=Math.max(6.82,Math.min(...a.edges)+.34,a.mark?a.line:0)
        if(a.depth-start>3.1){
          const guide=new Path2D()
          guide.moveTo(...point(start,0));guide.lineTo(...point(a.depth-.19,0))
          stroke(ctx,guide,m,.185,195,-224,[1.45,1.81])
        }
      }
      if(a.fork){
        // Only the outer lines survive on the shared section. One broken
        // centre line splits smoothly towards the two outbound streets.
        // Anchor the dash phase to the junction, even across sector seams.
        const b=j.arms[(index+1)%j.arms.length],{split,u}=a.fork
        point=basis(centre,u)
        const stem=new Path2D()
        stem.moveTo(...point(a.line,0));stem.lineTo(...point(split,0))
        stroke(ctx,stem,m,.202,195,-247,[3.13,5.263])
        for(const branch of [a,b]){
          const path=new Path2D(),to=basis(centre,branch.u)
          const bend=(branch.depth-split)*.42
          path.moveTo(...point(split,0))
          path.bezierCurveTo(...point(split+bend,0),...to(branch.depth-bend,0),...to(branch.depth,0))
          stroke(ctx,path,m,.202,195,-247,[3.13,5.263])
        }
      }
      if(a.opening){
        // Short white guides follow the existing four-lane dividers.
        // Start the pattern at the centre so opposite halves line up.
        for(const side of [-1,1]){
          const guide=new Path2D(),y=side*a.stripe/4
          guide.moveTo(...point(.82,y));guide.lineTo(...point(a.depth-.48,y))
          stroke(ctx,guide,m,.165,195,190,[1.13,1.64])
          if(a.opening>=a.depth)continue
          const yellow=new Path2D()
          yellow.moveTo(...point(a.opening,side*.33));yellow.lineTo(...point(a.depth,side*.33))
          stroke(ctx,yellow,m,.20,195,-251)
        }
      }
      if(a.crosswalk){
        const bars=new Path2D(),n=Math.round(a.w*2/.96)
        for(let i=0;i<n;i++){
          const y=a.w*(2*(i+.5)/n-1)
          bars.moveTo(...point(a.crosswalk-1,y));bars.lineTo(...point(a.crosswalk+1,y))
        }
        stroke(ctx,bars,m,.46,195,213)
      }
      // Incoming traffic keeps right. Leave the outbound lane clear.
      if(a.connector&&a.mark==='stop'&&a.lined&&!a.oneWay){
        const centre=new Path2D()
        centre.moveTo(...point(a.line,0));centre.lineTo(...point(Math.min(a.span,a.depth+4),0))
        stroke(ctx,centre,m,.19,195,-247)
      }
      if(!a.mark)continue
      const w=a.w*(a.oneWay?2:1)
      const y=a.oneWay?0:-a.w*.5,x=a.line
      const line=new Path2D()
      line.moveTo(...point(x,y-w*.5+.29));line.lineTo(...point(x,y+w*.5-.29))
      const stop=a.mark==='stop'
      stroke(ctx,line,m,a.sign?.46:stop?.36:.25,198,235,stop?[]:[.57,.34])
      if(stop||a.fork||x+2.76>a.depth)continue
      if(!a.oneWay&&!a.lined){
        const divider=new Path2D()
        divider.moveTo(...point(x,0));divider.lineTo(...point(a.depth-.16,0))
        stroke(ctx,divider,m,.14,195,184)
      }
      const triangle=new Path2D()
      triangle.moveTo(...point(x+.85,y-.6))
      triangle.lineTo(...point(x+.85,y+.6))
      triangle.lineTo(...point(x+2.42,y))
      triangle.closePath()
      stroke(ctx,triangle,m,.183,196,223)
    }
  }
  ctx.restore()
}
function markCrossings(ctx,fs,o){
  for(const f of fs){
    if(f.kind!=='point')continue
    const t=f.tags,p=f.p[0]
    if(!inside(p,centerBox(o,HALF+15)))continue
    if(t.highway==='turning_circle'){
      ctx.fillStyle=groundColor(asphalt);ctx.beginPath();ctx.arc(...sub(p,o),+t.diameter/2||7.5,0,Math.PI*2);ctx.fill()
    } else if(t.highway==='crossing'){
      let best=1e5,a,w,m
      for(const r of fs)if(r.kind==='line'&&(lane(r.tags)||f.rotary&&r.id===f.rotary.host))segments(r,centerBox(p,9),(q,b,u)=>{
        const d=segDist2(p,q,b)
        if(d<best){best=d;a=Math.atan2(u[1],u[0]);w=width(r.tags);m=roadInk(r.tags,r.roadSurface)}
      })
      if(a!=null){
        ctx.save();ctx.translate(...sub(p,o));ctx.rotate(a)
        for(let y=-w/2+.6;y<w/2-.25;y+=.97)strip(ctx,[0,y],3.4,.49,m,189,181)
        ctx.restore()
      }
    }
  }
}
const pavementInk=groundInk(paving),carriageInk=groundInk(asphalt)

// A dry paving boundary is a two-ink blend, not a new material. Keep
// the high five bits for material. In the remaining three bits, 3
// and 4 are neutral (rounding after a shadow multiply). Paver cells
// have three levels each towards asphalt or earth. Other cells can
// only blend towards pavers. See walkSample in the terrain shader.
function walkPair(data,k,v,step,row){
  const a=data[k-step],b=data[k+step]
  const left=Math.abs(a-pavementInk)<=1
  if(!left&&Math.abs(b-pavementInk)>1)return -1
  const far=left?b:a,c=(far&248)+4
  if(Math.abs(far-c)>1)return -1
  if(c===pavementInk)return Math.abs(v-c)<=1?c:-1
  // If a shadow rounded the water ink, check for a real water
  // sample one step farther offshore. Never wrap across rows.
  if(c===groundInk(sea)&&far!==c){
    const next=k+(left?2:-2)*step
    if(data[next]!==c||step===4&&Math.floor(next/row)!==Math.floor(k/row))return -1
  }
  const t=(v-pavementInk)/(c-pavementInk)
  return t<-.14||t>1.14?-1:c
}
const walkBlendInk=c=>c>=0&&(c<=groundInk(leaves)||c===groundInk(mats.blend)||c===carriageInk)
function walkEdge(c,v,k,fringe){
  if(c===pavementInk)return c
  const t=(v-pavementInk)/(c-pavementInk)
  if(walkBlendInk(c)){
    if(t<=.5){
      const part=Math.round(t*6)
      if(part>0)fringe.push(k*8+(c===carriageInk?3-part:4+part))
    }else{
      const part=Math.round((1-t)*12)
      if(part>0)fringe.push(k*8+((4+part)&7))
    }
  }
  return t<=.5?pavementInk:c
}

// A partly covered pixel on the next scanline can be a perfect match
// for a third ink. Prefer two solid samples across the edge to a closer
// number along it. Shadows can round either endpoint down by one.
function jointSpan(data,k,step,v){
  const a=data[k-step],b=data[k+step]
  if(a===b||(a&7)<3||(a&7)>4||(b&7)<3||(b&7)>4)return 0
  const left=1<<(a>>3),right=1<<(b>>3)
  if(!((left&groundJoint.loose)&&(right&groundJoint.sealed)||
       (right&groundJoint.loose)&&(left&groundJoint.sealed)))return 0
  if(data[k-step+3]!==255||data[k+step+3]!==255)return 0
  const lo=Math.min(a,b)&248,hi=Math.max(a,b)&248
  return v>=lo+3&&v<=hi+4?hi-lo:0
}

// Canvas blends the numeric material channel too. Halfway between a dirt
// drive and a lawn is code 5 (water), even if neither was ever painted.
// Snap edge texels to a locally present ink. Continuous AO and road paint
// stay untouched. Run this once in the generation worker, never per frame.
function repairTexel(data,k,v,row,stencil,dryEdge,fringe,joints){
  if(v%8===4&&
    (k+4<data.length&&v===data[k+4]||k>=4&&v===data[k-4])&&
    (k+row<data.length&&v===data[k+row]||k>=row&&v===data[k-row])){
    if(dryEdge&&v>>3===sea)data[k]=dryEdge(k)??v
    return
  }
  if(fringe){
    // Canvas rounding after a shadow multiply can take one unit off
    // a flat colour. Read the opposing sides of the pavement before
    // allowing a diagonal neighbour to pull paving out onto asphalt.
    const x=k%row
    const across=x&&x<row-4?walkPair(data,k,v,4,row):-1
    const along=k>=row&&k+row<data.length?walkPair(data,k,v,row,row):-1
    // A run along the slope may look like asphalt when it is just
    // a partial sample of sand or water. Prefer the full ink range.
    const c=across<0||along>=0&&Math.abs(along-pavementInk)>Math.abs(across-pavementInk)?along:across
    if(c>=0){
      const value=walkEdge(c,v,k,fringe)
      data[k]=value>>3===sea&&dryEdge?dryEdge(k)??value:value
      return
    }
  }
  const x=k%row,edge=x===0||x===row-4
  if(data[k+3]===255){
    const across=edge?0:jointSpan(data,k,4,v)
    const down=k<row||k+row>=data.length?0:jointSpan(data,k,row,v)
    if(across||down){
      const step=across>=down?4:row
      const a=(data[k-step]&248)+4,b=(data[k+step]&248)+4
      data[k]=Math.abs(v-a)<=Math.abs(v-b)?a:b
      // Keep the fraction of the other material before snapping the
      // survey ID. As with walkEdge, reserve 3 and 4 for neutral inks.
      if(joints&&data[k+2]===128&&v>Math.min(a,b)&&v<Math.max(a,b)){
        const part=Math.round(12*Math.abs(v-data[k])/Math.abs(a-b))
        if(part>0)joints.push(k*256+(data[k]&248)+(part<=3?part-1:part+1))
      }
      return
    }
  }
  let best=256,next=v
  for(let i=0;i<8;i++){
    const a=k+stencil[i]
    if(a<0||a>=data.length||edge&&Math.abs(a%row-x)>4)continue
    const r=data[a]
    if(r===v||r%8!==4)continue
    // A single intermediate colour can be exactly the water ink. Do
    // not let it seed a spurious wet strip down a diagonal road.
    if(fringe&&r===groundInk(sea)&&data[a-row]!==r&&data[a+row]!==r&&
       (a%row===0||data[a-4]!==r)&&(a%row===row-4||data[a+4]!==r))continue
    const delta=Math.abs(v-r)
    if(delta<best){best=delta;next=r}
  }
  data[k]=next>>3===sea&&dryEdge?dryEdge(k)??next:next
}

export function resolveSurface(data,res,tile,dryEdge,walk=false,joints){
  const row=res*4,stencil=[-4,4,-row,row,-row-4,row+4,row-4,4-row]
  const last=data.length-row,fringe=walk?[]:null
  let k=0,materials=0
  for(;k<last;k+=4){
    const v=data[k]
    if(v!==data[k+4]||v!==data[k+row])repairTexel(data,k,v,row,stencil,dryEdge,fringe,joints)
    // Four consecutive texels can pass together when each matches
    // its right and lower neighbours. AO and line paint may still vary.
    else if(k+16<=last&&v===data[k+8]&&v===data[k+12]&&v===data[k+16]&&
      v===data[k+row+4]&&v===data[k+row+8]&&v===data[k+row+12])k+=12
    // One bit per repaired ink. Fast runs share a material. Collect it
    // here so the render thread never has to rescan a 4 MiB mask.
    materials|=1<<(data[k]>>3)
  }
  // No row below the final scanline. Keep all hot-loop reads in range.
  for(;k<data.length;k+=4){
    repairTexel(data,k,data[k],row,stencil,dryEdge,fringe,joints)
    materials|=1<<(data[k]>>3)
  }
  // Apply the sub-texel amounts after the neighbourhood pass so they
  // cannot affect the choice of material in a subsequent row.
  if(fringe)for(const p of fringe){
    const i=p>>3
    data[i]=(data[i]&248)|(p&7)
  }
  if(tile)tile.terrainMaterials=materials
  return data
}

// Apply only after the surveyed shoulders, banks and rock faces. Their
// data takes priority. Blue 127 is inside the unpainted tolerance and
// distinguishes a dry joint from a ploughed shoulder (129) or kerb.
export function finishJoints(mask,joints){
  for(const stamp of joints){
    const k=stamp>>>8
    if(mask[k]!==((stamp&248)+4)||mask[k+2]!==128||mask[k+3]!==255)continue
    mask[k]=stamp&255
    mask[k+2]=127
  }
}

// At low detail several neighbouring asphalt/soil samples can blend to
// precisely the water ink. Repair only the immediate unmarked road edge,
// testing mapped lakes and channels even when a bank crosses this sector.
function dryRoadEdges(tile,res,base,roads,features){
  if(base===sea||tile.canyonBeds?.length)return
  const edges=[],streams=[],pools=[]
  for(const [f] of roads)if(roadEdge(f).gravel||villageLane(f.tags)||openVerge(f)){
    const half=width(f.tags)*.5,ink=groundInk(roadInk(f.tags,f.roadSurface))
    segments(f,pad(tile.box,half+1),(a,b)=>edges.push({a,b,half,ink}))
  }
  if(!edges.length)return
  for(const f of features){
    if(f.kind==='area'&&groundType(f.tags)===sea)pools.push(f)
    if(f.kind==='line'&&f.tags.waterway){
      const w=width(f.tags)*.5
      segments(f,pad(tile.box,Math.max(w,64)),(a,b,u,v,s,e,len,i)=>{
        const r=f.widths?Math.max(f.widths[i-1],f.widths[i],2*w)/2:w
        streams.push({a,b,r})
      })
    }
  }
  return k=>{
    const p=[tile.box[0]+(k/4%res+.5)*SIZE/res,tile.box[1]+(Math.floor(k/4/res)+.5)*SIZE/res]
    for(const edge of edges){
      const d=Math.sqrt(segDist2(p,edge.a,edge.b))-edge.half
      if(Math.abs(d)>.6)continue
      if(streams.some(e=>segDist2(p,e.a,e.b)<=e.r*e.r)||pools.some(f=>inShape(p,f)))return
      return d<0?edge.ink:groundInk(base)
    }
  }
}
// Paint on the mapped estate, including the part of a loading bay that
// spills into another sector. The road and footway passes run afterwards.
function loadingLines(ctx,tile,o){
  for(const lot of tile.fs){
    if(lot.tags.landuse!=='industrial'||lot.kind!=='area')continue
    ctx.save()
    ctx.clip(path(lot,o),'evenodd')
    for(const f of tile.blocks){
      if(!['warehouse','industrial'].includes(f.tags.building)||!hits(lot.box,f.box))continue
      const ps=f.p,flip=area(ps)>0?-1:1
      for(let i=0;i<ps.length;i++){
        const a=ps[i],b=ps[(i+1)%ps.length],len=dist(a,b)
        if(len<8.6)continue
        const h=hash(f.id+'/line/'+i),w=Math.min(5.32,len*.46)
        ctx.save();ctx.translate(...sub(a,o));ctx.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]));ctx.scale(1,flip)
        // Keep-clear perimeter and intermittent walking lane.
        strip(ctx,[len*.5,1.86],len-.77,.129,concrete,156,142)
        for(let x=1;x<len-1;x+=2.18)strip(ctx,[x,1.57],1.14,.091,concrete,181,93)
        if(len>14&&h%5!==0){
          const depth=5+h%4
          ctx.translate(len*.5,1.97)
          for(const s of [-1,1]){
            strip(ctx,[s*w*.5,depth*.5],.134,depth,concrete,174,-189)
            strip(ctx,[s*(w*.5-.57),depth],1.24,.14,concrete,187,-181)
            strip(ctx,[s*.835,depth*.48],.284,depth*.96,concrete,132)
            strip(ctx,[s*.835,depth*.46],.166,depth*.84,concrete,112)
          }
          for(let x=-w*.5+.401;x<=w*.5-.3;x+=.63)strip(ctx,[x,.56],.242,1.15,concrete,168,204,.59)
          if(h&4)for(const z of [1.92,2.64]){
            for(const a of [-1,1])strip(ctx,[a*.309,z],.124,.876,concrete,166,197,-a*.811)
          }
        }
        ctx.restore()
      }
    }
    ctx.restore()
  }
}
// Every intersecting sector uses the same medallion at the surveyed centre.
// Use the ground material channels so the stones follow slopes, rain and snow.
export function squarePaving(ctx,plan,outline,o,tradition){
  const {p,u,room,nodes,theme}=plan
  ctx.save()
  ctx.clip(outline,'evenodd')
  ctx.translate(...sub(p,o))
  // The two axial bands turn through half a revolution. Isolate that
  // transform so every pad below starts with its surveyed world offset.
  ctx.save()
  ctx.rotate(Math.atan2(u[1],u[0]))
  // Tint local paving in the continuous blue channel. Antialiased edges
  // between the three stones can never become a different surface.
  const red=groundColor(paving,182,-250),jade=groundColor(paving,184,250)
  const warm=groundColor(paving,233),slate=groundColor(paving,152)
  const field=theme%2?jade:red,trim=theme%2?red:jade,tau=2*Math.PI
  const ring=(radius,fill)=>{
    ctx.fillStyle=fill
    ctx.beginPath();ctx.arc(0,0,radius,0,tau);ctx.fill()
  }
  const band=(x,y,w,d,c)=>{ctx.fillStyle=c;ctx.fillRect(x-w/2,y-d/2,w,d)}
  const a=room*.958
  for(let j=0;j<2;j++){
    band(0,0,a*2,5.8,slate)
    band(0,0,a*2,5.1,warm)
    band(0,0,a*2,4.32,groundColor(paving,183))
    for(let x=0;x<a-1.6;x+=2.1){
      for(const s of [-1,1])band((x+.6)*s,0,.32,4.32,slate)
    }
    ctx.rotate(Math.PI/2)
  }
  const outer=Math.min(room*.6,room>=25?11.67:7.8)
  const inlay=tradition&&marketInlay(ctx,tradition,plan,{band,ring,warm,slate,red,jade,grey:groundColor(paving,187)})
  if(inlay)inlay.centre(outer)
  else{
    ring(outer,trim);ring(outer-.48,warm);ring(outer-1.02,field);ring(outer-1.59,slate)
    for(let i=0;i<16;i++){
      const l=i*tau/16,a=l+tau/32,b=l+tau/16
      const z=outer-1.61
      ctx.beginPath();ctx.moveTo(0,0)
      ctx.lineTo(Math.cos(l)*z,Math.sin(l)*z)
      ctx.lineTo(Math.cos(a)*z*.765,Math.sin(a)*z*.765)
      ctx.lineTo(Math.cos(b)*z,Math.sin(b)*z)
      ctx.fillStyle=i%2?warm:field;ctx.fill()
    }
    ring(outer*.614,trim);ring(outer*.579,warm);ring(outer*.542,field);ring(outer*.466,slate)
  }
  ctx.restore()
  for(const node of nodes){
    if(node===nodes[0])continue
    const {type,u}=node
    ctx.save();ctx.translate(...sub(node.p,p));ctx.rotate(Math.atan2(u[1],u[0]))
    if(inlay)inlay.pad(type)
    else if(type==='stall'){
      band(0,0,6.08,5.48,trim);band(0,0,5.62,5.01,warm);band(0,0,5.1,4.53,field)
    }else if(type==='cafe'){
      ring(3.15,trim);ring(2.87,warm);ring(2.57,field)
    }else if(type==='pergola'){
      band(0,0,5.68,4.03,field);band(0,0,5.16,3.56,slate)
    }else{
      const w=type==='garden'?5.24:2.96
      band(0,0,w,2.98,trim);band(0,0,w-.62,2.42,slate)
    }
    ctx.restore()
  }
  ctx.restore()
}
// A field in plan view may cross a road. Trim only its crop ink, retaining
// asphalt, ditches, houses and water. Interpolate the surveyed disturbance
// between the same two-metre vertices as the ground and rock mask.
export function trimCrops(data,res,tile){
  const a=tile.batter,step=GRID/res,w=GRID+1
  const fieldInk=groundInk(field),soilInk=groundInk(tile.cover?mats.blend:grass)
  for(let j=0,k=0;j<res;j++){
    const z=(j+.5)*step,b=Math.floor(z),t=z-b
    for(let i=0;i<res;i++,k+=4){
      if(data[k]!==fieldInk)continue
      const x=(i+.5)*step,c=Math.floor(x),u=x-c,q=b*w+c
      const v=(1-t)*(a[q]*(1-u)+a[q+1]*u)+t*(a[q+w]*(1-u)+a[q+w+1]*u)
      if(v<47)continue
      data[k]=soilInk
      tile.terrainMaterials|=1<<(soilInk>>3)
    }
  }
}

// Cache a soft contact print for the woodland floor. The denser centre
// grounds the trunk. Ragged bands of lighter litter follow the roots.
// As for the radial gradients, multiply only the green occlusion channel.
let pinePrint
function pineShade(){
  if(pinePrint)return pinePrint
  const size=64,canvas=new OffscreenCanvas(size,size)
  const ctx=canvas.getContext('2d'),stamp=ctx.createImageData(size,size)
  for(let i=0;i<size*size;i++){
    const x=2*(i%size+.5)/size-1,z=2*(Math.floor(i/size)+.5)/size-1
    const r=Math.sqrt(x*x+z*z),a=Math.atan2(z,x)
    const rim=.79+.094*Math.sin(5*a+r*3)+.081*Math.sin(9*a-4*r)
    const patch=Math.sin(x*19+z*7)+Math.sin(z*16-x*9)+Math.cos(a*7+r*7)
    const shade=113*Math.exp(-r*r*11)+Math.max(0,1-r/rim)*(81+21*patch)
    stamp.data.set([255,255-shade,255,255],4*i)
  }
  ctx.putImageData(stamp,0,0)
  pinePrint=canvas
  return canvas
}

// A prop belongs to one sector even if its shadow stretches into the
// next. Only the clipped stamps need an edge fade. Multiply the green
// channel of the existing mask, leaving the shared street, building,
// water and paint channels intact. The radial stops match the canvas.
export function edgeShade(mask,res,x,z,w,d,angle){
  const px=res/SIZE,c=Math.cos(angle),s=Math.sin(angle)
  const rx=Math.hypot(w*c,d*s),rz=Math.hypot(w*s,d*c)
  const left=Math.max(0,Math.floor((x+HALF-rx)*px)),top=Math.max(0,Math.floor((z+HALF-rz)*px))
  const right=Math.min(res,Math.ceil((x+HALF+rx)*px)),bottom=Math.min(res,Math.ceil((z+HALF+rz)*px))
  const falloff=Math.max(.72,Math.min(1.64,Math.min(w,d)*1.32))
  for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
    const a=(i+.5)/px-HALF-x,b=(j+.5)/px-HALF-z
    const u=(a*c+b*s)/w,v=(b*c-a*s)/d,r2=u*u+v*v
    if(r2>=1)continue
    const distance=Math.min(i,j,res-i-1,res-j-1)/px
    const t=Math.min(1,distance/falloff),fade=t*t*(3-2*t)
    const r=Math.max(0,(Math.sqrt(r2)-.1)/.9)
    const shade=r<.64?186-r*85/.64:101*(1-r)/.36
    const k=(j*res+i)*4+1
    mask[k]=Math.round(mask[k]*(1-shade*fade/255))
  }
}

// The splat is clamped at the sector boundary. Its last texel is half a
// sample short of that boundary, so even a smooth gradient can jump to
// a different shade on the next sector. Draw a one-pixel margin and give
// both sectors the same midpoint shade. The only other continuous value
// here is coverage between the same pair of dry paving and ground inks.
export function groundMask(ctx,res,walk=false){
  const mask=new Uint8Array(ctx.getImageData(1,1,res,res).data.buffer)
  const end=res+1,row=res*4,last=(res-1)*row
  const top=ctx.getImageData(0,0,res+2,1).data,bottom=ctx.getImageData(0,end,res+2,1).data
  const left=ctx.getImageData(0,1,1,res).data,right=ctx.getImageData(end,1,1,res).data
  function meet(k,strip,i,step){
    mask[k+1]=(mask[k+1]+strip[i+1]+1)>>1
    if(!walk||mask[k]===strip[i])return
    const c=walkPair(mask,k,mask[k],step,row)
    if(!walkBlendInk(c)||walkPair(strip,i,strip[i],4,strip.length)!==c)return
    // Never turn a solid sample or a change of material into a blend.
    const a=(mask[k]-pavementInk)/(c-pavementInk),b=(strip[i]-pavementInk)/(c-pavementInk)
    if(a>0&&a<1&&b>0&&b<1&&(a>.5)===(b>.5))mask[k]=(mask[k]+strip[i]+1)>>1
  }
  for(let i=1;i<res-1;i++){
    const x=i*4,y=i*row
    meet(x,top,x+4,4)
    meet(last+x,bottom,x+4,4)
    meet(y,left,x,row)
    meet(y+row-4,right,x,row)
  }
  for(const j of [0,res-1])for(const i of [0,res-1]){
    const k=j*row+i*4+1,h=j?bottom:top,v=i?right:left
    mask[k]=(mask[k]+v[j*4+1]+h[i*4+5]+h[i?end*4+1:1]+2)>>2
  }
  return mask
}

// Keep a single backing surface per worker. getImageData returns a fresh
// transfer buffer, and the next sector fully repaints this canvas.
let brush
export function paint(tile,res=1024) {
  // A walking survey needs the physical sector without a ground texture.
  // Browser workers expose a canvas, but cannot read zero pixels.
  if(res===0||typeof OffscreenCanvas==='undefined')return null
  const span=res+2
  const ctx=brush?.canvas.width===span?brush:new OffscreenCanvas(span,span).getContext('2d',{alpha:false,willReadFrequently:true})
  brush=null
  ctx.save()
  ctx.beginPath()
  const {origin:o,fs}=tile
  ctx.setTransform(res/SIZE,0,0,res/SIZE,span/2,span/2)
  const surface=biome[tile.env.biome]??grass
  // A shore tile can have its centre on the water. Only its mapped rings
  // are wet. Leave the adjacent bank and holes dry, even on this side.
  const shoreline=surface===sea&&fs.some(f=>f.kind==='area'&&water(f.tags))
  const base=shoreline?grass:surface
  const baseMaterial=tile.cover&&base!==sea?mats.blend:base
  ctx.fillStyle=groundColor(baseMaterial)
  ctx.fillRect(-HALF-1,-HALF-1,SIZE+2,SIZE+2)
  ctx.lineCap='round';ctx.lineJoin='round'
  // Draw the sea below a structural freight deck. Port pavement, stacks
  // and submerged sidings must never be projected onto the water mask.
  const sorted=fs.filter(f=>!f.waterscape&&f.kind!=='point'&&!f.tags.building&&!f.propertyId&&!f.port).sort((a,b)=>layer(a)-layer(b))
  const roads=[],bridges=[]
  let beds=tile.canyonBeds
  for(const f of sorted){
    if(beds&&layer(f)>=3){
      paintBeds(ctx,beds,o)
      beds=null
    }
    const t=f.tags,p=path(f,o)
    if(f.fringe?.part==='yard')paintHolding(ctx,f.fringe,o,mats,groundColor)
    else if(f.yard&&!t.highway){
      if(f.kind!=='area')continue
      const {code,type}=f.yard
      const cover={wind:grass,pylons:grass,solar:grass,radio:grass,waste:mud,glass:soil}
      const material=type==='lot'?cover[code]??concrete:type==='panels'?grass:type==='cell'?mud:concrete
      ctx.fillStyle=groundColor(material,type==='lot'?199:158)
      ctx.fill(p)
    }
    else if(f.canyon)paintWash(ctx,f,p)
    else if(f.kind==='area'){
      if(f.abbey?.kind==='close')continue
      if(f.ghost){
        const m={town:grass,green:grass,yard:mud,pit:rock}[f.ghost.kind]
        if(m!=null){
          ctx.fillStyle=groundColor(m,f.ghost.kind==='town'?149:182)
          ctx.fill(p)
        }
        continue
      }
      if(f.hydro?.kind==='platform'||f.polder&&['boat','landing','quay'].includes(f.polder.kind))continue
      if(f.polder?.kind==='isle'){
        ctx.fillStyle=groundColor(paving,151)
        ctx.fill(p)
        ctx.strokeStyle=groundColor(paving,165);ctx.lineWidth=6;ctx.stroke(p)
        continue
      }
      // The mapped boundary can span kilometres of soil, grass or
      // mountain. Pave just the real service lanes and encampments.
      if(t.landuse==='military'&&!t.building)continue
      const m=groundType(t)
      if(m===undefined)continue
      if(t.aeroway==='aerodrome')continue
      const plan=tile.courts?.find(c=>c.area.id===f.id)
      // Keep hard edges on constructed surfaces and water. Natural parcels
      // share the underlying cover field and have no per-polygon tint seam.
      ctx.fillStyle=!plan&&softGround(t)!==undefined?groundColor(tile.cover?mats.blend:m):groundColor(plan?paving:m,178+(hash(f.id)%31))
      if(m===grass&&!plan&&t['elsewhere:village']==='english'){
        ctx.fillStyle='rgb('+groundInk(grass)+',197,'+(132+turfGrade(f))+')'
      }
      if(m===field&&!plan&&t.landuse==='farmland'&&!f.polder){
        ctx.fillStyle='rgb('+groundInk(field)+','+(178+hash(f.id)%31)+','+fieldCode(f,tile.seed)+')'
      }
      if(f.polder?.kind==='crop'){
        const shade={flax:121,sugar_beet:159,rapeseed:249,wheat:210,potato:184,barley:238}[f.tags.crop]
        ctx.fillStyle=groundColor(f.tags.crop==='flax'||f.tags.crop==='sugar_beet'?grass:field,shade)
      }
      ctx.fill(p,'evenodd')
      if(plan)squarePaving(ctx,plan,p,o,cityAt(tile.world,plan.id,plan.p)?.chinese)
      if(t.leisure==='pitch')courtLines(ctx,f,o,m,stroke)
      if(t.amenity==='parking'){
        ctx.save();ctx.clip(p,'evenodd')
        const bay=motorSite(f)
        if(bay){
          const u=forecourtAxis(f,bay,tile.ids.get(f.id+'/aisle'))
          ctx.translate(...sub(bay.p,o));ctx.rotate(Math.atan2(u[1],u[0]))
          for(const side of [-1,1]){
            strip(ctx,[side*2.11,0],.145,8.3,m,191,202)
            for(let j=-4;j<=4;j++)strip(ctx,[side*3.07,j*.68],.18,1.48,m,201,91,.59*side)
            for(let i=0;i<=3;i++)strip(ctx,[side*(6+i*3.34),0],.14,5.3,m,193,158)
          }
        }else{
          const x=f.box[0]-o[0]+1,z=f.box[1]-o[1]+1
          for(let i=Math.max(0,Math.floor((-HALF-x)/2.8));x+i*2.8<Math.min(f.box[2]-o[0],HALF);i++)
            strip(ctx,[x+i*2.8,z+2.5],.14,5,m,212,147)
        }
        ctx.restore()
      }
    } else if(lane(t)||t.bridge||f.rotary?.kind==='feeder') (t.bridge&&!f.atGrade?bridges:roads).push([f,p])
    else if(f.cataract||tile.canyonBeds&&f.widths&&tile.canyons.some(s=>s.channel===f.id)){
      ctx.fillStyle=groundColor(sea,185)
      ctx.fill(brookPath(f,o))
      if(f.cataract)fallBed(ctx,f,o)
    }
    else {curve(ctx,f,p,1,o);curve(ctx,f,p,2,o)}
  }
  if(beds)paintBeds(ctx,beds,o)
  for(const stone of tile.homeCourts||[]){
    const p=path(stone,o)
    // Recess the contrasting border within the stone so planting and
    // wheel contact meet the same edge. Paths and roads paint last.
    p.closePath()
    ctx.fillStyle=groundColor(paving,stone.tone)
    ctx.fill(p)
    if(stone.border){
      ctx.save()
      ctx.clip(p)
      stroke(ctx,p,paving,stone.border===2?.94:.54,stone.tone-52)
      if(stone.border===2)stroke(ctx,p,paving,.41,stone.tone-7)
      ctx.restore()
    }
  }
  if(tile.houseYards)for(const yard of tile.houseYards)paveYard(ctx,yard,o,groundColor,paving)
  // A river bridge shares this map with the slopes beneath it. Suppress
  // grass in one continuous fill before the deck receives its road finish.
  if(tile.quaySlopes?.length){
    ctx.save()
    ctx.globalCompositeOperation='multiply'
    ctx.fillStyle='#ff65ff'
    ctx.fill(path({kind:'area'},o,tile.quaySlopes))
    ctx.restore()
  }
  // Meadow blades sample the paint mask even where the street triangles
  // were cut away. Keep road markings on top at the edge of the pavement.
  if(fs.some(f=>f.tags.landuse==='military'))paintMilitary(tile,ctx,groundColor,mats)
  for(const {p,u,w,d} of tile.busPads||[])strip(ctx,sub(p,o),w,d,paving,196,0,Math.atan2(u[1],u[0]))
  for(const {p,u,w,d} of stationAprons(tile))strip(ctx,sub(p,o),w,d,paving,196,0,Math.atan2(u[1],u[0]))
  for(const apron of tile.shopAprons||[]){
    ctx.fillStyle=groundColor(paving,191)
    ctx.fill(path(apron,o))
  }
  // Silt collects where the grass meets the lane, following its taper.
  // Paved paths paint over the bank, even in the corner of a dirt drive.
  if(tile.shireEarth?.length){
    ctx.fillStyle=groundColor(soil,157)
    ctx.fill(path({kind:'area'},o,tile.shireEarth))
  }
  // The same runs support the dressed stones, suppress meadow blades,
  // and retain a paved footprint when the close detail streams out.
  for(const walk of tile.shireWalks||[]){
    ctx.fillStyle=groundColor(paving,145)
    ctx.fill(path(walk,o))
  }
  loadingLines(ctx,tile,o)
  for(const group of [roads,bridges]){
    for(let stage=0;stage<=2;stage++)for(const [f,p] of group){
      // Through lanes continue across a raised river deck. A round end cap
      // projects a white semicircle and erases the last metres of centreline.
      const river=f.tags.bridge&&tile.riverDecks?.has(f.id)
      if(river)ctx.lineCap='butt'
      curve(ctx,f,p,stage,o)
      if(river)ctx.lineCap='round'
    }
    if(group===roads)paintJunctions(ctx,tile.junctions,o)
  }
  if(tile.gardenCourts)for(const plan of tile.gardenCourts)parkPaving(ctx,plan,o,groundColor,paving)
  markCrossings(ctx,fs,o)
  paintAirfield(ctx,fs,o,groundColor,tile.airports,tile.box)
  // Contact darkening stays attached to the exact footprint, including its inner rings.
  ctx.globalCompositeOperation='multiply'
  // Long paired tracks and small uneven oil spills survive both the parking
  // paint and the service road. Only the shading channel is multiplied.
  for(const f of fs)if(f.tags.amenity==='parking'){
    const bay=motorSite(f)
    if(!bay)continue
    const u=forecourtAxis(f,bay,tile.ids.get(f.id+'/aisle'))
    ctx.save();ctx.clip(path(f,o),'evenodd');ctx.translate(...sub(bay.p,o));ctx.rotate(Math.atan2(u[1],u[0]))
    for(const s of [-1,1]){
      ctx.fillStyle='#ffe8ff'
      ctx.fillRect(s*.775-.18,-5.8,.36,11.6)
      ctx.fillStyle='#ffddff'
      ctx.fillRect(s*.775-.116,-4.23,.232,9.9)
    }
    const seed=(hash(f.id)>>>5)%997
    for(let j=0;j<14;j++){
      const a=seed+j*17.49
      const x=Math.sin(a*.9)*.32,z=Math.cos(a)*1.6
      ctx.beginPath();ctx.ellipse(x,z,.104+.083*Math.cos(a),.261+.195*Math.sin(a),a,0,Math.PI*2)
      ctx.fillStyle=j%4?'#ffd2ff':'#ff9bff';ctx.fill()
    }
    ctx.restore()
  }
  const shadeBox=pad(tile.box,3)
  for(const f of fs)if(f.kind==='area'&&f.tags.building&&hits(shadeBox,f.box)){
    // The stone platform in a housing well covers the grass roots too.
    const p=path(f,o,pavedWell(f)?[f.p]:undefined);ctx.setLineDash([])
    for(const [size,c] of [[3.8,231],[1.9,201],[.62,147]]){
      ctx.strokeStyle='rgb(255,'+c+',255)';ctx.lineWidth=size;ctx.stroke(p)
    }
    ctx.fillStyle='rgb(255,120,255)';ctx.fill(p,'evenodd')
  }
  // Clear grass roots in the same green channel as contact shadows.
  // Neither the shoreline nor the ground material moves with a landing.
  if(tile.quayFootprints)for(const f of tile.quayFootprints){
    const p=path(f,o)
    ctx.setLineDash([]);ctx.lineWidth=.763
    ctx.fillStyle=ctx.strokeStyle='#ff53ff'
    ctx.fill(p);ctx.stroke(p)
  }
  const clipped=[]
  for(const [pt,w,d,angle,kind] of tile.shadows){
    const r=Math.abs(w)+Math.abs(d)+1
    if(Math.abs(pt[0]-o[0])>HALF+r||Math.abs(pt[1]-o[1])>HALF+r)continue
    if(kind!=='pine'&&w>0&&d>0){
      const x=pt[0]-o[0],z=pt[1]-o[1],reach=Math.max(w,d)
      if(Math.max(Math.abs(x),Math.abs(z))+reach>HALF){
        clipped.push([x,z,w,d,angle])
        continue
      }
    }
    ctx.save();ctx.translate(...sub(pt,o));ctx.rotate(angle);ctx.scale(w,d)
    if(kind==='pine'){
      ctx.drawImage(pineShade(),-1,-1,2,2)
      ctx.restore()
      continue
    }
    const g=ctx.createRadialGradient(0,0,.1,0,0,1)
    g.addColorStop(0,'#ff45ff');g.addColorStop(.64,'#ff9aff');g.addColorStop(1,'#ffffff')
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
  }
  ctx.restore()
  if(!ctx.isContextLost?.())brush=ctx
  const walk=!!tile.shireWalks?.length||roads.some(([f])=>roadEdge(f).walk)
  const joints=[]
  const mask=resolveSurface(groundMask(ctx,res,walk),res,tile,
    dryRoadEdges(tile,res,baseMaterial,roads,sorted),walk,joints)
  blendApproaches(mask,res,tile)
  for(const stamp of clipped)edgeShade(mask,res,...stamp)
  // The road edge is a continuous distance field, whether gravel or
  // soil lies underneath. Retain the two neutral low-bit values 3 and 4.
  const edgeCode=across=>{
    const n=Math.min(6,Math.floor(across*16))
    return n<3?n:n<6?n+2:4
  }
  gravelPixels(tile,res,(k,across)=>{
    const m=mask[k]>>3,b=mask[k+2]
    if(m===sea||b!==128&&!(m===field&&mask[k+3]===255&&b>=112&&b<128))return
    mask[k+2]=128
    mask[k]=roadMaterials.gravel*8+edgeCode(across)
    mask[k+1]=Math.min(mask[k+1],177)
    tile.terrainMaterials|=1<<roadMaterials.gravel
  },(k,across,f)=>{
    const m=mask[k]>>3
    if(m===sea||m===paving||m===asphalt||m>=20||mask[k+3]!==255||mask[k+2]!==128)return
    // A diagonal blend and its neighbour can both resolve to an
    // intermediate material. Trust the surveyed edge on the inside.
    if(across<0){
      const road=roadInk(f.tags,f.roadSurface)
      mask[k]=groundInk(road)
      tile.terrainMaterials|=1<<road
      return
    }
    const part=edgeCode(across)
    if(part===4)return
    // Blue 129 is within the unpainted tolerance. Distinguish the
    // ploughed soil from a pavement without changing the ground type.
    mask[k+2]=129
    mask[k]=m*8+part
  })
  if(tile.batter&&tile.terrainMaterials&(1<<field))trimCrops(mask,res,tile)
  if(tile.banks)paintBanks(mask,res,tile.banks)
  if(tile.formations?.length)paintFormations(mask,res,tile,mats)
  finishJoints(mask,joints)
  return mask
}
