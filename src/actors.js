import * as THREE from 'three'
import {Batch,T,norm,minus,cross3,plus,STRIDE} from './mesh.js'
import {scale,random,TAU,clamp,mix,decay,dir} from './geo.js'

export function geometry(batch){
  const geo=new THREE.BufferGeometry()
  const data=new THREE.InterleavedBuffer(batch.data,STRIDE)
  for(const [name,length,start] of [['position',3,0],['normal',3,3],['uv',2,6],['surfaceData',2,8]])
    geo.setAttribute(name,new THREE.InterleavedBufferAttribute(data,length,start))
  geo.setIndex(new THREE.BufferAttribute(batch.indices,1))
  geo.computeBoundingSphere()
  return geo
}
// Positions in bind space, in metres. Local forward is -Z.
const joints=[
  ['hip',null,0,.921,0],['waist','hip',0,1.016,0],['chest','waist',0,1.261,0],
  ['neck','chest',0,1.51,-.018],['head','neck',0,1.584,-.035],
  ['pack','chest',0,1.434,.159],['cup','pack',-.191,1.257,.317],
  ...[-1,1].flatMap((s,i)=>[
    ['thigh'+i,'hip',s*.104,.917,0],
    ['calf'+i,'thigh'+i,s*.115,.511,-.026],
    ['foot'+i,'calf'+i,s*.115,.101,.007],
    ['upper'+i,'chest',s*.221,1.417,.003],
    ['lower'+i,'upper'+i,s*.267,1.13,0],
    ['hand'+i,'lower'+i,s*.279,.873,-.03]
  ])
]
const jointID=Object.fromEntries(joints.map(([n],i)=>[n,i]))
class Body extends Batch{
  constructor(index){
    super()
    this.hero=index===0;this.index=index;this.r=random(index*512+851)
    this.weights=[];this.bones=[];this.joint('hip')
  }
  joint(a,b=a,t=0){this.a=jointID[a];this.b=jointID[b];this.mix=t}
  vertex(p,n,u,v,t,c){
    this.weights.push(1-this.mix,this.mix,0,0)
    this.bones.push(this.a,this.b,0,0)
    return super.vertex(p,n,u,v,t,c)
  }
  finish(){
    const geo=geometry(this.bake())
    geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(this.bones,4))
    geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(this.weights,4))
    return geo
  }
  // Swept elliptical sections with rolled seams and folds. Surface normals
  // follow the actual cloth contours instead of a chain of rigid primitives.
  shape(cx,cz,profile,c,tex=T.cloth,segments=14,square=1,wrinkle=0){
    if(!this.hero)segments=Math.max(5,Math.round(segments*.56))
    const rows=[]
    const power=x=>Math.sign(x)*Math.pow(Math.abs(x),square)
    for(let j=0;j<profile.length;j++){
      const [y,w,d,x=0,z=0]=profile[j]
      const row=[]
      for(let i=0;i<segments;i++){
        const a=i*TAU/segments
        const bulge=1+wrinkle*(Math.sin(a*4.9+y*18)+.63*Math.cos(a*3.04+y*53))
        const fold=j>0&&j<profile.length-1?wrinkle*.14*Math.sin(a*2+y*9.8):0
        row.push([cx+x+w*power(Math.cos(a))*bulge,y+fold,cz+z+d*power(Math.sin(a))*bulge])
      }
      rows.push(row)
    }
    const start=this.n
    for(let j=0;j<rows.length;j++){
      const row=rows[j], shade=profile[j][5]??1
      for(let i=0;i<=segments;i++){
        const k=i%segments
        const u=minus(row[(k+1)%segments],row[(k+segments-1)%segments])
        const v=minus((rows[j+1]||row)[k],(rows[j-1]||row)[k])
        const n=norm(cross3(v,u))
        const shadeNoise=1+wrinkle*Math.sin(k*1.67+j*4)*1.32
        const idx=this.vertex(row[k],n,i/segments*1.6,(row[k][1]-profile[0][0])*2.35,tex,scale(c,shade*shadeNoise))
        if(i>0&&j>0)this.indices.push(idx-segments-2,idx-1,idx,idx-segments-2,idx,idx-segments-1)
      }
    }
    const end=start+(rows.length-1)*(segments+1)
    for(let i=2;i<segments;i++)this.indices.push(start,start+i-1,start+i,end,end+i,end+i-1)
  }
  ell(x,y,z,a,b,d,c,t=T.solid,k=12){
    const profile=[]
    for(let j=0;j<=6;j++){
      const phi=Math.PI*(j/6-.5)
      profile.push([y+Math.sin(phi)*b,Math.max(.001,Math.cos(phi)*a),Math.max(.001,Math.cos(phi)*d)])
    }
    this.shape(x,z,profile,c,t,k)
  }
  strap(points,w,c,t=T.cloth,ax=[1,0,0]){
    const v=ax.map(a=>a*w*.5)
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i]
      this.quad(plus(a,v,-1),plus(a,v),plus(b,v),plus(b,v,-1),c,t,.23,.31)
    }
  }
}
const trousers=[0x363a34,0x423934,0x29343d,0x3e3934,0x3a423a]
const jackets=[0xc45824,0x6b7569,0x63524a,0x414c54,0x80614a,0x86796a,0x5a3733,0x423f36,0x5d6669]
const skins=[0xac7654,0x9b9075,0x8a826e,0x776a5a,0xb1a189,0x6f6654,0x9d8979,0x786a60,0x98856f]

