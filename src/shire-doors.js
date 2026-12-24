import {Batch,T} from './mesh.js'
import {hash,scale} from './geo.js'
import {doorHeight,doorHandle} from './interaction.js'

const bronze=0x866035,brass=0xc49c55,iron=0x282826
const oak=0x522f1c

// Keep the renderer's hinge-space mesh cache bounded, including the
// shop fronts. Only a finish and a paint swatch travel with the door.
export function shireLeaf(f,finish,store){
  if(f.tags.building==='church')return 'shire/parish/'+oak
  const leaf=store?'shop':hash(f.id+'/leaf')%4===0?'boards':finish.leaded?'light':'six'
  return 'shire/'+leaf+'/'+finish.paint
}

function straps(m,side,w,church){
  for(const y of [.279,church?1.218:1.849,...(church?[2.059]:[])]){
    const x=church?w*.676:w*.416,z=.057*side
    const bar=(a,b,r)=>m.beam([a, y,z],[b,y,z],r,iron,T.metal,4,.022,true)
    bar(.041,x,.054)
    m.pole([.047,.049*side],y-.098,.196,.027,iron,T.metal,6)
    for(const d of [-1,1]){
      m.beam([x-.245,y,z],[x-.061,y+d*.142,z],.022,iron,T.metal,4,.016)
      m.beam([x-.061,y+d*.142,z],[x-.101,y+d*.173,z],.016,iron,T.metal,4,.036,true)
    }
    for(const t of [.181,.421,.713,1])stud(m,x*t,y,side,.071,.017)
  }
}
function stud(m,x,y,s,d,r){
  m.beam([x,y,d*s],[x,y,(d+.014)*s],r,bronze,T.brass,6,r*.6,true)
}
function ring(m,x,y,s,church){
  const r=church?.119:.077,d=.094*s
  m.beam([x,y,.038*s],[x,y,d],r*.914,bronze,T.brass,10,r*.54,true)
  m.beam([x,y,d],[x,y,d+.026*s],r*.397,brass,T.brass,8,.026,true)
  const at=t=>[x+r*Math.sin(t),y-r*(1-Math.cos(t)),d+.021*s]
  for(let i=0;i<12;i++)m.beam(at(i*Math.PI/6),at((i+1)*Math.PI/6),.013,church?bronze:brass,T.brass,4)
}

function fitted(m,s,w){
  // Both sides line up with the character's real grasp and latch.
  const {p:[x,z],y}=doorHandle({a:[0,0],u:[1,0],out:[0,1],w,y:0},0,s)
  m.box([x+.038,.057*s],y-.171,.08,.248,.021,bronze,T.brass,[1,0],true)
  m.beam([x+.038,y-.101,.061*s],[x+.038,y-.101,.072*s],.013,iron,T.metal,6,.012,true)
  m.beam([x+.038,y,.06*s],[x+.038,y,z],.031,brass,T.brass,6,.024)
  m.beam([x+.064,y,z],[x-.089,y,z],.024,brass,T.brass,6,.02,true)
}

export function shireDoor(kind){
  const [,type,dye]=kind.split('/'),paint=Number(dye)
  const m=new Batch(),u=[1,0],church=type==='parish',shop=type==='shop'
  const w=shop?1.83:1.42,c=w*.5
  const shade=scale(paint,.63),highlight=scale(paint,1.174)
  m.box([c,0],0,w,doorHeight,.074,shade,T.woodwork,u,true)
  for(const s of [1,-1]){
    const band=(x,y,width,h,d,col,skin=T.woodwork)=>m.panel([x,d*s],u,y,width,h,col,skin,width,h)
    const rim=(x,y,width,h)=>{
      band(x,y,width,h,.041,highlight)
      band(x,y+.029,width-.057,h-.037,.042,shade)
      band(x,y+.038,width-.097,h-.084,.044,paint)
      band(x,y+h-.046,width-.082,.021,.046,scale(paint,.78))
    }
    if(church||type==='boards'){
      const n=church?10:8
      for(let i=0;i<n;i++){
        const x=(i+.5)*w/n
        band(x,.032,w/n-.008,doorHeight-.061,.043,scale(paint,.944+((i*17+4)%5)*.027))
        band(x-w/n*.5+.012,.038,.009,doorHeight-.076,.045,highlight)
        if(church)for(const y of [.139,.594,.906,1.521,1.843,2.213])stud(m,x,y,s,.044,.021)
      }
      straps(m,s,w,church)
      if(church)ring(m,c+.254,1.573,s,true)
    }else{
      const columns=shop?3:2
      for(const d of [-1,1])band(c+d*(c-.069),.015,.107,2.32,.046,paint)
      for(const [y,h] of [[.019,.136],[.818,.133],[2.231,.099]])band(c,y,w-.09,h,.046,paint)
      for(let j=0;j<columns;j++){
        const width=(w-.239)/columns
        const x=.119+width*(.5+j),a=width-.071
        if(j)band(x-width*.5,.104,.084,2.185,.046,paint)
        rim(x,.174,a,.611)
        if(type==='six'){
          rim(x,.973,a,.774)
          rim(x,1.782,a,.432)
        }else{
          const b=shop?.971:1.586
          if(!shop)rim(x,.976,a,.583)
          band(x,b,a,2.212-b,.041,0x455553,T.slab)
          band(x,b+.027,a-.069,2.157-b,.043,0x60717a,T.frosted)
          for(let k=1;k<(shop?4:2);k++)band(x,b+k*(2.212-b)/(shop?4:2)-.014,a,.032,.047,paint)
          band(x,b,.028,2.212-b,.047,paint)
        }
      }
      if(!shop&&type==='six')ring(m,c,1.656,s,false)
    }
    if(!church&&!shop){
      band(c,.836,.396,.096,.051,bronze,T.brass)
      band(c,.847,.354,.073,.054,iron,T.metal)
      band(c,.872,.347,.052,.058,brass,T.brass)
    }
    const kick=shop||church
    if(kick)band(c,.008,w-.041,.094,.05,church?iron:bronze,T.metal)
    fitted(m,s,w)
  }
  return m.bake()
}
