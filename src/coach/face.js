import {clamp,mix} from '../../Elsewhere/src/math.js'
import {M,rubber,black,iron,chrome,steel,white,ivory,signs,clipped,delta} from './mesh.js'
import {widthAt,topAt,bonnet} from './skin.js'
import {airDam,lens} from './aero.js'

const amber=0xdb8029,red=0x9c1f19
// A recessed stamped opening in a fascia, with a lip, return and back.
export function inset(m,x,y,z,w,h,t,c,wall=rubber,r=.025,depth=.018,frame=.018){
  const s=Math.sign(x)
  const rect=(v,d)=>clipped(z,y,w-2*v,h-2*v,Math.max(.002,r-v*.51)).map(([a,b])=>[x+s*d,b,a])
  if(!m.fine||Math.min(w,h)<frame*2+.006){m.box(x,y,z,.019,h,w,c,t);return}
  const a=rect(0,depth),b=rect(frame,depth+.004),q=rect(frame,.002)
  m.ring(rect(0,-.015),a,wall,M.steel)
  m.ring(a,b,wall,wall===chrome?M.chrome:M.steel)
  m.ring(b,q,iron,M.steel)
  m.fan(q,c,t)
}
export function plate(m,p,x,y,z=0){
  if(!m.near)return
  const s=Math.sign(x),w=p.compact?.368:p.brass?.362:.439,h=p.brass?.118:.124
  m.box(x,y,z,.037,h+.034,w+.041,rubber,M.rubber)
  m.endText(x+s*.021,y,z,w,h,0,white,M.plate)
  if(m.fine)for(const f of signs)m.box(x+s*.023,y,z+f*(w*.465),.006,.013,.012,iron,M.steel)
}
export function head(m,x,y,z,r,t=M.head,c=0xe4dec1,trim=chrome,depth=.085){
  const s=Math.sign(x)
  if(!m.fine){
    if(m.near)m.beam([x-depth*s,y,z],[x+.018*s,y,z],r*1.13,trim,M.steel,8,r*1.05,false)
    m.disk([x+.023*s,y,z],r,c,t,8)
    return
  }
  const p=(d)=>[x+s*d,y,z]
  m.beam(p(-depth),p(.016),r*1.23,trim,trim===chrome?M.chrome:M.steel,14,r*1.115,false)
  m.beam(p(.016),p(.033),r*1.127,rubber,M.rubber,14,r*1.008,false)
  m.beam(p(.033),p(.043),r,c,t,14,r*.9,false)
  m.disk(p(.0433),r*.914,c,t,14)
  if(m.fine&&t===M.head){
    m.disk([x+s*.044,y+.012,z+.012],r*.451,0xece6d8,t,10)
    m.disk([x+s*.045,y+r*.366,z-r*.18],r*.13,white,t,8)
  }
}
function grille(m,p,x,y,w,h){
  const {grille,bars}=p.face
  const formal=p.key==='limousine'||p.key==='executive',pickup=p.bed&&!p.rugged
  const edge=p.era<1991&&!p.rugged&&!p.sport||p.fins||formal||pickup?chrome:iron
  const vertical=grille==='vertical'||grille==='slot',tee=grille==='split'
  const wide=grille==='slot'||p.key==='military',parts=tee?2:1
  const c=wide?white:edge
  const material=wide?M.paint:edge===chrome?M.chrome:M.steel
  for(let i=0;i<parts;i++){
    const z=tee?(i-.5)*w*.506:0,width=tee?w*.476:w
    const radius=grille==='duct'?Math.min(.107,h*.376):p.modern&&!pickup?.054:.021
    inset(m,x,y,z,width,h,M.grille,0x1f2124,edge,radius,.026,pickup?.031:.021)
    if(!m.fine){
      if(grille!=='mesh'&&grille!=='duct')for(const k of [-1,0,1]){
        const center=vertical?z+width*k*.274:z,height=vertical?h*.951:.021
        const side=vertical?.012:width*.477,mid=vertical?y:y+h*k*.278
        const point=(u,v)=>[x+.021,mid+height*v*.5,center+side*u]
        m.quad(point(-1,-1),point(1,-1),point(1,1),point(-1,1),c,material)
      }
      continue
    }
    if(grille==='mesh'||grille==='duct'){
      if(grille==='duct')for(const t of [-1,1]){
        const dz=t*width*.326
        m.bar([x+.034,y-h*.464,dz],[x+.036,y+h*.478,dz*1.22],.036,.032,iron,M.steel)
      }
      if(m.fine&&grille==='mesh')for(let j=-3;j<=3;j++){
        m.box(x+.009,y+h*j*.107,z,.012,.009,w*.916,0x525454,M.steel)
      }
      continue
    }
    const count=vertical?Math.round(width*(wide?7:16)):grille==='grid'?
      formal?5:p.fins?3:Math.max(2,Math.round(h/.157)):Math.max(2,Math.round(h/.059))
    for(let j=1;j<count;j++){
      const f=j/count-.5
      if(vertical)m.box(x+.024,y,z+f*width,.029,h-.021,wide?.043:.018,c,material)
      else m.box(x+.026,y+f*h,z,.031,grille==='grid'?.032:.014,width-.015,c,material)
    }
    if(grille==='grid'||tee||grille==='bars'&&pickup){
      const cells=formal?11:p.fins?12:pickup?4:Math.min(bars,6)
      for(let j=1;j<cells;j++){
        m.box(x+.025,y,z+(j/cells-.5)*width,.028,h-.012,formal?.015:pickup?.032:.019,edge,material)
      }
    }
    if(formal||pickup||p.fins){
      for(const s of signs){
        m.box(x+.028,y+s*(h-.018)*.5,z,.051,.023,width+.01,chrome,M.chrome)
        m.box(x+.026,y,z+s*(width-.012)*.5,.047,h,.026,chrome,M.chrome)
      }
    }
  }
  if(m.fine&&!p.sport&&!wide){
    const h0=p.face.badge===0?.062:.041
    m.box(x+.049,y,0,.023,h0+.026,.126,edge,M.chrome)
    m.box(x+.063,y,0,.008,h0,.101,p.face.badge%2?0x782d22:0x223e57,M.reflector)
    m.box(x+.07,y,0,.009,.009,.065,0xe2ce9a,M.chrome)
  }
}
function headlights(m,p,x,y,z,w,h,s){
  const {lamp}=p.face
  const t=s===1?M.right:M.left,metal=p.era<1988||p.fins||p.key==='limousine'?chrome:iron
  if(lamp==='round'||lamp==='twin'){
    const twin=lamp==='twin'
    const r=twin?Math.min(.102,w*.208,h*.388):Math.min(.131,w*.359,h*.458)
    if(twin||p.rugged)inset(m,x,y,z,w,h,M.grille,0x26282a,iron,.033,.018,.013)
    for(const d of twin?signs:[0])head(m,x+.021,y,z+d*r*1.217,r,M.head,0xdfdcc5,metal)
    m.box(x+.034,y-r-.054,z,.037,.046,.123,amber,t)
    return
  }
  const quad=lamp==='quad',stack=lamp==='stack',blade=lamp==='blade',swept=lamp==='swept'
  const wrap=lamp==='wrap'||swept||blade||lamp==='split'
  const height=h*(swept?.632:blade?.522:wrap?.891:1)
  const project=lamp==='projector',tri=lamp==='split'
  const colour=project||blade?0x393d43:swept?0x868b91:0xbcb8ae
  const ratio=tri||wrap?.799:.844,turn=(1-ratio)*w
  const b=z-s*w*.5,d=z+s*w*.5
  // The bracket extends around the corner of the wing. The side repeater
  // shares its state with the front turn signal, even with dipped lamps off.
  const shear=wrap?height*(swept?.49:blade?.346:.112):0
  const point=(u,v,k=.025)=>[x+k,y+(v-.5)*height+shear*(u-.5),mix(b,d,u)]
  const a=(r,k)=>[point(r,r,k),point(1-r,r,k),point(1-r,1-r,k),point(r,1-r,k)]
  const field=(u,v,w,h,k,c,t)=>m.quad(point(u,v,k),point(w,v,k),point(w,h,k),point(u,h,k),c,t)
  if(!m.near){field(0,0,1,1,.014,colour,M.head);return}
  m.ring(a(0,-.019),a(0,.034),metal,M.steel)
  m.ring(a(0,.034),a(.058,.036),metal,metal===chrome?M.chrome:M.steel)
  m.ring(a(.058,.036),a(.076,.019),rubber,M.rubber)
  field(.076,.076,.924,.924,.018,colour,project||blade?M.steel:M.head)
  field(ratio,.106,.941,.899,.031,amber,t)
  if(wrap||p.bed||p.high){
    const length=wrap?.166:.077
    const p1=point(.984,.113,.029),p2=point(.984,.886,.029)
    const dx=-length-.041,dz=s*(widthAt(p,p.F-length)-Math.abs(d)+.026)
    const p3=delta(p1,dx,.017,dz),p4=delta(p2,dx,.017,dz)
    m.quad(p1,p2,p4,p3,amber,t)
    m.bar(p1,p3,.017,.012,iron,M.steel)
    m.bar(p2,p4,.017,.014,metal,M.steel)
  }
  if(quad)field(.452,.058,.506,.942,.036,iron,M.steel)
  if(stack){
    field(.058,.441,.936,.547,.038,iron,M.steel)
    field(.083,.097,ratio,.429,.026,0x888882,M.head)
  }
  if(project){
    for(const sign of signs)head(m,x+.02,y,z+w*sign*.182-s*turn*.346,Math.min(w*.139,height*.329),M.head,0xd4dce5,steel)
  }else if(!blade){
    if(m.fine){
      const divisions=quad||stack?6:8
      for(let j=1;j<divisions;j++){
        const u=.077+j/divisions*(ratio-.068)
        field(u,.118,u+.011,.887,.027,0x8e8c86,M.head)
      }
      if(!stack)for(const v of [.243,.59])field(.086,v,ratio,v+.019,.029,0xe6e2d7,M.head)
      field(.089,.773,ratio,.912,.029,0xd7d8d2,M.head)
      field(.094,.1,ratio,.171,.029,0x838283,M.head)
    }
  }
  if(swept||blade||tri)field(.088,.186,ratio,.309,.032,0xe2e4e2,M.head)
  if(blade)field(.088,.612,ratio,.74,.032,0xccd5dc,M.head)
  if(tri)field(.032,-.319,.921,-.176,.019,0xead2a4,M.head)
}
// Wrap the valance back to the wheel opening. The contour follows the
// plan taper of the wing, then disappears under the arch return.
function mouldedBumper(m,p,front,y,h){
  const d=front?1:-1,end=front?p.F:p.R
  const width=widthAt(p,end)
  const reach=Math.max(.054,Math.min(.497,Math.abs(end-(front?p.axles.at(-1):p.axles[0]))-p.arch-.014))
  const base=p.floor+.009
  const rows=[
    [0,.068,0],[.49,.067,0],[.81,.061,0],[.978,.038,0],
    [1,-.033,.029],[1,-reach*.64,.023],[1,-reach,-.033]
  ]
  for(const s of signs){
    const line=([u,x,t])=>{
      const out=x>=0?1:.186
      const v=end+d*x
      const z=(x>=0?width:widthAt(p,v))*u+t
      const pt=(dy,a,b)=>[v+a*out*d,dy,s*(z+b*u)]
      return [pt(base+.027,-.163,-.117),pt(base,-.004,-.043),pt(base+.042,.002,-.021),
        pt(y+h*.161,0,.001),pt(y+h*.481,-.017,.002),pt(y+h*.597,-.047,-.008),
        pt(y+h*.615,-.124,-.089)]
    }
    const sections=rows.map(line)
    for(let i=1;i<sections.length;i++){
      const a=sections[i-1],b=sections[i]
      if(!m.near){m.quad(a[1],a[5],b[5],b[1],white,M.paint);continue}
      for(let j=1;j<a.length;j++){
        const dark=j<=2&&(p.key==='suv'||p.kit.bumpers!==0)
        m.quad(a[j-1],a[j],b[j],b[j-1],dark?0x393b3d:j===3?0xb5b5b5:white,dark?M.rubber:M.paint)
      }
    }
    if(!m.near)continue
    const fog=p.face.grille!=='duct'&&p.design.index!==3
    const z=width*(fog?.776:.736)*s
    const size=fog?.244:.354
    inset(m,end+d*.062,y-.014,z,width*size,h*.731,M.grille,0x20232a,iron,.047,.016,.012)
    if(front){
      if(fog)head(m,end+.078,y-.017,z,.043,M.head,0xd3d6d3,steel,.048)
      else for(let j=-1;j<2;j++)m.box(end+.085,y-.012+j*h*.138,z,.012,.01,width*.249,iron,M.steel)
    }else m.box(end-.081,y+.012,z,.022,.029,width*.17,red,M.tail)
  }
  if(!m.near)return
  const w=Math.min(1.041,width*1.031)
  inset(m,end+d*.069,y-.018,0,w,h*.884,M.grille,black,iron,.056,.013,.012)
  if(m.fine)for(const a of [-.224,.003,.232])m.box(end+d*.088,y-.018+a*h,0,.013,.011,w-.073,iron,M.steel)
}
function bumper(m,p,front,y,h){
  const {w,F,R,sport,rugged}=p,s=front?1:-1
  if(p.bow&&!p.sport&&!p.kit.guard)return mouldedBumper(m,p,front,y,h)
  const bright=p.era<1983&&!rugged&&!sport||p.fins||p.key==='pickup'
  const dark=rugged||p.kit.bumpers===1&&!sport||p.key==='police'
  const col=bright?chrome:dark?0x393c3c:0xe8e8e8
  const tex=bright?M.chrome:dark?M.rubber:M.paint
  const x=(front?F:R)-s*.061
  m.block(x,y,0,.239,h,w*1.974,Math.min(.098,p.over),col,tex,.028)
  if(!m.near)return
  const blackStrip=!sport&&(p.era<1997||rugged||p.key==='police')
  if(blackStrip){
    m.box(x+s*.121,y+.012,0,.019,.039,w*1.741,bright?0x646569:rubber,M.rubber)
    for(const d of signs){
      m.box(x-.056*s,y+.012,d*(w-.01),.162,.037,.024,iron,M.rubber)
      if(bright||p.kit.bumpers===2)m.block(x+s*.129,y-.006,d*w*.524,.077,h*1.147,.096,.025,bright?chrome:iron,bright?M.chrome:M.steel)
    }
  }
  if(front&&(p.utility||p.modern)&&!p.fins){
    for(const side of signs)inset(m,x+.061+.065,y,w*.703*side,w*.318,h*.639,M.grille,black,iron,.024,.012,.012)
  }
  if(front&&!sport&&p.kit.guard){
    const gx=F+.129,H=clamp(p.nose-y-.076,.276,.558)
    for(const i of signs){
      const z=i*w*.428
      m.bar([gx,y-.063,z],[gx-.036,y+H,z],.07,.071,rubber,M.steel)
      m.bar([gx,y-.03,z],[gx-.212,y-.072,z],.062,.069,iron,M.steel)
      if(rugged)m.beam([gx-.03,y+H-.035,z],[gx-.173,y+H-.092,i*w*.91],.023,iron,M.steel)
    }
    for(const t of [.135,.702])m.beam([gx-.012,y+H*t,-w*.435],[gx-.012,y+H*t,w*.435],.026,iron,M.steel,8)
  }
  if(sport||p.key==='tuner'||p.key==='rally'){
    const a=x+.086*s
    m.block(a,p.floor-.012,0,.236,.044,w*2.015,.084,rubber,M.rubber)
    if(!front)for(let j=-3;j<=3;j++)m.box(R+.018,p.floor+.033,j*.119,.234,.143,.018,black,M.rubber)
  }
}
function splitScreenVan(m,p){
  const {F,floor,nose,face}=p
  const x=F+.027,w=widthAt(p,F)
  const y=floor+.162,centre=y+(nose-y)*.555
  m.block(F-.025,y,0,.286,.147,p.w*1.986,.122,ivory,M.matte,.027)
  m.box(F+.115,y,0,.027,.037,w*1.917,chrome,M.chrome)
  for(const s of signs){
    const z=w*s
    const a=[x,nose+.017,0],b=[x,nose+.015,z*.965]
    const c=[x,nose-.122,z*.994],d=[x,centre-.018,z*.237],e=[x,centre-.126,0]
    m.quad(a,b,c,d,white,M.secondary)
    m.tri(a,d,e,white,M.secondary)
    m.bar(c,d,.022,.023,chrome,M.chrome)
    m.bar(d,e,.022,.024,chrome,M.chrome)
    if(face.lamp==='round')head(m,x+.036,centre-.096,z*.708,.121,M.head,ivory,chrome,.131)
    else headlights(m,p,x+.012,centre-.089,z*.706,w*.467,.223,s)
    head(m,x+.017,nose-.061,z*.754,.048,s<0?M.left:M.right,amber,chrome)
    if(m.near){
      m.block(x+.073,y+.014,z*.532,.112,.223,.069,.032,chrome,M.chrome)
      m.bar([x+.023,centre+.146,0],[x+.023,centre+.286,z*.127],.027,.026,chrome,M.chrome)
      m.bar([x+.023,centre+.119,0],[x+.023,centre+.158,z*.107],.026,.029,chrome,M.chrome)
    }
  }
  m.beam([x-.04,centre+.154,0],[x+.019,centre+.154,0],.145,chrome,M.chrome,14)
  m.disk([x+.021,centre+.154,0],.121,0x595954,M.steel,14)
  if(p.order.spec?.grille)grille(m,p,x+.004,centre-.173,w*.806,.13)
  else if(m.near)for(let j=0;j<5;j++)m.box(x,centre-.193+j*.024,0,.018,.011,w*.654,iron,M.grille)
  plate(m,p,F+.149,y)
}
// Recess the outboard end of the lamp and run the lens back over the
// curved wing. The return under the lens closes the gap at the bumper.
function cornerLamp(m,p,s,z,width,height){
  const {F,face}=p,blade=face.lamp==='blade',project=face.lamp==='projector'
  const reach=Math.min((blade?.212:project?.313:.371)*face.headWidth,F-p.axles.at(-1)-p.arch+.086)
  const h=height*(blade?.67:project?.968:.813)
  const point=(u,v,k=0)=>{
    const t=Math.max(0,(u-.596)/.404),turn=Math.min(1,u/.596)
    const x=F+.039-turn*.022-reach*t
    const y=bonnet(p,Math.min(F,x),.941)-.043-h*(1-v)*(1-t*.541)
    const d=widthAt(p,Math.min(F,x))+.009-p.waist*.273*v
    return [x+(1-turn*.65)*k,y+v*k,s*(mix(z-width*.5,d,turn)+turn*(.011+k))]
  }
  const patch=(u,v,a,b,k,c,t)=>{
    const steps=[u,.316,.596,.747,.891,a].filter((x,i)=>i===0||i===5||x>u&&x<a)
    for(let j=1;j<steps.length;j++){
      const l=steps[j-1],r=steps[j]
      m.quad(point(l,v,k),point(r,v,k),point(r,b,k),point(l,b,k),c,t)
    }
  }
  patch(0,0,1,1,0,iron,M.steel)
  for(const v of [0,1])for(const [a,b] of [[0,.316],[.316,.596],[.596,.747],[.747,.891],[.891,1]]){
    const l=point(a,v),r=point(b,v)
    m.quad(l,r,delta(r,-.076,v?.004:-.046,-s*.093),delta(l,-.076,v?.004:-.046,-s*.093),v?iron:white,v?M.rubber:M.paint)
  }
  patch(.027,.081,.963,.925,.006,blade||project?0x363d46:0xc4c3b7,blade||project?M.steel:M.head)
  if(!m.near)return
  for(const v of [0,1])patch(0,v,1,v+.065,.013,chrome,M.chrome)
  patch(.752,.132,.933,.662,.014,amber,s<0?M.left:M.right)
  patch(.055,.139,.731,.273,.014,0xe6ebed,M.head)
  if(project){
    for(const u of [.19,.447]){
      const [x,y,z]=point(u,.552,.012)
      const r=Math.min(h*.268,width*.128)
      m.disk([x,y,z],r*1.076,chrome,M.chrome,12)
      m.disk([x+.003,y,z],r*.861,iron,M.steel,12)
      m.disk([x+.006,y,z],r*.802,0xe3e5dc,M.head,12)
      m.disk([x+.009,y+r*.25,z-r*.15],r*.297,white,M.head,8)
    }
  }else patch(.068,.651,.619,.826,.014,0xe2e0cf,M.head)
}
export function frontFace(m,p){
  const {F,w,sport,floor,nose,face}=p
  if(p.key==='surf')return splitScreenVan(m,p)
  const x=F+.012,span=widthAt(p,F),height=nose-floor
  const large=p.utility,classic=p.fins,work=p.bed||p.truck
  const tuned=p.key==='tuner'||p.key==='rally'
  const formal=p.key==='limousine'||p.key==='executive'
  const muscle=p.key==='muscle'||p.key==='gt'||p.key==='fastback'
  const low=p.era>=1998&&!p.utility&&!formal
  const lip=work?.237:classic?.18:large?.184:formal?.197:low?.188:.168
  const by=floor+lip*(classic?.562:large?.655:.681)
  const grilleW=classic?1.431:tuned?.777:formal?.956:p.key==='pickup'?1.168:
    p.bow?(p.key==='suv'?.997:.851):
    muscle?.844:face.grille==='vertical'?.884:face.grille==='mesh'?1.126:.971
  const gw=span*grilleW
  const headW=span-gw*.5-.029
  const headZ=span-headW*.5-.009
  if(sport){airDam(m,p,false);return}
  if(tuned)airDam(m,p,true)
  else bumper(m,p,true,by,lip)
  const min=tuned?floor+Math.min(.324,height*.49)+.029:by+lip*.52+.027
  const max=nose-(classic?.218:tuned?.023:work?.063:formal?.054:low?.077:.072)
  const room=Math.max(.116,max-min)
  const lower=Math.min(room,classic?.324:tuned?.191:large?.511:formal?.328:muscle?.229:p.bow&&p.key==='suv'?.376:low?.226:.284)
  const grilleY=mix(min+lower*.5,max-lower*.5,classic?.344:p.truck&&p.cabover?.273:work?.661:tuned?.5:p.bow?.971:.731)
  const frame=p.key==='pickup'||p.key==='dually'||p.key==='police'||formal||classic
  if(m.fine&&(frame||muscle||p.truck)){
    const y=grilleY,a=classic?gw+.219:span*2-.007,h=lower+.021
    m.box(x-.025,y,0,.047,h,a,muscle||formal?0x363535:iron,M.steel)
    for(const s of signs)m.box(x+.012,y+s*h*.501,0,.038,.022,a,frame?chrome:rubber,frame?M.chrome:M.rubber)
  }
  grille(m,p,x,grilleY,gw,lower)
  if(p.cabover&&p.truck&&m.near){
    const y=grilleY+lower*.5
    if(nose>y+.107){
      m.box(x-.003,y+.071,0,.027,.021,span*1.746,0xa6a5a4,M.paint)
      for(const s of signs){
        const z=s*span*.893
        m.box(x-.003,(y+nose)*.5,z,.022,nose-y-.03,.012,iron,M.steel)
        m.box(x+.011,nose-.056,z*.705,.033,.054,.067,iron,M.rubber)
        if(m.fine)m.box(x+.024,nose-.052,z*.705,.018,.021,.042,chrome,M.chrome)
      }
      if(nose>y+.192){
        const mid=(y+nose)*.5+.024
        m.box(x+.016,mid,0,.029,.079,.286,steel,M.chrome)
        m.box(x+.029,mid,0,.013,.046,.245,iron,M.grille)
        for(let j=-2;j<=2;j++)m.box(x+.039,mid,j*.045,.015,.023,.028,ivory,M.chrome)
      }
    }
  }
  if(!classic){
    const h=work?Math.min(.436,lower):Math.min(.291,lower*.986)
    const lampY=grilleY+(formal?.012:large&&h<lower-.027?.017:.007)
    for(const s of signs){
      if(face.lamp==='pop'&&F-p.front>.601)lens(m,p,s)
      else if(p.bow&&['projector','swept','blade'].includes(face.lamp))cornerLamp(m,p,s,headZ,headW,h)
      else headlights(m,p,x,lampY,s*headZ,headW,h,s)
    }
    const margin=grilleY-lower*.5-by-lip*.5
    if(m.near&&!tuned&&margin>.084){
      if(large)m.box(x+.009,by+lip*.5+margin*.381,0,.037,.039,span*1.897,steel,M.steel)
      else if(!p.bow)inset(m,x+.004,by+lip*.5+margin*.466,0,Math.min(span*1.412,gw+.212),margin*.714,M.grille,black,iron,.032,.016,.015)
    }
    if(p.bow&&m.near){
      const y=grilleY-lower*.5
      for(const s of signs){
        const z=s*span*.754
        m.bar([F+.045,y-.051,z*.81],[F-.028,y-.008,z*1.195],.031,.046,white,M.paint)
        if(y>by+.214)inset(m,F+.016,(by+y+.078)/2,z,span*.361,Math.min(.152,y-by-.136),M.grille,rubber,iron,.047)
      }
    }
  }else{
    const y=grilleY+lower*.5+.097
    for(const s of signs){
      m.bar([x+.049,y-.018,0],[x+.049,y+.044,.223*s],.026,.023,chrome,M.chrome)
      inset(m,x+.035,grilleY-.009,span*s*.845,span*.252,.089,M.head,0xb8aca0,chrome,.018)
      m.box(x+.057,grilleY-.009,span*s*.936,.016,.068,.065,amber,s<0?M.left:M.right)
    }
    m.disk([x+.068,y+.035,0],.047,0xbc924f,M.chrome,6)
  }
  if(p.kit.spot&&m.near)for(const s of signs){
    const z=w*s*.292,a=x+(p.kit.guard?.139:.055),r=large?.096:.081
    head(m,a,by+.18,z,r,M.head,0xede1b5,iron,.142)
    if(p.key==='rally')head(m,a,by+.189,z*.326,r*.86,M.head,0xe9c872,iron,.128)
  }
  if(m.near){
    if(!tuned)plate(m,p,x+(p.kit.guard?.141:p.bow?.105:.079),by)
    if(p.key==='limousine'||p.key==='executive'||p.fins||p.key==='gt'){
      const h=topAt(p,F-.109)+p.camber
      m.box(F-.109,h+.012,0,.062,.036,.028,chrome,M.chrome)
      m.beam([F-.098,h+.019,-.049],[F-.098,h+.063,0],.011,ivory,M.chrome,6)
      m.beam([F-.098,h+.063,0],[F-.098,h+.019,.049],.011,ivory,M.chrome,6)
    }
  }
}
function tailgate(m,p,x,z,y){
  const {tail,bedY,kit}=p
  const h=Math.min(tail-bedY+.084,tail-y-.107),w=z-.191
  m.box(x-.016,tail-h*.5,0,.052,h,w*2,white,M.paint)
  m.box(x-.047,tail-.015,0,.054,.036,w*2+.048,kit.bumpers===0?iron:chrome,kit.bumpers===0?M.rubber:M.chrome)
  if(h>.19){
    const at=tail-h*.65
    const shape=(d,k)=>clipped(0,at,w*1.75-d,h*.463-d,.042).map(([u,v])=>[x-k,v,u])
    m.ring(shape(0,.048),shape(.038,.064),0xbcbcbc,M.paint)
    m.ring(shape(.038,.064),shape(.069,.048),0x969696,M.paint)
    m.fan(shape(.069,.048),kit.bumpers===1?0x383b3a:0xededed,kit.bumpers===1?M.steel:M.paint)
    for(let i=-2;i<=2;i++)m.box(x-.069,at,i*.181,.025,.027,.122,kit.bumpers===1?chrome:white,kit.bumpers===1?M.chrome:M.paint)
  }
  for(const s of signs){
    m.box(x-.022,tail-h*.5,s*w,.037,h,.018,rubber,M.rubber)
    m.box(x-.034,tail-h,s*w*.767,.093,.067,.157,steel,M.steel)
  }
  m.box(x-.02,tail-h,0,.037,.017,w*2,iron,M.steel)
  m.box(x-.06,tail-.097,0,.071,.073,.23,rubber,M.rubber)
  m.box(x-.096,tail-.085,0,.016,.027,.187,chrome,M.chrome)
}
function rearValance(m,p,x,z,by,y){
  const {sport,tail}=p
  const h=y-by-.234
  if(sport||p.key==='tuner'){
    const width=z*1.288
    if(h>.054)inset(m,x-.014,by+.089+h*.5,0,width,h,M.grille,black,iron,.051,.026,.016)
    for(const s of signs){
      m.box(x-.016,by+.079,z*s*.804,.079,.052,z*.221,red,M.reflector)
      m.bar([x-.023,by+.114,z*s*.686],[x-.013,y-.039,z*s*.764],.047,.063,white,M.paint)
    }
    m.box(x-.034,tail-.021,0,.084,.045,z*1.921,white,M.paint)
    m.box(x-.011,by+.01,0,.158,.144,z*1.637,rubber,M.grille)
    return
  }
  if(p.panel||p.rugged||p.bed||p.fins||p.kit.spare)return
  const wagon=p.wagon
  const width=z*(wagon?.723:.585)
  const bottom=by+.113
  for(const s of signs){
    const a=[x-.003,bottom,s*width*.83],b=[x-.006,y-.119,s*width]
    m.bar(a,b,.018,.021,iron,M.steel)
    m.bar(a,[x-.005,bottom,0],.014,.023,iron,M.steel)
    if(p.bow&&p.key!=='gt'&&p.key!=='fastback'){
      const z0=s*(z-.023)
      const v=p.R+.312
      const z1=s*(widthAt(p,v)+.008)
      const tip=[v,y+.105,z1]
      m.tri([x-.029,y+.064,z0],[x-.029,y-.069,z0],tip,red,M.tail)
      m.bar([x-.023,y-.064,z0],tip,.022,.026,iron,M.steel)
    }
    if(h>.038&&p.era>1978)m.box(x-.021,bottom-.089,z*s*.739,.076,.04,z*.223,red,M.reflector)
  }
  if(wagon&&p.era>1978){
    const base=p.sill+(p.rise||0)
    const at=(t,z)=>[mix(p.rear,p.cabEnd,t)-.029-(p.bow||0)*4*t*(1-t),mix(base,p.top,t),z]
    const b=at(.069,.023)
    m.box(...b,.111,.063,.101,rubber,M.rubber)
    m.bar(b,at(.139,.437),.028,.029,rubber,M.rubber)
    m.bar(at(.128,.203),at(.146,.591),.019,.022,iron,M.rubber)
  }
}
export function rearFace(m,p){
  const {R,w,tail,floor,sport,utility,panel,face,bed}=p
  const x=R-.014,z=widthAt(p,R)
  const by=floor+(utility?.165:.123),y=tail-(sport?.123:.151)
  const vertical=panel||p.rugged||bed
  if(!m.near){
    m.box(R-.003,by,0,.138,.169,w*1.952,iron,M.rubber)
    for(const s of signs)m.box(x,y,s*z*.731,.056,vertical?.241:.145,z*(vertical?.24:.456),red,M.tail)
    return
  }
  const simple=face.tail===0||sport&&p.design.index!==2&&p.key!=='prototype'||p.fins
  bumper(m,p,false,by,utility?.179:.154)
  rearValance(m,p,x,z,by,y)
  if(sport||p.key==='tuner'||face.tail===3&&!utility)m.box(x,y,0,.047,.212,z*1.935,rubber,M.grille)
  for(const s of signs){
    const turn=s===1?M.right:M.left
    if(p.key==='hypercar'||p.key==='prototype'){
      const c=s*(z-.129),b=s*z*.359
      const panel=(u,v,d=0)=>[x-.065-d,y+v,u]
      const tips=p.design.index%2?.079:.041
      const points=[panel(.061*s,.028),panel(b,.036),panel(c,tips),panel(s*(z-.073),-.049),panel(s*z*.486,-.049)]
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i]
        m.bar(a,b,.069,.055,black,M.rubber)
        m.bar(delta(a,-.028),delta(b,-.028),.031,.026,0xd83327,M.tail)
      }
      m.box(x-.083,y-.091,c,.013,.027,.112,amber,turn)
      m.box(x-.081,y-.091,s*z*.569,.014,.025,.126,ivory,M.reverse)
    }else if(p.key==='muscle'){
      const len=z*.66,centre=s*(z*.632)
      inset(m,x-.021,y,centre,len,.219,M.grille,rubber,chrome,.039,.026,.016)
      for(let j=-1;j<=1;j++){
        const w=len*.228
        const a=centre+j*len*.291*s
        m.box(x-.048,y,a,.039,.158,w,0xad241d,M.tail)
        m.box(x-.071,y-.022,a,.014,.024,w,j===1?amber:j===-1?ivory:0xdc4633,j===1?turn:j===-1?M.reverse:M.tail)
        if(m.fine)m.box(x-.072,y+.053,a,.013,.009,w,0xdf3421,M.tail)
      }
    }else if(p.fins){
      inset(m,x-.024,y,s*(z-.191),.233,.143,M.tail,red,chrome,.039,.029,.014)
      m.box(x-.064,y-.051,s*(z-.191),.02,.03,.18,ivory,M.reverse)
      m.box(x-.064,y+.038,s*(z-.117),.02,.03,.035,amber,turn)
    }else if(simple&&!vertical){
      const r=sport?.072:.06
      for(let j=0;j<2;j++)head(m,x-.029,y,s*(z-.112-j*.177),r,M.tail,red,iron)
      m.box(x-.046,y-.108,s*(z-.132),.046,.036,.113,amber,turn)
      m.box(x-.046,y-.108,s*(z-.256),.047,.037,.086,ivory,M.reverse)
    }else{
      const d=vertical?.149:z*(face.tail===4?.666:.515),h=vertical?.312:.157
      const v=vertical?tail-.226:y,b=s*(z-d*.5-.018)
      inset(m,x-.012,v,b,d,h,M.tail,red,iron,.024,.018,.014)
      const lamp=(offset,f,c,t)=>m.box(x-.044,v+(vertical?offset*h:0),b+(vertical?0:offset*d*s),.022,vertical?h*f:h*.746,vertical?d*.806:d*f,c,t)
      lamp(.28,.237,amber,turn);lamp(-.255,.182,0xb2b1a4,M.reverse)
    }
    if(m.near&&!p.rugged&&(sport||p.kit.exhaust!==1||s===-1)){
      const count=sport&&p.kit.exhaust===2?2:1
      for(let i=0;i<count;i++){
        const z=s*(w*.657-.104*i),y=Math.max(.091,floor+.019)
        m.beam([x-.108,y,z],[x+.371,y,z],sport?.047:.039,chrome,M.steel,10,.032,false)
        m.disk([x-.103,y,z],sport?.04:.032,black,M.rubber,9)
      }
    }
  }
  if(!m.near)return
  const lowPlate=vertical||p.kit.spare||sport&&y-by<.283
  const plateY=lowPlate?by:Math.max(by+.117,y-.115)
  m.box(x-.031,plateY,0,.087,.19,p.compact?.459:.552,sport?iron:0xcccccc,sport?M.steel:M.paint)
  plate(m,p,x-.084,plateY)
  if(panel){
    for(const s of signs){
      const z=s*(p.glassW-.137)
      for(const v of [tail-.263,p.top-.196])m.box(R-.026,v,z,.052,.123,.046,steel,M.steel)
    }
    m.bar([R-.028,by+.153,0],[p.cabEnd-.027,p.top,0],.021,.027,rubber,M.rubber)
    m.box(R-.074,tail-.184,.137,.077,.067,.201,rubber,M.rubber)
  }else if(bed){
    tailgate(m,p,x,z,by)
  }else if(!p.sport){
    m.box(R-.021,tail-.073,0,.053,.032,z*1.295,p.era>1997?iron:chrome,M.chrome)
    m.box(R-.051,tail-.074,0,.014,.041,.103,steel,M.steel)
    if(p.bow&&p.era>1985)m.box(x-.039,tail-.052,0,.048,.022,z*1.483,red,M.tail)
  }
}
