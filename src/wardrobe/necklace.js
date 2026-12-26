import {onChest} from './panels.js'
import {dimThread} from './refinish.js'

const chest='Spine02'

// A turned corner can run across a link without touching either end
// or its midpoint. Intersect the link with the actual neckline in the
// frontal plane, then lift it over the highest crossing.
function clearRim(b,start,end,clearance){
  if(!b.outer)return 0
  const edge=b.outer.grid[0].at(-1)
  const a=b.fit(chest,...start),v=b.fit(chest,...end).sub(a)
  let lift=0
  for(let k=1;k<edge.length;k++){
    const p=b.points[edge[k-1]],q=b.points[edge[k]]
    const dx=q.x-p.x,dy=q.y-p.y,x=p.x-a.x,y=p.y-a.y
    const det=v.x*dy-v.y*dx
    if(Math.abs(det)<.0001)continue
    const t=(x*dy-y*dx)/det,u=(x*v.y-y*v.x)/det
    if(t<0||t>1||u<0||u>1)continue
    lift=Math.max(lift,p.z+(q.z-p.z)*u-a.z-v.z*t+clearance)
  }
  return lift
}

// Evenly space beads along the fitted arc. The front links bunch
// together at the lowest point, but the individual pearls stay round.
function pearls(b,c,line,bands){
  const centres=line.map(p=>b.fit(chest,...p))
  centres.push(centres[0])
  const distance=[0]
  for(let i=1;i<centres.length;i++)distance.push(distance[i-1]+centres[i].distanceTo(centres[i-1]))
  const step=distance.at(-1)/line.length,radius=Math.min(7.6,.46*step)
  let k=1
  for(let i=0;i<line.length;i++){
    const s=step*i
    while(distance[k]<s)k++
    const t=(s-distance[k-1])/(distance[k]-distance[k-1])
    const centre=centres[k-1].clone().lerp(centres[k],t)
    const anchor=bands[t<.5?k-1:k][0],start=b.points.length
    const p=line[k-1],origin=centres[k-1]
    b.ball(chest,c,...p,radius,radius,radius,5)
    for(let j=start;j<b.points.length;j++){
      const normal=b.normals[j].subVectors(b.points[j],origin).normalize()
      b.points[j].copy(centre).addScaledVector(normal,radius)
      for(let h=0;h<4;h++)b.rig[4*j+h]=b.rig[4*anchor+h]
    }
  }
}

// Rest a chain on the fitted neck, a little above the shoulder. This
// course is already bent towards the jaw and carries its own blend of
// spine and neck. A fixed ellipse floats clear of a narrow neck.
export function fitNecklace(b,{id,color},pendant){
  const beads=id==='pearls',loose=id==='silverChain'||beads
  const drop=beads?1391:loose?1376:pendant
  const rear=b.base.grid[1][b.base.ys.indexOf(1486)]
  const seat=b.fit(chest,0,1466,0),rise=b.fit(chest,0,1467,0).y-seat.y
  const depth=b.fit(chest,0,1466,1).z-seat.z
  const nape=[],anchors=[]
  for(let i=0;i<=10;i++){
    const col=(rear.length-1)*(1-i/10),k=Math.floor(col)
    const a=rear[k],d=rear[Math.ceil(col)],t=col-k
    const p=b.points[a].clone().lerp(b.points[d],t)
    const direction=b.normals[a].clone().lerp(b.normals[d],t).normalize()
    p.addScaledVector(direction,beads?7.5:loose?3.7:4.7)
    // Invert the affine fit above the collar. The tube and beads can
    // then use the same millimetre coordinates as the front panels.
    const y=1466+(p.y-seat.y)/rise
    nape.push([p.x/b.fit(chest,1,y,0).x,y,(p.z-seat.z)/depth])
    anchors.push(t<.5?a:d)
  }
  const line=[],clearance=beads?7.6:loose?4.4:5.8
  for(let i=0;i<=20;i++){
    // Shorter steps over the steep turn from shoulder to collar.
    const u=Math.abs(i-10)/10,side=nape[i<10?10:0]
    const t=u*(1+(loose?.125:.29)*(1-u*u))
    const x=t*side[0]*.968
    // Free chains round the sternum. The weight of a pendant or card
    // pulls its two sides into a deeper V.
    const y=drop+(Math.min(1468,side[1]-6)-drop)*(loose?t*t:t**1.22)
    const p=onChest(b,x,y,clearance)
    if(i){
      const a=line[i-1],mid=onChest(b,(a[0]+x)/2,(a[1]+y)/2,clearance)
      const lift=Math.max(clearRim(b,a,p,clearance)/depth,mid[2]-(a[2]+p[2])/2)
      a[2]+=lift
      p[2]+=lift
    }
    line.push(p)
  }
  // Span the small hollows between folds instead of tracing each
  // wrinkle. Never lower a link into an outward fold.
  for(let pass=0;pass<4;pass++)for(let i=1;i<20;i++){
    const k=pass%2?20-i:i
    line[k][2]=Math.max(line[k][2],(line[k-1][2]+line[k+1][2])/2)
  }
  line.push(...nape)
  const radius=beads?1.48:loose?1.86:3
  const bands=b.tube(chest,color,[...line,line[0]],radius)
  bands.forEach((band,k)=>band.forEach((i,h)=>{
    const anchor=anchors[k-21]
    if(anchor!==undefined)for(let j=0;j<4;j++)b.rig[4*i+j]=b.rig[4*anchor+j]
    if(id==='silverChain'&&(k+h)%2)b.decorate(dimThread,i,.68)
  }))
  if(beads)pearls(b,color,line,bands)
}
