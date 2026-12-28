import {Form,mix,ring,signed,v} from '../infected-form.js'
import {scale} from '../geo.js'
import {limit} from './tailor.js'
import {panelPoint} from './stitch.js'
import {printPanel} from './fabric.js'
import {overVest} from './load-vest.js'

const chest='Spine02',ink=0x272929,brass=0xba935c,steel=0xa7aeab,hide=0x72492e
const sides=[-1,1]

// Ride over the plate's padded shoulder tubes and the fasteners on
// its chest panel. Turn outside the three magazine pockets at the waist.
function overPlate(b,s,back,y,t,angle,turn,lift,c){
  const [w,,d]=b.armour
  if(y>=1353){
    const f=limit((y-1353)/96)
    const x=mix(back?117:112,back?122:135,f)+22*t
    const z=mix(d,back?85:75,f)+(34+lift)*(1-.54*f)
    return b.add(chest,c,s*x,mix(back?1318:1350,back?1457:1442,f)+(28+lift)*(.29+.68*f),back?-z:z)
  }
  if(y>=1180){
    const f=limit((1353-y)/173)
    const x=112+33*f*f+21*t
    return b.add(chest,c,s*x,y+f*30+t*4*f,d+36+lift+6*Math.sin(Math.PI*f))
  }
  const outside=Math.max(w+12,b.sleeveTop==='parka'?203:0)
  const f=limit((.5-angle)/.25)
  if(back)return b.add(chest,c,s*(outside+lift)*Math.sin(angle*Math.PI)**.57,y+t*turn,-d*Math.cos(angle*Math.PI))
  // The buckle turns into a narrow, flexible tail. Carry it over the
  // lower edge of the vest before letting it go round the rib cage.
  const bend=limit((1182-y)/93)
  const wrap=1-(1-bend)**1.6
  const x=mix(149,outside+lift,wrap)+17*t*(1-wrap)
  const z=f**.62*(d+34+lift)
  return b.add(chest,c,s*x,y+23*(1-bend)+t*turn,z)
}

