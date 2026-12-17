import {T} from './mesh.js'
import {hash,random,scale} from './geo.js'
import {books,black,metal,ivory,brass,steel,potPlant,vessel} from './fitting-tools.js'

const printColors=[
  [0x141d36,0x487bbe,0x4eb39a,0xffc958,0xd84957],
  [0x243952,0xf1c795,0xa55036,0xfdc42b,0xf06559],
  [0x15272a,0x316269,0x579d94,0xdda54e,0xf0e3ca],
  [0x392048,0x525f9b,0xb1618a,0xf3b1ab,0xffb747]
]

// Tiny original block prints. Generate terrain, night skies and mazes
// directly on the backing board. No external textures or fixed posters.
function poster(g,{x,b,w,h,motif},z,index,design){
  const {face,box,disc}=g
  const r=random(hash('print/'+index,motif))
  const [sky,far,near,gold,coral]=printColors[(motif+index)%printColors.length]
  const W=w-.082,H=h-.088
  const frame=g.m.n
  box(x,z,b,w,h,.031,black,T.wood)
  face(x,z+.017,b+.018,w-.037,h-.036,ivory)
  g.m.observe?.(frame,'pictureFrame')
  const paper=g.m.n
  face(x,z+.021,b+.044,W,H,sky)
  const cx=u=>x+W*(u-.5),cy=v=>b+.044+H*v
  const rect=(u,v,du,dv,c,layer=0)=>face(cx(u+du/2),z+.024+layer*.001,cy(v),du*W,dv*H,c)
  if(design===0){
    disc(cx(.61),z+.023,cy(.61),W*.224,gold,T.cloth,16)
    for(let i=0;i<9;i++){
      const h=r(.26,.49)
      rect(i/9,0,1/9,h,far)
      if(i%3)rect((i+.24)/9,h-.091,.042,.043,ivory,1)
      rect(i/9,0,1/9,r(.08,.21),near,2)
    }
    rect(.08,.89,.42,.027,coral)
  }else if(design===1){
    const n=7
    for(let i=0;i<4;i++){
      rect(.084+i*.117,.131+i*.079,.773-i*.117,.046,[far,near,coral,gold][i])
      rect(.084+i*.117,.175+i*.079,.058,.396-i*.078,[far,near,coral,gold][i])
    }
    for(let i=0;i<n;i++)rect(.092+i*.12,.758,.077,i%2?.073:.124,i%2?gold:coral)
  }else if(design===2){
    for(let i=0;i<9;i++)rect(r(.059,.929),r(.115,.929),.022,.021,ivory)
    for(const j of [-1,1]){
      for(let i=0;i<4;i++){
        const span=i<2?i+2:5-i
        rect(.5-span*.066,.49+j*(i+.65)*.064,span*.132,.061,j>0?gold:coral,i)
      }
    }
    rect(.187,.471,.626,.041,far,5)
    rect(.14,.145,.336,.021,near)
  }else if(design===3){
    for(let i=0;i<4;i++){
      rect(.12+i*.191,.11,.155,r(.32,.716),[near,far,gold,coral][i])
      rect(.136+i*.191,.125,.112,.155,sky,1)
    }
    rect(.126,.861,.673,.038,ivory)
  }else if(design===4){
    const c=W*.313
    disc(x,z+.024,cy(.56),c,coral,T.solid,15)
    disc(x,z+.025,cy(.56),c*.784,sky,T.solid,15)
    disc(x,z+.026,cy(.56),c*.45,gold,T.solid,12)
    for(let j=0;j<4;j++)rect(.21,.102+.024*j,.52-.064*j,.012,j%2?gold:far,4)
  }else if(design===5){
    // A signal tower above the surf.
    disc(cx(.68),z+.023,cy(.652),W*.211,coral,T.cloth,18)
    for(let i=0;i<7;i++)rect(.29+i*.009,.212+i*.081,.219-i*.018,.083,i%2?coral:ivory,1)
    rect(.271,.779,.257,.037,near,1)
    rect(.35,.81,.097,.077,gold,2)
    for(let j=0;j<3;j++)for(let i=0;i<7;i++)
      rect(i/7,0,1/7,(3-j)*.084+r(0,.052),[far,near,sky][j],j+2)
  }else if(design===6){
    // A little block-print spacecraft and its exhaust.
    for(let j=0;j<13;j++)rect(r(.044,.943),r(.047,.917),.018,.022,ivory)
    for(let n=0;n<6;n++){
      const w=[3,7,7,5,3,1][n]*.079
      rect(.5-w*.5,.364+n*.079,w,.078,n%2?coral:gold,1)
    }
    rect(.454,.509,.092,.126,sky,2)
    for(let i=-1;i<=1;i++)rect(.474+i*.091,.126+(i?.092:0),.052,i?.118:.21,i?gold:ivory)
  }else{
    for(let i=0;i<5;i++){
      const v=.23+.107*i
      for(let j=0;j<7;j++){
        const h=.024+.102*Math.abs(Math.sin(i*.87+j*.66))
        rect(.084+j*.118,v-h*.5,.093,h,[coral,gold,ivory,far,near][i],i)
      }
    }
    rect(.083,.854,.833,.012,ivory)
  }
  g.m.observe?.(paper,'poster')
}

