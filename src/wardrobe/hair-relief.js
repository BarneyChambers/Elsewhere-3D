import {roll} from '../geo.js'
import {limit} from './tailor.js'

const bell=(x,r)=>Math.max(0,1-(x/r)**2)**2

// Reserve the print channels for skin under the roots. A constant radius
// in metres keeps the same strand of hair all the way to the tip.
export function grain(b,i,angle,t,radius,skin){
  b.finishData[4*i+1]=t
  b.finishData[4*i+2]=Math.sin(angle)-2
  b.finishData[4*i+3]=Math.cos(angle)
  b.uv[2*i+1]=radius*.001
  b.texels[2*i]=(skin>>16&255)*128
  b.texels[2*i+1]=(skin>>8&255)*257
}

// Establish the masses before generating normals. Follow the same angular
// coordinate as the comb in the material, so that the locks keep their
// highlights as the head turns. Do not move the fitted roots or the hem.
export function sweepCrown(b,f,rows,falling){
  const {hairstyle:cut,part}=f
  const lift=cut==='quiff'||cut==='pompadour'
  const parted=lift||cut==='part'||cut==='pixie'
  const short=cut==='fade'||cut==='crop'
  const curled=cut==='coils'||cut==='curls'
  const centre=b.fit('Head',0,1640,0),unit=.57+.43*b.scale
  const phase=roll(b.seed,5750)*Math.PI*2
  const scale=short?.63:curled?3.2:1.72
  for(let r=0;r<rows.length;r++){
    const t=r/(rows.length-1),pitch=Math.sin(t*Math.PI)
    for(const i of rows[r]){
      const p=b.points[i],j=i*4
      const x=(p.x-centre.x)/(unit*85),z=(p.z-centre.z)/(unit*100)
      const front=limit((z-.12)*1.7),rear=limit((-z-.32)*2.4)
      const a=Math.atan2(b.finishData[j+2]+2,b.finishData[j+3])
      const turn=.17*Math.sin(4.91*t)+.13*t+.038*Math.sin(4*a+6.7*t)
      const comb=a+rear*part*(short?.41:1)*turn+.039*pitch*Math.sin(5*a-8*t)
      const lock=Math.sin(9*comb+phase-1.6*t)+.58*Math.sin(15*comb-phase+1.2*t)
      const depth=scale*(pitch+.16*t*t)*lock
      // A swept forelock and a shallow part on the opposite side.
      // Move the crest laterally as it rises above the brow.
      const wave=parted?front*bell(t-.59,.57)*bell(part*x+.31,.89):0
      const split=parted?front*pitch*bell(part*x-.49+.26*t,.24):0
      const rise=(lift?7.4:5)*wave-5.4*split
      p.x+=unit*(depth*x-part*(lift?11:5)*wave)
      p.z+=unit*(depth*z+rise*.62)
      p.y+=unit*(depth*t+rise+.66*t*pitch*lock)
      const shade=1+.069*lock*pitch-.23*split+.064*wave
      for(let c=0;c<3;c++)b.color[3*i+c]*=shade
      if(comb!==a){
        b.finishData[j+2]=Math.sin(comb)-2
        b.finishData[j+3]=Math.cos(comb)
      }
      // Let a few sections taper lower behind the ear, without moving
      // the actual edge away from the skull.
      if(!falling&&r===1)b.finishData[j+1]+=.015*lock
    }
  }
}

// Close the crown around the last course's centre. Spanning the whole
// dome with a fan anchored at the forehead sends every strand across it.
export function crownTip(b,f,row){
  const tip=b.add('Head',f.hair,0,1640,0,1.08)
  const p=b.points[tip].setScalar(0)
  for(const i of row)p.add(b.points[i])
  p.multiplyScalar(1/row.length)
  p.y+=1.8
  b.normals[tip].set(0,1,0)
  const first=row[0]
  b.uv[2*tip+1]=b.uv[2*first+1]
  b.texels[2*tip]=b.texels[2*first]
  b.texels[2*tip+1]=b.texels[2*first+1]
  b.finishData[4*tip+1]=b.finishData[4*first+1]+.12
  // All longitudes meet here. The strand shader fades as their radius
  // vanishes, without a special material or a second draw.
  b.finishData[4*tip+2]=-2
  b.finishData[4*tip+3]=0
  for(let j=0;j<row.length;j++)b.triangles.push(tip,row[j],row[(j+1)%row.length])
}

