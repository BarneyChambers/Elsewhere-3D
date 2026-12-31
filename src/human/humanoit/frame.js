import {sculpt} from './shape.js'

// These inputs never depend on stage or on the three widths being fitted.
// The near body and the signed-byte crowd instance get the same recipe.
export function crowdControls({mass,power,stomach,seat,shoulder}){
  return {
    muscle:70*power,shoulders:115*(shoulder-.85)+23*power,
    chest:20*power+12*mass,waist:30*mass+12*stomach-8*power,
    hips:14*mass+.53*seat
  }
}

const torso=new Float32Array([16,112,1.5,18,129,1.5,16.5,90,0])
const mask=new Float32Array(3)
const regions={arms:mask,legs:mask,neck:mask}
// Only three bind samples are needed for a proxy. Feed the same fitted
// widths to the procedural outfit and its instanced silhouette. This runs
// once when a track is assigned, never inside the animation update.
export function fitCrowdFrame(p){
  const u=crowdControls(p)
  for(const id in u)u[id]*=.01
  u.frame=u.bust=u.depth=u.seat=u.thighLength=u.legLength=0
  const v=torso.slice()
  sculpt(v,torso,regions,u)
  // The underlying pattern already accounts for body mass. Add the
  // localized contribution at garment scale, leaving room for seams.
  p.waist+=.4*(v[0]/torso[0]-1)
  p.chest+=.4*(v[3]/torso[3]-1)
  p.hip+=.4*(v[6]/torso[6]-1)
  p.belt=.54*p.waist+.46*p.hip+.052*p.fat
  return p
}
