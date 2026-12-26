import {flashesAllowed} from './display-options.js'

// The hit has already resolved. Draw the afterglow on the exact recorded
// segment, including the offset pod on a banked Kestrel. No second ray,
// particle simulation or reference to the vehicle's current transform.
function streak(fx,x,y,z,dx,dy,dz,age,kind,moving,optic){
  const heavy=kind==='rocket'||kind==='grenade'
  if(age>=(heavy?.19:.127))return
  const t=age/(heavy?.19:.127),fade=(1-t)**1.6
  const head=moving?Math.min(1,.52+t*1.66):1
  const tail=moving?Math.max(0,head-.52+t*.37):0
  const w=heavy?.156:kind==='rotary'?.056:.087
  const a=optic?.25:1
  const u=x+dx*head,v=y+dy*head,r=z+dz*head
  fx.ribbon(x,y,z,x+dx,y+dy,z+dz,w*1.32,1.23,.32,.043,.42*fade*a)
  fx.ribbon(x+dx*tail,y+dy*tail,z+dz*tail,u,v,r,w,2.33,1.19,.27,fade*a)
  fx.puff(u,v,r,0,w*4.7,w*4.7,0,-1,2.42,1.41,.32,fade*.79*a)
}

// Puffs are sampled along the path with fixed offsets. Their age comes
// from the shot, so a paused frame or camera rebase cannot reshuffle them.
function wake(fx,view,x,y,z,dx,dy,dz,len,age,rocket,optic,seed,limit){
  const wind=view.uniforms.windVelocity.value
  const light=.25+.75*view.uniforms.day.value
  const fade=(1-age/.38)*(optic?.23:1)
  const drift=view.settings.motion===false?0:age
  const n=Math.min(rocket?view.quality?24:12:8,Math.ceil(len*.77))
  for(let i=0;i<n&&fx.count<limit;i++){
    const f=(i+.35)/n,phase=seed+2.4*i
    if(optic&&f*len<4)continue
    const rise=drift*(1-.58*f),swirl=.06+rise*.4
    const w=(rocket?.47:.26)*(.9+.19*Math.cos(phase))+rise*1.41
    const tone=light*(.49+.11*Math.sin(phase))
    fx.puff(x+dx*f+Math.cos(phase)*swirl+wind.x*rise*.17,y+dy*f+rise*.74,
      z+dz*f+Math.sin(phase)*swirl+wind.y*rise*.17,phase,w,w*1.17,phase+rise,0,
      tone,tone*.97,tone*.93,fade*(.5-.27*f))
  }
}

function strike(fx,view,x,y,z,dx,dy,dz,len,age,surface,seed,flashes,moving,limit){
  // A muzzle blocked by the wall next to the eye must not fill the
  // entire sight with an enlarged spray billboard.
  const eye=view.cam?.position
  if(eye&&(x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2<1.8**2)return
  const wall=surface==='wall',wet=surface==='water'
  const t=moving?age:.069,fade=1-age/.38
  // Start on the near side of the contact, keeping depth testing on.
  const step=Math.min(.072/len,1)
  x-=dx*step;y-=dy*step;z-=dz*step
  const light=.37+.63*view.uniforms.day.value
  const w=(wall?.29:.46)+t*1.42
  fx.puff(x,y+t*.69,z,seed,w,w*(wet?1.63:.88),seed+t,0,
    (wet?.67:.55)*light,(wet?.81:.44)*light,(wet?.94:.32)*light,fade*.73)
  if(!moving||age>=.24||wall&&!flashes)return
  const n=view.quality?wall?6:4:2
  for(let i=0;i<n&&fx.count<limit;i++){
    const a=seed+i*2.4
    const spread=(wall?4.6:2.9)*(.77+.32*Math.cos(a*1.47))
    const vx=Math.cos(a)*spread-dx/len*spread,vy=2.8+Math.sin(a*2.7)*1.62,vz=Math.sin(a)*spread-dz/len*spread
    const px=x+vx*t,py=y+vy*t-4.9*t*t,pz=z+vz*t
    const opacity=1-t/.24
    if(wall){
      const lag=Math.min(.039,t)
      fx.ribbon(px-vx*lag,py-(vy-9.8*t)*lag,pz-vz*lag,px,py,pz,.041,2.6,.83,.16,opacity)
    }else{
      fx.puff(px,py,pz,a,.055,wet?.17:.085,a,wet?-1:0,
        (wet?.77:.37)*light,(wet?.89:.29)*light,(wet?.96:.17)*light,opacity*.86)
    }
  }
}

// Share the existing depth-tested Plumes draw. Reserve most of the batch
// for other combat effects even with several peers firing at once.
export function drawMountTraces(fx,view,g,capacity){
  const list=g.mountTraces
  if(!list?.length)return
  const limit=Math.min(capacity,fx.count+(view.quality?88:44))
  const moving=view.settings.motion!==false,flashes=flashesAllowed(view.settings)
  const [ox,oz]=view.origin
  for(let i=list.length-1;i>=0&&fx.count<limit;i--){
    const e=list[i],age=g.time-e.time
    if(age<0||age>=.38)continue
    const {a,b,kind,surface}=e
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    const len=Math.hypot(dx,dy,dz)
    if(!(len>=.001&&len<=220))continue
    const optic=g.gunner?.sight&&g.gunner.id===e.vehicle&&!g.photo
    const rocket=kind==='rocket',heavy=rocket||kind==='grenade'
    const x=a[0]-ox,y=a[1],z=a[2]-oz,seed=e.time*47%6.28
    // Looking straight down the bore, a ribbon and its smoke would
    // occupy exactly the crosshair. Wing pods still pass beside the eye.
    if(!optic||rocket){
      if(heavy)wake(fx,view,x,y,z,dx,dy,dz,len,age,rocket,optic,seed,limit)
      if(flashes&&fx.count+3<=limit)streak(fx,x,y,z,dx,dy,dz,age,kind,moving,optic)
    }
    // The blast and actor injury systems already render those contacts.
    if(!heavy&&surface!=='air'&&surface!=='actor'&&fx.count<limit)
      strike(fx,view,b[0]-ox,b[1],b[2]-oz,dx,dy,dz,len,age,surface,seed,flashes,moving,limit)
  }
}
