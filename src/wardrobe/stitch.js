import {v,mix,ring} from '../infected-form.js'
import {limit,tint} from './tailor.js'

// Locate a stitch on the same two triangles used by Form.join. Widths
// are fractions of the panel measured from its inner edge. Above one,
// the pattern continues round the outer seam onto the reverse panel.
function stitch(b,grid,side,u,row,t,color,rise){
  const rows=grid[u>1?1-side:side],n=rows[0].length-1
  const x=n*limit(u>1?2-u:u),col=Math.min(Math.floor(x),n-1)
  const s=x-col,lo=rows[row-1],hi=rows[row]
  const right=s+t>1
  const i=lo[col+1],k=hi[col],j=right?hi[col+1]:lo[col]
  const a=right?1-t:s,d=right?1-s:t,c=1-a-d
  const p=v().addScaledVector(b.points[i],a).addScaledVector(b.points[j],c).addScaledVector(b.points[k],d)
  const normal=v().addScaledVector(b.normals[i],a).addScaledVector(b.normals[j],c).addScaledVector(b.normals[k],d).normalize()
  const rig=b.rig,m=c>a&&c>d?j:a>d?i:k
  const joints=rig.slice(4*m,4*m+4)
  const weight=r=>rig[4*r]===joints[0]&&rig[4*r+1]===joints[1]?rig[4*r+2]:
    rig[4*r]===joints[1]?1:rig[4*r+1]===joints[1]?rig[4*r+2]:0
  if(joints[0]!==joints[1])joints[2]=limit(weight(i)*a+weight(j)*c+weight(k)*d)
  const id=b.pin(p.addScaledVector(normal,rise),joints,0,1,b.flex,b.offset)
  b.normals[id].copy(normal)
  b.paint(color,1)
  return id
}

export function panelPoint(b,grid,side,u,y,color,rise){
  const ys=grid.stations
  let r=1
  while(r<ys.length-1&&ys[r]<y)r++
  return stitch(b,grid,side,u,r,limit((y-ys[r-1])/(ys[r]-ys[r-1])),color,rise)
}

// Press a metal snap onto the same triangle as the placket. Sharing
// the centre's skin weights keeps the rim round when the wearer bends.
export function snap(b,grid,u,y,rise,pewter=false){
  const centre=panelPoint(b,grid,0,u,y,pewter?0x81959d:0x926843,rise+3.4)
  b.metal(centre,.37)
  const p=b.points[centre],normal=b.normals[centre],joint=b.rig.slice(4*centre,4*centre+4)
  const right=v(0,1,0).cross(normal).normalize(),up=v().crossVectors(normal,right)
  const band=(radius,offset,slope,color)=>ring(8,(x,h)=>{
    const radial=v().copy(right).multiplyScalar(x).addScaledVector(up,h)
    const pos=p.clone().addScaledVector(radial,radius).addScaledVector(normal,offset)
    const i=b.pin(pos,joint,0,1,b.flex,b.offset)
    b.normals[i].copy(normal).addScaledVector(radial,slope).normalize()
    b.paint(color,1+.15*h)
    b.metal(i,.42)
    return i
  })
  const edge=band(8.4,-3,2,pewter?0x304049:0x412f21)
  const rim=band(6.2,.6,.54,pewter?0xb7c9cb:0xd6a864)
  b.join(edge,rim)
  for(let i=0;i<rim.length;i++)b.triangles.push(rim[(i+1)%rim.length],rim[i],centre)
}

// Pocket and placket landmarks in the uniform print. The top of the
// shirt stays put when tucked, while the lower snaps rise with the hem.
const pressStuds=[
  [.2625,1340,.26],[.7935,1342,.26],[.5255,1372,.39],
  [.5335,1254,.5],[.5416,1163,.62],[.5435,1075,.81]
]
export function shirtTrim(b,grid,c){
  yoke(b,grid,c)
  for(const [u,y,slope] of pressStuds)snap(b,grid,u,y+slope*(grid.stations[0]-981),.5,true)
}

