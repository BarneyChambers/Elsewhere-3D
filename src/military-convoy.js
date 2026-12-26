import {at,add,basis,hash,normal,roll,scale,TAU} from './geo.js'
import {militaryVehicle} from './military-vehicles.js'
import {T} from './mesh.js'
import {parcelUV} from './parcel-print.js'

const rubber=0x242728,ink=0x363d3b,steel=0x858e89,cream=0xd8d5b9
const amber=0xdf9b37,oxide=0xa04d31,wood=0x967650,olive=0x596048,sand=0x968462
const both=[-1,1]

// Only stationary cargo and fuel tanks are part of the site mesh.
// Mobile equipment uses the same axes but registers a persistent vehicle.
function frame(tile,p,y,u,rotation=0){
  u=add([u[0]*Math.cos(rotation),u[1]*Math.cos(rotation)],normal(u),Math.sin(rotation))
  const {base:m,near:n}=tile,q=basis(p,u),v=normal(u)
  const point=(x,z,h)=>at(q(x,z),y+h)
  const block=batch=>(x,z,h,w,d,t,c,tex=T.metal)=>
    batch.box(q(x,z),y+h,w,t,d,c,tex,u,h>0)
  const line=batch=>(a,b,r,c,sides=5,cap=false,tex=T.metal)=>
    batch.beam(point(...a),point(...b),r,c,tex,sides,r,cap)
  const cover=(x,z,w,d,h)=>tile.obstacle(q(x,z),u,w,d,y,h)
  return {tile,m,n,u,v,y,q,point,box:block(m),part:block(n),beam:line(m),wire:line(n),cover}
}

function wheels(k,z,x,r,width,paint){
  const {beam,wire,n,point}=k
  beam([-x,z,r],[x,z,r],r*.25,rubber)
  for(const s of both){
    const face=s*(x+width*.5)
    beam([s*(x-width*.5),z,r],[face,z,r],r,rubber,12,'both')
    beam([face-s*.013,z,r],[face+s*.036,z,r],r*.574,paint,10,'both')
    wire([face+s*.027,z,r],[face+s*.076,z,r],r*.267,ink,8,'both')
    if(r<.45)continue
    // A chevron across each flat gives the impression of deep blocks
    // without turning each tread into a second ring of tiny boxes.
    for(let j=0;j<12;j++){
      const tread=(a,b)=>{
        const t=(j+a)*TAU/12
        return point(x*s+b*width,z+Math.sin(t)*r*.987,r+Math.cos(t)*r*.987)
      }
      n.quad(tread(.27,-.5),tread(.73,-.5),tread(.49,.5),tread(.03,.5),0x41433d,T.metal)
    }
  }
}

