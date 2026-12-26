import {bodice} from './bodice.js'
import {sewnBell} from './costume-bells.js'
import {binding,sew} from './stitch.js'
import {onChest} from './panels.js'
import {printPanel} from './fabric.js'
import {limit,tint} from './tailor.js'

// All dimensions follow Tailor's millimetre bind frame. Pieces are selected
// by garment ID. No recipe needs to know the actor, slot order or preset ID.
const chest='Spine02',hip='Hips',sides=[-1,1]
const white=0xfff5e5,ink=0x201d29,gold=0xeab948,red=0xc92234,mint=0x9df7b7
const joint=(s,part)=>(s===1?'Left':'Right')+part
const wear=g=>Math.max(g.condition.torn||0,g.condition.deteriorated||0,g.condition.burned||0)

// Ease, lower edge, top edge, and construction. Open panels use a
// skipped arc on a tailored shell instead of painting a neckline onto it.
export const stageCuts={
  bunnyLeotard:[2,963,1337,'satin'],devilLeotard:[5,955,1364,'flame'],
  catLeotard:[3,947,1382,'zip'],rescueSwimsuit:[2,961,1353,'rescue'],
  orbitSuit:[7,945,1401,'foil'],mankini:[2,1205,1348,'sling'],
  furBikiniTop:[8,1187,1345,'fur'],scaleBikiniTop:[3,1183,1365,'scales'],
  patrolCrop:[8,1147,1454,'badge'],ranchCrop:[6,1125,1454,'knot'],
  pirateCorset:[4,948,1337,'lace'],openVest:[19,981,1450,'vest'],
  openTurnout:[31,896,1453,'turnout'],nurseMini:[11,950,1454,'clinic'],
  shortHabit:[13,922,1454,'habit'],angelMini:[6,941,1372,'angel'],
  velvetMini:[7,961,1377,'velvet'],harlequinDress:[5,942,1402,'diamond']
}
export const stageBottoms={
  bunnyLeotard:[809,-2,86],devilLeotard:[797,0,88],catLeotard:[794,-1,85],
  rescueSwimsuit:[805,-3,84],orbitSuit:[789,3,88],mankini:[813,-4,84],
  furBikiniBottom:[779,4,95],scaleBikiniBottom:[796,0,88],
  patrolShorts:[733,2,94],turnoutShorts:[716,8,96],denimHotpants:[747,0,91],
  danceTrousers:[122,-5,53,'crease'],
  thighHighs:[770,-5,45],whiteStockings:[735,-4,44],fishnets:[764,-6,45]
}
export const stageSkirts={
  nurseMini:[637,257,'piped'],shortHabit:[611,266,'pleat'],angelMini:[638,337,'feather'],
  velvetMini:[628,298,'fur'],harlequinDress:[686,322,'points'],
  buccaneerSkirt:[668,299,'tattered'],gladiatorKilt:[647,249,'strips']
}
export const stageShoes={
  thighBoots:[757,67,219,26],furBoots:[427,82,211,23],
  pointedShoes:[181,60,221,18],orbitPlatforms:[277,78,233,79]
}
// Flat straps connect to the actual upper rim. Sample both sides so
// their depth follows the chest instead of drawing a rigid cord through it.
function strap(b,c,s,width){
  const [front,rear]=b.outer.grid
  const anchor=rows=>{
    const top=rows.at(-1),m=top.length-1
    return top[Math.round(m*(.5+.211*s))]
  }
  const a=b.points[anchor(front)],d=b.points[anchor(rear)]
  const row=(y,x,z,w)=>[-1,1].map(k=>b.add(chest,c,s*x+k*w,y,z))
  const end=(p,r)=>[-1,1].map(k=>{
    const i=b.add(chest,c,107*s+k*width,1313,0)
    b.points[i].copy(p)
    b.points[i].x+=k*width
    b.points[i].z+=4*r
    b.points[i].y-=5
    return i
  })
  const bands=[end(a,1),row(1398,107,83,width),row(1434,104,51,width),
    row(1459,91,-5,width-2),row(1432,108,-69,width),row(1398,109,-101,width),end(d,-1)]
  for(let r=0;r<bands.length;r++){
    const theta=Math.PI*r/(bands.length-1)
    for(const k of bands[r])b.normals[k].set(s*.26,Math.sin(theta),Math.cos(theta)).normalize()
    if(r)b.join(bands[r-1],bands[r],true)
  }
}
function tuft(b,j,c,x,y,z,w,d,count,size){
  if(b.far)return
  for(let k=0;k<count;k++){
    const a=2*Math.PI*k/count
    b.ball(j,tint(c,k%2?.93:1.03),x+w*Math.sin(a),y+4*Math.sin(5*a),z+d*Math.cos(a),size,size*.9,size,6)
  }
}
function diamond(b,j,c,x,y,z,w,h){
  b.patch(j,c,[[x-w,y,z],[x,y-h,z+3],[x+w,y,z],[x,y+h,z+3]])
}
function cross(b,grid,u,y){
  sew(b,grid,red,[[y-41,u-.02,u+.02,6],[y+41,u-.02,u+.02,6]])
  sew(b,grid,red,[[y-11,u-.072,u+.072,7],[y+11,u-.072,u+.072,7]])
}