// A buttoned keeper catches the rolled edge and returns up the
// outside of the arm. Take the dart in over the point of the elbow.
export function keeper(b,grid,c,hem){
  let last
  for(const h of [5,13,34,41,59,76,88,94]){
    const t=h/94,point=h>80?(101-h)/21:1
    const row=[-1,0,1].map(s=>{
      const u=.969+.071*point*s
      const i=panelPoint(b,grid,0,u,hem+h,c,h===5||h===94?1.5:s?2.1:4.3)
      b.paint(c,s?.79:1.05)
      b.print(i,1383-19*t+7+s*point*10,575+96*t)
      return i
    })
    if(last)b.join(last,row,true)
    last=row
  }
  snap(b,grid,.969,hem+76,4.7,true)
}

// Transfer one complete twill pocket, including its box pleat. The flap
// is turned under at its lower edge. Pin the snap through both layers.
function jacketPocket(b,grid,c,u){
  const columns=[-1,-.86,-.54,0,.54,.86,1]
  let prev
  const course=(y,width,rise,shade,x,span,v,corner=0,turn=0)=>{
    const row=columns.map(t=>{
      const edge=Math.abs(t),bend=edge**4
      const i=panelPoint(b,grid,0,u+t*width,y+corner*bend,c,mix(rise,1.4+turn,bend))
      b.paint(c,shade*(1-.23*bend))
      b.print(i,x+t*span,v-.44*corner*bend)
      return i
    })
    if(prev)b.join(prev,row,true)
    prev=row
  }
  course(1211,.088,1.5,.59,895,36,252,7)
  course(1217,.094,7,1.12,895,39,248,6)
  course(1243,.094,8,1.09,895,41,230)
  course(1269,.094,9,1.05,895,42,211)
  course(1296,.094,4,.62,895,42,196)
  prev=null
  course(1284,.087,9,.47,893,38,191,6,5)
  course(1290,.097,14,1.09,893,43,187,7,9)
  course(1304,.098,14,1.12,892,44,179,3,8)
  course(1325,.098,8,1,892,45,160,0,4)
  course(1333,.096,1.8,.82,892,44,152)
  snap(b,grid,u,1304,15)
}

// A welt opens towards the hand and tucks into the side panel at
// both ends. Pick up the same stitched edge as the shoulder yoke.
export function welt(b,grid,c,s,storm=false){
  let prev
  const worn=(b.hero||b.performance)&&(storm||b.g.id==='fieldJacket')
  for(const y of storm?[873,895,934,962,998,1016]:[946,962,998,1033,1063,1074]){
    const t=storm?(y-873)/143:(y-946)/128,h=575+t*96
    const u=.5+s*(.185+.092*t),end=!t||t===1
    // Roll the lip flat into a short bar tack at each end. A constant
    // dark stripe across the stitches reads as a cut through the coat.
    const opening=worn?Math.sin(t*Math.PI)**.6:1
    const row=[[-.022,1,.76],[-.01,2,.29],[-.004,7,1.18],[.023,2,.93]].map(([offset,lift,shade])=>{
      const at=worn?offset*(1+.38*opening)-.007*opening:offset
      const i=panelPoint(b,grid,0,u+s*at,y-165*at,c,end?1.4:worn?mix(2,lift,opening):lift)
      b.paint(c,worn?mix(.82,Math.max(.45,shade),opening):shade)
      b.print(i,1383-19*t+offset*435,h)
      return i
    })
    if(prev)b.join(prev,row,true)
    prev=row
  }
}

// The upper back is cut separately. Ease its double seam towards the
// armholes and let the centre sit lower between the shoulder blades.
function yoke(b,grid,c){
  let prev
  for(let k=-7;k<=7;k++){
    const t=Math.abs(k)/7,u=.5+k/16,y=1304+34*t**1.42
    const row=[[-3,1,.57],[1,3.8,1.08],[11,1.8,1]].map(([dy,lift,shade])=>{
      const i=panelPoint(b,grid,1,u,y+dy,c,lift)
      b.paint(c,shade)
      b.print(i,1383-19*t+dy*.81,575+96*t)
      return i
    })
    if(prev)b.join(prev,row,true)
    prev=row
  }
}

// Atlas landmarks down the button stand. Carry the centre and its
// folded returns over every bending course, right up to the opening.
const placket=[[852,980,469],[914,979,446],[1005,979,379],[1096,978,312],
  [1187,976,245],[1284,974,177],[1414,973,115],[1466,971,88]]
