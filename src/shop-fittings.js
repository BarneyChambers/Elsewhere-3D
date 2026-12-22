import {wholesaleBins} from './venues/dispatch.js'
import {T} from './mesh.js'
import {scale} from './geo.js'
import {black,metal,steel,brass,ivory,potPlant} from './fitting-tools.js'

const goods=[0xb94732,0xe0b142,0x297174,0x325c8b,0x789449,0xceb889,0xd7722f]
const fabrics=[0x754339,0x42596b,0xd3ac89,0x568067,0xc2b4aa,0xd47746,0x334253,0x995c79]

// Each shop bay has a single gameplay container. Space groups of the
// same product together and thin only this bay after it has been opened.
function grocery(g,f,s,r,state){
  if(f.wholesale)return wholesaleBins(g,f,state)
  const {w,d,h}=f,{box,pole,face,rod}=g
  const top=f.produce?h*.72:h,z=d/2
  box(0,-.028,.026,w-.051,.183,d-.08,metal,T.metal)
  box(0,0,.193,w-.052,top-.253,.065,scale(s.ink,.68),T.metal)
  for(const x of [-1,1])box(x*(w/2-.032),0,.019,.061,top-.02,.106,steel,T.metal)
  const n=f.produce?2:4
  for(let i=0;i<n;i++){
    const y=.221+(top-.239)*i/n,depth=z-i*.022
    box(0,0,y-.046,w,.047,depth*2,ivory,T.enamel)
    for(const hand of [-1,1]){
      const fz=hand*(depth-.021)
      box(0,fz,y-.047,w,.052,.041,s.ink,T.enamel)
      const cols=f.produce?3:8
      for(let j=0;j<cols;j++){
        const x=(w-.09)*((j+.5)/cols-.5),b=hand*(depth/2+.018)
        const color=goods[(Math.floor(j/3)+i*2+s.scheme)%goods.length]
        if(j%3===1)face(x,fz+hand*.023,y-.04,.113,.038,ivory,T.solid,hand<0?Math.PI:0)
        const missing=state===2||r()<(state?.41:.082)
        if(f.produce){
          box(x,b,y,.616,.089,depth-.038,s.wood,T.wood)
          if(missing)continue
          const fruit=goods[[0,1,4,6][(i+j)%4]]
          for(let k=0;k<4;k++){
            const dx=x+(k-1.5)*.137
            // The tray hides the base. Close only the crown of each
            // fruit, leaving no duplicate caps at the shoulder.
            pole(dx,b,y+.087,.105,.064,fruit,T.solid,5,.055,false)
            rod(dx,b,y+.214,dx,b,y+.192,.019,fruit,T.solid,5,.055,'base')
          }
        }else if(!missing){
          const height=.149+.031*((Math.floor(j/3)+i)%3)
          if(i===2){
            pole(x,b,y,height,.079,color,T.enamel,7,.079,false)
            rod(x,b,y+height+.016,x,b,y+height,.079,steel,T.metal,7,.079,'base')
          }else{
            const width=Math.min(.194,(w-.09)/cols-.012)
            box(x,b,y,width,height,depth*.68,color,T.cloth)
            face(x,b+hand*(depth*.34+.002),y+height*.16,width,.057,ivory,T.solid,hand<0?Math.PI:0)
          }
        }
      }
    }
  }
  box(0,0,top-.086,w,.089,.163,s.ink,T.enamel)
  face(0,.083,top-.067,w*.73,.039,s.spot,T.solid)
}