export function stageTorso(b,g){
  const c=g.color,[extra,bottom,top,kind]=stageCuts[g.id],ease=extra+(g.fit-1)*33
  const dark=tint(c,.58),bright=tint(c,1.35),open=kind==='vest'||kind==='turnout'
  const hole=wear(g)>.53||g.condition.punctured>.56
  const rim=top<1430&&kind!=='rescue'?top:0
  const surface=b.outer=bodice(b,g,bottom,ease,'wing',false,hole&&!open,
    {rim,fitted:!open,open})
  const {grid}=surface
  // A low cut compresses the same longitudinal courses. Resolve trims
  // into those coordinates to keep buckles and piping in their places.
  const yAt=y=>rim?bottom+(y-bottom)*(1466-bottom)/(rim-bottom):y
  const band=(color,y,h)=>binding(b,grid,color,yAt(y),yAt(y+h)-yAt(y))
  const tab=(color,u,y,w,h,rise=5)=>sew(b,grid,color,
    [[yAt(y-h*.5),u-w*.5,u+w*.5,rise],[yAt(y+h*.5),u-w*.5,u+w*.5,rise]])
  const pin=(color,x,y,w,d=4)=>b.ball(chest,color,...onChest(b,x,y,d+3),w,w,d,6)
  if(g.condition.patched>.21)tab(dark,.74,1278,.088,58)
  if(open){
    // Opaque inner top, then open front with the contrast tape attached
    // to each half of the moving fabric.
    const inner={id:'thermal',color:ink,condition:{},quality:1,fit:1}
    b.start(inner)
    bodice(b,inner,1174,-3,'rib',false,false,{rim:1350,fitted:true})
    b.start(g)
    const gap=Math.round((grid[0][0].length-1)*.166)/(grid[0][0].length-1)
    for(const s of sides){
      const u=.5+s*gap,a=.5+s*.278
      tab(ink,u+s*.014,(bottom+1466)*.5,.034,1466-bottom)
      for(const rear of [0,1])sew(b,grid,white,[[bottom+126,a-.04,a+.04],[1360,a-.044,a+.044],[1466,a-.042,a+.042]],rear)
      if(kind==='turnout'){
        tab(c,a,1051,.117,116,11)
        tab(dark,a,1096,.135,32,14)
      }
      for(const y of kind==='turnout'?[969,1136]:[1035,1110]){
        const edge=s<0?0:1
        sew(b,grid,0xe5fc89,[[y,edge,u,7],[y+37,edge,u,7]])
        if(s<0)sew(b,grid,0xe5fc89,[[y,0,1],[y+37,0,1]],1)
      }
    }
    return
  }
  if(!b.far){
    band(dark,bottom,12)
    if(rim)band(kind==='velvet'?white:bright,top-13,13)
  }
  if(['badge','knot','clinic'].includes(kind)){
    if(kind==='badge'){
      tab(ink,.3,1309,.115,66)
      tab(gold,.3,1309,.096,54,6)
      tab(gold,.68,1307,.118,17)
    }else if(kind==='knot'){
      const [,,z]=onChest(b,0,bottom+3,9)
      b.ball(chest,c,0,bottom,z,29,20,15)
      for(const s of sides)b.patch(chest,c,[[0,bottom+7,z+8],[s*41,bottom-72,z+13],[s*60,bottom-22,z]])
    }else{
      band(red,1006,32)
      cross(b,grid,.675,1301)
    }
    return
  }
  if(kind==='habit'){
    for(const q of [0,1])sew(b,grid,white,[[1343,.38,.62],[1410,.19,.81],[1466,.06,.94]],q)
    band(white,989,31)
    for(const s of sides)b.tube(chest,white,[[0,997,128],[s*29,961,147],[s*45,848,173]],7)
  }
  if(kind==='velvet'){
    tuft(b,chest,white,0,1371,0,182,113,18,28)
    band(ink,990,64)
    tab(gold,.5,1021,.181,57,9)
    tab(ink,.5,1021,.126,36,12)
    for(const y of [1130,1211,1289])pin(white,0,y,19,15)
  }
  if(kind==='sling'){
    for(const s of sides){
      const path=[[s*29,962,129],[s*46,1094,116],[s*81,1229,139],[s*108,1340,136],
        [s*96,1424,83],[s*71,1470,-13],[s*53,1442,-82],[0,1350,-126],[0,1144,-114],[0,951,-127]]
      b.tube(chest,c,path,23,8)
      b.tube(chest,bright,path.map(([x,y,z])=>[x+s*15,y,z+Math.sign(z)*19]),3)
    }
    return
  }
  if(rim&&kind!=='velvet')for(const s of sides)
    strap(b,kind==='angel'?gold:kind==='diamond'&&s<0?ink:c,s,kind==='lace'?12:16)
  if(kind==='fur'){
    tuft(b,chest,0xe6c398,0,1331,0,181,132,16,31)
    pin(gold,0,1247,32,14)
    band(0x68492f,1189,23)
  }
  if(kind==='scales'){
    for(let i=-3;i<=3;i++){
      const u=.5+.113*i
      sew(b,grid,i%2?0xbcde5b:0x83bb52,[[yAt(bottom),u-.007,u+.007],[yAt(1235),u-.061,u+.061]])
    }
    for(const s of sides)pin(0xceea76,s*76,1284,16)
  }
  if(kind==='satin'||kind==='lace'){
    for(let i=0;i<(b.far?3:6);i++){
      const y=1281-i*49
      if(kind==='satin')pin(white,0,y,7)
      else for(const s of sides){
        const u=.5+s*.079,v=1-u
        sew(b,grid,gold,[[yAt(y-46),u-.01,u+.01,7],[yAt(y),v-.01,v+.01,7]])
      }
    }
    if(kind==='lace')band(ink,969,44)
  }
  if(kind==='flame')for(const s of sides)
    sew(b,grid,ink,[[yAt(1243),.5+s*.063,.5+s*.076],[yAt(1329),.5+s*.028,.5+s*.316],[1466,.5+s*.012,.5+s*.291]])
  if(kind==='zip'){
    tab(0xa1adb7,.5,1163,.011,406)
    pin(gold,0,1343,11)
  }
  if(kind==='rescue'){
    cross(b,grid,.635,1291)
    for(const s of sides)sew(b,grid,white,[[1053,.5+s*.024,.5+s*.096],[1193,.5+s*.373,.5+s*.431]])
  }
  if(kind==='foil'||kind==='angel'){
    const trim=kind==='foil'?mint:gold
    for(const s of sides)sew(b,grid,trim,[[yAt(1231),.5,.5+s*.053],[yAt(1346),.5+s*.27,.5+s*.323]])
    pin(trim,0,1248,23,10)
    band(trim,989,32)
    if(kind==='foil'){
      b.loft(chest,dark,[[1390,187,120],[1434,141,98],[1489,83,80]],16,.8)
      for(const s of sides)b.ball(joint(s,'Arm'),c,s*197,1398,-9,103,82,107)
    }
  }
  if(kind==='diamond'){
    for(let i=0;i<7;i++)for(let k=-2;k<=2;k++){
      if((k+i)%2)continue
      const u=.5+k*.103,y=1050+48*i
      sew(b,grid,i%2?gold:ink,[[yAt(y-45),u-.005,u+.005],[yAt(y),u-.091,u+.091],[yAt(y+45),u-.005,u+.005]])
    }
    band(ink,958,42)
  }
}