// Both ends of the webbing disappear into the load. Between those
// attachments follow the jacket triangles, even along the inside edge
// of the strap. Rotate the webbing upright as it passes under the arm.
export function fittedHarness(b,c,w,at,top=1387){
  if(b.fittedStraps)return b.fittedStraps(b,c,w,at,top)
  const field=b.sleeveTop==='fieldJacket',coat=b.sleeveTop==='parka'
  const width=w/44,along=v(),across=v()
  for(const s of sides){
    const rows=[]
    const tape=(fn,col=c,metal=false)=>{
      const row=[-1,-.78,.78,1].map(t=>{
        const edge=Math.abs(t)===1
        const j=fn(t,edge)
        b.paint(col,edge?.63:1.12)
        if(metal)b.metal(j,.42)
        return j
      })
      if(rows.length)b.join(rows.at(-1),row,true)
      rows.push(row)
      return row
    }
    const fit=(back,y,u,span,h,col=c,turn=0)=>{
      const shell=b.outer?.ys?.[0]<y?b.outer:b.base
      const grid=shell?.grid
      return tape((t,edge)=>{
        const across=u+t*span*width,lift=h+(edge?-2:3)
        const height=y+t*turn*width
        if(b.softVest)return overVest(b,s,back,y,t*width,u,turn,lift,col)
        if(b.armour)return overPlate(b,s,back,y,t*width,u,turn,lift,col)
        if(grid?.stations&&grid.stations[0]<height&&grid.stations.at(-1)>=height)
          return panelPoint(b,grid,back,.5+s*across,height,col,lift-1.5)
        const a=across*Math.PI,tip=limit((y-1353)/102)
        const x=s*(Math.sin(a)*(165+lift)-tip*16)
        return b.add(chest,col,x,height,(back?-1:1)*(133+lift)*(1-.43*tip)*Math.cos(a))
      },col,col===steel||col===brass)
    }
    const anchor=Math.min(top-29,1374)
    tape(t=>at(s*(94+22*t*width),anchor,-180,c,1))
    const blade=fit(1,1408,.242,.061,12)
    const rear=fit(1,1449,.301,.068,10)
    const apex=tape(()=>b.add(chest,c,0,1466,0))
    const front=fit(0,1449,.28,.064,12)
    const clavicle=fit(0,1430,.253,.058,10)
    for(let k=0;k<apex.length;k++){
      const i=apex[k],a=b.points[rear[k]],d=b.points[front[k]]
      const x=b.points[blade[k]],z=b.points[clavicle[k]]
      // Fan the padding into an even arch over the clavicle. A seam
      // coordinate alone doubles back as the neckline narrows.
      if(!b.armour){
        a.x=mix(x.x,z.x,.24)+s*(coat?7:3)
        d.x=mix(x.x,z.x,.76)+s*(coat?7:3)
        a.z=mix(a.z,mix(x.z,z.z,.21),.52)
        d.z=mix(d.z,mix(x.z,z.z,.79),.6)
        // Turn the outer lip down the natural shoulder slope instead
        // of letting the last corner point upwards at the armhole.
        a.y-=[1,2,10,15][k]
        d.y-=[0,1,8,11][k]
      }
      const p=b.points[i].lerpVectors(a,d,.5)
      p.x+=s*(b.armour?0:coat?7:2)
      p.y=mix(a.y,d.y,.5)+(b.softVest?17:b.armour?3:k===1||k===2?14:11)
      for(let q=0;q<4;q++)b.rig[4*i+q]=b.rig[4*front[k]+q]
    }
    fit(0,1408,.232,.055,9)
    fit(0,1384,.219,.05,9)
    fit(0,1353,.218,.048,11)
    fit(0,1322,.22,.048,field?19:10)
    fit(0,1296,.222,.047,field?20:10)
    fit(0,1269,.226,.046,field?16:10)
    fit(0,1243,.23,.046,field?15:11)
    fit(0,1221,.236,.043,field?14:10)
    fit(0,1214,.238,.04,16,ink)
    fit(0,1206,.24,.041,17,ink)
    fit(0,1202,.241,.033,18,steel)
    fit(0,1196,.242,.033,18,steel)
    fit(0,1192,.243,.04,17,ink)
    fit(0,1184,.247,.038,13,ink)
    fit(0,1177,.25,.031,10,c,4)
    fit(0,1151,.28,.027,10,c,8)
    fit(0,1124,.33,.021,8,c,12)
    fit(0,1104,.393,.012,7,c,15)
    fit(0,1093,.45,.006,7,c,16)
    fit(0,1089,.5,0,7,c,16)
    fit(1,1087,.444,0,7,c,16)
    fit(1,1086,.38,0,9,c,16)
    tape(t=>at(s*118,1084+t*17*width,-177,c,1))
    // Ease the load over the shoulder and around the sides of the
    // plate. Keep both attachments and the slider's hard edges fixed.
    for(let r=1;r<rows.length-1;r++){
      const ease=r<6?.28:b.armour&&(r>=19||r<13)?.32:0
      if(ease)for(let k=0;k<4;k++){
        const i=rows[r][k],a=b.points[rows[r-1][k]],d=b.points[rows[r+1][k]]
        b.points[i].lerp(along.lerpVectors(a,d,.5),ease)
      }
    }
    for(let r=0;r<rows.length;r++){
      const row=rows[r],prev=rows[r-1]||row,next=rows[r+1]||row
      const u=1-Math.abs(1-r*2/(rows.length-1))
      for(let k=0;k<row.length;k++){
        along.subVectors(b.points[next[k]],b.points[prev[k]])
        across.subVectors(b.points[row[k+1]??row[k]],b.points[row[k-1]??row[k]])
        const n=b.normals[row[k]].crossVectors(along,across).multiplyScalar(s)
        if(n.lengthSq()<1e-8)n.set(s,0,0)
        n.normalize()
        b.print(row[k],1383-19*u+[-14,-11,11,14][k],575+96*u)
      }
    }
  }
}

// Seat the frame against both shoulder blades. Once mounted, the load
// keeps its shape instead of inheriting the waist and chest contours.
function mountPack(b){
  const origin=b.fit(chest,0,1243,-143)
  const shell=b.outer||b.base,armour=b.armour
  if(armour)origin.z=b.fit(chest,0,1302,-armour[2]-18).z
  else if(shell?.ys&&shell.grid){
    const r=shell.ys.findIndex(y=>y>=1240)
    if(r>0){
      const row=shell.grid[1][r],mid=(row.length-1)/2
      const z=Math.min(...row.slice(mid-2,mid+3).map(i=>b.points[i].z))
      origin.z=z-(b.sleeveTop==='raincoat'?9:1)
    }
  }
  const weight=b.bone('Spine02','Spine01',.78)
  const k=.47+.53*b.scale
  return (x,y,z,c,light=1)=>{
    const p=v(x*k,origin.y+(y-1243)*k,origin.z+(z+143)*k-.022*(y-1243))
    const i=b.pin(p,weight,0,1,b.flex,b.offset)
    b.paint(c,light)
    if(c===brass||c===steel)b.metal(i,.43)
    return i
  }
}

