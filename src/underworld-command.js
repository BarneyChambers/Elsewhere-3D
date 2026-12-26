import {at,roll} from './geo.js'
import {T} from './mesh.js'

const iron=0x293538,edge=0x65777b,rubber=0x141a1c,ivory=0xe5e0c9,olive=0x62694a
const amber=0xd89629,red=0xb74832,blue=0x315568,mint=0x8bfdcf,cold=0xd3edff
const both=[-1,1]

// Transport tubes and sealed crates alternate along the secure room.
// These hold no separate stock. Lit, labelled cases in the centre aisle
// are the only search targets, with one persistent ID per reserve.
export function ordnance(k){
  const {box,part,pipe,odd,worn,warning,slip}=k
  for(const s of both)for(const t of both)box(s*1.522,t*.673,0,.092,.092,2.335,edge)
  for(const h of [.11,.829,1.548,2.267])box(0,0,h,3.194,1.423,.082,iron)
  for(let row=0;row<3;row++){
    const h=.192+row*.719
    if((row===1)===odd){
      for(const s of both){
        const x=s*.724
        if(s===1&&worn)continue
        box(x,0,h,1.307,1.203,.483,odd?olive:0x72684d,T.seam)
        box(x,0,h+.48,1.33,1.235,.073,edge)
        for(const d of both)part(x+d*.439,0,h,.066,1.245,.566,iron)
        slip(x,-.608,h+.185,.355,.184)
      }
    }else{
      for(const s of both){
        const z=s*.309
        pipe([-1.37,z,h+.279],[1.37,z,h+.279],.279,odd?olive:0x7d855f,T.metal,10)
        for(const d of both){
          pipe([d*1.29,z,h+.279],[d*1.409,z,h+.279],.292,iron,T.metal,10)
          pipe([d*.991,z,h+.279],[d*.914,z,h+.279],.284,amber,T.enamel,10,.284,false)
        }
      }
    }
  }
  box(0,-.678,2.173,2.645,.079,.173,iron)
  warning(0,-.72,2.19,2.61)
}

// A double-sided switching island. The near pass adds individual ports
// and stencilled IDs. A failed bank shows an amber service light.
export function servers(k){
  const {box,part,face,wire,lamps,slip,odd,worn}=k
  box(0,0,0,4.733,3.163,.177,iron,T.treadPlate)
  for(const s of both){
    box(0,s*1.472,3.35,4.698,.196,.231,edge)
    box(0,s*1.472,3.331,4.373,.146,.038,odd?mint:cold,T.light)
    box(0,s*.764,.174,4.532,1.428,3.095,s===1?0x344147:iron,T.louver)
    for(const x of [-2.19,2.19])box(x,s*1.433,3.238,.106,.239,.173,edge)
  }
  for(let j=-2;j<=2;j++){
    const x=j*.889,failed=worn&&j===-1
    box(x,-1.499,.31,.868,.069,2.846,failed?0x66543d:edge)
    face(x,-1.537,.385,.766,2.712,rubber)
    for(let i=0;i<6;i++){
      const h=.452+.427*i
      face(x,-1.541,h,.699,.359,iron,T.louver)
      if(!failed)lamps(x-.128,-1.548,h+.13,3)
    }
    if(failed)part(x,-1.551,1.716,.619,.029,.084,amber,T.light)
    slip(x,-1.544,2.824,.27,.117)
    for(const s of both)wire([x+s*.238,.346,3.268],[x+s*.176,.079,3.745],.051,s===1?blue:red,T.metal,5)
  }
  box(0,0,3.691,4.629,.563,.247,iron,T.louver)
  for(const s of both)box(s*1.629,0,3.925,.64,.455,.475,edge,T.seam)
}

// The monitor feeds are small landscape mosaics, not extra cameras.
// Low ridges, runway lights and a reticle read in the torch and in a
// blackout. Everything is baked into the branch's two ordinary batches.
function feed(k,x,h,i){
  const {point,box,face,n,seed}=k
  box(x,.089,h-.044,1.423,.164,.687,iron)
  const at=(a,b,z=-.001)=>point(x+a,z,h+b)
  const sky=i%2?0x6590a6:0x60868c,land=i%2?0x253641:0x1e3533
  k.m.quad(at(.662,0),at(-.662,0),at(-.662,.598),at(.662,.598),sky,T.display)
  const hill=j=>at((j-3)*.22,.284+.189*roll(seed,i*11+j),-.008)
  for(let j=0;j<6;j++){
    n.quad(at((j-2)*.22,0,-.008),at((j-3)*.22,0,-.008),hill(j),hill(j+1),land,T.display)
  }
  const lane=(a,b)=>at(a,b,-.013)
  n.quad(lane(.39,0),lane(-.39,0),lane(-.022,.308),lane(.022,.308),0x485c61,T.display)
  for(let j=0;j<4;j++){
    const w=.056-j*.013
    for(const s of both)face(x+s*(.33-j*.086),-.02,h+.036+j*.072,w,w*.5,ivory,T.display)
  }
  for(const s of both){
    face(x+s*.099,-.024,h+.293,.107,.012,cold,T.display)
    face(x,-.024,h+.25+s*.086,.012,.097,cold,T.display)
  }
  face(x+.57,-.025,h+.504,.051,.039,i===3?red:mint,T.display)
}

