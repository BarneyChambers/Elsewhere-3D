import {mix,v} from '../infected-form.js'
import {muscle} from './physique.js'
import {bendSection} from './hands.js'
import {clawLiner,gloveTurn,knuckleGuards,glovePocket,pocketFor} from './glove-fit.js'

// Distance from the wrist, centre of the metacarpals, width and depth,
// heel of the palm. The fingers continue the same surface as the wrist.
const palm=[
  [10,2,1,30,22,23],[23,6,2,31,20,22],[39,11,4,34,19,21],
  [56,16,6,37,17,20],[71,20,7,39,16,19],[81,23,8,40,15,18],[89,26,8,40,14,16]
]
// Root position, span, half thickness, resting curl, spread and the
// extra pad displacement across the palm at a fully closed fist.
const digits=[
  [30,98,37.8,76,9.97,-2,.46,5,-2.83],[31,99,17,80.5,10.1,9,.09,5,-.73],
  [29,96,-3.1,74.3,9.43,15,.06,1,.76],[24.8,89,-21.7,61.5,8.47,16,-.4,2,2]
]
// Stations around the two folds, at the cuticle and around the free edge.
// Each row gives progress, back of finger, relative radius and turn.
const phalanges=[
  [0,0,1.14,0],[.129,3.6,1.017,.41],[.263,6.6,.947,.82],
  [.369,8.4,.958,1.05],[.432,8.9,1,1.23],[.515,8,.913,1.478],
  [.634,5.7,.802,1.727],[.702,3.8,.851,1.891],[.76,2,.811,2.036],
  [.804,.7,.804,2.13],[.908,-2.5,.794,2.244],[.955,-4,.711,2.26],
  [.985,-4.9,.47,2.26],[1,-5.4,0,2.26]
]
const covered=new Set([0,1,2,4,5,6,7,9,10,12,13])
// Thenar pad, thumb joint and tip. The radial edge turns onto the nail.
const thumb=[
  [-12,54,44,17,18,.79],[-15,71,50,15.7,16,.61],
  [-16,82,54,13.3,13.4,.49],[-16,91,56,12.2,11.7,.35],[-15,97,57,12,11.1,.19],
  [-13,102,58,11.4,10.6,.08],[-11,106,58.6,10.8,10.3,-.01],[-8,113,58.4,10,10,-.12],
  [-6,117,57.8,8.6,8.4,-.18],[-5,119.5,57,5.4,5,-.21],[-4.6,121,56,0,0,0]
]
const shade=(a,b,t)=>{
  const channel=k=>Math.round(mix((a>>k)&255,(b>>k)&255,t))
  return channel(16)*65536+channel(8)*256+channel(0)
}
const loop=(n,fn)=>Array.from({length:n},(_,k)=>fn(k))
const rotate=(row,n)=>row.slice(n).concat(row.slice(0,n))

// At a firm fist the finger pads gather and the thumb comes across
// the index. Store the transverse displacement in the two unused
// print coordinates. Zero elsewhere selects the usual curl alone.
function gather(b,row,x,z){
  for(const i of row){
    b.texels[i*2]=Math.round((.5+x/80)*65535)
    b.texels[i*2+1]=Math.round((.5+z/80)*65535)
  }
}

// Bridge two rings without introducing a subdivision on the already
// skinned edge. Equal resolution along the fingers uses the usual join.
function bridge(b,a,d){
  const n=a.length,m=d.length
  for(let i=0,k=0;i<n||k<m;){
    const top=a[i%n],bottom=d[k%m]
    if((2*i+1)*m<=(2*k+1)*n)b.triangles.push(a[++i%n],top,bottom)
    else b.triangles.push(bottom,d[++k%m],top)
  }
}