// Intermodal stores use one of the two clear aisles. The central open
// shell has neither a step under the loot nor a collision across its mouth.
function container(k,serial,c,open=false,level=0){
  const {tile,m,n,q,y,u,v,box,part,cover}=k
  const low=level*2.613,edge=scale(c,.73),rim=scale(c,1.2)
  if(!open){
    box(0,0,low+.012,2.471,6.12,2.559,c,T.seam)
    tile.obstacle(q(0,0),u,2.53,6.2,y+low,2.61)
  }else{
    box(0,-3.03,0,2.471,.097,2.538,c,T.seam)
    cover(0,-3.03,2.47,.112,2.54)
    for(const s of both){
      box(1.211*s,0,0,.108,6.089,2.534,c,T.seam)
      cover(1.211*s,0,.12,6.10,2.54)
    }
    box(0,0,2.509,2.457,6.11,.065,edge,T.seam)
    for(let i=0;i<3;i++)part(0,-2.43+2.29*i,2.41,2.31,.079,.104,edge)
    part(0,.72,2.45,.781,.116,.094,cream,T.light)
    tile.lights.push({p:q(0,.72),y:y+2.389,kind:'strip',ink:0xffdda2})
  }
  box(0,0,low+2.554,2.565,6.19,.056,edge)
  for(const s of both){
    for(const a of both){
      box(1.222*s,3.039*a,low,.154,.17,2.606,rim,T.rust)
      for(const h of [0,2.452])part(1.223*s,3.07*a,low+h,.168,.164,.147,edge)
      part(1.242*s,2.872*a,low+.676,.139,.155,.229,amber,T.enamel)
    }
    for(const h of [.021,2.433])box(1.225*s,0,low+h,.106,6.019,.148,edge)
    const axis=s===1?[-v[0],-v[1]]:v
    // Short runs of rust gather beneath the tie-down points. Keep the
    // stains coplanar with each other, just clear of the corrugations.
    const weather=hash(serial,s)
    for(let i=0;i<7;i++){
      const height=.086+roll(weather,i)*.43
      n.panel(q((open?1.27:1.24)*s,-2.44+i*.83),axis,y+low+2.46-height,
        i%3?.053:.125,height,0x784936,T.rust)
    }
    tile.label(q((open?1.271:1.241)*s,.627*s),axis,y+low+1.746,2.39,.412,serial,edge,1,{ink:cream})
    const x=(open?1.24:.59)*s,z=open?3.697:3.086
    const face=open?axis:u
    m.box(q(x,z),y+low+.061,1.129,2.429,.127,scale(c,.94),T.seam,face,true)
    if(open)cover(x,z,.143,1.143,2.474)
    const panel=basis(q(x,z),face)
    for(const bar of [-.368,.368]){
      n.pole(panel(bar,.101),y+low+.162,2.213,.038,steel,T.metal,5)
      n.box(panel(bar,.144),y+low+.949,.187,.06,.07,ink,T.metal,face)
    }
    if(s<0)n.panel(panel(0,.069),face,y+low+1.263,.315,.221,cream,T.paper,...parcelUV(tile))
    else tile.label(panel(0,.071),face,y+low+1.913,.592,.183,serial.slice(-4),edge,1,{ink:cream})
  }
  if(open){
    box(0,3.05,2.493,2.421,.187,.22,ink)
    tile.label(q(0,3.151),u,y+2.502,1.444,.191,serial,ink,1,{ink:cream})
  }
}

// A patched scrim, tensioned to four uprights. Each warped tile uses the
// same diamond cut-out in the shadow pass. The open sides remain walkable.
function net(k,seed){
  const {tile,q,y,m,point,beam,wire}=k
  const hues=[0x746f51,0x626744,0x394835,0x8c815f,0x544f37,0x404936]
  function knot(i,j){
    const x=i/12,z=j/10
    const h=4.09-.42*Math.sin(x*Math.PI)-.51*Math.sin(z*Math.PI)+.285*Math.sin(x*2*Math.PI)
    return [10.8*x-5.4,9*z-4.5,h+.074*roll(seed,j*13+i)]
  }
  for(let i=0;i<12;i++)for(let j=0;j<10;j++){
    const a=knot(i,j),b=knot(i+1,j),d=knot(i,j+1),e=knot(i+1,j+1)
    const hue=hues[Math.floor(roll(seed,200+j*13+i)*hues.length)]
    m.quad(point(...d),point(...e),point(...b),point(...a),hue,T.screen,3,3)
    if(i===0||i===6)wire(a,d,.039,ink,4)
    if(i===11)wire(b,e,.039,ink,4)
    if(j!==9&&j!==0)continue
    const l=j===0?a:d,r=j===0?b:e
    const down=([x,z,h])=>point(x,z*1.026,h-.26-.54*roll(seed,713+Math.round(10*x)))
    m.quad(point(...l),point(...r),down(r),down(l),hue,T.screen,3,2)
    beam(l,r,.046,ink,4)
  }
  for(const i of [0,12])for(const j of [0,10]){
    const [x,z,h]=knot(i,j),stake=[x*1.13,z*1.13,.083]
    beam([x,z,0],[x,z,h+.147],.069,steel,6,'both')
    tile.solid(q(x,z),q(x,z),y,h+.147,null,.087)
    wire(stake,[x,z,h],.018,ink,4)
    wire([stake[0],stake[1],0],[stake[0],stake[1],.44],.041,amber,4)
  }
}

