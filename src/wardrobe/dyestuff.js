// Only a permanent supply ID crosses the network. The server supplies
// the colour and print, and changes a single copy of the chosen cut.
export const dyes={
  berryDye:['Blackberry purple',0x633e8d,'plum',{blackberry:2,salt:1}],
  indigoDye:['Deep indigo',0x254674,'navy',{blueberry:2,vinegar:1}],
  beetDye:['Beet crimson',0xa12c4b,'wine',{beetroot:2,salt:1}],
  roseDye:['Raspberry rose',0xe37994,'rose',{raspberry:2,vinegar:1}],
  goldDye:['Turmeric gold',0xf5be34,'gold',{turmeric:1,salt:1}],
  amberDye:['Onion amber',0xdb7227,'orange',{onion:2,vinegar:1}],
  fernDye:['Fern green',0x3d7547,'leaf',{greens:2,spinach:1}],
  sageDye:['Soft sage',0x91b486,'sage',{herbs:2,salt:1}],
  nutDye:['Walnut brown',0x71432e,'cocoa',{walnuts:1,vinegar:1}],
  sootDye:['Lamp black',0x23252e,'ink',{wood:1,oil:1}],
  seaDye:['Sea green',0x248c90,'sea',{blueberry:1,spinach:1}],
  plumDye:['Mulberry wine',0x722644,'berry',{mulberry:2,salt:1}]
}
export const transfers={
  checkPrint:['Gingham','check','sky',{cloth:1,thread:1}],
  linePrint:['Sailor stripes','stripe','navy',{cloth:1,tape:1}],
  rosePrint:['Garden roses','floral','rose',{cloth:1,herbs:1}],
  plaidPrint:['Highland plaid','tartan','wine',{linen:1,thread:1}],
  wavePrint:['Bold graphic','graphic','gold',{cloth:1,wire:1}],
  leafPrint:['Forest camouflage','woodland','pine',{cloth:1,greens:1}],
  dunePrint:['Dune camouflage','desert','wheat',{cloth:1,sand:1}],
  gridPrint:['Pixel camouflage','digital','iron',{linen:1,tape:1}]
}
export const dyeIds=Object.keys(dyes),printIds=Object.keys(transfers)
export function registerDyestuff(item,make){
  for(const [id,[name,,,cost]] of Object.entries(dyes)){
    item(id,name+' dye','Supplies',.09,'craft',{value:3,
      note:'Colour one cloth item in your pack. Keeps the current print.'})
    make(id,{...cost},2,true)
  }
  for(const [id,[name,,,cost]] of Object.entries(transfers)){
    item(id,name+' transfer','Supplies',.06,'craft',{value:3,
      note:'Print one cloth item in your pack. Keeps the base colour.'})
    make(id,{...cost},2,false,'craft',true)
  }
}
