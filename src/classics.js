// Permanent save IDs 4–9. All dimensions are in metres after the
// conversion to +X forward. Keep the measurements next to each shell.
// The side, front and rear glass edges taper between sill and top.
// Stops clip the pane to the actual bonnet and boot edges (front X,
// rear X, front floor Y, rear floor Y). The doors keep their own sill.
// A roof section is pairs of fore/aft position and walkable height.
export const classics=[
  {
    file:'1960s-fastback-coupe',height:1.343,
    tune:{name:'Mistral GT',max:56.7,kg:1358,drive:.04,launch:14.8,power:7.82,inertia:1.97,cg:.508,front:.568,grip:1.048,roof:1.327,halfWidth:.886,spring:13.91},
    character:'V8 fastback',drive:'Rear',pitch:.781,hold:31,extra:17,cloth:0x754537,
    fit:{axle:[-1.18,1.4],hub:.316,radius:.214,z:.852,lamp:[-2.218,.742,.601,.371,.157],plate:[-2.172,.489],nose:[2.111,.61,.682],round:true,pair:true},
    cabin:{hip:[.016,.428,.342],roof:1.301,sill:.923,top:1.215,
      stops:[.897,-1.527,.931,.967],sides:[-.788,-.548,.558,.204],wind:[.758,.651,.715,.644],post:[-.504,-.472,-4,-4]},
    door:[-.481,.633,.279,.849],mirror:[.361,.975,.852,.14,.082,-.224],
    fascia:{ink:'#ffeabf',lamp:'#98e185',needle:'#ff6141',face:'#22201f',trim:0x8d4832,mark:'MISTRAL',limit:220},
    carrier:{x:-.231,length:1.01,h:1.337},panel:[-.062,.613,.746,0],
    profile:[-2.23,.673,-2.073,.871,-1.346,.959,-.87,1.259,-.684,1.313,.217,1.324,.4,1.28,.81,.931,1.79,.86,2.23,.683]
  },
  {
    file:'1980s-wedge-sports-car',height:1.273,
    tune:{name:'Vesper S',max:65.1,kg:1136,drive:.09,launch:15.84,power:9.21,inertia:1.62,cg:.408,front:.451,grip:1.164,roof:1.267,halfWidth:.91,spring:16.76},
    character:'Mid-engine sports car',drive:'Rear',pitch:1.245,hold:15,extra:11,cloth:0x812726,
    fit:{axle:[-1.32,1.16],hub:.342,radius:.267,z:.929,lamp:[-2.208,.792,.586,.401,.152],plate:[-2.226,.528],nose:[2.034,.616,.554],lip:.339},
    cabin:{hip:[.01,.393,.342],column:.021,roof:1.241,sill:.902,top:1.192,
      stops:[.89,-2,.923,.941],sides:[-.803,-.654,.54,.047],wind:[.641,.466,-1,-1],post:[-.488,-.462,-4,-4]},
    door:[-.51,.764,.242,.89],mirror:[.477,.93,.852,.16,.083,-.155],
    fascia:{ink:'#ffbb76',lamp:'#ff863d',needle:'#fff683',face:'#22161c',trim:0x553039,mark:'VESPER S',limit:240},
    carrier:{x:-.312,length:.878,h:1.263},panel:[-.011,.586,.686,0],
    profile:[-2.23,.545,-2.126,.987,-1.933,.991,-.847,1.214,-.429,1.249,.124,1.249,.744,.909,1.354,.878,1.86,.738,2.23,.491]
  },
  {
    file:'1990s-boxy-suv',height:1.846,
    tune:{name:'Wildland 4×4',max:43.15,kg:1984,drive:.47,launch:11.94,power:5.313,inertia:2.358,cg:.772,front:.545,grip:1.02,roof:1.831,halfWidth:.824,spring:11.73},
    character:'Expedition wagon',drive:'Four wheels',pitch:.897,hold:82,extra:32,cloth:0x472d25,trail:true,
    fit:{axle:[-1.09,1.42],hub:.374,radius:.224,z:.765,lamp:[-1.907,.947,.694,.118,.247],plate:[-1.99,.519],nose:[2.079,1.003,.588],lip:.579},
    cabin:{hip:[.218,.876,.312],roof:1.804,sill:1.277,top:1.741,
      stops:[1.01,-1.916,1.28,1.292],sides:[-1.646,-1.493,.776,.346],wind:[.648,.553,.602,.542],post:[-.171,-.165,-.939,-.856]},
    door:[-.186,.859,.535,.718],mirror:[.63,1.34,.849,.162,.146,-.298],
    fascia:{ink:'#e2ecc5',lamp:'#d1e676',needle:'#ff963b',face:'#122223',trim:0x353f39,mark:'WILDLAND',limit:180},
    carrier:{x:-.608,length:1.918,h:1.842},panel:[.141,.924,.897,0],
    profile:[-2.23,1.164,-2.062,1.504,-1.879,1.531,-1.69,1.78,-1.29,1.825,.391,1.83,.916,1.311,1.882,1.206,2.23,.745]
  },
  {
    file:'1970s-two-door-suv',height:1.832,
    tune:{name:'Karoo Scout',max:38.75,kg:1662,drive:.4,launch:13.12,power:4.62,inertia:2.031,cg:.813,front:.562,grip:.962,roof:1.816,halfWidth:.873,spring:10.72},
    character:'Short-wheelbase utility',drive:'Four wheels',pitch:.815,hold:57,extra:30,cloth:0xb27748,trail:true,
    fit:{axle:[-1.19,1.37],hub:.386,radius:.254,z:.892,lamp:[-2.126,1.006,.772,.112,.294],plate:[-2.12,.886],nose:[2.102,.966,.615],round:true,lip:.61},
    cabin:{hip:[.078,.856,.359],roof:1.784,sill:1.291,top:1.693,
      stops:[.951,-2.058,1.333,1.305],sides:[-1.646,-1.449,.694,.315],wind:[.779,.703,.704,.624],post:[-.468,-.498,-4,-4]},
    door:[-.388,.797,.566,.88],mirror:[.479,1.346,.883,.158,.138,-.235],
    fascia:{ink:'#ffe8ba',lamp:'#ffcd59',needle:'#fed739',face:'#342823',trim:0xae6433,mark:'SCOUT',limit:140},
    carrier:{x:-.58,length:1.875,h:1.827},panel:[-.039,.923,.939,0],
    profile:[-2.23,.738,-2.098,1.277,-1.778,1.779,-1.525,1.812,.39,1.797,.828,1.334,1.96,1.284,2.23,.825]
  },
  {
    file:'1950s-classic-sedan',height:1.558,
    tune:{name:'Crown Deluxe',max:42.42,kg:1667,drive:.08,launch:9.83,power:4.688,inertia:2.364,cg:.644,front:.576,grip:.944,roof:1.552,halfWidth:.889,spring:9.715},
    character:'Two-tone cruiser',drive:'Rear',pitch:.74,hold:51,extra:21,cloth:0x76a59d,
    fit:{axle:[-1.15,1.46],hub:.318,radius:.206,z:.816,lamp:[-2.128,.789,.781,.139,.088],plate:[-2.099,.55],nose:[2.086,.85,.719],round:true},
    cabin:{hip:[.038,.55,.351],roof:1.498,sill:1.026,top:1.354,
      stops:[.996,-1.457,1.122,1.092],sides:[-.882,-.729,.629,.502],wind:[.755,.659,.74,.693],post:[-.179,-.188,.348,.35]},
    door:[-.145,.719,.308,.881],mirror:[.518,1.088,.873,.128,.097,-.124],
    fascia:{ink:'#f9f1da',lamp:'#adffdb',needle:'#f34b44',face:'#123132',trim:0x71b7a3,mark:'DELUXE',limit:160},
    carrier:{x:-.136,length:1.184,h:1.553},panel:[-.049,.751,.81,0],
    profile:[-2.23,.46,-2.057,1.009,-1.409,1.117,-1.06,1.409,-.575,1.502,.104,1.543,.621,1.511,.978,1.11,1.837,1.062,2.23,.65]
  },
  {
    file:'1980s-boxy-hatchback',height:1.431,
    tune:{name:'Finch Rally',max:49.26,kg:978,drive:.937,launch:13.39,power:5.981,inertia:1.61,cg:.534,front:.611,grip:1.081,roof:1.421,halfWidth:.84,spring:14.773},
    character:'Hot hatch',drive:'Front',pitch:1.156,hold:25,extra:14,cloth:0x38445a,
    fit:{axle:[-1.37,1.33],hub:.288,radius:.186,z:.858,lamp:[-2.176,.771,.703,.252,.221],plate:[-2.173,.681],nose:[2.071,.647,.557],spots:true,lip:.319},
    cabin:{hip:[-.114,.494,.344],roof:1.371,sill:.934,top:1.327,
      stops:[1.016,-2.16,.94,.945],sides:[-1.586,-1.262,.698,.113],wind:[.76,.554,.697,.602],post:[-.543,-.556,-4,-4]},
    door:[-.48,.809,.245,.802],mirror:[.456,.993,.849,.161,.091,-.215],
    fascia:{ink:'#ffe6b4',lamp:'#ffb038',needle:'#f74a24',face:'#171825',trim:0x424054,mark:'FINCH',limit:180},
    carrier:{x:-.584,length:1.497,h:1.422},panel:[.052,.622,.694,0],
    profile:[-2.23,.64,-2.113,.902,-1.451,1.363,-.673,1.412,.26,1.368,.87,.947,2.029,.767,2.23,.482]
  }
]