export function gallery(g,f,s){
  if(!f.gallery)return
  const z=-f.d*.5-.004
  if(f.facing&&s.activity==='gaming')for(const hand of [-1,1]){
    const x=f.w*.344*hand
    g.box(x,z+.042,.988,.402,.031,.077,metal,T.metal,0,true)
    g.box(x,z+.045,1.019,.373,.008,.044,hand===1?0xff4287:0x446eff,T.display)
  }
  // Choose without replacement across the whole wall, with a fresh
  // palette and detail stream for each print in the series.
  const available=[0,1,2,3,4,5,6,7]
  for(const [i,print] of f.gallery.entries()){
    if(!available.length)available.push(0,1,2,3,4,5,6,7)
    const [design]=available.splice(print.motif%available.length,1)
    poster(g,print,z,i,design)
  }
}

export function controller(g,x,z,y,a,c=ivory){
  const witness=g.m.n
  const body=g.subframe(x,z,y,a)
  body.cushion(0,0,0,.209,.047,.108,c,T.enamel)
  for(const k of [-1,1]){
    if(g.m.lightDetail)body.box(.081*k,.046,.001,.057,.048,.122,c,T.solid,-k*.224)
    else body.cushion(.081*k,.046,.001,.057,.048,.122,c,T.solid,-k*.224)
  }
  for(const d of [0,1])body.box(-.053,.002,.046,d?.016:.051,.007,d?.05:.016,black)
  for(let j=0;j<4;j++){
    const angle=j*Math.PI/2
    const x=.056+.018*Math.cos(angle),z=.018*Math.sin(angle)
    const tone=[0xc64332,0x479873,0x2b5798,0xe0a52c][j]
    if(g.m.lightDetail)body.inset(x,z,.055,.009,tone,T.enamel,6)
    else body.pole(x,z,.046,.009,.009,tone,T.enamel,6)
  }
  g.m.observe?.(witness,'controller')
}

function consoleBox(g,x,z,y,w,c,game=true){
  const witness=g.m.n
  const {box,face}=g
  box(x,z,y,w,.101,.274,c,T.enamel)
  face(x,z+.139,y+.046,w*.64,.018,black)
  face(x-w*.401,z+.14,y+.053,.018,.011,0x52ddea,T.display)
  for(let j=0;j<3;j++)face(x+w*.4,z+.139,y+.028+j*.016,.047,.008,metal)
  if(game)g.m.observe?.(witness,'console')
}

function turntable(g,x,z,b,r){
  const player=g.m.n
  g.box(x,z,b,.421,.059,.341,metal,T.enamel)
  g.pole(x-.029,z,b+.058,.019,.155,steel,T.metal,18)
  const record=g.m.n
  g.pole(x-.029,z,b+.077,.006,.149,black,T.enamel,18)
  g.pole(x-.029,z,b+.083,.004,.039,r.pick([0xc65833,0xc6ad6e,ivory]),T.paper,9)
  g.m.observe?.(record,'record')
  g.pole(x-.029,z,b+.087,.009,.005,steel,T.metal,6)
  g.pole(x+.146,z-.069,b+.057,.049,.022,brass,T.brass)
  g.rod(x+.146,z-.069,b+.104,x+.052,z+.069,b+.098,.007,steel)
  g.box(x+.048,z+.076,b+.086,.022,.022,.037,ivory,T.enamel)
  g.m.observe?.(player,'recordPlayer')
}