function legs(m,s,j,trouser){
  const x=s*.109
  const boot=m.hero?0x493324:0x332d29,sole=0x24221f
  m.joint('thigh'+j)
  m.shape(x,0,[
    [.451,.065,.071,0,-.02,.74],[.485,.082,.092,0,-.025,.97],[.533,.081,.086,0,-.03,1.13],
    [.557,.068,.082,0,-.018,.78],[.587,.083,.094,0,-.019],[.63,.084,.09,0,-.022,1.18],
    [.673,.089,.107,0,-.016],[.748,.094,.112,0,-.009],[.79,.093,.119,0,.008,.82],
    [.846,.101,.124,0,.006],[.917,.106,.124,-s*.007,.013],[.974,.086,.096,-s*.011,0,.84]
  ],trouser,T.cloth,14,.87,.048)
  if(m.hero){
    m.shape(s*.198,.023,[[.637,.018,.058],[.648,.034,.075],[.769,.036,.08],[.792,.018,.073]],scale(trouser,1.14),T.cloth,10,.42)
    m.box([s*.232,.016],.747,.012,.047,.144,0x41443e,T.cloth,[1,0],true)
    m.box([s*.239,.015],.749,.008,.019,.017,0x1c1e1e,T.metal)
    m.strap([[x,.84,.13],[x,.81,.137],[x,.782,.13]],.115,0x2b302d)
    m.beam([x-.052,.806,.136],[x+.052,.806,.136],.003,0x737061,T.cloth,4)
  }
  m.joint('calf'+j)
  m.shape(x,0,[
    [.153,.067,.072,0,.012,.73],[.189,.074,.079],[.219,.069,.077,0,.011,.78],
    [.247,.078,.092,0,.013],[.266,.068,.071,0,.008,.75],[.305,.076,.088,0,.012],
    [.352,.082,.087,0,.014],[.419,.07,.076,0,.01,.9],[.453,.075,.077,0,-.001,1.1],
    [.47,.068,.069,0,-.005,.75],[.498,.079,.084,0,-.02],[.543,.071,.08,0,-.021]
  ],trouser,T.cloth,13,.94,.05)
  m.shape(x,0,[[.062,.069,.083,0,.011],[.131,.07,.08],[.163,.073,.084],[.182,.078,.091],[.205,.073,.08]],boot,T.rust,12,.77)
  m.joint('foot'+j)
  m.shape(x,-.051,[
    [.011,.076,.147,0,-.004],[.045,.079,.152],[.058,.077,.144]
  ],sole,T.solid,14,.56)
  m.shape(x,-.051,[
    [.045,.075,.144],[.071,.079,.142,0,0,1.13],[.101,.073,.129,0,.01],[.112,.07,.102,0,.028],[.145,.068,.079,0,.05],[.17,.069,.079,0,.05]
  ],boot,T.rust,14,.68,.019)
  if(m.hero){
    for(let i=-3;i<=3;i++)m.box([x,-.052+i*.034],.002,.133,.019,.024,0x242222,T.solid,[1,0],true)
    for(let i=0;i<5;i++)m.beam([x-.037,.107+i*.012,-.134+i*.015],[x+.037,.111+i*.012,-.126+i*.015],.004,0x796544,T.cloth,4)
    m.box([x,.082],.063,.093,.048,.016,0x211f1b,T.solid)
  }
}
function arms(m,s,j,shirt,skin){
  const x=s*.226,r=m.r
  const end=m.hero?0x302a21:skin
  const short=!m.hero&&m.index%3===1
  m.joint('upper'+j)
  m.shape(x,0,[
    [1.091,.06,.064,.046*s,0,.66],[1.125,.075,.076,.042*s,.002],[1.154,.083,.074,.041*s,.002,.84],
    [1.177,.074,.071,.038*s,0,.71],[1.214,.081,.08,.034*s,0,1.11],
    [1.238,.075,.079,.03*s,.002,.95],[1.302,.09,.091,.026*s,.001],
    [1.371,.091,.089,.016*s,0,1.02],[1.428,.096,.092,-.002*s,.002],[1.473,.075,.076,-.018*s,0,1.07],[1.491,.04,.042,-.029*s,0,.91]
  ],shirt,T.cloth,16,.93,.07)
  if(m.hero){
    m.shape(x+.017*s,0,[[1.326,.097,.096],[1.335,.096,.095]],0x74402a,T.cloth)
    m.box([x+.112*s,.009],1.342,.007,.067,.066,0x353b33,T.cloth)
    m.box([x+.117*s,.01],1.369,.005,.009,.053,0xc2b795,T.solid)
    m.box([x+.117*s,.01],1.351,.005,.01,.053,0xa55031,T.solid)
  }else{
    m.ell(x+s*.059,1.302,-.061,.031,.085,.019,0x512c21,T.rust)
  }
  m.joint('lower'+j)
  m.shape(s*.274,0,[
    [.839,.046,.047,s*.005,-.033,.63],[.873,.053,.056,s*.004,-.028,.75],[.892,.059,.06,s*.005,-.027,.82],
    [.914,.069,.068,s*.004,-.025],[.949,.059,.06,0,-.018,.85],[.979,.066,.074,0,-.011,1.09],
    [1.023,.075,.079,0,-.008],[1.087,.083,.077,-s*.005,-.002,1.11],[1.124,.071,.071,-s*.007,0,.8],[1.165,.062,.06,-s*.006]
  ],short?skin:shirt,short?T.solid:T.cloth,13,.87,m.hero?.083:.066)
  if(m.hero)m.shape(s*.282,-.032,[[.852,.056,.058],[.887,.056,.061]],0x332f28,T.knit)
  m.joint('hand'+j)
  m.ell(s*.28,.809,-.048,.042,.086,.061,end,T.cloth,11)
  m.ell(s*.248,.805,-.104,.019,.057,.022,end,T.cloth,8)
  for(let i=0;i<4;i++){
    const z=-.096+.028*i,d=.696+Math.abs(1.37-i)*.014
    m.beam([s*.285,.786,z],[s*.275,d+.042,z-.012],.016,end,T.cloth,6,.014,true)
    m.beam([s*.275,d+.042,z-.012],[s*.247,d,z-.008],.014,end,T.cloth,6,.012,true)
  }
}
function head(m,skin){
  const hair=m.hero?0x38291e:m.r.pick([0x2f261d,0x514033,0x685e4d,0x453e31])
  m.joint('neck')
  m.shape(0,-.014,[[1.428,.093,.091],[1.532,.074,.08],[1.628,.066,.065,0,-.02]],skin,T.solid)
  m.joint('head')
  m.shape(0,-.035,[
    [1.532,.046,.045,0,-.062,.64],[1.55,.063,.071,0,-.045,.87],[1.59,.078,.094,0,-.016],
    [1.628,.089,.106,0,-.004,.94],[1.661,.092,.108,0,0,1.04],[1.692,.092,.101,0,.002,.81],
    [1.718,.095,.113,0,0],[1.788,.088,.1,0,.013],[1.824,.052,.072,0,.022],[1.838,.018,.036,0,.027]
  ],skin,T.solid,19,.91,.012)
  m.ell(0,1.644,-.146,.018,.041,.026,scale(skin,1.03))
  for(const s of [-1,1]){
    m.ell(s*.092,1.646,-.031,.019,.033,.017,scale(skin,.82))
    m.ell(s*.037,1.673,-.135,.028,.02,.011,m.hero?0x684835:0x3c2920)
    m.ell(s*.036,1.675,-.144,.014,.007,.006,m.hero?0x322c25:0xcabfa1)
    m.beam([s*.015,1.695,-.141],[s*.066,1.701,-.128],.008,hair,T.solid,6)
    m.ell(s*.076,1.709,-.004,.024,.074,.086,hair,T.clothDark)
  }
  m.ell(0,1.722,.012,.101,.101,.091,hair,T.clothDark)
  m.ell(0,1.597,-.144,.035,m.hero?.005:.035,.009,0x311816)
  if(!m.hero){
    m.ell(.011,1.607,-.148,.023,.007,.007,0xa3926d)
    m.ell(-.042,1.592,-.126,.02,.048,.012,0x57271e,T.rust)
    if(m.index%2===1)m.ell(0,1.746,-.014,.102,.098,.113,hair,T.clothDark)
    return
  }
  m.shape(0,-.052,[[1.519,.042,.057,0,-.039],[1.54,.067,.084,0,-.028],[1.588,.079,.092,0,-.004]],hair,T.clothDark,17,.92,.023)
  m.shape(0,-.028,[
    [1.683,.094,.116],[1.715,.106,.126],[1.777,.107,.126,0,.003,1.07],[1.805,.1,.12,0,.005],
    [1.831,.082,.107,0,.013],[1.854,.054,.07,0,.028],[1.861,.016,.025,0,.031]
  ],0x282b2a,T.knit,26,.97,.028)
  m.shape(0,-.025,[
    [1.674,.102,.118,0,0,.7],[1.68,.111,.13],[1.721,.115,.135,0,0,1.04],[1.739,.112,.134],[1.744,.108,.129,0,0,.7]
  ],0x30302c,T.knit,28,.94,.018)
  m.box([.068,.089],1.689,.033,.041,.011,0x835137,T.wood,dir(-.58),true)
}

