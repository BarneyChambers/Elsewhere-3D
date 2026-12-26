import {v} from '../infected-form.js'
import {limit} from './tailor.js'

const bell=(x,r)=>Math.max(0,1-(x/r)**2)**2

// Subdivide only the exposed eye, nose and lip courses. Share each
// new edge vertex with its neighbour, including the triangles just
// outside a patch. The jaw opening and the scalp cage stay unchanged.
function detail(b,f,grid,origin,scale,first,complexion){
  const edge=new Map(),stride=b.points.length
  const key=(a,d)=>Math.min(a,d)*stride+Math.max(a,d)
  const delta=v(),turn=v()
  function split(a,d){
    const id=key(a,d)
    if(edge.has(id))return
    const p=b.points[a],q=b.points[d]
    // Cubic midpoint from the two tangents. Limit the sagitta where
    // the surface turns sharply underneath a nostril.
    delta.subVectors(q,p)
    turn.subVectors(b.normals[d],b.normals[a])
    const rise=Math.max(-.67,Math.min(.67,.125*delta.dot(turn)))
    const x=((p.x+q.x)/2-origin.x)/scale,y=((p.y+q.y)/2-origin.y)/scale
    const z=((p.z+q.z)/2-origin.z+rise)/scale
    const i=b.add('Head',f.skin,x,1640+y,z)
    b.normals[i].addVectors(b.normals[a],b.normals[d]).normalize()
    for(let j=0;j<3;j++)b.color[3*i+j]=(b.color[3*a+j]+b.color[3*d+j])*.5
    complexion(b,f,i,x,y,z)
    edge.set(id,i)
  }
  function patch(r0,r1,left,right){
    for(let r=r0;r<r1;r++)for(let k=left;k<right;k++){
      const a=grid[r].at(k),d=grid[r].at(k+1)
      const p=grid[r+1].at(k),q=grid[r+1].at(k+1)
      split(a,d)
      split(a,p)
      split(d,p)
      split(d,q)
      split(p,q)
    }
  }
  if(b.performance){
    // The narrower cheek grid saves 536 triangles. Share the same
    // budget between both lid rims, the nostrils and the lip seam.
    patch(22,26,-13,-8)
    patch(22,26,8,13)
    patch(12,14,-6,6)
    patch(7,9,-3,3)
  }else{
    patch(21,26,-16,-8)
    patch(21,26,8,16)
    patch(12,17,-6,6)
    patch(6,10,-11,11)
  }
  const tris=b.triangles,old=tris.splice(first)
  function divide(a,d,e,x,y,z){
    if(y&&z)tris.push(a,x,z,x,d,y,y,e,z,x,y,z)
    else if(y)tris.push(a,x,e,x,d,y,x,y,e)
    else if(z)tris.push(a,x,z,x,d,e,x,e,z)
    else tris.push(a,x,e,x,d,e)
  }
  for(let k=0;k<old.length;k+=3){
    const a=old[k],d=old[k+1],e=old[k+2]
    const x=edge.get(key(a,d)),y=edge.get(key(d,e)),z=edge.get(key(e,a))
    if(x)divide(a,d,e,x,y,z)
    else if(y)divide(d,e,a,y,z,x)
    else if(z)divide(e,a,d,z,x,y)
    else tris.push(a,d,e)
  }
}

// The reflective globe faces forward inside the socket, independently
// of the sweep of the temple. Turn a narrow lip over both lid margins.
// The creases follow the existing lash landmarks as the eyes change size.
function orbit(b,f,i,x,y){
  const px=Math.abs(-1774*b.finishData[4*i+2]-(f.female?450:1342))-(f.female?180:181)
  const py=887*b.finishData[4*i+3]-(f.female?254:232)
  const t=px/78,dx=x-f.eyesApart
  const upper=.17*(py+(f.female?19:13)-(f.female?35:30)*t*t+5*t)
  const lower=.17*((f.female?31:29)-8*t*(t+1)-py)
  const span=limit((1.21-Math.abs(t))*3.1)
  const fold=bell(upper+4.35,2.45),trough=bell(lower+3.9,2.5)
  const ridge=bell(upper+1.06,2.05),shelf=bell(lower+.82,1.8)
  const globe=bell(dx,18.6)*bell(y,11.25)
  const shadow=1-span*(.076*fold+.047*trough+.09*bell(upper-.3,1.15))
  for(let j=0;j<3;j++)b.color[3*i+j]*=shadow
  return (-.57+.18*dx)*globe+span*(.91*ridge+.89*shelf-.68*fold-.39*trough)
}

// Round the tip in front of the alar wings. The nostrils turn in and
// down, with a recess on either side of the columella. The philtrum and
// lip rolls stay on the same speech weights as the surrounding cheeks.
function lowerFace(b,f,i,x,y){
  const h=y/f.length,dx=x/f.nose
  const wing=bell(dx-14.2,4.4)*bell(h+40.8,6)
  const nostril=bell(dx-8.6,3.63)*bell(h+41.8,3.3)
  const alar=bell(dx-17.8,3.36)*bell(h+39.5,6.2)
  const tip=-bell(dx,9.6)*(1.16*bell(h+38.4,9.6)+(f.female?1.35:.58)*bell(h+24,11))
  const base=1.7*bell(dx,3.5)*bell(h+42.2,4.1)+1.24*bell(dx,10)*bell(h+45.2,4.2)
  const philtrum=bell(h+51,6.2)*(.58*bell(x-4.3,2.9)-.31*bell(x,3.1))
  const t=x/f.mouth,seam=h+62.6-f.smile*t*t
  const lip=bell(t,1.14),corner=bell(t-1,.29)*bell(seam,4.6)
  const roll=lip*(.56*bell(seam-4.5,4.1)+1.04*bell(seam+5.3,4.7)-1.12*bell(seam,2.45))
  const shadow=1-.26*nostril-.071*alar-.153*corner-.117*lip*bell(seam,1.98)
  for(let j=0;j<3;j++)b.color[3*i+j]*=shadow
  return tip+base+1.1*wing-1.75*nostril-1.22*alar+philtrum+roll-1.1*corner
}

