import {GRID,HALF,SIZE,clamp,hash,lerp,mix,random,sub} from './geo.js'
import {militaryPlan,militaryPost} from './military-plan.js'
import {coverFootprints} from './military-cover.js'

// Local foundations have the same walk and mesh height. Retain the
// original grade at the gates, the lane centre and every shared edge.
export function militaryFoundations(tile){
  const stride=SIZE/GRID
  const post=militaryPost(tile)
  if(!post)return
  for(const {p} of post.camp.lots){
    const y=tile.h(p),[x,z]=sub(p,tile.origin)
    for(let j=1;j<GRID;j++){
      const dz=Math.abs(j*stride-HALF-z)
      if(dz>=25)continue
      for(let i=1;i<GRID;i++){
        const gap=Math.max(dz,Math.abs(i*stride-HALF-x))
        if(gap>=25)continue
        const k=j*(GRID+1)+i,t=clamp((25-gap)/8)
        tile.heights[k]=mix(tile.heights[k],y,t)
      }
    }
  }
  tile.garrison=post
}

// Paint only the occlusion channel. Leave slab joints, asphalt material
// and the helipad symbol intact. This is baked once into the sector mask.
function contact(ctx,x,z,w,d,strength=.32){
  for(const [edge,opacity] of [[1.04,.15],[.48,.26],[.12,.59],[0,1]]){
    ctx.fillStyle='rgb(255,'+Math.round(255*(1-opacity*strength))+',255)'
    ctx.fillRect(x-w/2-edge,z-d/2-edge,w+edge*2,d+edge*2)
  }
}
function groundWear(ctx,lot,kind,r){
  const {type}=lot
  ctx.save()
  ctx.globalCompositeOperation='multiply'
  // A broad penumbra for the roof and deeper shadows directly under
  // wall returns, bunks and equipment skids. Mobile shadows follow the fleet.
  const shade=(x,z,w,d,f)=>contact(ctx,x,z,w,d,f)
  coverFootprints(lot,kind,(x,z,w,d)=>shade(x,z,w,d))
  if(type==='bunker'||type==='hangar'){
    const vault=type==='bunker'
    shade(0,-2,vault?22:27.9,vault?18.7:22,vault?.153:.103)
    shade(0,vault?-10.7:-12.88,vault?21.9:27.4,.47,.26)
    for(const s of [-1,1]){
      if(vault){
        shade(s*5.48,6.71,5.63,1.13)
        shade(s*11.28,6.62,5.95,4.42)
        shade(s*8.45,1.15,1.18,7.68)
        shade(s*6.8,-8.55,3.25,1.43)
        shade(s*10.31,-1.5,1.15,17.8,.23)
      }else{
        shade(s*13.69,-2,.69,22.13)
        shade(s*9.7,2.63,s>0?1.46:3.16,s>0?3.2:4.73)
      }
    }
    if(vault)shade(0,-9.57,8.4,1.07)
  }else if(type==='shelter'||type==='triage'){
    for(const x of [-10,0,10]){
      shade(x,-3,6.74,15.1,.139)
      shade(x,5.81,2.62,2.68,.083)
      for(const s of [-1,1])shade(x+s*2.55,-3,1.13,15.06)
    }
  }else if(type==='control'||type==='signals'){
    shade(0,-2,13.7,11.86,.22)
    shade(0,4.52,6.1,2.04,.12)
    for(const s of [-1,1])shade(s*6.33,-2,.47,11.3)
  }else if(type==='freight'){
    shade(-9,-5.613,8.99,6.3,.23)
    shade(5.52,-12.314,19.22,2.64)
    shade(9,-3.5,10.49,9.2,.107)
  }else if(type==='motor'){
    shade(7.104,-10.74,6.15,2.51)
    shade(-9,-4,10.3,8.91,.09)
  }
  if(type==='motor'||type==='hangar'||type==='freight'){
    for(const s of [-1,1]){
      ctx.save()
      const centre=type==='motor'?4*s:type==='hangar'?9.5*s:-3.32
      ctx.translate(centre,2);ctx.rotate(s*r(.021,.099))
      for(const d of [-1,1]){
        ctx.fillStyle='#ffe3ff';ctx.fillRect(d*.95-.16,-9,.32,22)
        for(let a=-4;a<14;a+=.36){
          ctx.fillStyle='rgb(255,'+Math.floor(r(207,251))+',255)'
          ctx.fillRect(d*.95-.146,a,.292,.11)
        }
      }
      for(let i=0;i<12;i++){
        ctx.fillStyle=i%3?'#ffd0ff':'#ffadff'
        ctx.beginPath();ctx.ellipse(r(-.8,.8),r(0,1.6),r(.08,.39),r(.07,.24),r(0,3),0,Math.PI*2);ctx.fill()
      }
      ctx.restore()
    }
  }
  ctx.restore()
}

