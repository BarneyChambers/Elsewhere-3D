import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {transferFloors} from './russian-transfer.js'
import {exchangeProfile} from './russian-tower-frames.js'

// The same metalwork continues from the shop soffit to the roof plant.
// Changing the crown changes which wall supports carry it. All primary
// seams are shared with the horizon, down to the split along a bent lip.
export const exchangeSteel=[
  {lamp:0xb7ebff,pier:0xadbdc9,belt:0x597689,course:0x354756},
  {lamp:0xe1e7ff,pier:0xe3dfd5,belt:0x8b918e,course:0x45505f},
  {lamp:0x9ac4f2,pier:0xddd2bd,belt:0x9f998b,course:0x657477},
  {lamp:0x8fc9eb,pier:0x8ba3b4,belt:0xcedde5,course:0x738c9b}
]

export function exchangeRibs(a,w,face,detail){
  const {q,len,cols,dy,y,levels,clearAbove=0}=w
  // Start above a lower neighbour, leaving the first two storeys for
  // the working entrance and the glass over the retail floor.
  const start=Math.max(2,Math.ceil((clearAbove+.396)/dy))
  if(start>=levels||cols<2)return
  const {variant:v,seed,ink}=a
  const framed=!!exchangeProfile(a,levels)
  const {pier,belt,lamp}=exchangeSteel[v]
  const step=len/cols,foot=start*dy+.368,head=levels*dy-.313
  const shade=scale(pier,.49)
  const p=(x,h,d)=>at(q(x,d),y+h)
  // The curtain is cut separately. Each solid jamb leaves 160 mm
  // either side of its centre. Close both returns back to the wall.
  function blade(x,b,t,z,d,col,line=false){
    const a=p(x-.144,b,z),c=p(x+.144,b,z),e=p(x+.144,t,d),f=p(x-.144,t,d)
    if(line){
      const l=p(x-.078,b,z+.047),r=p(x+.078,b,z+.047)
      const m=p(x-.078,t,d+.047),n=p(x+.078,t,d+.047)
      face(a,l,m,f,pier,T.metal)
      face(l,r,n,m,lamp,T.tube)
      face(r,c,e,n,pier,T.metal)
      if(detail){
        face(a,c,r,l,ink,T.metal)
        face(f,m,n,e,pier,T.metal)
      }
    }else face(a,c,e,f,col,col===lamp?T.tube:T.metal)
    if(!detail)return
    const l=p(x-.144,b,.019),m=p(x+.144,b,.019),n=p(x+.144,t,.019),o=p(x-.144,t,.019)
    face(l,a,f,o,shade,T.metal)
    face(c,m,n,e,belt,T.metal)
    if(b===foot)face(a,l,m,c,ink,T.metal)
    if(t===head)face(f,e,n,o,pier,T.metal)
  }
  // A folded transfer beam fits between the real head of one window
  // and the sill above it. Split the face at the light rather than
  // overlaying a second strip or adding two coincident soffits.
  function strip(l,r,h,z,d,col,lo=-.313,hi=.31,line=0){
    const a=p(l,h+lo,z),b=p(r,h+lo,d),c=p(r,h+hi,d),e=p(l,h+hi,z)
    if(line){
      const u=p(l,h+hi-line,z),v=p(r,h+hi-line,d)
      face(a,b,v,u,col,T.metal)
      face(u,v,c,e,lamp,T.tube)
    }else face(a,b,c,e,col,col===lamp?T.tube:T.metal)
    if(!detail)return
    const backL=p(l,h+lo,.019),backR=p(r,h+lo,.019),topR=p(r,h+hi,.019),topL=p(l,h+hi,.019)
    face(a,backL,backR,b,ink,T.metal)
    face(e,c,topR,topL,shade,T.metal)
    if(v!==3||l===0)face(backL,a,e,topL,shade,T.metal)
    if(v!==3||r===len)face(b,backR,topR,c,shade,T.metal)
  }

  let mullion
  if(v===0){
    // Step along the opaque joints towards the rising edge of the glass.
    // The longer twist takes shorter steps, one structural bay at a time.
    const cadence=framed?3:6
    const first=Math.ceil((start+1)/cadence)*cadence
    const rise=1+Math.ceil((levels-first)/cadence)
    const reverse=(seed>>>11)%2===0
    const depth=framed?1.063:.883
    const track=i=>{
      const k=1+Math.round((cols-2)*i/Math.max(1,rise-1))
      return step*(reverse?cols-k:k)
    }
    mullion=j=>track(Math.max(0,1+Math.floor((j-first)/cadence)))
    let x=track(0),b=foot
    for(let j=1;j<=rise;j++){
      const last=j===rise,k=last?x:track(j)
      if(!last&&x===k)continue
      const at=(first+(j-1)*cadence)*dy
      const light=framed&&j%2===1
      blade(x,b,last?head:at-.19,depth,depth,light?lamp:pier)
      if(last)break
      strip(Math.min(k,x)-.144,Math.max(k,x)+.144,at,depth,depth,
        framed?lamp:pier,-.19,.19)
      b=at+.19
      x=k
    }
  }else if(v===1){
    // Close-set ribs carry the vault. Its twin lift-house counterpart
    // gathers the glazing into two wider stacks over the same entrance.
    const inset=framed?1:Math.max(1,Math.round(cols*.256))
    const stride=framed?2:cols
    for(let k=inset;k<=cols/2;k+=stride)for(const x of k===cols/2?[k]:[k,cols-k]){
      const bright=k===inset
      blade(x*step,foot,head,bright?1.09:.668,bright?.694:1.065,pier,bright)
    }
    for(let j=6;j<levels;j+=6)if(j>start){
      const x=inset*step
      for(const l of [0,len-x])strip(l,l+x,j*dy,.611,.611,belt)
    }
  }else if(v===2){
    // Paired limestone piers step in towards the four corner pinnacles.
    // On a low ridge the outer piers stop higher with a single lintel.
    const count=Math.min(framed?3:2,Math.floor(cols/2))
    for(let k=1;k<=count;k++){
      const end=k===count?levels:Math.floor(levels/3)*3-(count-k)*(framed?6:3)
      if(end<=start)continue
      const z=.574+k*.159
      for(const i of k===cols-k?[k]:[k,cols-k]){
        const x=i*step
        blade(x,foot,end===levels?head:end*dy-.327,z,z,framed?pier:belt)
        if(end===levels)continue
        const l=i<cols/2?x-step:x-.144,r=i<cols/2?x+.144:x+step
        strip(l,r,end*dy,z,z,pier,-.327,.32,.131)
      }
    }
  }else{
    // A chamfered aluminium belt echoes each face of the observation
    // room. Alternate the narrow and deep brows on the aerial towers.
    for(let j=6;j<levels;j+=6)if(j>start){
      const h=j*dy,d=framed||j%12===0?1.157:.668
      const run=Math.min(2.316,step*.61)
      for(const [l,r,z,t] of [[0,run,.159,d],[run,len-run,d,d],[len-run,len,d,.159]]){
        strip(l,r,h,z,t,belt,-.377,.346,.175)
      }
    }
    for(const x of cols===2?[step]:[step,len-step])blade(x,foot,head,.397,.483,pier)
  }
  transferFloors(a,w,face,detail,start,framed,mullion)
}
