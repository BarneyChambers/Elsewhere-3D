import {T} from './surfaces.js'
import {hash,random,scale,TAU} from './geo.js'
import {fittingFrame} from './fitting-tools.js'
import {lettering,pictureSpots,markedPicture} from './interior-art.js'
import {goldCorner} from './neighbourhood/plates.js'

const gold=0xbd9254,paper=0xf2e3c9
const menus={
  bakery:['BAKED','BREAD','PIES','BUNS'],coffee:['TEAS','SCONES','JAM','CREAM'],
  grocery:['LOCAL','APPLES','EGGS','HONEY'],florist:['BLOOMS','ROSES','IRIS','VIOLA'],
  pub:['ON TAP','BITTER','STOUT','CIDER']
}

// These only use the solid wall piers found by the occupied-room query.
// Small watercolours echo the skyline seen through the casements.
function frame(g,s,w,h){
  const first=g.m.n
  g.box(0,0,-h/2,w,h,.044,s.trim,T.wood,0,true)
  g.face(0,.023,-h/2+.019,w-.038,h-.038,gold,T.brass)
  g.face(0,.025,-h/2+.026,w-.052,h-.052,paper,T.cloth)
  g.m.observe?.(first,'pictureFrame')
}

function pastoral(g,s,w,r){
  const h=w*.696
  frame(g,s,w,h)
  const W=w-.131,H=h-.128
  const point=(x,y,z)=>g.pt((x-.5)*W,z,(y-.5)*H)
  const patch=(x,y,w,h,c,z)=>g.face((x+w/2-.5)*W,z,(y-.5)*H,w*W,h*H,c)
  const dusk=r()<.45
  patch(0,0,1,1,dusk?0xd9a56d:0x91b7bc,.027)
  g.disc(W*r(-.32,.32),.028,H*.279,H*.117,dusk?0xf1cc83:0xffe9b5,T.solid,12)
  for(let j=0;j<3;j++){
    const c=[0x788c78,dusk?0xb8904d:0x899e62,0x4b674a][j]
    const t=r(0,TAU),z=.029+j*.001
    const ridge=x=>point(x,.59-.175*j+.079*Math.sin(t+x*5.713),z)
    for(let i=0;i<7;i++)g.m.quad(point(i/7,0,z),point((i+1)/7,0,z),ridge((i+1)/7),ridge(i/7),c)
  }
  const x=r(.23,.55),base=.274
  patch(x,base,.328,.192,0xdcc18e,.033)
  patch(x+.235,base+.211,.033,.137,0x734834,.034)
  const roof=0x68453b
  g.m.quad(point(x-.023,base+.184,.035),point(x+.347,base+.184,.035),
    point(x+.272,base+.307,.035),point(x+.062,base+.307,.035),roof)
  patch(x+.141,base,.053,.107,0x614634,.036)
  for(const dx of [.034,.246])patch(x+dx,base+.082,.047,.061,0x525845,.036)
  for(const X of [.112,.868]){
    const b=r(.088,.178),a=r(.39,.59)
    patch(X-.009,b,.018,a-b,0x473e2d,.037)
    for(let j=0;j<3;j++)
      g.disc(W*(X-.5)+(j-1)*H*.073,.038+.001*j,H*(a+(j%2)*.098-.5),H*r(.091,.147),j?0x566436:0x364c38,T.solid,8)
  }
}

function hangingClock(g,s,w){
  const start=g.m.n,r=Math.min(.182,w*.328)
  g.box(0,-.003,-.337,r*1.28,.492,.052,s.trim,T.wood)
  g.face(0,.026,-.307,r*1.026,.317,0x473827,T.glass)
  g.face(0,.029,-.248,.013,.244,gold,T.brass)
  g.disc(0,.031,-.232,.046,gold,T.brass,10)
  g.rod(0,-.006,.099,0,.063,.099,r*1.12,s.trim,T.wood,16,r*1.136,true)
  g.disc(0,.066,.099,r*1.057,gold,T.brass,16)
  g.disc(0,.068,.099,r,0xf5edd8,T.clock,20)
  g.box(0,.014,-.364,r*1.473,.041,.079,scale(s.wood,.87),T.wood)
  g.m.observe?.(start,'wallClock')
}

