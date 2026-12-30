'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const R=require('./rosette');
const S=require('./shaft');
const near=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<=tol,`${x} differs from ${y}`);
test('rectangular gauges recover engineering shear and plane stress',()=>{
  const a=R.analyze();
  near(a.ex,535);near(a.ey,-115);near(a.gamma,520);near(a.ez,-180);
  near(a.sx,110);near(a.sy,10);near(a.tau,40);
  near(a.vm,Math.sqrt(15900));near(a.high+a.low,120);near(a.high*a.low,-500);
});
test('delta gauges agree with a closed-form reconstruction',()=>{
  const angles=[0,60,120,90],values=[200,300,-60,null],a=R.analyze({angles,values});
  near(a.ex,200);near(a.ey,(2*(300-60)-200)/3);near(a.gamma,2*(300+60)/Math.sqrt(3));
  assert.equal(a.flagged,null);assert.equal(a.residual,null);
  near(a.pred,a.ey);
});
test('uniaxial stress includes transverse strain and zero transverse stress',()=>{
  const a=R.analyze({values:[500,175,-150,175]});
  near(a.sx,100);near(a.sy,0);near(a.tau,0);near(a.vm,100);
  near(a.theta,0);near(a.absShear,50);
});
test('pure shear directions, traction sign and a clockwise Mohr rotation',()=>{
  const a=R.analyze({values:[0,650,0,-650]});
  near(a.tau,100);near(a.high,100);near(a.low,-100);near(a.theta,45);
  near(R.plane(a,0).shear,100);near(R.plane(a,45).normal,100);
  near(R.plane(a,90).shear,-100);near(a.vm,Math.sqrt(3)*100);
  near(R.analyze({values:[0,-650,0,650]}).theta,-45);
});
test('repeated in-plane principal stresses do not have a unique axis',()=>{
  const a=R.analyze({values:[350,350,350,350]});
  assert.equal(a.theta,null);near(a.radius,0);near(a.absShear,50);near(a.vm,100);
  const b=R.analyze({values:[0,0,0,0],tolerance:0});
  near(b.upper,0);assert.equal(b.theta,null);assert.equal(b.flagged,false);
});
test('3D maximum shear considers the out-of-plane zero for compression',()=>{
  const a=R.principal(-120,-70,0);
  near(a.absShear,60);near(a.radius,25);
  const b=R.principal(-100,70,0);near(b.absShear,b.radius);
});
test('the D channel does not change the ABC solution',()=>{
  const a=R.analyze(),b=R.analyze({values:[535,470,-115,1250]});
  near(a.vm,b.vm);near(a.theta,b.theta);
  near(a.pred,-50);near(a.cal.bound,20);near(a.residual,4);
  assert.equal(a.flagged,false);assert.equal(b.flagged,true);
  assert.equal(R.analyze({values:[535,470,-115,-30]}).flagged,false);
});
test('direction equivalence under 180 degrees and ABC permutations',()=>{
  const a=R.analyze(),b=R.analyze({angles:[-90,180,225,-45],values:[-115,535,470,-46]});
  for(const k of ['sx','sy','tau','vm','theta','pred','residual'])near(a[k],b[k]);
  near(a.cal.bound,b.cal.bound);
});
test('stress invariants and direct traction at 361 rotations',()=>{
  const a=R.analyze(), p=R.plane(a,a.theta);
  near(p.normal,a.high);near(p.shear,0);
  for(let t=-180;t<=180;t++){
    const {normal,shear,other}=R.plane(a,t);
    const c=Math.cos(t*Math.PI/180),s=Math.sin(t*Math.PI/180);
    const x=a.sx*c+a.tau*s,y=a.tau*c+a.sy*s;
    near(normal,x*c+y*s);near(shear,-x*s+y*c);
    near(normal+other,a.sx+a.sy);near(normal*other-shear*shear,a.sx*a.sy-a.tau*a.tau);
    near(Math.hypot(normal-a.center,shear),a.radius);
    near(R.principal(normal,other,shear).vm,a.vm);
  }
});
test('gauge angle clustering enlarges measurement error bounds',()=>{
  const wide=R.prepare(),tight=R.prepare({angles:[0,5,10,90]});
  assert.ok(tight.condition>40*wide.condition);
  assert.ok(tight.bound>60*wide.bound);assert.ok(tight.error[1]>100*wide.error[1]);
  assert.throws(()=>R.prepare({angles:[0,45,180,135]}));
  assert.throws(()=>R.prepare({angles:[0,.00001,.00002,90]}));
});
test('500 random load states from the compliance matrix invert correctly',()=>{
  let seed=23;
  const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
  for(let i=0;i<500;i++){
    const E=100+120*rand(),nu=rand()*.45,sx=400*rand()-200,sy=400*rand()-200,t=100*rand()-50;
    const angles=[rand()*28,39+rand()*18,80+rand()*37,135+rand()*45];
    const values=angles.map(deg=>{
      const c=Math.cos(deg*Math.PI/180),s=Math.sin(deg*Math.PI/180);
      const normal=sx*c*c+sy*s*s+2*t*c*s;
      return (normal-nu*(sx+sy-normal))*1000/E;
    });
    const a=R.analyze({E,nu,values,angles,tolerance:0});
    near(a.sx,sx);near(a.sy,sy);near(a.tau,t);near(a.residual,0);near(a.upper,a.vm);
    near(a.vm,Math.sqrt(sx*sx+sy*sy-sx*sy+3*t*t));
    assert.equal(a.flagged,false);
  }
});
test('error bounds enclose every perturbed reading and the maximum is attained',()=>{
  const base=R.analyze(),max=[0,0,0];let vm=0;
  for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++)for(let k=-5;k<=5;k++){
    const a=R.analyze({values:[535+i,470+j,-115+k,-50],tolerance:0});
    vm=Math.max(vm,a.vm);
    ['sx','sy','tau'].forEach((key,t)=>max[t]=Math.max(max[t],Math.abs(a[key]-base[key])));
  }
  near(base.upper,vm);
  max.forEach((v,i)=>near(base.cal.error[i],v));
});
test('time history distinguishes load peak from a separate gauge residual',()=>{
  const batch=R.series(R.parse('\uFEFF'+R.example().replaceAll('\n','\r\n')));
  assert.equal(batch.points.length,121);assert.equal(batch.flags,5);assert.equal(batch.checked,121);
  near(batch.points[batch.peak].time,4.6);near(batch.points[batch.worst].time,8.7);
  const rows=R.seriesCsv(batch).trim().split('\n');
  assert.equal(rows.length,122);assert.ok(rows.every(row=>row.split(',').length===19));
});
test('a missing D measurement stays missing and invalid data are refused',()=>{
  const head='time_s,A_ue,B_ue,C_ue,D_ue\n';
  const batch=R.series(R.parse(head+'0,1,2,3,\n1,3,4,5,'));
  assert.equal(batch.checked,0);assert.equal(batch.worst,null);
  assert.ok(R.seriesCsv(batch).trim().endsWith(',20,'));
  for(const bad of ['0,1,2,3,4\n0,1,2,3,4','-1,1,2,3,4\n1,2,3,4,5',
    '0,1,2,3\n1,2,3,4','0,1,2,,\n1,2,3,4,','0,50001,2,3,4\n1,2,3,4,5','0,=1+1,2,3,4\n1,2,3,4,5'])
    assert.throws(()=>R.parse(head+bad));
});
test('non-finite measurements, invalid angles and elastic data are rejected',()=>{
  for(const a of [{values:[0,0,Infinity,0]},{values:[null,0,2,1]},{values:[0,1,2]},
    {angles:[0,1,2,999]},{E:-1},{nu:.5},{nu:-1},{tolerance:-.1}])
    assert.throws(()=>R.analyze(a));
});
test('equal stresses and missing D data render without invalid coordinates',()=>{
  const V=require('./render'),a=R.analyze({values:[350,350,350,null]});
  const b=R.series([0,1].map(time=>({time,values:[0,0,0,null]})),{tolerance:0});
  for (const compact of [true,false]){
    const img=V.diagram(a,60,compact),trace=V.history(b,1,compact);
    assert.doesNotMatch(img+trace,/NaN|Infinity|undefined/);
    assert.match(img,/退化为点/);assert.match(trace,/未提供 D 片读数/);
  }
});
test('history pointer mapping follows elapsed time including unequal intervals',()=>{
  const V=require('./render');
  const b=R.series([2,4,12].map(time=>({time,values:[120,30,-35,-1]})));
  for(const compact of [true,false]){
    const svg=V.history(b,1,compact);
    const w=Number(svg.match(/viewBox="0 0 (\d+)/)[1]);
    const x=Number(svg.match(/<line x1="([^"]+)" y1="16"/)[1]);
    near(V.timeFraction(x/w,compact),.2);
  }
});
test('TorqueLine positions round-trip through a rectangular rosette and a free D channel',()=>{
  const shaft=S.parse('\uFEFF'+S.example().replaceAll('\n','\r\n'));
  for(const s of shaft)for(const nu of [-.2,.15,.3,.49]){
    const a=R.analyze(S.toInputs(s,nu));
    near(a.tau,s.tau);near(a.gamma,s.gamma);near(a.pred,-s.gamma/2);
    near(a.sx,0);near(a.sy,0);near(a.vm,Math.sqrt(3)*Math.abs(s.tau));
    assert.equal(a.flagged,null);
  }
  near(shaft[2].tau,30.180492912);near(shaft[2].gamma/2,188.628080702);
  assert.ok(S.csv(shaft,.3).trimEnd().split('\n').every(row=>row.split(',').length===11));
});
test('negative internal torque reverses the ±45 degree gauge signals',()=>{
  const negative=S.parse(S.example().replace('160,30.180492912','-160,-30.180492912'))[2];
  const a=R.analyze(S.toInputs(negative,.3));
  near(a.theta,-45);near(a.tau,-30.180492912);
  assert.ok(a.values[1]<0&&a.pred>0);
});
test('mixed units, duplicate sections and singular shafts are rejected',()=>{
  for(const text of [S.example().replace('160,30.18','16,30.18'),S.example().replace('2,36,','1,36,'),
    S.example().replace('42,18','42,42'),S.example().replace('80,210','NaN,210'),R.example()])
    assert.throws(()=>S.parse(text));
  assert.throws(()=>S.toInputs(S.parse(S.example())[0],.5));
  assert.throws(()=>S.toInputs({G:80,gamma:150000},.3));
});
