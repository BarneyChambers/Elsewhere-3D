import {roll} from '../geo.js'
import {fitCrowdFrame} from '../human/humanoit/frame.js'

// Existing survivor code channels, in the order used by the physique presets.
// These are centres of distributions, not additional saved attributes.
// A wardrobe override replaces only this row. It never rolls a new face.
// Two optional fields follow the original 44. Midpoint preserves each
// preset's existing chest contour without changing its rib cage.
export const breastField=44,underwearField=45,neutralBreast=32
export const buildFields=[26,27,28,29,30,41,42,43]
export const bodyTypes={
  Skinny:   [ 3, 9,17,17,14,13,44,19],
  Wiry:     [10,38,15,23,19,15,30,25],
  Regular:  [29,28,32,31,29,31,35,30],
  Athletic: [19,56,16,30,43,15,22,38],
  Powerful: [36,63,27,35,55,26,13,51],
  Hourglass:[26,35, 7,59,57,19,31,26],
  Curvy:    [42,29,19,60,51,33,30,32],
  Stocky:   [47,49,46,35,45,42,16,47],
  Chubby:   [52,22,47,44,44,53,40,39],
  Heavy:    [62,25,58,53,54,60,36,49]
}

// Use the same two random streams as the pursuit gait. Residuals for
// adjacent stations overlap. The character's job, age of infection and
// currently visible equipment cannot change their underlying frame.
export function buildFor(seed){
  const m=roll(seed,1027),p=roll(seed,1028)
  if(m<.16)return p<.74?'Skinny':'Wiry'
  if(m<.32)return p>.6?'Athletic':p<.29?'Regular':'Wiry'
  if(m<.56)return p>.76?'Athletic':p<.31?'Hourglass':'Regular'
  if(m<.73)return p>.62?'Powerful':p<.28?'Regular':'Curvy'
  if(m<.89)return p>.69?'Stocky':'Chubby'
  return p>.84?'Stocky':'Heavy'
}
export function physique(seed,female,traits,build){
  const fixed=build||!traits?bodyTypes[build||buildFor(seed)]:null
  if(build&&!Object.hasOwn(bodyTypes,build))throw Error('Unknown physique')
  const channel=(i,spread=12)=>{
    if(!fixed)return (traits[buildFields[i]]-31.5)/31.5
    const jitter=build?0:spread*(roll(seed,8170+i)+roll(seed,8200+i)-1)
    return Math.min(1,Math.max(-1,(fixed[i]+jitter-31.5)/31.5))
  }
  const mass=channel(0,10),power=channel(1,16),mid=channel(2),seat=channel(3),upper=channel(4)
  const fat=Math.max(0,mass),strong=Math.max(0,power)
  const stomach=channel(5),slope=channel(6,20),collar=channel(7)
  const hips=(female?1.042:.941)+.15*mass+(female?.13:.091)*seat+.051*strong+.05*fat
  const waist=(female?.876:.984)+.204*mass+.081*mid+.14*fat+.106*fat*fat-.027*strong
  const chest=(female?.907:.993)+.118*mass+.079*power+.043*upper+.048*fat*fat
  const natural=female?40+upper*21+mass*8:8+upper*5+strong*13+fat*10
  const adjustment=(traits?.[breastField]??neutralBreast)-neutralBreast
  const bust=natural+adjustment*(adjustment<0?(natural-3)/32:(98-natural)/31)
  const p={
    mass,power,fat,strong,stomach,slope,
    shoulder:(female?.797:.907)+.036*mass+.073*power+.026*strong,
    chest,waist,hip:hips,belt:.54*waist+.46*hips+.052*fat,
    // A soft abdomen has a different depth profile from a strong back.
    rib:(female?.907:1)+.119*mass+.098*power+.022*upper+.055*fat,
    belly:mass*29+fat*43+stomach*14+fat*fat*27,
    bust,
    seat:seat*17+mass*11+strong*11+(female?16:4),
    arm:(female?.897:1.017)+.183*mass+.127*power+.185*strong+.161*fat,
    leg:(female?1.018:.993)+.187*mass+.076*power+.114*fat+.056*seat+.048*strong,
    neck:(female?.907:1.043)+.089*power+.095*mass+.092*collar
  }
  // Keep authored Classic looks and the wardrobe's explicit size charts.
  return traits||build?p:fitCrowdFrame(p)
}