export function fieldTrim(b,grid,c,covered){
  if(!covered){
    yoke(b,grid,c)
    for(const s of [-1,1]){
      jacketPocket(b,grid,c,.5+.177*s)
      welt(b,grid,c,s)
    }
  }
  let prev,k=1
  for(const y of grid.stations){
    while(k<placket.length-1&&placket[k][0]<y)k++
    const [a,x,v]=placket[k-1],[d,p,q]=placket[k]
    const t=limit((y-a)/(d-a)),ease=limit((1467-y)/21)
    const row=[-1,0,1].map(s=>{
      const i=panelPoint(b,grid,0,.5+s*.032,y,c,ease*(s?3:5))
      b.paint(c,s?.71:.97)
      b.print(i,mix(x,p,t)+s*15,mix(v,q,t))
      return i
    })
    if(prev)b.join(prev,row,true)
    prev=row
  }
  for(const [y] of placket.slice(1,-1))if(!covered||y<=1030||y>1330)snap(b,grid,.5,y,6)
}

// Follow every course from the top of the vent to the throat. Use
// the double stitching already printed along the sleeve in the atlas.
export function stormFlap(b,grid,c,vent){
  const mid=(grid[0][0].length-1)/2
  let last
  for(let r=grid.stations.indexOf(vent);r<grid.stations.length;r++){
    const y=grid.stations[r],row=grid[0][r]
    const t=(1466-y)/(1466-vent)
    // Reflect the strip halfway down to stay above the elbow fold.
    const seam=1-Math.abs(2*t-1),x=1383-19*seam,v=575+96*seam
    const edge=s=>{
      const i=row[mid+s]
      const id=b.pin(b.points[i].clone(),b.rig.slice(4*i,4*i+4),0,1,b.flex,b.offset)
      b.normals[id].copy(b.normals[i])
      b.paint(c,s<0?.65:.88)
      b.print(id,x+(s<0?-8:14),v)
      return id
    }
    const line=[edge(-1),row[mid],edge(1)]
    b.print(line[1],x+3,v)
    if(last)b.join(last,line,true)
    last=line
  }
}

// Sweep one section over a pinned stitch. Share its weights around
// the circumference so the ferrules and horn stay solid in a fold.
function section(b,i,n,right,r,c){
  const centre=b.points[i].clone(),normal=b.normals[i].clone()
  const joint=b.rig.slice(4*i,4*i+4)
  return ring(n,(x,z,k)=>{
    const id=k?b.pin(centre.clone(),joint,0,1,b.flex,b.offset):i
    b.points[id].addScaledVector(right,r*x).addScaledVector(normal,r*z)
    b.normals[id].copy(right).multiplyScalar(x).addScaledVector(normal,z)
    b.paint(c,.81+.19*z-.13*x)
    return id
  })
}

export function drawstring(b,grid,s,ivory,ink,steel){
  let last
  // Roll the metal eyelet back into the hood. Its inner lip meets
  // the top of the cord, with the same motion as the ferrule.
  const eyelet=(origin,joints,normal,right)=>{
    const up=v().crossVectors(normal,right)
    const rim=(radius,depth,color)=>ring(7,(x,y)=>{
      const radial=v().copy(right).multiplyScalar(x).addScaledVector(up,y)
      const p=origin.clone().addScaledVector(radial,radius).addScaledVector(normal,depth)
      const j=b.pin(p,joints,0,1,b.flex,b.offset)
      b.normals[j].copy(normal).addScaledVector(radial,.56).normalize()
      b.paint(color,1+.27*y)
      b.metal(j,.45)
      return j
    })
    const outside=rim(8.8,-5,ink),lip=rim(5.5,-1,steel)
    b.join(outside,lip)
    b.fan([last[0],...lip,lip[0]])
  }
  const band=(h,x,rise,radius=3.5,c=ivory,offset=0)=>{
    const i=panelPoint(b,grid,0,.5+s*x,h,c,rise)
    // A little slack over the inward slope of the chest.
    b.points[i].y+=20*limit((1410-h)/87)
    const normal=b.normals[i],right=v(0,1,0).cross(normal).normalize()
    if(offset)b.points[i].addScaledVector(v().crossVectors(normal,right),offset)
    const root=h===1466&&offset?[b.points[i].clone(),b.rig.slice(i*4,i*4+4),normal.clone(),right]:null
    const line=section(b,i,3,right,radius,c)
    if(last)b.join(last,line)
    else b.fan(line)
    last=line
    if(root)eyelet(...root)
  }
  // Carry the cord all the way into the upper ring of the ferrule.
  // Both end above the compressed courses of the chest.
  const end=1299+s*8,tip=.149+s*.002
  band(end,tip,17,4.1,ink,-10)
  band(end,tip,15,4.9,steel,-5)
  band(end,tip,13,4.8,ink)
  // Ease the next two sections uphill over the compressing sternum.
  // Otherwise they buckle against the end fitting in a diagonal step.
  band(1322,.145,15,3.5,ivory,3)
  band(1353,.135,13,3.5,ivory,4)
  band(1384,.126,12)
  band(1408,.121,11)
  band(1430,.116,10)
  band(1466,.122,10)
  band(1466,.122,11,4.5,ink,8)
  b.fan(last)
}

