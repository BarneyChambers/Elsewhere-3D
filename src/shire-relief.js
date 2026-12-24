import {clamp,random} from './geo.js'

// The colour plates for concrete, slate, slab and render are opaque.
// Their unused mattes hold the village relief. They share the existing
// mip chains, anisotropy and storage. In particular, the thin stone lips
// and straw fibres receive area filtering even at grazing angles.
export const villageMattes={stone:2,slate:7,face:12,reed:13}

function partitions(n,r,low,high){
  const edges=[0]
  for(let i=0;i<n;i++)edges.push(edges[i]+r(low,high))
  return edges.map(x=>x/edges[n])
}

// At world scale the sheet covers 5.84 m horizontally, 3.86 m vertically.
// Flat warm lime bedding, split headers, deeper footings and shallow
// pinning stones interrupt the horizontal beds. Per-stone broken corners,
// tilted arrises and nicks are baked once instead of per fragment.
function courses(data,n,slate){
  const r=random(slate?115434:459827),stride=n*n*4
  const offset=stride*(slate?villageMattes.slate:villageMattes.stone)+3
  const face=stride*villageMattes.face+3
  const size=n/768
  const heights=slate?partitions(19,r,.989,1.011):partitions(26,r,.547,1.63)
  const joint=slate?.31:1.13
  function piece(x,z,a,b,shift){
    if(!slate&&b-z>36*size&&a-x>29*size&&r()<.442){
      const cross=z+(b-z)*r(.358,.637)
      piece(x,z,a,cross,shift)
      piece(x,cross,a,b,shift)
      return
    }
    const value=r(slate?88:101,slate?163:164),hue=r(29,229)
    const slope=r(-.057,.057),height=b-z,lean=r(-.047,.047)
    const dx=r(-.74,.73),dy=r(-.81,.93)
    const cr=slate?r(1,4):r(1.1,7.4),dr=r(.6,1.57)
    const fissure=r()<.13?r(.16,.81):4
    const tint=r(.57,1.31)
    const width=a-x,tilt=r(-.7,.73)
    const lip=r(16,32)
    for(let j=Math.ceil(z);j<b;j++){
      const row=j*n,fy=(j-z)/height,tilted=lean*(j-z)
      for(let i=Math.ceil(x);i<a;i++){
        const tx=i-x,fx=tx/width
        const k=4*(row+((i+shift+n)%n))
        const top=(b-j)/size,bottom=(j-z)/size
        const north=top-dx-fx*dy,south=bottom+.48*dx+tilt*fx
        const west=(tx+tilted)/size,east=(width-tx-tilted)/size
        const seam=Math.min(west,east)
        const bed=Math.min(north,south)
        const corner=Math.min(bed,seam,(bed+seam-cr*(fx>.5?dr:1))*.665)
        const groove=(fx-fissure)*width/size+fy*slope*22
        const fracture=Math.abs(groove)<.76&&fy<.63?14:0
        const trim=clamp((corner-joint*tint)*.57+.7)
        let light=value+tilt*(fx-.5)*15-fracture
        if(slate){
          // Each tail sits proud of the next stone, with a softer
          // shadow below the overlap than in the side joint.
          light+=lip*clamp(1-Math.abs(south-2.07)*.349)
          light-=55*clamp(1-north*.124)+fy*16
          light-=17*clamp(1-seam*.32)
          data[offset+k]=clamp(49+(light-49)*trim,0,255)
        }else{
          const bevel=clamp(1-(corner-joint)*.32)
          light+=(bed<seam?(south<north?-29:31):west<east?-17:15)*bevel
          const mortar=100+11*tilt
          data[offset+k]=clamp(mortar+(light-mortar)*trim,0,255)
          data[face+k]=119+(hue-119)*trim
        }
      }
    }
  }
  for(let j=1;j<heights.length;j++){
    const z=heights[j-1]*n,b=heights[j]*n
    const count=slate?Math.round(r(13,19)):Math.round(r(15,23))
    const edges=partitions(count,r,slate?.73:.423,1.47),shift=Math.floor(n*r())
    for(let i=1;i<=count;i++)piece(edges[i-1]*n,z,edges[i]*n,b,shift)
  }
}

// Wire-thin comb marks cross much wider reed bundles. Vary both the
// length and exposure of each stalk. The first and last swell share a
// phase, so even a very long roof has no end seam in either direction.
function reeds(data,n){
  const r=random(852351),bytes=n*n*4,offset=villageMattes.reed*bytes+3
  for(let x=0;x<n;x++){
    let value=r(82,168),accents=r(-8,8)
    const start=Math.floor(r()*n),lean=r(-11,12)
    let change=0
    for(let i=0;i<n;i++){
      if(i>=change){
        value=r(65,185)
        accents=r(-19,18)
        change+=Math.ceil(r(.018,.224)*n)
      }
      const k=(start+i)%n
      const tone=value+accents*(change-i)/(.224*n)+lean*(k/n-.5)
      data[offset+(k*n+x)*4]=clamp(tone,0,255)
    }
  }
}

export function villageRelief(data,n){
  courses(data,n,false)
  courses(data,n,true)
  reeds(data,n)
}
