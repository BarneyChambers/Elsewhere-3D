// Geometry and lithology belong to Elsewhere. Here, translate the surveyed
// cover into the material atlas and local map without a second site survey.
import {formationModels,formationSample} from '../Elsewhere/src/landforms.js'
import {formLocal,landformShape,ramp01} from '../Elsewhere/src/landform-math.js'
import {vaultInterval} from '../Elsewhere/src/rock-volume.js'
import {noise,clamp,mix,TAU,HALF,SIZE} from './geo.js'
import {passageLight,vaultInks} from './vaults.js'

// The order also selects a palette in the shaders. Use the free low
// three bits of the red mask channel for lithology, leaving the native
// cover intact. The blue channel retains fractional exposure.
export const strataInks=['limestone','sandstone','basalt','granite','shale','gravel','scree','sand']
function exposure(s,q){
  const kind=s.host?s.rock:q.cover==='scree'?'scree':q.cover==='gravel'?'gravel':
    q.cover==='sand'?'sand':s.slide&&q.cover!=='bare_rock'?'gravel':q.material
  const index=Math.max(0,strataInks.indexOf(kind))
  const amount=q.exposure??1
  return [index,Math.round(255*q.coverage*clamp(amount))]
}

const earthen={
  sand:0xdab077,bare_rock:0x9e8875,scree:0x927f68,scrub:0xaca367,grass:0x929451,
  wetland:0x557564,snow:0xe0e7eb,ice:0xa0c8da,soil:0xad855d,gravel:0xb19a79
}

export function landformTint(q,background){
  const rgb=q.water?0x447d8b:earthen[q.cover]??earthen.bare_rock,t=q.water?1:q.coverage
  let result=0
  for(let shift=0;shift<=16;shift+=8){
    const a=(background>>shift)&255
    result|=Math.round(a+t*(((rgb>>shift)&255)-a))<<shift
  }
  return result
}

export function formationReport(world,p){
  const s=world.formationAt?.(...p)
  if(!s)return
  const m=formationModels[s.model],sample=(x,z)=>world.groundAt(x,z)
  const shape=landformShape(sample,...p),q=formationSample(s,...p,shape.elevation)
  const bearing=((Math.atan2(s.axis[0],-s.axis[1])*180/Math.PI)+360)%360
  const facts=[
    ['Region',s.climate.province.replaceAll('-',' ')],['Bedrock',s.rock],
    ['Position',q.unit.replaceAll('-',' ')],['Surface material',q.material],
    [s.family==='aeolian'?'Sand drift towards':'Axis',Math.round(bearing)%360+'°'],
    ['Slope',(Math.atan(shape.slope)*180/Math.PI).toFixed(1)+'°'],
    ['Profile and plan',shape.shape+' · 4 m spacing'],
    ['Process',m.processes.join(' · ')]
  ]
  if(s.basin){
    const b=s.basin
    facts.push(['Stage',b.level==null?'Dry floor':b.stage+' · '+b.level.toFixed(2)+' m'],
      ['Water depth',q.water?(b.level-q.floor).toFixed(2)+' m':'Dry'],
      ['High water',b.stages.high.toFixed(2)+' m'],['Lowest sill',b.spill.elevation.toFixed(2)+' m'],
      ['Drainage','Closed · '+b.loss])
  }
  if(s.structure){
    facts.push(['Plate',s.climate.plate],['Marker bed',q.marker.toFixed(1)+' m'],
      ['Bed spacing',s.structure.spacing.toFixed(1)+' m'],['Sediment fill',q.fill.toFixed(1)+' m'])
  }
  if(s.slide){
    const g=s.slide
    facts.push(['Before movement',q.previous.toFixed(2)+' m'],['Local cut',q.eroded.toFixed(2)+' m'],
      ['Local deposit',q.deposited.toFixed(2)+' m'],['Volume moved',Math.round(g.volume).toLocaleString('en-GB')+' m³'],
      ['Average displacement',g.runout.toFixed(1)+' m'],['Vertical drop',g.descent.toFixed(2)+' m'],
      ['Bulking factor',g.bulk.toFixed(2)],['Surface wetness',Math.round(q.moisture*100)+'%'])
    if(g.settlement){
      const {grade,front}=g.settlement
      facts.push(['Loose layer',q.mobile.toFixed(2)+' m'],['Model grade',grade.toFixed(2)+' m/m'])
      if(front!==null)facts.push(['Apron from centre',Math.round(front)+' m downslope'])
    }
  }
  if(s.volume){
    const below=world.subsurfaceAt(...p)
    if(below){
      facts.push(['Floor',below.floor.toFixed(2)+' m'],['Ceiling',below.ceiling.toFixed(2)+' m'],
        ['Clearance',below.clearance.toFixed(2)+' m'],['Intact roof',below.thickness.toFixed(2)+' m'])
      if(below.deposits.length)facts.push(['Dripstone',below.deposits.map(id=>id.split('/').at(-2)).join(' · ')])
    }
    facts.push(['Openings',(s.volume.blind?'1 portal':'2 portals')+(s.volume.windows.length?' · '+s.volume.windows.length+' overhead':'')])
  }
  return {id:s.id,model:s.model,name:m.name[0].toUpperCase()+m.name.slice(1),material:q.material,
    centre:s.p,unit:q.unit,shape,facts,description:m.description,change:m.change}
}