function clothes(g,f,s,r,state){
  const {w,h,d}=f,{box,rod}=g
  box(0,0,.068,w,.065,d-.102,s.wood,T.wood)
  for(const sign of [-1,1]){
    const x=sign*(w*.5-.056)
    box(x,0,0,.077,.066,d-.152,metal,T.metal)
    box(x,0,.12,.054,h-.126,.057,metal,T.metal)
  }
  rod(-w/2,0,h-.044,w/2,0,h-.044,.024,brass)
  const start=r.int(0,fabrics.length-1)
  for(let i=0;i<11;i++){
    const x=(w-.203)*(i/11-.452)
    const y=h-.238
    rod(x,0,h-.038,x,0,y+.071,.009,steel,T.metal,4)
    for(const sign of [-1,1])rod(x,0,y+.071,x,sign*.227,y-.022,.016,s.wood,T.wood,4)
    if(state===2||r()<(state?.48:.09))continue
    const color=fabrics[(start+Math.floor(i/2))%fabrics.length]
    const length=r(.663,1.13),yaw=r(-.09,.09)
    box(x,0,y-length,.089,length,.415,color,T.cloth,yaw)
    box(x,0,y-length,.096,.041,.422,scale(color,.73),T.knit,yaw)
    for(const sign of [-1,1])
      box(x,sign*.225,y-length*.721,.108,length*.693,.116,scale(color,.92),T.cloth,yaw)
    if(i%3===2)box(x,.285,y-.267,.075,.111,.01,ivory,T.solid,yaw)
  }
}

function flowers(g,f,s,r){
  const {w,d,h}=f,{box,pole,rod}=g
  for(const a of [-1,1])for(const b of [-1,1])
    box(a*(w/2-.106),b*(d/2-.092),0,.057,h-.114,.061,metal,T.metal)
  const top=h-.341
  box(0,0,top-.061,w,.061,d,s.wood,T.wood)
  box(0,0,.102,w-.091,.044,d-.068,s.wood,T.wood)
  for(let i=0;i<4;i++){
    const x=w*((i+.5)/4-.5)
    const z=i%2?.14:-.152
    potPlant(g,x,z,top,r(.714,.991),r)
    if(!f.flowers)continue
    const hue=r.pick([0xe3a42e,0xc13538,0xee8550,0xb47ab4,ivory])
    for(let j=0;j<4;j++){
      const a=j*2.4,px=x+.091*Math.cos(a),pz=z+.084*Math.sin(a),y=top+r(.447,.646)
      rod(x,z,top+.113,px,pz,y,.007,0x587442,T.wood,4)
      pole(px,pz,y,.077,.024,hue,T.cloth,6,.061)
      pole(px,pz,y+.077,.013,.026,s.spot,T.cloth,5)
    }
  }
}

function salon(g,f,s,r){
  const {w,d,h}=f,{box,cushion,pole,face,rod}=g
  const z=-d*.5+.034,seat=d*.211
  const vinyl=r.pick([s.ink,s.fabric,0x663b39,0x48434a])
  box(0,z,0,w-.133,h,.069,s.trim,T.wood)
  face(0,z+.036,.946,w-.28,h-1.014,0x96aaae,T.frosted)
  for(const side of [-1,1]){
    box(side*(w/2-.076),z+.042,1.037,.062,h-1.14,.044,brass,T.brass)
    for(let i=0;i<4;i++)pole(side*(w/2-.076),z+.081,1.147+i*.218,.074,.041,0xffdb97,T.light,7)
  }
  box(0,z+.182,.834,w,.059,.402,s.wood,T.wood)
  for(const i of [-2,-1,0,1,2]){
    const x=.224*i,y=.893,bottle=r(.099,.224)
    pole(x,z+.168,y,bottle,.045,i%2?s.spot:ivory,T.enamel)
    pole(x,z+.168,y+bottle,.045,.024,metal,T.metal)
  }
  pole(0,seat,.012,.057,.326,metal,T.metal,14,.296)
  pole(0,seat,.061,.402,.082,steel,T.metal)
  cushion(0,seat,.438,.695,.156,.612,vinyl)
  cushion(0,seat+.294,.55,.656,.504,.178,vinyl)
  cushion(0,seat+.313,1.043,.348,.151,.141,vinyl)
  for(const hand of [-1,1]){
    box(hand*.34,seat,.502,.049,.227,.33,steel,T.metal)
    cushion(hand*.34,seat,.705,.095,.086,.492,vinyl)
    rod(hand*.216,seat-.26,.474,hand*.216,seat-.48,.221,.018,steel)
  }
  box(0,seat-.523,.188,.503,.031,.179,black,T.metal)
}

export function shopFitting(g,f,s,r,stock){
  switch(f.type){
    case 'market':grocery(g,f,s,r,stock);break
    case 'clothing':clothes(g,f,s,r,stock);break
    case 'planter':flowers(g,f,s,r);break
    case 'barber':salon(g,f,s,r);break
    default:return false
  }
  return true
}
