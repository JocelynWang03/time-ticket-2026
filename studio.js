'use strict';
const $=id=>document.getElementById(id);
const icon=name=>'<svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><use href="#'+name+'"/></svg>';
const clamp=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v));
function ease(a){a=clamp(a);return a*a*(3-2*a)}
const pad=v=>String(v).padStart(2,'0');
function surface(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
function sky(){
  const w=innerWidth,h=Math.max(innerHeight,document.body.scrollHeight),c=$('sky');
  const ratio=Math.min(2,devicePixelRatio);
  c.width=w*ratio;c.height=h*ratio;c.style.height=h+'px';
  const g=c.getContext('2d');g.scale(ratio,ratio);
  let seed=1201;
  function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
  for(let i=0;i<w*h/2800;i++){
    const x=rnd()*w,y=rnd()*h;
    g.fillStyle='rgba(241,219,177,'+(.1+rnd()*.43)+')';
    g.beginPath();g.arc(x,y,.26+rnd()*.76,0,Math.PI*2);g.fill();
    if(rnd()<.03){g.fillRect(x-2.8,y-.32,5.6,.64);g.fillRect(x-.32,y-2.8,.64,5.6)}
  }
  for(let k=0;k<2;k++){
    g.save();if(k){g.translate(w,h);g.rotate(Math.PI)}
    for(let i=0;i<19;i++){
      g.strokeStyle='rgba(237,190,139,'+(i===6?.23:.032+rnd()*.055)+')';
      g.lineWidth=.7;g.beginPath();g.moveTo(-.04*w,h*(.64+.011*i));
      g.bezierCurveTo(.19*w,h*(1.12-.008*i),.39*w,h*(.75+.009*i),.66*w,h*1.03);
      g.stroke();
    }g.restore();
  }
}
sky();window.addEventListener('resize',sky);
const pictures=Array(12).fill(null),months=$('months'),picker=$('picker'),video=$('sample'),stage=$('stage');
const art={},album=$('album'),preview=album.getContext('2d',{alpha:false});
const artReady=Promise.all(Object.entries(ART).map(([id,url])=>{
  const im=art[id]=new Image();im.src=url;return im.decode();
}));
$('cover').src=ART.cover;
let busy=false,ready=false,original=false,selection=-1,dragId=-1,toastTimer,edit=null,controller=null;
const count=()=>pictures.filter(Boolean).length;
function toast(s,t=3400){
  clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,t);
}
function ask(title,explain){
  const dlg=$('confirmDlg');
  $('ask').textContent=title;$('explain').textContent=explain;dlg.returnValue='';
  return new Promise(r=>{
    dlg.onclose=()=>r(dlg.returnValue==='yes');dlg.showModal();
  });
}
function setBusy(flag){
  busy=flag;['bulk','clear','make'].forEach(id=>$(id).disabled=flag);
  for(const b of months.children)b.disabled=flag;
}
// All stills are decoded locally and reduced once. Keep the source File for nondestructive editing.
async function decode(file){
  if(!/^image\//i.test(file.type)&&!/\.(png|webp|jpe?g|avif|heic|heif)$/i.test(file.name))throw Error();
  if(/svg/i.test(file.type))throw Error();
  const bm=await createImageBitmap(file,{imageOrientation:'from-image'});
  try{
    const ratio=Math.min(1,2880/Math.max(bm.width,bm.height)),c=surface(Math.max(1,Math.round(bm.width*ratio)),Math.max(1,Math.round(bm.height*ratio)));
    c.originalRatio=bm.width/bm.height;
    const g=c.getContext('2d',{alpha:false});g.fillStyle='#172036';g.fillRect(0,0,c.width,c.height);
    g.imageSmoothingQuality='high';g.drawImage(bm,0,0,c.width,c.height);
    return c;
  }finally{bm.close()}
}
// A zero aspect setting keeps the full, orientation-corrected image.
function orientedRatio(photo,img){
  const ratio=img.originalRatio||img.width/img.height;
  return photo.turn%2?1/ratio:ratio;
}
function sizeOf(ratio,maxW,maxH){
  const h=Math.min(maxH,maxW/ratio);
  return [Math.max(1,Math.round(h*ratio)),Math.max(1,Math.round(h))];
}
function framePhoto(c,photo,img){
  const g=c.getContext('2d'),W=c.width,H=c.height;
  const natural=orientedRatio(photo,img),ratio=photo.aspect||natural;
  const across=Math.max(1,natural/ratio)*photo.zoom;
  const down=Math.max(1,ratio/natural)*photo.zoom;
  photo.x=clamp(photo.x,(1-across)/2,(across-1)/2);
  photo.y=clamp(photo.y,(1-down)/2,(down-1)/2);
  const w=photo.turn%2?H*down:W*across,h=photo.turn%2?W*across:H*down;
  g.save();g.translate(W*(.5+photo.x),H*(.5+photo.y));g.rotate(photo.turn*Math.PI/2);
  g.imageSmoothingQuality='high';
  g.drawImage(img,-w/2,-h/2,w,h);g.restore();
}
function prepare(obj,img){
  const ratio=obj.aspect||orientedRatio(obj,img);
  const card=surface(...sizeOf(ratio,1920,1080));framePhoto(card,obj,img);
  const small=surface(...sizeOf(ratio,320,320));
  small.getContext('2d').drawImage(card,0,0,small.width,small.height);
  const back=surface(256,144),g=back.getContext('2d');
  g.fillStyle='#0b1226';g.fillRect(0,0,256,144);
  const s=Math.max(336/small.width,224/small.height);
  g.filter='blur(16px)';
  g.drawImage(small,(small.width-336/s)/2,(small.height-224/s)/2,336/s,224/s,-40,-40,336,224);
  g.filter='none';
  g.fillStyle='rgba(10,17,40,.57)';g.fillRect(0,0,256,144);
  const l=g.createLinearGradient(0,0,0,144);
  l.addColorStop(0,'#12182d45');l.addColorStop(.66,'#0b122700');l.addColorStop(.88,'#98b2ef45');l.addColorStop(1,'#14142650');
  g.fillStyle=l;g.fillRect(0,0,256,144);
  return {...obj,ratio,card,back,thumb:small.toDataURL('image/jpeg',.9),matte:back.toDataURL('image/jpeg',.72)};
}
const blank=(()=>{
  const c=surface(450,400),g=c.getContext('2d');
  g.fillStyle='#1d2b46';g.fillRect(0,0,450,400);
  g.fillStyle='#b6c0d8';g.textAlign='center';g.font='54px sans-serif';g.fillText('+',225,191);
  g.font='22px sans-serif';g.fillText('等待添加照片',225,245);return {card:c,back:c,ratio:c.width/c.height};
})();
// Positions in frame-height units. Measure each rotated card before centering
// the track so mixed portrait/panorama sequences never overlap or stretch.
function albumLayout(T,f,enter,q){
  const wide=16/9,opening=.16+.84*enter,items=[];
  let right=0;
  for(let j=0;j<12;j++){
    const {card,ratio}=pictures[j]||blank;
    const d=j-f,r=Math.abs(d),z=j===11?q:0;
    const depth=1-.225*ease(r)-.175*ease(r-1)-.12*ease(r-2);
    const angle=-.036*clamp(d,-1.55,1.55);
    const h0=Math.min(.745,wide*.827/ratio)*depth*opening;
    const h=h0+(Math.min(.975,wide*.983/ratio)-h0)*z,w=h*ratio;
    const half=(Math.cos(angle)*w+Math.abs(Math.sin(angle))*h)/2;
    const x=right+half;
    const y=(.459+.027*ease(r)-.011*Math.sin(T*2.3+j))*(1-z)+.5*z;
    items.push({j,r,card,x,y,w,h,angle,half,opacity:enter*(j===11?1:1-q)*(1-ease(r-2.15))});
    right=x+half+.042*opening;
  }
  const a=Math.floor(f),b=Math.min(11,a+1);
  const offset=items[a].x+(items[b].x-items[a].x)*(f-a);
  for(const item of items)item.x+=wide/2-offset;
  return items;
}
function albumTime(T){
  const enter=ease((T-CUT.fade)/(CUT.january-CUT.fade)),q=ease((T-CUT.river+.48)/.48);
  const u=clamp((T-CUT.january)/CUT.month,0,11),cur=Math.floor(u),res=u-cur;
  // Begin the glide ahead of the hit. The next photo is centered on the beat.
  const slide=ease(((res-1)*CUT.month+CUT.glide)/CUT.glide);
  const f=cur+.018*ease(res)+.982*slide;
  return {enter,q,cur,res,f};
}
// During 4K export, rebuild just the visible cards from the uploaded files.
// The preview surfaces stay small, and edits are applied at source resolution.
function make4KAlbum(signal){
  const cards=new Map(),stills={};
  function dispose(){
    for(const card of cards.values())card.width=1;
    cards.clear();
    for(const image of Object.values(stills))image.removeAttribute('src');
  }
  async function draw(g,T){
    if(!stills.sun){
      await Promise.all(['sun','river'].map(async name=>{
        const image=stills[name]=new Image();
        image.src=TICKET4K.stills[name];await image.decode();
      }));
    }
    signal.throwIfAborted();
    const {enter,q,f}=albumTime(T);
    const visible=albumLayout(T,f,enter,q).filter(inView);
    for(const [j,card] of cards){
      if(!visible.some(item=>item.j===j)){card.width=1;cards.delete(j)}
    }
    for(const {j} of visible){
      if(cards.has(j))continue;
      const photo=pictures[j];
      const bitmap=await createImageBitmap(photo.file,{imageOrientation:'from-image'});
      try{
        signal.throwIfAborted();
        const card=surface(...sizeOf(photo.ratio,3840,2160));
        const ctx=card.getContext('2d',{alpha:false,willReadFrequently:true});
        ctx.fillStyle='#172036';ctx.fillRect(0,0,card.width,card.height);
        framePhoto(card,{...photo},bitmap);
        cards.set(j,card);
      }finally{bitmap.close()}
    }
    drawAlbum(g,T,cards,stills);
  }
  return {draw,dispose};
}
function inView({opacity,x,half}){
  return opacity>0&&x+half>=-.1&&x-half<=16/9+.1;
}
function drawAlbum(g,T,cards=null,stills=art){
  const W=g.canvas.width,H=g.canvas.height;
  const {enter,q,cur,res,f}=albumTime(T);
  g.save();g.imageSmoothingEnabled=true;g.imageSmoothingQuality='medium';
  g.drawImage((pictures[cur]||blank).back,0,0,W,H);
  if(cur!==11){g.globalAlpha=ease(f-cur);g.drawImage((pictures[cur+1]||blank).back,0,0,W,H);g.globalAlpha=1}
  for(const item of albumLayout(T,f,enter,q)){
    if(!inView(item))continue;
    const {j,r,card,x,y,w,h,angle,opacity}=item;
    const cw=w*H,ch=h*H;
    g.save();g.globalAlpha=opacity;g.translate(x*H,y*H);g.rotate(angle);
    g.beginPath();g.roundRect(-cw/2,-ch/2,cw,ch,Math.min(cw,ch)*.025);
    g.shadowColor='rgba(0,0,0,.48)';g.shadowBlur=H*.032;g.shadowOffsetY=H*.016;g.fillStyle='#1c2738';g.fill();g.shadowColor='transparent';g.clip();
    g.drawImage(cards?cards.get(j):card,-cw/2,-ch/2,cw,ch);
    if(r>.01){g.fillStyle='rgba(4,9,22,'+.48*ease(r)+')';g.fillRect(-cw/2,-ch/2,cw,ch)}
    if(r<.5&&j<11){
      const x=cw*(1.72*res-.78);
      const shine=g.createLinearGradient(x-.28*cw,0,x+.16*cw,.18*ch);
      shine.addColorStop(0,'#fff0');shine.addColorStop(.5,'#fff9e611');shine.addColorStop(1,'#fff0');
      g.fillStyle=shine;g.fillRect(-cw/2,-ch/2,cw,ch)
    }g.restore();
  }
  const index=Math.round(f);
  g.save();g.globalAlpha=enter*(1-q)*(1-2*Math.abs(f-index));g.translate(W*.5,H*.92);g.rotate(-.014);
  g.shadowColor='#030518';g.shadowOffsetY=H*.003;g.shadowBlur=H*.01;
  g.drawImage(art['g'+(index+1)],-H*.3725,-H*.0584,H*.745,H*.1168);g.restore();
  if(T<CUT.fade+1.13){
    g.globalAlpha=1-enter;g.drawImage(stills.sun,0,0,W,H);
    g.fillStyle='#ffe7ad';
    for(let k=0;k<96;k++){
      g.globalAlpha=(1-ease((T-CUT.fade)/1.13))*(.5+.48*Math.sin(4*T+k*7));
      g.beginPath();g.arc(W*((k*.618+T*.11)%1),H*((k*.416- T*.27+10)%1),H*(.0007+.002*(k%7)/6),0,Math.PI*2);g.fill()
    }
  }
  if(T>CUT.river-.34){
    const v=ease((T-CUT.river+.34)/.34);g.globalAlpha=v;
    const mw=W*(1+.07*(1-v)),mh=H*(1+.07*(1-v));
    g.drawImage(stills.river,(W-mw)/2,(H-mh)/2,mw,mh);
    g.globalAlpha=Math.sin(v*Math.PI)*.22;g.fillStyle='#ffd697';g.fillRect(0,0,W,H);
  }
  g.restore();
}
function discardResult(){
  $('lastDownload').hidden=true;
  if(!resultURL)return;
  $('output').removeAttribute('src');$('output').load();
  $('downloadLink').removeAttribute('href');
  URL.revokeObjectURL(resultURL);resultURL='';
}
function updateTip(){
  $('tip').textContent=count()?'横竖图自动适配 · 点击调整，拖动换月':'每月一张，横图和竖图可混合上传';
}
function redraw(){
  $('toast').hidden=true;clearTimeout(toastTimer);
  discardResult();
  [...months.children].forEach((b,i)=>{
    const obj=pictures[i];
    b.className='slot'+(obj?' added':'');b.draggable=!!obj;
    b.innerHTML=(obj?'<img draggable="false" alt="">':'')+icon(obj?'pencil':'plus')+'<span class="month">'+(i+1)+' 月</span>';
    b.style.backgroundImage=obj?'url("'+obj.matte+'")':'';
    if(obj)b.firstChild.src=obj.thumb;
    b.setAttribute('aria-label',(obj?'调整':'添加')+(i+1)+'月照片');
    b.title=obj?'点击调整照片，拖动交换月份':'添加'+(i+1)+'月照片';
  });
  const n=count();
  $('count').firstChild.textContent=n;$('clear').hidden=!n;
  updateTip();
  $('bulk').innerHTML=icon('upload')+(n===12?'批量替换':'批量上传');
  original=false;
  updateMode();
}
function choose(i){
  $('toast').hidden=true;selection=i;picker.multiple=i<0;picker.value='';picker.click();
}
async function addFiles(files,target){
  if(busy||!files.length||document.querySelector('dialog[open]'))return;
  const list=[...files].sort((a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true,sensitivity:'base'}));
  let positions=pictures.map((_,i)=>i).filter(i=>!pictures[i]||i===target);
  if(target>=0)positions=[target,...positions.filter(i=>i!==target)];
  if(!positions.length){
    if(!await ask('重新选择照片？','将从一月开始按文件名依次替换，未被替换的月份会保留。'))return;
    positions=pictures.map((_,i)=>i);
  }
  setBusy(true);video.pause();$('toast').hidden=true;
  let n=0,bad=0;
  try{
    for(const file of list){
      if(n===positions.length)break;
      $('tip').textContent='正在读取照片 '+(n+1)+' / '+Math.min(list.length,positions.length);
      try{
        const img=await decode(file);
        pictures[positions[n]]=prepare({file,aspect:0,zoom:1,turn:0,x:0,y:0},img);
        img.width=1;n++;
      }catch(e){bad++}
    }
  }finally{if(n)redraw();else updateTip();setBusy(false)}
  if(n)showMonth(positions[0]);
  const extra=list.length-bad-n;
  if(bad||extra)toast((bad?bad+' 张无法读取，请使用 JPG、PNG 或 WebP。':'')+(extra?'已跳过多出的 '+extra+' 张。':''),5200);
}
picker.onchange=()=>addFiles(picker.files,selection);
$('bulk').onclick=()=>choose(-1);
$('clear').onclick=async()=>{
  if(await ask('清空所有照片？','这将移除当前选择和构图调整，原始照片会保留在设备上。')){
    pictures.fill(null);video.pause();redraw();resetPlayer();
  }
};
for(let i=0;i<12;i++){
  const b=document.createElement('button');months.append(b);b.dataset.n=i;
  b.onclick=()=>pictures[i]?editPhoto(i):choose(i);
  b.ondragstart=e=>{
    if(!pictures[i]){e.preventDefault();return}
    dragId=i;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i));
  };
  b.ondragend=()=>{dragId=-1;clearDrag()};
  $('move').add(new Option('移至 '+(i+1)+' 月',String(i)));
}
function clearDrag(){
  $('drop').classList.remove('dropping');for(const b of months.children)b.classList.remove('over');
}
document.addEventListener('dragover',e=>{
  e.preventDefault();clearDrag();if(busy||document.querySelector('dialog[open]'))return;
  const slot=e.target.closest('.slot');
  if(slot)slot.classList.add('over');else if(dragId<0)$('drop').classList.add('dropping');
});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)clearDrag()});
document.addEventListener('drop',e=>{
  e.preventDefault();clearDrag();if(busy||document.querySelector('dialog[open]'))return;
  const target=+(e.target.closest('.slot')?.dataset.n??-1);
  if(dragId>=0){
    if(target>=0){[pictures[target],pictures[dragId]]=[pictures[dragId],pictures[target]];redraw();showMonth(target)}
    dragId=-1;
  }else addFiles(e.dataTransfer.files,target);
});
async function editPhoto(i){
  if(busy)return;setBusy(true);video.pause();
  try{
    const img=await decode(pictures[i].file);
    edit={img,i,obj:{...pictures[i]}};
    $('editName').textContent=(i+1)+' 月 · 调整照片';$('move').value=i;
    drawEdit();$('editDlg').showModal();
  }catch(e){toast('未能读取原图，请重新选择照片。')}
  finally{setBusy(false)}
}
for(const preset of $('aspect').options){
  if(preset.value==='0')continue;
  const [w,h]=preset.textContent.split(':').map(Number);
  preset.value=String(w/h);
}
function drawEdit(){
  const o=edit.obj,c=$('crop'),natural=orientedRatio(o,edit.img);
  const [w,h]=sizeOf(o.aspect||natural,960,960);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h}
  const full=!o.aspect&&o.zoom===1;
  $('zoom').value=o.zoom;
  $('zoomLabel').textContent=Math.round(o.zoom*100)+'%';
  $('aspect').value=String(o.aspect);
  $('fit').disabled=full;
  $('cropHint').textContent=full?'已按原图比例完整显示':'拖动调整位置，或恢复原图比例';
  c.style.cursor=full?'default':'move';
  framePhoto(c,o,edit.img);
}
$('zoom').oninput=e=>{edit.obj.zoom=+e.target.value;drawEdit()};
function reframe(aspect){
  Object.assign(edit.obj,{aspect,zoom:1,x:0,y:0});
  drawEdit();
}
$('aspect').onchange=e=>reframe(+e.target.value);
$('fit').onclick=()=>reframe(0);
$('turn').onclick=()=>{const o=edit.obj;o.turn=(o.turn+1)%4;o.x=o.y=0;drawEdit()};
let pointer=null;
$('crop').onpointerdown=e=>{
  if(!edit.obj.aspect&&edit.obj.zoom===1)return;
  e.target.setPointerCapture(e.pointerId);pointer={x:e.clientX,y:e.clientY,dx:edit.obj.x,dy:edit.obj.y,id:e.pointerId};
};
$('crop').onpointermove=e=>{
  if(pointer?.id!==e.pointerId)return;
  edit.obj.x=pointer.dx+(e.clientX-pointer.x)/e.target.clientWidth;
  edit.obj.y=pointer.dy+(e.clientY-pointer.y)/e.target.clientHeight;drawEdit();
};
$('crop').onlostpointercapture=()=>pointer=null;
$('editDlg').onclose=()=>{pointer=null;edit=null};
$('cancelEdit').onclick=()=>$('editDlg').close();
$('replace').onclick=()=>{const i=edit.i;$('editDlg').close();choose(i)};
$('remove').onclick=()=>{
  const i=edit.i;pictures[i]=null;$('editDlg').close();redraw();if(!count())resetPlayer();
};
$('apply').onclick=()=>{
  const j=+$('move').value;
  const updated=prepare(edit.obj,edit.img);
  pictures[edit.i]=pictures[j];pictures[j]=updated;
  $('editDlg').close();redraw();showMonth(j);
};
$('guide').onclick=()=>{video.pause();$('helpDlg').showModal()};

