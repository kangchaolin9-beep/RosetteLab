'use strict';
const Rosette=(()=>{
  const rad=Math.PI/180;
  const defaults=Object.freeze({E:200,nu:.3,tolerance:5,
    angles:Object.freeze([0,45,90,135]),values:Object.freeze([535,470,-115,-46])});
  const dot=(a,b)=>a.reduce((sum,value,i)=>sum+value*b[i],0);
  const sumabs=row=>row.reduce((total,v)=>total+Math.abs(v),0);
  const norm=a=>Math.max(...a.map(sumabs));
  const mul=(a,v)=>a.map(row=>dot(row,v));
  const rowTimes=(v,a)=>a[0].map((_,i)=>dot(v,a.map(row=>row[i])));
  function direction(theta){
    if(!Number.isFinite(theta))throw Error('方向角须为有限数值。');
    const c=Math.cos(rad*theta),s=Math.sin(rad*theta);
    return [c*c,s*s,s*c]; // third column multiplies engineering shear strain
  }
  function inverse(a){
    const m=a.map((row,i)=>row.concat([0,1,2].map(j=>i===j?1:0)));
    for(let i=0;i<3;i++){
      let best=i;
      for(let j=i+1;j<3;j++)if(Math.abs(m[j][i])>Math.abs(m[best][i]))best=j;
      [m[i],m[best]]=[m[best],m[i]];
      const pivot=m[i][i];
      if(Math.abs(pivot)<1e-12)throw Error('A、B、C 的方向重复或过于接近，无法可靠求解。');
      m[i]=m[i].map(x=>x/pivot);
      for(let j=0;j<3;j++){
        if(j===i)continue;
        const f=m[j][i];
        m[j]=m[j].map((x,k)=>x-f*m[i][k]);
      }
    }
    return m.map(row=>row.slice(3));
  }
  function checkValues(values){
    if(!Array.isArray(values)||values.length!==4||
        values.some((v,i)=>!(i===3&&v===null)&&(!Number.isFinite(v)||Math.abs(v)>50000)))
      throw Error('A、B、C 必须填数，D 可空。每片读数须在 ±50,000 με 之内。');
  }
  function prepare(options={}){
    const {angles,E,nu,tolerance}=Object.assign({},defaults,options);
    if(!Array.isArray(angles)||angles.length!==4||angles.some(t=>!Number.isFinite(t)||Math.abs(t)>360))
      throw Error('请给四个方向填写 −360° 至 360° 的数值。');
    if(!Number.isFinite(E)||E<.01||E>1200)throw Error('弹性模量应在 0.01 至 1,200 GPa 内。');
    if(!Number.isFinite(nu)||nu<=-1||nu>=.5)throw Error('各向同性稳定材料要求 −1 < ν < 0.5。');
    if(!Number.isFinite(tolerance)||tolerance<0||tolerance>5000)
      throw Error('每片误差限应在 0 至 5,000 με 内。');
    const rows=angles.map(direction),a=rows.slice(0,3),inv=inverse(a);
    const condition=norm(a)*norm(inv);
    if(!Number.isFinite(condition)||condition>1e8)
      throw Error('方向矩阵接近奇异，请拉开 A、B、C 的方向。');
    const coef=E/1000/(1-nu*nu);
    const hooke=[[coef,coef*nu,0],[coef*nu,coef,0],[0,0,E/2000/(1+nu)]];
    const transfer=hooke.map(row=>rowTimes(row,inv));
    const weights=rowTimes(rows[3],inv);
    const error=transfer.map(row=>tolerance*sumabs(row));
    const bound=tolerance*(1+sumabs(weights));
    return {angles:[...angles],E,nu,tolerance,inv,condition,transfer,weights,error,bound};
  }
  function principal(sx,sy,tau){
    const center=(sx+sy)/2,d=(sx-sy)/2;
    const radius=Math.hypot(d,tau);
    const high=center+radius,low=center-radius;
    const flat=radius<=1e-11*Math.max(1,Math.abs(center));
    let theta=flat?null:Math.atan2(tau,d)/(2*rad);
    if(theta!==null&&theta>=90)theta-=180;
    const absShear=(Math.max(high,0)-Math.min(low,0))/2;
    const vm=Math.hypot(center,Math.sqrt(3)*radius);
    return {sx,sy,tau,center,d,radius,high,low,theta,absShear,vm};
  }
  function plane(result,angle){
    if(!Number.isFinite(angle))throw Error('请输入有效面法线方向。');
    const {center,d,tau}=result,c=Math.cos(2*angle*rad),s=Math.sin(2*angle*rad);
    return {angle,normal:center+d*c+tau*s,shear:tau*c-d*s,other:center-d*c-tau*s};
  }
  function at(cal,values){
    checkValues(values);
    const abc=values.slice(0,3),pred=dot(cal.weights,abc);
    const residual=values[3]===null?null:values[3]-pred;
    const slack=64*Number.EPSILON*(1+sumabs(cal.weights)*Math.max(...abc.map(Math.abs)));
    const flagged=residual===null?null:Math.abs(residual)>cal.bound+slack;
    const [ex,ey,gamma]=mul(cal.inv,abc),stress=principal(...mul(cal.transfer,abc));
    const ez=-cal.nu*(stress.sx+stress.sy)*1000/cal.E;
    return {...stress,values:[...values],ex,ey,gamma,ez,pred,residual,flagged};
  }
  function analyze(options={}){
    const cal=prepare(options);
    const a=at(cal,options.values===undefined?defaults.values:options.values);
    // Equivalent stress is a norm of a linear transformation. The maximum
    // over the measurement box occurs at one of its eight vertices.
    let upper=a.vm;
    for(let mask=0;mask<8;mask++){
      const vertex=a.values.slice(0,3).map((v,j)=>v+((mask>>j)&1?1:-1)*cal.tolerance);
      upper=Math.max(upper,principal(...mul(cal.transfer,vertex)).vm);
    }
    return {...a,cal,upper};
  }
  function readings(strains,angles=defaults.angles){
    return angles.map(theta=>dot(direction(theta),strains));
  }
  const header='time_s,A_ue,B_ue,C_ue,D_ue';
  function parse(text){
    const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
    if(lines.shift().trim()!==header)throw Error('CSV 表头须为 '+header+'，D 列可留空。');
    if(lines.length<2||lines.length>5000)throw Error('CSV 需要 2 到 5,000 行采样。');
    let last=-Infinity;
    return lines.map((line,i)=>{
      const cells=line.split(',').map(v=>v.trim());
      const fail=()=>{throw Error(`请检查第 ${i+2} 行的列数、时间递增顺序和应变值。`)};
      if(cells.length!==5)fail();
      const [time,...values]=cells.map((v,j)=>j===4&&!v?null:
        /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(v)?Number(v):NaN);
      if(!Number.isFinite(time)||time<=last||time<0||time>1e9)fail();
      try{checkValues(values)}catch{fail()}
      last=time;
      return {time,values};
    });
  }
  function series(records,options={}){
    if(!records.length)throw Error('暂无采样数据。');
    const cal=prepare(options);
    const points=records.map(({time,values})=>({time,...at(cal,values)}));
    let peak=0,worst=null,flags=0,checked=0;
    points.forEach((s,i)=>{
      if(s.vm>points[peak].vm)peak=i;
      if(s.residual===null)return;
      checked++;
      if(worst===null||Math.abs(s.residual)>Math.abs(points[worst].residual))worst=i;
      if(s.flagged)flags++;
    });
    return {cal,points,peak,worst,flags,checked};
  }
  function example(){
    // Synthetic example: a smooth load cycle and a separate D-channel offset.
    const lines=[header];
    for(let i=0;i<=120;i++){
      const t=i/10, f=Math.sin(Math.PI*t/12)**2, bump=Math.exp(-((t-4.6)**2)/.12);
      const ex=80+430*f+230*bump,ey=-22-100*f-65*bump;
      const gamma=90+400*Math.sin(t*1.09)+120*bump;
      const values=readings([ex,ey,gamma]).map((v,j)=>
        Number((v+1.6*Math.sin(3.17*i+j*1.97)+(j===3&&i>=83&&i<=87?35:0)).toFixed(4)));
      lines.push([t,...values].join(','));
    }
    return lines.join('\n')+'\n';
  }
  function seriesCsv(batch){
    const names=header+',ex_ue,ey_ue,gamma_xy_ue,sx_MPa,sy_MPa,tau_xy_MPa,high_MPa,low_MPa,theta_deg,vm_MPa,pred_D_ue,residual_ue,bound_ue,outside_bound';
    return [names,...batch.points.map(s=>[s.time,...s.values,s.ex,s.ey,s.gamma,s.sx,s.sy,s.tau,s.high,s.low,
      s.theta,s.vm,s.pred,s.residual,batch.cal.bound,s.flagged===null?null:+s.flagged]
      .map(v=>v===null?'':Number(v.toPrecision(12))).join(','))].join('\n')+'\n';
  }
  return {defaults,direction,prepare,readings,principal,plane,analyze,parse,series,example,seriesCsv};
})();
if(typeof module!=='undefined')module.exports=Rosette;
