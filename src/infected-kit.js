import {scale} from './geo.js'

// Compact leather or canvas carriers, measured in millimetres. The
// profile, fastening and proportion distinguish a job at street scale.
// Positive side is the actor's left, zero is worn on the back.
const cases={
  // width, height, depth, side, colour, profile
  pass:[56,76,12,-1,0xa3977e,.9],pocket:[87,103,42,1,0x644535,.761],
  kit:[119,136,62,-1,0x3f4b47,.848],keys:[41,77,19,1,0x7d6950,.651],
  towel:[86,168,37,-1,0xa29680,.952],roll:[281,97,87,0,0x7e694d,.741],
  badge:[48,53,9,1,0xad8950,.539],till:[103,81,47,-1,0x393333,.809],
  torch:[41,102,45,1,0x373a39,.792],tube:[66,391,67,0,0x7d6249,.974],
  mug:[76,79,76,1,0x526c67,.94],bottles:[73,139,75,1,0x526562,.927],
  folio:[97,174,47,1,0x5e4334,.968],square:[71,76,18,-1,0x958a73,.685],
  tools:[131,137,68,-1,0x664735,.668],tray:[122,91,52,1,0x7b503a,.869],
  chain:[53,92,44,-1,0x514a43,.782],meter:[79,142,49,1,0x464849,.949],
  board:[64,196,111,1,0x413c39,.972],brush:[69,143,38,-1,0x705341,.723],
  tripod:[78,432,88,0,0x3a3833,.729],sponge:[87,96,46,-1,0x857343,.879],
  wrench:[83,136,42,-1,0x4d4942,.556],sack:[119,192,86,-1,0x6b6655,.69],
  reel:[128,108,64,-1,0x574c42,.767],bag:[115,163,67,1,0x604330,.839],
  lantern:[82,129,81,-1,0x896545,.7],case:[79,211,88,1,0x393734,.847],
  batons:[43,226,60,1,0x8c482b,.91],coil:[106,99,58,-1,0x595443,.754],
  basket:[121,133,123,-1,0x896549,.792],seeds:[98,108,47,1,0x6c5d46,.71],
  pack:[277,363,153,0,0x514b38,.852],chalk:[63,89,67,1,0x948973,.803],
  daypack:[288,322,156,0,0x808080,.872],
  survey:[95,426,79,0,0x735941,.957],tote:[112,198,89,-1,0x7d6c54,.86],
  record:[61,239,131,-1,0x453b39,.948],flag:[64,462,54,0,0x6d5243,.839],
  violin:[194,431,109,0,0x5b3f2e,.692],float:[91,208,76,-1,0x935537,.75],
  pads:[109,158,94,1,0x433733,.79],racket:[169,428,81,0,0x47433a,.577],
  pad:[167,98,49,-1,0x474138,.872],mail:[142,189,87,1,0x344859,.837],
  ammoFrame:[364,431,244,0,0x465258,.97],eodPack:[396,469,296,0,0x565c3b,.93],
  powerPack:[378,491,261,0,0x364249,.86]
}
export const carriesOnBack=key=>cases[key]?.[3]===0
// A triangular cross section keeps the outside corners of the strip
// and frees four texels per outfit for the extra armoured rows.
const loop=[[-1,-1],[1,-1],[0,1]]
export const kitColumns=24+4*loop.length