// Ash thins into the surrounding terrain. Follow the elliptical rim
// with a worn and irregular boundary shared by the near and far views.
function rimDeposit(site,x,z){
  const [u,v]=formLocal(site,x,z)
  const r=Math.hypot(u/site.a,v/site.b)
  const wear=.058*noise(site.seed+90,u/29,v/38)+.031*noise(site.seed+41,u/12,v/10)
  return clamp((.664-r+wear)/.208)
}
// On the surveyed shelf the height gradient is eight seasonal amplitudes
// times the polygon normal in metre space. Interpolate neighbouring
// normals so individual wedges of the shore do not leave radial seams.
function shoreSediment(s,q,x,z){
  const b=s.basin,normals=b.shape.normals,n=normals.length
  const [u,v]=formLocal(s,x,z)
  const angle=Math.atan2(v/s.b,u/s.a)*n/TAU+n-.5
  const i=Math.floor(angle),a=normals[i%n],c=normals[(i+1)%n],f=angle-i
  const slope=8*b.amplitude*Math.hypot(mix(a[0],c[0],f)/s.a,mix(a[1],c[1],f)/s.b)
  const typical=8*b.amplitude/(.391*Math.sqrt(s.a*s.b))
  const debris=.47*noise(s.seed+142,u/51,v/49)+.21*noise(s.seed+143,u/17,v/14)
  const supply=.65+1.96*(1-slope/typical)-.63*slope+debris
  const rise=clamp((q.floor-b.level)/Math.max(.01,b.stages.high-b.level))
  // Only a thin wash reaches the high stand. At the dry margin fade to
  // the adjacent substrate before the unit switches to the basin rim.
  return ramp01(supply-.86*rise)*(1-ramp01((rise-.49)/.51))
}
export function formationCover(sites,p){
  if(sites?.length)for(const s of sites){
    const q=formationSample(s,...p,s.level)
    if(!q)continue
    if(s.basin){
      if(q.cover==='native')continue
      if(q.unit==='ejecta-rim'&&rimDeposit(s,...p)<.54)continue
      // A shelf exposed this season must not sprout mature trees.
      if(q.water||q.unit==='lake-bed')return 'water'
      if(['playa-crust','wash-margin','littoral-shelf'].includes(q.unit))return 'sand'
    }
    if(s.volume){
      const [u,v]=formLocal(s,...p)
      const g=s.volume
      if(q.roof!=null||Math.abs(u)<g.half+18&&Math.abs(v)<g.radius*1.85)return 'passage'
      if(q.coverage<.54||q.cover==='native')continue
    }
    if(s.slide){
      if(q.coverage<.31||q.exposure<.25)continue
      // Only small loose fragments are decorative. Angular runout blocks
      // are supplied separately, with canonical positions and ownership.
      if(s.slide.angular&&q.deposited>.13)return 'runout'
      if(q.exposure<.47&&q.cover!=='bare_rock')return 'grass'
    }
    if(s.structure){
      if(q.coverage<.35||q.exposure<.41&&q.cover!=='gravel')continue
      if(q.exposure>.56)return 'bare_rock'
    }
    if(q.weight>.22)return q.water?'water':q.cover
  }
}

