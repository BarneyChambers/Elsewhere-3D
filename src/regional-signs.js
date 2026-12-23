import {at,clamp,scale} from './geo.js'
import {T} from './mesh.js'

// The address and business sign are still the ones attached to the door.
// A second, short board advertises what is sold inside. Use grapheme-safe
// horizontal type for joined scripts and stacked glyphs in lantern streets.
const categories=['shop','cafe','restaurant','pharmacy','books','clothes','electronics','art','greengrocer','bicycle','post_office','bank','station','car_repair','hotel','bakery']
const lettering={
  zh:'百货商店|咖啡茶座|风味餐厅|大药房|书店|服装店|电器行|照相馆|水果店|自行车行|邮政局|银行|旅行社|汽车修理|大酒店|面包店',
  ja:'商店街|喫茶店|食堂|くすり|書店|洋服店|電器店|写真館|青果店|自転車店|郵便局|銀行|旅行社|自動車修理|ホテル|パン屋',
  hi:'बाज़ार|चाय घर|भोजनालय|दवाइयाँ|किताबें|कपड़ा घर|बिजली का सामान|फ़ोटो स्टूडियो|फल भंडार|साइकिल|डाक घर|बैंक|यात्रा|गैराज|होटल|बेकरी',
  bn:'বাজার|চা ঘর|খাবার ঘর|ওষুধ|বইঘর|পোশাক|বেতার|ছবি ঘর|ফল ভাণ্ডার|সাইকেল|ডাকঘর|ব্যাংক|ভ্রমণ|গ্যারেজ|হোটেল|বেকারি',
  ur:'بازار|چائے خانہ|کھانا|دوا خانہ|کتابیں|کپڑے|ریڈیو|تصویر|پھل|سائیکل|ڈاک خانہ|بینک|سفر|گیراج|ہوٹل|بیکری',
  ar:'السوق|مقهى|مطعم|صيدلية|كتب|ملابس|إلكترونيات|تصوير|فواكه|دراجات|بريد|مصرف|سفر|سيارات|فندق|مخبز',
  ru:'МАГАЗИН|КАФЕ|СТОЛОВАЯ|АПТЕКА|КНИГИ|ОДЕЖДА|РАДИО|ФОТО|ФРУКТЫ|ВЕЛО|ПОЧТА|БАНК|ТУРЫ|ГАРАЖ|ОТЕЛЬ|ХЛЕБ',
  pt:'LOJA|CAFÉ|RESTAURANTE|FARMÁCIA|LIVRARIA|ROUPA|RÁDIO|FOTO|FRUTARIA|BICICLETAS|CORREIOS|BANCO|VIAGENS|OFICINA|HOTEL|PADARIA',
  es:'TIENDA|CAFÉ|RESTAURANTE|FARMACIA|LIBRERÍA|ROPA|RADIO|FOTO|FRUTA|BICICLETAS|CORREOS|BANCO|VIAJES|TALLER|HOTEL|PAN',
  it:'NEGOZIO|CAFFÈ|TRATTORIA|FARMACIA|LIBRERIA|MODA|RADIO|FOTO|FRUTTA|BICICLETTE|POSTE|BANCA|VIAGGI|OFFICINA|ALBERGO|PANE',
  fr:'MARCHÉ|CAFÉ|BISTROT|PHARMACIE|LIBRAIRIE|MODE|RADIO|PHOTO|FRUITS|VÉLOS|POSTE|BANQUE|VOYAGES|GARAGE|HÔTEL|BOULANGERIE',
  de:'MARKT|CAFÉ|GASTHAUS|APOTHEKE|BÜCHER|MODE|RADIO|FOTO|OBST|FAHRRÄDER|POST|BANK|REISEN|WERKSTATT|HOTEL|BÄCKEREI',
  sv:'BUTIK|KAFÉ|MAT|APOTEK|BÖCKER|KLÄDER|RADIO|FOTO|FRUKT|CYKLAR|POST|BANK|RESOR|VERKSTAD|HOTELL|BAGERI',
  id:'PASAR|KOPI|WARUNG|APOTEK|BUKU|PAKAIAN|RADIO|FOTO|BUAH|SEPEDA|POS|BANK|WISATA|BENGKEL|HOTEL|ROTI',
  tr:'ÇARŞI|KAHVE|LOKANTA|ECZANE|KİTAP|GİYİM|RADYO|FOTOĞRAF|MEYVE|BİSİKLET|POSTA|BANKA|SEYAHAT|SERVİS|OTEL|FIRIN',
  en:'STORE|CAFÉ|DINER|CHEMIST|BOOKS|CLOTHING|RADIO|PHOTO|FRUIT|CYCLES|POST|BANK|TRAVEL|GARAGE|HOTEL|BAKERY'
}
const words=Object.fromEntries(Object.entries(lettering).map(([lang,types])=>[lang,types.split('|')]))
const aliases={doctors:'pharmacy',dentist:'pharmacy',fast_food:'restaurant',bar:'cafe',pub:'cafe',
  shoes:'clothes',camera:'art',food:'greengrocer',computer:'electronics',travel_agency:'station'}
