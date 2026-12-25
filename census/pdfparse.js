// Reads the Census "Daily Attendance Sheet" PDF into a training (batch, dates) and its participants.
// pageLines(opList, OPS, pageHeight) -> y positions (from top) of long horizontal table lines.
function pageLines(ol,OPS,H){
  const seg={};const add=(x1,y1,x2,y2)=>{if(Math.abs(y1-y2)<0.6){const y=+(H-y1).toFixed(1);seg[y]=(seg[y]||0)+Math.abs(x2-x1)}};
  ol.fnArray.forEach((f,i)=>{
    if(f!==OPS.constructPath)return;
    const a=ol.argsArray[i];const ops=a[0],c=a[1];let k=0,px=null,py=null;
    for(const o of ops){
      if(o===OPS.moveTo){px=c[k];py=c[k+1];k+=2}
      else if(o===OPS.lineTo){add(px,py,c[k],c[k+1]);px=c[k];py=c[k+1];k+=2}
      else if(o===OPS.curveTo){k+=6}else if(o===OPS.curveTo2||o===OPS.curveTo3){k+=4}
      else if(o===OPS.rectangle){k+=4}
    }
  });
  return Object.keys(seg).filter(y=>seg[y]>300).map(Number);   // table row borders span the full width
}
// pages: [{w,h,hl:[y...],items:[{s,x,y}]}]  y grows downward
function parseCensusPdf(pages){
  const meta={};const rows=[];let stop=false;
  pages.forEach((pg,pi)=>{
    if(stop)return;
    const k=pg.w/595;
    const hdr=pg.items.filter(i=>i.s==='Signature'||i.s==='Village/Town');
    const hy=hdr.length?Math.max(...hdr.map(i=>i.y)):0;
    if(pi===0){
      const txt=pg.items.slice().sort((a,b)=>a.y-b.y||a.x-b.x).map(i=>i.s).join(' ');
      let m;
      if((m=txt.match(/Batch\s+No\s+(\d+)/)))meta.batch=m[1];
      const st=txt.match(/Start\s+Date\s+(\d{2}-\d{2}-\d{4})/),en=txt.match(/End\s+Date\s+(\d{2}-\d{2}-\d{4})/);
      if(st)meta.start=st[1];if(en)meta.end=en[1];
    }
    const seps=[...new Set(pg.hl.map(v=>Math.round(v*2)/2))].filter(v=>v>hy+5).sort((a,b)=>a-b);
    if(!seps.length)return;
    const bands=seps.map(()=>[]);
    pg.items.forEach(i=>{
      if(!i.s.trim()||i.y<=seps[0]||i.y>pg.h-15)return;
      let b=0;for(let j=0;j<seps.length;j++){if(seps[j]<=i.y)b=j;else break}
      const x=i.x/k;bands[b].push({pi,y:i.y,x:i.x,col:x<58?0:x<147?1:x<255?2:x<344?3:4,s:i.s.trim()});
    });
    bands.forEach(items=>{
      if(!items.length)return;
      const sn=items.find(i=>i.col===0&&/^\d{1,3}$/.test(i.s));
      if(sn){ if(+sn.s===1&&rows.length){stop=true;return} rows.push({sn:+sn.s,items:[]}) }
      if(!rows.length||stop)return;
      rows[rows.length-1].items.push(...items);
    });
  });
  const people=rows.map(r=>{
    const col=n=>{const L=[];r.items.filter(i=>i.col===n).sort((a,b)=>a.pi-b.pi||a.y-b.y||a.x-b.x).forEach(i=>{const l=L[L.length-1];if(l&&l.pi===i.pi&&Math.abs(l.y-i.y)<3)l.t+=' '+i.s;else L.push({pi:i.pi,y:i.y,t:i.s})});return L.map(l=>l.t)};
    const c1=col(1),c2=col(2),c3=col(3);
    // the ID is "et_<digits>_" + first 10 letters of the name, wrapped over lines: pick the split whose rest matches the name
    let id='',i=0,name='';
    if(c1.length&&/^[a-z]t_\d/i.test(c1[0])){
      const norm=t=>t.toLowerCase().replace(/[^a-z]/g,'');let ok=false;
      for(let k=0;k<Math.min(3,c1.length)&&!ok;k++){
        const idc=c1.slice(0,k+1).join('');const rest=c1.slice(k+1).join(' ').trim();
        const suf=idc.replace(/^[a-z]t_\d+_/i,'').replace(/_\d+$/,'');
        if(rest&&norm(rest).slice(0,10)===suf.toLowerCase().replace(/[^a-z]/g,'')){id=idc;name=rest;ok=true}
      }
      if(!ok){id=c1[0];i=1;while(c1[i-1].length>=18&&i<c1.length-1&&!/\s/.test(c1[i])){id+=c1[i];i++}name=c1.slice(i).join(' ').trim()}
    }else name=c1.join(' ').trim();
    const isMob=t=>/^[6-9]\d{9}$/.test(t.replace(/\s/g,''));
    const mobile=(c3.find(isMob)||'').replace(/\s/g,'');
    const email=c3.filter(t=>!isMob(t)).join('').replace(/\s/g,'');
    return{sn:r.sn,userId:id,name,designation:c2[0]||'',office:c2.slice(1).join(' '),mobile,email};
  }).filter(p=>p.mobile);
  const seen=new Set(),uniq=[];for(const p of people){if(seen.has(p.mobile))break;seen.add(p.mobile);uniq.push(p)}
  return{meta,people:uniq};
}
if(typeof module!=='undefined')module.exports={parseCensusPdf,pageLines};