// Gusseted pockets with a folded lid. Keep the cloth around the bag
// on the same support as the webbing and clips on its outward face.
function pocket(b,at,c,x,y,z,w,h,d){
  const edge=scale(c,.69)
  const rows=[[y-h,.84,.74,.71],[y-h+14,1,.93,1],[y-44,1,1,.95],
    [y-41,1.06,1.14,.49],[y-35,1.06,1.15,1.13],[y,1,.88,.91]]
  const count=(w<78?10:12)-(b.toolRig?2:0)
  const bands=rows.map(([height,a,l,light])=>ring(count,(u,v)=>{
    const X=signed(u,.5),Z=signed(v,.53)
    const j=at(x+X*w*a,height+7*u*u,z+Z*d*l,c,light*(.86+.14*v*v))
    printPanel(b,j,'jersey',.5+.194*X,.18+(y-height)*.0011)
    return j
  }))
  Form.prototype.loft.call(b,bands)
  let last
  for(const [dy,depth,width,col] of [
    [-65,d-5,10,edge],[-61,d+4,13,ink],[-49,d+9,13,ink],
    [-44,d+11,14,brass],[-38,d+12,13,edge],[-9,d+5,12,edge],[2,d-5,12,edge]
  ]){
    const row=[-1,1].map(t=>{
      const i=at(x+width*t,y+dy,z-depth,col)
      b.normals[i].set(0,.08,-1).normalize()
      return i
    })
    if(last)b.join(last,row,true)
    last=row
  }
}

// The blanket has compressed bands and returned ends, held by the
// same two straps as the front flap. The folds run along its length.
function bedding(b,at,c,y,z,w,r){
  const sections=[[-1,.85,.87],[-.95,.99,1],[-.68,1,.97],
    [-.63,.95,.84],[-.51,.95,.9],[-.47,.96,.88],[0,1.04,1],
    [.47,.96,.88],[.51,.95,.9],[.63,.95,.84],[.68,1,.97],[.95,.99,1],[1,.85,.87]]
  // When carrying tools, retain the leather bindings but use one
  // continuous pillow between them. The end roll follows the same arc.
  const profile=b.toolRig?sections.filter(([t])=>Math.abs(t)!==.47):sections
  const steps=b.toolRig?12:16
  const bands=profile.map(([t,size,light])=>ring(b.toolRig?10:12,(a,h,k)=>{
    const covered=Math.abs(t)===.63||Math.abs(t)===.51
    const radius=r*(size+.026*Math.sin(k*3.1+t)+.018*Math.sin(k*2.5-t))
    const i=at(t*w,y+radius*a,z+radius*h,covered?hide:c,light)
    if(!covered)printPanel(b,i,'jersey',.5+t*.41,.37+.22*a)
    return i
  }))
  Form.prototype.loft.call(b,bands)
  for(const s of sides){
    // A single folded edge spirals into each end of the blanket.
    const face=bands.at(s<0?0:-1)
    for(const i of face)b.normals[i].x=s*.9
    for(const i of face)b.normals[i].normalize()
    let last
    for(let j=0;j<=steps;j++){
      const k=j*16/steps,a=.67*k+.71*s
      const row=[-1,1].map(t=>{
        const radius=r*(.814-.044*k)+2.3*t
        const i=at(s*(w+2),y+radius*Math.sin(a),z+radius*Math.cos(a),c,t<0?.46:1.1)
        b.normals[i].set(s,0,0)
        return i
      })
      if(last)b.join(last,row,true)
      last=row
    }
  }
}

