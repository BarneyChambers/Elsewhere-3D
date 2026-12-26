import {mix,signed} from '../infected-form.js'
import {limit,tint} from './tailor.js'
import {muscle} from './physique.js'
import {fitUnderwear,underwearRows} from './underwear.js'
import {stormFlap} from './stitch.js'
import {onChest,panels} from './panels.js'
import {frontPanel,printPanel,shellPrint} from './fabric.js'
import {refineCut,jacketCut,workCut,parkaCut,knitCut} from './field-cut.js'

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
  if(!b.neckRim&&y>=1512){
    const joint=b.bone('neck','Head',limit((y-1512)/65))
    for(let k=0;k<4;k++)b.rig[4*i+k]=joint[k]
  }
  return i
}
// The skull and chest have their own prints. Match the moving rim of
// the skull exactly on both panels and carry its pigment down the neck.
// The portrait rim starts under the chin. The front and back panels
// both run left to right, starting a quarter turn before the chin.
function neckVertex(b,n,back,k){
  return b.neckRim[(1.5*n+(back?-k:k))%(2*n)]
}
function fitThroat(b,rows,stations,back){
  const base=stations.indexOf(1466),n=rows[0].length-1
  const {female,loss,physique}=b.person
  const relief=(loss||b.crowd)&&!b.infectedRig?0:1-.46*physique.fat-.15*physique.strong
  const taper=relief*(female?.175:.111)
  for(let k=0;k<=n;k++){
    const rim=neckVertex(b,n,back,k),target=b.points[rim]
    const start=b.points[rows[base][k]]
    const facing=Math.sin(Math.PI*k/n)
    // Let the shoulder slope flatten out before turning up the neck.
    // Keep the two panel edges together, including the wider underwear
    // course. Leave the edge sewn to the armhole in its original place.
    start.x*=1-.64*taper
    const side=Math.abs(Math.cos(Math.PI*k/n))
    // Weight the evenly spaced rows after fitting them to the rim.
    // Take three of the eight steps to finish turning the sternum into
    // the neck, then share the head rotation over the remaining five.
    const split=3/8,share=b.rig[4*rows[base][k]+2]
    for(let r=base+1;r<rows.length;r++){
      const i=rows[r][k],p=b.points[i]
      const t=(r-base)/(rows.length-base-1)
      const attach=limit((t-.23)/.77)
      const turn=attach*attach*(1.55-.55*attach)
      const hollow=muscle(t-.69,.5)
      p.x*=1-.075*hollow
      if(back)p.z=mix(p.z,mix(start.z,target.z,t)+6*hollow,facing**2)
      else p.z-=facing*5*muscle(t-.82,.46)
      p.lerp(target,turn)
      p.y=mix(start.y,target.y,t)
      if(relief){
        const waist=muscle(t-.24,.54)
        p.x*=1-taper*waist
        if(!back){
          // The tendons diverge on their way from the small notch
          // between the collarbones to the back of the jaw. Follow the
          // fitted panel, whose stations rise farther behind the ear.
          const axis=side-(.23+.94*t)
          const cord=muscle(axis,.27),groove=muscle(axis-.245,.25)
          const strength=relief*facing*muscle(t-.31,.52)*(b.infectedRig?1.68:1)
          p.z+=strength*(3.9*cord-3*groove+(female?-2.3:3.4)*muscle(side,.58))
          const shade=1+strength*(.16*cord-.13*groove-.11*muscle(side,.23))
          for(let c=0;c<3;c++)b.color[3*i+c]*=shade
        }
      }
      const grain=limit(t*1.61)
      b.finishData[4*i+3]=-grain
      b.finishData[4*i+2]*=1-grain
      b.finishData[4*i+1]=mix(b.finishData[4*i+1],.164,grain)
      for(let c=0;c<3;c++)b.color[3*i+c]=mix(b.color[3*i+c],b.color[3*rim+c],turn)
      if(r===rows.length-1){
        p.copy(target)
        for(let j=0;j<4;j++)b.rig[4*i+j]=b.rig[4*rim+j]
        for(let j=0;j<2;j++)b.lids[2*i+j]=b.lids[2*rim+j]
      }else{
        const joint=t<split?b.bone('Spine','neck',mix(share,1,t/split)):b.bone('neck','Head',(t-split)/(1-split))
        for(let j=0;j<4;j++)b.rig[4*i+j]=joint[j]
      }
    }
    // Fair the short courses between the larynx and the chin.
    for(let pass=0;pass<2;pass++)for(let r=base+1;r<rows.length-1;r++){
      const p=b.points[rows[r][k]]
      p.multiplyScalar(.5).addScaledVector(b.points[rows[r-1][k]],.25)
        .addScaledVector(b.points[rows[r+1][k]],.25)
    }
  }
}
// Share a normal only at the welded rim. Extending the downward
// normal under the jaw across the throat turns it away from the
// viewer as the wearer bends, even on forward-facing triangles.
function blendNape(b,grid,n){
  const ring=b.neckRim
  for(let back=0;back<2;back++)for(let k=back;k<=n-back;k++){
    const rim=neckVertex(b,n,back,k)
    b.normals[rim].lerp(b.normals[grid[back].at(-1)[k]],.74).normalize()
  }
  for(let pass=0;pass<2;pass++)for(let k=0;k<ring.length;k++){
    const normal=b.normals[ring[k]]
    normal.addScaledVector(b.normals[ring.at(k-1)],.36)
      .addScaledVector(b.normals[ring[(k+1)%ring.length]],.36).normalize()
  }
  for(let back=0;back<2;back++)for(let k=0;k<=n;k++){
    const normal=b.normals[neckVertex(b,n,back,k)]
    b.normals[grid[back].at(-1)[k]].copy(normal)
  }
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
  const point=b.points[index],fat=b.person.physique.fat,fitted=b.hero||b.performance
  // Carry the front over a raised knee. Graduate the back all the way
  // to the side seam so the centre stays with the pelvis during a stride.
  const hinge=fitted?780+(back?0:72*across):767+(back?0:32*across)
  const t=limit((row-hinge)/(fitted?947-hinge:147))
  const follow=(1-t*t*(3-2*t))*(back?s*(fitted?.39+.61*s:.7+.3*s):1)
  const joint=b.bone('Hips',leg,side===0?0:follow)
  for(let q=0;q<4;q++)b.rig[index*4+q]=joint[q]

  // Ease each panel towards its own thigh between the zip and the hem.
  // Both ends stay put. The folded edge covers the extra width at rest.
  const long=hem<700
  const opening=fitted?(long?26:18)+5*fat:40+14*fat
  if(lip){
    const drop=(ventTop-row)/(ventTop-hem)
    point.x=sign*(4+opening*drop+(fitted?44*drop*(1-drop):0))
  }
  const turn=fitted&&long&&lip
  const clearance=(back?0:(turn?15:fitted?28:20)+40*fat)+(b.far?38:0)
  point.z+=(back?-1:1)*muscle(row-842,146)*across**2*clearance
  // A raised knee passes the last fastening on a long stride.
  if(fitted&&!back)point.z+=18*muscle(row-ventTop,61)*across**6
  if(row>=thigh)return
  // Round the front corners in towards the fitted trouser leg and let
  // the back hang lower. Both faces arrive at the same point at the side.
  const flare=(thigh-row)/(thigh-hem)
  if(back)point.y-=32*flare*across**3
  else if(fitted)point.y+=flare*(lip?6:3*across**6)
  else point.y+=flare*(lip?40-19*fat:22*across**6)
  // Keep the fronts of the heavier coat in a common plane. Their
  // independent thigh weights open the vent as the wearer strides.
  const returnDepth=fitted?(long?57:94)+(long?43:12)*limit((fat-.62)/.32)**2:77
  const front=114+16*s*s-(fitted&&long?15*muscle(s-.38,.28):0)
  const depth=back?(fitted?-243:-234):(lip?returnDepth+23*fat:front)+b.count(0,23,39)
  const rim=b.fit(leg,sign*(fitted?207:217),row,12+depth*across**.6)
  if(!lip)point.x=mix(point.x,s*rim.x,flare)
  point.z=mix(point.z,rim.z,back?flare:flare**(turn?1.19:1.6))
  b.uv[index*2]=flare*.12
}
// The simpler coat has no raised binding. Turn the unused centre column
// below the opening back under one panel, following that thigh only.
function underlap(b,grid,mid){
  let last
  for(const [r,row] of grid[0].entries()){
    const y=grid.stations[r],i=row[mid],edge=row[mid+1]
    if(y<ventTop){
      b.points[i].copy(b.points[edge])
      b.points[i].x=-10
      b.points[i].z-=4
      b.normals[i].copy(b.normals[edge])
      for(let k=0;k<4;k++)b.rig[4*i+k]=b.rig[4*edge+k]
    }
    const pair=[i,edge]
    if(last)b.join(last,pair,true)
    if(y>=ventTop)break
    last=pair
  }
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
  // Even on a torn cardigan the V must stay above the skin backing.
  const low=skin?0:cut?.collar?72:b.boundNeck&&fabric==='jersey'?10:
    b.infectedRig&&fabric==='knit'?(b.boundNeck?34:52):neckline(id,neck,f.female)
  // A few millimetres of positive ease even on stretch fabrics. Sit over
  // the waistband, allowing the lower edge to fall away in loose jackets.
  const rise=skin?0:Math.max(5,(fitted?6:10)+ease*.76)
  const lined=skin&&hem===1466
  const base=lined?[hem]:courses(b,hem,skin),bra=skin&&b.bra
  // The vest overlaps the waistband. Its long flat panels bridge the
  // belly folds of a tucked uniform, so leave the hidden shirt out of the
  // mesh. Keep the original hem for UVs and the full shoulder seam.
  const underVest=b.underVest===g
  const winter=cut?.winter,parka=winter&&cut.vent
  const structured=!underVest&&!hole&&(cut?.collar||cut?.oilskin||winter)
  const shell=structured&&fabric==='jersey'||winter
  const covered=underVest&&b.tucked&&id==='uniformShirt'
  if(covered)base.splice(0,base.findIndex(y=>y>=1243))
  // Continue the two fabric panels to the upper thigh. Reuse the
  // courses that used to form a separate overlapping shell at the hips.
  if(cut?.vent)base.splice(close?3:1,0,...(b.far?[ventTop]:[mix(hem,thigh,.48),thigh,close?861:ventTop]))
  // One turned hem and a separate hood facing on the oilskin.
  if(cut?.oilskin)base.splice(1,1)
  // Keep the torn panel and frayed edges visible under the fastenings.
  const flap=cut?.oilskin&&!hole
  const ys=bra?underwearRows(base,true):base
  // Fit the local player's shape on the existing courses in Performance.
  // Only the denser mesh needs extra rows between the pressure folds.
  const field=(b.hero||b.performance)&&shell&&id==='fieldJacket'&&!b.tucked&&hem<920
  const work=(b.hero||b.performance)&&structured&&(cut.oilskin||id==='rolledShirt')
  if(b.hero&&(field||work||winter))refineCut(ys,b.layeredPack?'loadedBody':winter||b.hasPack?'parka':'body')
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
  const omit=cut?.vent||holes?.length||underVest?(a,d,k,back)=>{
    // The closed vest conceals these complete courses. Leave vertices
    // for stitching pockets, bindings and the hem on long coats.
    if(underVest&&a>=1063&&d<=1296)return true
    if(cut?.vent&&!back&&(a<ventTop||flap)&&Math.abs(k+.5-n/2)<1)return true
    return holes?.length&&a>=(skin?1322:1353)&&d<=1449&&
      (k<2&&holes.includes(-1)||k>=n-2&&holes.includes(1))
  }:null
  // Turn several columns over the shoulder. Closing the armhole at
  // a single vertex leaves two pointed flaps when the back rounds.
  const strap=tank&&!cut?.rim?b.count(2,1,1):0
  const span=1-2*strap/n
  const join=skin&&b.neckRim
  const relax=join?fitThroat:null
  const cap=skin?(join?0:2)+(lined?0:1):cut?.open||cut?.vent?0:1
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
    const shape=cut?.collar?Math.max(0,1-Math.abs(center)*1.83)**1.45:strap?(deep?1-coord:(1-coord*coord)**1.6):
      (deep?Math.max(0,1-Math.abs(side0)*1.51):across0**3)
    const rearCut=strap?1-coord*coord:across0*across0
    // An unbuttoned collar without an undershirt exposes a small V.
    // Cut it from the very same course that its facing meets.
    const plunge=lined&&b.openNeck&&!back?(19+11*b.offset)*Math.max(0,1-1.7*Math.abs(center)):0
    const bite=skin||cut?.rim?plunge:back?13*rearCut:shape*low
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
      // Stiffer canvas takes a few broad pressure lines across the waist.
      // Press the side seam in and leave the placket nearly flat.
      if(shell){
        fold*=.36+.31*Math.abs(side)
        fold+=3.3*gathering*Math.sin(height*.049+side*2.6+rear*.74+seed)
        if(!seamCol)fold-=1.8
      }
      if(r===0||r===2||row===1466)fold+=1.7
      if(open)fold*=1-muscle(height-1264,85)
    }
    const local=skin||b.tucked?0:limit((1106-row)/145)*(Math.sin(3*angle+seed)*4-rear*6)
    const lift=strap?limit((height-1325)/90)*limit((strap+3-seamCol)/2):0
    const fit=parka?parkaCut(height,side,across,back,form):
      winter?knitCut(height,side,across,back,form,id,hem):
      field?jacketCut(height,u,side,across,back,form,(g.fit||1)-1):
      work?workCut(height,side,across,back,form,cut.oilskin):null
    if(fit)fold*=.53
    // Let the band rise over the collarbones on a stooping neck. The
    // moving throat and the inner edge of the knit share this section.
    const roll=lined&&b.boundNeck?6+14*side*side:0
    const y=height+local+6*lift+roll+(fit?.drop||0)
    const x=signed(side,.97)*(width+fold*(1-tucked)+(fit?.width||0))
    const rib=skin?.96:.92-.13*looseness
    const bridge=strap&&!back?12*muscle(height-1406,86):0
    let z=offset+front*signed(across,rib)*(depth+slack+fold*(1-tucked)+pan*1.9+lift*7.4+bridge+(fit?.depth||0))
    // The arms reach ahead of the ribcage, drawing the shoulder blades
    // apart. Keep the back rounded through the set-in seam.
    if(b.infectedRig&&back&&row<1466&&row>1280&&seamCol&&holes?.includes(Math.sign(side))){
      z-=21*muscle(row-1390,83)*muscle(seamCol-2,2.86)
    }
    if(flap&&!back&&row>=ventTop&&k===n/2)z+=3
    // The bias-cut edge lies against the breastbone before lifting
    // over the shoulder. Fit to the actual skin triangles below it,
    // leaving the shared strap top and the sewn armhole untouched.
    if(fabric==='wrap'&&!back&&close&&b.base&&b.neckRim&&!f.loss&&!b.crowd&&
      row>1361&&seamCol>strap){
      // The longest diagonal crosses the rounded shoulder before it
      // reaches the strap. Keep a little more ease on its inner corner.
      const corner=row===1449&&seamCol===strap+1
      const space=6.5+(corner?14:5*muscle(y-1454,35))
      const seat=onChest(b,x,y,space)[2]
      z=mix(z,Math.min(z,seat),limit((row-1361)/65))
    }
    const definition=join&&!back&&(!f.loss&&!b.crowd||b.infectedRig)?1-.5*form.fat:0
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
      if(definition){
        z+=definition*(3.5*collar*muscle(y-ridge+6,19)-
          4*muscle(x,25)*muscle(y-1444,36)-3*collar*muscle(y-1441,28))
      }
    }
    const seam=skin?1:r===0?.7:r===1&&close?1.12:row===1466?.78:1
    const hollow=skin&&!back?across*(.176*muscle(y-1434,23)*muscle(Math.abs(x)-64,66)+
      .14*muscle(y-1425,28)*muscle(x,22)-.09*muscle(y-1409,16)*muscle(Math.abs(x)-46,76)):0
    const joinShade=shell&&!seamCol?.85:1
    const clavicle=definition*across*muscle(Math.abs(x)-52,60)*
      (.136*muscle(y-1409,20)-.118*muscle(y-1437,23))
    const shade=joinShade*seam*(1-.014*band-.21*pan*Math.abs(side)**6-.1*muscle(y-1421,44)*across-hollow+clavicle)
    const lip=cut?.vent&&!back&&Math.abs(k-n/2)<=1&&row<=ventTop
    // A loose jacket is compressed inside the plate from belt to ribs.
    // Release the shoulders and the uncovered tail on either side. The
    // coarser plate has longer straight edges and needs more clearance.
    const compression=underVest?limit((1397-y)/72)*(covered?1:limit((y-952)/78)):0
    const inset=compression?mix(1,b.count(.735,.69,.47),compression):1
    const index=b.add(chest,g.color,x*inset,y,z*inset,lip?shade*.91:shade*(fit?.shade??1))
    if((winter||field)&&structured&&!back&&y>947&&y<1445){
      // A long storm flap spreads the bend across the whole sternum.
      // End on the unmodified weights at both side seams, the waist
      // and collar. No sudden change of slope either side of a snap.
      const front=across**4
      const waist=1110-81*front,pivot=1240-119*front,top=1350+52*front
      const joint=y<waist?b.bone('Hips','Spine02',(y-947)/(waist-947)):
        y<pivot?b.bone('Spine02','Spine01',(y-waist)/(pivot-waist)):
        y<top?b.bone('Spine01','Spine',(y-pivot)/(top-pivot)):
        b.skin(chest,x,1350+95*(y-top)/(1445-top),z)
      for(let k=0;k<4;k++)b.rig[4*index+k]=joint[k]
    }else if(structured&&!back&&y>1110&&y<1350){
      // The button stand resists twisting. Spread the upper spine's
      // turn over the ribs instead of shearing a short run of snaps
      // at the sternum. Fade back to the original pair on the flanks.
      const pivot=1240-92*across**2
      const joint=y<pivot?b.bone('Spine02','Spine01',(y-1110)/(pivot-1110)):
        b.bone('Spine01','Spine',(y-pivot)/(1350-pivot))
      for(let k=0;k<4;k++)b.rig[4*index+k]=joint[k]
    }
    if(cut?.vent&&row<947)coatHem(b,index,row,hem,side,across,back,lip)
    if(skin){
      // Keep the sternum centred. Follow the arc round each flank so
      // a broad chest never clamps the last columns to one texel.
      const arc=(u-.5)*Math.min(1,radius/164)
      const across=mix(x/328,arc,limit((Math.abs(center)-.36)/.64))
      b.skinPrint(index,(u-.5)*478,y,back?-1:4,.5+across)
    }else if(shell){
      shellPrint(b,index,u,side,across,height,hem,back,cut.oilskin||parka,lip)
    }else{
      const tx=.5+.5*(lip?side*.16:side*.87+.13*(2*u-1))
      const v=high?(1466-row)/(1466-hem):(1466-height)/(1466-hem)
      const margin=back?0:fabric==='knit'?.45:fabric==='vest'?.29:fabric==='poplin'?.31:0
      const start=margin*shape
      const course=margin?start+(1-start)*(1466-row)/(1466-hem):v
      printPanel(b,index,back?backPanel:fabric,tx,course)
    }
    return index
  },{skip,relax,cap,omit:cut?.open?(a,d,k,rear)=>!rear&&Math.abs((k+.5)/n-.5)<.166:omit})
  if(join)blendNape(b,grid,n)
  if(flap)stormFlap(b,grid,g.color,ventTop)
  if(b.performance&&cut?.vent)underlap(b,grid,n/2)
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
  if(!skin&&!b.far&&!cut?.open&&!cut?.oilskin&&!cut?.collar){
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
