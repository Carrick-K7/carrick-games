// Art-space registration shared by the offline build and the animated models.
// Values are offsets within each virtual prop (Y up, negative Z toward screen).
// Extra optics and the unmodified iron sight share the same camera axis.
// First person, in prop space. hand = support Z, palm = [X,Y,pitch],
// wrist = [Y,Z,pitch]. cuff is wrist extension relative to the grasp.
// Offsets use thousandths, angles use radians.
export const rigs={
 0:{end:631,bore:13,iron:64.1,hand:-311,eye:103,optic:[59,-76],lift:12,cap:612,palm:[0,24],wrist:[31,17,-.22]},
 1:{end:529,bore:24,iron:70,hand:-297,eye:88,optic:[56,-141],lift:25,posts:[-459,-62],rail:47,palm:[0,32],wrist:[39,-15,-.84],cuff:.55},
 2:{end:779,bore:35,iron:94,hand:-438,eye:74,optic:[72,-98],factory:108,palm:[0,0],wrist:[8,5,-.075]},
 3:{end:276,bore:20,iron:49,hand:26,eye:111,optic:[45,-47],posts:[-263,-35],rail:34,palm:[8,18,-.28],wrist:[14,9,-.076]},
 5:{end:877,bore:36,iron:59.1,hand:-428,eye:132,optic:[68,-329],factory:84,palm:[1,52],wrist:[42,-22,-.91],cuff:.72},
 6:{end:802,bore:32,iron:67,hand:-427,eye:71,optic:[58,-261],lift:15,posts:[-766,-75],rail:48,palm:[0,32],wrist:[32,-20,-.8],cuff:.62},
 7:{end:766,bore:29,iron:89,hand:-381,eye:95,optic:[74,-208],lift:18,palm:[0,0],wrist:[2,0]},
 8:{end:432,bore:32,iron:76,hand:-174,eye:65,optic:[55,-110],lift:24,palm:[0,23],wrist:[0,0]},
 9:{end:233,bore:35,iron:68,hand:34,eye:94,optic:[55,-74],palm:[0,8],wrist:[0,0,0]},
 13:{end:639,bore:21,iron:93,hand:-319,eye:72,optic:[74,-113],posts:[-392,-22],rail:56,cap:558,palm:[0,17],wrist:[10,-3,-.28]},
 14:{end:574,bore:26,iron:100,hand:-267,eye:70,optic:[61,-75],lift:7,posts:[-351,-31],cap:544,palm:[0,22],wrist:[16,8,-.23]},
 15:{end:491,bore:14,iron:76,hand:-186,eye:44,optic:[61,-78],factory:91,posts:[-229,-33],rail:42,cap:441,palm:[0,0],wrist:[2,1]},
 16:{end:316,bore:38,iron:102,hand:-188,eye:84,optic:[83,-78],posts:[-268,-17],rail:70,cap:299,palm:[0,14],wrist:[17,5,-.1]},
 17:{end:269,bore:10,iron:98,hand:-157,eye:67,optic:[83,-103],factory:114,posts:[-191,-40],rail:64,cap:217,palm:[0,0],wrist:[19,-8,-.13]},
 18:{end:754,bore:19,iron:88,hand:-371,eye:56,optic:[70,-107],factory:101,posts:[-515,-13],rail:55,cap:694,palm:[0,16],wrist:[9,-4,-.18]},
 19:{end:633,bore:15,iron:76,hand:-238,eye:49,optic:[61,-103],factory:106,posts:[-310,-3],rail:48,cap:551,palm:[0,11],wrist:[15,-3,-.19]},
 20:{end:932,bore:39,iron:119,hand:-416,eye:49,optic:[90,-90],lift:11,factory:133,posts:[-619,-9],cap:867,palm:[0,0],wrist:[0,0]}
}
