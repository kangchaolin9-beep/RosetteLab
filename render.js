'use strict';
const RosettePlot=(()=>{
  const R=typeof module!=='undefined'?require('./rosette'):Rosette;
  const ink='#23203d',mid='#635d79',line='#e0dcea',accent='#6136c8',magenta='#bc2357';
  const channels=['#146b80','#ad520e','#7044c4','#536342'];
  const format=(v,d=2)=>v===null?'—':(Math.abs(v)>1e5||(Math.abs(v)<10**-d&&Math.abs(v)>1e-8))?
    v.toExponential(2):String(Number(v.toFixed(d)));
  const n=v=>Number(v.toFixed(3));
  const txt=(x,y,label,c=mid,size=15,anchor='start',weight=500)=>
    `<text x="${x}" y="${y}" fill="${c}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}">${label}</text>`;
  const seg=(x,y,X,Y,c=line,w=1,dash='none')=>
    `<line x1="${n(x)}" y1="${n(y)}" x2="${n(X)}" y2="${n(Y)}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${dash}" stroke-linecap="round"/>`;
  const dot=(x,y,r,c,b='none',w=1)=>
    `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${c}" stroke="${b}" stroke-width="${w}"/>`;
  const svg=(body,height,desc,width=920)=>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${desc}" font-family="Segoe UI, Microsoft YaHei, sans-serif">${body}</svg>`;
  function gauges(a,angle){
    const x=177,y=185;
    const out=[txt(21,30,'应变片方向',ink,18,'start',650),txt(334,30,'逆时针为正',mid,14,'end'),
      seg(352,16,352,341),dot(x,y,111,'#f7f6fb',line),dot(x,y,56,'none',line)];
    for(let deg=0;deg<360;deg+=15){
      const c=Math.cos(deg*Math.PI/180),s=-Math.sin(deg*Math.PI/180);
      out.push(seg(x+111*c,y+111*s,x+(deg%45?115:120)*c,y+(deg%45?115:120)*s,'#9c93af',1.5));
    }
    out.push(seg(48,y,307,y,'#b4acc5'),seg(x,56,x,313,'#b4acc5'),txt(313,y+5,'x'),txt(x+8,62,'y'));
    for(let j=0;j<4;j++){
      const t=a.cal.angles[j],color=channels[j];
      const r=57+(j%2)*28;
      out.push(`<g transform="translate(${x} ${y}) rotate(${-t})">`,
        seg(-102,0,103,0,color,1.25,'4 4'),
        `<rect x="${r-19}" y="-9" width="38" height="18" rx="3" fill="white" stroke="${color}" stroke-width="1.6"/>`,
        `<path d="M${r-14} -5 h28 v3.3 h-28 v3.4 h28 v3.3 h-28" stroke="${color}" fill="none" stroke-width="1.2"/></g>`);
      const leg=32+j*79;
      out.push(seg(leg,334,leg+19,334,color,4),txt(leg+26,340,'ABCD'[j],color,16,'start',700));
    }
    out.push(`<g transform="translate(${x} ${y}) rotate(${-angle})">`,seg(-100,0,106,0,magenta,2.5),
      `<path d="M109 0L97 -6V6Z" fill="${magenta}"/></g>`,dot(x,y,5,ink,'white',2));
    return out.join('');
  }
  function circle(a,angle){
    const t=R.plane(a,angle);
    const cx=639,cy=176;
    const factor=119/Math.max(a.radius,Math.abs(a.center)*1e-6,1e-6);
    const r=a.radius*factor,zero=cx-a.center*factor;
    const x=cx+(t.normal-a.center)*factor,y=cy-t.shear*factor;
    const out=[txt(376,30,'莫尔应力圆',ink,18,'start',650),txt(895,30,'拉为正，τ 向上为正  /  MPa',mid,14,'end'),
      seg(391,cy,885,cy,'#837899',1.4),txt(893,cy+6,'σ',ink),txt(cx+41,58,'τ',ink)];
    if(zero>392&&zero<884){
      out.push(seg(zero,62,zero,303,'#afa4c5',1,'3 4'),txt(zero,317,'0',mid,13,'middle'));
    }
    if(a.theta!==null){
      out.push(dot(cx,cy,r,'#7256c00c',accent,2.3),seg(cx,62,cx,294,'#b7accf',1,'4 4'),
        dot(cx-r,cy,4.5,ink),dot(cx+r,cy,4.5,ink),
        seg(x,y,2*cx-x,2*cy-y,magenta,2.1),dot(2*cx-x,2*cy-y,5,'white',magenta,2),
        dot(x,y,6.5,magenta,'white',2),
        txt(455,cy-14,'σ 小',mid,13,'middle'),txt(820,cy-14,'σ 大',mid,13,'middle'),
        txt(455,cy+27,format(a.low),ink,16,'middle',650),txt(820,cy+27,format(a.high),ink,16,'middle',650));
    }else out.push(txt(cx,122,'面内各向等应力，圆退化为点',mid,17,'middle'));
    out.push(dot(cx,cy,4.4,ink,'white',1.5),
      txt(381,342,`圆心 ${format(a.center)}`,ink,15),
      txt(557,342,`半径 ${format(a.radius)}`,ink,15),
      txt(893,342,'● 当前截面法线',magenta,15,'end'));
    return out.join('');
  }
  function diagram(a,angle,compact=false){
    if(compact){
      const top='<svg width="566" height="399" viewBox="0 0 349 357" overflow="hidden">'+gauges(a,angle)+'</svg>';
      const bottom='<svg width="566" y="407" height="357" viewBox="354 0 566 357" overflow="hidden">'+circle(a,angle)+'</svg>';
      return svg(top+seg(18,402,548,402)+bottom,764,'应变片方向、截面法线和莫尔应力圆',566);
    }
    return svg('<rect width="920" height="357" fill="#fff"/>'+gauges(a,angle)+circle(a,angle),357,'应变片方向、截面法线和莫尔应力圆');
  }
  function sheet(a,angle){
    const t=R.plane(a,angle);
    return svg(['<rect width="920" height="462" fill="white"/>',gauges(a,angle),circle(a,angle),
      '<rect y="361" width="920" height="101" fill="#282341"/>',
      txt(22,397,`θ = ${format(angle)}°     σn = ${format(t.normal)} MPa     τnt = ${format(t.shear)} MPa`,'#fff',18),
      txt(22,434,`σx = ${format(a.sx)}     σy = ${format(a.sy)}     τxy = ${format(a.tau)}     von Mises = ${format(a.vm)} MPa`,'#e0d9ff',17),
      txt(897,397,'RosetteLab','#fff',18,'end',650),txt(897,434,`E = ${format(a.cal.E)} GPa    ν = ${format(a.cal.nu,4)}`,'#e0d9ff',15,'end')
    ].join(''),462,'平面应力结果');
  }
  function timeFraction(fraction,compact){
    return (fraction*(compact?535:920)-137)/(compact?364:754);
  }
  function history(b,index,compact=false){
    const width=compact?535:920,end=compact?501:891;
    const pts=b.points,t0=pts[0].time,t1=pts.at(-1).time;
    const maxVm=Math.max(1e-10,...pts.map(s=>s.vm)),maxRes=Math.max(1e-10,b.cal.bound,...pts.map(s=>Math.abs(s.residual??0)));
    const X=s=>137+(end-137)*(s.time-t0)/(t1-t0);
    const Y=s=>110-86*s.vm/maxVm;
    const D=s=>182-45*s.residual/maxRes;
    const band=45*b.cal.bound/maxRes;
    const out=['<rect width="100%" height="264" fill="white"/>',
      txt(18,50,'等效应力',ink,16,'start',600),txt(18,77,format(maxVm)+' MPa',accent),
      txt(18,170,'D 片残差',ink,16,'start',600),txt(18,197,'±'+format(b.cal.bound)+' με',mid,14),
      `<rect x="137" width="${end-137}" y="${182-band}" height="${2*band}" fill="#e5f2eb"/>`,
      seg(137,110,end,110),seg(137,182,end,182,'#97aa9d'),
      seg(137,182-band,end,182-band,'#a2c6b3',1,'4 3'),seg(137,182+band,end,182+band,'#a2c6b3',1,'4 3')];
    for(let i=0;i<=4;i++){
      const x=137+(end-137)*i/4;
      out.push(seg(x,19,x,232,line,1,'3 4'),txt(x,252,format(t0+(t1-t0)*i/4,3),mid,14,'middle'));
    }
    out.push(txt(18,252,'时间 / s',mid,14));
    out.push(`<path d="${pts.map((s,i)=>(i?'L':'M')+n(X(s))+','+n(Y(s))).join(' ')}" stroke="${accent}" stroke-width="2.4" fill="none"/>`);
    const path=[];
    pts.forEach((s,i)=>{
      if(s.residual===null)return;
      path.push((i&&pts[i-1].residual!==null?'L':'M')+n(X(s))+','+n(D(s)));
      if(s.flagged||((i===0||pts[i-1].residual===null)&&(i===pts.length-1||pts[i+1].residual===null)))
        out.push(dot(X(s),D(s),3,s.flagged?magenta:ink));
    });
    if(b.checked)out.push(`<path d="${path.join(' ')}" stroke="${ink}" stroke-width="1.5" fill="none"/>`);
    else out.push(txt((end+137)/2,187,'未提供 D 片读数',mid,15,'middle'));
    const selected=pts[index], x=X(selected);
    out.push(seg(x,16,x,233,magenta,1.6),dot(x,Y(selected),5,accent,'white',2));
    if(selected.residual!==null)out.push(dot(x,D(selected),5,magenta,'white',2));
    return svg(out.join(''),264,'采样过程中的等效应力和第四片应变残差',width);
  }
  return {format,diagram,sheet,history,timeFraction};
})();
if(typeof module!=='undefined')module.exports=RosettePlot;
