import {mix,signed} from '../infected-form.js'
import {limit,tint} from './tailor.js'
import {muscle} from './physique.js'
import {fitUnderwear,underwearRows} from './underwear.js'
import {stormFlap} from './stitch.js'
import {panels} from './panels.js'
import {frontPanel,printPanel} from './fabric.js'

const chest='Spine02'
// Horizontal sections through the hips, obliques, ribs, sternum and
// shoulder girdle. Thickness and spinal curvature are independent.
const chestRows=[
  [745,204,137,-5],[815,192,133,-5],[881,180,128,-6],[923,175,126,-6],
  [966,170,121,-4],[1004,163,116,-1],[1043,151,111,2],[1084,146,106,4],
  [1126,147,106,2],[1170,155,109,0],[1213,163,114,-1],[1252,171,117,-1],
  [1296,177,120,-3],[1333,182,118,-6],[1364,184,108,-8],[1397,182,94,-9],
  [1415,172,87,-9],[1431,151,80,-9],[1443,126,73,-8],[1454,102,66,-8],
  [1466,74,61,-7],[1488,54,53,-5]
]
function section(y){
  let i=1
  while(i<chestRows.length-1&&y>chestRows[i][0])i++
  const [a,x,z,c]=chestRows[i-1],[d,w,h,f]=chestRows[i]
  const t=limit((y-a)/(d-a))
  return [mix(x,w,t),mix(z,h,t),mix(c,f,t)]
}
const tight=new Set(['tank','stringer','satinShirt','blouse','wetsuit','thermal','powerSuit'])
function throat(b,c,y,u,back){
  const f=b.person
  // Tendons rise from the clavicle towards the ear. Blend over the
  // cervical joint before following the jaw to avoid the long straight
  // neck that a single spine-to-skull interpolation makes in pursuit.
  const t=limit((y-1466)/111),base=(1-t)**3
  const a=(u-.5)*Math.PI,lateral=Math.sin(a),front=Math.cos(a)
  const breadth=.33+.67*f.physique.neck
  // The upper nape tucks under the occiput. Keep its last section
  // inside even a narrow skull with a broad, muscular neck.
  const inset=limit((y-1505)/85)
  const w=mix(mix(breadth*47,74,base),38*f.width,inset**1.8)
  const d=mix(mix((back?53:47)*breadth,61,base),back?33:44,inset)
  const x=w*lateral
  const ridge=muscle(Math.abs(lateral)-(.18+.66*t),.21)*muscle(t-.46,.59)
  const larynx=muscle(t-.54,.25)*muscle(x,18)*(f.female?2.8:5.8)
  const z=-7+inset*11+front*(back?-d:d+ridge*4.6+larynx)
  const shade=1-.20*t-.17*(1-base)-.19*front*muscle(y-1549,56)+ridge*.05
  const i=b.add(chest,c,x,y,z,shade)
  // Follow the arc of the neck. Projecting onto a plane collapses
  // pores into streaks where the profile turns away from that plane.
  b.skinPrint(i,(u-.5)*478,y,back?-1:4,.5+(u-.5)*.49)
  b.points[i].lerp(b.fit('Head',x,y,z-19+inset*15),t*t*(3-2*t))
  const joint=y<1512?b.skin(chest,x,y,z):b.bone('neck','Head',limit((y-1512)/65))
  for(let k=0;k<4;k++)b.rig[4*i+k]=joint[k]
  return i
}
const shirt=new Set(['satin','wrap','uniform','formal','hide','fleece','rib'])
export function neckline(id,neck,female){
  const print=frontPanel(id,female)
  if(print==='wrap'||print==='satin')return 141
  if(print==='knit')return 132
  if(print==='vest')return 107
  if(print==='poplin')return 82
  if(print==='rib')return 90
  if(print==='uniform')return 62
  if(print==='hide'||print==='formal'||print==='fleece')return 23
  if(neck==='wing'||neck==='v'||neck==='lapel'||neck==='scoop')return 89
  return 29
}
function courses(b,hem,skin){
  const fixed=b.close?[895,934,962,998,1033,1063,1084,1113,1151,1187,1214,1243,1269,1296,1322,1353,1384,1408,1430,1449]:
    b.far?[995,1084,1258,1376,1427]:[934,997,1045,1084,1161,1226,1265,1305,1359,1415,1441]
  return [hem,...(!skin&&b.close?[hem+6,hem+14]:[]),...fixed.filter(y=>y>hem+20),1466]
}
const ventTop=895,thigh=819
function coatHem(b,index,row,hem,side,across,back,lip){
  const s=Math.abs(side),sign=Math.sign(side),leg=side>0?'LeftUpLeg':'RightUpLeg'
  const point=b.points[index],fat=b.person.physique.fat
  // Carry the front over a raised knee. Graduate the back all the way
  // to the side seam so the centre stays with the pelvis during a stride.
  const t=limit((row-767-(back?0:32*across))/147)
  const follow=(1-t*t*(3-2*t))*(back?s*(.7+.3*s):1)
  const joint=b.bone('Hips',leg,side===0?0:follow)
  for(let q=0;q<4;q++)b.rig[index*4+q]=joint[q]

  // The vent starts a few millimetres either side of the centre line.
  // Allow for the longer chords across the hips on coarser panels.
  if(lip)point.x=sign*(4+(40+14*fat)*(ventTop-row)/(ventTop-hem))
  const clearance=(back?0:20+40*fat)+(b.far?38:0)
  point.z+=(back?-1:1)*muscle(row-842,146)*across**2*clearance
  if(row>=thigh)return
  // Round the front corners in towards the fitted trouser leg and let
  // the back hang lower. Both faces arrive at the same point at the side.
  const flare=(thigh-row)/(thigh-hem)
  if(back)point.y-=32*flare*across**3
  else point.y+=flare*(lip?40-19*fat:22*across**6)
  const depth=back?-234:(lip?77+23*fat:114+16*s*s)+b.count(0,23,39)
  const rim=b.fit(leg,sign*217,row,12+depth*across**.6)
  if(!lip)point.x=mix(point.x,s*rim.x,flare)
  point.z=mix(point.z,rim.z,back?flare:flare**1.6)
  b.uv[index*2]=flare*.12
}
export function bodice(b,g,hem,ease,neck,skin,hole,cut){
  const id=g.id,f=b.person,form=f.physique,close=b.close
  const fabric=frontPanel(id,f.female)
  // Match the raincoat grain at both side seams.
  const backPanel=id==='raincoat'?fabric:'back'
  const deep=['satin','wrap','uniform','vest','knit','poplin'].includes(fabric)
  const tank=fabric==='rib'||fabric==='wrap'||id==='rescueSwimsuit'
  const fitted=tight.has(id)||cut?.fitted
  const looseness=skin?0:limit(.26+ease*.025+(fitted?-.21:0))
  const low=skin?0:neckline(id,neck,f.female)
  // A few millimetres of positive ease even on stretch fabrics. Sit over
  // the waistband, allowing the lower edge to fall away in loose jackets.
  const rise=skin?0:Math.max(5,(fitted?6:10)+ease*.76)
  const base=courses(b,hem,skin),bra=skin&&b.bra
  // Continue the two fabric panels to the upper thigh. Reuse the
  // courses that used to form a separate overlapping shell at the hips.
  if(cut?.vent)base.splice(close?3:1,0,...(b.far?[ventTop]:[mix(hem,thigh,.48),thigh,close?861:ventTop]))
  // One turned hem and a separate hood facing on the oilskin.
  if(cut?.oilskin)base.splice(1,1)
  // Keep the torn panel and frayed edges visible under the fastenings.
  const flap=cut?.oilskin&&!hole
  const ys=bra?underwearRows(base,true):base
  const n=skin?(b.stringBottom?b.count(16,10,6):b.count(14,8,4)):b.count(16,10,5)
  const start=b.triangles.length
  if(skin)ys.push(...(b.close?[1475,1486,1501,1517,1532,1545,1562,1590]:b.far?[1518,1589]:[1488,1520,1558,1590]))
  const seed=6.28*b.offset,open=hole&&hem<1200
  const skip=open?(a,d,u,back)=>{
    if(back)return false
    const y=(a+d)*.5
    const x=(u-.5)*463
    const dx=x+46*f.part-(y-1260)*.42
    const depth=limit(g.condition.torn||g.condition.punctured||.4)
    return (dx/(17+depth*27))**2+((y-1264)/(34+depth*31))**2<1+.42*Math.cos(x*3+y)
  }:null
  // A coat can have both a centre vent and fitted armholes.
  const holes=skin?b.armholes:g.id===b.sleeveTop?b.sleeveSides:null
  const omit=cut?.vent||holes?.length?(a,d,k,back)=>{
    if(cut?.vent&&!back&&(a<ventTop||flap)&&Math.abs(k+.5-n/2)<1)return true
    return holes?.length&&a>=(skin?1322:1353)&&d<=1449&&
      (k<2&&holes.includes(-1)||k>=n-2&&holes.includes(1))
  }:null
  // Turn several columns over the shoulder. Closing the armhole at
  // a single vertex leaves two pointed flaps when the back rounds.
  const strap=tank&&!cut?.rim?b.count(2,1,1):0
  const span=1-2*strap/n
  const grid=panels(b,ys,n,(row,u,back,r,k)=>{
    if(skin&&row>1466)return throat(b,g.color,row,u,back)
    // Narrow the columns either side of the opening. The centre
    // ridge belongs to the flap that continues above the vent.
    if(flap&&!back&&Math.abs(k-n/2)===1&&row>ventTop){
      u=.5+Math.sign(k-n/2)*(.032-.012*form.fat*muscle(row-1033,240))
    }
    const seamCol=Math.min(k,n-k)
    const slope=strap&&seamCol<=strap?limit((row-1420)/46):0
    const taper=tank?limit((row-1288)/90)*limit((1466-row)/35):0
    const baseAngle=(u-.5)*Math.PI*(1-.51*taper)
    const center=2*u-1
    const coord=Math.min(Math.abs(center)/span,1)
    const side0=Math.sin(baseAngle),across0=Math.cos(baseAngle)
    const front=back?-1:1
    // A different rim height per radial column makes a real neckline.
    // Use the same cross-sections down to the bottom of a low V.
    const shape=strap?(deep?1-coord:(1-coord*coord)**1.6):
      (deep?Math.max(0,1-Math.abs(side0)*1.51):across0**3)
    const rearCut=strap?1-coord*coord:across0*across0
    const bite=skin||cut?.rim?0:back?13*rearCut:shape*low
    const edge=limit((row-1250)/216)
    const high=cut?.rim
    const curve=high?high+(back?-19*across0:13*muscle(Math.abs(side0)-.46,.46)-6*muscle(side0,.24)):1466
    const courseHeight=high?hem+(curve-hem)*(row-hem)/(1466-hem):row
    const drop=slope?15*slope*(1-seamCol/strap):0
    const height=courseHeight-bite*edge**1.23-drop
    const [radius,depth,offset]=section(height)
    // A radial coordinate alone doubles back as the shoulder cross
    // section shrinks. Place the V in chest space, away from the arm.
    let angle=baseAngle
    if(strap&&row>1361){
      const turn=seamCol<=strap?Math.PI*.5:Math.asin(Math.min(1,74*coord/radius))
      const t=seamCol<=strap?slope**2:limit((row-1361)/105)**1.4
      angle=mix(baseAngle,Math.sign(center)*turn,t)
    }
    const side=angle===baseAngle?side0:Math.sin(angle),across=angle===baseAngle?across0:Math.cos(angle)
    const waist=muscle(height-1078,155)
    const hang=muscle(height-923,119)
    const tucked=skin||!b.tucked?0:limit((1050-height)/63)
    const hemFit=limit((1017-height)/136)
    const band=skin&&b.waistband?10*limit((1040-height)/17):0
    const closeHem=cut?.fitted?(rise*.79+2.5)*limit((hem+84-height)/76):0
    const slack=rise-band-closeHem+(skin?0:4.4*muscle(height-997,72))+looseness*(19*waist+6*hemFit+4*hang)-tucked*(rise+16)
    const pan=skin?0:limit((height-1232)/174)
    const width=radius+slack+hemFit*(skin?0:2)
    // Bring the rear hem and folds into phase at both side seams.
    // The open sides of a tank still have independent front/back edges.
    const rear=back*limit(3*across)
    const path=height*.081+side*2+Math.cos(5*angle+seed)*.63+seed+rear*2
    let fold=0
    if(!skin&&close){
      // Compression folds above the belt break around the side seam.
      const gathering=muscle(height-1001,160)
      const pull=muscle(height-1274,108)*Math.abs(side)**3
      fold=(1.65+3.8*looseness)*(gathering*(Math.sin(path)+.43*Math.sin(path*1.84))+
        pull*Math.cos(height*.114+angle*7+seed))
      fold+=1.65*Math.cos(13*angle+seed+row*.004)*(.48+looseness)
      if(r===0||r===2||row===1466)fold+=1.7
      if(open)fold*=1-muscle(height-1264,85)
    }
    const local=skin||b.tucked?0:limit((1106-row)/145)*(Math.sin(3*angle+seed)*4-rear*6)
    const lift=strap?limit((height-1325)/90)*limit((strap+3-seamCol)/2):0
    const y=height+local+6*lift
    const x=signed(side,.97)*(width+fold*(1-tucked))
    const rib=skin?.96:.92-.13*looseness
    const bridge=strap&&!back?12*muscle(height-1406,86):0
    let z=offset+front*signed(across,rib)*(depth+slack+fold*(1-tucked)+pan*1.9+lift*7.4+bridge)
    if(flap&&!back&&row>=ventTop&&k===n/2)z+=3
    if(!back&&skin){
      // Paired abdominal relief and the shallow channel down the linea alba.
      const abs=muscle(y-1110,110)*muscle(Math.abs(x)-39,50)
      z+=abs*(1-form.fat)*(2+form.strong*2)*Math.cos((y-1114)*.114)
      z-=muscle(x,9)*muscle(y-1100,124)*2.1+muscle(x,9)*muscle(y-1052,10)*6
      const collar=across*muscle(Math.abs(x)-73,87)
      const ridge=1411+Math.abs(x)*.118
      z+=collar*(7*muscle(y-ridge,24)-4.3*muscle(y-ridge-23,19))
      z-=7*muscle(x,26)*muscle(y-1422,30)
      z+=4.3*across*muscle(Math.abs(x)-11-(y-1417)*.2,15)*muscle(y-1460,43)
    }
    const seam=skin?1:r===0?.7:r===1&&close?1.12:row===1466?.78:1
    const hollow=skin&&!back?across*(.176*muscle(y-1434,23)*muscle(Math.abs(x)-64,66)+
      .14*muscle(y-1425,28)*muscle(x,22)-.09*muscle(y-1409,16)*muscle(Math.abs(x)-46,76)):0
    const shade=seam*(1-.014*band-.21*pan*Math.abs(side)**6-.1*muscle(y-1421,44)*across-hollow)
    const lip=cut?.vent&&!back&&Math.abs(k-n/2)<=1&&row<=ventTop
    const index=b.add(chest,g.color,x,y,z,lip?shade*.91:shade)
    if(cut?.vent&&row<947)coatHem(b,index,row,hem,side,across,back,lip)
    if(skin){
      // Keep the sternum centred. Follow the arc round each flank so
      // a broad chest never clamps the last columns to one texel.
      const arc=(u-.5)*Math.min(1,radius/164)
      const across=mix(x/328,arc,limit((Math.abs(center)-.36)/.64))
      b.skinPrint(index,(u-.5)*478,y,back?-1:4,.5+across)
    }else{
      const tx=.5+.5*(lip?side*.16:side*.87+.13*(2*u-1))
      const v=high?(1466-row)/(1466-hem):(1466-height)/(1466-hem)
      const margin=back?0:fabric==='knit'?.45:fabric==='vest'?.29:fabric==='poplin'?.31:0
      const start=margin*shape
      const course=margin?start+(1-start)*(1466-row)/(1466-hem):v
      printPanel(b,index,back?backPanel:fabric,tx,course)
    }
    return index
  },{skip,omit:cut?.open?(a,d,k,rear)=>!rear&&Math.abs((k+.5)/n-.5)<.166:omit,cap:skin?3:cut?.open||cut?.vent?0:1})
  if(flap)stormFlap(b,grid,g.color,ventTop)
  if(bra)fitUnderwear(b,grid,start,true)
  if(strap){
    const [a,d]=grid.map(rows=>rows.at(-1))
    for(let k=1;k<=strap;k++)for(const i of [k,n-k]){
      const upper=b.normals[a[i]],lower=b.normals[d[i]]
      upper.add(lower).normalize()
      lower.copy(upper)
    }
  }
  // Bound edges are cut from the actual garment rim. No separate collar
  // cylinder, so straps and the V follow the chest through a bending pose.
  if(!skin&&!b.far&&!cut?.open&&!cut?.oilskin){
    const edge=!shirt.has(fabric)||tank
    if(edge)for(let q=0;q<2;q++){
      const [lower,upper]=grid[q].slice(-2)
      const strip=upper.map((i,k)=>{
        const a=b.points[i],d=b.points[lower[k]],normal=b.normals[i]
        const j=b.add(chest,tint(g.color,.78),0,1445,0)
        b.points[j].copy(a).lerp(d,Math.min(1,9/Math.max(.01,d.distanceTo(a)))).addScaledVector(normal,1.7)
        b.normals[j].copy(normal)
        for(let h=0;h<4;h++)b.rig[j*4+h]=b.rig[i*4+h]
        return j
      })
      b.join(strip,upper,true)
    }
  }
  return {fabric,tank,grid,ys}
}