// Preview uses the very same composition function and time base as export.
let quietTimer,queuedMonth=null,lastT=-1;
function resetPlayer(){
  video.pause();if(ready)video.currentTime=0;
  $('cover').hidden=false;album.hidden=true;paintTime(0);
}
function updateMode(){
  const yours=count()&&!original;
  $('restart').hidden=$('restore').hidden=!count();$('restore').textContent=original?'返回我的预览':'查看原样片';
  $('badgeText').textContent=!ready?'正在加载样片':yours?'我的预览':'样片预览';
  $('centerPlay').setAttribute('aria-label',yours?'播放我的预览':'播放样片');
  lastT=-1;if(ready)paintTime(video.currentTime);
}
function showMonth(i){
  if(!ready){queuedMonth=i;return}
  video.pause();$('cover').hidden=true;
  video.currentTime=CUT.january+.5+i*CUT.month;paintTime(video.currentTime);
}
function paintTime(t){
  t=clamp(t,0,CUT.duration);
  $('time').textContent='00:'+pad(Math.floor(t));$('seek').value=t;
  $('seek').style.setProperty('--p',t/CUT.duration*100+'%');
  const inAlbum=t>=CUT.fade-.00001&&t<CUT.river;
  const display=!!(count()&&!original&&inAlbum);
  if(display&&lastT!==t){drawAlbum(preview,t);lastT=t}
  album.hidden=!display;
  stage.classList.toggle('gallery',inAlbum);
}
function track(){
  if(!video.paused){
    paintTime(video.currentTime);requestAnimationFrame(track);
  }
}
function controls(){
  stage.classList.remove('quiet');clearTimeout(quietTimer);
  quietTimer=setTimeout(()=>{if(!video.paused)stage.classList.add('quiet')},2100);
}
function playerState(){
  stage.classList.toggle('paused',video.paused);
  $('toggle').innerHTML=icon(video.paused?'play':'pause');
  $('toggle').setAttribute('aria-label',video.paused?'播放':'暂停');
  controls();if(!video.paused)track();else paintTime(video.currentTime);
}
function play(){
  if(!ready){toast('正在准备影片，请稍候。');return}
  if(!video.paused){video.pause();return}
  $('cover').hidden=true;
  if(video.ended||video.currentTime>=CUT.duration-.01)video.currentTime=0;
  video.play().catch(e=>{if(e.name!=='AbortError')toast('无法播放预览，请用 Chrome 或 Edge 打开。')});
}
video.onplay=video.onpause=playerState;
video.onseeked=video.ontimeupdate=()=>paintTime(video.currentTime);
video.onended=()=>{paintTime(CUT.duration);stage.classList.add('paused')};
stage.onclick=e=>{if(!e.target.closest('.controls'))play()};
stage.onpointermove=controls;stage.onfocusin=controls;
$('toggle').onclick=play;
$('seek').oninput=e=>{if(ready){$('cover').hidden=true;video.currentTime=+e.target.value;paintTime(+e.target.value)}};
$('soundBtn').onclick=()=>{
  video.muted=!video.muted;$('soundBtn').innerHTML=icon(video.muted?'mute':'sound');
  $('soundBtn').setAttribute('aria-label',video.muted?'取消静音':'静音');
};
$('expand').onclick=async()=>{
  if(document.fullscreenElement){await document.exitFullscreen();return}
  try{await stage.requestFullscreen()}catch(e){stage.classList.toggle('wideView')}
};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')stage.classList.remove('wideView');
  if(e.code==='Space'&&e.target===document.body&&!document.querySelector('dialog[open]')){e.preventDefault();play()}
});
$('jump').onclick=()=>{if(ready){$('cover').hidden=true;video.currentTime=CUT.fade;if(video.paused)play()}};
$('restart').onclick=()=>{
  if(!ready)return;
  original=false;updateMode();$('cover').hidden=true;video.currentTime=0;
  if(video.paused)play();
};
$('restore').onclick=()=>{
  original=!original;video.pause();updateMode();if(ready){$('cover').hidden=true;video.currentTime=CUT.january;play()}
};
async function startFilm(){
  try{
    await artReady;video.src=TicketMovie.load();
    video.onloadedmetadata=()=>{
      ready=true;updateMode();
      if(queuedMonth!==null){showMonth(queuedMonth);queuedMonth=null}
    };
    video.onerror=()=>{ready=false;$('badgeText').textContent='加载失败';toast('样片加载失败，请检查网络或换用新版 Chrome 或 Edge。',9000)};
  }catch(e){console.error(e);$('badgeText').textContent='加载失败';toast('模板读取失败，请检查文件是否完整。',9000)}
}
function progress(pc,download){
  if(download!==undefined){
    $('phase').textContent='正在加载影片素材';
    $('fill').style.width=(download*.2)+'%';
    $('percent').textContent=Math.floor(download*.2)+'%';
    return;
  }
  const overall=20+Math.floor(pc*.8);
  $('fill').style.width=overall+'%';$('percent').textContent=overall+'%';
  const seconds=pc/99*CUT.totalFrames/60;
  $('phase').textContent=seconds<CUT.launch?'合成江景与烟花':seconds<CUT.fade?'合成四季倒流':seconds<CUT.river?'合成十二个月的照片':pc<99?'合成跨年祝福':'正在封装 MP4';
}
let resultURL='';
$('lastDownload').onclick=()=>{video.pause();$('result').showModal()};
if(matchMedia('(max-width: 700px)').matches)$('quality').value='720';
$('quality').onchange=()=>{$('qualityNote').hidden=$('quality').value!=='2160'};
function cancelRender(){if(controller){controller.abort();$('stop').disabled=true;$('phase').textContent='正在取消'}}
$('stop').onclick=cancelRender;
$('result').oncancel=e=>{if(controller){e.preventDefault();cancelRender()}};
$('result').onclose=()=>{$('output').pause()};
$('retry').onclick=$('closeResult').onclick=()=>$('result').close();
window.addEventListener('beforeunload',e=>{if(controller){e.preventDefault();e.returnValue=''}});
$('make').onclick=async()=>{
  if(busy)return;
  if(count()!==12){
    toast('还差 '+(12-count())+' 张照片，请先补齐空缺的月份。');
    months.children[pictures.indexOf(null)].focus();return
  }
  if(!ready){toast('正在加载模板，请稍后再试。');return}
  video.pause();setBusy(true);
  discardResult();
  const h=+$('quality').value;
  const {width,fps,label}=TicketMovie.formats[h];
  controller=new AbortController();$('state').textContent='正在生成 '+label+' 视频';
  const fullRes=h===2160?make4KAlbum(controller.signal):null;
  $('done').hidden=$('error').hidden=$('closeResult').hidden=true;
  $('stop').disabled=$('working').hidden=false;progress(0,0);
  if(fullRes)$('phase').textContent='正在准备 4K 素材';
  $('result').showModal();
  try{
    const blob=await TicketMovie.render(h,fullRes?fullRes.draw:drawAlbum,progress,controller.signal);
    controller.signal.throwIfAborted();
    resultURL=URL.createObjectURL(blob);
    $('state').textContent='你的跨年短片已生成';
    $('working').hidden=true;$('done').hidden=false;
    $('lastDownload').hidden=false;$('output').src=resultURL;$('downloadLink').href=resultURL;
    $('downloadLink').download='如果时间可以倒流-我的2026-'+label+'.mp4';
    $('report').textContent=[label,width+' × '+h,fps+' 帧 / 秒',CUT.duration+' 秒',(blob.size/1048576).toFixed(1)+' MB'].join('  ·  ');
  }catch(e){
    if(controller.signal.aborted){$('result').close();toast('已取消，照片和调整都已保留。');return}
    console.error(e);
    $('state').textContent='未能生成视频';$('working').hidden=true;$('error').hidden=false;
    $('reason').textContent=/[\u3400-\u9fff]/.test(e.message)?e.message:(fullRes?'4K 编码未完成。请用新版桌面 Chrome 或 Edge，或改选 1080P。照片和构图已保留。':'设备编码失败，请用新版电脑 Chrome 或 Edge 打开并尝试 720P 轻量版。照片和构图已保留。');
  }finally{
    fullRes?.dispose();
    controller=null;setBusy(false);$('closeResult').hidden=false;
  }
};
redraw();


document.addEventListener('DOMContentLoaded',startFilm,{once:true});