class Hand{
  constructor(b,g,s,j,glove){
    this.b=b
    this.j=j
    this.side=s
    this.glove=glove
    this.pocket=pocketFor(g.id)
    this.count=glove?8:12
    const {fat,strong}=b.person.physique
    this.size=(b.person.female?.935:1)+.03*fat
    this.scale=(.52+.48*b.scale/b.width)*this.size
    this.tone=1+.23*strong-.54*fat
    this.color=g.color
    this.warm=glove?g.color:shade(g.color,0xc26951,.16)
    this.pad=glove?shade(g.color,0x15100c,g.material==='leather'?.24:.04):shade(g.color,0xf4b79b,.176)
    this.nail=shade(g.color,0xeeb7ac,.57)
    this.edge=shade(g.color,0xffe9d8,.67)
  }
  // Local millimetres. Positive x is dorsal, d is along the middle
  // finger and z points towards the thumb on either side.
  point(x,d,z,color=this.color,light=1){
    const t=d+Math.max(0,d-61)*(this.size-1)*.6
    const i=this.b.add(this.j,color,this.side*(362+x),860-t,27+(z-7)*this.size,light)
    if(!this.glove&&(color===this.nail||color===this.edge))this.b.finishData[4*i+1]=.309
    return i
  }
  wrist(){
    const {b,side:s}=this
    if(this.glove)return gloveTurn(b,s,b.g)
    const seam=b.wrists?.[s]
    if(seam){
      const [front,rear]=seam
      const row=front.concat(rear.slice(1,-1).reverse())
      const rim=rotate(row,Math.floor(row.length/4))
      if(!b.texels[2*rim[0]])return rim
      // The arm swatch ends here. Split the print seam to stop the
      // atlas filtering across the palm. Retain position and skinning.
      this.arm=rim
      return rim.map(i=>{
        const j=b.pin(b.points[i].clone(),b.rig.slice(4*i,4*i+4),0,1,0,b.offset)
        b.paint(this.color,1)
        b.normals[j].copy(b.normals[i])
        return j
      })
    }
    // A long, loose sleeve overlaps the base of the hand.
    const ring=loop(16,k=>this.point(26*Math.sin(k*Math.PI/8),-6,31*Math.cos(k*Math.PI/8)))
    b.fan(ring)
    return ring
  }
  palm(){
    const {b,tone,scale,glove}=this
    const rim=this.wrist()
    if(glove&&b.g.id==='dinoClaws'){
      clawLiner(this,rim)
      return rim
    }
    const start=b.triangles.length
    const n=4*this.count-12
    const lining=glove&&!this.pocket?3:0
    const armour=glove&&(b.g.id==='gauntlets'||b.g.id==='tacticalGloves')
    const grid=(this.pocket?.palm||palm).map(([t,x,z,w,back,inside],r)=>{
      const count=r?n:n/2
      return loop(count,k=>{
        const col=k>count/2?k-count:k
        if(r>1&&r<4&&col<0&&col> -4)return null
        if(armour&&r===5&&k>0&&k<10&&k%2===0)return null
        const u=Math.abs(col)*2/count,inner=col<0
        const f=mix(Math.cos(Math.PI*u),1-2*u,.61*r/6)
        const h=Math.sqrt(1-f*f)
        const taper=muscle(t-82,50)
        const hollow=muscle(u-.52,.28)*muscle(t-62,34)
        const mound=muscle(u-.255,.231)*muscle(t-49,45)
        const heel=muscle(u-.79,.173)*muscle(t-64,43)
        let ridge=0
        for(const digit of digits)ridge+=muscle(f*w-(digit[2]-7)*mix(.43,1,r/6),r>4?9.6:6.9)
        const knuckle=ridge*taper*tone
        const relief=this.pocket?0:inner?9*mound+4*heel-5*hollow:(r===6?2.94:1.67)*knuckle
        const radius=(inner?inside:back)+lining+relief
        const dx=(inner?-1:1)*scale*Math.pow(h,.76)*radius
        const rise=(r/6)**3*(1.8*f-7*Math.max(0,-f)**2)
        const saddle=r===4?7*muscle(col+2,3.7):0
        const d=t+rise-(inner?0:1.3*knuckle)-saddle
        const colr=inner?this.pad:r===6&&ridge>.34?this.warm:this.color
        const light=inner?1-.078*hollow+.032*heel:
          1+.036*knuckle-.061*(1-ridge)*taper
        return this.point(x+dx-7*Math.max(0,-f)**2*taper,d,z+f*(w+lining),colr,light)
      })
    })
    bridge(b,rim,grid[0])
    bridge(b,grid[0],grid[1])
    for(let r=2;r<grid.length;r++)b.join(grid[r-1],grid[r],false,k=>
      r<=4&&k>=n-4||armour&&r>4&&k>=1&&k<9)
    if(armour)knuckleGuards(b,this.side,grid)
    const at=(i,k)=>grid[i].at(k)
    const opening=[at(1,-2),at(1,-1),at(1,0),at(2,0),at(3,0),at(4,0),
      at(4,-1),at(4,-2),at(4,-3),at(4,-4),at(3,-4),at(2,-4),at(1,-4),at(1,-3)]
    this.thumb(opening,start)
    if(this.pocket)glovePocket(this,grid.at(-1))
    else this.fingers(grid.at(-1))
    return rim
  }
  // The last palm loop forks at the three webs. The sides of
  // neighbouring roots share two edges, closing the palm there.
  fingers(palm){
    const {b,count:n,scale,glove}=this
    const half=n/2
    const back=[],inside=[]
    let previous
    for(const [i,[x,d,z,,radius]] of digits.entries()){
      const w=radius+(glove?1.04:0),a=glove?1.067:1
      const base=loop(n,k=>{
        if(i&&Math.min(n-k,k)<=1)return previous[(half-k+n)%n]
        const theta=2*Math.PI*k/n
        const web=i<3&&Math.abs(k-half)<=1
        const next=digits[i+1]
        const y=web?(d+next[1])*.5+2.6:d
        const depth=web?(z+next[2])*.5:z+Math.cos(theta)*radius*1.097
        const offset=web?(x+next[0])*.5:x
        const top=k<half
        const v=Math.sin(theta)
        const peak=Math.abs(v)**2
        const height=web?k===half?0:top?6:-6.4:v*(w+2.08)
        return this.point(offset+height*scale,y-v*2.29,7+(depth-7)*a,
          top?this.warm:this.pad,web?.807:.923+.11*peak)
      })
      back.push(...base.slice(i?2:0,i===3?half+1:half))
      inside.unshift(...base.slice(half+1,i?n-1:n))
      previous=base
      this.finger(base,i,7+(z-7)*a,w)
    }
    b.join(palm,back.concat(inside))
  }
  // Inset the plate directly in the fingertip. Its bed, side walls
  // and trimmed free edge turn about the same hinge as the pad.
  surface(k,row){
    const n=this.count,angle=k*2*Math.PI/n
    const t=Math.min(k,n-k),top=Math.cos(angle)
    const pad=top<0
    if(this.glove||row<8||row>=12||t>2)return [top,Math.sin(angle),pad?this.pad:this.color,1]
    const edge=row===11
    const width=(row===8?.42:row===9?.482:edge?.51:.569)*Math.min(1,t)+(t===2?.156:0)
    const z=Math.sign(Math.sin(angle))*width
    const x=1-.44*width*width+(row===8?-.041:t===2?-.068:edge?.082:.048)
    return [x,z,row===8||t===2?this.warm:edge?this.edge:this.nail,row===8?.87:t===2?.902:1]
  }
  finger(base,i,z,radius){
    const {b,side,scale,glove,count:n}=this
    const [x,d,,len,,bend,spread,pressure,across]=digits[i]
    const turnScale=1-.006*bend-(i===3?glove?.158:.135:0)
    const pad=pressure+14*(b.scale/b.width-.93)+(glove?2:5)
    const path=phalanges.map(([t,l,r,turn])=>
      [x+l-bend*t*t,d+len*t,z+spread*t,radius*r,turn*turnScale])
    let previous=base,dx=0,dy=0,mx=0,my=0
    let first=b.points[base[0]],last=b.points[base[n/2]]
    let cx=(first.x+last.x)*.5,cy=(first.y+last.y)*.5,prior=0
    for(let r=1;r<path.length;r++){
      if(glove&&!covered.has(r))continue
      const [x,d,z,w,turn]=path[r],a=path[r-1],end=path[r+1]||path[r]
      const theta=Math.atan2(end[0]-a[0],end[1]-a[1])
      const cos=Math.cos(theta),sin=Math.sin(theta)
      const crease=r===4||r===7
      const width=r===1?glove?.924:.966:r===4&&glove?.957:1
      const row=loop(w?n:1,k=>{
        const [dorsal,across,color,shade]=this.surface((k+3*n/4)%n,r)
        const inner=dorsal<0
        const light=crease?inner?.82:.978:r===1?.96:1
        const h=scale*w*dorsal*(inner?crease?.92:i===3&&r===3?.957:1.06:1)
        return this.point(x+h*cos,d-h*sin,z-w*across*width,
          crease?this.warm:color,light*shade)
      })
      if(w)b.join(previous,row)
      else for(let k=0;k<n;k++)b.triangles.push(previous[(k+1)%n],previous[k],row[0])
      // Integrate the turned centreline. Skinning happens after the
      // curl, so the span and radius here are already fitted to the rig.
      first=b.points[row[0]]
      last=b.points[row[w?n/2:0]]
      const u=(first.x+last.x)*.5,t=(first.y+last.y)*.5
      const angle=(prior+turn)*.5,c=Math.cos(angle)-1,s=side*Math.sin(angle)
      dx+=c*(u-cx)+s*(t-cy)
      dy+=c*(t-cy)-s*(u-cx)
      // At half curl the sum of several joint rotations follows a
      // shallower arc than a single end joint. Fit the sagitta of
      // the load-bearing path to keep the intermediate grip compact.
      const l=Math.cos(angle*.5)-1,h=side*Math.sin(angle*.5)
      mx+=l*(u-cx)+h*(t-cy)
      my+=l*(t-cy)-h*(u-cx)
      const fitted=4*Math.atan(2*side*(dx*my-dy*mx)/(dx*dx+dy*dy))
      const close=phalanges[r][0]
      bendSection(b,side,row,mix(turn,fitted,.72),u,t,dx,dy)
      gather(b,row,side*pad*close**3,across*close**2)
      cx=u;cy=t;prior=turn
      previous=row
    }
  }
  thumb(opening,start){
    const {b,side,glove,scale,count:n}=this
    let previous=opening
    for(const [r,[x,d,z,w,h,lean]] of (this.pocket?.thumb||thumb).entries()){
      if(glove&&!this.pocket&&(r===3||r===8))continue
      const row=loop(w?n:1,k=>{
        const [up,across,color,shade]=this.surface(k,r+3)
        const a=up*(h+(glove&&w?1:0))
        const u=across*(w+(glove&&w?1:0))
        return this.point(x+scale*(.96*u-.24*a),d-lean*a+.23*lean*u,
          z+(glove?3.8:0)+Math.sqrt(1-lean*lean)*(.96*a+.24*u),r===4?this.warm:color,shade*(r===4?.906:1))
      })
      if(!r)bridge(b,previous,row)
      else if(w)b.join(previous,row)
      else for(let k=0;k<n;k++)b.triangles.push(previous[(k+1)%n],previous[k],row[0])
      if(r===1)roundWeb(b,start,opening.concat(previous))
      if(this.pocket&&r>1){
        const t=(r-1)/(this.pocket.thumb.length-2)
        const p=b.points[row[0]],q=b.points[row[w?n/2:0]]
        const reach=b.g.id==='boxingGloves'?5:23
        bendSection(b,side,row,.48+.05*t,(p.x+q.x)*.5,(p.y+q.y)*.5,-side*reach*t,8*t)
      }else if(r>1){
        const p=b.points[row[0]],q=b.points[row[w?n/2:0]]
        const f=(d-71)/50
        bendSection(b,side,row,.48+.056*f,(p.x+q.x)*.5,(p.y+q.y)*.5,
          -side*6.2*f**1.7,6.8*f**1.25)
        const across=(glove?3.9:.5)+18*(b.scale/b.width-.93)
        gather(b,row,-side*across*f,-28*f**1.32)
      }
      previous=row
    }
  }
}

