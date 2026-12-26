import {Form,ring} from '../infected-form.js'

// All courses share one mesh, from the turned edge over the brow to
// the gathers on top. Each quarter of a course mirrors a ribbed
// swatch of the cardigan hem, leaving no jump across the back seam.
// Height above the eyes, cross-section radii, shade and atlas row.
const courses=[
  [0,74,94,.48,397],
  [0,90,111,.68,416],
  [4,96,119,.93,413],
  [10,98,121,1,408],
  [34,97,120,.97,376],
  [43,96,119,1.04,366],
  [46,94,117,1.12,365],
  [45,88,111,.51,375],
  [51,88,112,.74,344],
  [64,91,113,.96,330],
  [84,87,105,1,304],
  [105,79,96,1.01,281],
  [122,67,78,1,261],
  [135,50,61,1,236],
  [144,28,37,.96,216],
  [146,9,14,.8,204]
]
const simple=[0,2,5,7,9,11,12,13,15]

export function watchCap(b,color){
  // Use multiples of eight so a triangle never straddles a UV turn.
  const n=b.hero?32:24,rows=[]
  const fit=b.person.width-1
  for(const [r,[y,width,depth,shade,v]] of courses.entries()){
    if(!b.hero&&!simple.includes(r))continue
    const band=r<8,fold=band?1:Math.max(0,(135-y)/89)**1.25
    const pull=band?0:(y-46)/100
    rows.push(ring(n,(s,c,k)=>{
      const a=k*2*Math.PI/n
      // Roll the cuff low behind the ear. The crown gathers along four
      // tapering darts and falls a little towards the nape.
      const turn=15+19*c+3*s+2*Math.sin(3*a-.8)
      const tuck=Math.cos(4*a+.48*pull+.53)
      const dart=pull*pull*Math.max(0,tuck)**4
      const crease=fold*(1.2*Math.cos(3*a-.4)-.6*Math.cos(6*a))
      const w=width*(1+.57*fit)+crease-6*dart
      const d=depth+crease-7*dart
      const x=w*s-5*pull*pull
      const z=d*c-7-14*pull*pull
      const height=1640+y+turn*fold+3*pull*s-4*dart
      const light=shade*(1-.2*dart+.028*Math.sin(6*a-3*pull))
      const i=b.add('Head',color,x,height,z,light)
      const t=Math.abs(2*(k*4/n%1)-1)
      b.print(i,(band?2789:2818)+(band?86:58)*t,v)
      return i
    }))
  }
  // The lower rim rests inside the wearer's hair.
  Form.prototype.loft.call(b,rows,2)
}
