import {mix} from '../infected-form.js'
import {limit,tint} from './tailor.js'
import {muscle} from './physique.js'
import {underwearRows} from './underwear.js'
import {panels} from './panels.js'
import {printPanel} from './fabric.js'

// Bind-frame stations in mm. Independent front/back depths keep the
// Achilles, patella, upper calf and quad distinct in profile. Width is
// measured at rest. The same limb scale is applied to skin and cloth.
const shin=[
  [60,39,49,47],[100,36,49,44],[145,32,42,41],[180,33,42,46],
  [230,39,44,53],[284,48,46,69],[337,56,50,77],[378,56,51,74],
  [427,49,49,59],[467,45,48,48],[492,47,55,48],[517,50,58,51],
  [548,49,55,54],[588,55,61,61],[649,65,74,72],[715,74,85,85],
  [764,79,92,93],[803,81,95,102],[873,80,100,106],[945,76,100,106]
]
const shoulder=[
  [855,28,31,32],[887,27,31,33],[941,31,34,37],[993,38,43,42],
  [1042,42,49,43],[1083,39,43,43],[1110,36,35,43],[1132,37,34,42],
  [1167,41,44,45],[1218,47,55,51],[1259,48,59,55],[1298,48,54,57],
  [1328,52,53,59],[1364,59,61,66],[1398,59,61,67],[1421,55,55,62],
  [1442,40,40,47],[1456,23,21,26],[1463,8,8,11]
]
const pelvis=[
  [775,171,102,112],[814,174,109,123],[868,180,116,131],
  [909,178,115,126],[936,172,114,124],[970,166,112,119],[997,161,109,114],[1024,153,105,110]
]
const armRows=[
  [904,951,995,1042,1087,1110,1141,1170,1217,1258,1297,1326,1360,1395,1422,1442,1456],
  [963,1040,1110,1168,1249,1311,1370,1415,1444],
  [962,1044,1110,1227,1358,1423]
]
const legRows=[
  [172,210,252,298,332,377,425,465,491,511,532,556,595,641,699,745,775,794,813,836,862,899,938,966],
  [197,283,368,462,503,545,622,707,783,818,868,926],
  [273,363,489,545,703,794,851,909]
]
function section(rows,y){
  let k=1
  while(k<rows.length-1&&y>rows[k][0])k++
  const [start,w,z,d]=rows[k-1],[end,a,b,c]=rows[k]
  const t=limit((y-start)/(end-start))
  return [mix(w,a,t),mix(z,b,t),mix(d,c,t)]
}
const radial=t=>.5-.5*Math.cos(Math.PI*t)
const fade=(y,a,b)=>limit((y-a)/(b-a))
const smooth=t=>t*t*(3-2*t)
const face=back=>back?-1:1
const jeans=new Set(['jeans','skinnyJeans','rippedJeans','denimHotpants','dungarees'])
const stretch=new Set(['leggings','tightPants','danceTrousers','briefs','stockings','thighHighs','whiteStockings','boxers',
  'gymShorts','trunks','swimShorts','bunnyLeotard','mankini','catLeotard','rescueSwimsuit'])

// Follow the front and back from the armpit to the top of the shoulder.
// Cloth starts one row higher (eight edges) than skin (nine). The last loop
// must coincide with that path, including its joint weights and normals.
function armhole({grid,ys},s,skin=true){
  const r=ys.indexOf(skin?1322:1353),end=ys.indexOf(1449)
  if(r<0||end-r!==(skin?5:4))throw Error('Shoulder stations missing')
  return grid.map(rows=>{
    const k=s>0?rows[r].length-1:0
    const seam=[rows[r][k],rows[r][k-s]]
    for(let i=r;i<=end;i++)seam.push(rows[i][k-2*s])
    return [...seam,rows[end][k-s],rows[end][k]]
  })
}

