import {hash} from './geo.js'
import {T} from './surfaces.js'
import {rectangle} from './venues/structure.js'
import {parishEaves,parishWall} from './russian-churches.js'
import {parishRoof} from './russian-cupolas.js'
import {campusRoof} from './russian-campus-roof.js'
import {campusWall} from './russian-campuses.js'

const churches=new Set(['bell-gable','stave','parish','basilica','onion','folded'])
const schoolPaint=[0x226b79,0x924034,0x31536e,0x327267]
const roofs=[0x346b5f,0x416c6a,0x39576b,0x4a6355]
const blue=0x28559b,cream=0xf8ecd2

function parishFinish(id,seed){
  if(id==='bell-gable'||id==='stave')return {c:0x966141,tex:T.siding,trim:0xf2d29f,roof:0x485158}
  if(id==='folded')return {c:0xe1d9c8,tex:T.precast,trim:0xb66546,roof:0x345e65}
  if(id==='parish'||id==='basilica'&&seed%2)return {c:0xb85b40,tex:T.brick,trim:cream,roof:roofs[seed%4]}
  return {c:id==='onion'?0xf3ecd6:0xa7c7cb,tex:T.limewash,trim:0xfff8e7,roof:roofs[seed%4]}
}

function campusFinish(hospital,id,seed){
  if(hospital)return {c:0xb48164,tex:T.brick,trim:0xe4cfad,roof:0x72736b}
  const brick=id==='ateliers'||seed%3===1
  return {c:brick?0xb26a4d:0xd3c7ad,tex:brick?T.brick:T.precast,trim:0xe7ddc5,roof:0x77766b}
}

// The town determines the local building tradition. Explicitly mapped
// religions, denominations, materials and specialist venues take priority.
export function russianCivic(world,f,regional,plan,venue,city){
  const t=f.tags,type=t.building,id=venue?.model.id
  if(city?.lang!=='ru'||regional?.quarter||t['building:material']||t['roof:material']||t.historic)return
  const church=type==='church',hospital=type==='hospital'
  if(church){
    if(t.amenity!=='place_of_worship'||t.religion!=='christian')return
    if(t.denomination&&!['orthodox','russian_orthodox'].includes(t.denomination))return
    if(!plan.rise||plan.inset||plan.shell||(venue?!churches.has(id):plan.main?.type!=='spire'))return
  }else if((!hospital&&type!=='school')||plan.main||plan.rise||venue&&!venue.model.campus)return
  const frame=venue||rectangle(f)
  if(!frame)return
  const {w,d}=frame,seed=hash(f.id+'/civic',world.s)
  if(church){
    if(d<5||w<2*d||w>2.6*d)return
    const finish=parishFinish(id,seed),enamel=id==='onion'||seed%2?blue:0x22675e
    const hall={...frame,id,rise:plan.rise,finish,enamel,front:parishWall}
    if(!venue){
      hall.spire=plan.reservation=plan.main
      plan.main=undefined
    }
    plan.colour=finish.roof
    plan.skin=T.seam
    hall.model={draw(k){
      parishRoof(k,hall)
      parishEaves(k,hall)
    }}
    return hall
  }
  // The smallest unequipped school can still have a five-letter sign.
  if(hospital?(w<20||d<11):(w<16.21||d<6.1))return
  const finish=campusFinish(hospital,id,seed)
  const enamel=hospital?0x69433b:id==='botanical'?0x2a6255:schoolPaint[(seed>>>7)%4]
  const hall={...frame,id,seed,hospital,rise:plan.rise,finish,enamel,front:campusWall}
  plan.colour=finish.roof
  hall.model={draw(k){
    venue?.model.draw(k)
    campusRoof(k,hall)
  }}
  return hall
}
