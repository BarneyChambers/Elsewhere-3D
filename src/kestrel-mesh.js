import {Batch,T} from './mesh.js'
import {scale} from './geo.js'
import {mountLayout} from './mount-layout.js'

const pair=[-1,1]
const iron=0x424843,steel=0x8d968e,dark=0x212827,cream=0xe9e3cc
const rescue=0xc55732,amber=0xf2ae38,glass=0x2d4c57

// Local coordinates measured from the main shaft, +X towards the nose.
// The chin assembly and the two rotor hubs turn independently in the scene.
function tools(m){
  const point=(x,z,h)=>[x,h,z],q=(x,z)=>[x,z]
  const box=(x,z,h,w,d,t,c,tex=T.metal)=>m.box([x,z],h,w,t,d,c,tex,[1,0],h>0)
  const beam=(a,b,r,c,tex=T.metal,sides=5,end=r,cap=false)=>
    m.beam(point(...a),point(...b),r,c,tex,sides,end,cap)
  return {m,point,q,box,beam,detail:box,wire:beam}
}

// Stations along the cabin give the chin, shoulders, raked windscreen,
// flat stretcher doors and tail root different sections of the same shell.
function fuselage(k,paint,medic){
  const {q,point,m,box,beam,detail,wire}=k
  const rim=[[.51,0],[.92,.102],[1,.33],[1,.735],[.76,.913],[.463,1]]
  const profile=rim.concat(rim.map(([z,h])=>[-z,h]).reverse())
  const stations=[[-3.38,.46,1.54,2.49],[-2.43,1.17,.802,2.812],[-1.73,1.345,.518,2.96],
    [1.208,1.345,.518,2.96],[2.58,1.16,.635,2.825],[3.736,.86,.746,2.045],[4.076,.67,.988,1.736]]
  const rings=stations.map(([x,r,a,b])=>profile.map(([z,h])=>[x,z*r,a+h*(b-a)]))
  for(let j=1;j<rings.length;j++){
    const a=rings[j-1],b=rings[j]
    for(let i=0;i<profile.length;i++){
      const l=(i+1)%profile.length
      const screen=j===5&&i>=3&&i<=7||j===4&&(i===2||i===8)
      const col=screen?glass:i===11||i===0||i===10?scale(paint,.61):j===2?rescue:paint
      m.quad(point(...a[i]),point(...b[i]),point(...b[l]),point(...a[l]),col,screen?T.glass:T.enamel,
        (b[i][0]-a[i][0])*.78,.48)
      if(screen)beam(a[i],b[i],.043,iron)
    }
    if(j===4||j===5)for(let i=2;i<9;i++)beam(b[i],b[i+1],.042,dark)
  }
  for(const s of pair){
    const [x,,lo,hi]=s>0?stations.at(-1):stations[0],rim=s>0?rings.at(-1):rings[0]
    for(let i=0;i<rim.length;i++)
      m.tri(point(x,0,(lo+hi)*.5),point(...rim[i]),point(...rim[(i+1)%rim.length]),paint,T.metal)
    // Sliding stretcher door with two windows and a silver bottom track.
    box(-.42,s*1.338,1.02,2.473,.065,1.332,scale(paint,1.08),T.enamel)
    for(const x of [-1.086,.206]){
      box(x,s*1.379,1.502,1.081,.059,.737,dark)
      box(x,s*1.418,1.561,.957,.038,.617,glass,T.glass)
    }
    detail(-.42,s*1.382,.939,2.65,.057,.091,steel)
    detail(-.42,s*1.382,2.329,2.65,.076,.069,iron)
    detail(.586,s*1.389,1.344,.236,.052,.063,cream)
    detail(1.018,s*1.324,1.214,.066,.042,.94,iron)
    // Stencilled flight chevrons on the personnel door. Two airframes
    // share the same shell but the hospital machine has a rescue stripe.
    for(let i=0;i<(medic?2:3);i++){
      const x=-1.365+i*.227
      for(const j of pair)wire([x,s*1.379,1.245+.122*j],[x+.137,s*1.379,1.245],.027,cream,T.enamel,4)
    }
    if(medic){
      box(.35,s*1.385,1.013,.392,.026,.39,rescue,T.enamel)
      for(const a of pair)box(.35,s*1.403,a>0?1.064:1.162,a>0?.093:.29,.015,a>0?.292:.091,cream,T.enamel)
    }
    for(let j=0;j<6;j++)box(-1.541+j*.414,s*1.342,2.522,.274,.05,.079,iron,T.louver)
    wire([2.829,s*.961,1.899],[3.184,s*.085,2.377],.017,dark)
    wire([2.814,s*1.037,1.932],[2.762,s*.432,2.523],.024,iron)
    // Paired grab handles, skid braces and a small under-slung sensor.
    for(const x of [-1.751,1.004]){
      wire([x,s*1.412,.955],[x,s*1.533,.955],.026,steel)
      wire([x,s*1.533,.955],[x+.311,s*1.533,.955],.026,steel)
      wire([x+.311,s*1.533,.955],[x+.311,s*1.412,.955],.026,steel)
    }
    // High-mounted turbine nacelle, screened intake, exhaust and step.
    beam([-1.673,s*.621,2.877],[.975,s*.621,2.928],.417,paint,T.enamel,10,.382,true)
    beam([.971,s*.621,2.928],[1.016,s*.621,2.928],.325,dark,T.louver,10,.325,true)
    beam([-1.552,s*.621,2.889],[-2.14,s*.767,2.92],.264,iron,T.metal,9,.207,true)
    wire([-2.138,s*.767,2.92],[-2.154,s*.768,2.92],.182,dark,T.dark,9,.182,true)
    for(const x of [-1.48,.61])wire([x,s*1.08,.883],[x,s*1.611,.542],.046,steel)
    beam([-1.638,s*1.6,.546],[.744,s*1.6,.546],.054,iron)
    box(-.439,s*1.598,.543,2.44,.268,.051,steel,T.treadPlate)
    // Twin skid tubes touch the deck and turn up at the nose.
    for(const x of [-1.39,1.64])
      beam([x,s*.641,.624],[x-.237,s*1.503,.108],.084,steel,T.metal,7)
    beam([-2.51,s*1.5,.092],[2.294,s*1.5,.092],.092,iron,T.metal,7)
    beam([2.294,s*1.5,.092],[2.923,s*1.5,.383],.092,iron,T.metal,7,.083,true)
    box(3.929,s*.516,1.179,.34,.238,.177,cream,T.enamel)
    detail(4.109,s*.516,1.206,.042,.164,.125,0xffdd92,T.headlamp)
    wire([2.4,s*1.223,1.758],[2.755,s*1.808,2.121],.035,iron)
    box(2.745,s*1.811,2.015,.189,.298,.239,iron)
  }
  beam([2.58,0,2.833],[3.726,0,2.057],.064,iron)
  m.pole(q(2.913,0),.375,.409,.261,iron,T.metal,9)
  beam([3.022,0,.57],[3.232,0,.57],.131,glass,T.glass,8,.131,true)
}

