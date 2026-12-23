// Only text printed in the station is local. Preserve the canonical room
// names on doors, route names from the survey and service codes on signs.
const roomNames={
  shelter:'NIGHT SHELTER',clinic:'FIRST AID',staff:'STAFF ONLY',checkpoint:'CONTROL',
  storage:'STORES',workshop:'ENGINEERING',retail:'PROVISIONS',cafe:'COFFEE',archive:'OLD BOOKING OFFICE'
}
const storySigns={
  shelter:'SHELTER   →',evacuation:'LAST TRAIN CANCELLED',checkpoint:'IDENTIFICATION',
  clinic:'TRIAGE   →',overrun:'KEEP OUT',camp:'COTS   →',barricade:'TURN BACK',
  disused:'STATION CLOSED',fire:'SMOKE BELOW',flood:'RISING WATER',
  derailment:'TRACK OBSTRUCTED',horde:'QUIET'
}
const english={
  lang:'en',exit:'EXIT',street:'STREET',hall:'HALL',tickets:'TICKETS',closed:'NO STREET ACCESS',
  noEntry:'NO ENTRY',refuge:'REFUGE',defence:'CIVIL DEFENCE',works:'WORKS',idle:'OUT OF SERVICE',
  noService:'NO SERVICE',
  rooms:roomNames,history:storySigns
}

const arabic={
  lang:'ar',toStreet:'الخروج إلى الشارع',exit:'خروج',street:'الشارع',hall:'الصالة',tickets:'تذاكر',closed:'لا مخرج إلى الشارع',
  noEntry:'ممنوع الدخول',refuge:'ملجأ',defence:'الدفاع المدني',works:'صيانة',idle:'خارج الخدمة',
  noService:'الخدمة متوقفة',
  rooms:{
    shelter:'مأوى ليلي',clinic:'إسعافات أولية',staff:'للموظفين فقط',checkpoint:'نقطة تفتيش',
    storage:'مخازن',workshop:'ورشة الصيانة',retail:'تموينات',cafe:'قهوة',archive:'شباك التذاكر القديم'
  },
  history:{
    shelter:'ملجأ   →',evacuation:'أُلغي آخر قطار',checkpoint:'أبرز هويتك',
    clinic:'فرز المصابين   →',overrun:'ممنوع الدخول',camp:'أسرّة   →',barricade:'عُد أدراجك',
    disused:'المحطة مغلقة',fire:'دخان بالأسفل',flood:'ارتفاع المياه',
    derailment:'المسار مسدود',horde:'الزم الهدوء'
  }
}

const russian={
  lang:'ru',toStreet:'ВЫХОД В ГОРОД',exit:'ВЫХОД',street:'НА УЛИЦУ',hall:'ВЕСТИБЮЛЬ',tickets:'БИЛЕТЫ',closed:'НЕТ ВЫХОДА В ГОРОД',
  noEntry:'ВХОД ЗАПРЕЩЁН',refuge:'УКРЫТИЕ',defence:'ГРАЖДАНСКАЯ ОБОРОНА',works:'СЛУЖЕБНЫЙ',idle:'НЕ В РЕЙСЕ',
  noService:'ДВИЖЕНИЯ НЕТ',
  rooms:{
    shelter:'НОЧЛЕГ',clinic:'МЕДПУНКТ',staff:'ДЛЯ ПЕРСОНАЛА',checkpoint:'КОНТРОЛЬ',
    storage:'СКЛАД',workshop:'МАСТЕРСКАЯ',retail:'ПРОДУКТЫ',cafe:'КОФЕ',archive:'СТАРАЯ КАССА'
  },
  history:{
    shelter:'УКРЫТИЕ   →',evacuation:'ПОСЛЕДНИЙ ПОЕЗД ОТМЕНЁН',checkpoint:'ПРЕДЪЯВИТЕ ДОКУМЕНТЫ',
    clinic:'СОРТИРОВКА   →',overrun:'НЕ ВХОДИТЬ',camp:'КОЙКИ   →',barricade:'НАЗАД',
    disused:'СТАНЦИЯ ЗАКРЫТА',fire:'ВНИЗУ ДЫМ',flood:'ВОДА ПРИБЫВАЕТ',
    derailment:'ПУТЬ ПЕРЕКРЫТ',horde:'ТИШЕ'
  }
}

const chinese={
  lang:'zh',toStreet:'地面出口',exit:'出口',street:'地面',hall:'站厅',tickets:'售票',closed:'无地面出口',
  noEntry:'禁止入内',refuge:'避难所',defence:'人民防空',works:'工程车',idle:'暂停载客',
  noService:'暂停运营',
  rooms:{
    shelter:'夜间收容所',clinic:'急救站',staff:'员工专用',checkpoint:'检查站',
    storage:'库房',workshop:'维修间',retail:'食品店',cafe:'咖啡',archive:'旧售票处'
  },
  history:{
    shelter:'避难所   →',evacuation:'末班车已取消',checkpoint:'请出示证件',
    clinic:'分诊处   →',overrun:'禁止入内',camp:'行军床   →',barricade:'请原路返回',
    disused:'车站关闭',fire:'下方有烟',flood:'水位上涨',derailment:'轨道受阻',horde:'保持安静'
  }
}

export const undergroundSigns={en:english,ar:arabic,ru:russian,zh:chinese}
