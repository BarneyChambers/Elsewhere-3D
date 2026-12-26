import {roll} from '../geo.js'
import {v} from '../infected-form.js'
import {limit} from './tailor.js'

const bell=(x,r)=>Math.max(0,1-(x/r)**2)**2

// Interpolate one comb line, preserving the print, skin under the
// roots and jaw weight. Shorten the tangents at an exposed boundary.
function between(b,f,a,d,prev=a,next=d){
  const i=b.add('Head',f.hair,0,1640,0)
  b.points[i].addVectors(b.points[a],b.points[d]).multiplyScalar(9/16)
    .addScaledVector(b.points[prev],-1/16).addScaledVector(b.points[next],-1/16)
  b.normals[i].addVectors(b.normals[a],b.normals[d]).normalize()
  b.lids[2*i+1]=.5*(b.lids[2*a+1]+b.lids[2*d+1])
  for(let j=0;j<3;j++){
    b.color[3*i+j]=.5*(b.color[3*a+j]+b.color[3*d+j])
    b.finishData[4*i+1+j]=.5*(b.finishData[4*a+1+j]+b.finishData[4*d+1+j])
  }
  b.uv[2*i+1]=b.uv[2*a+1]
  for(let j=0;j<2;j++)b.texels[2*i+j]=Math.round(.5*(b.texels[2*a+j]+b.texels[2*d+j]))
  return i
}

function courses(b,f,rows,count){
  const out=[rows[0]]
  for(let r=1;r<rows.length;r++){
    const a=rows[r-1],d=rows[r]
    if(r<=count)out.push(a.map((i,k)=>between(b,f,i,d[k],rows[r-2]?.[k],rows[r+1]?.[k])))
    out.push(d)
  }
  return out
}

function comb(b,i,shift,shade){
  const j=4*i
  const a=Math.atan2(b.finishData[j+2]+2,b.finishData[j+3])+shift
  b.finishData[j+2]=Math.sin(a)-2
  b.finishData[j+3]=Math.cos(a)
  for(let k=0;k<3;k++)b.color[3*i+k]*=shade
}

// Taper a narrow group out of an existing lock. Sink the root, keep
// the same skin and comb coordinates, and let the final millimetres
// stray over the cut line. Interpolate the jaw weight at every station.
function wisp(b,f,from,to,k,key,length,coverage){
  const j=(k+1)%from.length
  const a=from[k],d=from[j],e=to[k],h=to[j]
  const drift=(roll(b.seed,key)-.5)*.48
  const u=.23+.54*roll(b.seed,key+1)
  const half=(.24+.56*roll(b.seed,key+2))/Math.max(2,b.points[a].distanceTo(b.points[d]))
  const lift=(.31+.69*roll(b.seed,key+3))*length
  const tone=.87+.34*roll(b.seed,key+4)
  const start=b.points.length
  for(let step=0;step<5;step++){
    const t=(step>>1)*.5
    const along=limit(u+drift*t+(step%2?1:-1)*(1-t*t)*half)
    const i=b.add('Head',f.hair,0,1640,0,0)
    const p=b.points[i].setScalar(0),normal=b.normals[i]
    b.finishData.fill(0,4*i+1,4*i+4)
    for(const l of [a,d,e,h]){
      const w=(l===a||l===e?1-along:along)*(l===a||l===d?1-t:t)
      p.addScaledVector(b.points[l],w)
      normal.addScaledVector(b.normals[l],w)
      b.lids[2*i+1]+=w*b.lids[2*l+1]
      for(let c=0;c<3;c++){
        b.finishData[4*i+1+c]+=w*b.finishData[4*l+1+c]
        b.color[3*i+c]+=tone*w*b.color[3*l+c]
      }
    }
    p.addScaledVector(normal.normalize(),t?lift*(.44+.56*t):-.68)
    p.y-=lift*.61*t*t
    b.finishData[4*i+1]=Math.max(coverage,b.finishData[4*i+1])
    b.uv[2*i+1]=b.uv[2*a+1]
    b.texels[2*i]=b.texels[2*a]
    b.texels[2*i+1]=b.texels[2*a+1]
  }
  b.triangles.push(start,start+1,start+2,start+2,start+1,start+3,start+2,start+3,start+4)
}