function frame(b,at,y,w){
  for(const s of sides){
    const rails=[[y-8,8],[y+11,9],[y+571,8],[y+582,9]]
    Form.prototype.loft.call(b,rails.map(([h,r])=>ring(b.toolRig?5:6,(x,z)=>
      at(s*(w-32)+x*r,h,-161+z*r,h===y+11||h===y+571?steel:ink))))
  }
  const bottle=[[1040,35,ink],[1049,44,steel],[1080,44,steel],[1082,46,ink],[1100,46,ink],
    [1102,44,steel],[1194,44,steel],[1196,46,ink],[1214,46,ink],[1216,44,steel],
    [1225,43,steel],[1244,38,steel],[1252,22,steel],[1256,20,ink],[1274,20,ink]]
  Form.prototype.loft.call(b,bottle.map(([h,r,c])=>ring(b.toolRig?6:8,(x,z)=>at(186+x*r,h,-267+z*r,c))))
}

function handle(b,at,c,y,z){
  const path=[[-53,-22],[-47,15],[-32,26],[32,26],[47,15],[53,-22]]
  const rows=path.map(([x,h],i)=>{
    const a=path[i-1]||path[i],d=path[i+1]||path[i]
    const t=Math.atan2(d[1]-a[1],d[0]-a[0])
    return ring(6,(u,v)=>at(x-8*u*Math.sin(t),y+h+8*u*Math.cos(t),z+12*v,c))
  })
  Form.prototype.loft.call(b,rows,0)
}

// Re-use the outward half of each gusset. The nominal depth of the
// bag is only accurate at the centre, under the flap. Straps set to
// that depth end up floating by the width of a finger at the corners.
function outerFace(b,shape,rings){
  const grid=[rings.map(row=>row.slice(4,13))]
  grid.stations=shape.map(row=>row[0])
  const radius=b.points[rings[0][4]].x/shape[0][1]
  return (x,y,rise,c,light=1)=>{
    const h=grid.stations
    let r=1,k=0
    while(r<h.length-1&&h[r]<y)r++
    const t=limit((y-h[r-1])/(h[r]-h[r-1]))
    const at=j=>mix(b.points[grid[0][r-1][j]].x,b.points[grid[0][r][j]].x,t)
    const target=x*radius
    while(k<7&&at(k+1)>target)k++
    const u=(k+limit((target-at(k))/(at(k+1)-at(k))))/8
    const i=panelPoint(b,grid,0,u,y,c,rise)
    b.paint(c,light)
    if(c===brass||c===steel)b.metal(i,.43)
    return i
  }
}

// The diamond-shaped leather lash point and two narrow slots are
// fitted to the convex upper panel of the daypack.
function lash(b,face,y,w){
  const octagon=[[-5,-37],[5,-37],[37,-5],[37,5],[5,37],[-5,37],[-37,5],[-37,-5]]
  const point=(u,h,d,c)=>face(u/w,y+h,6-d,c)
  let last
  for(const [size,d,c] of [[1,5,0x372719],[.96,-1,0xb17b4b],[.87,-3,hide]]){
    const row=octagon.map(([x,h])=>point(size*x,size*h,d,c))
    if(last)b.join(last,row)
    last=row
  }
  b.fan(last)
  for(const s of sides)b.fan([[-3,-12],[3,-12],[3,12],[-3,12]]
    .map(([x,h])=>point(s*9+x,h,-8,0x2d231d)))
}

// Turn the lid over the main compartment, then capture each folded
// corner with a length of cotton webbing and a two-part buckle.
function fasteners(b,face,lid,c,w,y,top,day){
  const web=scale(c,.62),rim=scale(c,.95)
  const end=day?top-34:top-2
  const buckle=day?top-121:top-132
  for(const s of sides){
    const pos=day?.653:.537
    let last
    const band=(h,out,width,light,col=web)=>{
      const panel=lid&&h>=top-107?lid:face
      const row=[-1,0,1].map(t=>{
        return panel(s*(pos+t*width/w),h,out+(t?0:2.4),col,light*(t?.72:1))
      })
      if(last)b.join(last,row,true)
      last=row
    }
    const start=y+(top-y)*.47
    band(start,1,14,.73)
    band(start+19,3,14,1)
    band(buckle-14,4,12,.92)
    band(buckle-11,9,17,.8,ink)
    band(buckle-6,13,17,1.05,ink)
    band(buckle+1,13,15,.91,rim)
    band(buckle+6,14,14,.97,day?steel:brass)
    band(buckle+12,12,17,1,ink)
    band(buckle+18,8,13,.94)
    band(buckle+32,6,13,1)
    band(buckle+49,6,13,1.1)
    band(day?end-27:end-39,7,13,.95)
    band(end-13,6,13,.91)
    band(end,1,13,.8)
  }
}

