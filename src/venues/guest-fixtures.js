import {TAU} from '../geo.js'
import {T} from '../mesh.js'

const red=0xb43f31,blue=0x315e83,green=0x266545,iron=0x303b3f,steel=0x9ca3a4
const brass=0xd4ac5d,cream=0xeddbba,white=0xefece1,wood=0x925332,black=0x232227

export const guestSizes={
  'cycle-shop':[2.814,1.108,1.92],hotel:[2.218,1.052,2.194],pub:[2.167,.937,1.973],
  coffeehouse:[2.209,.974,1.788],restaurant:[2.476,1.238,1.819],'jazz-bar':[2.353,1.927,2.113]
}

function showroom({box,bar,loop,post}){
  box(0,0,.051,2.773,1.017,.316,iron,T.metal)
  box(0,0,.339,2.766,1.031,.068,red,T.enamel)
  const y=.831
  for(const s of [-1,1]){
    const x=.772*s
    loop(x,0,y,.393,.393,.039,black)
    loop(x,0,y,.356,.356,.017,steel)
    for(let i=0;i<12;i++){
      const a=i*TAU/12
      bar(x,0,y,x+Math.cos(a)*.352,0,y+Math.sin(a)*.352,.008,steel)
    }
    box(x,0,.406,.506,.193,.039,steel,T.metal)
    for(const d of [-1,1])bar(x,d*.106,.421,x,0,y,.024,iron)
  }
  // A low step-through commuter model, with a sprung saddle, chain
  // guard, rear pannier, front carrier, bell and turned-up handlebars.
  bar(-.772,0,y,-.248,0,1.348,.034,green)
  bar(-.772,0,y,.087,0,y,.041,green)
  bar(.087,0,y,-.199,0,1.443,.043,green)
  bar(.087,0,y,.602,0,1.229,.039,green)
  bar(-.043,0,1.08,.579,0,1.316,.042,green)
  for(const s of [-1,1]){
    bar(.772,.042*s,y,.528,0,1.492,.028,steel)
    bar(.521,0,1.474,.471,s*.326,1.527,.024,steel)
    bar(.478,s*.319,1.527,.313,s*.317,1.51,.031,black)
    bar(-.208,s*.113,1.396,-.218,s*.113,1.513,.024,steel)
  }
  post(.438,.173,1.511,.047,.06,brass,T.brass)
  box(-.233,0,1.477,.312,.198,.082,wood,T.clothDark)
  loop(.062,.073,y,.119,.119,.021,iron)
  bar(-.819,.078,y+.036,.028,.078,y+.128,.038,cream)
  box(-.817,0,1.271,.576,.409,.047,steel,T.metal)
  box(-.766,.208,.862,.446,.181,.399,wood,T.cloth)
  box(-.766,.222,1.118,.472,.193,.141,0xae7c4b,T.cloth)
  box(-.767,.327,1.113,.073,.019,.102,brass,T.brass)
  for(let i=0;i<5;i++)box(.822,0,1.257+i*.057,.312+i*.032,.331+i*.028,.046,wood,T.boards)
  bar(.617,0,1.27,.536,0,1.449,.021,iron)
}