// Keep the waist on the pelvis and match the top seam to the bodice.
// A flared skirt has room for the thigh to move inside it. Its leading
// edge rises with the knee while the train has much less lift.
function flare(b,p,y){
  if(y>=947)return b.skin(hip,p.x,y,p.z)
  const side=limit(Math.abs(p.x)/(205*b.breadth))
  const front=limit(.74+(p.z-b.anchor.Hips.z)/164)
  const upper=805+66*side+70*front
  const t=limit((upper-y)/(upper-683-136*front))
  if(front>.99&&y<819)return b.bone('LeftUpLeg','RightUpLeg',side<.01?.5:p.x<0?1:0)
  const lift=t*t*(3-2*t)*(.165+.835*front)*limit(side*2.4)
  return b.bone(hip,joint(p.x>=0?1:-1,'UpLeg'),lift)
}

function drape(b,start,strength,fitted){
  for(let i=start;i<b.points.length;i++){
    const p=b.points[i],y=p.y*990/b.anchor.Hips.y
    const f=limit((964-y)/217)*strength
    b.uv[i*2]=limit(((fitted?911:985)-y)/330)*strength
    const centre=Math.abs(p.x)<.045*b.width
    const weights=fitted?flare(b,p,y):
      centre&&y<846?b.bone('LeftUpLeg','RightUpLeg',.5):
      b.bone(hip,joint(p.x>=0?1:-1,'UpLeg'),centre?f*.5:f)
    for(let k=0;k<4;k++)b.rig[i*4+k]=weights[k]
  }
}