function skid(k,x,z,c,tall=false){
  const {tile,y,u,q,n,box,part,cover}=k
  box(x,z,0,1.935,1.253,.144,wood,T.wood)
  const h=tall?1.695:.928
  cover(x,z,1.936,1.25,h)
  for(let j=0;j<(tall?2:1);j++){
    const b=.145+j*.767
    box(x,z,b,1.86,1.201,.717,c,T.wood)
    box(x,z,b+.716,1.88,1.211,.051,scale(c,.746))
    for(const s of both)part(x+.611*s,z,b,.073,1.236,.786,ink)
    n.panel(q(x,z+.608),u,y+b+.285,.298,.16,cream,T.paper,...parcelUV(tile))
  }
}

// Face the pump and hanging nozzle into the marked bay, not across the
// footpath to the supply case. Bind stock to the same tank after travel.
function service(k,s){
  const {tile,y,u,v,m,n,q,point,box,part,cover}=k
  const x=-s*4.3,centre=q(x,0),side=s<0?'A':'B'
  const station='mx/fuel/'+tile.key+'/'+centre.map(Math.round).join(',')
  const stripe=0xf6b640,mint=0x83ead3
  const mark=(a,b,w,d,c=stripe)=>m.flat(q(x+a,b),u,y+.018,w,d,c,T.mark)
  for(const edge of both){
    for(let j=0;j<4;j++)mark(edge*1.665,-3.147+j*2.098,.121,1.893)
    for(const z of [-4.14,4.14])mark(edge*1.271,z,.906,.138)
    // Converging chevrons point down the long axis of the service lane.
    for(const z of [2.25,2.88]){
      const p=(r,d)=>point(x+edge*r,z+r*.5+d,.02)
      m.quad(p(0,0),p(.883,0),p(.883,.18),p(0,.18),cream,T.mark,1,1,[0,1,0])
    }
  }
  mark(0,-3.673,2.74,.214,cream)
  box(-s*1.091,0,.243,.433,1.143,1.492,ink)
  cover(-s*1.091,0,.456,1.152,1.793)
  box(-s*1.311,0,.676,.094,1.055,1.131,amber,T.enamel)
  box(-s*1.368,0,1.159,.028,.888,.428,rubber)
  part(-s*1.391,0,1.271,.032,.686,.207,mint,T.light)
  for(const i of [-1,0,1])part(-s*1.379,i*.23,.928,.059,.127,.088,i===1?oxide:ink)
  for(let i=0;i<4;i++)part(-s*1.319,0,.361+i*.067,.026,.747,.034,steel)
  const hose=t=>point(-s*(1.278+.138*Math.sin(t*Math.PI)),.436+t*.481,
    1.489-t*.34-.988*Math.sin(t*Math.PI))
  for(let i=0;i<7;i++)n.beam(hose(i/7),hose((i+1)/7),.041,rubber,T.metal,5)
  part(-s*1.057,.905,1.228,.415,.194,.328,ink)
  part(-s*1.261,.905,1.086,.124,.121,.423,oxide,T.enamel)
  part(-s*1.145,.905,1.47,.337,.093,.079,steel)
  box(0,1.357,2.431,1.982,.143,.566,ink)
  box(0,1.357,2.98,2.065,.168,.064,stripe,T.enamel)
  tile.label(q(0,1.435),u,y+2.477,1.885,.462,'FUEL  /  '+side,ink,1,{ink:stripe,glow:true})
  tile.label(q(-s*1.382,0),v,y+.744,.941,.138,'MX  SERVICE',amber,s,{ink:rubber})
  tile.fixtures.push({type:'garage',station,id:station+'/pump',name:'MX field service · '+side,
    p:q(-s*1.456,0),y:y+1.24,centre,u,reserve:200,limit:3})
}

