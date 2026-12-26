import {Form,ring,signed} from '../infected-form.js'
import {tint} from './tailor.js'

const hip='Hips',dark=0x39332d,brass=0xb68b54,edge=0xd5b888

// Work in the plane of the belt. The tongue, keepers and punch holes
// follow its curvature. The buckle rides on the same two waist joints.
export function toolBelt(b,c){
  const leather=tint(c,.74),lip=tint(c,1.06)
  const at=(a,y,z=0)=>{
    const h=(y-974)/46
    return [(178-6*h)*signed(Math.sin(a),.95),y,(130+Math.min(h,1-h)*2)*signed(Math.cos(a),.95)+z]
  }
  const tab=(angles,rows)=>{
    let prev
    for(const [y,z,col] of rows){
      const row=angles.map(a=>{
        const i=b.add(hip,col,...at(a,y,z))
        b.normals[i].set(.74*Math.sin(a),y<978?-.28:y>1014?.28:0,Math.cos(a)).normalize()
        return i
      })
      if(prev)b.join(prev,row,true)
      prev=row
    }
  }
  const flap=[-.174,-.105,0,.14,.22,.3,.405,.433]
  tab(flap,[[978,1,dark],[981,6,lip],[989,7,leather],[1009,7,leather],[1015,6,lip],[1018,1,dark]])
  for(const a of [.345,-.362,2.39,3.14,3.88]){
    const q=Math.sign(Math.cos(a)),z=q*(a===.345?14:8)
    tab([a-.063,a-.046,a+.046,a+.063],[
      [970,0,dark],[977,z,tint(c,.62)],[992,z*1.14,lip],[1014,z,leather],[1021,0,dark]
    ])
  }
  b.tube(hip,brass,[
    [-30,999,139],[-30,977,139],[-24,974,141],[24,974,141],[30,979,139],
    [30,1015,139],[24,1020,141],[-24,1020,141],[-30,1015,139],[-30,998,139]
  ],4.8,6)
  b.tube(hip,edge,[[-32,997,141],[1,997,147],[11,997,138]],3.1,5)
  b.tube(hip,dark,[[0,978,141],[0,1017,141]],4.8,5)
  for(const a of [-.25,-.46,-.6])b.tube(hip,dark,[at(a,997,1),at(a,997,3)],3.75,6)
}

export function pouchTrim(b,c,at){
  // Turned leather lip, loop and aged brass. This is stitched before
  // the pouch acquires its shared falloff from the waist to the thigh.
  const seam=tint(c,.56),thread=tint(c,1.16)
  const line=(points,r,col)=>b.tube(hip,col,points.map(p=>at(...p)),r,4)
  line([[-37,979,18],[-22,983,28],[11,983,29],[34,978,22]],4,seam)
  line([[-43,928,39],[-43,904,40],[-34,893,44],[28,893,44],[41,901,41],[43,928,39]],2,thread)
  line([[-37,937,42],[-5,937,48],[34,937,42]],2.7,seam)
  line([[8,941,45],[8,963,37],[8,982,31],[8,1002,26]],8,thread)
  line([[8,956,43],[8,956,47]],4.7,brass)
}

// One local socket per tool. Even a long, tapered handle mustn't flex
// when the leg swings or the torso bends across the belt.
export function tool(b,s,mount){
  const {origin,right,up,out,weights}=mount
  const metal=0x737878,rubber=0x303338,wood=0x895432,wear=0xa5a69d,amber=0xc25925
  const part=(along,stations,power=.88,n=8)=>{
    const rows=stations.map(([d,w,h,c,off=0])=>ring(n,(a,z)=>{
      const u=signed(a,power)*w,v=signed(z,power)*h
      const pos=origin.clone().addScaledVector(right,along?d:u)
        .addScaledVector(up,along?145+u:d).addScaledVector(out,v+off)
      const id=b.pin(pos,weights,0,1,b.flex,b.offset)
      b.paint(c,.91+.09*z+.06*a)
      if(c===metal||c===wear)b.metal(id,.42)
      return id
    }))
    Form.prototype.loft.call(b,rows)
  }
  if(s>0){
    part(false,[[0,6,6,metal],[53,6,6,wear],[59,9,9,metal],[63,12,12,rubber],
      [68,16,16,amber],[74,16,16,amber],[80,13,13,rubber],[87,14,14,rubber],
      [98,17,16,amber],[132,17,16,amber],[139,18,17,rubber],[146,17,17,rubber],
      [149,17,17,amber],[154,15,14,amber],[157,11,11,rubber]])
    for(const q of [-1,1])b.tube(hip,rubber,[[q*12,95,8],[q*15,105,8],[q*15,132,8]],2.4,4,mount)
    return
  }
  // Ash handle, forged cheeks, peen and two separate claw tips.
  part(false,[[0,13,10,dark],[42,14,10,wood],[75,12,9,wood],[106,11,9,wood],
    [122,14,11,wood],[144,14,11,dark],[161,11,8,wood],[164,10,8,dark]],.74)
  part(true,[[-56,15,15,wear],[-54,18,18,metal],[-44,18,18,metal],[-40,12,12,dark],
    [-33,11,11,metal],[-25,13,13,metal],[-18,18,16,wear],[12,18,16,metal],[27,13,14,dark]],.68)
  for(const q of [-1,1]){
    // The taper follows the curved claw without bending the shaft.
    const rows=[[16,148,9,7],[36,148,8,7],[52,142,6,5],[64,132,4,4],[69,125,1.6,4]]
      .map(([x,y,w,h],k)=>ring(6,(a,z)=>{
        const pos=origin.clone().addScaledVector(right,x).addScaledVector(up,y+w*a)
          .addScaledVector(out,q*(7+.36*k)+h*z)
        const id=b.pin(pos,weights,0,1,b.flex,b.offset)
        b.paint(k===4?wear:metal,.74+.22*a)
        b.metal(id,.42)
        return id
      }))
    Form.prototype.loft.call(b,rows)
  }
}