function tail(k,paint){
  const {m,beam,point,box}=k
  beam([-3.07,0,2.019],[-8.553,0,2.741],.51,paint,T.enamel,9,.209,true)
  for(const x of [-7.104,-7.416]){
    const h=2.019-(x+3.07)*.13167,r=.515+(x+3.07)*.0549
    beam([x,0,h],[x-.169,0,h+.022],r,amber,T.enamel,9,r-.009)
  }
  box(-5.088,0,1.928,.863,.865,.818,rescue,T.enamel)
  const profile=[[-8.754,2.711],[-7.701,2.528],[-8.249,4.836],[-8.923,4.836]]
  const atFin=(i,s)=>point(profile[i][0],s*.101,profile[i][1])
  for(const s of pair){
    m.quad(atFin(0,s),atFin(1,s),atFin(2,s),atFin(3,s),rescue,T.enamel)
    box(-7.319,s*1.009,2.581,.726,2.071,.111,paint,T.enamel)
    box(-7.313,s*2.045,2.58,.659,.135,.149,s>0?0xd94e43:0x67cf84,T.light)
    box(-5.088,s*.443,2.008,.218,.025,.656,cream,T.solid)
    box(-5.088,s*.457,2.226,.66,.018,.21,cream,T.solid)
  }
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    m.quad(atFin(i,-1),atFin(j,-1),atFin(j,1),atFin(i,1),iron,T.metal)
  }
  box(-8.68,0,4.837,.218,.171,.153,0xff3d22,T.red)
  beam([-8.342,0,3.48],[-8.342,.457,3.48],.137,iron,T.metal,8,.101,true)
  for(const s of pair)m.beam(point(-6.441,.24*s,2.59),point(-7.4,1.615*s,2.623),.037,steel,T.metal)
  m.beam(point(-4.539,0,2.624),point(-4.931,0,3.348),.036,iron,T.metal)
  m.beam(point(-5.278,0,1.792),point(-5.497,0,1.32),.027,iron,T.metal)
}