// Drift bearing and the cover fraction fit in one byte. The same byte
// reaches the panorama and the nearby material splat.
function driftInk(s,q){
  const angle=Math.round(Math.atan2(s.axis[1],s.axis[0])*16/Math.PI)&31
  return (angle<<3)|Math.round(7*q.coverage)
}

// Fraction through the bed on the atlas's measured section. In the
// panorama use two low bits per colour channel. Value 63 means an
// unlayered material. Ground masks have 44 codes on dry land above
// the tidal range, the same codes carry water depth only in open water.
function fraction(s,q,count){
  const h=(q.level-q.marker)/s.structure.spacing-q.layer
  return Math.floor(clamp(h)*count)%count
}
export function formationTone(s,q,background,x=s.p[0],z=s.p[1]){
  if(s.basin){
    if(q.cover==='native'||q.unit==='basin-rim')return [background,0]
    // Red carries signed depth on both sides of the bank, including
    // the island. Green distinguishes the rock/sand mix from salt and
    // blue controls exposure over the surrounding land.
    const depth=q.water?q.waterLevel-q.floor:Math.min(-.04,(s.basin.level??s.basin.bottom-3)-q.floor)
    const red=Math.round(clamp((depth+8)/16)*255)
    let cover=1,material=0
    if(q.unit==='littoral-shelf'){
      const sediment=shoreSediment(s,q,x,z)
      // The tuff continues up the crater. Elsewhere the wet substrate
      // grades back into vegetation within a metre above the lake.
      if(s.model!=='maar'&&!q.water)cover=Math.max(sediment,1-ramp01(-depth/.92))
      if(cover>0)material=Math.round(127*(1-sediment/cover))
    }else if(q.unit==='ejecta-rim'){
      material=127
      cover=rimDeposit(s,x,z)
    }else if(q.unit==='island')material=127
    else if(q.material==='salt')material=255
    else if(q.unit==='wash-margin')material=128+Math.round(114-95*clamp((q.floor-s.basin.bottom)/.26))
    return [(red<<16)|(material<<8)|Math.round(255*cover),251]
  }
  if(s.family==='aeolian'&&!q.water&&q.coverage>.045){
    const type=q.cover==='sand'?181:q.cover==='scrub'?182:q.cover==='scree'?183:184
    return [driftInk(s,q),type]
  }
  if((s.structure||s.host||s.slide)&&!q.water&&q.coverage>.015){
    const [rock,weight]=exposure(s,q)
    const phase=s.structure?fraction(s,q,63):63
    const tint=(background&0xfcfcfc)|((phase&48)<<12)|((phase&12)<<6)|(phase&3)
    return [tint,187+rock*8+Math.round(7*weight/255)]
  }
  return [landformTint(q,background),q.water?1:0]
}

// Each vertex of a continental deposit carries an interpolated normal
// in the two spare colour channels. Measure adjacent survey heights on
// the actual non-uniform grid, before adding trees and building vertices.
export function slopeTones(colour,pos,width,height){
  for(let j=1;j<height-1;j++)for(let i=1;i<width-1;i++){
    const k=j*width+i,a=4*k+3
    if(colour[a]<181||colour[a]>184)continue
    const l=(k-1)*3,r=(k+1)*3,t=(k-width)*3,b=(k+width)*3
    const nx=(pos[l+1]-pos[r+1])/(pos[r]-pos[l])
    const nz=(pos[t+1]-pos[b+1])/(pos[b+2]-pos[t+2])
    const scale=127/Math.hypot(1,nx,nz)
    colour[a-3]=128+Math.round(nx*scale)
    colour[a-2]=128+Math.round(nz*scale)
  }
}