export function speaker(g,x,z,b,w,h,c=black){
  const witness=g.m.n
  const {box,disc}=g,d=w*.787
  box(x,z,b,w,h,d,c,T.wood)
  for(const [t,radius] of [[.336,.347],[.762,.18]]){
    const y=b+h*t
    disc(x,z+d/2+.003,y,w*radius,0x0f1417,T.metal,13)
    disc(x,z+d/2+.006,y,w*radius*.815,0x46494a,T.metal,12)
    disc(x,z+d/2+.009,y,w*radius*.461,0x202329,T.enamel,10)
    disc(x,z+d/2+.012,y,w*radius*.236,0x696969,T.metal,8)
  }
  g.m.observe?.(witness,'speaker')
}

export function acoustic(g,x,z,b,s){
  const witness=g.m.n
  const {disc,box,face,rod}=g
  const body=0xbd7838
  // The overlapping bouts are extruded with a shallow dark sound box.
  for(const [y,radius] of [[.223,.185],[.436,.139]]){
    rod(x,z-.077,b+y,x,z+.025,b+y,radius,0x6d3824,T.wood,14,radius,true)
    disc(x,z+.029,b+y,radius*.96,body,T.wood,15)
  }
  disc(x,z+.033,b+.373,.078,0xe6ad62,T.wood)
  disc(x,z+.037,b+.373,.064,black)
  box(x,z,b+.438,.07,.562,.05,s.trim,T.wood)
  box(x,z,b+.967,.101,.168,.054,0x875030,T.wood)
  face(x,z+.036,b+.185,.161,.037,black)
  for(let i=0;i<12;i++)face(x,z+.029,b+.501+.037*i,.076,.004,steel)
  for(const side of [-1,1]){
    for(let i=0;i<3;i++)box(x+side*.057,z,b+.984+.058*i,.031,.016,.028,steel,T.metal)
    face(x+.016*side,z+.042,b+.21,.004,.839,ivory)
    rod(x,z-.06,b+.315,x+side*.177,z+.09,b+.021,.012,metal)
  }
  g.m.observe?.(witness,'guitar')
}

export function tvUnit(g,f,s,r){
  const {box,face,disc}=g,{w,d,crt}=f
  const color=s.activity==='records'?0x874436:s.wood
  const front=d/2
  box(0,0,.006,w-.114,.099,d-.077,black,T.wood)
  box(0,0,.102,w,.433,d,color,T.wood)
  box(0,0,.531,w+.019,.049,d+.016,s.trim,T.wood)
  for(let bay=-1;bay<=1;bay++){
    const X=w*.32*bay
    face(X,front+.003,.128,w*.298,.373,scale(color,.44))
    if(!bay){
      for(let j=0;j<2;j++)consoleBox(g,X,front-.117,.146+j*.12,w*.24,j?0x3e4341:0xb4b09e,s.activity==='gaming')
    }else{
      for(let j=0;j<3;j++){
        const h=.114
        box(X,front-.014,.136+j*h,w*.265,h-.012,.061,j===2?s.ink:color,T.wood)
        face(X,front+.021,.169+j*h,.091,.028,ivory)
      }
    }
  }
  const witness=g.m.n
  const W=crt?.724:Math.min(1.271,w-.45),H=crt?.598:W*.5625,z=crt?.016:0
  if(crt){
    box(0,z-.04,.581,W,H,.432,0x2b3035,T.enamel)
    g.cushion(0,z+.169,.64,W*.812,.453,.109,0x272e34,T.glass)
    for(let j=0;j<3;j++)disc(W*.416,z+.187,.688+j*.056,.018,steel,T.metal,7)
  }else{
    box(0,z,.58,.349,.031,.242,black,T.metal)
    box(0,z,.61,.087,.123,.057,black,T.metal)
    box(0,z,.687,W,H,.062,black,T.enamel)
  }
  const y=crt?.681:.71,Z=crt?z+.231:.035,L=crt?.531:W-.048,h=crt?.389:H-.05
  face(0,Z,y,L,h,0x203752,T.display)
  const n=14
  for(let j=0;j<n;j++){
    const x=L*((j+.5)/n-.5)
    const size=h*r(.102,.62)
    face(x,Z+.004,y,L/n,size,j%2?0x317694:0x31697e,T.display)
    if(!(j%3))face(x,Z+.007,y+size-.03,.026,.019,0xffaa39,T.display)
  }
  disc(-L*.174,Z+.009,y+h*.647,h*.14,0xff863a,T.display)
  g.m.observe?.(witness,'television')
  if(w>W+.394)for(const a of [-1,1])speaker(g,a*(w*.5-.124),0,.582,.182,.339)
}

