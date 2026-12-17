import {mix} from '../../Elsewhere/src/math.js'
import {M,black,rubber,chrome,steel,iron,white,ivory,signs,sweep} from './mesh.js'
import {bonnet,topAt,widthAt} from './skin.js'
import {frontFace,head,plate} from './face.js'
import {sightHeight} from './mounts.js'

// The lamp housings merge into the high wings, leaving the centre of the
// clamshell low enough for a recessed oval grille and split overriders.
function tourer(m,p){
  const {F,w,nose,floor,design,kit}=p
  const v=widthAt(p,F),x=F+.026
  const cy=floor+(nose-floor)*.507,ry=(nose-floor)*.256,rz=v*(design.index===1?.639:.607)
  const oval=(dx,dz,dy)=>{
    const count=m.fine?28:m.near?18:10
    return Array.from({length:count},(_,j)=>{
      const a=j*Math.PI*2/count
      return [x+dx,cy+(ry+dy)*Math.sin(a),(rz+dz)*Math.cos(a)]
    })
  }
  const outer=oval(.027,.024,.026),rim=oval(.032,0,0),back=oval(-.012,-.014,-.009)
  m.ring(oval(-.042,.071,.063),outer,white,M.paint)
  m.ring(outer,rim,chrome,M.chrome);m.ring(rim,back,iron,M.steel)
  m.fan(back,black,M.grille)
  if(m.near){
    m.box(x+.036,cy,0,.021,.014,rz*2,chrome,M.chrome)
    for(let i=-6;i<=6;i++){
      const t=i/7
      m.box(x+.007,cy,rz*t,.014,Math.sqrt(1-t*t)*ry*1.968,.009,steel,M.steel)
    }
    m.disk([x+.05,cy,0],.047,chrome,M.chrome)
    m.disk([x+.052,cy,0],.035,0xa33329,M.matte)
    plate(m,p,x+.041,floor+.061)
  }
  const twin=p.face.lamp==='twin',r=twin?.073:.104
  for(const s of signs){
    const z=(v-.101)*s,y=nose+.041
    for(let i=0;i<=(twin?1:0);i++){
      const centre=z+s*(twin?.044-.173*i:0)
      const a=[F-.681,y-.023,centre+s*.051],b=[F-.208,y+.03,centre+s*.049],c=[F+.025,y,centre]
      const n=m.fine?14:8
      m.beam(a,b,r*1.4,white,M.paint,n,r*1.436,false)
      m.beam(b,c,r*1.436,white,M.paint,n,r*1.25,false)
      head(m,x,y,centre,r,M.head,ivory,chrome,.053)
    }
    const yb=cy-.059,inner=rz+.061
    m.bar([x+.065,yb,inner*s],[F+.024,yb,s*(v-.02)],.086,.111,chrome,M.chrome)
    m.bar([F+.024,yb,s*(v-.02)],[F-.314,yb+.033,w*s],.083,.078,chrome,M.chrome)
    if(!m.near)continue
    m.block(x+.074,yb,(inner+.016)*s,.088,.184,.069,.026,rubber,M.rubber)
    const z1=s*(v-.112)
    m.box(x+.035,yb+.093,z1,.039,.052,.131,0xdd843b,s<0?M.left:M.right)
    if(kit.spot)head(m,x+.068,cy,rz*.728*s,.059,M.head,ivory)
    // Three gills on the fixed panel just aft of the wheel opening.
    const a=p.doorA+.069,b=p.axles.at(-1)-p.arch-.054
    if(b-a>.121)for(let i=0;i<3;i++){
      const k=mix(a,b,(i+.5)/3)
      m.bar([k-.039,p.sill-.344,(w+.009)*s],[k+.023,p.sill-.127,(w+.009)*s],.047,.028,iron,M.grille)
      if(m.fine)m.bar([k-.062,p.sill-.344,(w+.018)*s],[k,p.sill-.127,(w+.018)*s],.014,.022,chrome,M.chrome)
    }
    const z2=p.w*.27
    for(let j=0;j<7;j++){
      const k=p.front+.093+j*.043,y=bonnet(p,k,z2/p.glassW)+.016
      m.box(k,y,s*z2,.017,.018,.152,iron,M.slat)
    }
  }
  if(m.near&&!kit.scoop){
    // Tapered power bulge follows the changing height of the bonnet.
    const rows=Array.from({length:8},(_,i)=>{
      const t=i/7,x=mix(p.front+.022,F-.164,t),dy=.072*Math.sin(t*Math.PI)
      const at=(z,h)=>[x,bonnet(p,x,Math.abs(z)/p.glassW)+h,z]
      const d=.169-.073*t
      return [at(-d,-.025),at(-d*.69,dy*.76),at(0,dy+.008),at(d*.69,dy*.76),at(d,-.025)]
    })
    sweep(m,rows,white,M.paint)
  }
}

