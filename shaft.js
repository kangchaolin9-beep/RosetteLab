'use strict';
const ShaftReadings=(()=>{
  // Selected columns from TorqueLine's three-segment example.
  function example(){
    return ['segment,outer_mm,inner_mm,G_GPa,internal_Nm,outer_MPa',
      '1,42,18,80,210,14.939831823','2,36,16,80,120,13.631033984',
      '3,30,0,80,160,30.180492912'].join('\n')+'\n';
  }
  function parse(text){
    const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
    const header=lines.shift().split(',').map(s=>s.trim());
    const keys=['segment','outer_mm','inner_mm','G_GPa','internal_Nm','outer_MPa'];
    const cols=keys.map(k=>header.indexOf(k));
    if(cols.some(i=>i<0)||new Set(header).size!==header.length)throw Error('请载入 TorqueLine 的轴段表，表头需包含样例中的六个字段。');
    if(!lines.length||lines.length>6)throw Error('轴段表需包含 1 到 6 段。');
    return lines.map((line,i)=>{
      const cells=line.split(',').map(s=>s.trim());
      const nums=cols.map(j=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(cells[j])?Number(cells[j]):NaN);
      const [segment,D,d,G,T,measured]=nums;
      if(cells.length!==header.length||!nums.every(Number.isFinite)||segment!==i+1||
        D<2||D>500||d<0||D-d<.1-1e-8||G<.5||G>300||Math.abs(T)>1e6)
        throw Error(`请检查第 ${i+2} 行的轴段序号、材料和尺寸。`);
      const J=Math.PI*(D**4-d**4)/32;
      const tau=1000*T*(D/2)/J;
      if(Math.abs(tau-measured)>1e-7+1e-6*Math.abs(tau))
        throw Error(`第 ${i+2} 行外缘应力与尺寸和内扭矩不符。`);
      return {segment,D,d,G,T,tau,gamma:1000*tau/G};
    });
  }
  function toInputs(segment,nu){
    if(!Number.isFinite(nu)||nu<=-1||nu>=.5)throw Error('请先填写有效泊松比。');
    const {G,gamma}=segment;
    const E=2*G*(1+nu);
    if(E<.01||E>1200||Math.abs(gamma/2)>50000)
      throw Error('该轴段的材料或应变超出单点分析范围，请检查轴段和模型。');
    // D remains blank. A synthetic D would not be an independent check.
    return {angles:[0,45,90,135],values:[0,gamma/2,0,null],E,nu};
  }
  function csv(segments,nu){
    const header='segment,internal_Nm,G_GPa,E_GPa,nu,tau_MPa,gamma_ue,A_ue,B_ue,C_ue,predicted_D_ue';
    return [header,...segments.map(s=>{
      const p=toInputs(s,nu);
      return [s.segment,s.T,s.G,p.E,nu,s.tau,s.gamma,...p.values.slice(0,3),-s.gamma/2]
        .map(v=>Number(v.toPrecision(12))).join(',');
    })].join('\n')+'\n';
  }
  return {example,parse,toInputs,csv};
})();
if(typeof module!=='undefined')module.exports=ShaftReadings;