export function paintMilitary(tile,ctx,ink,{concrete,asphalt,soil}){
  const {origin}=tile
  ctx.save()
  const fill=(x,z,w,d,m=concrete,a=178,line=0)=>{
    ctx.fillStyle=ink(m,a,line)
    ctx.fillRect(x-w/2,z-d/2,w,d)
  }
  // Independently clipped strips share the world-space dash phase. The
  // route stops at the actual intersection with the surveyed perimeter.
  for(const f of tile.fs)if(f.tags.landuse==='military'&&f.box){
    for(const {a,b,u,length} of militaryPlan(f).lanes){
      const mid=lerp(a,b,.5),[x,z]=sub(mid,origin)
      if(Math.abs(x)>HALF+9+Math.abs(u[0])*length/2||Math.abs(z)>HALF+9+Math.abs(u[1])*length/2)continue
      ctx.save()
      ctx.translate(...sub(a,origin))
      ctx.rotate(Math.atan2(u[1],u[0]))
      const centre=(origin[0]-a[0])*u[0]+(origin[1]-a[1])*u[1]
      fill(length*.5,0,length+1,11.8,soil,150)
      fill(length*.5,0,length+1,8.6,asphalt,169)
      for(const s of [-1,1]){
        fill(length*.5,s*3.79,length+1,.135,asphalt,188,173)
        for(const r of [1.25,2.75])fill(length*.5,s*r,length+1,.34,asphalt,154)
      }
      for(let x=Math.max(16,Math.ceil((centre-70)/8)*8);x<Math.min(length-2,centre+70);x+=8)
        fill(x,0,3.4,.157,asphalt,189,-198)
      ctx.restore()
    }
  }
  const camp=tile.garrison?.camp
  if(camp){
    const r=random(hash(camp.key,tile.seed))
    // A narrow strip of bare soil around the security fence also
    // suppresses ground blades between the actual paved pads.
    fill(0,0,103,103,soil,161)
    for(const s of [-1,1]){
      fill(s*25.5,0,51,8.6,asphalt,169)
      fill(0,s*25.5,8.6,51,asphalt,169)
      for(const d of [-1,1]){
        fill(s*25.5,d*3.79,51,.135,asphalt,188,173)
        fill(s*3.79,d*25.5,.135,51,asphalt,188,173)
      }
      for(const a of [8,16,24,32]){
        fill(s*a,0,3.4,.157,asphalt,189,-198)
        fill(0,s*a,.157,3.4,asphalt,189,-198)
      }
    }
    // Keep the crossed service lanes clear of parked vehicles. The
    // painted loop joins every drive-through gate to both alternatives.
    for(const lot of camp.lots){
      const {p,u,type}=lot
      ctx.save()
      ctx.translate(...sub(p,origin));ctx.rotate(Math.atan2(u[1],u[0]))
      fill(0,0,42,42,concrete,157)
      for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)
        fill(i*6,j*6,5.92,5.92,concrete,r(174,193))
      for(const s of [-1,1]){
        fill(s*19.2,0,.16,38.56,concrete,188,168)
        fill(0,s*19.2,38.56,.16,concrete,188,168)
      }
      // Rubber marks and broken patches of the original bay paint.
      for(let i=0;i<17;i++){
        const x=r(-18,18),z=r(11,18),l=r(.33,2.2)
        for(const offset of [-.81,.81])fill(x+offset,z,.22,l,concrete,r(121,152))
      }
      for(const x of [-14.8,-11.3,-7.8,7.8,11.3,14.8]){
        fill(x,15,.14,5.65,concrete,191,168)
        fill(x,12.2,1.15,.13,concrete,191,172)
      }
      if(type==='landing'){
        fill(0,0,30,30,asphalt,158)
        ctx.strokeStyle=ink(asphalt,190,230)
        ctx.lineWidth=.38;ctx.beginPath();ctx.arc(0,0,11.7,0,2*Math.PI);ctx.stroke()
        for(const s of [-1,1]){
          fill(s*2.7,0,1.47,9.6,asphalt,195,-243)
          for(const a of [-1,1]){
            fill(s*12.5,a*13.6,2.56,.48,asphalt,188,222)
            fill(s*13.6,a*12.5,.48,2.56,asphalt,188,222)
          }
        }
        fill(0,0,5.4,1.46,asphalt,195,-243)
      }
      if(type==='bunker'||type==='hangar'){
        // A broken exclusion band frames the two working vehicle lanes.
        for(const s of [-1,1])for(let j=0;j<10;j++){
          ctx.save()
          ctx.translate(s*(4.46+j*.99),10.43);ctx.rotate(-.49*s)
          fill(0,0,.29,1.41,concrete,189,r()<.12?69:-176)
          ctx.restore()
        }
        for(const z of [12.42,13.69,14.96]){
          ctx.beginPath();ctx.moveTo(-1.1,z+.57);ctx.lineTo(0,z);ctx.lineTo(1.1,z+.57)
          ctx.lineWidth=.29;ctx.strokeStyle=ink(concrete,198,-204);ctx.stroke()
        }
      }
      groundWear(ctx,lot,camp.kind,r)
      ctx.restore()
    }
    for(let k=0;k<4;k++){
      ctx.rotate(Math.PI/2)
      fill(0,46,8.6,13.8,asphalt,170)
      fill(-1.96,41,3.8,.36,asphalt,195,217)
      for(let x=-3.3;x<3.6;x+=.96)fill(x,37.6,.52,2.6,asphalt,188,179)
      for(const s of [-1,1]){
        fill(s*3.78,46,.15,13.8,asphalt,188,167)
        fill(s*2.94,46.3,.15,9.4,asphalt,189,-182)
      }
    }
    fill(0,0,8.6,8.6,asphalt,170)
    ctx.globalCompositeOperation='multiply'
    contact(ctx,-7.28,51.73,3.86,3.51)
    for(const c of tile.containers)if(c.military)contact(ctx,...sub(c.p,origin),.96,.56,.36)
    for(let k=0;k<4;k++){
      for(const s of [-1,1]){
        contact(ctx,s*27.45,49.5,44.1,.136,.171)
        contact(ctx,s*7.8,45.97,3.9,.8)
      }
      if(k%2===0)contact(ctx,45.28,45.28,3.12,3.12)
      ctx.rotate(Math.PI/2)
    }
  }
  ctx.restore()
}