function porter({box,bar,post,loop}){
  // Brass hotel trolley beside a key rack. Keep the actual reception
  // counter and the doors of the guest rooms clear.
  const x=-.528
  box(x,-.071,.016,1.127,.831,.873,wood,T.boards)
  box(x,-.084,.86,1.134,.856,.088,0x385644,T.terrazzo)
  box(x,-.394,.937,1.062,.201,1.115,wood,T.woodwork)
  for(let i=0;i<5;i++)for(let j=0;j<4;j++){
    const X=x+(i-2)*.196,h=1.013+j*.241
    box(X,-.288,h,.166,.025,.184,black,T.dark)
    box(X,-.273,h+.143,.089,.022,.032,cream,T.solid)
    if((i+2*j)%4)post(X,-.251,h+.026,.017,.092,brass,T.brass)
  }
  post(x,.125,.944,.119,.041,iron)
  post(x,.125,.978,.103,.104,brass,T.brass,.037,12)
  post(x,.125,1.071,.024,.041,brass,T.brass)
  const a=.609
  for(const d of [-1,1]){
    for(const s of [-1,1])loop(a+.338*s,d*.324,.114,.081,.081,.036,black)
    const z=d*.329
    for(const s of [-1,1]){
      bar(a+.421*s,z,.202,a+.421*s,z,1.729,.031,brass,T.brass)
      bar(a+.421*s,z,1.729,a+.207*s,z,1.963,.032,brass,T.brass)
    }
    bar(a-.207,z,1.963,a+.207,z,1.963,.034,brass,T.brass)
  }
  bar(a,-.337,1.963,a,.337,1.963,.033,brass,T.brass)
  post(a,0,1.937,.054,.178,brass,T.brass)
  box(a,0,.188,.94,.891,.116,red,T.cloth)
  for(let i=0;i<3;i++){
    const w=.839-i*.113,h=.309+i*.263
    box(a,0,h,w,.642,.251,[wood,blue,green][i],T.cloth)
    for(const s of [-1,1])box(a+w*.277*s,0,h,.043,.661,.255,cream,T.cloth)
    box(a,.346,h+.123,.166,.066,.051,brass,T.brass)
  }
}

function casks({box,post,bar,m,pt}){
  box(0,0,.016,2.121,.891,.716,wood,T.boards)
  box(0,0,.682,2.149,.908,.137,iron,T.slab)
  for(const s of [-1,1]){
    const x=s*.537
    for(const i of [-1,1])box(x+i*.276,0,.803,.137,.739,.181,wood,T.wood)
    const barrel=(z,Z,r,R,c,t=T.wood)=>m.beam(pt(x,z,1.312),pt(x,Z,1.312),r,c,t,14,R,true)
    barrel(-.412,-.184,.368,.421,wood)
    barrel(-.184,.164,.421,.421,wood)
    barrel(.164,.369,.421,.368,wood)
    for(const z of [-.314,0,.297])barrel(z,z+.056,z===0?.433:.409,z===0?.433:.406,iron,T.metal)
    barrel(.366,.392,.328,.328,0xa8794d,T.boards)
    barrel(.389,.407,.179,.179,s<0?green:red,T.enamel)
    barrel(.405,.417,.094,.094,cream,T.enamel)
    bar(x,.359,1.108,x,.464,1.108,.037,brass,T.brass)
    post(x,.454,1.014,.034,.171,brass,T.brass)
    box(x,.45,1.148,.118,.038,.047,iron,T.wood)
    post(x,0,1.704,.053,.124,wood,T.wood)
  }
}

function espresso({box,post,bar,m,pt}){
  box(0,0,.011,2.123,.893,.841,0x385447,T.siding)
  box(0,0,.823,2.186,.934,.073,cream,T.terrazzo)
  box(-.329,-.041,.892,1.33,.691,.124,steel,T.treadPlate)
  box(-.329,-.283,.961,1.263,.172,.577,red,T.enamel)
  box(-.329,-.033,1.347,1.271,.652,.249,red,T.enamel)
  box(-.329,-.033,1.59,1.333,.693,.049,steel,T.metal)
  for(let i=-1;i<=1;i++){
    const x=-.329+i*.41
    post(x,.127,1.266,.081,.102,steel)
    bar(x,.145,1.283,x+.044,.375,1.283,.024,black)
    post(x,.143,1.013,.077,.116,white,T.enamel,.09)
    post(x,.143,1.127,.079,.009,wood,T.slab)
    post(x,-.064,1.635,.086,.117,white,T.enamel,.059)
    m.beam(pt(x,.276,1.487),pt(x,.321,1.487),.079,cream,T.enamel,10,.079,true)
    bar(x,.332,1.487,x+.029,.332,1.541,.009,black)
  }
  box(.707,-.109,.893,.386,.461,.491,iron,T.enamel)
  post(.707,-.109,1.356,.111,.257,wood,T.slab,.192,12)
  post(.707,-.109,1.598,.207,.049,iron,T.enamel)
  box(.707,.228,.896,.271,.246,.169,steel,T.treadPlate)
  box(.707,.144,1.279,.122,.119,.063,black,T.metal)
}