function chalk(g,s,w,kind){
  const width=Math.min(.73,w),h=Math.min(.851,width*1.316)
  frame(g,s,width,h)
  const start=g.m.n
  g.face(0,.027,-h/2+.028,width-.056,h-.056,0x25352f)
  g.box(0,.036,-h/2,width+.021,.033,.086,s.wood,T.wood,0,true)
  g.box(.067,.059,-h/2+.033,.077,.012,.013,paper)
  g.face(0,.03,h*.168,width-.148,.005,0xc9c09b)
  for(const [i,line] of menus[kind].entries()){
    const y=g.y+h*(i===0?.21:.024-(i-1)*.163)
    const size=h*(i===0?.173:.124)
    // The stroke alphabet also works without a canvas or loaded fonts.
    const words=line.split(' '),slot=width*.746/words.length
    for(const [j,word] of words.entries()){
      const p=g.q(slot*(j-(words.length-1)/2),.032)
      lettering(g.m,p,g.u,y,slot*.957,size,word)
    }
  }
  g.m.observe?.(start,'board')
}

function darts(g,s,w){
  const r=Math.min(.226,w*.399)
  const green=0x28574c,red=0x99302c,black=0x262927
  const first=g.m.n
  g.box(0,.004,-r*1.311,r*2.388,r*2.622,.055,s.trim,T.wood,0,true)
  g.rod(0,.029,0,0,.089,0,r,black,T.cloth,20,r,true)
  const mark=(i,d,z)=>g.pt(r*d*Math.sin(i*TAU/20),z,r*d*Math.cos(i*TAU/20))
  for(let i=0;i<20;i++){
    const band=(a,b,c,z)=>g.m.quad(mark(i-.5,a,z),mark(i-.5,b,z),mark(i+.5,b,z),mark(i+.5,a,z),c)
    if(i%2)band(.069,.743,0xe4d4aa,.091)
    for(const t of [.432,.704])band(t,t+.044,i%2?green:red,.092)
    if(!g.m.coarse&&i%5!==0){
      const a=mark(i,.81,.092),b=mark(i,.891,.092)
      g.m.beam(a,b,.0027,0xdddabc,T.solid,4)
    }
  }
  if(!g.m.coarse)for(const [x,y,label] of [[0,1,'20'],[1,0,'6'],[0,-1,'3'],[-1,0,'11']]){
    const p=g.q(x*r*.85,.094)
    lettering(g.m,p,g.u,g.y+(y*.85-.061)*r,.237*r,.144*r,label)
  }
  g.disc(0,.094,0,r*.073,green,T.cloth,10)
  g.disc(0,.096,0,r*.034,red,T.cloth,8)
  g.m.observe?.(first,'board')
}

export function shirePictures(m,room,s){
  const kind=room.finish.shire,r=random(hash('village frames',room.salt))
  const spots=pictureSpots(room),plate=markedPicture(room,spots)
  for(const [i,spot] of spots.entries()){
    const panel=fittingFrame(m,spot,room.y+1.741)
    if(kind==='pub'&&i===0)darts(panel,s,spot.w)
    else if(i===(kind==='pub'?1:0)&&kind!=='home')chalk(panel,s,spot.w,kind)
    else if(i===1)hangingClock(panel,s,spot.w)
    else pastoral(panel,s,spot.w,r)
    if(i===plate?.index){
      const home=kind==='home',w=home?spot.w:Math.min(.73,spot.w)
      goldCorner(m,spot,w,home?w*.696:Math.min(.851,w*1.316),plate.y)
    }
  }
}