const clamp=t=>t<0?0:t>1?1:t
const mix=(a,b,t)=>a+(b-a)*t
const ramp=(y,a,b)=>clamp((y-a)/(b-a))
// Compact smooth profiles, with zero slope at the peak and boundary.
export function muscle(x,span){
  const t=1-x*x/(span*span)
  return t>0?t*t:0
}
export function widthAt(p,y){
  if(y<920)return mix(1,p.hip,ramp(y,575,920))
  if(y<998)return mix(p.hip,p.belt,((y-920)/78)**1.42)
  if(y<1080)return mix(p.belt,p.waist,1-((1080-y)/82)**1.48)
  if(y<1250)return mix(p.waist,p.chest,(y-1080)/170)
  if(y<1380)return mix(p.chest,p.shoulder,(y-1250)/130)
  return mix(p.shoulder,1,ramp(y,1380,1475))
}

// Bind-space relief is shared by every surface, including patches and
// fasteners. Depth varies separately from breadth at the chest and seat.
export function torsoDepth(p,female,x,y,z){
  const side=Math.abs(x)
  const middle=ramp(y,1000,1240),top=ramp(y,1360,1460)
  const pelvic=mix(1,1+(p.hip-1)*.64,ramp(y,645,907))
  const base=mix(pelvic,1+p.mass*.075,ramp(y,920,1050))
  const depth=z*mix(mix(base,p.rib,middle),1,top)
  if(y<627||y>1465||Math.abs(z)<2)return depth
  if(z<0){
    const glute=muscle(y-895,155)*(p.seat*muscle(side-72,121)-7*muscle(side,27))
    const blades=(6+p.strong*7)*muscle(y-1312,122)*muscle(side-91,90)
    const lumbar=(14-p.fat*18)*muscle(y-1092,189)-p.fat*19*muscle(y-1129,276)
    return depth-(glute+blades-lumbar-4*muscle(side,28))*ramp(-z,0,91)
  }
  const drop=11*p.fat+5*p.stomach
  const abdomen=p.belly*muscle(y-1061+drop,213+38*p.fat)*muscle(side,249)+
    p.fat*6*muscle(y-1051,41)*muscle(side,174)-p.fat*4*muscle(y-1012,13)*muscle(side,139)
  const apex=female?1260-10*p.fat:1284
  const chest=muscle(y-apex,female?y>apex?143:108:113)
  const curve=muscle(side-(female?71:82),female?108:123)
  const sternum=muscle(side,40)
  const breast=p.bust*chest*(.62+.46*curve-(female?.132:.21)*sternum)
  const core=(1-p.fat)*p.strong
  const torso=core*muscle(y-1118,145)*(4*muscle(side-43,51)-2*sternum)
  const ribs=muscle(y-1173,64)*muscle(side-118,70)*(5-5*p.fat)
  const clavicle=3*muscle(y-1384-.19*side,17)*muscle(side-79,98)
  return depth+ramp(z,0,104)*(abdomen+(breast+torso+ribs+clavicle)*ramp(side,205,116))
}
export function limbScale(p,arm,y){
  if(arm){
    const forearm=1+.545*(p.arm-1)+.047*p.strong+.101*p.fat
    return y<1050?mix(1,forearm,ramp(y,842,1025)):mix(forearm,p.arm,ramp(y,1100,1216))
  }
  const calf=1+.71*(p.leg-1)+.032*p.strong
  const knee=1+.53*(p.leg-1)
  return y<355?mix(1,calf,ramp(y,156,340)):y<510?mix(calf,knee,(y-355)/155):mix(knee,p.leg,ramp(y,510,714))
}

// Four normalised signed bytes in the instanced population. The shared
// meshes already have a sex-specific pattern. Store deviations from it and
// the rig height conversion. Zero is the unmodified detached-piece path.
export function crowdFrame(seed,female,heightMM){
  const p=physique(seed,female)
  return [p.chest/(female?.907:.993)-1,p.waist/(female?.876:.984)-1,
    p.hip/(female?1.042:.941)-1,1250/heightMM]
}
