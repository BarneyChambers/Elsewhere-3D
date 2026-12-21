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
export function snap(b,grid,u,y,rise){
  const centre=panelPoint(b,grid,0,u,y,0x926843,rise+3.4)
  const p=b.points[centre],normal=b.normals[centre],joint=b.rig.slice(4*centre,4*centre+4)
  const right=v(0,1,0).cross(normal).normalize(),up=v().crossVectors(normal,right)
  const band=(radius,offset,slope,color)=>ring(8,(x,h)=>{
    const radial=v().copy(right).multiplyScalar(x).addScaledVector(up,h)
    const pos=p.clone().addScaledVector(radial,radius).addScaledVector(normal,offset)
    const i=b.pin(pos,joint,0,1,b.flex,b.offset)
    b.normals[i].copy(normal).addScaledVector(radial,slope).normalize()
    b.paint(color,1+.15*h)
    return i
  })
  const edge=band(8.4,-3,2,0x412f21),rim=band(6.2,.6,.54,0xd6a864)
  b.join(edge,rim)
  for(let i=0;i<rim.length;i++)b.triangles.push(rim[(i+1)%rim.length],rim[i],centre)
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
  const band=(h,x,rise,radius=3.5,c=ivory,offset=0)=>{
    const i=panelPoint(b,grid,0,.5+s*x,h,c,rise)
    // A little slack over the inward slope of the chest.
    b.points[i].y+=20*limit((1410-h)/87)
    const normal=b.normals[i],right=v(0,1,0).cross(normal).normalize()
    if(offset)b.points[i].addScaledVector(v().crossVectors(normal,right),offset)
    const line=section(b,i,3,right,radius,c)
    if(last)b.join(last,line)
    else b.fan(line)
    last=line
  }
  // Carry the cord all the way into the upper ring of the ferrule.
  // Both end above the compressed courses of the chest.
  const end=1299+s*8,tip=.149+s*.002
  band(end,tip,17,4.1,ink,-10)
  band(end,tip,15,4.9,steel,-5)
  band(end,tip,13,4.8,ink)
  // Ease the next two sections uphill over the compressing sternum.
  // Otherwise they buckle against the end fitting in a diagonal step.
  band(1322,.149,13,3.5,ivory,9)
  band(1353,.144,12,3.5,ivory,16)
  band(1384,.135,9)
  band(1408,.128,9)
  band(1430,.121,8)
  band(1466,.122,6,5.4,ink)
  band(1466,.122,6,6.1,steel,6)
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
    const tab=[at(.106*s,-15,3+roll,0x533424),at(.106*s,15,3,0x906043)]
    const loop=[at(.069*s,-4,7+roll,0x392316),at(.069*s,4,7,0xae7c4a)]
    const base=at(.112*s,0,4,0x3b2416)
    b.triangles.push(tab[0],base,tab[1])
    b.join(tab,loop,true)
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
    return section(b,i,4,across,r,c)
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
export function cargo(b,grid,c,hem){
  // Keep the flap below the hanging tools when the thigh swings up.
  // Leave the lower seam in place above knee pads or a short hem.
  const y=Math.max(hem+18,b.toolRig?(b.kneePad?660:606):646)
  const top=Math.min(894,b.toolRig?Math.max(y+(b.kneePad?60:72),718):y+154)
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