// Two passes of midpoint smoothing. Keep the original neighbours as we
// walk along an armhole or up one column of the sleeve, fixing both ends.
function soften(points,rows,start,col,t){
  for(let pass=0;pass<2;pass++){
    const first=points[col==null?rows[start]:rows[start][col]]
    let x=first.x,y=first.y,z=first.z
    for(let i=start+1;i<rows.length-1;i++){
      const at=points[col==null?rows[i]:rows[i][col]]
      const next=points[col==null?rows[i+1]:rows[i+1][col]]
      const a=at.x,d=at.y,h=at.z
      at.set(mix(a,(x+next.x)*.5,t),mix(d,(y+next.y)*.5,t),mix(h,(z+next.z)*.5,t))
      x=a;y=d;z=h
    }
  }
}

// The clothed shoulder has a round seam above the armpit. Ease the
// concealed clavicle inside that seam, fading back to skin toward
// the neckline. Keep the uncut backing on a missing or torn sleeve.
function easeShoulder(b,s){
  const {grid,ys}=b.base
  const start=ys.findIndex(y=>y>=1342),end=ys.indexOf(1449)
  if(start<0)return
  for(const rows of grid)for(let r=start;r<=end;r++){
    const margin=12*fade(ys[r],1322,1384)
    for(let k=0;k<4;k++){
      const i=rows[r].at(s===1?-k-1:k)
      b.points[i].addScaledVector(b.normals[i],-margin*(k===3?.48:1))
    }
  }
}

function deltoid(b,j,s,i,base,rim,y,u,back,cloth){
  const a=b.points[base],d=b.points[rim],p=b.points[i]
  const t=(y-1297)/166,h=1-t
  const side=fade(u,.16,1),crest=Math.sin(Math.PI*u)
  const bulge=(1+.32*b.person.physique.strong+.2*b.person.physique.fat)
  const height=d.y-a.y
  const q=3*h*h*t,w=3*t*t*h
  const x=s*(side*7-9)*bulge
  const z=face(back)*crest*bulge
  const rawX=p.x,rawY=p.y,rawZ=p.z
  p.lerpVectors(a,d,t*t*(3-2*t))
  p.x+=q*x+w*s*(cloth?10+side*68:3+side*69)*Math.sqrt(bulge)
  p.y+=height*(.53*q-.082*w)
  p.z+=z*(cloth?q*29+w*52:q*5+w*11)
  const blend=smooth(fade(t,.07,.78+.20*u))
  p.set(mix(rawX,p.x,blend),mix(rawY,p.y,blend),mix(rawZ,p.z,blend))
  const joint=t===1?b.rig.slice(4*rim,4*rim+4):
    b.bone(j,'Spine',smooth(fade(t,.015+.14*u,.86+.12*u)))
  for(let k=0;k<4;k++)b.rig[4*i+k]=joint[k]
}

function relaxShoulder({points},rows,ys){
  // Relax the bend in the longitudinal loops without touching the two
  // matched boundaries. Recompute the panel normals after this pass.
  const start=ys.indexOf(1297)-1
  for(let col=0;col<rows[0].length;col++)soften(points,rows,start,col,.54)
}