// The map has many trades with no close match in the short category
// list. Keep them legible on the vertical blades and smaller side boards.
const trades={
  florist:'鲜花店',beauty:'美容院',optician:'眼镜店',convenience:'便利店',butcher:'鲜肉店',shoes:'鞋店',
  hairdresser:'理发店',jewelry:'珠宝店',deli:'熟食店',gift:'礼品店',supermarket:'超市',laundry:'洗衣店',
  pub:'小酒馆',bar:'酒吧',doctors:'诊所',dentist:'口腔诊所',fast_food:'快餐店',ice_cream:'冰淇淋店'
}
const arabicTrades={
  retail:'متجر',commercial:'سوق',florist:'زهور',beauty:'صالون تجميل',optician:'نظارات',convenience:'بقالة',
  butcher:'ملحمة',shoes:'أحذية',hairdresser:'حلاقة',jewelry:'مجوهرات',deli:'مأكولات',gift:'هدايا',supermarket:'سوبر ماركت',
  laundry:'مغسلة',doctors:'عيادة',dentist:'طبيب أسنان',fast_food:'وجبات سريعة',ice_cream:'مثلجات',hardware:'عدد وأدوات'
}
const civic={
  zh:{police:'派出所',fire_station:'消防站',office:'写字楼'},
  ru:{police:'ПОЛИЦИЯ',fire_station:'ПОЖАРНАЯ ЧАСТЬ',office:'ОФИСЫ'},
  ar:{police:'مركز الشرطة',fire_station:'مركز الإطفاء',office:'مكاتب'}
}
const department=['日用百货','商贸中心','百货商店','生活超市','便民商店','百货批发']
export function storeType(lang,type,seed=0){
  if(civic[lang]?.[type])return civic[lang][type]
  if(lang==='ar'&&arabicTrades[type])return arabicTrades[type]
  if(lang==='zh'){
    if(trades[type])return trades[type]
    if(type==='retail'||type==='commercial')return department[(seed>>>6)%department.length]
  }
  const index=categories.indexOf(aliases[type]||type)
  return (words[lang]||words.en)[Math.max(0,index)]
}

const neon=[[0xb9222e,0xff713a],[0x17596b,0x46f8eb],[0x153662,0x36bcff],[0x821144,0xff539c],
  [0x973a16,0xffc052],[0x461d76,0xe382ff],[0x12483a,0xa1fc62]]
// The eight recurring chains keep their directory names as a subheading.
// Only synthetic tenants get a second trade name. An authored shop keeps
// the spelling used on the atlas and at the entrance.
const branches=Object.fromEntries(Object.entries({
  ar:'سيارات الشعاع|طيران النورس|دراجات المذنب|مقهى النحاس|استوديو الزرزور|شحن الشمال|فواكه الفجر|راديو البومة',
  bn:'সানরে মোটরস|পেট্রেল বিমান ভ্রমণ|ধূমকেতু সাইকেল|তামার কেটলি|শালিক ফটো|উত্তর পরিবহন|ভোরের ফল|পেঁচা রেডিও',
  de:'Sonnenstrahl Motoren|Sturmvogel Rundflüge|Komet Fahrräder|Zum Kupferkessel|Foto Star|Nordlinie Spedition|Morgenrot Obst|Nachteule Radio',
  es:'Motor del Sol|Vuelos Petrel|Ciclos Cometa|La Tetera de Cobre|Foto Estornino|Cargas del Norte|Frutas del Alba|Radio Búho',
  fr:'Garage du Soleil|Vols Pétrel|Cycles Comète|La Bouilloire de Cuivre|Photo Étourneau|Fret du Nord|Fruits de l’Aube|Radio Hibou',
  hi:'किरण मोटर्स|पेट्रेल हवाई सैर|धूमकेतु साइकिल|ताँबे की केतली|मैना फोटो स्टूडियो|उत्तर माल सेवा|सवेरा फल भंडार|निशाचर रेडियो',
  id:'Bengkel Sinar|Wisata Udara Petrel|Sepeda Komet|Kedai Teko Tembaga|Foto Jalak|Kargo Utara|Buah Fajar|Radio Burung Hantu',
  it:'Officina Raggio di Sole|Voli Petrello|Cicli Cometa|Il Bollitore di Rame|Foto Storno|Trasporti del Nord|Frutta dell’Alba|Radio Gufo',
  ja:'ひかり自動車|海燕遊覧飛行|彗星自転車|喫茶 銅のやかん|むくどり写真館|北線運送|あけぼの青果|ふくろう無線',
  pt:'Oficina Raio de Sol|Voos Petrel|Bicicletas Cometa|Café Chaleira de Cobre|Foto Estorninho|Cargas do Norte|Frutas da Aurora|Rádio Coruja',
  ru:'Автосервис Луч|Полёты Буревестник|Веломастерская Комета|Медный чайник|Фото Скворец|Северные перевозки|Фрукты Рассвет|Радио Сова',
  sv:'Solstrålens Bilverkstad|Stormfågelns Flygturer|Kometcyklar|Kopparkitteln|Starens Foto|Nordfrakt|Gryningens Frukt|Nattugglans Radio',
  tr:'Güneş Oto|Fırtına Kuşu Uçuşları|Kuyruklu Yıldız Bisiklet|Bakır Çaydanlık|Sığırcık Fotoğraf|Kuzey Nakliyat|Şafak Manavı|Baykuş Radyo',
  ur:'کرن موٹرز|پیٹرل فضائی سیر|دمدار تارا سائیکل|تانبے کی کیتلی|مینا فوٹو|شمالی باربرداری|سحر فروٹ|الو ریڈیو',
  zh:'旭日汽车|海燕空中游览|彗星自行车|铜壶茶座|八哥照相馆|北线货运|晨光果品|夜猫电器'
}).map(([k,v])=>[k,v.split('|')]))