// The fast roof flows all the way to the cut-off tail. The individual
// blades sit just above the backlight, overlapping as the rear slopes down.
function shutters(m,p){
  if(p.design.index===2||p.design.index===0&&p.trim<2)return
  const {rear,cabEnd,roofW,glassW,sill,top}=p
  const bars=m.fine?10:m.near?7:4
  if(cabEnd-rear<.204)return
  for(let i=0;i<bars;i++){
    const t=(i+.634)/bars
    const x=mix(rear,cabEnd,t),y=mix(sill,top,t)
    const span=mix(glassW,roofW,t)-.047,depth=(cabEnd-rear)/bars
    m.bar([x-depth*.34,y+.037,-span],[x-depth*.34,y+.037,span],.023,depth*.923,rubber,M.slat)
    if(m.fine)m.box(x-depth*.783,y+.036,0,.015,.024,2*span,iron,M.steel)
  }
  for(const s of signs)m.bar([rear,sill+.018,s*(glassW-.061)],[cabEnd,top+.018,s*(roofW-.061)],.063,.076,black,M.steel)
  if(m.near)m.bar([rear,sill+.035,0],[cabEnd,top+.034,0],.038,.044,rubber,M.rubber)
}

// Two lowered ports for the street car, polished intake and three butterfly
// plates for the tubular-manifold variant. The centre stays below eye level.
function induction(m,p){
  const {F,front,kit}=p
  if(!kit.scoop||F-front<.576)return
  const x=mix(front,F,.47),l=Math.min(.73,(F-front)*.56)
  const y=topAt(p,x)+p.camber,blower=p.design.index===3
  if(blower){
    const top=Math.max(y+.048,Math.min(y+.152,sightHeight(p)-.152))
    m.block(x,y-.023,0,l*.98,.102,.49,.04,rubber,M.rubber)
    m.block(x,top-.091,0,l*.742,.143,.383,.031,steel,M.steel)
    m.block(x+.053,top,0,l*.761,.147,.462,.043,chrome,M.chrome)
    if(m.near){
      const f=x+.053+l*.384
      for(const j of [-1,0,1]){
        const z=j*.138
        m.disk([f,top+.001,z],.061,iron,M.steel)
        m.disk([f+.003,top+.001,z],.049,0xaf3d2d,M.matte)
        m.box(f+.008,top+.001,z,.011,.011,.097,steel,M.chrome)
        m.box(x+j*.136,top-.091,0,.031,.143,.396,chrome,M.chrome)
      }
    }
  }else for(const s of signs){
    const z=.174*s
    m.bar([x-l*.5,y-.006,z],[x+l*.5,y+.032,z],.082,.289,white,M.paint)
    m.block(x+l*.496,y+.028,z,.033,.081,.272,.014,rubber,M.grille)
    if(m.fine)for(const j of signs)m.box(x+l*.521,y+.029+j*.012,z,.01,.009,.231,steel,M.steel)
  }
}
export function coupeFront(m,p){
  const spec=p.order.spec
  if(p.key==='gt'&&!spec?.lamp&&!spec?.grille&&!p.kit.guard)tourer(m,p)
  else frontFace(m,p)
  if(p.key==='fastback')shutters(m,p)
  if(p.key==='muscle')induction(m,p)
}
