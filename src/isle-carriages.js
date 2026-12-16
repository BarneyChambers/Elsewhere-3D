import {Batch,T} from './mesh.js'

export const lineLivery={Monorail:0xefab24,Tram:0x168154,'Cable car':0xc44c2a,'People mover':0x1785aa,Funicular:0x992f35}
export const serviceMotion={
  Monorail:{dwell:10,acceleration:1.36,cruise:16,length:10},
  Tram:{dwell:9,acceleration:1.23,cruise:11,length:12},
  'Cable car':{dwell:8,acceleration:.82,cruise:6,length:4.4},
  'People mover':{dwell:8,acceleration:1.65,cruise:13,length:11},
  Funicular:{dwell:9,acceleration:.93,cruise:6,length:8}
}
// Local origin at the door sill. The uphill car has stepped windows and
// level floors. Only the running gear follows the grade on that incline.
export function islandCar(service){
  const m=new Batch(),c=lineLivery[service],l=serviceMotion[service].length
  const cable=service==='Cable car',tram=service==='Tram',incline=service==='Funicular',mono=service==='Monorail'
  const dark=0x314551,light=0xeeeade,glass=0x304650,iron=0x545d5c,r=l*.5
  const box=(x,y,z,w,h,d,col,t=T.enamel)=>m.box([x,z],y,w,h,d,col,t,[1,0],true)
  const bar=(a,b,r,col)=>m.beam(a,b,r,col,T.metal,6,r,true)
  const segments=incline?4:1,w=l/segments
  for(let j=0;j<segments;j++){
    const x=(j+.5)*w-r,y=incline?x*.25:0
    box(x,y-.12,0,w,.96,2.61,c)
    box(x,y+.87,0,w-.02,1.44,2.55,glass,T.glass)
    box(x,y+.81,0,w,.14,2.65,light)
    box(x,y+2.3,0,w,.25,2.71,c)
    box(x,y+2.54,0,w-.07,.13,2.56,light)
    for(const s of [-1,1]){
      const z=s*1.31
      for(let i=0;i<=Math.ceil(w/1.62);i++)box(x-w*.5+i*w/Math.ceil(w/1.62),y+.9,z,.098,1.4,.049,light)
      box(x,y+.14,z,w,.19,.06,light)
      for(const a of (w>8?[-.31,.31]:[0])){
        const q=x+a*w
        box(q,y,z,1.33,2.33,.084,dark)
        for(const d of [-1,1]){
          box(q+d*.329,y+.06,z+s*.049,.607,2.26,.036,c)
          box(q+d*.329,y+.85,z+s*.072,.506,1.35,.029,glass,T.glass)
          box(q+d*.11,y+.66,z+s*.1,.049,.33,.045,light)
        }
      }
    }
  }
  for(const sign of [-1,1]){
    const x=sign*r,y=incline?sign*.75:0
    box(x,y+.03,0,.13,.24,2.43,dark)
    box(x,y+1.91,0,.09,.39,2.11,dark)
    box(x*1.006,y+2.06,0,.09,.12,1.51,0xffbf54,T.light)
    for(const s of [-1,1]){
      box(x,y+.31,s*.88,.18,.2,.36,0xffdda7,T.light)
      box(x,y+.81,s*1.16,.16,1.56,.12,c)
    }
    if(!cable){
      const d=x*.65,base=incline?d*.25:0
      if(mono)box(d,-.99,0,1.46,.89,1.61,iron,T.metal)
      else if(!tram){
        box(d,base-.52,0,2,.43,1.32,iron,T.metal)
        for(const j of [-1,1])for(const s of [-1,1]){
          const p=d+j*.59,h=(incline?p*.25-.4:-.22)
          bar([p,h,.68*s],[p,h,.91*s],.282,iron)
        }
      }
    }
  }
  if(cable){
    box(0,2.66,0,.31,1.86,.2,iron)
    box(0,4.4,0,2.32,.28,.33,dark)
    for(const s of [-1,1])bar([s*.87,4.6,-.23],[s*.87,4.6,.23],.21,iron)
  }else{
    box(0,incline?3.46:2.64,0,incline?1.52:l*.4,.36,1.88,iron,T.louver)
    if(tram)for(const s of [-1,1]){
      bar([-2,2.68,s*.36],[-.18,3.58,s*.36],.056,dark)
      bar([-.18,3.58,s*.36],[-2,4.41,s*.36],.054,dark)
      box(-2,4.39,0,.21,.07,1.71,iron)
    }
  }
  return m.bake()
}
