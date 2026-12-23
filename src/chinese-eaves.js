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

// Trees, roadside posts and signs arrive after the buildings. Their
// final positions take precedence over an projecting window shade.
export function awningBlocked(tile,{q,u,out,y},{l,r,depth,h}){
  const p=q(0,0)
  const along=(v,axis)=>(v[0]-p[0])*axis[0]+(v[1]-p[1])*axis[1]
  for(const o of tile.solids){
    if(o.y>h+.09||o.y+o.h<h-.75)continue
    const pad=o.sign?1.46:o.r+(o.tree?.19:.057)
    const x=along(o.a,u),t=o.a===o.b?x:along(o.b,u)
    if(Math.max(x,t)<l-pad||Math.min(x,t)>r+pad)continue
    const a=along(o.a,out),b=o.a===o.b?a:along(o.b,out)
    // The host wall itself owns the glazing cut and receives the brackets.
    if(o.glazing&&Math.abs(a)+Math.abs(b)<.002)continue
    if(Math.max(a,b)>-pad&&Math.min(a,b)<depth+pad)return true
  }
  for(const fixture of tile.fixtures){
    if(!fixture.p||fixture.y<y-.26||fixture.y>h+.41)continue
    const x=along(fixture.p,u),z=along(fixture.p,out)
    if(x>l-.39&&x<r+.39&&z>-.075&&z<depth+.39)return true
  }
  return false
}
