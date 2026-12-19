import {audit} from '../src/balance.ts'
import {Supply} from '../src/supply.ts'
const w={supply:new Supply(),people:{length:536},cars:{length:196},lots:{length:432}}
for(let k=0;k<3;k++){
console.time('audit')
let {first,last,service,debt,errors,checks,min,arrived,disrupted,recovered}=audit(w,k)
console.timeEnd('audit')
console.log({first,last,service,debt,errors,checks,min,arrived,disrupted,recovered})
}
