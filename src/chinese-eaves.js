// The roof span and outer edge of a walkable gallery are also its skyline.
// Use the same surveyed wall, balcony pattern and clearance at both ranges.
export function quayCanopy(a,w){
  const modern=a.quay==='walkup',street=w.front||w.plaza
  const veranda=w.open&&!w.dock&&(w.river||street&&a.pattern.balcony!==7)
  const pitch=w.river?1.62:street?1.11:.58
  const depth=Math.min(w.gap-.084,pitch+.069*(a.pattern.crown%4))
  const sweep=w.open&&(!modern||w.river||w.front)
  return {veranda,depth,sweep,lift:(modern?.069:.167)+a.pattern.crown*.021}
}

export function gallerySpan(a,w){
  const {len,cols}=w,b=a.pattern.balcony,step=len/cols
  const count=w.river||cols<3?cols:Math.ceil(cols*(b%3===2?.6:.86))
  const left=b%2?0:cols-count
  return {step,count,left,width:count*step-.253,x:(left+count*.5)*step}
}

export function laneCanopy(a,w){
  const old=a.lane!=='shikumen'
  if(!w.open||!(old?w.facing*w.facing>.41:w.front&&w.pitched))return
  const depth=Math.min(w.gap-.06,(old?.817:.531)+.034*a.pattern.crown)
  return {depth,lift:(old?.103:.041)+.034*a.variant}
}
