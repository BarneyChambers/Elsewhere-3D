import {Euler,Matrix4,Ray,Vector3 as V} from 'three'
import {coachPlan} from './coach/plan.js'
import {carRotation} from './driver.js'
import {add,clamp,dist,dist2,dot,facing,heading,normal,sub} from './geo.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const a=new V(),b=new V(),c=new V(),hit=new V(),goal=new V(),ray=new Ray()
const matrix=new Matrix4(),tilt=new Euler()

// Mirror the fixed panels of coachMotion, only for nearby triangles.
// The pooled wreck geometry already includes its permanent folds.
function damaged(p,dents,axles){
  const {x,y,z}=p
  const end=Math.abs(x)/(Math.abs(x>0?axles.at(-1):axles[0])+.798)
  const edge=(dents[x<0?2:0]||0)*smooth((end-.616)/.434)
  const flank=(dents[z<0?3:1]||0)*smooth((Math.abs(z)-.396)/.437)*
    smooth((y-.131)/.462)*(1-smooth((y-.73)/.895))
  const fold=Math.sin(z*13.83+x*6.31+y*17.6)
  p.x-=Math.sign(x)*edge*(.365+.04*fold)
  p.z-=Math.sign(z)*flank*(.112+.043*fold)
  p.y+=edge*(.042+.058*fold)+flank*.026*fold
}

// Probe a single solid range at the start of a job. Never regenerate or
// retain a vehicle mesh. Ignore tyres, moving mechanisms and loose cargo.
function socket(view,g,v,wreck,mark){
  for(const band of view.fleet?.bands||[]){
    const rec=band.records.get(band.key(v,wreck))
    if(!rec?.active||rec.frame!==band.frame)continue
    const mesh=band.solid.mesh,{indexStart:start,indexCount:n}=mesh.getGeometryRangeAt(rec.solid.shape)
    if(n>54000)return
    const ox=view.origin[0],oz=view.origin[1]
    matrix.copy(rec.matrix).invert()
    ray.origin.set(g.p[0]-ox,mark.y,g.p[1]-oz).applyMatrix4(matrix)
    goal.set(mark.p[0]-ox,mark.y,mark.p[1]-oz).applyMatrix4(matrix)
    ray.direction.subVectors(goal,ray.origin).normalize()
    const {index,attributes:{position:p,jointData}}=mesh.geometry
    const dents=v.dents,pad=dents?.171:.018
    const min=goal.y-pad,max=goal.y+pad
    let nearest=Infinity
    for(let i=start;i<start+n;i+=3){
      const j=index.getX(i),k=index.getX(i+1),l=index.getX(i+2)
      if(p.getY(j)>max&&p.getY(k)>max&&p.getY(l)>max||
        p.getY(j)<min&&p.getY(k)<min&&p.getY(l)<min)continue
      const joint=jointData.getW(j)
      if(joint!==0&&joint!==2)continue
      a.fromBufferAttribute(p,j);b.fromBufferAttribute(p,k);c.fromBufferAttribute(p,l)
      if(dents){
        damaged(a,dents,rec.p.axles);damaged(b,dents,rec.p.axles);damaged(c,dents,rec.p.axles)
      }
      if(ray.intersectTriangle(a,b,c,false,hit))nearest=Math.min(nearest,ray.origin.distanceTo(hit))
    }
    if(Math.abs(nearest-mark.gap)<(dents?.48:.285))return ray.at(nearest,new V())
    return
  }
}

function follow(v,mark){
  goal.copy(mark.local).applyMatrix4(matrix.makeRotationFromEuler(carRotation(v,tilt)))
  mark.p[0]=v.p[0]+goal.x
  mark.p[1]=v.p[1]+goal.z
  mark.y=v.y+(v.ride||0)+goal.y
}

// With no panel, lower the piece over the raised knee. In a space
// too tight even for that, keep the original empty-hand work pose.
function blockedLap(g,v,mark){
  const end=add(g.p,facing(mark.yaw),.55)
  return mark.gap<.56||g.space.cast(g.p,g.y+.76,end,g.y+.53,.09,v.id)<.99
}

// A boot menu can be reached from either end of a long vehicle. Work
// on its facing panel. Prepare the part in the lap if the panel is
// screened off, out of reach or no longer at its original station.
export function servicePanel(view,g,job){
  const {kind,v}=job.plan,wreck=kind==='strip'
  const body=coachPlan(v,wreck),u=v.u||facing(v.yaw||0),n=normal(u)
  const delta=sub(g.p,v.p),x=dot(delta,u),z=dot(delta,n)
  const w=body.cycle?.156:body.w,front=body.F??body.L*.5,back=body.R??-body.L*.5
  const end=x-front>Math.abs(z)-w||back-x>Math.abs(z)-w
  const along=end?(x>0?front:back):clamp(x,back+.17,front-.17)
  const across=end?clamp(z,-w*.78,w*.78):z<0?-w:w
  const p=add(add(v.p,u,along),n,across)
  const y=v.y+(body.cycle?.496:kind==='strip'?.724:kind==='draw'?.736:.653)
  const mark={p,y,gap:dist(p,g.p),from:v.p.slice(),u:[...u],yaw:g.yaw,clear:false,aim:0,back:0}
  if(mark.gap>1.6)return mark
  if(view.fleet?.bands){
    mark.local=socket(view,g,v,wreck,mark)
    if(!mark.local)return mark
    follow(v,mark)
  }
  mark.gap=dist(p,g.p)
  if(mark.gap<.309||mark.gap>1.32||mark.y-g.y<.329||mark.y-g.y>.93)return mark
  mark.clear=g.space.cast(g.p,g.y+.82,p,mark.y,.036,v.id)>.993
  if(mark.clear){
    const facing=sub(p,g.p)
    mark.yaw=heading(facing)
    mark.aim=1
    const step=.155*smooth((.65-mark.gap)/.268)
    if(step){
      const seat=add(g.p,facing,-step/mark.gap)
      mark.back=step*g.space.cast(g.p,g.y+.61,seat,g.y+.61,.23,v.id)
    }
  }
  return mark
}

export function checkPanel(g,job,mark){
  const v=job.plan.v
  if(!mark.aim){
    mark.stow??=blockedLap(g,v,mark)
    return
  }
  let blocked=false
  if(mark.clear&&job.elapsed>=(mark.check??.16)){
    mark.check=job.elapsed+.16
    blocked=g.space.cast(g.p,g.y+.82,mark.p,mark.y,.036,v.id)<.993
  }
  if(!mark.clear||blocked||dist2(v.p,mark.from)>.068**2||v.u&&dot(v.u,mark.u)<.9996||dist2(g.p,job.p)>.099**2){
    if(mark.clear){
      mark.retract=job.elapsed
      mark.stow=blockedLap(g,v,mark)
    }
    mark.clear=false
    mark.aim=smooth(1-(job.elapsed-mark.retract)/.188)
    return
  }
  if(mark.local)follow(v,mark)
}