// Each leather tab narrows into the cord that holds the toggle.
// A horn is carved in three sections. Its cross sections are rigid,
// even when the bindings compress into the fold beneath the chest.
export function toggle(b,grid,y,fold){
  const {fat,strong}=b.person.physique
  // Keep the second clasp above a full abdomen. Ease the middle
  // loop and horn out together over a more pronounced rib cage.
  const lift=fold?fat*fat*(b.person.female?17:4):0
  const at=(u,h,rise,col)=>{
    const i=panelPoint(b,grid,0,.5+u,y+h,col,rise)
    if(fold){
      b.points[i].y+=lift
      b.points[i].z+=3
    }
    return i
  }
  // Turn the lower edge out over the crease to keep the strap visible.
  const roll=fold?5:0,ends=[]
  for(const s of [-1,1]){
    const tab=[at(.115*s,-11,2+roll,0x392316),at(.115*s,11,2,0x714329)]
    const pad=[at(.094*s,-12,4+roll,0x553621),at(.094*s,12,4,0xae7c52)]
    const loop=[at(.07*s,-4,7+roll,0x392316),at(.07*s,4,7,0xc59965)]
    const base=at(.122*s,0,2,0x3b2416)
    b.triangles.push(tab[0],base,tab[1])
    b.join(tab,pad,true)
    b.join(pad,loop,true)
    ends.push(loop)
  }
  const rise=fold?15+8*strong:12
  const mid=[at(0,-4,rise+roll,0x392316),at(0,4,rise,0xcca366)]
  for(const end of ends)b.join(end,mid,true)

  const band=(h,r,c)=>{
    const height=fold?14:18,shift=fold?15:10
    const i=at(0,h*height,fold?22:18,c)
    const normal=b.normals[i],right=v(0,1,0).cross(normal).normalize()
    const up=v().crossVectors(normal,right)
    b.points[i].addScaledVector(right,h*shift)
    if(fold){
      b.points[i].addScaledVector(up,h*3)
      b.points[i].y+=3*strong
      b.points[i].z+=8*strong
    }
    const across=right.addScaledVector(up,-shift/height).normalize()
    return section(b,i,5,across,r,c)
  }
  const lo=band(-1,6.3,0x815233),rim=band(0,9,0xd99b54),hi=band(1,7.4,0xb07239)
  b.join(lo,rim)
  b.join(rim,hi)
  b.fan(lo)
  b.fan(hi)
}

// Each line is [height, first column, last column, offset in mm, dye].
// An optional depth profile scales that offset across the panel.
// Include internal rows and seams so a wider section follows a curved
// belly, a shoulder or a moving thigh without standing away from it.
export function sew(b,grid,c,lines,side=0,depth){
  const ys=grid.stations,n=grid[0][0].length-1
  const stops=[0,1]
  for(const [,lo,hi] of lines){
    const l=Math.min(lo,hi),h=Math.max(lo,hi)
    for(let i=Math.floor(l*n)+1;i<h*n;i++){
      const t=(i/n-lo)/(hi-lo)
      if(!stops.some(u=>Math.abs(u-t)<.043))stops.push(t)
    }
  }
  stops.sort((a,d)=>a-d)
  let last
  const line=(y,lo,hi,rise=3,col=c)=>{
    let row=1
    while(row<ys.length-1&&ys[row]<y)row++
    const f=limit((y-ys[row-1])/(ys[row]-ys[row-1]))
    const ids=stops.map(t=>{
      const u=mix(lo,hi,t)
      return stitch(b,grid,side,u,row,f,col,depth?rise*depth(u):rise)
    })
    if(last)b.join(last,ids,true)
    last=ids
  }
  line(...lines[0])
  for(let r=1;r<lines.length;r++){
    const a=lines[r-1],d=lines[r]
    for(const y of ys){
      if(y<=a[0]+2||y>=d[0]-2)continue
      const t=(y-a[0])/(d[0]-a[0])
      line(y,mix(a[1],d[1],t),mix(a[2],d[2],t),mix(a[3]??3,d[3]??3,t))
    }
    line(...d)
  }
}