// Raise a ridge with both flanks and both ends buried in the underlying
// surface. A flat strip would show daylight underneath it in profile.
// Carry the comb, normal and speech weight through the same interpolation.
function layer(b,f,rows,from,to,start,sweep,width,lift){
  const n=rows[0].length
  let last
  for(let j=0;j<=4;j++){
    const t=j/4,station=from+(to-from)*t
    const r=Math.min(rows.length-2,Math.floor(station)),v=station-r
    const x=start+sweep*Math.sin(t*1.76)
    const spread=width*Math.sin(t*Math.PI)
    const edge=[]
    const end=j===0||j===4
    for(const side of end?[0]:[-1,0,1]){
      const k=x+side*spread+n,a=Math.floor(k),u=k-a
      const i=b.add('Head',f.hair,0,1640,0,0)
      const point=b.points[i].setScalar(0),normal=b.normals[i]
      b.finishData.fill(0,4*i+1,4*i+4)
      for(let p=0;p<4;p++){
        const h=rows[r+(p>>1)][(a+(p&1))%n]
        const weight=(p&1?u:1-u)*(p>1?v:1-v)
        point.addScaledVector(b.points[h],weight)
        normal.addScaledVector(b.normals[h],weight)
        for(let c=0;c<3;c++){
          b.finishData[4*i+1+c]+=weight*b.finishData[4*h+1+c]
          b.color[3*i+c]+=weight*b.color[3*h+c]
        }
        b.lids[2*i+1]+=weight*b.lids[2*h+1]
      }
      normal.normalize()
      point.addScaledVector(normal,end||side?-2.8:lift*bell(t-.59,.59))
      for(let c=0;c<3;c++)b.color[3*i+c]*=side?.81:1.075
      const root=rows[r][a%n]
      b.uv[2*i+1]=b.uv[2*root+1]
      b.texels[2*i]=b.texels[2*root]
      b.texels[2*i+1]=b.texels[2*root+1]
      edge.push(i)
    }
    if(last){
      if(last.length===1)b.fan([...last,...edge])
      else if(edge.length===1)b.fan([...edge,...last.reverse()])
      else b.join(last,edge,true)
    }
    last=edge
  }
}

export function forelocks(b,f,rows,tied){
  const sweep=f.part
  if(tied){
    for(const side of [-1,1]){
      layer(b,f,rows,.86,6.7,3*side,3.1*side,1.63,3.7)
      layer(b,f,rows,1.4,6.3,11*side,3.9*side,1.47,4.1)
    }
  }else{
    for(let k=-9;k<=6;k+=3){
      const bias=roll(b.seed,8190+k)
      layer(b,f,rows,.48+bias,6.2+1.9*bias,k*sweep,-(3.2+2.8*bias)*sweep,1.67,3.2+1.96*bias)
    }
    for(const side of [-1,1])for(const j of [15,20]){
      const drift=1.3*side+2.7*sweep
      layer(b,f,rows,2.2,6.9,j*side,drift,1.31,3.8+1.5*roll(b.seed,j+8660))
    }
  }
}

// Raise the cheek locks on the existing courses. The chin is much
// shorter than the crown, so each meridian already follows a full lock.
export function chinLocks(b,rows){
  const phase=roll(b.seed,8712)*Math.PI*2
  for(let r=1;r<=6;r++){
    const row=rows[r]
    for(let k=3;k<row.length-3;k++){
      const i=row[k],t=bell(r-3.9,3.3)
      const ridge=.48+.38*Math.cos(k*2.83+phase+r*.21)+.26*Math.sin(k*1.31-r*.51)
      b.points[i].addScaledVector(b.normals[i],1.95*ridge*t)
      for(let c=0;c<3;c++)b.color[3*i+c]*=1+.14*(ridge-.5)*t
    }
  }
}
