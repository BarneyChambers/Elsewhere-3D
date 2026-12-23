import {at} from '../geo.js'
import {T} from '../mesh.js'

export const bunker={id:'bunker',title:'Underground bunker',underground:true}
const steel=0x46524f,signal=0xf7ba37,vault=0x314441,blue=0x3c6b77
const enamel=0xe2e0cb,iron=0x263536,mattress=0xada489,red=0x99352b
const lampWhite=0xf4f0c8,orange=0xcf6a2c

// A side wing of the civil defence works, downstream of the last stair.
// All five floors share the lower security gallery's surveyed level.
// The original reserve and escape routes remain outside the blast door.
export function buildShelter(k){
  const {tile,guide,terms,branch:b,q,u,v,room,box,stripe,panel,lamp,owns,low:y}=k
  const {base:m,near:n}=tile
  const id=b.id+'/shelter',a=q(40.66,44),c=q(42.34,44)
  const first=tile.solids?.length
  room(37,44,46,50,y,3.48,{n:true,s:[[39.6,43.4]]},{refuge:id})
  room(35,50,48,72,y,4.35,{n:[[37,46,3.48]],e:[[54,56],[68,70]],s:[[39.6,43.4]]},{refuge:id,planName:'Dormitory'})
  room(48,50,63,65,y,4.35,{w:true,s:[[53.4,57.6]]},{refuge:id,planName:'Mess'})
  room(48,65,63,72,y,4.35,{w:true,n:true,s:[[54,57]]},{refuge:id,planName:'Radio'})
  room(35,72,63,81,y,4.35,{n:true},{refuge:id,planName:'Water and air'})
  if(owns(41.5,44)){
    const doors=tile.metroDoors??=[]
    doors.push({id,p:q(41.5,44),a,b:c,u,out:v.map(t=>-t),w:1.68,y,
      name:b.code+'   EMERGENCY SHELTER',kind:'metro',metro:true,store:false})
    tile.solid(a,c,y,2.35,id)
    for(const side of [-1,1]){
      tile.obstacle(q(41.5+side*1.12,44),u,.55,.76,y,2.64)
      tile.obstacle(q(41.5+side*2.79,44),u,1.59,.85,y,3.85)
      const x=41.5+side*1.12
      box(x,44,y,.55,2.64,.76,steel,T.treadPlate)
      for(let i=0;i<5;i++)box(x,43.608,y+.11+i*.457,.55,.185,.029,signal,T.mark)
      box(x+side*.65,43.82,y+.93,.46,.93,.26,iron,T.louver)
      box(x+side*.65,43.673,y+1.45,.32,.242,.058,0x86ec84,T.light)
    }
    box(41.5,44,y+2.35,2.84,.37,.76,steel,T.treadPlate)
    for(const side of [-1,1])for(const z of [43.72,44.28]){
      box(41.5+side*2.79,z,y,1.59,3.85,.29,vault,T.precast)
      box(41.5+side*2.79,z,y+.96,1.62,.5,.32,signal,T.enamel)
    }
  }
  panel(41.5,43.62,y+2.94,6.87,.91,terms.bunker+'    /    '+b.code,'n',red)
  panel(41.5,44.51,y+2.76,2.94,.47,'↑   '+guide.exit,'s',vault)
  lamp(41.5,43.17,y+4.05)
  lamp(41.5,47,y+3.25)
  for(const x of [38.3,44.7]){
    if(owns(x,47)){
      box(x,47,y+2.91,1.38,.306,5.91,steel,T.louver)
      for(let i=0;i<4;i++)box(x,45+i*1.33,y+2.76,1.37,.129,.094,lampWhite,T.light,n)
    }
  }
  for(const side of [-1,1]){
    const x=41.5+side*1.487
    stripe(q(x,41),q(x,76),y,.083,signal)
  }
  const obstacle=(x,z,w,d,h)=>tile.obstacle(q(x,z),u,w,d,y,h)
  const fixture=(key,type,name,x,z,h)=>tile.fixtures.push({id:id+'/'+key,type,name,p:q(x,z),y:y+h})
  // Two tiers of tubular bunks. The lower mattress of each stack can
  // be used for sleep from the cross aisles on either side of the bed.
  panel(41.5,50.19,y+3.46,5.97,.61,terms.dorm+'   /   24','s',blue)
  for(const side of [-1,1])for(let j=0;j<6;j++){
    const x=41.5+side*4,z=53+j*3.46
    if(!owns(x,z))continue
    obstacle(x,z,2.24,1.054,2.21)
    for(const s of [-1,1])for(const t of [-1,1])
      m.pole(q(x+s*1.074,z+t*.479),y,2.206,.044,steel,T.metal,5)
    for(let i=0;i<2;i++){
      const h=y+.366+1.182*i
      box(x,z,h,2.18,.107,1.01,steel)
      box(x,z,h+.108,2.07,.153,.927,mattress,T.cloth)
      box(x+side*.736,z,h+.253,.479,.109,.693,enamel,T.cloth)
      box(x-side*.382,z,h+.246,1.34,.099,.952,(j+i)%2?blue:0x737d50,T.plaid)
      box(x-side*.921,z,h+.342,.18,.023,.951,enamel,T.knit,n)
    }
    box(x,z+.483,y+2.086,2.16,.08,.062,steel)
    for(let i=0;i<5;i++)box(x-side*1.073,z,y+.221+.379*i,.071,.063,.933,steel,T.metal,n)
    fixture('bed'+side+'-'+j,'bed','Rest in lower bunk',x,z-.51,.693)
  }
  for(const z of [52,59,66,71]){
    for(const x of [38.5,44.5])lamp(x,z,y+3.98,false,v)
    if(owns(41.5,z))box(41.5,z,y+4.095,12.86,.241,.28,vault)
  }
  panel(47.823,55,y+3.34,3.53,.64,terms.mess,'w',orange)
  panel(47.823,69,y+3.34,3.53,.64,terms.radio,'w',blue)
  panel(41.5,71.82,y+3.34,5.91,.68,terms.water+'   /   '+terms.air,'n',blue)
  // Mess tables, green enamel benches, mugs and dotted plate settings.
  for(const x of [51.5,56,60.5])for(const z of [53.5,60.5]){
    if(!owns(x,z))continue
    obstacle(x,z,2.986,2.253,.884)
    box(x,z,y+.79,2.97,.092,.967,0xb28c62,T.wood)
    for(const s of [-1,1]){
      box(x+s*1.03,z,y,.112,.802,2.143,steel)
      box(x,z+s*.937,y+.438,2.98,.094,.36,vault,T.enamel)
      for(const t of [-1,1]){
        n.pole(q(x+t*.666,z+s*.251),y+.886,.034,.159,enamel,T.porcelain,8)
        n.pole(q(x+t*.388,z+s*.338),y+.886,.122,.068,blue,T.enamel,7)
      }
    }
    lamp(x,z,y+3.95)
  }
  panel(62.796,57,y+2.31,6.83,.71,terms.kitchen,'w',orange)
  for(const x of [51.4,60.1]){
    if(!owns(x,66.1))continue
    obstacle(x,66.1,3.03,1.12,1.879)
    box(x,66.1,y,3,.97,1.09,steel,T.louver)
    box(x,65.85,y+.97,2.988,.89,.588,vault)
    for(let i=-1;i<2;i++){
      const a=x+i*.922
      box(a,66.17,y+1.15,.804,.581,.121,iron)
      box(a,66.246,y+1.224,.647,.424,.049,i===-1?0xaf7639:0x598c70,T.screen)
      for(let j=0;j<5;j++)
        n.pole(q(a+j*.138-.277,66.396),y+.966,.083,.044,j===0?red:enamel,T.enamel,6)
    }
    lamp(x,66.76,y+3.96)
  }
  // Paired filter banks with a shared spout. Use the same collection
  // rules as a public fountain and keep the interactable at its lip.
  for(const x of [36.8,39,44.1,46.3,51,53.2,58,60.2]){
    const z=78.5
    if(!owns(x,z))continue
    obstacle(x,z,1.93,1.93,3.31)
    m.pole(q(x,z),y,3.2,.858,x<49?blue:vault,T.seam,12)
    for(const h of [.2,1.54,3.104])m.pole(q(x,z),y+h,.119,.925,steel,T.metal,12)
    m.pole(q(x,z),y+3.24,1.11,.241,iron,T.metal,8)
    m.beam(at(q(x,z),y+2.48),at(q(x,z-1),y+2.48),.137,enamel,T.clock,9)
  }
  if(owns(41.5,78.5)){
    obstacle(41.5,78.5,1.417,.793,.902)
    box(41.5,78.5,y,1.41,.882,.79,steel,T.louver)
    box(41.5,78.5,y+.88,1.414,.068,.796,enamel,T.enamel)
    box(41.5,78.5,y+.95,1.17,.012,.566,blue,T.basin)
    box(41.5,78.786,y+.913,.109,.617,.122,enamel,T.metal)
    box(41.5,78.52,y+1.437,.115,.094,.594,enamel,T.metal)
    fixture('water','water','Fill bottle at filter',41.5,78.2,1.315)
  }
  for(const x of [37,41.5,46,51,56,61])lamp(x,75,y+3.93)
  panel(41.5,80.817,y+2.26,2.771,.583,terms.water,'n',blue)
  // Conceal outlines of bunks, machinery and walls together with the floor.
  if(tile.solids)for(let i=first;i<tile.solids.length;i++)tile.solids[i].refuge=id
}