export function binding(b,grid,c,y,h){
  for(const side of [0,1])sew(b,grid,c,
    b.close?[[y,0,1,1.9,tint(c,.66)],[y+4,0,1,3],[y+h-4,0,1,3],[y+h,0,1,2,tint(c,.74)]]:
      [[y,0,1],[y+h,0,1]],side)
}

// Centre the volume over the outside seam and press both edges flat.
// The flap and its tabs follow the same curve as the pocket underneath.
const pocketDepth=u=>.08+.6*limit(1-((u-1)/.22)**2)
// Keep the corners and the raised bellows on the same longitudinal
// seams. Cut the pocket bag from the denim panel, then fold a plain
// canvas flap over it. The tab ends sit below the hanging tool belt.
function bellows(b,grid,c,y,top){
  const columns=[-1,-.86,-.55,0,.55,.86,1]
  const at=(t,h,lift,shade)=>{
    const u=.978+.224*t
    const i=panelPoint(b,grid,0,u,h,c,Math.max(1.7,lift*(b.toolRig?pocketDepth(u):1)))
    b.paint(c,shade)
    return i
  }
  let prev
  const row=(h,corner,rise,shade,width,x,v,span)=>{
    const next=columns.map(t=>{
      const turn=t**4
      const i=at(t*width,h+turn*corner,mix(rise,1.8,turn),shade*(1-.24*turn))
      if(x)b.print(i,x+span*t,v-corner*turn*.56)
      return i
    })
    if(prev)b.join(prev,next,true)
    prev=next
    return next
  }
  row(y,18,3,.56,.86,968,630,33)
  row(y+8,14,12,1.13,.97,968,625,36)
  row(mix(y,top,.37),4,15,1.05,1,967,597,40)
  row(mix(y,top,.64),0,14,1,1,966,570,42)
  row(top-13,0,3,.55,.98,965,543,43)
  prev=null
  row(top-50,8,13,.45,.91)
  const low=row(top-44,8,20,1.15,1.01)
  const high=row(top-12,0,15,1.02,1.03)
  row(top,0,3,.76,1)
  for(const k of [2,4]){
    const tab=(x,t,color,rise=1.1)=>stitch(b,[[low,high]],0,(k+x)/6,1,t,color,rise)
    const foot=[tab(-.21,.13,0x352921),tab(.21,.13,0x352921)]
    const head=[tab(-.22,.62,0xa2794d),tab(.22,.62,0xa2794d)]
    const button=tab(0,.4,0xc69756,2.9)
    b.metal(button,.4)
    b.triangles.push(...foot,button,foot[1],head[1],button,head[1],head[0],button,head[0],foot[0],button)
  }
}
export function cargo(b,grid,c,hem){
  // Keep the flap below the hanging tools when the thigh swings up.
  // Leave the lower seam in place above knee pads or a short hem.
  const y=Math.max(hem+18,b.toolRig?(b.kneePad?660:606):646)
  const top=Math.min(894,b.toolRig?Math.max(y+(b.kneePad?60:72),718):y+154)
  if(b.sleeveTop&&top-y>68)return bellows(b,grid,c,y,top)
  const depth=b.toolRig?pocketDepth:null
  const dark=tint(c,.61),light=tint(c,1.16)
  sew(b,grid,c,[[y,.85,1.14,2,dark],[y+9,.77,1.2,10],[y+21,.764,1.21,16],
    [top-30,.751,1.2,12],[top-12,.766,1.2,4,dark]],0,depth)
  sew(b,grid,light,[[top-52,.793,1.147,15,dark],[top-41,.734,1.22,20],
    [top-13,.743,1.21,16],[top,.763,1.2,2,c]],0,depth)
  if(b.close)for(const edge of [.832,1.108]){
    sew(b,grid,dark,[[top-46,edge-.021,edge+.022,22],[top-32,edge-.021,edge+.022,22]],0,depth)
  }
}