const sizes={
  daypack:[144,322,78,1074,1],fieldPack:[159,373,79,1002,2],
  rucksack:[165,487,102,945,2],expeditionPack:[174,529,121,932,1],
  assaultPack:[150,414,81,984,3]
}
export const trailPacks=new Set(Object.keys(sizes))
export function trailPack(b,id,c){
  const [w,h,d,y,n]=sizes[id],top=y+h,z=-143-d
  const at=mountPack(b),day=id==='daypack',dark=scale(c,.77)
  fittedHarness(b,scale(c,id==='expeditionPack'?.43:.63),day?39:46,at,top)
  // Round the base, ease the side gussets over the contents and
  // leave the grain continuous around the zip and folded corners.
  const profiles=[[y,.79,.72,.52],[y+12,.95,.92,.68],[y+27,1,.98,.72],
    [y+48,1.02,1,.78],[y+54,1,1,.58],[y+59,1,1,1.05],
    [y+h*.52,1,1.02,1],[top-96,.98,1,.96],[top-53,.94,.95,.98]]
  if(day)profiles.push([top-22,.83,.86,.94],[top-6,.65,.7,1.05],[top,.43,.51,.92])
  // The tool belt rides up against the base of the load. Keep its
  // bottom roll and welt, with a flat strip of cloth between them.
  else if(b.toolRig)profiles.splice(2,2)
  const rings=profiles.map(([h,a,l,light])=>ring(16,(u,v)=>{
    const x=signed(u,.56),p=signed(v,.56)
    // Fill the lumbar curve on the inward, padded side of the frame.
    const pad=Math.max(0,p)*(day?7:19)*limit((1195-h)/124)
    const j=at(w*a*x,h-6*u*u,z+d*l*p+pad,c,light*(.93-.18*u*u))
    printPanel(b,j,'jersey',.5+.3*x+.123*v,.06+(top-h)*.00108)
    return j
  }))
  Form.prototype.loft.call(b,rings,day?3:1)
  const face=outerFace(b,profiles,rings)
  let lid
  if(day){
    handle(b,at,dark,top,z)
    lash(b,face,top-82,w)
  }else{
    const shell=[[top-109,1,.98,.68],[top-102,1.04,1.12,1.14],
      [top-91,1.042,1.13,.95],[top-56,1.025,1.1,1.02],[top-15,.94,.95,.97],[top+6,.81,.79,.88]]
    const flap=shell.map(([h,a,k,light])=>ring(16,(u,v)=>{
      const j=at(w*a*signed(u,.55),h+13*u*u,z-3+k*d*signed(v,.5),dark,light)
      printPanel(b,j,'jersey',.5+.29*u+.12*v,.19+(top-h)*.002)
      return j
    }))
    Form.prototype.loft.call(b,flap)
    lid=outerFace(b,shell,flap)
  }
  fasteners(b,face,lid,c,w,y,top,day)
  for(let i=0;i<n;i++)pocket(b,at,c,((i+.5)/n-.5)*w*1.78,y+h*.51,z-d,w*.81/n,h*.42,d*.52)
  if(id==='fieldPack')bedding(b,at,hide,1406,-224,151,53)
  if(id==='rucksack'){
    bedding(b,at,scale(c,1.19),1489,-252,185,70)
    for(const s of sides)pocket(b,at,c,s*163,1276,-245,43,221,84)
  }
  if(id==='expeditionPack'){
    bedding(b,at,0x688274,939,-321,221,67)
    frame(b,at,y,w)
    handle(b,at,dark,top,z)
  }
  if(id==='assaultPack'){
    for(const h of [1266,1304,1342])for(const s of [-1,1]){
      const atX=s*61
      const row=[]
      for(const x of [-55,-23,14,55]){
        const i=at(atX+x,h,z-d-17,dark)
        b.normals[i].set(0,0,-1)
        row.push(i)
      }
      const high=row.map(i=>{
        const j=b.pin(b.points[i].clone(),b.rig.slice(4*i,4*i+4),0,1,b.flex,b.offset)
        b.points[j].y+=19
        b.normals[j].copy(b.normals[i])
        b.paint(c,.96)
        return j
      })
      b.join(row,high,true)
    }
  }
}
