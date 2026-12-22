// Fixed street approaches checked against the same streamed buildings.
// Open a fresh Explore game. Visits never relocate an existing survivor.
const routes=[
  ['bell-gable','Halcyon',58552.62779,53114.24867,3.0877,-0.203,'p1/4/3/b1g7532l~aabaa/main'],
  ['stave','Halcyon',2890.51557,78502.87228,-2.4914,-0.207,'p1/0/5/b1lzqmo5~baaa/main'],
  ['parish','Halcyon',11620.55432,34829.26056,0.0552,-0.259,'p1/1/2/b1bw6vff~abbaa/main'],
  ['basilica','Halcyon',1184.21857,90906.51501,2.2023,-0.288,'p1/0/6/b1u3dvgr~aba/main'],
  ['onion','Halcyon',887.18741,89698.03328,1.7959,-0.292,'p1/0/6/b1xq028y~aaaab/main'],
  ['folded','Halcyon',32088.08426,-35.67762,2.7683,-0.305,'p1/2/0/b1c08i85~aaa/main'],
  ['friday','Salt-1XQQGTC',-107963.13976,-6644112.02806,1.9585,-0.31,'p1/-7/-423/b1g3qt64~bbaaa/main'],
  ['square-minaret','Salt-1XQQGTC',-120060.75705,-6637682.92958,0.7607,-0.269,'p0/-2/-124/b1btyadx~abaab/main'],
  ['pagoda','Elsewhere',18626.68406,13226.56333,1.1621,-0.271,'p1/1/1/b18z8quh~aaba/main'],
  ['carved-temple','Salt-1XQQGTC',13669909.51912,1506017.18728,-2.3062,-0.296,'p1/871/96/b1106sm3~ababaa/main'],
  ['observatory','Salt-1XQQGTC',-706.23387,-749.7714,0.5239,-0.14,'p0/0/0/ward/2m~baaba/main'],
  ['ateliers','Salt-1XQQGTC',372236.58606,1155647.82986,-1.3284,-0.14,'p0/7/22/be8rq7d~bbbbabab/main'],
  ['conservatoire','Salt-1XQQGTC',568.38982,481.39821,1.3079,-0.1618,'p0/0/0/ward/39~ab/main'],
  ['botanical','Salt-1XQQGTC',-121363.69067,-6638739.41578,2.8813,-0.14,'p0/-2/-124/b13v34ql~bbbb/main'],
  ['emergency','Halcyon',2168.15395,113906.16869,-0.5638,-0.1915,'p1/0/7/b13hq1pz~bbab/main'],
  ['children','Halcyon',47504.52704,68417.83063,0.3188,-0.1774,'p1/3/4/b1wdg5vd~abbaa/main'],
  ['practice','Halcyon',-96.01877,178.22258,2.1491,-0.3495,'p0/0/0/ward/2l~abaabba/lot1-2'],
  ['dental','Halcyon',128.02613,440.19175,0.7266,-0.3489,'p0/0/0/ward/2l~aabaaa/lot5-2'],
  ['optician','Halcyon',500.55332,-614.50709,-0.3047,-0.2782,'p0/0/0/ward/3a~abb/lot3-11'],
  ['chemist','Salt-1XQQGTC',-621.04517,-668.35731,-2.1141,-0.3806,'p0/0/0/ward/2l~bbaab/lot6-9'],
  ['reading','Halcyon',1467.50512,127.19182,-0.5109,-0.323,'p0/0/0/ward/40~abbbbaaab/lot3-0'],
  ['cinema','Halcyon',620.85863,948.73201,0.1037,-0.323,'p0/0/0/ward/49~bbaaab/lot2-1'],
  ['courthouse','Halcyon',1931.76763,242.08171,1.7508,-0.323,'p0/0/0/ward/40~baaaabab/lot5-2'],
  ['planetarium','Halcyon',736.24403,-360.5014,-0.4357,-0.323,'p0/0/0/ward/3a~aaba/lot4-1'],
  ['aquarium','Halcyon',-41.42586,2030.2105,-0.7791,-0.323,'p0/0/0/ward/2m~babbbbaa/lot6-2'],
  ['studio','Salt-1XQQGTC',-327.63775,1059.45331,-2.0052,-0.323,'p0/0/0/ward/35~bbbaaaaab/lot3-0'],
  ['art-house','Survey-ae7c4dfd',-765.41397,-1514.18541,2.3201,-0.2364,'p0/0/0/ward/4n~ababbbab/lot3-9'],
  ['pottery','Hollow-18PWFT0',1719.56066,-812.20916,1.4713,-0.323,'p0/0/0/ward/ll~bbaaaab/lot3-1'],
  ['bath','barney',-1098.93967,-134.48558,1.2979,-0.323,'p0/0/0/ward/56~babbbbb/lot4-1'],
  ['theatre','Elsewhere 3D',-635.29773,579.27499,-0.5233,-0.323,'p0/0/0/ward/1z~bababa/lot2-1']
]

export const buildingVisits=new Map(routes.map(([id,seed,x,z,yaw,pitch,parcel])=>
  ['building-'+id,{seed,point:[x,z],yaw,pitch,parcel}]))

export function enterBuildingVisit(g,key){
  const visit=buildingVisits.get(key)
  if(!visit)return false
  if(g.mode!=='explore'||g.benchmark)throw Error('Expected an Explore visit')
  const p=visit.point.slice(),y=g.space.height(p)
  if(!g.space.get(p)||g.space.solid(p,y,.33))throw Error('Street approach obstructed · '+key)
  g.p=p;g.y=y;g.room=null;g.walkView=true
  g.yaw=g.camYaw=g.skyYaw=visit.yaw;g.pitch=visit.pitch
  g.updateContext()
  return true
}
