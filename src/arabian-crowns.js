import {T} from './surfaces.js'
import {towerFinish,towerForm} from './arabian-cladding.js'
import {crownTruss} from './arabian-trusses.js'

// The four original tower surveys fix the mechanical height and beacon
// location. The sloping roof reaches its peak at the first octagon post.
function limits(a,tall){
  const {variant}=a,high=(tall?21:11)+variant*1.43
  const round=variant===1&&!tall&&(a.seed>>>12)%3===0
  const factor=[1.164,round?1.05:1.158,.653+.366*(.5+.5*Math.cos(Math.PI/8)),.993][variant]
  return {height:high*factor,mast:variant===0||variant===3||variant===1&&tall}
}

// Both meshes use one section through the plant and observation floors.
// Leave the full lower ring in place for the rooftop equipment clearance.
export function boulevardCrown(a,p,plan,levels){
  const {height,mast}=limits(a,levels>=30)
  const form=towerForm(a,levels),finish=towerFinish(a)
  const {trim,edge,ink,glass,lamp}=finish
  const sides=form==='dome'||form==='lattice'?12:8
  const envelope=.94/Math.cos(Math.PI/sides)
  const bands=[[0,envelope]],hand=(a.seed>>>11)%2?1:-1,phase=(a.seed>>>13)%4
  const course=(y,r,t,c,shift=0,fall=0)=>
    bands.push([y*height,r*envelope,t,c,fall*height,shift*hand])
  // Keep the first panel below the automatic brass post threshold. The
  // full intake footprint already touches the reserved equipment boundary.
  course(.079,1,T.louver,ink)
  course(.119,1,T.metal,edge)
  course(.133,.99,T.tube,lamp)
  course(.167,.947,T.screen,trim)
  course(.18,.947,T.metal,trim)
  let frame=crownTruss
  if(form==='portal'){
    // A suspended sky lobby spans the paired arches. The lift and vent
    // riser passes up the centre, leaving daylight either side.
    course(.211,.51,T.metal,ink)
    course(.253,.42,T.curtain,glass)
    course(.282,.063,T.brass,edge)
    course(.813,.063,T.metal,ink)
    course(.851,.389,T.metal,edge)
    course(.869,.39,T.tube,lamp)
    course(.978,.302+.017*phase,T.curtain,glass)
    course(1,.289,T.metal,trim)
  }else if(form==='fork'){
    course(.195,.36,T.metal,ink)
    course(.217,.102,T.metal,edge)
    course(.572,.102,T.louver,ink)
    course(.59,.718,T.metal,edge)
    course(.676,.718,T.curtain,glass)
    course(.693,.726,T.tube,lamp)
    course(.722,.713,T.metal,trim)
    course(.742,.107,T.metal,ink)
    course(.971,.077,T.metal,edge)
    course(1,.074,T.metal,trim)
  }else if(form==='sail'){
    course(.207,.391,T.metal,edge)
    course(.265,.178,T.curtain,glass)
    course(.661,.142,T.louver,ink)
    course(.683,.152,T.tube,lamp)
    course(.978,.075,T.metal,edge)
    course(1,.07,T.metal,trim)
  }else if(form==='lattice'){
    course(.201,.67,T.metal,ink)
    course(.442,.579,T.curtain,glass)
    course(.467,.584,T.brass,edge)
    course(.482,.584,T.tube,lamp)
    course(.697,.458,T.curtain,glass)
    course(.738,.448,T.louver,ink)
    course(.771,.465,T.metal,trim)
    course(.791,.429,T.tube,lamp)
    course(.964,.134,T.curtain,glass)
    course(1,.11,T.brass,edge)
  }else if(form==='terrace'){
    frame=undefined
    const reach=.153+.027*phase
    for(const [y,r,x] of [[.463,.653,-reach],[.759,.524,reach],[1,.336,0]]){
      course(y-.217,r*.85,T.metal,ink,x)
      course(y-.092,r*.85,T.curtain,glass,x)
      course(y-.054,r,T.louver,edge,x)
      course(y-.021,r,T.tube,lamp,x)
      course(y,r,T.metal,trim,x)
    }
  }else if(form==='slope'){
    frame=undefined
    const cut=.418+.064*phase,high=1-cut*(.5+.5*Math.cos(Math.PI/sides))
    course(.204,.767,T.metal,edge)
    course(high-.129,.731,T.curtain,glass,.141,cut)
    course(high-.074,.783,T.screen,trim,.135,cut)
    course(high-.051,.794,T.tube,lamp,.135,cut)
    course(high,.783,T.metal,ink,.135,cut)
  }else{
    frame=undefined
    const r=.668+.054*phase
    course(.281,r,T.metal,edge)
    course(.54,r-.093,T.curtain,glass)
    course(.604,r-.04,T.screen,trim)
    course(.629,r-.036,T.tube,lamp)
    course(.771,r*.707,T.metal,edge)
    course(.92,r*.432,T.curtain,glass)
    course(1,.113,T.brass,trim)
  }
  return {p,u:plan.u,sides,bands,aspect:plan.span*.5,width:plan.depth*.5,feature:mast?'mast':'fin',
    region:'ar',light:lamp,form,frame,finish,height,hand,phase}
}