// Split the cloth at each colour change. A raised patch cuts through
// the fold when the knee rises, so the two colours share the seam.
function harlequin(b,edge,split,base){
  const n=edge[0].length
  for(let k=0;k<n;k+=2){
    const torn=split&&k===4
    const c=torn?base:k%4?ink:gold
    const pin=(row,s,t,col)=>{
      const i=row[k],j=row[(k+s+n)%n]
      const normal=b.normals[i].clone().lerp(b.normals[j],t).normalize()
      const point=b.points[i].clone().lerp(b.points[j],t)
      const rig=b.rig,wi=4*i,wj=4*j
      const fromHip=rig[wi]===b.joints.Hips,toHip=rig[wj]===b.joints.Hips
      // The centre fold spans two thighs. At its outer edge the
      // advancing leg takes all of the weight from the opposite leg.
      const anchor=fromHip&&!toHip?wi:wj
      const weight=rig.slice(anchor,anchor+4)
      const f=fromHip||!toHip?rig[wi+2]:1,h=toHip||!fromHip?rig[wj+2]:1
      weight[2]=f*(1-t)+h*t
      const flex=b.uv[2*i]*(1-t)+b.uv[2*j]*t
      const p=b.pin(point,weight,0,1,flex,b.offset)
      b.normals[p].copy(normal)
      b.paint(col,s?.79:1.05)
      return p
    }
    const left=(k+n-1)%n,right=k+1
    const tip=pin(edge[0],0,0,c)
    let last,l=[edge[0][left],edge[0][k]],h=[edge[0][k],edge[0][right]]
    for(let r=1;r<4;r++){
      const t=.32+.095*r,course=edge[r]
      const row=[-1,0,1].map(s=>pin(course,s,t,c))
      const a=[course[left],pin(course,-1,t,base)],d=[pin(course,1,t,base),course[right]]
      const tear=split&&r===1?Math.ceil(.69*n):-1
      if(tear!==left)b.join(l,a,true)
      if(tear!==k)b.join(h,d,true)
      if(last)b.join(last,row,true)
      else{
        if(tear!==left)b.fan([tip,row[0],row[1]])
        if(tear!==k)b.fan([tip,row[1],row[2]])
      }
      last=row;l=a;h=d
    }
    b.fan([edge[4][k],edge[4][left],...l,edge[3][k]])
    b.fan([edge[4][k],edge[3][k],...h,edge[4][right]])
    if(!torn)sewnBell(b,tip,13,k*2*Math.PI/n)
  }
}
export function stageSkirt(b,g){
  const [end,w,kind]=stageSkirts[g.id],c=g.color,d=w*.81,trim=tint(c,.63)
  const hem=998-(998-end)*Math.max(.82,g.length),start=b.points.length
  const ragged=kind==='tattered',strip=kind==='strips',points=kind==='points'
  const fitted=points||kind==='feather'
  const split=wear(g)>.61
  const rows=[[hem,w,d],[hem+42,w-5,d-4],fitted?[819,244,203]:[819,229,187],[962,193,145],[1017,181,134]]
  const inset=points&&!b.far
  const edge=b.loft(hip,c,rows,
    24,.86,0,(r,k,n)=>inset||strip&&r<=2&&k%3===1||split&&r===1&&k===Math.ceil(.69*n))
  const shape=(row,f)=>row.forEach((index,k)=>{
    const p=b.points[index]
    const notch=k%2===1
    if(!strip&&!points&&!ragged)printPanel(b,index,'pleats',.5+.489*Math.sin(k*2*Math.PI/row.length),f)
    if(notch){
      p.x*=1-.09*f
      p.z*=1-.08*f
    }
    if(points)p.y-=f*(notch?31:109)*b.scale
    if(kind==='feather')p.y-=f*(notch?9:54)*b.scale
    if(fitted&&p.z>b.anchor.Hips.z){
      if(row.length===24&&(k===1||k===23))p.x*=1-.63*limit(f*2)
      p.z+=45*f*limit(1-Math.abs(p.x)/(205*b.breadth))
    }
    if(ragged)p.y+=f*62*Math.sin(k*1.93)*b.scale
  })
  edge.forEach((row,r)=>shape(row,1-r/4))
  if(!b.far){
    const colour=kind==='piped'?red:kind==='pleat'||kind==='fur'?white:kind==='feather'?gold:trim
    if(!strip&&!points){
      b.loft(hip,colour,[[hem,w+5,d+5],[hem+(kind==='fur'?51:19),w+3,d+3]],24,.86,0)
        .forEach((row,k)=>shape(row,1-k*.15))
    }
    if(kind==='fur')tuft(b,hip,white,0,hem+21,0,w,d,22,43)
    if(kind==='piped'){
      for(const s of sides)b.box(hip,white,s*96,836,180,107,92,15,0,s*.23)
      for(let k=0;k<4;k++)b.ball(hip,red,0,905-k*72,176+13*k,8,8,6,6)
    }
    if(strip){
      const n=16
      for(let k=0;k<n;k++){
        const a=k*2*Math.PI/n,x=Math.sin(a),z=Math.cos(a)
        if(split&&k===2)continue
        const p=(r,y,offset)=>[x*r+z*offset,y,z*r*.84-x*offset]
        const col=tint(c,.78+.27*(k%2)),low=hem-35
        b.patch(hip,col,[p(209,959,-35),p(209,959,35),p(w+11,hem+22,37),p(w+23,low,0),p(w+11,hem+22,-37)])
        b.ball(hip,gold,...p(w+21,hem+31,0),13,14,13,6)
      }
    }
    if(strip||ragged){
      b.loft(hip,strip?trim:ink,[[922,215,168],[1017,199,153]],16,.78,0)
      b.box(hip,gold,0,964,177,92,67,13)
      b.box(hip,trim,0,964,188,67,44,11)
    }
  }
  drape(b,start,strip?.73:.86,fitted)
  if(inset)harlequin(b,edge,split,c)
}
export function stageWaist(b,g){
  if(b.far)return
  const {id,color:c}=g
  if(id==='furBikiniBottom')tuft(b,hip,0xe4bc86,0,986,0,174,126,17,35)
  if(['devilLeotard','catLeotard','orbitSuit','rescueSwimsuit'].includes(id)){
    const rim=id==='orbitSuit'?mint:id==='rescueSwimsuit'?white:ink
    for(const s of sides)b.tube(hip,rim,[[s*24,876,122],[s*92,928,118],[s*161,970,72]],8)
  }
}
function legBand(b,j,c,s,y,r,h){
  const row=(v,w)=>[v,w,w*1.21,s*98,16*limit(1-Math.abs(v-517)/421)]
  b.loft(j,c,[row(y,r),row(y+h,r+1)],12,.85,0)
}
export function stageLegTrim(b,g,s,y,w){
  const j=joint(s,'UpLeg'),id=g.id,c=g.color,x=s*98
  if(id==='thighHighs'||id==='whiteStockings'){
    legBand(b,j,id==='thighHighs'?ink:white,s,y-42,w(y)+6,45)
    legBand(b,j,id==='thighHighs'?0xb98773:0xd5c7b7,s,y-25,w(y)+8,6)
    if(id==='thighHighs')for(const d of sides)b.ball(j,red,x+s*46+d*16,y-21,106,21,13,11,7)
  }
  if(id==='denimHotpants'){
    legBand(b,j,tint(c,1.3),s,y,w(y)+4,37)
    for(let k=0;k<4;k++)b.tube(j,0xe6c9a8,[[x-45+k*29,y,106],[x-42+k*29,y-13-k*5,109]],3,4)
  }
  if(id==='patrolShorts'||id==='danceTrousers'){
    const path=[y,...[247,433,535,680,796,843].filter(h=>h>y+20),893]
    b.tube(j,id==='patrolShorts'?gold:tint(c,1.8),path.map(v=>[s*(101+w(v)),v,10]),7)
  }
  if(id==='turnoutShorts')legBand(b,j,0xe6f572,s,y+17,w(y)+9,33)
  if(id==='furBikiniBottom')legBand(b,j,0xd9ae78,s,y,w(y)+9,23)
  if(id==='scaleBikiniBottom')for(let k=0;k<3;k++)diamond(b,j,0xace552,x+(k-1)*47,853,122,23,29)
}
export function fishnet(b,g,s){
  const j=joint(s,'UpLeg'),c=g.color
  legBand(b,j,c,s,724,88,53)
  legBand(b,j,c,s,96,52,24)
  const lines=b.count(8,5,3),steps=b.count(25,15,9)
  for(const d of sides)for(let i=0;i<lines;i++){
    const points=[]
    for(let k=0;k<=steps;k++){
      const f=k/steps,y=101+634*f,t=limit((y-67)/434)
      const r=y<500?46+21*t+10*Math.sin(t*Math.PI):66+21*limit((y-500)/286)
      const a=(i/lines+d*f*1.53)*2*Math.PI
      const power=v=>Math.sign(v)*Math.abs(v)**.87
      points.push([s*98+r*power(Math.sin(a)),y,16*limit(1-Math.abs(y-517)/421)+r*1.21*power(Math.cos(a))])
    }
    if(wear(g)>.53&&i===2)points.length=Math.floor(points.length*.64)
    b.tube(j,c,points,b.close?3.5:5,4)
  }
}
export function stageFoot(b,g,s){
  const {id,color:c}=g,j=joint(s,'Foot'),leg=joint(s,'UpLeg'),x=s*99
  const [h,w,l,t]=stageShoes[id],z=(l-78)*.5,d=l-z
  const orbit=id==='orbitPlatforms',fur=id==='furBoots',point=id==='pointedShoes'
  const sole=orbit?mint:point?gold:ink
  b.loft(j,sole,[[4,w,d,x,z],[t,w+3,d+1,x,z]],12,.69)
  b.loft(j,c,[[t,w,d,x,z],[t+47,w,d*.91,x,z+4],[t+72,w*.93,d*.68,x,z-18],[t+94,w*.84,76,x,8]],12,.76,3,
    g.condition.torn>.7?(r,k,n)=>r===2&&(k===0||k===n-1):null)
  if(point){
    b.tube(j,c,[[x,47,167],[x,56,239],[x,89,277],[x,141,266]],28)
    b.ball(j,gold,x,150,262,23,24,23,8)
    legBand(b,leg,ink,s,103,67,51)
    for(const q of sides)b.patch(j,gold,[[x+q*66,167,6],[x+q*91,188,61],[x+q*59,100,47]])
    return
  }
  if(fur){
    b.loft(leg,c,[[71,79,87,x],[149,89,104,x],[302,96,106,x,8],[h,111,114,x,14]],14,.8)
    tuft(b,leg,0xe9c697,x,h-11,14,93,98,10,41)
    for(const q of sides)b.tube(leg,0x573b25,[[x+q*68,157,84],[x,251,111],[x-q*67,347,99]],12)
  }else if(orbit){
    b.loft(leg,c,[[123,w-5,96,x],[208,w+5,97,x],[h,w,99,x]],12,.74)
    legBand(b,leg,mint,s,h-37,w+7,37)
    b.loft(j,ink,[[31,w+4,d+4,x,z],[55,w+5,d+4,x,z]],12,.7,0)
    diamond(b,leg,mint,x,211,103,36,31)
  }else{
    b.loft(leg,c,[[81,57,69,x],[144,59,72,x],[312,78,94,x,7],[470,72,86,x,14],
      [534,71,87,x,15],[620,82,101,x,13],[h,95,117,x,9]],14,.87)
    legBand(b,leg,tint(c,1.45),s,h-47,101,56)
    if(!b.far){
      b.tube(leg,tint(c,1.6),[[x+s*54,112,30],[x+s*73,302,38],[x+s*67,511,41],[x+s*91,732,37]],4)
      b.box(leg,gold,x+s*77,h-27,91,25,27,12,0,s*.47)
    }
  }
}
export const stageExtras={
  wristCuffs(b,g){
    for(const s of sides){
      if(g.side===(s===1?'right':'left'))continue
      const j=joint(s,'ForeArm')
      b.loft(j,g.color,[[846,46,53,s*366,24],[851,53,56,s*364,22],[917,49,52,s*345,10],[924,44,47,s*343,7]],10,.72)
      b.ball(j,ink,s*394,882,53,14,14,12,7)
    }
  },
  suspenders(b,g){
    const c=g.color
    for(const s of sides){
      b.tube(chest,c,[[s*82,973,132],[s*86,1121,126],[s*91,1284,142],[s*111,1388,139],
        [s*129,1442,69],[s*129,1444,-76],[s*102,1322,-163],[-s*91,997,-148]],18)
      b.box(chest,gold,s*82,1008,151,45,38,9)
      b.box(chest,ink,s*82,1008,157,29,19,7)
    }
  },
  arenaHarness(b,g){
    const c=g.color
    for(const s of sides){
      b.tube(chest,c,[[s*118,991,94],[s*111,1115,101],[0,1270,144],[-s*115,1399,111],
        [-s*141,1441,26],[-s*128,1387,-111],[s*99,987,-125]],31,8)
      b.ball(joint(s,'Arm'),gold,s*185,1428,38,56,34,69,7)
    }
    b.ball(chest,gold,0,1267,164,60,63,20)
    diamond(b,chest,red,0,1268,186,22,31)
  }
}
