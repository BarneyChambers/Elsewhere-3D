import {fabricFor} from '../Elsewhere/src/fabric.js'
import {roofLife,roofLifeCatalog as ids} from '../Elsewhere/src/roof-life.js'
import {terraceCorner} from './aat-terraces.js'
import {terraceFitting} from './arabian-terraces.js'
import {scale} from './geo.js'
import {windowCode,windowStyles} from './horizon-windows.js'
import {bayHeight,bayLine,baySides,courtFinish} from './arabian-bays.js'
import {walkupBays,walkupOutline} from './arabian-walkups.js'
import {marketRoof} from './arabian-market-roofs.js'
import {marketEave} from './arabian-souk.js'
import {distantScreen,terraceScreen} from './arabian-roofs.js'

// Look up the occupied corner independently of the visible wall. A narrow
// party wall need not hide the pergola above it from the next street.
export function terraceOutline(f,a,top,origin,vertex,indices){
  if(f.wing||f.tags['roof:shape']!=='flat')return
  const d=fabricFor(f.tags),life=roofLife(d)
  const water=life.includes(String(ids.tank))
  if(!water&&!life.includes(String(ids.pergola)))return
  const deck=terraceCorner(f.p)
  if(!deck)return
  const point=(p,y,c)=>vertex(p[0]-origin[0],y,p[1]-origin[1],c,78)
  const quad=(i,j,k,l)=>indices.push(i,j,k,k,l,i)
  terraceFitting(a,d,deck,top,water,null,{point,quad})
}

// At street distance a projecting room has individually framed windows.
// Merge the lights across a continuous frontage and keep the principal
// stack on a narrow house. Pin every corner to the corresponding board.
function rooms(a,w,finish,point,face){
  const line=bayLine(a,w,finish)
  if(!line?.last)return
  const {step,phase,group,open,d,last}=line
  const {y,dy,cols}=w
  const {half,spread}=baySides(line)
  const h=Math.min(dy-.87,1.7)
  const {low}=bayHeight(open,y+dy+.81,h,y+dy*2)
  const {high}=bayHeight(open,y+last*dy+.81,h,y+dy*(last+1))
  const l=(group?.5:phase+.5)*step-half,r=(group?cols-.5:phase+.5)*step+half
  const {wood,stone}=finish
  // A single open loggia reads as the edge of its stone seat. Let the
  // wall behind supply the window, keeping its unbroken view over the rail.
  if(open&&last===1){
    const i=point(l,d,low,stone),j=point(r,d,low,stone)
    face(point(l,0,low,stone),point(r,0,low,stone),j,i)
    face(i,j,point(r,d-.024,low+.543,wood),point(l,d-.024,low+.543,wood))
    return
  }
  const top=open?high:high-.109
  const foot=scale(wood,.858),rim=open?scale(stone,.824):scale(wood,1.448)
  // Share integer column edges with the main frontage. A return has the
  // same column at both ends, leaving the timber cheek free of panes.
  const style=open?windowStyles.balcony:windowStyles.courtyard
  const wing=(x,s,col)=>{
    const tip=x+s*(open?0:.055),edge=tip+s*(open?0:spread)
    const front=open?d:d+.045,back=open?0:.018
    const start=windowCode(style,a.seed,w.levels,col,(low-y)/dy)
    const end=windowCode(style,a.seed,w.levels,col,(top-y)/dy)
    const i=point(tip,front,low,foot,2,start),j=point(tip,front,top,rim,2,end)
    const k=point(edge,back,top,rim,2,end)
    if(open)face(i,j,k)
    else face(i,j,k,point(edge,back,low,foot,2,start))
    return [i,j,k]
  }
  const [i,j,k]=wing(l,-1,group?0:phase),[p,q,m]=wing(r,1,group?cols:phase+1)
  face(i,p,q,j)
  face(j,q,m,k)
}

export function courtOutline(f,a,w,origin,vertex,indices,roof){
  const {len,q,top,gap}=w
  if(gap<=.213)return
  w.fabric=fabricFor(f.tags)
  if(w.fabric?.plan==='radial')return
  const pitched=roof?roof.rise:f.tags['roof:shape']&&f.tags['roof:shape']!=='flat'
  const screen=!pitched&&terraceScreen(f,a,w.fabric)
  if(screen)distantScreen(screen,top,origin,vertex,indices)
  if(gap<.311)return
  const point=(x,z,y,c,material=78,code)=>{
    const p=q(x,z)
    return vertex(p[0]-origin[0],y,p[1]-origin[1],c,material,code)
  }
  const face=(i,j,k,l)=>{
    indices.push(i,j,k)
    if(l!==undefined)indices.push(k,l,i)
  }
  const finish=courtFinish(a,w.fabric)
  // A business inside an ordinary house has the same street canopy as
  // a dedicated shop. The house tag alone would add a fictitious parapet.
  const store=w.store||f.tags.building==='retail'||f.tags.building==='commercial'
  if(store&&gap>=.84){
    const {cold,arcade,d,eave,front,cloth}=marketEave(a,w)
    const z=arcade?.015:0,c=cold||arcade?finish.wood:cloth
    face(point(.074,z,eave,c),point(len-.074,z,eave,c),
      point(len-.074,d,front,c),point(.074,d,front,c))
  }
  if(!store&&!screen&&!pitched){
    const terrace=roofLife(w.fabric).length
    if(terrace||!w.fabric||w.fabric.plan==='ring'){
      const l=terrace?-.06:0,z=terrace?.103:.1595,b=terrace?.072:.097
      const h=top+(terrace?(w.fabric.cover==='earth'&&len>2?.76:.548):.535+.082*a.variant)
      face(point(0,b,top,a.c),point(len,b,top,a.c),
        point(len-l,z,h,finish.stone),point(l,z,h,finish.stone))
    }
  }
  w.pitched=!!pitched
  if(store&&finish.market&&pitched)marketRoof(a,{...w,roof},f,finish,null,{point,face})
  const bays=!store&&walkupBays(a,w,finish)
  if(bays)walkupOutline(w,bays,point,face)
  else rooms(a,w,finish,point,face)
}
