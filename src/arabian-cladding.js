// The glass below the roof is the mapped curtain wall. These finishes
// belong to the exposed frame, service core and glazed observation rooms.
const pearl={trim:0xfff2db,edge:0x56888e,ink:0x173a4d,glass:0x278f97,lamp:0x8aeee9}
const zinc={trim:0xd2e1ec,edge:0x6f8297,ink:0x263450,glass:0x356290,lamp:0xc4e9ff}
const brass={trim:0xffd589,edge:0xb56c38,ink:0x513126,glass:0x38656a,lamp:0xffa446}
const lime={trim:0xffeaca,edge:0xc17a59,ink:0x632e21,glass:0x467482,lamp:0xffc88d}
const copper={trim:0xffd4ba,edge:0xb75c39,ink:0x372a2f,glass:0x1d776e,lamp:0xff9154}
const basalt={trim:0xd0c8b2,edge:0x677280,ink:0x202637,glass:0x345871,lamp:0xffd88d}

export function towerFinish(a){
  const city=a.city||{}
  const accent=((a.block>>>10)+(a.seed>>>14))%4===0
  if(city.port)return accent?copper:city.hot?pearl:zinc
  if(city.humid)return accent?pearl:copper
  if(city.frozen||city.mountain)return accent?basalt:zinc
  if(city.arid)return accent?brass:lime
  if(city.hot)return accent?lime:brass
  return accent?zinc:basalt
}

// Let the tallest towers carry the open frames. A harbour has more wind
// screens and raked blades. Shorter neighbours step back to a plant room.
const landmarks=['fork','sail','terrace','lattice','portal']
const plants=['dome','terrace','dome','slope','terrace','fork','slope']
export function towerForm(a,levels){
  const city=a.city||{}
  const phase=a.seed>>>17
  if(levels<30){
    const form=plants[(phase+(a.block>>>8))%plants.length]
    return form==='slope'&&[0,3].includes(a.variant)?'sail':form
  }
  const local=city.port&&!city.hot?2:city.humid?1:city.arid?4:0
  const index=(34-levels+phase%3+local)%landmarks.length
  return landmarks[(index+landmarks.length)%landmarks.length]
}