export function armPanels(b,g,j,s,skin,hem,covered,ease,hole){
  const p=b.person.physique
  const top=covered?Math.min(1463,1460-546*covered):1463
  if(hem>=top)return
  const setIn=!skin&&!covered&&b.sleeveTop===g.id&&b.sleeveSides?.includes(s)
  const rows=[hem]
  const fitted=hem===b.glove?.hem
  if(!skin&&b.close&&hem+20<top){
    rows.push(hem+7)
    if(!fitted)rows.push(hem+15)
  }
  rows.push(...armRows[b.lod].filter(y=>y>hem+(skin?5:20)&&y<top-7&&(!setIn||y!==1442)),top)
  const seed=b.offset*6.28+s*.9,T=hole&&/Shoulder/.test(g.zone)?1368:1110
  const skip=hole?(a,d,u,back)=>{
    const y=(a+d)*.5
    return !back&&muscle((u-.47)+(y-T)*.0015,.195)*muscle(y-T,75)>.16
  }:null
  const c=g.id==='varsityJacket'?0xeee8d6:g.color
  const seam=setIn?armhole(b.outer,s,false):skin&&!covered&&b.armholes?.includes(s)?armhole(b.base,s):null
  if(setIn){
    if(b.base)easeShoulder(b,s)
    for(const side of seam)soften(b.points,side,0,null,.68)
  }
  const base=seam?[[],[]]:null
  const n=seam?seam[0].length-1:b.count(8,5,3)
  const profile=rows.map(y=>section(shoulder,y))
  const stiff=skin?0:limit((ease+1)/28)
  const definition=1+.65*p.strong-.59*p.fat
  const grid=panels(b,rows,n,(y,u,back,r,k)=>{
    const a=u*Math.PI,side=-Math.cos(a),out=Math.sin(a)
    const [width,front,rear]=profile[r]
    const cap=muscle(y-1376,98)
    const peak=muscle(y-1243,98)
    const elbow=muscle(y-1110,99)
    const forearm=muscle(y-1024,110)
    const tendons=definition*(1-stiff)*(
      (back?3:5)*peak*muscle(side+.11,.55)+4*forearm*muscle(side-.36,.44)+
      4*cap*muscle(side-.28,.54)-3*elbow*muscle(side+.15,.67))
    const roll=skin?0:Math.max(4,8+ease)*fade(y,1464,1431)
    const cuff=!skin&&b.close&&r<3
    const crease=skin||!b.close?0:(1.3+stiff*2.1)*Math.sin(y*.136+side*3+seed+back*out)*
      (elbow+.31+muscle(y-hem-57,60))+(cuff?(r===1?1:3):0)
    const radius=width+roll+crease
    const depth=(back?rear:front)+roll+crease+tendons
    const centre=y>=1110?195+93*fade(y,1405,1110):288+74*fade(y,1110,860)
    const z=y>=1110?-30*fade(y,1405,1110):-30+50*fade(y,1110,860)
    const inward=(skin?35:41)*fade(y,1334,1463)**2
    const x=s*(centre+side*radius+3*forearm-inward)
    const shade=(cuff&&r===0?.65:1)*(1-.29*cap*muscle(side+1,.92)-.13*elbow*(back?0:1)+
      .05*peak-.08*muscle(y-1300,35)*muscle(side-.26,.51))
    const i=b.add(j,c,x,y,z+face(back)*out*depth,shade)
    if(seam&&y===1297)base[back][k]=i
    if(seam&&y>1297)deltoid(b,j,s,i,base[back][k],seam[back][k],y,u,back,setIn)
    if(skin)b.skinPrint(i,s*(155+u*168),y,back,radial(u))
    else{
      const cut=setIn?fade(y,1220,1463):0
      const tx=.13*u+.87*radial(u)
      printPanel(b,i,'sleeve',mix(tx,.08+.78*u,cut),((1463-y)+cut*(48+94*(1-u)))/610)
    }
    return i
  },{orientation:s,skip,relax:seam?relaxShoulder:null,cap:(seam?0:2)|(fitted?0:1)})
  if(seam){
    for(let face=0;face<2;face++)for(let k=0;k<=n;k++){
      const i=grid[face].at(-1)[k],d=seam[face][k]
      const normal=b.normals[i],torso=b.normals[d]
      if(normal.dot(torso)<-.9)normal.copy(torso)
      else normal.add(torso).normalize()
      torso.copy(normal)
    }
    return grid
  }
  // The cap of the deltoid meets the clavicle beneath the armhole.
  // Blend its inward normals into the slope of the shoulder, leaving
  // the hard edge at the underarm intact.
  if(b.close&&top>1350)for(let face=0;face<2;face++){
    for(let r=rows.length-1;r>0&&rows[r]>1330;r--){
      for(let k=0;k<n;k++){
        const t=fade(rows[r],1330,1429)*fade(k/n,.72,.28)
        const normal=b.normals[grid[face][r][k]]
        normal.x=mix(normal.x,.41*s,t)
        normal.y=mix(normal.y,.55,t)
        normal.z=mix(normal.z,(face?-1:1)*.79*Math.sin(Math.PI*k/n),t)
        normal.normalize()
      }
    }
  }
  return grid
}

