// Enamel and case stencils for service passages. The three site headings
// name the works, internal department and deep store, in that order.
// Keep the survey codes, depths, door records and floor plan names intact.
const english={
  tracks:'TRACKS',rail:'RAIL ACCESS',level:'LEVEL',security:'SECURITY',stairs:'STAIRS',
  intake:'INTAKE',exhaust:'EXHAUST',back:'RETURN',restricted:'RESTRICTED',
  bunker:'BUNKER',dorm:'DORMITORY',mess:'MESS',radio:'RADIO',water:'WATER',air:'AIR',kitchen:'FIELD KITCHEN'
}

const arabic={
  tracks:'السكة',rail:'إلى السكة',level:'المستوى',security:'الأمن',stairs:'الدرج',
  intake:'سحب الهواء',exhaust:'طرد الهواء',back:'العودة',restricted:'منطقة محظورة',
  bunker:'ملجأ محصّن',dorm:'عنبر النوم',mess:'قاعة الطعام',radio:'اللاسلكي',
  water:'المياه',air:'التهوية',kitchen:'المطبخ الميداني',
  marks:{aid:'طب',supply:'مؤن',relic:'احتياطي',arsenal:'أسلحة'},
  sites:{
    bunker:['الدفاع المدني','عنابر النوم','الملجأ'],
    lab:['المسح الحيوي','العزل','مخزن التبريد'],
    power:['كهرباء الجر','لوحات التوزيع','محطة تحويل'],
    military:['قيادة الإشارة','الثكنات','مخزن الذخيرة'],
    depot:['الشحن بالقطار','استلام البضائع','المستودع الجمركي'],
    drain:['درء الفيضانات','محطة الضخ','بوابة التصريف']
  }
}

const russian={
  tracks:'К ПУТЯМ',rail:'ВЫХОД К ПУТЯМ',level:'УРОВЕНЬ',security:'ОХРАНА',stairs:'ЛЕСТНИЦА',
  intake:'ПРИТОК',exhaust:'ВЫТЯЖКА',back:'НАЗАД',restricted:'РЕЖИМНАЯ ЗОНА',
  bunker:'БУНКЕР',dorm:'СПАЛЬНЯ',mess:'СТОЛОВАЯ',radio:'РАДИОРУБКА',
  water:'ВОДА',air:'ВОЗДУХ',kitchen:'ПОЛЕВАЯ КУХНЯ',
  marks:{aid:'МЕД',supply:'ПАЙКИ',relic:'РЕЗЕРВ',arsenal:'ОРУЖИЕ'},
  sites:{
    bunker:['ГРАЖДАНСКАЯ ОБОРОНА','СПАЛЬНИ','УБЕЖИЩЕ'],
    lab:['БИОЛОГИЧЕСКИЕ ИССЛЕДОВАНИЯ','ИЗОЛЯТОР','ХОЛОДИЛЬНИК'],
    power:['ТЯГОВОЕ ЭЛЕКТРОСНАБЖЕНИЕ','РАСПРЕДУСТРОЙСТВА','ПОДСТАНЦИЯ'],
    military:['ШТАБ СВЯЗИ','КАЗАРМЫ','АРСЕНАЛ'],
    depot:['ГРУЗОВАЯ СТАНЦИЯ','ПРИЁМ ГРУЗОВ','ТАМОЖЕННЫЙ СКЛАД'],
    drain:['ЗАЩИТА ОТ ЗАТОПЛЕНИЯ','НАСОСНАЯ','ШЛЮЗ']
  }
}

const chinese={
  tracks:'轨道',rail:'通往轨道',level:'层号',security:'警卫',stairs:'楼梯',
  intake:'进风',exhaust:'排风',back:'返回',restricted:'禁区',
  bunker:'地下掩体',dorm:'宿舍',mess:'食堂',radio:'电台',water:'供水',air:'通风',kitchen:'野战厨房',
  marks:{aid:'急救',supply:'物资',relic:'储备',arsenal:'武器'},
  sites:{
    bunker:['人民防空','宿舍区','避难所'],
    lab:['生物调查','隔离区','冷库'],
    power:['牵引供电','配电室','变电所'],
    military:['通信指挥部','营房','军械库'],
    depot:['铁路货运','收货区','保税仓库'],
    drain:['防汛','泵房','防洪闸']
  }
}

export const serviceSigns={ar:arabic,ru:russian,zh:chinese,en:english}