function tailBlades(m){
  for(let i=0;i<4;i++){
    const a=.324+i*Math.PI*.5
    const blade=(r,d)=>[r*Math.cos(a)-d*Math.sin(a),r*Math.sin(a)+d*Math.cos(a),0]
    for(const [lo,hi,c] of [[.08,1.092,iron],[1.092,1.25,amber]])
      m.quad(blade(lo,-.071),blade(hi,-.071),blade(hi,.071),blade(lo,.071),c,T.metal)
  }
}

function rotor(k,shaft){
  const {m,q,point,beam,wire}=k
  shaft.pole(q(0,0),2.844,.482,.681,iron,T.metal,9,.477)
  shaft.pole(q(0,0),3.318,.72,.131,steel,T.metal,9)
  for(const h of [3.429,3.777,3.963])shaft.pole(q(0,0),h,.126,.341,iron,T.metal,10)
  for(let i=0;i<4;i++){
    const a=.788+i*Math.PI*.5,c=Math.cos(a),s=Math.sin(a)
    const pos=(r,d=0)=>[r*c-d*s,r*s+d*c,3.988-.208*(r/7.31)**2+.061*d]
    beam([0,0,4.01],pos(1.138),.094,iron,T.metal,7,.067,true)
    wire([.259*c,.256*s,3.472],pos(.778,.105),.038,steel)
    const blade=(r,d)=>point(...pos(r,d))
    for(const [a,b,shade] of [[.939,3.481,dark],[3.481,6.774,dark],[6.774,6.981,amber],[6.981,7.31,dark]]){
      m.quad(blade(a,-.16),blade(b,-.16),blade(b,.21),blade(a,.21),shade,T.metal)
      // The leading edge stays visible from the apron at eye level.
      const lip=r=>{const p=pos(r,-.16);p[2]-=.047;return point(...p)}
      m.quad(blade(a,-.16),blade(b,-.16),lip(b),lip(a),shade,T.metal)
    }
  }
}


// Stub wings sit ahead of both sliding doors. Bake the racks into the
// fuselage so a parked pair doesn't submit a mesh per launch tube.
function racks({m,box,beam},tint){
  const {pod:[front,h,width],pivot}=mountLayout({type:'kestrel'})
  m.pole([pivot[0],0],pivot[1]+.182,.178,.226,dark,T.metal,10,.261,'both')
  for(const side of pair){
    const z=side*width
    box(2.023,side*1.609,1.841,.88,1.248,.123,tint,T.enamel)
    box(2.023,side*1.607,1.827,.887,1.227,.03,steel)
    beam([1.664,side*1.157,1.233],[1.664,side*1.972,1.871],.057,iron)
    beam([front-1.81,z,h],[front-.08,z,h],.309,iron,T.metal,12,.32,'both')
    beam([front-1.822,z,h],[front-1.785,z,h],.266,dark,T.louver,10,.288,'both')
    for(const x of [front-1.589,front-.609]){
      beam([x,z,h],[x+.102,z,h],.338,tint,T.enamel,12,.338)
      box(x+.051,z+side*.339,h-.074,.128,.032,.148,steel)
    }
    beam([front-.229,z,h],[front-.161,z,h],.326,amber,T.enamel,12)
    beam([front-.083,z,h],[front-.014,z,h],.337,steel,T.metal,12,.301,'both')
    for(let i=0;i<7;i++){
      const a=i*Math.PI/3,r=i===6?0:.19
      const b=z+r*Math.sin(a),y=h+r*Math.cos(a)
      beam([front-.024,b,y],[front,b,y],.087,0x111717,T.dark,7,.078,'both')
    }
  }
}

export function kestrelMesh(paint){
  const body=new Batch(),main=new Batch(),rear=new Batch()
  const k=tools(body),medic=paint===1,tint=medic?0xd6d1b5:0x646f56
  fuselage(k,tint,medic)
  racks(k,tint)
  tail(k,tint)
  rotor(tools(main),body)
  tailBlades(rear)
  return {body:body.bake(),hullCount:body.indices.length,props:[],
    discs:[{data:main.bake(),pivot:[0,0,0]},{data:rear.bake(),pivot:[-8.342,3.48,.421]}]}
}
