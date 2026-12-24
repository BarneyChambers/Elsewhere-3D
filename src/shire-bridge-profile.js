// The bridge, swimming camera, jump clearance and sight lines all use
// the same inscribed polygon. Its outermost chords are particularly steep.
// Using the continuous circle would leave a gap above a swimmer's head.
export function vaultPoint(arch,i){
  const angle=(2*i/arch.stones-1)*arch.angle
  return [arch.x+arch.radius*Math.sin(angle),arch.cy+arch.radius*Math.cos(angle)]
}

export function vaultCeiling(vault,p,r=0){
  const [u,v]=vault.across,x=(p[0]-vault.p[0])*u+(p[1]-vault.p[1])*v
  const reach=r*Math.hypot(u,v)
  let ceiling=Infinity
  for(const a of vault.arches){
    const dx=Math.abs(x-a.x)
    if(dx>a.half+reach)continue
    // The lower lip is always at the end nearer the springing.
    const d=Math.min(a.half,dx+reach),step=2*a.angle/a.stones
    const i=Math.min(a.stones-1,Math.floor((Math.asin(d/a.radius)+a.angle)/step))
    const theta=(i+.5)*step-a.angle
    const level=a.cy+(a.radius*Math.cos(step*.5)-d*Math.sin(theta))/Math.cos(theta)
    ceiling=Math.min(ceiling,level)
  }
  return ceiling
}

// Prepared once when a sector enters the spatial index. Slanted rays need
// each chord's interval as well as its plane. This stays local to the client.
export function vaultPanels(vault){
  const panels=[],scale=Math.hypot(...vault.across)
  for(const arch of vault.arches){
    let [l,y]=vaultPoint(arch,0)
    for(let i=1;i<=arch.stones;i++){
      const [h,z]=vaultPoint(arch,i)
      const grade=(z-y)/(h-l)
      panels.push({l,h,grade,base:y-l*grade,normal:Math.hypot(1,scale*grade)})
      l=h;y=z
    }
  }
  return {...vault,panels,scale}
}
