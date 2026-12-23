import {T} from '../mesh.js'

// Share the edible model between the hand and ripe plants. The field
// renderer supplies several different scales and offsets along the rows.
const top=0x578539,leaf=0x447324,bark=0x936d44,ivory=0xf4e4b8
const rows={
  beetroot:[0x694441,0x87203b],radish:[0x729950,0xd63447],parsnip:[0x647e48,0xf0d79b],
  leek:[0x357957,0xc9dc99],cabbage:[0x754462,0x8a3969],spinach:[0x397132,0x548849],
  cauliflower:[0x72924d,0xf7eac2],broccoli:[0x315934,0x47783a],cucumber:[0x4b6d26,0x3c7a35],
  aubergine:[0x567445,0x522e5e],courgette:[0x629438,0x689439],pepper:[0x56853e,0xd3381f],
  chilli:[0x63812b,0xe02d1b],pumpkin:[0x3f8138,0xea7925],runner:[0x629149,0x7bb449],
  strawberry:[0x39723b,0xd73327]
}
const vines=new Set(['runner','aubergine','cucumber','pepper','chilli'])
const roots=new Set(['radish','beetroot','parsnip','leek'])
export function cropModel(m,id,p=[0,0],y=0,scale=1){
  if(!Object.hasOwn(rows,id))return false
  const [leaves,colour]=rows[id]
  const at=(x,z)=>[p[0]+x*scale,p[1]+z*scale]
  const form=(x,h,z,r,d,b,c=colour,n=7)=>m.pole(at(x,z),y+h*scale,d*scale,r*scale,c,T.solid,n,b*scale)
  const pod=(x,h,z,r,d,c=colour)=>{
    form(x,h,z,r*.51,d*.42,r,c)
    form(x,h+d*.42,z,r,d*.58,r*.47,c)
  }
  const stem=(x,h,z,a,b,c,r,tint=leaves,end=r)=>m.beam(
    [p[0]+x*scale,y+h*scale,p[1]+z*scale],
    [p[0]+a*scale,y+b*scale,p[1]+c*scale],r*scale,tint,T.solid,5,end*scale,true)
  const crown=h=>{
    for(let i=-1;i<=1;i++)stem(0,h,0,.033*i,h+.045-Math.abs(i)*.016,i*i*.019,.006,i?leaves:top,.014)
  }
  switch(id){
    case 'beetroot':
    case 'radish':
    case 'parsnip':{
      const width=id==='radish'?.036:id==='beetroot'?.054:.032
      const point=id==='parsnip'?-.106:-.074
      form(0,point,0,.004,.016-point,width,id==='radish'?ivory:colour)
      form(0,.016,0,width,.029,width*.54)
      crown(.04)
      break
    }
    case 'leek':
    case 'spinach':
      for(let i=-1;i<=1;i++){
        const k=id==='leek'?.015:.032
        stem(i*.005,-.084,0,i*k,.036,i*.008,.008,id==='leek'?ivory:top,.013)
        stem(i*k,.036,i*.008,i*k*1.56,.102-Math.abs(i)*.012,-.01,.014,i?leaves:colour,id==='leek'?.009:.023)
      }
      break
    case 'broccoli':
    case 'cauliflower':
    case 'cabbage':
      form(0,-.053,0,.021,.052,.039,id==='broccoli'?0x739f59:leaves)
      pod(0,-.012,0,.051,.093)
      for(let k=0;k<5;k++){
        const a=k*Math.PI*.4,x=Math.cos(a)*.041,z=Math.sin(a)*.041
        if(id==='cabbage')stem(x,-.03,z,x*1.13,.041,z*1.13,.021,k%2?0x9d5b88:leaves,.026)
        else if(id==='broccoli'){
          stem(0,-.029,0,x,.029,z,.009,0x739f59)
          pod(x,.019,z,.022,.052,k%2?colour:0x618b3d)
        }else pod(x,.002,z,.025,.055,k%2?colour:0xeee0ae)
      }
      break
    case 'cucumber':
    case 'courgette':
      form(0,-.091,0,.016,.024,.033)
      form(0,-.067,0,.033,.136,id==='cucumber'?.033:.021)
      form(0,.069,0,id==='cucumber'?.033:.021,.018,.012)
      form(0,.087,0,.012,.015,.009,top)
      for(const s of [-1,1])stem(.016*s,-.069,.027,.016*s,.063,id==='cucumber'?.027:.014,.003,0x96b146)
      break
    case 'aubergine':
      pod(0,-.074,0,.052,.11)
      form(0,.017,0,.033,.044,.022)
      form(0,.051,0,.034,.024,.015,leaf)
      stem(0,.072,0,.012,.094,0,.008,top)
      break
    case 'pepper':
    case 'pumpkin':
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3,d=id==='pumpkin'?.039:.025
        pod(Math.cos(a)*d,-.057,Math.sin(a)*d,id==='pumpkin'?.037:.025,.115)
      }
      form(0,-.041,0,.033,.102,.018)
      stem(0,.059,0,.014,.082,0,.009,id==='pumpkin'?bark:leaf)
      break
    case 'chilli':
      stem(-.029,-.081,0,0,-.024,0,.002,colour,.018)
      stem(0,-.024,0,.005,.042,0,.018,colour,.024)
      form(.005,.042,0,.026,.016,.009,leaf)
      stem(.005,.057,0,.015,.079,0,.006,top)
      break
    case 'runner':
      for(const k of [-1,0,1]){
        const x=k*.023
        stem(x,-.086,0,x,.06,0,.006,colour,.013)
        for(let j=0;j<3;j++)pod(x,.032-j*.038,.004,.012,.03,k?colour:0x95b14d)
        stem(x,.05,0,x*.5,.083,0,.006,leaf)
      }
      break
    case 'strawberry':
      for(const s of [-1,1]){
        const x=s*.029
        form(x,-.049,0,.006,.066,.034)
        form(x,.017,0,.034,.017,.017)
        form(x,.034,0,.028,.018,.006,leaf,5)
        for(const dx of [-.011,.011])form(x+dx,.004,.026,.003,.006,.001,0xffcb78,4)
      }
      break
  }
  return true
}

export function plantedCrop(m,id,p,ripe,side,j){
  if(!Object.hasOwn(rows,id))return false
  const [leaves]=rows[id],climbing=vines.has(id)
  const slender=roots.has(id)||id==='spinach'
  const height=(ripe?(climbing?.69:slender?.46:.32):.21)+side*j*.035
  const width=climbing?.42:slender?.28:.48
  const texture=slender?T.weeds:T.leaf
  m.panel(p,[.8,.6*side],.14,width,height,leaves,texture)
  m.panel(p,[-.6*side,.8],.14,width,height*.91,leaves,texture)
  if(climbing){
    m.pole(p,.14,.78,.014,bark,T.wood,5)
    m.beam([p[0]-.083,.17,p[1]],[p[0],ripe?.8:.33,p[1]+.016],.008,leaf,T.solid,5)
  }
  if(ripe){
    if(climbing){
      for(const k of [-1,1])cropModel(m,id,[p[0]+k*.092,p[1]+side*.047],.57+k*.119,1.4)
    }else if(roots.has(id))cropModel(m,id,p,.193,1.64)
    else if(id==='spinach')cropModel(m,id,p,.343,2.5)
    else if(id==='strawberry')cropModel(m,id,[p[0]+.103,p[1]+side*.097],.256,1.36)
    else cropModel(m,id,[p[0]+.052,p[1]+side*.037],.32,2.16)
  }
  return true
}
