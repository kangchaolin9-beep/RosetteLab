'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const R=Rosette,P=RosettePlot,n=P.format;
  const narrow=matchMedia('(max-width: 640px), (min-width: 841px) and (max-width: 970px)');
  const cases=[
    {angles:[0,45,90,135],values:[535,470,-115,-46]},
    {angles:[0,60,120,90],strain:[535,-115,520]},
    {angles:[0,45,90,135],values:[0,650,0,-650]},
    {angles:[0,45,90,135],values:[350,350,350,350]},
    {angles:[0,5,10,90],strain:[535,-115,520]}
  ];
  const buttons=document.querySelectorAll('[data-case]');
  const ids=[0,1,2,3];
  let current=null,angle=0,records=null,batch=null,index=0,serial=0;
  let shaft=[],shaftRequest=0;
  $('channels').innerHTML=ids.map(i=>{
    const id='ABCD'[i];
    return `<div class="grid"><b>${id}</b>
      <input type="number" id="a${i}" step="any" min="-360" max="360" required aria-label="${id} 片方向角">
      <input type="number" id="v${i}" step="any" min="-50000" max="50000" aria-label="${id} 片微应变" ${i===3?'placeholder="可空"':'required'}></div>`;
  }).join('');
  const options=()=>({
    E:$('E').valueAsNumber,nu:$('nu').valueAsNumber,tolerance:$('tolerance').valueAsNumber,
    angles:ids.map(i=>$('a'+i).valueAsNumber),
    values:ids.map(i=>i===3&&!$('v3').value&&!$('v3').validity.badInput?null:$('v'+i).valueAsNumber)
  });
  function setValues(values){
    ids.forEach(i=>{
      const v=$('v'+i);
      v.value=values[i]??'';v.readOnly=!!records;
    });
  }
  function mark(i){buttons.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.case)===i)))}
  function clearError(){$('fileError').hidden=true}
  function message(text){$('fileError').textContent=text;$('fileError').hidden=false}
  function setAngle(t) {
    if(!current)return;
    angle=t;
    if(angle>90)angle-=180;
    if(angle< -90)angle+=180;
    $('angle').value=angle;
    $('currentAngle').textContent=n(angle)+'°';
    $('diagram').innerHTML=P.diagram(current,angle,narrow.matches);
    const x=R.plane(current,angle);
    $('resolved').innerHTML=[['正应力 σn',x.normal],['切应力 τnt',x.shear],['垂直面正应力 σt',x.other]]
      .map(([key,v])=>`<span>${key}<b>${n(v)} MPa</b></span>`).join('');
  }
  function control(a){
    const state=a.flagged;
    $('badge').textContent=state===null?'D 未填写':state?'超出误差限':'限内';
    $('badge').className=state===null?'na':state?'issue':'';
    const metrics=[['由三片预测',a.pred],['D 片输入',a.values[3]],['残差',a.residual],['残差界限',a.cal.bound]];
    $('control').innerHTML=metrics.map(([label,v],i)=>
      `<div><dt>${label}</dt><dd>${i===3?'±':''}${n(v)}${v==null?'':' με'}</dd></div>`).join('');
    $('reason').textContent=state===null?'可填写 D 片读数。留空时仅给出预测值。':
      state?'差异已超出所设读数误差能解释的范围。请核对方向、零点和接线，无法仅凭残差判定哪片出错。':
      '读数在当前误差假设下相容。D 片不参与反算，限内结果也可能存在共同偏差。';
  }
  function show(){
    const a=current;
    $('metrics').innerHTML=[['面内大主应力 / MPa',n(a.high)],['面内小主应力 / MPa',n(a.low)],
        ['von Mises / MPa',n(a.vm)],['大主应力方向',a.theta===null?'不唯一':n(a.theta)+'°']]
      .map(([label,v])=>`<div>${label}<b>${v}</b></div>`).join('');
    $('major').disabled=$('shear').disabled=a.theta===null;
    $('condition').textContent='方向矩阵条件数 κ∞ = '+n(a.cal.condition);
    const rows=[['x 向',a.ex,a.sx],['y 向',a.ey,a.sy],['xy 工程剪切',a.gamma,a.tau],['厚度方向',a.ez,0]];
    $('tensor').innerHTML=rows.map(([label,u,v],i)=>
      `<tr><td>${label}</td><td>${n(u)}</td><td>${n(v)}</td><td>${i===3?'模型取零':'±'+n(a.cal.error[i],3)}</td></tr>`).join('');
    $('uncertainty').textContent=`面内最大剪应力 ${n(a.radius)} MPa。计入厚度方向后，空间最大剪应力 ${n(a.absShear)} MPa。仅按 A、B、C 各片 ±${n(a.cal.tolerance)} με 的读数误差，等效应力上界为 ${n(a.upper)} MPa。`;
    const notes=[];
    if(a.cal.condition>50)notes.push('三个求解方向较集中，小读数误差可能被放大。可与矩形算例的误差限对照。');
    if(Math.max(...[a.ex,a.ey,a.gamma,a.ez].map(Math.abs))>10000)
      notes.push('应变分量已超过 1%，需复核小应变和弹性假设。');
    $('warning').hidden=!notes.length;$('warning').textContent=notes.join(' ');
    control(a);setAngle(angle);
    if(batch){
      $('labels').textContent=`共 ${batch.points.length} 点，D 片有值 ${batch.checked} 点，其中 ${batch.flags} 点超限。绿色带为残差界限。`;
      $('time').textContent=n(records[index].time,5)+' s  ·  '+(index+1)+' / '+records.length;
      $('index').max=records.length-1;$('index').value=index;
      $('trend').innerHTML=P.history(batch,index,narrow.matches);
      $('worst').disabled=batch.worst===null;
    }
  }
  function update(rebuild=true){
    if(records)setValues(records[index].values);
    const opt=options();
    try{
      current=R.analyze(opt);
      if(rebuild)batch=records?R.series(records,opt):null;
      $('invalid').hidden=true;
    }catch(err){
      $('invalid').textContent=err.message;$('invalid').hidden=false;current=null;batch=null;
    }
    $('checks').hidden=$('workspace').hidden=$('save').disabled=!current;
    $('timeline').hidden=!records;
    if(current)show();
  }
  function choose(i){
    serial++;clearError();mark(i);
    const a=cases[i];
    records=null;index=0;angle=0;
    for(const id of ['E','nu','tolerance'])$(id).value=R.defaults[id];
    ids.forEach(j=>$('a'+j).value=a.angles[j]);
    setValues(a.values||R.readings(a.strain,a.angles).map(v=>Number(v.toFixed(6))));
    $('source').textContent='模拟算例 · D 片可选，仅供交叉核对。';
    update();
  }
  function shaftError(msg){
    $('shaftError').hidden=!msg;$('shaftError').textContent=msg;
  }
  function selectSection(){
    const s=shaft[$('segment').selectedIndex];
    $('shaftPreview').textContent='内扭矩 '+n(s.T)+' N·m，外缘切应力 '+n(s.tau,4)+
      ' MPa。对应工程剪应变 '+n(s.gamma,3)+' με，45° 片读数 '+n(s.gamma/2,3)+' με。';
  }
  function setShaft(items,name){
    shaftRequest++;shaft=items;shaftError('');
    $('shaftTitle').textContent=name+' · '+items.length+' 段，默认选中绝对切应力最大的轴段。';
    $('segment').replaceChildren(...items.map(s=>new Option('S'+s.segment+' · 外径 '+n(s.D)+' mm',s.segment)));
    $('segment').selectedIndex=items.reduce((i,s,j)=>Math.abs(s.tau)>Math.abs(items[i].tau)?j:i,0);
    selectSection();
  }
  function exampleShaft(){setShaft(ShaftReadings.parse(ShaftReadings.example()),'示例圆轴')}
  $('shaftExample').onclick=exampleShaft;
  $('segment').onchange=()=>{shaftError('');selectSection()};
  $('shaftOpen').onclick=()=>$('shaftFile').click();
  $('shaftFile').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    const ticket=++shaftRequest;e.target.value='';
    try{
      if(file.size>65536)throw Error('轴段文件大小上限为 64 KiB。');
      const rows=ShaftReadings.parse(await file.text());
      if(ticket===shaftRequest)setShaft(rows,file.name);
    }catch(err){
      if(ticket===shaftRequest)shaftError(err.message+' 本次未替换原轴段。');
    }
  };
  $('shaftUse').onclick=()=>{
    try{
      const s=shaft[$('segment').selectedIndex];
      const opt=ShaftReadings.toInputs(s,$('nu').valueAsNumber);
      serial++;records=null;batch=null;angle=0;
      ids.forEach(i=>$('a'+i).value=opt.angles[i]);setValues(opt.values);
      $('E').value=Number(opt.E.toPrecision(14));
      $('source').textContent='S'+s.segment+' 外缘模拟读数 · G = '+n(s.G)+' GPa。D 未参与合成。';
      mark(-1);clearError();shaftError('');update();
      $('inputs').scrollIntoView({block:'start'});
    }catch(err){shaftError(err.message)}
  };
  $('shaftCsv').onclick=()=>{
    try{
      download(ShaftReadings.csv(shaft,$('nu').valueAsNumber),'text/csv;charset=utf-8','shaft-readings.csv');
      shaftError('');
    }catch(err){shaftError(err.message)}
  };
  function load(data,name){
    serial++;records=data;index=0;mark(-1);clearError();
    $('fileName').textContent=name;
    $('source').textContent='批量数据 · 读数随所选时刻更新。角度与材料参数可调整。';
    update();
  }
  function jump(i){
    index=i;
    update(false);
  }
  function download(text,mime,name){
    const url=URL.createObjectURL(new Blob([text],{type:mime}));
    const a=document.createElement('a');a.href=url;a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  $('inputs').oninput=()=>{
    mark(-1);
    if(!records)$('source').textContent='单点输入 · D 片可留空。';
    update();
  };
  $('inputs').onsubmit=e=>e.preventDefault();
  buttons.forEach(b=>b.onclick=()=>choose(Number(b.dataset.case)));
  $('reset').onclick=()=>{exampleShaft();choose(0)};
  $('angle').oninput=e=>setAngle(e.target.valueAsNumber);
  $('axis').onclick=()=>setAngle(0);
  $('major').onclick=()=>setAngle(current.theta);
  $('shear').onclick=()=>setAngle(current.theta-45);
  $('sample').onclick=()=>{choose(0);load(R.parse(R.example()),'模拟载荷 · 0 至 12 秒');jump(batch.peak)};
  $('upload').onclick=()=>$('file').click();
  $('file').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    e.target.value='';
    const req=++serial;
    try{
      if(file.size>1024*1024)throw Error('文件大小上限为 1 MiB。');
      const data=R.parse(await file.text());
      if(req===serial)load(data,file.name);
    }catch(err){if(req===serial)message(err.message+' 已保留原数据。')}
  };
  $('leave').onclick=()=>{
    serial++;records=null;mark(-1);setValues(current.values);
    $('source').textContent='已提取当前时刻，可编辑各通道读数。';update();
  };
  $('index').oninput=e=>jump(e.target.valueAsNumber);
  $('peak').onclick=()=>jump(batch.peak);
  $('worst').onclick=()=>jump(batch.worst);
  $('trend').onclick=e=>{
    const rect=$('trend').getBoundingClientRect();
    const f=P.timeFraction((e.clientX-rect.left)/rect.width,narrow.matches);
    const t=records[0].time+f*(records.at(-1).time-records[0].time);
    jump(records.reduce((best,s,i)=>Math.abs(s.time-t)<Math.abs(records[best].time-t)?i:best,0));
  };
  $('save').onclick=()=>download(P.sheet(current,angle)+'\n','image/svg+xml','stress.svg');
  $('export').onclick=()=>download(R.seriesCsv(batch),'text/csv;charset=utf-8','results.csv');
  narrow.addEventListener('change',()=>{if(current)show()});
  exampleShaft();
  choose(0);
})();
