import {upholstery} from './personal.js'
import {M,white,chrome,steel,black,iron,ivory,delta,signs,sweep} from '../coach/mesh.js'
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
      const repair=p.owner.kind==='repair'&&s===p.owner.side
      const rows=[[bar-.021,cub?.392:.245,w*.746],[bar+.113,.543,w],[bar+.047,p.barY-.194,w*.96],
        [bar-.026,p.barY-.109,.109]]
      for(let k=1;k<rows.length;k++){
        const [a,h,z]=rows[k-1],[b,j,q]=rows[k]
        m.quad([a,h,z*s],[a+.044,h,0],[b+.044,j,0],[b,j,q*s],repair?p.owner.donor:cub?ivory:white,repair?M.steel:cub?M.matte:M.paint)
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
  const line=[[saddleEnd,y-.077,y-.021,.079],[cut?x-.142:rear+.022,y-.092,y+(sport?.082:.021),cub?.131:.167],
    [x-.018,y-.098,y,.149],[tip,y-.097,y-.019,.068]]
  upholstery(m,p,line)
  mould(m,line,kit.leather,kit.saddle==='Contrast'?M.secondary:M.fabric)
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
  const {rear,rr,has,sideZ:z,style:i,formCut:j}=p
  const army=has('army'),sport=i===1,canvas=i===2,boat=i===3
  const rim=army?iron:chrome,hide=army?0x504032:0x3a2522
  const x=p.seatX+.061,a=rear-(boat?.258:sport?.043:.126)
  const b=Math.min(p.F-.044,Math.max(x+.863,p.front+(sport?.174:boat?.274:.064)))
  const w=.31,front=Math.min(b-.19,x+[.618,.657,.649,.584][i])
  const brow=[.739,.645,.819,.714][i]+[-.038,.057,-.012,.028][j]
  const sill=[.631,.471,.662,.586][i],deck=canvas?.881:boat?.79:sport?.625:.734
  // Draw the entire rolled lip and walk-in well as a U, open at the
  // top. Keep the three passenger mount points fixed on all four tubs.
  const profile=[[a,.329,deck-.088,boat?.046:sport?.171:.246],[x-.251,.232,deck,w],
    [x-.025,.211,.671,w],[x+.164,.203,sill,w],[front-.193,.203,sill+.024,w],
    [front,.221,brow,w],[front+.088,.246,brow-.013,w-.006],
    [b-.082,sport?.362:.281,canvas?brow-.054:sport?.491:.563,boat?.142:canvas?.276:.214],
    [b,sport?.402:.354,canvas?brow-.106:sport?.469:.487,boat?.033:canvas?.244:.119]]
  const rings=profile.map(([u,l,h,d])=>{
    const side=s=>[[u,l,z+s*d*.738],[u,l+.058,z+s*d],[u,h,z+s*d*.98],
      [u,h,z+s*(d*.98-.022)],[u,l+.069,z+s*d*.806]]
    return [...side(-1),...side(1).reverse()]
  })
  sweep(m,rings,white,M.paint,true)
  for(const k of [0,5,8])m.fan([...rings[k].slice(0,3),...rings[k].slice(-3)],white,M.paint)
  const cover=(from,to)=>sweep(m,rings.slice(from,to).map(row=>[row[2],row[7]]),white,M.paint)
  cover(0,3);cover(5,9)
  for(const d of [rear+.231,x+.109])strut(m,[d,.253,.074],[d,.253,z+.286],.031,iron)
  m.block((x+front)*.5,.296,z,front-x,.029,.489,.009,carbon,M.fabric)
  if(m.fine)for(let k=-3;k<=3;k++)strut(m,[x+.161,.312,z+k*.061],[front,.312,z+k*.061],.005,iron)
  m.block(x,.379,z,.317,.19,.391,.016,carbon,M.steel)
  m.block(x,.526,z,.356,.119,.439,.042,hide,M.fabric)
  m.block(x-.184,.682,z,.091,sport?.366:.438,.484,.044,hide,M.fabric)
  const high=canvas?1.724:brow+(sport?.132:j===3?.492:boat?.201:.328)
  const end=front-(canvas?.191:sport?.108:boat?.144:.094)
  const c=canvas?.278:.219
  m.pane(()=>m.quad([front,brow,z-.278],[front,brow,z+.278],[end,high,z+c],[end,high,z-c],steel,M.glass))
  for(const s of signs){
    const outside=z+s*(w+.003)
    tube(m,rings.map(row=>row[s>0?7:2]),.012,rim,M.chrome)
    strut(m,[front,brow,z+s*.278],[end,high,z+s*c],.012,rim,M.chrome)
    if(m.near){
      tube(m,profile.slice(1).map(([u,l,h,d])=>[u,l+(h-l)*.437,z+s*(d+.001)]),sport?.019:.011,white,M.secondary)
      tube(m,[[x+.067,sill-.014,outside],[x+.096,sill+.043,outside],
        [x+.21,sill+.043,outside],[x+.24,sill-.011,outside]],.012,rim,M.chrome)
      if(!sport)for(let k=0;k<4;k++){
        const u=front-.175+.042*k
        strut(m,[u,.414,outside],[u+.021,.522,outside],.009,iron)
      }
      m.box(x+.319,sill-.057,outside,.121,.029,.017,rim,M.chrome)
    }
  }
  strut(m,[front,brow,z-.302],[front,brow,z+.302],.011,rim,M.chrome)
  if(canvas){
    const colour=army?0x615943:0x393635,back=x-.317
    mould(m,[[back-.09,high-.052,high-.006,.284,z],[back+.054,high-.041,high+.051,.341,z],
      [end-.143,high-.024,high+.04,.339,z],[end+.091,high-.028,high+.009,.308,z]],colour,M.fabric,.318)
    for(const s of signs){
      const top=[back,high,z+s*.32]
      tube(m,[[back-.073,deck,z+s*.28],top,[end,high,z+s*c]],.014,rim,M.chrome)
      m.quad([back-.079,deck-.051,z+s*.287],top,[back+.183,high,z+s*.317],[back+.074,deck-.146,z+s*.306],colour,M.fabric)
      if(m.fine)strut(m,[end+.007,high-.237,z+s*c],[back+.127,high-.237,z+s*.317],.012,colour,M.fabric)
    }
    m.quad([back-.07,deck,z-.284],[back-.07,deck,z+.284],[back,high,z+.32],[back,high,z-.32],colour,M.fabric)
    strut(m,[end,high,z-.316],[end,high,z+.316],.014,rim,M.chrome)
  }
  const hub=[rear+.308,rr,z+.396]
  strut(m,delta(hub,0,0,-.306),hub,.046,iron)
  arch(m,p,hub,rr+.029,p.width*.718,sport?-1.216:-1.756,boat?1.721:1.393,sport?.051:.106)
  headlight(m,p,delta(hub,.142,rr+.071),.07,'Round')
  if(m.near){
    strut(m,[b-.055,.369,z-.194],[b-.055,.369,z+.194],.023,rim,M.chrome)
    m.block(a-.009,deck-.16,z,.044,.056,boat?.074:.167,.011,0xab301d,M.tail)
  }
  if(army){
    const point=[(a+x-.248)*.5,deck-.037,z]
    m.beam(point,delta(point,0,.123),rr*.851,rubberGrey,M.rubber,20)
    m.disk(delta(point,0,.124),rr*.624,white,M.paint,18,1)
    m.disk(delta(point,0,.126),rr*.341,iron,M.steel,12,1)
    if(m.near)for(const s of signs){
      const q=z+s*.144
      m.bar([a+.014,deck-.051,q],delta(point,0,.14,s*.149),.031,.014,hide,M.fabric)
      m.bar(delta(point,0,.14,s*.149),[x-.248,deck,q],.031,.014,hide,M.fabric)
    }
    if(j===3){
      strut(m,[front,brow-.024,z-.226],[front-.074,brow+.492,z-.226],.019,iron)
      headlight(m,p,[front-.032,brow+.481,z-.226],.094,'Round')
    }
  }else if(boat){
    for(const s of signs)strut(m,[a+.023,deck-.052,z+s*.018],[x-.228,deck+.014,z+s*.151],.011,chrome,M.chrome)
  }else if(!sport){
    const q=(a+x-.239)*.5
    m.block(q,deck+.074,z,x-.22-a,.171,.523,.038,0x6d4332,M.fabric)
    if(m.near)for(const s of signs)m.box(q,deck+.081,z+s*.16,x-.21-a,.164,.032,0x392920,M.fabric)
  }
}
