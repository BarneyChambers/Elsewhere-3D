// Pigments shared by the toy, sign, instrument and glazed ceramic models.
export const black=0x282632,grey=0x87929a,white=0xffefcf,gold=0xe4a93b,sun=0xffda68
export const oak=0xc6894d,walnut=0x764127,bronze=0xb76b31,red=0xc83e30,rose=0xe99177
export const plum=0x793556,leaf=0x708b35,green=0x387057,teal=0x2a857e
export const sky=0x84c5d3,blue=0x316c99,navy=0x26405b
export const sides=[-1,1]

// Tapered sections, from the foot up to the rim. The given top radius
// becomes the next lower radius unless a lip or a collar overrides it.
export function turned({disc},x,z,y,r,rows,n=12){
  for(const [h,top,c,base=r] of rows){
    disc(x,y,z,base,h,c,top,n)
    y+=h
    r=top
  }
}

export function wire({rod},c,r,start,...points){
  for(const p of points){
    rod(start,p,r,c,r,6)
    start=p
  }
}

export function loop(k,x,y,z,r,c,w=4,n=12){
  const points=[]
  for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n
    points.push([x+r*Math.cos(a),y,z+r*Math.sin(a)])
  }
  wire(k,c,w,...points,points[0])
}

export function eyes({rod},x,y,z,spacing,r=5){
  for(const sign of sides){
    const u=x+spacing*sign
    rod([u,y,z-8],[u,y,z],r+3,white,r+2,8)
    rod([u,y,z],[u,y,z+2],r,black,r,8)
  }
}

export function pointer({disc,box,rod},c=white){
  disc(0,0,0,49,17,black)
  disc(0,17,0,47,6,grey)
  disc(0,23,0,41,3,c,41,16)
  for(let i=-4;i<=4;i++){
    const a=i*.57
    box(Math.sin(a)*34,26,-Math.cos(a)*34,4,3,i%2?6:11,navy,a)
  }
  rod([0,29,0],[22,29,-21],5,red,1)
  disc(0,28,0,7,7,black)
}
