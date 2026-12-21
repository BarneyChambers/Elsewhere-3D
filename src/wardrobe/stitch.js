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

// Leather anchors and a tilted horn toggle. The cord shares the
// placket's slope across both halves of the raincoat.
export function toggle(b,grid,y){
  const at=(u,h,rise,col)=>panelPoint(b,grid,0,.5+u,y+h,col,rise)
  for(const s of [-1,1]){
    const lo=at(.106*s,-15,2,0x533424),hi=at(.106*s,15,2,0x906043)
    const peak=at(.06*s,0,6,0x493124)
    b.triangles.push(lo,hi,peak)
  }
  const strap=u=>[at(u,-3,7,0x35251a),at(u,3,7,0xa68152)]
  const mid=strap(0)
  b.join(strap(-.086),mid,true)
  b.join(mid,strap(.086),true)
  const wood=(u,tilt,rise,col)=>[at(u*.72-.012,-19+tilt,rise,tint(col,.73)),
    at(u-.002,tilt,rise+2,col),at(u*.88+.013,19+tilt,rise,col)]
  const crest=wood(0,0,15,0xc08343)
  b.join(wood(-.01,3,8,0x674124),crest,true)
  b.join(crest,wood(.009,-3,8,0x442515),true)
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