function pack(m){
  const canvas=0x58543a,pocket=0x4f5238,tape=0x343627,buckle=0x232622,leather=0x62432a
  m.joint('chest')
  for(const s of [-1,1]){
    m.strap([[s*.15,1.102,.17],[s*.21,1.248,-.038],[s*.166,1.39,-.137],[s*.141,1.478,-.089],[s*.141,1.505,.007],[s*.156,1.469,.134],[s*.107,1.405,.226]],.062,tape)
    m.box([s*.166,-.144],1.345,.052,.063,.018,buckle,T.solid)
  }
  m.strap([[-.16,1.32,-.13],[0,1.318,-.163],[.16,1.32,-.13]],.026,tape,T.cloth,[0,1,0])
  m.joint('pack')
  m.shape(0,.245,[
    [.924,.121,.084],[.944,.194,.135,0,0,.83],[.999,.212,.132,0,.005],[1.113,.204,.145],
    [1.186,.214,.149],[1.317,.205,.138,0,0,1.12],[1.406,.185,.128,0,-.005,.81],[1.461,.171,.114],[1.51,.134,.094,0,-.021]
  ],canvas,T.cloth,28,.48,.043)
  m.shape(0,.261,[
    [1.311,.19,.121,0,.01,.6],[1.324,.219,.158,0,.012,.9],[1.358,.22,.151,0,.008],[1.448,.204,.14],
    [1.489,.18,.133,0,-.012,1.12],[1.506,.121,.101,0,-.012,.94]
  ],0x656045,T.cloth,22,.52,.034)
  m.shape(0,.395,[
    [1.016,.115,.031],[1.039,.149,.047],[1.174,.147,.052],[1.24,.143,.047],[1.262,.129,.031]
  ],pocket,T.cloth,20,.35,.04)
  m.shape(0,.402,[[1.187,.146,.042],[1.198,.151,.052],[1.237,.152,.05],[1.256,.14,.047]],0x636042,T.cloth,20,.42,.02)
  for(const s of [-1,1]){
    m.shape(.198*s,.239,[[1.001,.039,.067],[1.025,.056,.085],[1.193,.055,.086],[1.233,.043,.071]],canvas,T.cloth,14,.5,.034)
    m.shape(.198*s,.239,[[1.175,.062,.09],[1.213,.062,.09]],tape,T.cloth,12,.55)
    m.strap([[.103*s,1.471,.121],[.11*s,1.514,.252],[.108*s,1.468,.382],[.11*s,1.375,.425],[.11*s,1.332,.431],[.11*s,1.293,.392],[.109*s,1.257,.442],[.109*s,1.203,.457],[.109*s,1.062,.445],[.115*s,1,.39]],.029,tape)
    for(const y of [1.311,1.088]){
      const z=y>1.2?.421:.452
      m.box([.109*s,z],y-.027,.05,.049,.018,buckle,T.metal,[1,0],true)
      m.box([.109*s,z+.011],y-.017,.031,.025,.008,0x787357,T.metal)
    }
    m.beam([.185*s,1.302,.34],[.198*s,1.425,.349],.005,leather,T.cloth)
    m.strap([[.202*s,1.236,.312],[.196*s,1.146,.351],[.19*s,1.071,.381]],.02,0x38392a)
    m.strap([[s*.194,1.038,.347],[s*.216,.916,.375],[s*.214,.839,.331]],.022,tape)
    // Edge piping and a row of webbing loops.
    for(let j=0;j<3;j++)m.box([.204*s,.339],1.05+j*.045,.066,.021,.009,tape,T.cloth)
  }
  m.box([.058,.46],1.134,.047,.104,.008,0xab511e,T.cloth)
  m.box([.058,.466],1.16,.031,.013,.003,0xe9924c,T.cloth)
  m.box([-.016,.436],1.371,.08,.051,.009,0x2b2e23,T.cloth)
  m.beam([-.042,1.387,.442],[-.016,1.409,.442],.003,0xc8b28a,T.solid)
  m.beam([-.016,1.409,.442],[.008,1.387,.442],.003,0xc8b28a,T.solid)
  // Rolled blanket and retaining straps.
  m.beam([-.261,.928,.34],[.266,.928,.34],.102,0xb69c78,T.plaid,18,.103,true)
  for(const s of [-1,1]){
    m.beam([s*.132,.928,.34],[s*.168,.928,.34],.108,0x3c3929,T.cloth,17,.108,true)
    m.beam([s*.258,.928,.34],[s*.269,.928,.34],.079,0x63523b,T.wood,14,.078,true)
    m.box([s*.15,.45],.924,.043,.034,.012,buckle,T.metal)
  }
  m.joint('cup')
  m.beam([-.192,1.262,.319],[-.247,1.198,.356],.008,0x918564,T.metal,7)
  m.pole([-.244,.372],1.069,.138,.061,0x8e8b79,T.metal,15,.063)
  m.pole([-.244,.372],1.193,.009,.067,0xb4ac99,T.metal,15)
  m.pole([-.244,.372],1.205,.003,.057,0x37322b,T.solid,15)
  for(let k=0;k<8;k++){
    const point=i=>[-.296-Math.sin(i*Math.PI/8)*.049,1.141+Math.cos(i*Math.PI/8)*.043,.372]
    m.beam(point(k),point(k+1),.007,0xa7a08e,T.metal,5)
  }
}
function makeBody(i){
  const m=new Body(i),shirt=jackets[i%jackets.length],skin=skins[i%skins.length],trouser=trousers[i%trousers.length]
  m.shape(0,0,[[.824,.13,.086],[.848,.193,.12],[.91,.198,.131],[.993,.183,.121],[1.041,.161,.114]],trouser,T.cloth,17,.8,.039)
  m.joint('waist')
  m.shape(0,0,[
    [.93,.186,.119,0,0,.54],[.951,.199,.139],[.982,.206,.147,0,0,.89],[1.008,.193,.127,0,0,.7],
    [1.043,.2,.141],[1.067,.181,.132,0,0,.9],[1.129,.186,.14],[1.19,.19,.143],[1.265,.2,.144],[1.303,.184,.13]
  ],shirt,T.cloth,22,.84,.068)
  m.joint('chest')
  m.shape(0,0,[
    [1.143,.168,.132,0,0,.87],[1.187,.191,.141],[1.23,.193,.145],[1.268,.204,.146],
    [1.328,.214,.15],[1.386,.232,.134],[1.431,.235,.119],[1.465,.205,.119],[1.496,.141,.11,0,0,.92],[1.515,.091,.081]
  ],shirt,T.cloth,22,.9,.04)
  m.strap([[0,1.016,-.15],[0,1.182,-.151],[0,1.328,-.158],[0,1.48,-.119]],.011,0x353429)
  if(!i){
    m.shape(0,.045,[[1.419,.136,.129,0,0,.78],[1.461,.197,.159,0,0,.88],[1.496,.203,.154],
      [1.522,.191,.167],[1.55,.161,.139,0,.018,.91],[1.568,.129,.096,0,.016,1.08]],shirt,T.cloth,25,.9,.074)
    m.shape(0,-.024,[[1.484,.11,.107],[1.536,.12,.106],[1.567,.105,.097]],0x343732,T.knit,16,.94,.06)
  }else{
    for(let j=0;j<13;j++){
      const p=[m.r(-.122,.12),-.139],y=m.r(1.164,1.422)
      m.ell(p[0],y,p[1],m.r(.009,.047),m.r(.019,.091),.013,m.r.pick([0x683326,0x43251e,0x542a21]),T.rust,6)
    }
  }
  for(let k=0;k<2;k++){legs(m,k===0?-1:1,k,trouser);arms(m,k===0?-1:1,k,shirt,skin)}
  head(m,skin)
  if(i===0)pack(m)
  return m.finish()
}
const bodies=new Map()
export class Actor {
  constructor(index,material){
    if(!bodies.has(index))bodies.set(index,makeBody(index))
    this.hero=index===0
    this.root=new THREE.SkinnedMesh(bodies.get(index),material)
    const byName=this.joints={}
    const bones=joints.map(([name,parent,x,y,z])=>{
      const b=new THREE.Bone();b.name=name;b.position.set(x,y,z)
      if(parent){
        const a=joints[jointID[parent]]
        b.position.x-=a[2];b.position.y-=a[3];b.position.z-=a[4]
        byName[parent].add(b)
      }else this.root.add(b)
      return byName[name]=b
    })
    this.root.bind(new THREE.Skeleton(bones))
    this.root.frustumCulled=false
    this.phase=0;this.move=0;this.crouch=0;this.run=0;this.hurt=0
    this.root.matrixAutoUpdate=true
  }
  pose(state,t,dt){
    const j=this.joints,hero=this.hero
    const speed=state.speed||0
    const walk=this.move=decay(this.move,clamp(speed/(hero?1.85:.92)),13,dt)
    const fast=this.run=decay(this.run,clamp((speed-(hero?2.46:1.42))*.45),9,dt)
    const squat=this.crouch=decay(this.crouch,state.crouch?1:0,14,dt)
    this.phase+=dt*(speed/(hero?mix(1.58,2.63,fast):1.25)*TAU)
    const ph=this.phase, swing=Math.sin(ph),breath=Math.sin(t*2.5)
    const attack=state.attack||0,hit=Math.sin(Math.PI*attack)
    const stumble=state.stagger||0,fall=state.fall||0,air=state.air?1:0
    const gait=walk*(1-air*.59)
    j.hip.position.y=.921+gait*(.035+.022*fast)*(-.67-Math.cos(ph*2))-.286*squat-.643*fall-.022*air
    j.hip.rotation.set(-.02*squat+fall*1.49,.128*swing*gait,.04*Math.cos(ph)*gait+.058*stumble)
    j.waist.rotation.set(-.025-.055*walk-.125*fast-.18*squat-(hero?0:.176)+.29*stumble,-swing*.17*gait,(hero?0:.065*Math.sin(ph+.31)))
    j.chest.rotation.set(-.031+breath*.008-.146*hit-.17*squat,-.166*swing*gait+hit*.18,-.018*swing*gait)
    j.head.rotation.set(.035+.077*fast-.03*breath+(.115+.093*Math.sin(t*2))*(hero?0:1)+.127*squat,hero?.029*Math.sin(t*1.3):Math.cos(t*1.57)*.15,hero?0:.182*Math.sin(t*1.89))
    for(let i=0;i<=1;i++){
      const s=i?1:-1
      const step=ph+Math.PI*i,a=Math.sin(step),b=Math.cos(step)
      const leg=gait*(.48+.34*fast)*a
      const knee=gait*(.114+(.67+.91*fast)*Math.max(0,b))
      j['thigh'+i].rotation.set(leg+.056+fast*.24+squat*.81+.27*air,0,s*.032)
      j['calf'+i].rotation.x=-knee-.115-squat*1.39-air*(.75+.18*s)
      j['foot'+i].rotation.x=.053+(-leg+knee)*.56-.23*fast+.59*squat-.03*air
      const reach=hero?0:.63+.31*Math.sin(t*2.2+i)
      j['upper'+i].rotation.set(-a*gait*(hero?.47+.26*fast:.29)-.122+reach+hit*(hero?1.71:.94)-stumble*.79,0,
        s*(.089+.039*gait+.13*air+.23*stumble+(hero?0:.135)))
      j['lower'+i].rotation.set(.24+.36*walk+.61*fast+.09*a+(.48*hit*(1-attack))-.48*hit,0,-s*.11)
      j['hand'+i].rotation.x=-.1-hit*.3
    }
    j.pack.rotation.x=-.02+Math.cos(ph*2+.42)*gait*.039
    j.cup.rotation.set(.15+Math.sin(ph+.41)*gait*.37,0,-.19+.25*Math.cos(ph)*gait)
  }
  dispose(){this.root.skeleton.dispose();this.root.removeFromParent()}
}