// Round the thumb saddle without relaxing the finger anchors or
// changing the measured cuff. Only the two static loops can move.
function roundWeb({points,triangles},start,ids){
  const around=new Map(ids.map(i=>[i,{centre:v(),neighbours:[]}]))
  for(let k=start;k<triangles.length;k++){
    const site=around.get(triangles[k])
    if(site)site.neighbours.push(points[triangles[k%3===2?k-2:k+1]])
  }
  for(let pass=0;pass<3;pass++){
    for(const {centre,neighbours} of around.values()){
      centre.set(0,0,0)
      for(const p of neighbours)centre.add(p)
      centre.multiplyScalar(1/neighbours.length)
    }
    for(const [i,{centre}] of around)points[i].lerp(centre,.51)
  }
}

// Angle-weighted normals follow the joined webs and thumb saddle. The
// two hands are mirrored in pattern space, including the winding.
function smooth({points,triangles,normals},start,side){
  const a=v(),d=v(),cross=v()
  for(let k=start;k<triangles.length;k+=3){
    const i=triangles[k],j=triangles[k+1],m=triangles[k+2]
    a.subVectors(points[j],points[i])
    d.subVectors(points[m],points[i])
    cross.crossVectors(a,d).multiplyScalar(side)
    const u=a.length(),t=d.length(),w=points[m].distanceTo(points[j])
    normals[i].addScaledVector(cross,1/(u*t))
    normals[j].addScaledVector(cross,1/(u*w))
    normals[m].addScaledVector(cross,1/(t*w))
  }
}

export function heroHand(b,g,s,j,glove=false){
  const start=b.points.length,first=b.triangles.length
  const hand=new Hand(b,g,s,j,glove)
  const rim=hand.palm()
  smooth(b,first,s)
  for(let i=start;i<b.normals.length;i++)b.normals[i].normalize()
  for(const i of rim)b.normals[i].normalize()
  if(hand.arm)for(const [k,i] of hand.arm.entries())b.normals[i].copy(b.normals[rim[k]])
  const seam=!glove&&b.wrists?.[s]
  if(seam)for(const k of [0,seam[0].length-1])b.normals[seam[1][k]].copy(b.normals[seam[0][k]])
}
