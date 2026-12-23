// Keys are the existing lettered cards and equipment legends. The room,
// its fittings and the fallback stroke alphabet keep their original IDs.
const words={
  CAFE:['КАФЕ','咖啡馆','مقهى'],
  MENU:['МЕНЮ','菜单','القائمة'],
  ALES:['ПИВО','啤酒','جعة'],
  BAKERY:['ПЕКАРНЯ','面包房','مخبز'],
  BOOKS:['КНИГИ','图书','كتب'],
  READ:['ЧИТАЙ','阅读','اقرأ'],
  AID:['МЕДПУНКТ','急救','إسعاف'],
  SALON:['САЛОН','美发','صالون'],
  TOOLS:['ИНСТРУМЕНТЫ','工具','أدوات'],
  TYRES:['ШИНЫ','轮胎','إطارات'],
  CLOTH:['ТКАНИ','布料','أقمشة'],
  BANK:['БАНК','银行','مصرف'],
  CASH:['КАССА','收银','الصندوق'],
  POST:['ПОЧТА','邮政','البريد'],

  EARTH:['ЗЕМЛЯ','地球','الأرض'],
  ORBIT:['ОРБИТА','轨道','مدار'],
  ORBITS:['ОРБИТЫ','轨道','مدارات'],
  SUN:['СОЛНЦЕ','太阳','الشمس'],
  MOON:['ЛУНА','月球','القمر'],
  LOAM:['ГРУНТ','园土','تربة'],
  SEEDS:['СЕМЕНА','种子','بذور'],
  NURSE:['МЕДСЕСТРА','护士','ممرضة'],
  NURSES:['ПОСТ МЕДСЕСТРЫ','护士站','التمريض'],
  DESK:['СТОЙКА','服务台','الاستقبال'],
  CARE:['УХОД','护理','رعاية'],
  EMERGENCY:['ПРИЁМНЫЙ ПОКОЙ','急诊','الطوارئ'],

  LEVEL:['ЭТАЖ','楼层','الطابق'],
  UP:['ВВЕРХ','上楼','صعود'],
  MEET:['СБОР','集合','اجتماع'],
  FOUND:['НАЙДЕНО','招领','معثورات'],
  HELP:['ПОМОЩЬ','求助','مساعدة'],
  LOST:['УТЕРЯНО','寻物','مفقودات'],
  WATER:['ВОДА','供水','مياه'],
  LIFT:['ЛИФТ','电梯','مصعد'],
  RENT:['СДАЮ','出租','للإيجار'],
  SALE:['ПРОДАМ','出售','للبيع'],
  GIG:['КОНЦЕРТ','演出','حفلة'],
  JAZZ:['ДЖАЗ','爵士乐','جاز'],
  LIVE:['ВЖИВУЮ','现场演出','عرض حي'],
  '7PM':['19:00','晚7点','٧ مساءً'],
  '8PM':['20:00','晚8点','٨ مساءً'],
  '9PM':['21:00','晚9点','٩ مساءً']
}
// Six possible treatment stations, each with two numbered beds.
for(let n=1;n<=12;n++){
  const number=String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d])
  words['BAY'+n]=['КОЙКА '+n,n+'号床','سرير '+number]
}

// The first real caption in a script appends all its cards together.
// Letter codes, mailbox numbers and unrecognised strings use strokes.
export function interiorWords(atlas,lang,available){
  const index={ru:0,zh:1,ar:2}[lang]
  const width=[.48,.74,.39][index]
  let cells,required
  return key=>{
    if(!Object.hasOwn(words,key))return
    if(!cells){
      cells=new Map()
      for(const [id,line] of Object.entries(words)){
        const text=line[index],aspect=Math.max(2,.59+width*text.length)
        const paint=id==='EMERGENCY'?0x963325:0x23383a
        cells.set(id,atlas.place(text,paint,aspect,{ink:0xffedcb,rtl:lang==='ar'}))
      }
      required=atlas.entries.length
    }
    if(available(required))return cells.get(key)
  }
}