export function fineHairline(b,f,rows,count){
  const n=rows[0].length
  if(count){
    for(let j=0;j<count;j++){
      const k=(n+Math.floor(24*(j+.5)/count)-12)%n
      wisp(b,f,rows[1],rows[0],k,16100+11*j,1.54,-.054)
    }
    return
  }
  for(let k=0;k<n;k++){
    const side=Math.min(k,n-1-k)
    if(side<11)wisp(b,f,rows[1],rows[0],k,16100+11*k,1.54,-.054)
  }
}

// Fit the narrow locks in front of each ear to the actual cheek. The
// original width alone misses the change of jaw angle and cheekbone.
export function templeLock(b,skin,rows){
  const origin=b.fit('Head',0,1640,0),size=.57+.43*b.scale
  const side=Math.sign(rows[0][3])
  const point=(r,k)=>b.points[skin[r].at(side*k)]
  for(const row of rows){
    const tip=limit(-row[0]/32)
    if(row[0]>15)continue
    row[0]*=.76
    row[4]+=1.1*tip*tip-2.4*bell(tip-.52,.57)
    const y=origin.y+size*row[0],z=origin.z+size*row[4]
    let r=1
    while(point(r,7).y<y)r++
    const t=(y-point(r-1,7).y)/(point(r,7).y-point(r-1,7).y)
    const front=v().lerpVectors(point(r-1,7),point(r,7),t)
    const back=v().lerpVectors(point(r-1,8),point(r,8),t)
    const x=back.x+(front.x-back.x)*(z-back.z)/(front.z-back.z)
    row[3]=(x-origin.x)/size+side*(.21+.49*tip)
  }
}

// Keep the comb moving forward over a receding temple. Severe sweeps
// can reverse two neighbouring longitudes and produce a mirror seam.
// Share the available arc according to the fitted chord lengths, while
// preserving a complete turn and the direction of the centre lock.
function spaceLocks(b,rows,sweep){
  const n=rows[0].length,tau=2*Math.PI
  const arc=new Float32Array(n)
  const angle=i=>Math.atan2(b.finishData[i*4+2]+2,b.finishData[i*4+3])
  for(let r=1;r<rows.length;r++){
    const row=rows[r]
    let length=0,total=0
    for(let k=0;k<n;k++){
      arc[k]=b.points[row[k]].distanceTo(b.points[row[(k+1)%n]])
      length+=arc[k]
    }
    let a=angle(row[0])
    for(let k=0;k<n;k++){
      const d=angle(row[(k+1)%n])
      const spread=tau*arc[k]/length
      const turn=(d-a+3*Math.PI)%tau-Math.PI
      arc[k]=Math.max(.43*spread,.67*turn+.33*spread)
      total+=arc[k]
      a=d
    }
    // With fewer courses, reversing the sweep over the crown makes a
    // visible zigzag. Carry the turn through the apex as one spiral.
    if(sweep){
      const t=limit(2*r/(rows.length-1)-1)
      a+=sweep*t*(.34+.66*t)
      b.finishData[4*row[0]+2]=Math.sin(a)-2
      b.finishData[4*row[0]+3]=Math.cos(a)
    }
    for(let k=1;k<n;k++){
      a+=tau*arc[k-1]/total
      const j=4*row[k]
      b.finishData[j+2]=Math.sin(a)-2
      b.finishData[j+3]=Math.cos(a)
    }
  }
}

