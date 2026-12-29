// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Stargazing at Cosmos (the Great Telescope or the Observatory): the view goes to the eyepiece and a real sky. Each of
// five rounds names a constellation (with a sketch of its shape); you pan the telescope (drag, or W A S D / arrows,
// which carry on a little after you let go) until it sits in the middle of the field, and hold it there. The quicker
// the more points; then its lines and name are drawn in. The best total is kept.
//
// The sky is drawn on a canvas in the eyepiece (a stereographic view about where the telescope points, north up and
// east to the left, as the sky looks from below). Stars: every star to magnitude 4.5 and the ones the figures use,
// with positions (J2000 right ascension and declination), magnitudes and B-V colour classes from the Hipparcos and Yale
// Bright Star catalogues (public domain; as packaged by d3-celestial). Figures: the IAU / d3-celestial line figures.
import { records } from './records.js';
import { makeSound, tutorial } from './kit.js';
import { ach } from '../achievements.js';

// each star: "ra,dec,mag" (hundredths of a degree and of a magnitude) then its colour class (O B A F G K M by B-V),
// brightest first. Each figure: its name, then runs of star indexes joined by '-'.
const STARS = '10129,-1672,-144A 9599,-5270,-62A 21392,1918,-5K 21990,-6083,-1G 27923,3878,3B 7917,4600,8G 7863,-820,18B 11483,522,40F 2443,-5724,45B 8879,741,45M 21096,-6037,61B 29770,887,76A 18665,-6310,77B 6898,1651,87M 20130,-1116,98B 24735,-2643,106M 11633,2803,116K 34441,-2962,117A 31036,4528,125A 19193,-5969,125B 21990,-6084,135K 15209,1197,136B 10466,-2897,150B 11365,3189,158A 18779,-5711,159M 26340,-3710,162B 8128,635,164B 8157,2861,165B 13830,-6972,167A 8405,-120,169B 33206,-4696,173B 8519,-194,174B 12238,-4734,175B 19351,5596,176B 5108,4986,179F 27604,-3438,179B 16593,6175,181K 10710,-2639,183G 20689,4931,185B 26433,-4300,186F 12563,-5951,186K 8988,4495,190A 25217,-6903,191M 9943,1640,193A 13118,-5471,193A 30641,-5674,194B 3795,8926,197G 9567,-1796,198B 14190,-866,199M 15499,1984,201K 3179,2346,201K 1090,-1799,204K 28382,-2630,205B 21167,-3637,206K 210,2909,207B 1743,3562,207M 34067,-4688,207M 22268,7416,207M 8694,-967,207B 26373,1256,208A 4704,4096,209B 3097,4233,210K 17726,1457,214A 1418,6072,215B 19038,-4896,220B 13927,-5928,221A 12090,-4000,221B 23367,2671,222A 30556,4026,223G 20098,5493,223A 13700,-4343,223M 1013,5654,224K 26915,5149,224M 8300,-30,225B 229,5915,228F 20497,-5347,229B 24008,-2262,229B 25254,-3429,229K 22048,-4739,230B 21888,-4216,233B 16546,5638,234A 22125,2707,235K 32605,988,238M 26562,-3903,239B 657,-4231,240K 17846,5369,241A 25759,-1572,243A 34594,2808,244M 31964,6259,245A 11102,-2930,245B 14053,-5501,247B 31155,3397,248K 34619,1521,249B 4557,409,254M 24929,-1057,254A 20888,-4729,255B 16853,2052,256A 24136,-1981,256B 18209,-5072,258B 18395,-1754,258B 8318,-1782,258A 28565,-2988,260A 22925,-938,261B 23607,643,263K 2866,2081,264A 18860,-2340,265K 8491,-3407,265B 8993,3721,265B 2145,6024,266A 20867,1840,268G 22463,-4313,268B 16169,-4942,269K 18930,-6914,269B 7425,3317,269M 26269,-3730,270B 10929,-3710,271M 29656,1061,272M 27525,-2983,272K 24359,-369,273M 24600,6151,273K 16074,-6439,274B 19042,-145,274F 20015,-3671,275A 22272,-1604,275A 8386,-591,275B 26587,457,276K 7696,-509,278A 24756,2149,278K 25866,1439,278K 18379,-5875,279B 26261,5230,279K 23379,-4117,280B 8206,-2076,281G 25032,3160,281G 644,-7725,282G 24897,-2822,282B 27699,-2542,282K 331,1518,283B 23879,-6343,283F 12189,-2430,283F 5853,3188,284A 26132,-5553,284M 26296,-4988,284B 32676,-1613,285A 5687,2411,285B 19554,1096,285K 29624,4513,286B 2969,-6157,286A 33463,-6026,287K 22973,-6868,287A 9574,2251,287M 4457,-4030,288A 28744,-2102,288F 19401,3832,289B 23971,-2611,289B 11179,829,289B 32289,-557,290K 5946,4001,290B 24530,-2559,290A 4620,5351,291G 14678,-6507,292A 34075,3022,293K 18747,-1652,294B 10248,-5061,294K 33145,-32,295K 14646,2377,297G 5951,-1351,297M 8441,2114,297B 27145,-3042,298K 19973,-2317,299K 26690,-4013,299F 28635,1386,299A 3239,3499,300A 16742,4450,300K 32848,-3736,300B 23018,7183,300A 25297,-3805,300B 5573,4779,301B 18253,-2262,302K 9508,-3006,302B 10576,-2383,302B 7549,4382,303F 19157,-6811,304B 21802,3831,304A 29268,2796,305K 30525,-1478,305G 15558,4150,306M 10098,2513,306K 28814,6766,307K 27441,-3676,310M 30939,-4729,311K 16241,-1619,311K 17395,-6302,311B 13385,595,311K 8774,-3577,312K 25466,-5599,312M 25876,2484,312A 13480,4804,312A 22479,-4210,313B 14026,3439,314M 14281,-5703,316M 25876,3681,316M 14321,5168,317F 9944,-4320,317B 25720,6571,317B 28141,-2699,317B 7663,4123,318B 22063,-6498,318A 7246,696,319F 7637,-2237,319M 25442,938,319K 26746,-3704,319K 31823,3023,321K 35484,7763,321K 23034,-4065,322B 32217,7056,323B 24458,-469,323K 27533,-290,323K 30283,-82,324B 10205,-6194,324A 21159,-2668,325K 22602,-2528,325M 11231,-4330,325M 28474,3269,325B 5681,-7424,326M 983,3086,327K 34366,-1582,327A 26050,-2500,327B 15343,-7004,329B 7823,-1621,329B 23123,5897,329K 15801,-6169,330B 6850,-5504,330B 9372,2251,331M 26135,-5638,331B 1652,-4672,332K 4629,3884,332M 18386,5703,332A 25804,-4324,332F 26976,-977,332K 28674,-2767,332K 16856,1543,333B 6361,-6247,333K 11732,-2486,334K 2860,6367,335B 8112,-240,335B 10132,1290,335F 12757,6072,335K 29137,311,336F 23067,-4469,337B 20367,-60,338A 13169,642,338G 15427,-6133,339M 33271,5820,339M 19390,340,339M 8378,993,339B 6717,1587,340A 2209,-4332,341M 31132,6184,341K 34037,1083,341B 6017,1249,341B 20738,-4169,341B 22807,-5210,341K 2827,2958,342F 31124,-6620,342A 24003,-3840,342B 26661,2772,342G 13774,-5897,343B 15417,2342,343F 28656,-488,343B 15427,4291,345A 1228,5782,346G 1715,-1018,346K 22888,3331,346K 11919,-5298,346B 4083,324,347A 20740,-4247,347B 15183,1676,348B 25072,3892,348K 2602,-1594,349G 16962,3309,349M 34214,-5132,349A 22549,4039,349K 10543,-2793,349M 27674,-4597,349B 34242,6620,350K 10246,-3251,350B 11003,2198,350F 29969,1949,351M 34250,2460,351K 14529,989,352F 14922,-5457,352B 33255,620,352A 5581,-976,352K 28252,3336,352A 28443,-2111,352K 6715,1918,353K 12413,919,353M 17325,-3186,354K 23740,-343,354B 26440,-1540,354A 30218,-6618,355G 6447,-3380,355B 21485,-4606,355B 8674,-1482,355A 27526,7273,355F 486,-882,356K 3413,-5151,356B 16984,-1478,356K 25308,-3802,356B 21796,3037,357K 23045,-3626,357M 11611,2440,357K 13591,4716,357A 30451,-1254,358K 10952,1654,358A 2450,4863,359K 17767,176,359F 18534,-6040,359K 7940,-684,359B 8612,-2245,359F 14268,-4047,360F 2101,-818,360K 23426,-2814,360K 10320,3396,360A 26277,-6068,360B 13007,-5292,360B 15265,-1235,361K 4250,2726,361B 5120,903,361K 19557,-7155,361K 26643,-6472,361K 2287,1535,362K 5729,2405,362B 34548,4233,362B 25365,-4236,362K 11631,-3797,362M 17640,-6673,363A 30939,1460,364F 14288,6306,365F 33721,-2,365F 6495,1563,365K 23655,1542,365A 27166,-5009,365B 23196,2911,366F 23466,-2978,366B 31370,-5845,367K 21110,6438,367B 29685,1853,368K 34736,-2117,368K 7280,561,368B 13090,-3319,368B 924,5390,369B 14631,-6251,369K 2899,-5161,369K 17651,4778,369K 32502,-1666,369F 7562,4108,369K 4988,-2176,370M 34929,328,370K 26944,2925,370K 29883,641,371K 7356,244,371B 8910,-1417,371F 23770,448,371A 11805,-4058,371K 27184,956,371A 31623,4393,372M 5323,-946,372K 5622,2411,372B 8988,5428,372K 32537,-7739,373K 5179,973,373B 34315,-758,373M 22156,189,373B 26838,5687,373K 2787,-1034,374K 31870,3805,374F 24548,1915,374A 26697,271,375A 13604,-4710,375K 29243,5173,376A 33782,5028,376A 8341,-6249,376G 8783,-2088,376K 9720,-703,376B 28617,-2174,376K 30991,1591,377B 32167,-2241,377K 4267,5590,377M 33175,2535,377F 5630,4258,377F 6573,1754,377K 8469,-260,377B 25245,-5904,377M 12643,-6614,377K 13016,-4665,377G 14775,5904,378A 31192,-950,378A 16337,-5885,378K 22029,1373,378A 10719,-7050,378K 11143,2780,378K 16333,3421,379K 16955,3153,379G 4737,4486,379K 28928,5337,380K 30341,4674,380K 4802,-2899,380F 23370,1054,380A 11471,-2680,380B 15697,-5874,381F 6889,-3056,381K 35439,4646,381K 23569,2630,381A 13971,3680,382A 3051,276,382A 17285,6933,382M 24773,198,382A 26487,4601,382B 15652,-1684,383M 20957,-4210,383B 22197,-7904,383M 29704,7027,384K 15820,931,384B 15933,-4823,384F 18812,-7213,384B 5605,-6481,384K 5608,3229,384A 6714,1596,384K 27189,2876,384B 27344,-2106,384A 13376,-6064,384B 15368,-4212,385A 18837,6979,385B 18943,-4854,385A 6350,-4229,385K 8682,-5107,385A 23911,1566,385F 9553,-3344,385K 27592,2177,385K 27880,-824,385K 1419,3850,386A 33541,-139,386B 6955,-1430,386K 8280,-3547,386K 24386,-6369,386K 24836,-7890,386K 26906,3725,386K 29812,101,387G 5646,2437,387B 20967,-4480,387B 22077,-566,387F 23922,-2921,387B 13151,-4604,387A 235,-4575,388K 14819,2601,388K 2838,1929,388B 34759,-4525,388K 22798,-4874,388B 13859,231,389B 29908,3508,389K 4411,-890,389K 18498,-67,389A 10353,-2418,389M 14496,-114,390K 17025,-5449,390B 20276,-3941,390K 18701,-5023,391B 6079,599,391A 22628,-4705,391B 23388,-1479,391K 24494,4631,391B 12642,-391,391B 29042,-1785,392A 31896,525,392F 25507,3093,392B 655,-4368,393A 2281,-4907,393K 16715,-5898,393K 4356,5276,393G 6908,-335,393B 24170,-2067,393B 11546,-7261,393K 27016,293,393A 1710,-5525,394B 31429,4117,394A 11531,-955,394K 11595,-2895,394A 13117,1815,394K 3086,7242,395B 9917,-1926,395K 13782,-6232,396B 29066,-4446,396B 29097,-4062,396B 30387,4771,396M 6217,4771,396B 35074,-2010,396K 8979,-4282,396K 13516,4178,396F 30015,-7291,397B 18291,-5237,397B 33732,-4350,397K 34163,2357,397K 6601,-3402,397M 8787,3915,397K 23774,-3363,397B 10921,-6796,397G 13003,-3531,397K 32350,4559,398K 5974,3579,398A 15610,-7403,399F 3000,-2108,399M 20131,5499,399A 34936,-5824,399F 9371,-627,399K 17098,1053,400F 24300,-1946,400A 13561,-6640,400A 30735,3037,401F 2592,5069,401B 7138,-325,401B 22049,-3779,401B 24047,5857,401F 24496,-5016,401K 10603,2057,401K 10870,-2677,401B 28076,-7143,401K 18210,-2473,402F 13263,-2771,402K 28491,1507,402K 28542,-574,402K 30830,1130,403B 3433,3385,403A 19365,-5718,403B 35983,686,403F 7585,6044,403K 27136,250,403K 13167,2876,403K 17646,653,404M 33884,-12,404B 6297,-684,404F 21630,5185,404F 17028,603,405B 4727,4961,405G 34240,-1359,405M 20737,1580,405M 21514,-3789,405B 21947,-4943,405B 12463,-7692,405F 13110,-4265,405K 17122,-1768,406A 18439,-6796,406M 18461,-6400,406B 7409,1351,406K 22091,-3517,406K 25490,-5316,406M 11398,2690,406M 33729,5842,407G 21400,-600,407F 22721,-4528,407B 22938,-5880,407A 14361,-5923,408B 1183,2427,408K 16494,-1830,408K 31649,-1723,408B 3544,-6866,408A 32052,1980,408K 3987,33,408B 4560,-2362,408A 10355,-1204,408M 28383,4395,408K 8423,929,409K 23718,1814,409M 2420,4141,410F 4105,4923,410F 11731,-4637,410B 27721,-4907,410K 28751,-3934,410K 14787,-1485,411K 15887,-7861,411M 4017,-3986,411K 17663,-6118,411K 34522,-5275,411K 23418,-6632,411K 10594,-1563,411B 12941,-4299,411A 28737,-3790,411A 29882,-4187,412K 31296,-2692,412M 3990,-6827,412B 18130,873,412K 33744,-4375,412M 6372,4841,412K 9060,965,412A 31152,-2527,413F 34151,-8138,413A 35499,563,413F 8099,-781,413K 23846,-1673,413K 9724,2021,413B 32616,2564,414F 18172,-6461,414F 33399,3775,414M 5272,1294,414K 5658,2395,414B 23323,3136,414B 23940,2688,414K 12941,570,414A 35510,4433,415B 10797,-49,415B 26092,3715,415B 9103,2326,416K 24109,-1137,416F 26159,-2418,416A 11228,3178,416F 825,6293,417A 33421,-778,417K 5736,-3620,417K 33376,5704,418A 34016,-2704,418B 21322,-1027,418K 21410,4609,418A 24909,-3526,418M 20736,-3445,419M 28142,2055,419F 15697,3671,420K 34167,1217,420F 34399,-3254,420K 8270,595,420B 24853,4244,420B 11921,-2288,420G 30740,6299,421A 32161,-6537,421F 5227,5994,421F 6634,2229,421A 25149,8204,421K 31142,3072,422K 31935,3939,422A 4265,3832,422F 5671,-2325,422F 34858,-605,422M 24165,-3680,422B 24676,-1846,422A 11833,-4810,422B 27519,7134,422B 28179,-475,422K 28305,-6219,422B 28363,3690,422M 502,-6487,423F 32588,5878,423M 32670,4931,423B 19797,2788,423F 20642,-3304,423F 21041,154,423A 24219,4493,423B 25077,-7752,423K 11583,2888,423K 28660,-3706,423F 1719,8626,424K 3675,-4770,424B 4103,-1386,424B 18459,-7931,424B 18844,4136,424G 34897,-909,424K 24785,-3470,424B 26535,-1288,424A 1894,-6888,425F 32636,6112,425F 19336,-4018,425A 6165,5035,425B 6891,1016,425A 6917,4126,425K 21688,7570,425M 7729,-875,425B 12571,4319,425M 1738,4724,426A 2635,916,426K 33095,6463,426F 4998,-4307,426G 5345,-2163,426B 6401,-5149,426F 7351,6634,426B 26414,-3864,426K 27038,2160,426F 13462,1186,426A 29080,-4480,427F 1574,789,427K 31166,1612,427K 4124,1011,427F 19673,-4991,427B 6388,889,427B 35199,638,427K 6954,1251,427A 7056,2296,427B 22963,-4788,427B 14427,8133,428M 30335,5657,428A 15679,-3107,428M 32056,-1683,428K 33250,3318,428F 34672,-4352,428F 6658,2281,428A 26184,-2987,428F 15983,-5560,429K 17823,-3391,429B 33161,-1387,429B 5422,40,429F 33788,-3235,429A 35453,4327,429B 7989,-1318,429B 23601,7779,429A 24778,-1661,429K 1465,-2936,430B 30441,-1251,430K 16390,2475,430A 3704,846,430B 17424,-82,430K 17742,-6379,430B 18802,-1620,430F 5630,2447,430B 5715,-3762,430B 6637,1793,430A 21508,-5639,430A 8998,4594,430M 13081,340,430B 30958,-111,431K 21673,-8367,431K 23112,3738,431F 24185,-2087,431K 13015,-5976,431B 14293,2297,432M 18076,-6331,432A 5412,4819,432B 19750,1753,432F 7011,-1967,432M 20796,-3299,432B 22291,-4358,432B 8305,1859,432M 9384,2950,432K 26021,-1285,432A 13159,-1355,432K 19328,-4894,433K 21655,-4538,433F 25884,-2660,433K 11204,893,433M 27215,-6367,433A 27497,3606,433K 13905,-5754,434M 922,3372,434B 964,2931,434K 14421,-4936,434A 1778,5515,434A 32613,1735,434K 33738,4771,434M 21043,-4560,434G 8619,-6574,434A 23451,-4257,434M 9796,-2342,434B 26163,414,434M 12516,-7748,434K 28119,3761,434A 28176,1818,434A 28909,3813,435K 32624,-3303,435B 4791,1973,435K 18673,2827,435K 7265,890,435A 22946,-3015,435K 9874,-5298,435B 10432,5842,435K 26305,8659,435A 12198,-6862,435B 27581,-6149,435M 13211,584,435B 789,-6296,436B 29418,-129,436B 1084,-5746,436A 3325,885,436K 5264,4800,436K 6117,2208,436K 21151,-4118,436B 7322,-545,436A 7831,-1294,436B 8938,-3528,436B 10403,-1705,436B 12215,-298,436K 49,-601,437M 29993,-3528,437B 16504,-4223,437A 9414,-3514,437K 10968,-2495,437B 27219,2081,437B 30222,7771,438B 19749,-554,438B 35151,-2064,438M 35324,-3782,438B 29502,1801,439G 29526,1748,439K 15198,1000,439M 2841,-4630,439M 31997,-5345,439A 5738,6553,439M 22573,209,439K 8371,949,439B 8860,2028,439G 9594,459,439A 25350,1017,439B 26025,-2111,439F 12057,233,439K 1430,2342,440K 32948,-5499,440A 11702,-2594,440B 12226,-1924,440B 28424,-6723,440F 31948,3490,441B 34697,7539,441G 34948,-918,441B 34971,-3253,441K 21576,-3951,441B 10246,-5362,441K 10778,3025,441K 26268,2611,441M 26963,3019,441F 16558,2018,442A 33589,5223,442K 35134,2340,442G 22257,-2796,442K 9189,1477,442B 23661,735,442G 9947,-1824,442K 10838,-4464,442K 10856,-2635,442B 27044,131,442A 12351,-4035,442K 30066,-2771,443M 30597,3219,443K 31086,1507,443F 31193,-503,443M 5654,-1210,443M 6382,-765,443K 7432,5375,443B 28844,3915,443B 366,-1893,444M 29218,2466,444M 1217,759,444M 6412,-5930,444K 7014,-4186,444F 21815,-5046,444B 9491,5901,444A 11351,-2230,444F 12284,-3962,444M 12464,-3666,444A 28889,7336,445K 29352,738,445K 2536,549,445K 15890,-5756,445M 16145,-8054,445B 16917,-365,445A 4227,-3241,445K 7807,-1187,445B 9298,1421,445B 24803,-2147,445A 12969,334,445K 13502,-4125,445G 13722,5160,446A 16791,-2283,446A 3727,6740,446A 18202,-5066,446B 5857,-295,446G 34313,-3288,446B 7832,286,446K 24680,-4755,446B 14116,2618,447K 14371,5205,447A 31862,1001,447F 4128,-1857,447F 17779,-4517,447K 33153,-3954,447K 5008,2905,447M 7464,171,447K 21867,2975,447F 22430,-435,447F 9704,-3258,447B 9823,733,447A 11956,-4924,447B 13629,-7260,447G 1118,4828,448B 15198,-37,448B 6022,-6216,448M 34597,382,448B 34667,-2374,448K 6659,1562,448A 23084,-5932,448A 24603,-2004,448K 10197,241,448K 29411,5022,449F 15186,3524,449A 3049,7091,449A 31678,-2501,449M 32604,2874,449F 6838,-2977,449K 35551,178,449A 35568,-1454,449B 35998,-6558,449B 22018,1642,449B 10100,1323,449K 10814,-4676,449F 11816,-3886,449B 30394,2781,450K 15523,-5604,450B 31740,-1137,450K 32218,-2181,450K 17700,2022,450F 33210,-3299,450A 33347,3971,450K 34013,4428,450K 20682,1746,450F 8480,412,450B 8746,-5617,450K 13168,-5677,450B 29043,-1596,452A 21337,5179,453A 14803,5406,455A 29418,-2488,459B 28109,3961,459A 4782,3961,461K 7372,1015,464A 9098,2014,464A 7614,1540,465B 4469,3966,468A 29896,-2630,470G 7742,1560,481F 28889,-2526,486F 28354,-2274,486M 28941,-1895,488K 24438,7576,495F 29132,-2451,502A 17294,-5944,507K 4492,4103,589M';
const FIGS = {
  Ori: ['Orion', '828-805-928-861-594-9-26-927 880-362-350-208-767-927-554-929-932 6-245-73-26-255-9-31-58 31-29-73'],
  UMa: ['Ursa Major', '237-36-80-85-237-33-69-38 85-355-280-404 355-173-186 173-270 36-339-247-397-80 80-923-202-197 313-202'],
  UMi: ['Ursa Minor', '711-936-175-57-711-636-771-46'],
  Cas: ['Cassiopeia', '244-108-63-71-74'],
  Cyg: ['Cygnus', '212-91-68-146-381-406 18-68-461-184'],
  Lyr: ['Lyra', '761-925-4-761-648-223-294-761'],
  Aql: ['Aquila', '116-11-361-218-449-248-171-11-248-269'],
  Sco: ['Scorpius', '154-76-97 76-158-15-135-77-176-335-238-39-170-83-25'],
  Sgr: ['Sagittarius', '189-35-117-136-431 493-494-101-205-136 588-788-931-924-937-933-52-205-117-168-35-101-240-52-386-152-935-474-921 386-295-934-52'],
  Leo: ['Leo', '21-277-49-96-62-241-21 49-268-456-165'],
  Gem: ['Gemini', '233-150-187-821-23-16-557-287-525-43-246 287-315'],
  Tau: ['Taurus', '167-13-256-341-392-296-27 341-260-372-469 372-329-707'],
  Aur: ['Auriga', '41-5-206-113-27-107-41-370-5-181-357'],
  CMa: ['Canis Major', '47-0-180-37-283-22-179 89-37 0-785-585-570-785'],
  Boo: ['Boötes', '917-109-2-310-183-282-273-81-2-400 183-622-922-542-622'],
  Peg: ['Pegasus', '700-161-87-54-137-92-627-259-292-82 92-87-289-503-390-601'],
  Per: ['Perseus', '428-140-510-157-391-177-733-34-159-389-480-544-405-60-926-236-930-939-60 670-593-496-177 544-575-520'],
  Cru: ['Crux', '19-129 12-24'],
  Cen: ['Centaurus', '466-98-468-64-75-95-276-261-53-79-198 261-122 20-75-10 468-501-938'],
  Crv: ['Corvus', '528-178-99-162-105-178'],
};