export function bareWidth(y){
  return section(shin,y)[0]
}
export function legPanels(b,g,j,s,skin,hem,top,sock,easeAt,hole){
  const n=b.count(8,5,3)
  const p=b.person.physique
  const seam=b.cuff?.item===g
  const baseRows=[hem]
  if(skin&&b.bareAnkle&&b.close)baseRows.push(62,80,101,128)
  if(!skin&&b.close&&hem+17<top)baseRows.push(hem+7,hem+14)
  baseRows.push(...legRows[b.lod].filter(y=>y>hem+20&&y<top-6),top)
  const string=skin&&b.stringBottom
  const rows=string?underwearRows(baseRows,false):baseRows
  const denim=jeans.has(g.id),fitted=stretch.has(g.id)||sock
  const seed=b.offset*6.28+s*.77
  const skip=hole?(a,d,u,back)=>{
    const y=(a+d)*.5,dx=u-.49+(y-516)*.001
    return !back&&(dx/.29)**2+((y-516)/39)**2<1+.25*Math.sin(y*1.2+u*2)
  }:null
  const split=top>794&&!sock
  const wrinkled=!skin&&!fitted&&b.close
  const muscleTone=(1+.87*p.strong-.67*p.fat)*(fitted||skin?1:.64)
  const edgeDye=tint(g.color,.91)
  // Compute the fit once per horizontal section. All the points along
  // that section, including the far side of the leg, use the same ease.
  const profile=rows.map(y=>{
    const [bare,front,rear]=section(shin,y)
    const width=easeAt(y,bare)
    return {width,front,rear,ease:width-bare,seat:split&&y>689?section(pelvis,y):null}
  })
  const grid=panels(b,rows,n,(y,u,back,r,k)=>{
    const angle=Math.PI*u,side=-Math.cos(angle),out=Math.sin(angle)
    const {width,front,rear,ease}=profile[r]
    const compress=muscle(y-498,98),ankle=muscle(y-hem-58,99)
    const draw=muscle(y-737,137)
    const cuff=b.close&&r<3
    const rearFold=back*out
    const wave=Math.sin(y*.123+side*2.73+seed+rearFold*1.3)
    const fold=wrinkled?Math.min(ease*.3,4)*(wave*(compress*(.65+.62*rearFold)+.98*ankle+.43*draw)+
      .34*Math.cos(u*17+seed+y*.008))+(cuff&&r!==1?2:0):0
    const calf=muscle(y-361,113),thigh=muscle(y-689,121)
    const head=muscle(y-568,80)*muscle(side+.47,.37)
    const detail=back?5.5*calf*muscle(side+.31,.51)+3.4*thigh:
      5*head+4.4*thigh*muscle(side-.39,.56)+5*muscle(y-512,31)*muscle(side,.59)
    const depth=(back?rear:front)+ease+fold+detail*muscleTone
    const base=y>=517?98-4*fade(y,517,938):98+fade(y,517,94)
    const axis=16*limit(1-Math.abs(y-517)/421)
    const x=s*(base+side*(width+fold)+3.6*thigh-3*calf)
    const z=axis+out*depth*face(back)
    let shade=1-.093*calf*Math.max(0,-side)-.17*muscle(y-802,104)*muscle(u,.34)
    if(!skin&&cuff&&r===0)shade*=.72
    const edge=!skin&&top-y<24&&!sock
    const i=b.add(j,edge?edgeDye:g.color,x,y,z,shade)
    if(skin&&b.bareAnkle&&y<114){
      // Without boot cuffs, tuck the last ring into the moving heel.
      const ankle=b.fit(s>0?'LeftFoot':'RightFoot',s*(99+27*side),y,-11+out*31*face(back))
      b.points[i].lerp(ankle,1-smooth(fade(y,42,114)))
    }
    if(split&&y>689){
      // Turn the closed thigh into half a pelvic loop. The two halves
      // share the centre line and hip weight once above the crotch.
      const [w,f,d]=profile[r].seat
      const half=u*Math.PI*.5
      const easeSeat=skin?-11:Math.max(-3.3,Math.min(ease-9,9))
      const add=mix(easeSeat,string?2:skin?-11:b.waistband?5:0,smooth(fade(y,914,986)))
      const bulge=muscle(y-839,86)
      const seam=muscle(u,.22)
      const crease=wrinkled?Math.min(3.3,ease*.28)*Math.sin(y*.129+u*7+seed)*muscle(y-815,91):0
      const q=fade(y,788,857)
      const breadth=w+add+crease
      const hx=s*breadth*Math.sin(half)
      const hz=(back?-d:f)+face(back)*(add+crease)
      const seat=hz*Math.cos(half)*(1-(1-smooth(q))*seam)+(back?18:0)*bulge*seam*(string?smooth(q):1)
      const a=b.fit('Hips',hx,y,seat)
      const weight=smooth(fade(y,696,788+68*u))
      const height=mix(b.points[i].y,a.y,smooth(fade(y,696,821)))
      b.points[i].lerp(a,weight).y=height
      if(y>763){
        const carry=smooth(fade(y,763,788+128*u))
        const joint=y>947?b.skin('Spine02',hx,y,seat):b.bone(j,'Hips',carry)
        for(let k=0;k<4;k++)b.rig[4*i+k]=joint[k]
      }
    }
    if(string&&y===997&&b.base.ys[0]===997){
      // Share the waist loop with the abdomen, including the blend on the spine.
      const waist=b.base.grid[back][0][n+s*k]
      b.points[i].copy(b.points[waist])
      for(let a=0;a<4;a++)b.rig[i*4+a]=b.rig[waist*4+a]
    }
    if(skin)b.skinPrint(i,s*(9+u*236),y,2+back,radial(u))
    else if(g.id==='denimHotpants'&&!back){
      const t=(top-y)/Math.max(1,top-hem)
      printPanel(b,i,'cutoff',.5+s*.5*mix(u,radial(u),fade(t,.4,1)),t)
    }else if(!fitted||g.id==='tightPants'){
      const t=(top-y)/Math.max(top-hem,814)
      const tx=mix(radial(u),u,fade(y,715,846))
      if(g.id==='tightPants')printPanel(b,i,'denim',.86-.71*tx,.19+.73*t)
      else if(g.id==='workPants')printPanel(b,i,'denim',.06+.44*(back?2-tx:tx),.32+.623*t)
      else if(denim)printPanel(b,i,back?'pocket':'denim',1-tx,t)
      else printPanel(b,i,back?'pocket':'denim',.06+.88*tx,.32+.623*t)
    }
    return i
  },{orientation:s,skip,inseam:split,cap:seam?0:split?1:3})
  if(seam){
    // Walk the sewn edge once, starting at the instep and turning
    // towards +x like the horizontal rings of the boot shaft.
    const loop=grid[0][0].concat(grid[1][0].slice(1,-1).reverse())
    b.cuff.rim=loop.map((_,k)=>loop[(Math.floor(n/2)+s*k+2*n)%(2*n)])
  }
  if(string&&top===997&&b.base.ys[0]===997)for(let back=0;back<2;back++){
    const waist=b.base.grid[back][0],rim=grid[back].at(-1)
    for(let k=0;k<=n;k++){
      const thigh=b.normals[rim[k]],body=b.normals[waist[n+s*k]]
      body.copy(thigh.add(body).normalize())
    }
  }
  return grid
}
