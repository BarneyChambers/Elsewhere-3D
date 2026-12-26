// Fleet graphics live in the rest frame of the moving panels. A body
// recipe (e.g. the ladder van) needn't have the same trade as its operator.
// Commissioned bodies, private service vehicles and salvage keep their own
// equipment and factory graphics.
const layouts=new WeakMap()
const commercial=new Set(['sedan','estate','pickup','flatbed','box','panel','post','plumber'])
export function fleetBody(p,v){
  return v.operator!=null&&p.street&&!p.order.fit&&!p.wreck&&commercial.has(p.key)
}

// Leave the wheel cutout and any dispatch board or club roundel visible.
// Those fittings are mounted separately on the same door in personal.js.
function letteringFloor(p,x,width){
  let low=p.floor+.226
  for(const axle of p.axles){
    const d=Math.max(0,Math.abs(x-axle)-width*.5)
    if(d<p.arch)low=Math.max(low,p.hub+Math.sqrt(p.arch*p.arch-d*d)+.019)
  }
  const {kind}=p.owner
  if((kind==='club'||kind==='fleet')&&p.key!=='post'&&p.key!=='plumber'){
    const a=Math.max(p.doorB+.036,p.axles.at(-2)+p.arch+.051)
    const b=Math.min(p.doorA-.046,p.axles.at(-1)-p.arch-.076)
    const h=p.sill-p.floor,r=Math.min(h*.258,(b-a)*.384,.21)
    if(r>.062)low=Math.max(low,p.sill-.58*h+(kind==='club'?r:Math.min(r,.131)*.5)+.012)
  }
  return low
}
function layout(p){
  const {key,doorA,doorB,sill,top}=p
  const mid=(doorA+doorB)*.5
  // The upper pressing is narrower than the chassis at both ends. Project
  // onto the metal itself so ribs and angled rear pillars follow the paint.
  if(key==='panel'||key==='post'||key==='plumber'){
    const a=Math.max(p.cabEnd,p.rear)+.068,b=doorB-.092
    // A touring driver may already have tickets on one rear leaf.
    return {x:(a+b)*.5,y:(sill+top)*.5,width:Math.min(1.91,b-a,(top-sill)*3.08),
      badge:cabBadge(p,mid),leaf:-p.owner.side}
  }
  // Keep the original sign-free box variant. Use the same bounds as the
  // existing freight lettering quad in commercial.js on the other variant.
  if(key==='box'&&!p.kit.visor){
    const a=p.R+.039,b=p.rear-.08,l=b-a
    return {x:(a+b)*.5,y:(p.hub+p.arch+.044+p.cargoTop)*.5+.093,
      width:Math.min(l*.756,4*Math.min(.441,l*.192)),badge:cabBadge(p,mid)}
  }
  // Small cars and pickups only have the cab to advertise their trade.
  // Above a tall arch, move the name forward of the exterior handle.
  // Try centred first, then the unencumbered end of the door. An arch
  // intersecting the door edge needn't shrink the whole graphic.
  for(let width=Math.min(.898,doorA-doorB-.128);width>=.31;width-=.056){
    for(const x of [mid,doorA-.064-width*.5,doorB+.064+width*.5]){
      const low=letteringFloor(p,x,width)
      const handle=x-width*.5<doorB+.272
      let high=sill-(handle?.174:.133)
      if(p.owner.kind==='custom'&&low<sill-.26)high=sill-.292
      if(high-low>=width*.25){
        return {x,y:Math.min(high-width/8,Math.max(sill-.353,low+width/8)),width,badge:0}
      }
    }
  }
  return {x:doorA-.274,y:sill-.193,width:.412,badge:0}
}
function cabBadge(p,x){
  // The fractional part of the existing livery float carries an exactly
  // representable height in metres. Leave cramped doors to the main sign.
  for(let h=.375;h>=.1875;h-=.0625)if(p.sill-.282-h>=letteringFloor(p,x,h*4/3))return h
  return 0
}
export function fleetPanel(p){
  let panel=layouts.get(p)
  if(!panel)layouts.set(p,panel=layout(p))
  return panel
}
