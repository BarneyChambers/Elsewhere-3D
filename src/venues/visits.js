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
  ['carved-temple','Salt-1XQQGTC',13669909.51912,1506017.18728,-2.3062,-0.296,'p1/871/96/b1106sm3~ababaa/main']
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
