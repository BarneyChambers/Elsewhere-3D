// Metres and seconds throughout. These dimensions are shared by placement,
// contact tests, flight, camera framing and procedural airframes.
export const fixedWing={
  lark:{name:'Lark 4',length:8.6,span:11,body:1.3,axis:1.49,wing:2.16,height:2.94,rotate:21,cruise:62,thrust:4.4,brake:6.4,roll:1.38,climb:14,prop:true},
  tern:{name:'Tern Twin',length:15.8,span:19.6,body:2,axis:2.12,wing:2.83,height:5.38,rotate:29,cruise:87,thrust:4.6,brake:6.5,roll:1.15,climb:16,prop:true},
  prism:{name:'Prism 70',length:26.4,span:24.5,body:2.82,axis:2.93,wing:2.04,height:8.7,rotate:38,cruise:108,thrust:5.2,brake:6.7,roll:.96,climb:20},
  solstice:{name:'Solstice 200',length:38.9,span:35.8,body:3.88,axis:4,wing:2.91,height:11.9,rotate:48,cruise:124,thrust:5.4,brake:6.4,roll:.78,climb:22}
}

// The origin of the helicopter is the main shaft, not the midpoint of
// the airframe. The boom projects further aft than the rotor disc.
export const airframes={
  ...fixedWing,
  kestrel:{name:'Kestrel UH-7',length:13.1,span:14.62,body:3.12,axis:1.62,wing:3.99,height:4.99,
    nose:4.18,tail:8.92,cruise:48,thrust:7.3,brake:10.4,climb:10,rotor:true,prop:true}
}

// Tail, sash and lower body. Shared geometry is keyed by frame and paint,
// never by an airport or an individual serial number.
export const liveries=[
  [0xc53427,0xffb337,0x263445],[0x085480,0x39bfd6,0xf1f4ec],
  [0x1b2b4a,0xd1a154,0x23365b],[0xf49528,0xe34034,0xe3e3de],
  [0x175445,0x8ec44e,0x468573],[0x582d62,0xdf6082,0x263452]
]