// Sculpt the sweep on one continuous scalp. Vary the lift across
// locks, following the same direction as the highlights in the print.
// Retain every edge vertex where the hair meets the skin, sideburns,
// or a second moving section hanging over the shoulders.
export function heroCrown(b,f,rows,covered,falling,gathered){
  const swept=['quiff','part','pompadour','pixie'].includes(f.hairstyle)
  const short=covered||f.hairstyle==='crop'||f.hairstyle==='fade'
  const centre=b.fit('Head',0,1640,0),size=.57+.43*b.scale
  const phase=roll(b.seed,13144)*Math.PI*2
  const out=b.hero?courses(b,f,rows,covered?2:rows.length):rows
  const end=covered?(b.hero?4:2):out.length-1
  for(let r=1;r<end;r++){
    const t=r/end,pitch=Math.sin(Math.PI*t)
    out[r].forEach((i,k)=>{
      const p=b.points[i],j=i*4
      const x=(p.x-centre.x)/(size*85),z=(p.z-centre.z)/(size*100)
      const side=Math.min(k,out[r].length-k)
      const temple=bell(side-15.8,7)
      const front=limit((z-.12)*1.6),rear=limit((-z-.41)*2.1)
      if(covered&&!rear)return
      const angle=Math.atan2(b.finishData[j+2]+2,b.finishData[j+3])
      const turn=gathered?.335:falling?.061:.214
      const flow=pitch*(front*f.part*(swept?.126:.055)-turn*x*temple+rear*.077*f.part)
      const a=angle+flow
      const wave=Math.sin(8*a+phase-.74*t)+.51*Math.sin(13*a-phase+1.27*t)
      const depth=short?.65:falling?1.18:swept?2.56:1.76
      const lift=depth*wave*pitch
      const volume=swept?front*bell(t-.44,.48):0
      const part=volume*bell(x*f.part-.45+.24*t,.157)
      const roll=volume*bell(x*f.part+.2,.79)
      p.x+=size*(.75*x*lift-f.part*(6.8*roll+1.9*part))
      const taper=b.performance?limit((1-t)*3.3):1
      p.y+=size*(lift*t+6.1*roll-1.8*part-(swept?4.6*bell(t-.73,.64)*taper:0))
      p.z+=size*(.92*z*lift+2.83*roll-1.57*part+1.71*volume)
      // Short, finer roots on the nape soften the line behind the ears.
      if(!falling&&!gathered)b.finishData[j+1]-=rear*bell(t,.35)*(.074+.043*wave)
      const root=bell(t,.41)*(.17+.13*front)
      comb(b,i,flow,1+.076*wave*pitch-.18*part+.071*roll-root)
    })
  }
  spaceLocks(b,out,b.performance&&swept&&!covered?.58*f.part:0)
  return out
}

// More closely spaced meridians let the beard roll over the chin
// without a faceted edge. Keep both roots shared with the sideburn
// and blend their normals on the original seam in the portrait cage.
export function heroBeard(b,f,rows){
  const centre=b.fit('Head',0,1640,0),size=.57+.43*b.scale
  const phase=roll(b.seed,14412)*Math.PI*2
  const out=b.hero?rows.map(row=>{
    const result=[row[0]]
    for(let k=1;k<row.length-2;k++){
      result.push(row[k],between(b,f,row[k],row[k+1],row[k-1],row[k+2]))
    }
    result.push(row.at(-2),row.at(-1))
    return result
  }):rows
  const n=out[0].length
  for(let r=0;r<out.length;r++)for(let k=2;k<n-2;k++){
    const i=out[r][k],p=b.points[i],j=i*4
    const t=r/8,x=(p.x-centre.x)/(size*70)
    const edge=limit(Math.min(k-1,n-k-2)*.42)
    const drift=-.27*x*Math.sin(3.62*t)*edge
    const a=Math.atan2(b.finishData[j+2]+2,b.finishData[j+3])+drift
    const wave=Math.sin(11*a+phase+2.7*t)+.51*Math.sin(17*a-phase-4.3*t)
    const height=bell(t-.49,.47)*edge
    p.addScaledVector(b.normals[i],size*(1.46*wave*height-.67*edge*bell(t,.28)))
    comb(b,i,drift,1+.108*wave*height)
    if(r===0)b.finishData[j+1]=-.184+.032*wave
    else if(r<3)b.finishData[j+1]+=.028*wave*edge*bell(t,.4)
  }
  const axis=v(),across=v()
  for(let r=1;r<out.length-1;r++)for(let k=2;k<n-2;k++){
    const i=out[r][k],normal=b.normals[i]
    axis.subVectors(b.points[out[r+1][k]],b.points[out[r-1][k]])
    across.subVectors(b.points[out[r][k+1]],b.points[out[r][k-1]])
    axis.cross(across).normalize()
    if(axis.dot(normal)<0)axis.negate()
    normal.lerp(axis,.55).normalize()
  }
  if(b.hero)for(let k=2;k<n-3;k++){
    wisp(b,f,out[3],out[5],k,17200+11*k,1.96,.19)
    wisp(b,f,out[5],out[6],k,17800+11*k,1.67,.19)
  }
  return out
}

export function moustache(b,f,bands){
  const out=courses(b,f,bands,3).map((row,r)=>{
    const line=[]
    for(let j=0;j<row.length-1;j++){
      const i=between(b,f,row[j],row[j+1],row[j-1],row[j+2])
      const tip=bell(r-5.8,2.7)
      b.points[i].y+=tip*(roll(b.seed,15400+j)-.5)*1.8
      line.push(row[j],i)
    }
    line.push(row.at(-1))
    return line
  })
  for(let k=0;k<out[0].length-1;k++){
    wisp(b,f,out[3],out[6],k,18300+11*k,1.24,-.045)
  }
  return out
}