export function branchName(lang,index){
  return branches[lang]?.[index]
}
export function localTenant(a,shop){
  return shop&&branchName(a?.city.lang,shop.index)
}
export function fascia(a,shop){
  const local=localTenant(a,shop)
  if(!local)return
  const {family,city:{lang},seed}=a
  const glow=family==='lantern'
  return {local,rtl:lang==='ar'||lang==='ur',glow,ink:glow?neon[(seed>>>5)%neon.length][1]:shop.trim}
}

const bracket=0x323638

function projectingSign(tile,a,w,x,glow){
  const {q,u,y,out,top}=w,{seed,city}=a,m=tile.base,n=tile.near
  const title=storeType(city.lang,w.type,seed),vertical=glow&&['zh','ja'].includes(city.lang)
  const [field,ink]=glow?neon[(seed>>>5)%neon.length]:[a.ink,a.trim]
  const width=vertical?.68+((seed>>>12)%5)*.11:1.411+(seed%4)*.13
  const height=vertical?Math.min(top-y-2.997,width*(Array.from(title).length+.34)):width*(city.lang==='hi'?.42:.338)
  // Project from a clear bay and stagger mounting height. Repeated
  // corner-mounted signs otherwise sit directly behind one another.
  const z=y+(vertical?Math.min(top-y-height-.132,3.211+((seed>>>8)%4)*.878):3.417)
  const depth=width*.5+.586+(seed%3)*.225
  const style={vertical,glow,ink,rtl:city.lang==='ar'||city.lang==='ur'}
  m.box(q(x,depth),z-.059,.171,height+.118,width+.108,field,T.metal,u,true)
  const plate=(s,d)=>q(x+s*d,depth)
  for(const s of [-1,1]){
    tile.label(plate(s,.098),out,z,width,height,title,field,-w.flip*s,style)
    const d=depth+s*(width*.5+.025)
    if(glow)m.box(q(x,d),z-.035,.204,height+.068,.029,ink,T.tube,u)
    n.box(q(x,depth),z+height*.5+s*(height*.5+.028)-.024,.192,.048,width+.114,ink,glow?T.tube:T.metal,u)
  }
  for(const h of [.185,height-.179]){
    m.box(q(x,depth*.5),z+h,.075,.067,depth,bracket,T.metal,u)
    n.beam(at(q(x,.09),z+h+.294),at(q(x,depth*.614),z+h),.028,bracket,T.metal,4)
  }
  if(glow){
    const p=q(x,depth+.071)
    tile.lights.push({p,y:z+height*.35,kind:'neon',ink})
  }
}

