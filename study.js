'use strict';
const fs=require('node:fs'),path=require('node:path');
const R=require('./rosette'),plot=require('./render');
function save(file,text){fs.writeFileSync(path.join(__dirname,file),text.trimEnd()+'\n')}
const batch=R.series(R.parse(R.example()));
const Shaft=require('./shaft');
save('shaft-input.csv',Shaft.example());
save('shaft-readings.csv',Shaft.csv(Shaft.parse(Shaft.example()),R.defaults.nu));
save('sample-load.csv',R.example());
save('results.csv',R.seriesCsv(batch));
save('stress.svg',plot.sheet(R.analyze(),0));
save('trace.svg',plot.history(batch,batch.peak));
const list=['increment_deg,condition_inf,err_sx_MPa,err_sy_MPa,err_txy_MPa,bound_D_ue,vm_upper_MPa'];
for(let t=2;t<=85;t++){
  const angles=[0,t,2*t,135];
  const a=R.analyze({angles,values:R.readings([535,-115,520],angles)});
  list.push([t,a.cal.condition,...a.cal.error,a.cal.bound,a.upper].map(v=>Number(v.toFixed(9))).join(','));
}
save('angle-study.csv',list.join('\n'));
console.log('Load peak',batch.points[batch.peak].time,'s | largest residual',batch.points[batch.worst].time,'s | flags',batch.flags);