// Three octagonal sections support a recessed cup, a tall tube and a
// tailored case. One curved four-section strip makes a handle or strap.
export function fitKit(data,start,design,fit,octagon){
  const key=design.carry
  if(key==='-')return
  const [span,rise,d,side,base,foot]=cases[key]
  const {waist,sx,sz,z0}=fit
  // Scale framed packs to the wearer. The regular torso rises 442 mm.
  const day=key==='daypack',fitted=design.plate||day
  const w=fitted?span*sx:span,h=fitted?rise*fit.rise/442:rise
  const mug=key==='mug',round=mug||key==='tube'||key==='torch'||key==='bottles'||key==='chalk'
  const x0=side*(mug?173*sx+8:(169+.19*w)*sx)
  const y0=waist+(day?fit.rise*.658:mug?-49:side?18-h*.5:h*.51-25)
  const depth=side?(mug?99:64)*sz:day?-223*sz:-(132+d*.464)*sz
  const roll=fitted?0:mug?-1.106:side?-.097*side:key==='pack'?.047:.193
  const c=Math.cos(roll),s=Math.sin(roll)
  function emit(x,y,z,color){
    data[start++]=(x0+c*x-s*y)*.001
    data[start++]=(y0+s*x+c*y)*.001
    data[start++]=(z0+depth+z)*.001
    data[start++]=side?color:-color
  }
  const sections=mug?[
    [foot,-.5,scale(base,.741)],[1,.5,scale(base,1.149)],[.876,.461,0x242321]
  ]:[[foot,-.5,scale(base,.663)],[1,.44,base],[round?.782:.87,.5,scale(base,1.112)]]
  for(const [size,t,shade] of sections)for(const [a,b] of octagon){
    const x=Math.sign(a)*Math.abs(a)**(round?1:.582)
    const z=Math.sign(b)*Math.abs(b)**(round?1:.581)
    emit(x*w*size*.5,t*h,z*d*size*.5,shade)
  }
  if(day){
    // Use the close carrier's handle strip for the zipped outer pocket.
    for(const [y,span,out,shade] of [[-.433,.291,.436,0x484848],[-.369,.376,.746,0x878787],
      [-.046,.375,.708,0x999999],[.002,.339,.464,0x414141]])
      for(const [x,z] of loop)emit(x*w*span,y*h,-d*(z<0?out:.406),shade)
  }else if(mug){
    // Enamel loop turned up into the waistband, with the opening of
    // the cup facing outwards. The dark inset belongs inside the rim.
    const path=[[-30,-22,-.97],[-61,-22,-.745],[-61,23,.73],[-31,23,.958]]
    for(const [x,y,t] of path)for(const [u,z] of loop)
      emit(x+Math.sqrt(1-t*t)*u*4.7,y+t*u*4.7,z*5.1,t<0?0x46544c:0x8b8f7a)
  }else{
    const dir=side?1:-1
    const strap=key==='kit'?0xb3aa91:scale(base,.64)
    const work=key==='tools'||key==='brush'||key==='wrench'
    const band=Math.min(w*.37,work?37:22)
    const line=work?[[.09,.846],[.33,.827],[.492,.119],[.431,.074]]:
      [[-.291,.41],[.347,.56],[.548,.462],[.559,-.187]]
    for(const [i,[z,y]] of line.entries())for(const [u,t] of loop){
      const col=work&&i<2?0x857e6d:i===2?0xaa8050:strap
      emit(band*u*.5,y*h+(i<2?t*3:0),dir*(z*d+(i<2?0:t*3)),col)
    }
  }
}

// Far bands sample the same four corners of the same fittings, without
// the inset, strap or loops. Keep the carrying point in the same place.
export function kitMesh(indices,normals,weights,count,bone,spine,mask,column,lod,octagon){
  const n=lod===2?4:8
  const levels=lod===0?3:2
  for(let k=0;k<levels;k++){
    const start=count+n*k
    for(let i=0;i<n;i++){
      const a=start+i,b=start+(i+1)%n
      if(k)indices.push(a-n,a,b-n,b-n,a,b)
      if((!k||k===levels-1)&&i>0&&i<n-1)indices.push(start,a,b)
      const col=i*8/n,[x,z]=octagon[col]
      const y=k===0?-.41:k===1?.096:1.63,r=1/Math.hypot(x,y,z)
      normals.push(x*r,y*r,z*r)
      weights.push(bone,spine,-(column+k*8+col),mask)
    }
  }
  if(lod)return n*levels
  const span=loop.length
  for(let i=24;i<kitColumns;i++){
    const j=(i-24)%span,a=count+i,b=j===span-1?a+1-span:a+1
    if(i>=24+span)indices.push(a-span,a,b,b,b-span,a-span)
    const [x,z]=loop[j],r=1/Math.hypot(x,1.12,z)
    normals.push(x*r,1.12*r,z*r)
    weights.push(bone,spine,-(column+i),mask)
  }
  return kitColumns
}