const D2R = Math.PI / 180, ROUNDS = 5, LOCK = 0.8; // seconds held in the middle to count
const COL = { O: [155, 176, 255], B: [170, 191, 255], A: [202, 215, 255], F: [248, 247, 255], G: [255, 244, 234], K: [255, 210, 161], M: [255, 204, 111] };
const vec = (ra, dec) => { const c = Math.cos(dec * D2R); return [c * Math.cos(ra * D2R), c * Math.sin(ra * D2R), Math.sin(dec * D2R)]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const SKY = STARS.split(' ').map((s) => { const [ra, dec, m] = s.slice(0, -1).split(',').map((v) => v / 100), c = COL[s.slice(-1)];
  // a soft tint: two thirds of the way from white to the class's colour
  return { p: vec(ra, dec), m, col: c.map((v) => Math.round(255 - (255 - v) * 0.66)).join(',') }; });
// a figure's middle (the mean of its stars' directions) and how far its stars reach from there (degrees)
const FIG = Object.entries(FIGS).map(([id, [name, runs]]) => {
  const runsI = runs.split(' ').map((r) => r.split('-').map(Number)), all = [...new Set(runsI.flat())];
  const c = all.reduce((a, i) => a.map((v, k) => v + SKY[i].p[k]), [0, 0, 0]), l = Math.hypot(...c), mid = c.map((v) => v / l);
  const reach = Math.max(...all.map((i) => Math.acos(Math.min(1, dot(SKY[i].p, mid))) / D2R));
  return { id, name, runs: runsI, all, mid, ra: Math.atan2(mid[1], mid[0]) / D2R, dec: Math.asin(mid[2]) / D2R, reach };
});

export function createStars({ toast, onTask = () => {} }) {
  const sound = makeSound();
  const hud = document.createElement('div'); hud.id = 'stargaze'; hud.className = 'gamehud'; hud.hidden = true;
  hud.innerHTML = `<canvas class="sg-sky"></canvas>
    <div class="ck-top mono"><span class="sg-find">Find</span><b class="sg-name"></b><span class="sg-round"></span><span class="sg-time"></span><span class="sg-score"></span></div>
    <div class="sg-card mono small"><span class="dim">Its shape</span><canvas class="sg-shape" width="150" height="150"></canvas><span class="dim sg-best"></span></div>
    <div class="ck-flash serif"></div>
    <div class="sg-read mono small"></div>
    <div class="ck-hint mono small">Drag, or W A S D · move the telescope &nbsp; wheel · zoom &nbsp; Space · a hint (−15) &nbsp; H · how to play &nbsp; Esc · leave</div>
    <div class="ck-end" hidden><span class="mono dim small">Night's observing over</span><h2 class="serif sg-end-t"></h2><p class="mono small sg-end-s"></p>
      <div class="ck-end-b"><button type="button" class="sg-again">Again · R</button><button type="button" class="sg-leave">Leave · Esc</button></div></div>`;
  document.body.append(hud);
  if (!document.getElementById('stargaze-css')) { const c = document.createElement('style'); c.id = 'stargaze-css'; c.textContent = `
#stargaze { background: #000; cursor: grab; } #stargaze.drag { cursor: grabbing; }
#stargaze .sg-sky { position: absolute; inset: 0; width: 100%; height: 100%; }
#stargaze .sg-find { color: var(--dim); } #stargaze .ck-top b { color: var(--amber, #FFB200); }
#stargaze .sg-card { position: absolute; top: 18px; right: 22px; display: grid; gap: 6px; justify-items: center; background: var(--console, #111214); border: 1px solid var(--rule, #3A3B3D); padding: 10px 12px; }
#stargaze .sg-read { position: absolute; bottom: 52px; left: 50%; transform: translateX(-50%); color: var(--dim, #B8B6B0); letter-spacing: 0.06em; }
@media (max-width: 760px) { #stargaze .sg-card { top: auto; bottom: 90px; right: 10px; } #stargaze .sg-shape { width: 96px; height: 96px; } }`; document.head.append(c); }
  const $ = (c) => hud.querySelector(c), cv = $('.sg-sky'), ctx = cv.getContext('2d');
  const tut = tutorial(hud, { flag: 'viyat-tut-stars', title: 'Stargazing', steps: [
    { h: 'Stargazing', p: '<p>You are at the eyepiece of the telescope, looking at the real night sky: the stars are where they are in the sky over Earth, as bright and as coloured as they look.</p><p>Five rounds, each naming a constellation.</p>' },
    { h: 'Find it', p: '<p>Drag the sky, or use <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> (or the arrows) to move the telescope; it drifts on a little when you let go. The wheel zooms. The card shows the shape to look for.</p><p>North is up and east is to the left, as the sky looks when you face it.</p>' },
    { h: 'Centre it', p: '<p>Bring the constellation to the middle of the field, inside the ring, and hold it there for a moment. The quicker the more points (up to 100 a round). Stuck? <kbd>Space</kbd> points the way, for 15 points.</p><p><kbd>H</kbd> shows this again, <kbd>Esc</kbd> leaves.</p>' },
  ] });

  // the telescope: where it points (degrees), its drift, the field's radius (degrees) and the round
  const T = { ra: 0, dec: 0, vra: 0, vdec: 0, fov: 30, fovT: 30, base: 30 };
  let st = null, drag = null, W = 0, H = 0, dpr = 1;
  const keys = new Set();
  const fresh = () => ({ round: 0, score: 0, found: 0, order: shuffle(FIG.slice()).slice(0, ROUNDS), t: 0, hold: 0, hint: false, phase: 'seek', pt: 0, over: false, gained: 0, times: [] });
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const target = () => st.order[st.round];

  function nextRound() {
    const f = target(); st.t = 0; st.hold = 0; st.hint = false; st.phase = 'seek'; st.pt = 0;
    T.base = Math.max(22, f.reach * 1.35); T.fovT = T.base;
    // start somewhere 45 to 80 degrees away from it
    for (let k = 0; k < 40; k++) { const ra = Math.random() * 360, dec = (Math.random() * 2 - 1) * 75, a = Math.acos(Math.min(1, dot(vec(ra, dec), f.mid))) / D2R; if (a > 45 && a < 80) { T.ra = ra; T.dec = dec; break; } }
    T.vra = T.vdec = 0;
    $('.sg-name').textContent = f.name; $('.sg-round').textContent = `round ${st.round + 1} of ${ROUNDS}`; drawShape(f); flash('');
    publish();
  }
  function publish() { $('.sg-score').textContent = `${st.score} points`; const b = records.gameBest('stars'); $('.sg-best').textContent = b ? `best ${b.v}` : ''; }

  // ---------- the sky on the canvas ----------
  function size() { dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth * dpr; H = cv.clientHeight * dpr; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } }
  // the eyepiece's frame: its centre and radius on the canvas, the axes about where it points, and the scale
  function view() {
    const R = Math.min(W, H) * 0.47, a = T.ra * D2R, d = T.dec * D2R;
    const c = vec(T.ra, T.dec), e = [-Math.sin(a), Math.cos(a), 0], n = [-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)];
    return { cx: W / 2, cy: H / 2 + 10 * dpr, R, c, e, n, k: R / (2 * Math.tan(T.fov * D2R / 2)) };
  }
  // a direction to the canvas (stereographic about the centre; east to the left), or null if behind
  function proj(V, p) { const z = dot(p, V.c); if (z < 0.2) return null; const s = V.k * 2 / (1 + z); return [V.cx - dot(p, V.e) * s, V.cy - dot(p, V.n) * s]; }
  function draw() {
    size(); const V = view(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.beginPath(); ctx.arc(V.cx, V.cy, V.R, 0, Math.PI * 2); ctx.clip();
    const bg = ctx.createRadialGradient(V.cx, V.cy, 0, V.cx, V.cy, V.R); bg.addColorStop(0, '#05070b'); bg.addColorStop(1, '#020203'); ctx.fillStyle = bg; ctx.fillRect(V.cx - V.R, V.cy - V.R, V.R * 2, V.R * 2);
    // the figure's lines, once found (drawn under the stars)
    const f = st && target();
    if (f && st.phase === 'found') {
      const a = Math.min(1, st.pt / 0.6); ctx.strokeStyle = `rgba(255,178,0,${0.75 * a})`; ctx.lineWidth = 1.4 * dpr; ctx.beginPath();
      for (const run of f.runs) { let first = true; for (const i of run) { const q = proj(V, SKY[i].p); if (!q) { first = true; continue; } if (first) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); first = false; } }
      ctx.stroke();
    }
    // the stars: sized and faded by magnitude, bright ones with a small halo; zooming in shows a little more
    const zoom = Math.sqrt(30 / T.fov);
    for (const s of SKY) {
      const q = proj(V, s.p); if (!q) continue; const [x, y] = q; if ((x - V.cx) ** 2 + (y - V.cy) ** 2 > V.R * V.R * 1.02) continue;
      const r = Math.max(0.55, (3.1 - s.m * 0.5) * zoom) * dpr, al = Math.min(1, Math.max(0.28, 1.25 - s.m * 0.17));
      if (s.m < 1.6) { const h = ctx.createRadialGradient(x, y, 0, x, y, r * 4.5); h.addColorStop(0, `rgba(${s.col},${0.28 * al})`); h.addColorStop(1, `rgba(${s.col},0)`); ctx.fillStyle = h; ctx.fillRect(x - r * 4.5, y - r * 4.5, r * 9, r * 9); }
      ctx.fillStyle = `rgba(${s.col},${al})`; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    if (f && st.phase === 'found') { const q = proj(V, f.mid); if (q) { ctx.font = `${Math.round(30 * dpr)}px 'Instrument Serif', Georgia, serif`; ctx.textAlign = 'center'; ctx.fillStyle = `rgba(255,255,255,${Math.min(1, st.pt / 0.6)})`; ctx.fillText(f.name, q[0], q[1] + V.R * 0.62 > V.cy + V.R * 0.8 ? V.cy + V.R * 0.8 : q[1] + V.R * 0.62); } }
    // the eyepiece: a soft dark edge, a faint reticle, the ring to centre inside (filling as you hold)
    const vg = ctx.createRadialGradient(V.cx, V.cy, V.R * 0.72, V.cx, V.cy, V.R); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.8, 'rgba(0,0,0,0.45)'); vg.addColorStop(1, 'rgba(0,0,0,0.95)'); ctx.fillStyle = vg; ctx.fillRect(V.cx - V.R, V.cy - V.R, V.R * 2, V.R * 2);
    ctx.strokeStyle = 'rgba(255,90,60,0.22)'; ctx.lineWidth = 1 * dpr; ctx.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(V.cx + dx * V.R * 0.12, V.cy + dy * V.R * 0.12); ctx.lineTo(V.cx + dx * V.R * 0.9, V.cy + dy * V.R * 0.9); } ctx.stroke();
    const ring = lockR() * V.k * D2R; // (degrees to pixels near the centre)
    ctx.strokeStyle = 'rgba(255,178,0,0.35)'; ctx.lineWidth = 1.2 * dpr; ctx.beginPath(); ctx.arc(V.cx, V.cy, ring, 0, Math.PI * 2); ctx.stroke();
    if (st && st.hold > 0) { ctx.strokeStyle = 'rgba(255,178,0,0.95)'; ctx.lineWidth = 3 * dpr; ctx.beginPath(); ctx.arc(V.cx, V.cy, ring, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, st.hold / LOCK)); ctx.stroke(); }
    // a hint: an arrow at the rim toward it
    if (f && st.hint && st.phase === 'seek') {
      const x = dot(f.mid, V.e), y = dot(f.mid, V.n), a = Math.atan2(-y, -x), rr = V.R * 0.8, px = V.cx + Math.cos(a) * rr, py = V.cy + Math.sin(a) * rr;
      ctx.fillStyle = 'rgba(255,178,0,0.9)'; ctx.beginPath(); ctx.moveTo(px + Math.cos(a) * 16 * dpr, py + Math.sin(a) * 16 * dpr); ctx.lineTo(px + Math.cos(a + 2.5) * 12 * dpr, py + Math.sin(a + 2.5) * 12 * dpr); ctx.lineTo(px + Math.cos(a - 2.5) * 12 * dpr, py + Math.sin(a - 2.5) * 12 * dpr); ctx.fill();
    }
    ctx.restore();
    // the eyepiece's barrel: a dark ring with a thin bright edge
    ctx.strokeStyle = '#1a1b1d'; ctx.lineWidth = 10 * dpr; ctx.beginPath(); ctx.arc(V.cx, V.cy, V.R + 5 * dpr, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1 * dpr; ctx.beginPath(); ctx.arc(V.cx, V.cy, V.R + 10 * dpr, 0, Math.PI * 2); ctx.stroke();
    const rh = ((T.ra % 360) + 360) % 360 / 15; $('.sg-read').textContent = `RA ${Math.floor(rh)}h ${String(Math.floor(rh % 1 * 60)).padStart(2, '0')}m · Dec ${T.dec >= 0 ? '+' : '−'}${Math.abs(T.dec).toFixed(1)}° · field ${(T.fov * 2).toFixed(0)}°`;
  }
  // how close to the middle counts: a fraction of the field (degrees)
  const lockR = () => Math.max(2.5, T.fov * 0.16);
  // the card: the figure's shape on its own (north up, east left), fitted to the card
  function drawShape(f) {
    const c = $('.sg-shape'), x = c.getContext('2d'), w = c.width; x.clearRect(0, 0, w, w); x.fillStyle = '#05070b'; x.fillRect(0, 0, w, w);
    const a = f.ra * D2R, d = f.dec * D2R, e = [-Math.sin(a), Math.cos(a), 0], n = [-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)];
    const pts = new Map(); for (const i of f.all) { const p = SKY[i].p, z = dot(p, f.mid), s = 2 / (1 + z); pts.set(i, [-dot(p, e) * s, -dot(p, n) * s]); }
    let m = 0; for (const [u, v] of pts.values()) m = Math.max(m, Math.abs(u), Math.abs(v)); const k = (w / 2 - 14) / (m || 1);
    const P = (i) => [w / 2 + pts.get(i)[0] * k, w / 2 + pts.get(i)[1] * k];
    x.strokeStyle = 'rgba(255,178,0,0.7)'; x.lineWidth = 1.2; x.beginPath(); for (const run of f.runs) run.forEach((i, j) => { const [u, v] = P(i); if (j) x.lineTo(u, v); else x.moveTo(u, v); }); x.stroke();
    for (const i of f.all) { const [u, v] = P(i), r = Math.max(1, 2.8 - SKY[i].m * 0.45); x.fillStyle = '#fff'; x.beginPath(); x.arc(u, v, r, 0, Math.PI * 2); x.fill(); }
  }

  // ---------- each frame ----------
  function frame(dt, s) {
    if (!st) return; dt = Math.min(dt, 0.05);
    const live = !tut.isOpen && !st.over; if (!live) keys.clear();
    // the drive: keys push the telescope, friction lets it coast to a stop (a drag moves it directly)
    const ax = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0), ay = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const acc = T.fov * 2.2; T.vra += ax * acc * dt; T.vdec += ay * acc * dt;
    const top = T.fov * 1.1, sp = Math.hypot(T.vra, T.vdec); if (sp > top) { T.vra *= top / sp; T.vdec *= top / sp; }
    if (!drag) { const fr = Math.exp(-dt * (ax || ay ? 1.2 : 2.6)); T.vra *= fr; T.vdec *= fr; }
    else { T.vra *= Math.exp(-dt * 12); T.vdec *= Math.exp(-dt * 12); }
    if (!drag) move(T.vra * dt, T.vdec * dt);
    T.fov += (T.fovT - T.fov) * Math.min(1, dt * 6);
    if (live) {
      const f = target();
      if (st.phase === 'seek') {
        st.t += dt; if (st.t > 25 && !st.hint) { st.hint = true; } // after a while it points the way anyway (for free)
        const off = Math.acos(Math.min(1, dot(vec(T.ra, T.dec), f.mid))) / D2R, fits = f.reach < T.fov * 1.15;
        if (off < lockR() && fits) { st.hold += dt; if (st.hold >= LOCK) found(); } else st.hold = Math.max(0, st.hold - dt * 2);
        $('.sg-time').textContent = `${st.t.toFixed(1)} s`;
      } else if (st.phase === 'found') {
        st.pt += dt; // the telescope settles on it
        const k = Math.min(1, dt * 3); T.ra += (((f.ra - T.ra + 540) % 360) - 180) * k; T.dec += (f.dec - T.dec) * k; T.vra = T.vdec = 0;
        if (st.pt > 2.6) { if (st.round + 1 >= ROUNDS) end(); else { st.round++; nextRound(); } } // (the last stays drawn under the result)
      }
    }
    draw();
  }
  // move the telescope by (east, north) degrees on the sky
  function move(de, dn) { T.dec = Math.max(-89, Math.min(89, T.dec + dn)); T.ra = (T.ra + de / Math.max(0.08, Math.cos(T.dec * D2R)) + 360) % 360; }
  function found() {
    const f = target(), pts = Math.max(10, Math.round(100 - Math.max(0, st.t - 4) * 3)) - (st.hint === 'paid' ? 15 : 0);
    st.phase = 'found'; st.pt = 0; st.hold = 0; st.score += Math.max(5, pts); st.found++; if (st.found === 5) ach('hopper'); st.times.push(st.t);
    sound('right'); flash(`+${Math.max(5, pts)}`, 'big'); onTask('gaze1'); publish();
  }
  function end() {
    st.over = true; const better = records.setGameBest('stars', st.score);
    if (st.score >= 350) onTask('gaze350');
    $('.ck-end').hidden = false; $('.sg-end-t').textContent = `${st.score} points`;
    const avg = st.times.reduce((a, b) => a + b, 0) / st.times.length;
    $('.sg-end-s').textContent = `${st.found} constellations · ${avg.toFixed(1)} s each on average${better ? ' · your best night' : ` · best ${records.gameBest('stars').v}`}`;
  }
  function flash(text, cls = '') { const f = $('.ck-flash'); f.textContent = text; f.className = 'ck-flash serif ' + cls; if (text) { void f.offsetWidth; f.classList.add('go'); } }
  $('.sg-again').addEventListener('click', (e) => { e.currentTarget.blur(); start(); });
  $('.sg-leave').addEventListener('click', () => stop());

  // ---------- input ----------
  const PASS = new Set(['Slash', 'F1', 'KeyN', 'KeyL', 'KeyP']);
  addEventListener('keydown', (e) => {
    if (!st || PASS.has(e.code)) return; e.stopImmediatePropagation(); e.preventDefault();
    if (tut.key(e)) return;
    keys.add(e.code);
    if (e.code === 'Escape') stop(); else if (e.code === 'KeyH' && !e.repeat) tut.show(0);
    else if (e.code === 'Space' && !e.repeat && st.phase === 'seek' && !st.over && !st.hint) st.hint = 'paid';
    else if (e.code === 'KeyR' && !e.repeat && st.over) start();
  }, true);
  addEventListener('keyup', (e) => { if (st) keys.delete(e.code); }, true);
  addEventListener('blur', () => keys.clear());
  hud.addEventListener('pointerdown', (e) => { if (tut.isOpen || e.target.closest('button, .tut, .ck-end')) return; drag = [e.clientX, e.clientY, performance.now()]; hud.classList.add('drag'); try { hud.setPointerCapture(e.pointerId); } catch {} });
  hud.addEventListener('pointermove', (e) => {
    if (!drag) return; const V = view(), k = V.k * D2R / dpr, dx = e.clientX - drag[0], dy = e.clientY - drag[1], now = performance.now(), dtm = Math.max(1, now - drag[2]) / 1000;
    // the sky follows the pointer: dragging right brings the east (left) side into the middle
    move(dx / k, dy / k); T.vra = T.vra * 0.5 + dx / k / dtm * 0.5; T.vdec = T.vdec * 0.5 + dy / k / dtm * 0.5; drag = [e.clientX, e.clientY, now];
  });
  const endDrag = () => { if (!drag) return; if (performance.now() - drag[2] > 80) T.vra = T.vdec = 0; drag = null; hud.classList.remove('drag'); };
  hud.addEventListener('pointerup', endDrag); hud.addEventListener('pointercancel', endDrag);
  hud.addEventListener('wheel', (e) => { if (!st) return; e.preventDefault(); T.fovT = Math.max(T.base * 0.55, Math.min(T.base * 1.6, T.fovT * Math.exp(e.deltaY * 0.0012))); }, { passive: false });

  // ---------- start and stop ----------
  function start() {
    st = fresh(); hud.hidden = false; $('.ck-end').hidden = true; document.body.classList.add('playing'); keys.clear(); drag = null;
    nextRound(); T.fov = T.fovT;
    if (window.__dbg) window.__dbg.stars = { T, FIG, found, get st() { return st; }, point(id) { const f = FIG.find((g) => g.id === id) || target(); T.ra = f.ra; T.dec = f.dec; T.vra = T.vdec = 0; }, tut }; // tests only
    tut.maybe(); toast('Stargazing · find each constellation and centre it', { ms: 2600 });
  }
  function stop() { if (!st) return; if (!st.over && st.found) records.setGameBest('stars', st.score); st = null; hud.hidden = true; document.body.classList.remove('playing'); if (tut.isOpen) tut.close(); drag = null; }
  return { start, stop, frame, get active() { return !!st; } };
}