function buffet({box,post,bar,m,pt}){
  box(0,0,.113,2.382,1.164,.756,wood,T.wood)
  box(0,0,.826,2.453,1.213,.116,cream,T.terrazzo)
  for(const x of [-.737,0,.737]){
    const open=x===0
    post(x,0,.935,.324,.057,steel,T.metal,.347,14)
    if(open){
      post(x,0,.998,.269,.046,white,T.enamel,.293,12)
      for(let j=0;j<9;j++)post(.184*Math.cos(j*TAU/9),.184*Math.sin(j*TAU/9),1.044,.061,.067,
        [green,red,brass][j%3],T.cloth,.041,6)
    }else{
      post(x,0,.981,.324,.127,steel,T.metal,.289,14)
      post(x,0,1.106,.289,.148,steel,T.metal,.091,14)
      post(x,0,1.247,.051,.079,brass,T.brass)
    }
    box(x,.443,.946,.211,.043,.116,white,T.solid)
    for(let i=0;i<2;i++)box(x,.466,.979+i*.036,.121+i*.038,.011,.013,iron,T.solid)
  }
  for(const s of [-1,1])bar(1.121*s,-.476,.939,1.121*s,-.476,1.669,.033,brass,T.brass)
  m.beam(pt(-1.14,-.477,1.684),pt(1.14,-.477,1.684),.037,brass,T.brass,7)
  for(const x of [-.725,0,.725]){
    bar(x,-.472,1.673,x,-.027,1.671,.044,brass,T.brass)
    post(x,-.033,1.468,.192,.187,red,T.enamel,.051)
    post(x,-.033,1.451,.127,.039,cream,T.light)
  }
}

function jazz({box,post,bar,loop,m,pt}){
  box(0,0,.021,2.324,1.894,.183,black,T.clothDark)
  const kick=(z,Z,r,c,t)=>m.beam(pt(0,z,.677),pt(0,Z,.677),r,c,t,18,r,true)
  kick(-.364,.364,.456,red,T.enamel)
  kick(.349,.413,.486,steel,T.metal)
  kick(.408,.433,.449,cream,T.cloth)
  kick(.431,.449,.172,black,T.dark)
  loop(0,.458,.677,.361,.361,.011,black)
  for(const s of [-1,1]){
    const x=.771*s,z=-.221,h=s<0?1.719:1.979
    for(let j=0;j<3;j++){
      const a=j*TAU/3
      bar(x,z,.472,x+.271*Math.cos(a),z+.271*Math.sin(a),.214,.019,steel)
    }
    post(x,z,.421,.018,h-.361,steel)
    post(x,z,h,.321,.043,brass,T.brass,.113,14)
    post(x,z,h+.039,.097,.028,brass,T.brass,.023,12)
    post(s*.334,.049,1.067,.227,.297,red,T.enamel)
    post(s*.334,.049,1.354,.241,.032,white,T.cloth)
    for(const Y of [1.056,1.319])post(s*.334,.049,Y,.243,.036,steel)
    bar(0,0,1.026,s*.334,.049,1.157,.041,steel)
    for(const j of [-1,1])bar(s*.826+j*.193,.401,.223,s*.826+j*.193,.401,.741,.028,iron)
    post(s*.826,.401,.729,.231,.201,red,T.enamel)
    post(s*.826,.401,.925,.243,.032,white,T.cloth)
  }
}
const draw={'cycle-shop':showroom,hotel:porter,pub:casks,coffeehouse:espresso,restaurant:buffet,'jazz-bar':jazz}
export function guestEquipment(g,id){draw[id](g)}
