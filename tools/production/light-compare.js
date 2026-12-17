// Compare like for like in the colour target before UI, post processing,
// dither and view weapons. A different readback of the same draw is a
// separate failure from cutting a real shadow caster out of the light.
export function colourError(frame,reference){
  if(frame.length!==reference.length||!frame.length||frame.length%4)throw Error('Expected matching RGBA targets')
  let worst=0,changed=0,visible=0
  for(let j=0;j<frame.length;j+=4){
    const e=Math.max(Math.abs(frame[j]-reference[j]),Math.abs(frame[j+1]-reference[j+1]),
      Math.abs(frame[j+2]-reference[j+2]))
    if(e)changed++
    if(e>2)visible++
    worst=Math.max(worst,e)
  }
  return {worst,changed,visible}
}

export function compareLight(sample,a,again,full,reset){
  const repeat=colourError(a,again),rebound=colourError(a,reset)
  const original=colourError(a,full)
  const allowance=Math.max(5,Math.floor(a.length/4e5))
  return {...sample,repeat,rebound,original,
    stable:Math.max(repeat.visible,rebound.visible)<=allowance,
    matched:original.visible<=allowance}
}