function hangingClock(tile,w,x){
  const {q,out,u,y,dy}=w,m=tile.base,n=tile.near
  const h=y+dy+1.599,depth=1.047,r=.54
  const brass=0xb49764
  m.box(q(x,.743),h+.68,.127,.131,1.486,bracket,T.metal,u)
  n.beam(at(q(x,.042),h+.173),at(q(x,.933),h+.634),.045,brass,T.brass,5)
  for(const t of [-1,1]){
    n.pole(q(x,depth+t*.209),h+.537,.15,.034,brass,T.brass,5)
    m.panel(q(x+t*.123,depth),out.map(b=>-w.flip*b*t),h-r,2*r,2*r,0xf2c069,T.clock)
  }
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,b=(i+1)*Math.PI/8
    const pt=(d,r,t)=>at(q(x+d,depth+Math.cos(t)*r),h+r*Math.sin(t))
    m.quad(pt(.119,r,a),pt(-.119,r,a),pt(-.119,r,b),pt(.119,r,b),bracket,T.brass)
    for(const s of [-.12,.12])n.quad(pt(s,r*.977,a),pt(s,r*1.054,a),pt(s,r*1.054,b),pt(s,r*.977,b),brass,T.brass)
  }
}

// Run service drops along this wall alone. Span a bay and sag towards the
// centre, without stringing a cable across the next lot or below the shop.
function serviceLines(tile,a,w){
  const {q,len,y,dy}=w,n=tile.near
  const left=.36,right=len-.36
  const h=y+dy+.746
  for(const x of [left,right])n.beam(at(q(x,.126),h),at(q(x,1.465),h+.259),.036,bracket,T.metal,5)
  for(let wire=0;wire<2+(a.seed%3);wire++){
    const point=t=>at(q(left+(right-left)*t,1.426-.105*wire),h+.25-.028*wire-(.27+wire*.091)*4*t*(1-t))
    for(let i=0;i<4;i++)n.beam(point(i/4),point((i+1)/4),.012,0x23262a,T.dark,3)
  }
}

// Freestanding fascia on the parapet of a larger shop. Keep the small
// vertical blade down at street level and the main name above the eaves.
function roofSign(tile,a,w){
  const {q,u,len,top,flip}=w,{seed}=a,m=tile.base,n=tile.near
  const title=w.title||storeType('zh',w.type,seed)
  const span=Math.min(len-.86,1.39*Array.from(title).length+1.34)
  const x=len*.5,h=Math.min(1.38,span*.264),bottom=top+.904
  const paint=seed%2?0x83211c:0xd8cbb8,ink=seed%2?0xffdc86:0xb61f1a
  m.box(q(x,-.28),bottom-.058,span+.104,h+.116,.132,paint,T.metal,u,true)
  tile.label(q(x,-.196),u,bottom,span,h,title,paint,flip,{ink,glow:seed%2===1})
  for(const side of [-1,1]){
    const post=x+side*span*.327
    m.panel(q(post,-.257),u,top,.121,.865,bracket,T.metal)
    n.beam(at(q(post,-.334),bottom+h*.71),at(q(post,-.942),top+.038),.047,bracket,T.metal,4)
  }
}

export function streetSigns(tile,a,w){
  const {family:g,pattern,seed}=a,{q,u,len,y,levels,store,front}=w
  if(levels<2||len<4.813)return
  const inset=g==='lantern'?Math.min(len*.27,.89+(seed%5)*.291):.382
  const left=pattern.columns%2===1,x=left?inset:len-inset
  if(g==='gallery'&&len>6.78&&(store||seed%3===2))serviceLines(tile,a,w)
  if(!store&&!(a.chinese==='avenue'&&a.publicHall&&w.title))return
  if(g==='stone'&&front&&seed%7===1&&levels>=3){
    hangingClock(tile,w,x)
    return
  }
  if(g==='lantern'||(g==='gallery'||g==='panel'||g==='veranda')&&front&&seed%3!==0){
    projectingSign(tile,a,w,x,g==='lantern')
  }
  if(a.chinese==='avenue'&&front){
    if(!a.glazed&&!w.pitched&&levels>=3&&len>=6.8&&(seed%3===0||a.publicHall))roofSign(tile,a,w)
    return
  }
  if(g==='lantern'&&seed%3===0){
    const [c,ink]=neon[(seed>>>9)%neon.length]
    const h=y+w.dy+.156,span=Math.min(len-.36,7.427)
    const text=w.title||storeType(a.city.lang,w.type,seed)
    tile.base.box(q(len*.5,.178),h-.032,span+.109,.571,.356,c,T.metal,u,true)
    tile.label(q(len*.5,.188+.181),u,h,span,.509,text,c,w.flip,{ink,glow:true})
    tile.base.panel(q(len*.5,.377),u,h-.042,span,.035,ink,T.tube)
  }else if(!front&&w.plaza&&w.title){
    const size=clamp(Array.from(w.title).length*.291,2.23,len-.329)
    const ink=scale(a.trim,1.15)
    tile.base.box(q(len*.5,.138),y+2.551,size+.123,.472,.264,a.ink,T.metal,u,true)
    tile.label(q(len*.5,.281),u,y+2.59,size,.391,w.title,a.ink,w.flip,{ink,rtl:['ur','ar'].includes(a.city.lang)})
  }
}
