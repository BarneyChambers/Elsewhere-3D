import {validDNA} from '../dna-format.mjs'
import {buildFields,bodyTypes,breastField,neutralBreast,underwearField} from './physique.js'
import {roll} from '../geo.js'

// Channel positions 0..35 match portrait.js. Never reorder a released version.
// Six bits per dimension. The seed also controls fabric and surface variation.
export const fields=[
  'Age','Hair colour','Iris','Face width','Jaw width','Face length','Eye spacing','Eye size',
  'Eye opening','Eye tilt','Brow height','Brow arch','Brow thickness','Nose bridge','Nose width',
  'Nose tip','Mouth width','Smile','Lip fullness','Cheeks','Chin','Haircut','Parting',
  'Facial hair','Ear size','Chin cleft','Body mass','Muscle','Waist','Hip','Chest width',
  'Beard length','Lock length','Hair volume','Cheekbones','Brow ridge','Complexion','Clothing',
  'Forehead slope','Chin height','Asymmetry','Abdomen','Shoulder slope','Neck width','Breast','Underwear'
]
export const groups={
  Look:[37,0,36,21,1,2,26,27],
  Build:[breastField,28,29,...buildFields.filter(i=>i!==28&&i!==29)],
  Face:[3,4,5,38,34,19,20,39,25,24,40],
  Eyes:[2,6,7,8,9,10,11,12,35],
  Profile:[13,14,15,16,17,18],
  Hair:[21,1,22,33,32,23,31]
}
export const cuts=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,31,37,41]
const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'
export const limitByte=x=>Math.max(0,Math.min(63,Math.round(x)))
export const pickIndex=(byte,count)=>Math.floor(byte*count/64)
export function encodeDNA({seed,values}){
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||!Array.isArray(values)||
    values.length!==fields.length&&values.length!==breastField||
    !values.every(n=>Number.isInteger(n)&&n>=0&&n<64)||values[underwearField]>1||
    Object.keys(values).length!==values.length)throw Error('Invalid survivor traits')
  // Leave old saves and shares byte-for-byte intact until either new control changes.
  const extended=values.length===fields.length&&(values[breastField]!==neutralBreast||values[underwearField]===1)
  const payload=extended?values:values.slice(0,breastField)
  return (extended?'B':'A')+seed.toString(16).padStart(8,'0')+payload.map(n=>alphabet[n]).join('')
}
export function decodeDNA(code){
  if(!validDNA(code))
    throw Error('Invalid survivor DNA')
  const values=Array.from(code.slice(9),c=>alphabet.indexOf(c))
  if(code[0]==='A')values.push(neutralBreast,0)
  return {seed:parseInt(code.slice(1,9),16),values}
}

export const profiles={Civilian:[0,0,0],Athlete:[2,22,-9],Lean:[-21,-6,0],Heavy:[21,5,1],Elder:[-3,-12,25],Officer:[1,9,3],Medic:[0,2,1],Builder:[7,13,2],Soldier:[2,15,-4],Office:[4,-3,1],Punk:[-5,0,-9]}
const categorical=new Set([1,2,21,22,23,36,37])
// A counter-based stream prevents a locked feature from shifting later rolls.
// Four centred uniforms have variance 1/3. Shared factors retain independent
// residuals even at the limits of a preset.
export function generateDNA(seed,profile='Civilian'){
  if(!Object.hasOwn(profiles,profile))throw Error('Unknown build')
  const [mass,muscle,age]=profiles[profile]
  const sample=i=>roll(seed,4000+i)
  const noise=i=>sample(i*4)+sample(i*4+1)+sample(i*4+2)+sample(i*4+3)-2
  const values=fields.map((_,i)=>categorical.has(i)?Math.floor(sample(300+i)*64):32+noise(i)*20)
  values[0]+=age
  values[26]+=mass
  values[27]+=muscle
  const frame=values[26]-32,power=values[27]-32
  values[28]+=frame*.36-power*.23
  values[29]+=frame*.22
  values[41]+=frame*.43
  values[43]+=power*.35
  values[19]+=frame*.31-(values[0]-32)*.22
  values[4]+=(values[3]-32)*.41+power*.17
  values[34]+=(values[3]-32)*.28
  values[40]=32+noise(81)*8
  values[breastField]=neutralBreast
  values[underwearField]=0
  const uniform={Elder:13,Athlete:8,Officer:31,Medic:37,Builder:16,Soldier:41,Office:4,Punk:11}[profile]
  if(uniform)values[37]=Math.floor((cuts.indexOf(uniform)+.5)*64/cuts.length)
  return encodeDNA({seed,values:values.map(limitByte)})
}
export function varyDNA(code,seed,profile,indices,locks,strength){
  const base=decodeDNA(code),next=decodeDNA(generateDNA(seed,profile))
  next.values[breastField]=limitByte(32+(roll(seed,5260)+roll(seed,5261)-1)*32)
  for(const i of indices)if(i!==underwearField&&!locks.has(i)){
    const a=base.values[i],b=next.values[i]
    base.values[i]=categorical.has(i)?(roll(seed,5100+i)<strength?b:a):limitByte(a+(b-a)*strength)
  }
  if(strength>0&&indices.includes(37)&&!locks.has(37))base.seed=seed
  return encodeDNA(base)
}

export function changeBuild(code,name,locks=new Set()){
  if(!Object.hasOwn(bodyTypes,name))throw Error('Unknown physique')
  const person=decodeDNA(code)
  buildFields.forEach((index,i)=>{
    if(!locks.has(index))person.values[index]=bodyTypes[name][i]
  })
  return encodeDNA(person)
}