// Three profiles share wall pegs. Use solid silhouettes for the barrel,
// stock and receiver so the outline survives a missing detail packet.
function rackPiece(k,x,h,profile){
  const {box,part,pipe,wire,face}=k
  const grip=profile===2?0x695545:iron
  const body=profile===1?0x38494b:rubber,short=profile===0
  const z=.183
  for(const s of both)part(x+s*.343,.233,h-.105,.035,.214,.064,edge)
  box(x-.174,z,h-.066,.666,.095,.127,body)
  box(x+.327,z,h-.047,short?.345:.414,.074,.087,grip)
  box(x+.53,z,h-.116,.118,.105,.18,grip)
  pipe([x-.497,z,h],[x-(short?.599:.704),z,h],.022,iron,T.metal,5)
  pipe([x+.08,z,h-.043],[x+.153,z,h-.193],.043,grip,T.metal,4)
  pipe([x-.119,z,h-.049],[x-(short?.13:.187),z,h-.239],.063,body,T.metal,4)
  part(x-.094,z,h+.068,.432,.069,.023,edge)
  if(!short){
    part(x-.018,z,h+.087,.063,.04,.049,iron)
    wire([x-.182,z,h+.131],[x+.109,z,h+.131],.039,body,T.metal,6)
  }
  for(let i=0;i<4;i++)face(x-.423+i*.052,z-.051,h-.018,.023,.056,edge)
}

export function watch(k){
  const {box,part,face,lamps,slip}=k
  // Armour plate, pegboard, illuminated head rail, console and returns.
  box(0,.428,0,8.4,.092,4.16,iron,T.seam)
  box(0,.34,2.334,4.792,.11,1.677,0x9eaaa9,T.precast)
  for(let j=-1;j<=1;j++){
    const x=j*1.55
    for(let i=0;i<3;i++)rackPiece(k,x,2.669+.528*i,(i+j+3)%3)
    for(let i=0;i<2;i++)feed(k,j*1.444,.991+.704*i,3*i+j+1)
  }
  box(0,.007,.851,4.591,.934,.078,edge,T.treadPlate)
  box(0,.211,.038,4.429,.412,.829,iron,T.louver)
  for(const x of [-1.544,0,1.544]){
    part(x,-.233,.931,.755,.271,.029,rubber)
    for(let i=0;i<4;i++)part(x,-.319+i*.059,.961,.669,.035,.011,edge,T.louver)
    part(x-.515,-.234,.929,.109,.177,.052,iron)
  }
  for(const s of both){
    const x=1.786*s
    box(x,-.056,0,.791,.73,.861,iron)
    for(let j=0;j<3;j++){
      face(x,-.425,.048+j*.259,.733,.236,edge)
      part(x,-.441,.198+j*.259,.256,.067,.032,iron)
    }
    box(s*2.327,.177,.929,.084,.457,3.178,iron)
    const bank=s*3.272
    box(bank,.052,0,1.754,.747,3.992,olive,T.seam)
    for(let i=0;i<2;i++){
      const a=bank+(i-.5)*.833
      face(a,-.326,.143,.784,3.718,iron)
      for(let j=0;j<7;j++){
        const b=.207+j*.506
        face(a,-.333,b,.724,.439,j%2?edge:olive,T.louver)
        if(j===2||j===4)slip(a,-.347,b+.122,.318,.186)
        else lamps(a,-.344,b+.124,4)
      }
    }
    box(bank,.021,3.989,1.79,.839,.16,iron)
    box(bank,-.411,4.017,1.517,.039,.071,amber,T.light)
  }
  box(0,.015,4.019,4.81,.866,.136,iron)
  for(const x of [-1.55,0,1.55])box(x,-.303,3.971,1.42,.19,.056,cold,T.light)
}

// Rough blasted faces between the existing concrete piers, above the
// guard routes. Leave the two entries and the central descent uncovered.
function rockBay(k,x,s){
  const {q,mid:y,tile:{base:m,seed},branch:b}=k
  const ridge=(j,row)=>{
    const rough=roll(seed,100*x+j*5+row+s)
    const z=row===1?.521+rough*.719:.116
    return at(q(x+j*1.5,56.5+s*(8.5-z)),y+(row===0?2.313+rough:row===1?4.638+rough:7.375))
  }
  const triangle=(p,r,t,c)=>s===b.side?m.tri(r,p,t,c,T.gorgeWall):m.tri(p,r,t,c,T.gorgeWall)
  for(let j=0;j<5;j++)for(let row=0;row<2;row++){
    const a=ridge(j,row),r=ridge(j+1,row),t=ridge(j+1,row+1),p=ridge(j,row+1)
    triangle(a,r,t,0x69655d)
    triangle(a,t,p,0x72706a)
  }
}

