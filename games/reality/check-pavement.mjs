import {execFileSync} from 'node:child_process'
for(const model of ['e200','carrera','jazz']){
 execFileSync(process.execPath,['audit-pavement.mjs','--check',model],{stdio:'inherit'})
}