export function shelving(g,f,s,r,stock){
  const witness=g.m.n
  const {box,face,pole}=g,{w,d,h}=f,front=d*.5
  const media=f.activity==='gaming'||f.activity==='records'
  const frame=media?metal:s.wood
  const count=Math.max(3,Math.min(6,Math.floor(h/.384)))
  const gap=(h-.114)/count
  for(const sign of [-1,1])
    box((w*.5-.022)*sign,0,.024,.044,h-.026,d,frame,T.wood)
  box(0,-d*.5+.013,.061,w-.056,h-.062,.026,scale(frame,.548),T.wood)
  for(let j=0;j<=count;j++){
    const base=.073+j*gap
    box(0,0,base,w-.054,.04,d,s.wood,T.wood,0,true)
    if(j===count)break
    if(media)face(0,front-.034,base+gap-.032,w-.085,.021,
      f.activity==='records'?0xffb167:j%2?0x3079e0:0xcc3973,T.display)
    if(stock===2)continue
    const x=w*.216,z=front-.18,y=base+.041
    if(f.activity==='records'){
      if(j===2)turntable(g,-w*.18,z,y,r)
      else if(j%2)books(g,0,z+.036,y,w*.821,gap*.874,r,true)
      else{
        const size=Math.min(.298,gap-.071),n=Math.floor(w*.867/(size+.024))
        for(let i=0;i<n;i++){
          const X=(i-(n-1)*.5)*(size+.018)
          const jacket=g.m.n
          box(X,0,y,size,size,.029,r.pick([0xb88846,s.ink,s.spot,ivory,0x3d6161]),T.cloth)
          const mid=y+size*.539
          if((j+i)%2){
            g.disc(X,.018,mid,size*.319,black,T.enamel,10)
            g.disc(X,.02,mid,size*.097,ivory,T.paper,7)
          }else{
            for(let k=-3;k<=3;k++){
              const h=size*(.19+.52*Math.abs(Math.cos(k*.49+j)))
              face(X+k*size*.116,.018,mid-h*.5,size*.083,h,k%2?black:ivory)
            }
          }
          face(X,.018,y+size*.081,size*.75,.006,black)
          g.m.observe?.(jacket,'recordSleeve')
        }
      }
    }else if(media&&j%2){
      consoleBox(g,-x,z,y,Math.min(.423,w*.396),j%3?0xb0aca1:0x494550)
      if(stock!==1)controller(g,x,z,y,.182,j%3?black:ivory)
    }else if(f.activity==='ceramics'){
      for(const dx of [-.31,0,.29])vessel(g,w*dx,z,y,gap*r(.46,.783),.09,dx?s.ink:s.spot)
    }else{
      const shelfSpace=stock===1?w*.32:w*r(.48,.84)
      books(g,-w*.423+shelfSpace*.5,z+.03,y,shelfSpace,gap*.86,r,media)
      if(shelfSpace<w*.594&&stock!==1){
        box(w*.281,z,y,w*.276,gap*.545,.286,j%2?s.ink:0xb29974,T.cloth)
        face(w*.281,z+.144,y+gap*.177,.131,.051,ivory)
      }
    }
  }
  if(h<2.13&&stock!==2)potPlant(g,-w*.262,front-.148,h,.784,r,true)
  if(f.activity==='gaming'&&stock!==2){
    const x=w*.218
    box(x,0,h,.197,.19,.201,0xff8835,T.display)
    pole(x,0,h+.189,.038,.056,brass,T.brass)
    face(x,.102,h+.031,.113,.112,black)
    face(x,.103,h+.051,.061,.071,0xffd168,T.light)
  }
  g.m.observe?.(witness,'bookcase')
}
