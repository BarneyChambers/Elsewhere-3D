// Frame comparison is deliberately local. Large areas of stable sky must
// never dilute a missing subject or a broken lighting transition.
const luma=(data,i)=>.211*data[i]+.719*data[i+1]+.07*data[i+2]
const valid=n=>Number.isFinite(n)&&n>=0
export function compareRegions(reference,current,regions){
  const {width,height}=reference
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<3||height<3||
    width!==current.width||height!==current.height)throw Error('Frame dimensions changed')
  for(const frame of [reference,current]){
    if(!(frame.data instanceof Uint8Array)||frame.data.length!==width*height*3)throw Error('Expected 8-bit RGB')
  }
  if(!Array.isArray(regions)||!regions.length)throw Error('No review regions')
  const names=new Set()
  return regions.map(({name,box,mean,changed,detail,spikes})=>{
    if(!name||names.has(name)||!Array.isArray(box)||box.length!==4||!box.every(Number.isInteger)||
      ![mean,changed,detail].every(valid)||changed>1||spikes!==undefined&&(!valid(spikes)||spikes>1))
      throw Error('Invalid review region '+name)
    names.add(name)
    const [x,y,w,h]=box
    if(x<1||y<1||w<1||h<1||x+w>=width||y+h>=height)throw Error('Region must have a one-pixel margin '+name)
    const n=w*h,a=reference.data,b=current.data
    let deviation=0,large=0,variance=0,oldDetail=0,peaks=0
    const contrast=(d,i)=>Math.abs(luma(d,i)-.25*(luma(d,i-3)+luma(d,i+3)+luma(d,i-width*3)+luma(d,i+width*3)))
    for(let j=y;j<y+h;j++)for(let k=x;k<x+w;k++){
      const i=(j*width+k)*3
      const error=(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]))/3
      deviation+=error
      if(error>24)large++
      const d=contrast(b,i)
      oldDetail+=contrast(a,i)
      variance+=d
      if(d>10)peaks++
    }
    const actual={mean:deviation/n,changed:large/n,detail:Math.abs(variance-oldDetail)/n,spikes:peaks/n}
    const limits={mean,changed,detail,...(spikes!==undefined?{spikes}:{})}
    const failures=Object.keys(limits).filter(k=>actual[k]>limits[k])
    return {name,box,actual,limits,failures}
  })
}