function bowser(k,s){
  const {box,part,cover,beam,wire,n,point}=k
  box(0,0,.524,1.977,4.149,.317,ink)
  cover(0,0,1.99,4.158,2.497)
  for(const z of [-1.167,1.167])wheels(k,z,.914,.426,.242,steel)
  beam([0,-1.908,1.566],[0,1.908,1.566],.911,0x607668,14,'both')
  for(const z of [-1.378,-.55,.55,1.378])beam([0,z-.048,1.566],[0,z+.048,1.566],.941,ink,14)
  beam([0,-.055,2.421],[0,-.055,2.557],.386,steel,10,'both')
  for(const s of both){
    box(.667*s,1.98,1.094,.117,.182,.862,olive)
    for(let i=0;i<3;i++)part(s*.512,2.053,1.179+i*.261,.328,.063,.046,steel)
    wire([s*.54,1.975,.664],[s*.54,2.062,1.864],.027,steel)
    beam([s*.882,-1.912,.565],[0,-2.968,.486],.064,ink,4)
    // The hooked hose hangs in a slack loop on the side of the tank.
    const hose=t=>point(s*.986,-1.2+2.4*t,1.771-.694*Math.sin(t*Math.PI))
    for(let i=0;i<8;i++)n.beam(hose(i/8),hose((i+1)/8),.043,rubber,T.metal,5)
    for(const z of [-1.207,1.207])part(s*.924,z,1.65,.211,.11,.162,steel)
  }
  box(0,-2.959,.41,.218,.289,.156,steel)
  beam([0,-2.792,0],[0,-2.792,.482],.067,steel)
  box(0,1.975,1.254,.68,.11,.492,ink,T.hatch)
  wire([0,1.96,1.006],[0,2.146,1.006],.073,amber,7,'both')
  service(k,s)
}

export function militaryConvoy(tile,p,y,u,code,freight=false){
  const q=basis(p,u),k=frame(tile,p,y,u)
  const place=(x,z,a=0)=>frame(tile,q(x,z),y,u,a)
  const seed=hash(tile.key+'/'+code,tile.seed)
  const serial=i=>'MX '+code+' '+(1000+hash(i,seed)%9000)
  if(freight){
    for(const [i,c] of [olive,oxide,sand].entries()){
      const stack=place(-9+(i-1)*3.21,-5.613)
      container(stack,serial(i),c,i===1)
      if(i===0)container(stack,serial(3),0x446364,false,1)
    }
    for(const [i,c] of [0x6d694b,0x465457,oxide].entries()){
      const stack=place(-.911+i*6.43,-12.314,Math.PI/2)
      container(stack,serial(4+i),c)
      if(i===1)container(stack,serial(7),olive,false,1)
    }
    net(place(9,-3.5),seed)
    const forks=place(-3.32,3.18,-.482)
    militaryVehicle(tile,forks.q(0,.6),y,forks.v,'forklift')
    skid(k,-12.76,4.215,olive)
    skid(k,-10.71,4.215,wood,true)
    skid(k,11.343,-4.262,wood,true)
    skid(k,13.376,-4.262,olive)
    skid(k,6.171,-3.184,sand)
    skid(k,6.171,-1.683,olive,true)
    skid(k,8.877,-6.866,wood,true)
  }else{
    // The two inner wheel tracks stay open out to the apron. Switch the
    // two duty bodies between neighbouring rows of the same motor pool.
    const reverse=!!(seed&1)
    for(const [x,z,a,power] of [[-4.154,2.54,.063,reverse],[3.715,.684,-.096,!reverse]]){
      const cab=place(x,z,a)
      militaryVehicle(tile,cab.q(0,0),y,cab.v,power?'power':'troop')
    }
    net(place(-9,-7.278),seed)
    for(const s of both)bowser(place(11.6*s,2.48),s)
    const depot=place(7.104,-10.74,Math.PI/2)
    container(depot,serial(2),sand)
    skid(k,-8.951,-7.624,wood,true)
    skid(k,8.824,-6.318,olive,true)
    skid(k,6.53,-6.337,wood)
    skid(k,11.182,-6.361,wood)
    skid(k,11.804,-3.464,sand)
    skid(k,-12.096,-4.608,sand)
    skid(k,-12.096,-6.181,wood,true)
  }
}
