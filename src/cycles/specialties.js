import {M,white,chrome,steel,black,iron,ivory,delta,signs} from '../coach/mesh.js'
import {strut,band,tube,mould,flank,arch,carbon} from './parts.js'
import {headlight} from './steering.js'

export function scooter(m,p){
  const {seatX:x,seat:y,rear,front,kit,has,form,stem,rr}=p
  const {style}=p,cut=style===1,sport=style===3,trim=style===2
  const cub=form==='cub',thin=cub&&cut,mod=!cub&&!sport&&!cut,w=thin?.069:cub?.118:mod?.218:.201
  const tip=x+(cub?.116:.168),end=rear-(cut?.018:sport?.097:.18)
  const bar=stem[0],b=rr+.119
  if(!thin){
    if(sport){
      mould(m,[[end,b+.176,y+.028,w*.463],[rear+.143,b+.007,y+.049,w*.966],
        [x-.031,b-.061,y-.048,w],[tip,.253,y-.151,w*.583]],white,M.paint,.45)
      flank(m,[[rear+.062,y-.036],[x-.019,y-.11],[x+.05,y-.218],[x-.153,y-.216]],w-.007,white,M.secondary,.028)
    }else if(cut){
      mould(m,[[end,b+.116,y-.094,w*.414],[rear+.188,b+.024,y-.084,w*.819],
        [x-.047,b-.087,y-.077,w*.826],[tip,.313,y-.157,w*.372]],white,M.paint,.804)
    }else mould(m,[[end,b+.124,y-.131,w*.539],[rear-.048,b-.071,y-.082,w*.924],
      [x-.146,b-.066,y-.061,w],[x+.088,b-.038,y-.077,w*.764],[tip,.244,y-.113,w*.584]],
      white,M.paint,mod?.868:.449)
    if(mod){
      for(const side of signs){
        const a=w*.413,z=.137*side
        mould(m,[[rear-.136,b+.062,b+.141,a*.73,z],[rear+.063,b-.041,y-.143,a*1.384,z],
          [x-.083,b-.049,y-.158,a*1.38,z],[x+.046,b+.016,y-.186,a*.526,z]],white,M.paint,.764)
        if(m.near){
          for(let j=0;j<5;j++)m.bar([rear+.116+j*.03,b+.054,.261*side],[rear+.14+.03*j,b+.137,.26*side],.012,.009,carbon)
          strut(m,[rear-.132,b+.086,side*.214],[x+.012,b+.071,.24*side],.009,chrome,M.chrome)
        }
      }
    }
  }
  if(cub){
    tube(m,[[x,y-.074,0],[x+.121,.473,0],[bar-.071,.459,0],[bar+.082,.623,0],stem],
      thin?.032:.066,white,M.paint)
  }else{
    m.block((tip+bar)*.5,.239,0,bar-tip+.197,.101,.358,.037,white,M.paint)
    m.box((tip+bar)*.5,.293,0,bar-tip+.061,.019,.323,carbon,M.rubber)
    if(m.fine)for(const s of signs)for(let j=0;j<3;j++){
      strut(m,[tip,.305,(.067+.034*j)*s],[bar-.043,.305,(.067+.034*j)*s],.005,chrome,M.chrome)
    }
  }
  if(!thin){
    const w=cut?.132:cub?.163:mod?.238:.216
    for(const s of signs){
      const rows=[[bar-.021,cub?.392:.245,w*.746],[bar+.113,.543,w],[bar+.047,p.barY-.194,w*.96],
        [bar-.026,p.barY-.109,.109]]
      for(let k=1;k<rows.length;k++){
        const [a,h,z]=rows[k-1],[b,j,q]=rows[k]
        m.quad([a,h,z*s],[a+.044,h,0],[b+.044,j,0],[b,j,q*s],cub?ivory:white,cub?M.matte:M.paint)
      }
      if(m.near)tube(m,rows.map(([a,h,z])=>[a,h,s*z]),.012,chrome,M.chrome)
    }
    strut(m,[bar+.149,.51,0],stem,cub?.056:.081,white,M.paint,.061)
    if(m.near)for(let i=0;i<3;i++)band(m,bar+.154-i*.009,.577+.034*i,0,.007,.119,iron)
    if(trim){
      for(const s of signs){
        tube(m,[[bar-.017,.331,s*w*.692],[bar+.209,.542,s*w*.697],
          [bar+.168,p.barY-.226,s*w*.649],[bar-.036,p.barY-.108,s*.025]],.012,chrome,M.chrome)
        tube(m,[[rear-.067,b+.091,s*.193],[rear+.039,b-.056,s*.239],
          [x-.087,b-.026,s*.231],[tip,b+.036,s*.092]],.013,chrome,M.chrome)
      }
      for(let i=0;i<4;i++)band(m,bar+.201-.006*i,.546+i*.053,0,.011,w*1.322,chrome,M.chrome)
    }else if(sport){
      mould(m,[[bar-.039,.354,p.barY-.132,.092],[bar+.082,.396,p.barY-.122,.169],
        [bar+.206,.573,p.barY-.166,.117],[bar+.26,.68,p.barY-.213,.048]],white,M.paint,.396)
    }
  }
  m.block((rear+x)*.5,y-.111,0,x-rear+.069,.129,thin?.092:.173,.031,white,M.paint)
  const saddleEnd=cut?x-.192:end+.074
  mould(m,[[saddleEnd,y-.077,y-.021,.079],[cut?x-.142:rear+.022,y-.092,y+(sport?.082:.021),cub?.131:.167],
    [x-.018,y-.098,y,.149],[tip,y-.097,y-.019,.068]],kit.leather,kit.saddle==='Contrast'?M.secondary:M.fabric)
  if(m.near&&!cut)band(m,x-.184,y+(sport?.042:.003),0,.012,.309,carbon,M.fabric)
  if(trim){
    const back=rear-.059
    m.block(back,y+.147,0,.065,.156,.257,.034,kit.leather,M.fabric)
    for(const s of signs)tube(m,[[rear+.091,y-.141,s*.146],[back-.01,y+.146,s*.135],[back-.037,y+.147,0]],.012)
  }
  if(has('spare')){
    const pt=[rear-.199,y-.056,0]
    m.beam(delta(pt,-.063),delta(pt,.049),rr,rubberGrey,M.rubber,20)
    m.disk(delta(pt,-.064),rr*.674,white,M.paint,16)
    m.disk(delta(pt,-.067),rr*.275,chrome,M.chrome,12)
    m.beam(delta(pt,-.066),delta(pt,-.081),rr*.121,iron,M.steel,8)
  }
}
const rubberGrey=0x333335
export function outfit(m,p){
  const {rear,rr,has,sideZ:z}=p
  const a=rear-.123,x=p.seatX-.126,b=Math.max(x+1.123,p.front+.126),w=.319
  for(const d of [rear+.231,p.seatX+.219])strut(m,[d,.253,.074],[d,.253,z+.419],.031,iron)
  mould(m,[[a,.342,.516,.237,z],[rear+.142,.234,.537,w,z],[x+.24,.218,.461,w,z],
    [x+.337,.207,.276,w,z],[x+.856,.218,.278,w,z],[b-.121,.261,.48,w*.754,z],
    [b,.367,.462,.124,z]],white,M.paint,.479)
  const army=has('army'),seatTone=army?0x503b2e:0x362526
  const front=x+.879,rim=army?iron:chrome
  // A recessed footwell below the screen leaves the rider's knees clear.
  mould(m,[[front,.268,.714,.296,z],[front+.088,.274,.713,.296,z],
    [b-.107,.398,.603,.241,z],[b+.009,.407,.478,.125,z]],white,M.paint,army?.449:.811)
  m.block(x+.605,.282,z,.529,.019,.566,.009,carbon,M.fabric)
  if(m.fine)for(let j=-3;j<=3;j++)strut(m,[x+.361,.292,z+j*.063],[front,.292,z+j*.063],.005,iron)
  m.block(front-.042,.618,z,.038,.138,.477,.019,iron,M.steel)
  m.block(x+.177,.537,z,.372,.105,.443,.041,seatTone,M.fabric)
  m.block(x-.021,.68,z,.097,.413,.487,.044,seatTone,M.fabric)
  for(const s of signs){
    const d=z+s*(w-.021)
    const outside=z+s*(w+.004)
    m.quad([a,.388,d],[x+.373,.243,d],[x+.373,.599,d],[a,.702,d],white,M.paint)
    m.quad([x+.373,.243,d],[front+.082,.251,d],[front+.087,.704,d],[x+.373,.599,d],white,M.paint)
    tube(m,[[a,.702,d],[x+.373,.599,d],[front,.714,d],[b-.124,.596,z+s*.235]],.014,rim,M.chrome)
    if(m.fine){
      tube(m,[[x+.249,.568,d],[x+.292,.629,d],[x+.414,.649,d],[x+.471,.588,d]],.012,rim,M.chrome)
      for(let i=0;i<4;i++)strut(m,[x+.623+i*.036,.467,outside-.019*s],
        [x+.649+i*.036,.535,outside-.019*s],.008,iron)
    }
    if(m.near){
      m.box(x+.18,.558,outside,.126,.031,.016,chrome,M.chrome)
      m.box(x-.074,.44,outside,.201,.052,.019,white,M.secondary)
    }
  }
  m.pane(()=>m.quad([front,.718,z-.242],[front,.718,z+.242],
    [front-.074,.946,z+.218],[front-.074,.946,z-.218],steel,M.glass))
  if(m.near){
    for(const s of signs)strut(m,[front,.711,z+s*.242],[front-.074,.951,z+s*.218],.011,rim,M.chrome)
    strut(m,[front,.718,z-.27],[front,.718,z+.27],.009,rim,M.chrome)
    strut(m,[b-.069,.364,z-.177],[b-.069,.364,z+.177],.021,rim,M.chrome)
    m.block(a-.011,.458,z,.039,.065,.174,.011,0xab301d,M.tail)
  }
  const hub=[rear+.308,rr,z+.396]
  arch(m,p,hub,rr+.029,p.width*.718,-1.572,1.443,.106)
  headlight(m,p,delta(hub,.142,rr+.071),.071,'Round')
  if(army){
    const point=[a+.171,.724,z]
    m.beam(point,delta(point,0,.111),rr*.873,rubberGrey,M.rubber,20)
    m.disk(delta(point,0,.113),rr*.624,white,M.paint,18,1)
    m.disk(delta(point,0,.116),rr*.341,iron,M.steel,12,1)
    m.box(a,.55,z,.076,.251,.523,0x615843,M.fabric)
  }
}