// Grow short hairs on the cheek itself above the beard. The unused
// negative half of the cloth offset carries coverage in this region.
// Stop above the throat and leave both moving lips clear.
function whiskers(b,f,i,x,y,z){
  const h=y/f.length
  const line=74-14*limit((x-21)/11)-.7*Math.max(0,x-34)
  const jaw=limit((11.5-h-line)/17)
  const lip=limit(limit((x-f.mouth+5)/8)+limit((Math.abs(h+63)-5)/5))
  const side=bell(x-f.mouth-3.7,12)*bell(h+61,17)
  const upper=bell(h+53.3,7.3)*limit((31-x)/11)
  const roots=Math.max(jaw,.94*side,.57*upper)*lip*limit((z-16)/19)
  if(roots>0)b.uv[2*i+1]=-1-roots*(f.beard?.97:.47)
}

export function heroFace(b,f,grid,first,complexion){
  const centre=b.fit('Head',0,1640,0),scale=.57+.43*b.scale
  detail(b,f,grid,centre,scale,first,complexion)
  const normals=[]
  for(let i=grid[0][0];i<b.points.length;i++){
    const p=b.points[i],y=(p.y-centre.y)/scale,z=(p.z-centre.z)/scale
    if(y>37||y< -93||z<16)continue
    const x=Math.abs(p.x-centre.x)/scale,s=Math.sign(p.x-centre.x)
    // Mark only the movable facial surface. The throat, ears and rear
    // head retain the ordinary offset shared with the neck texture.
    if(z>=55)b.uv[2*i+1]=-1
    if(f.stubble&&y< -21)whiskers(b,f,i,x,y,z)
    if(z<55||y< -86)continue
    const temple=bell(x-54,17)*bell(y-10,23)
    const inner=bell(x-f.eyesApart+8,15)*bell(y-f.brow,11)
    const brow=bell(x-f.eyesApart,21)*bell(y-f.brow,9.5)
    const cheek=bell(x-39,22)*(.91*bell(y+22,17)-1.32*bell(y+46,21))
    const bridge=2.2*bell(x,11)*bell(y-2,15)+1.3*bell(x-12,8)*bell(y-4,13)+
      (f.female?3.3:1.8)*bell(x,12.2)*bell(y+15,17.8)
    const crease=bell(x-7,4)*bell(y-18,13)
    let depth=brow-1.54*temple-1.1*bell(x,13)*bell(y-13,18)+cheek-bridge-.67*crease
    // Ease one inner brow a little higher, without moving the lashes.
    b.finishData[4*i+3]+=inner*s*4.8/887
    if(y> -19&&y<23)depth+=orbit(b,f,i,x,y)
    if(y< -10&&x<37)depth+=lowerFace(b,f,i,x,y)
    p.z+=scale*depth*limit((z-55)/18)
    normals[i]=v()
  }
  // Rebuild the tangents on the fitted topology. Preserve the broad
  // cheek shading where the detailed region meets the coarser temples.
  const a=v(),d=v(),tri=b.triangles
  for(let k=first;k<tri.length;k+=3){
    const i=tri[k],j=tri[k+1],m=tri[k+2]
    if(!normals[i]&&!normals[j]&&!normals[m])continue
    a.subVectors(b.points[m],b.points[i]).cross(d.subVectors(b.points[j],b.points[i])).normalize()
    normals[i]?.add(a)
    normals[j]?.add(a)
    normals[m]?.add(a)
  }
  normals.forEach((n,i)=>{
    const z=(b.points[i].z-centre.z)/scale
    b.normals[i].lerp(n.normalize(),.84*limit((z-58)/23)).normalize()
  })
}

// The hollow inside the outer rim bends round the fork of the
// antihelix. Keep the original lobule and attachment to the skull.
export function earFolds(b,f,rows,s){
  function crease(r,inner){
    return rows[r].map((a,j)=>{
      const d=rows[r+1][j],i=b.add('Head',f.skin,0,1640,0)
      const p=b.points[i].lerpVectors(b.points[a],b.points[d],.48)
      const strength=inner?bell(j-6,3.18)+.68*bell(j-2.1,1.5):bell(j-4.4,5.1)
      p.x+=s*(inner?1.74:-2.64)*strength
      p.z-=inner?strength:0
      const shade=.5*(1+(inner?.14:-.27)*strength)
      for(let k=0;k<3;k++)b.color[3*i+k]=shade*(b.color[3*a+k]+b.color[3*d+k])
      for(let k=0;k<4;k++)b.finishData[4*i+k]=.5*(b.finishData[4*a+k]+b.finishData[4*d+k])
      return i
    })
  }
  const outside=crease(2,false),inside=crease(3,true)
  rows.splice(3,1,outside,rows[3],inside)
}
