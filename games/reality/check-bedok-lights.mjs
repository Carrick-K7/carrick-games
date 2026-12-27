import {checkHeads} from './qa/hubs-lights.mjs'

// Exercise an ordinary left and right turn, and both through services.
checkHeads('84009',{x:12076.4,z:2737.7},['7','14','60','69'].map(no=>[no,0,-.24]))