// A travelling crane straddles the motor pool. No post enters the
// circulation lanes. The two tracks and suspended hook clear the beam
// lights and the existing overhead pipes on both sides of the survey.
export function commandGantry(k){
  const {tile:{base:m,near:n},q,mid:y,box,owns,stripe}=k
  const p=(x,z,h)=>at(q(x,z),y+h)
  // Keep the service loop open to vehicles, with a pedestrian gap between
  // the hazard posts at each stair. The two elevations overlap in plan.
  function threshold(x,z){
    for(const s of both){
      const foot=q(x+s*.899,z)
      if(!k.tile.owns(foot))continue
      m.pole(foot,y,1.08,.134,amber,T.enamel,7)
      m.pole(foot,y,.162,.192,iron,T.metal,7)
      for(const h of [.39,.8])n.pole(foot,y+h,.167,.141,iron,T.metal,7,.141,false)
      k.tile.obstacle(foot,k.u,.293,.293,y,1.08)
    }
  }
  threshold(26,64.38)
  for(const i of k.branch.portals.keys())threshold(52*i,32.52)
  for(const s of both){
    const z=56.5+s*6.427
    for(const x of [10,18,26,34]){
      if((s<0||x===10||x===34)&&owns(x+4,z))rockBay(k,x+.25,s)
    }
    // Segment long runs at the same support bays as the branch mesh.
    for(let x=6;x<52;x+=8)if(owns(x,z)){
      box(x,z,y+5.116,8,.442,.184,iron)
      box(x,z,y+5.066,8,.061,.416,edge)
      box(x,z,y+5.544,8,.061,.416,edge)
    }
    for(let x=2;x<=50;x+=8)if(owns(x,z)){
      const wall=56.5+s*8.137
      m.beam(p(x,wall,3.714),p(x,z,5.211),.187,edge,T.metal,4)
      box(x,z,y+5.579,.194,1.088,.194,iron)
      box(x,z,y+5.799,.284,.151,.284,amber,T.enamel,n)
      box(x,wall-s*.341,y+3.417,.486,.073,.08,cold,T.light,n)
    }
    // High-contrast floor arrows visible from either entry aisle.
    const tip=26+s*4.3
    for(const dz of both)stripe(q(tip+1.47*s,56.5+dz),q(tip,56.5),y,.21,ivory)
  }
  // Two box girders with a low maintenance rail and travelling trolley.
  const x=23.12,z=56.38
  if(owns(x,z)){
    for(const s of both){
      const a=x+s*.968
      box(a,56.5,y+4.711,.36,.351,13.68,amber,T.enamel)
      box(a,56.5,y+4.647,.476,.071,13.82,iron)
      box(a,56.5,y+5.045,.474,.067,13.82,amber)
      for(let j=0;j<=7;j++)box(a,49.851+j*1.899,y+5.106,.049,.685,.052,amber,T.metal,n)
      box(a,56.5,y+5.781,.051,.049,13.357,amber,T.metal,n)
      for(const end of both)box(a,56.5+end*6.427,y+4.576,.649,.441,.993,iron)
      box(x,56.5+s*6.42,y+4.653,1.94,.327,.311,amber)
      for(let j=0;j<5;j++)box(x+(j-2)*.272,56.5+s*6.59,y+4.667,.136,.282,.044,iron,T.enamel,n)
    }
    box(x,z,y+4.317,2.53,.336,1.679,amber,T.enamel)
    box(x,z,y+4.202,1.541,.159,1.153,iron,T.louver)
    for(const s of both){
      box(x+s*1.192,z,y+4.278,.081,.076,1.31,cold,T.light)
      m.beam(p(x+s*.546,z,4.238),p(x+s*.174,z,3.598),.033,edge,T.metal,5)
      box(x+s*.132,z,y+3.384,.11,.282,.251,amber)
    }
    box(x,z,y+3.252,.39,.149,.29,iron)
    const arc=j=>p(x+.183*Math.sin(j*.653),z,3.109+.183*Math.cos(j*.653))
    for(let i=0;i<8;i++)m.beam(arc(i),arc(i+1),.058,amber,T.metal,6)
  }
  // The lintel frames the signed descent above the four metre opening.
  if(owns(26,64.36)){
    box(26,64.61,y+3.258,5.322,1.132,.627,iron,T.louver)
    box(26,64.281,y+3.277,4.265,.127,.077,cold,T.light)
    for(const s of both){
      box(26+2.303*s,64.605,y+2.595,.46,1.828,.724,edge)
      for(let i=0;i<4;i++)box(26+2.303*s,64.223,y+2.732+i*.439,.446,.151,.063,amber,T.enamel)
    }
  }
}