// Alpha 2 is a dry wind surface. The material is sampled once per metre,
// independent of mask resolution. Retain existing cast shadows and roads.
export function paintFormations(mask,res,tile,mats){
  const [ox,oz]=tile.origin
  const count=Math.min(res,SIZE),step=SIZE/count
  const inks={sand:mats.sand,bare_rock:mats.rock,scree:mats.soil,scrub:mats.grass,grass:mats.grass,
    ice:mats.snow,snow:mats.snow,gravel:mats.soil,soil:mats.soil,wetland:mats.wetland}
  for(const s of tile.formations){
    const wind=s.family==='aeolian'
    for(let j=0;j<count;j++)for(let i=0;i<count;i++){
      const x=ox-HALF+(i+.5)*step,z=oz-HALF+(j+.5)*step
      const q=formationSample(s,x,z,s.level)
      if(!q||s.basin&&(q.cover==='native'||q.unit==='basin-rim'))continue
      const patch=noise(s.seed+230,x/10,z/10)
      if(q.unit==='ejecta-rim'&&rimDeposit(s,x,z)<.41+.27*patch)continue
      const minimum=wind?.044:(s.structure||s.host||s.slide) ? .009 : .29+patch*.28
      if(!q.water&&q.coverage<minimum)continue
      const loose=s.volume&&['scree','gravel','sand'].includes(q.cover)
      const ink=q.water?mats.water:loose||q.material==='salt'?mats.sand:inks[q.cover]??mats.rock
      // The whole apron carries a fractional exposure, including open
      // approaches. Only surfaces beneath the surveyed roof receive the
      // passage lighting code. A change of unit cannot draw a sharp border.
      const vault=s.volume&&q.roof!=null
      // The 2 m floor cuts the rock at a slightly different point than
      // the analytical bed. Carry shade into the overlapping abutment
      // so a side wall cannot acquire daylight below the roof.
      const through=vault&&vaultInterval(s,x,z)
      const stone=(s.structure||s.slide||s.host&&!vault)&&!q.water
      // Expose loose sand through the same filtered geological mask
      // as other fractional deposits. Leave the local rock or vegetation
      // underneath it, including where a bank crosses a sector edge.
      const shelf=q.unit==='littoral-shelf'&&!q.water
      const pigment=shelf?[strataInks.indexOf('sand'),Math.round(255*shoreSediment(s,q,x,z))]:stone?exposure(s,q):null
      const horizon=s.structure?211+fraction(s,q,44):0
      const light=through?passageLight(s,x,z):1
      const code=wind?driftInk(s,q):vault?35+Math.round(212*light):q.material==='salt'?243:128
      const lithology=vault?vaultInks.indexOf(s.rock):0
      // The low red bits are normally guard bits. Here they retain the
      // deposit type while the thin margin shows its original substrate.
      const group=ink===mats.sand?0:ink===mats.grass?1:ink===mats.soil?2:3
      const lo=Math.floor(res*i/count),hi=Math.floor(res*(i+1)/count)
      const end=Math.floor(res*(j+1)/count)
      const gain=clamp(1+.071*patch-(q.unit==='slip-face'?.057:q.unit==='yardang-trough'?.115:0),.47,1.24)
      for(let y=Math.floor(res*j/count);y<end;y++){
        for(let a=lo,k=4*(y*res+a);a<hi;a++,k+=4){
          const old=mask[k]>>3
          if(old===mats.paving||old===mats.asphalt||old===mats.rail||old===mats.runway||old===mats.water)continue
          if(pigment){
            const base=shelf&&s.model==='maar'?mats.rock:old
            mask[k]=base*8+pigment[0]
            mask[k+2]=pigment[1]
            mask[k+3]=horizon
            continue
          }
          mask[k]=wind?(q.coverage<.52?old:ink)*8+group:ink*8+4+lithology
          mask[k+1]=Math.min(255,Math.round(mask[k+1]*gain))
          mask[k+2]=code
          mask[k+3]=wind?2:vault?1:255
        }
      }
      tile.terrainMaterials|=1<<ink
      if(shelf&&s.model==='maar')tile.terrainMaterials|=1<<mats.rock
    }
  }
}
