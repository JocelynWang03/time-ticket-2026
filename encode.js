'use strict';
// H.264 + AAC in an ISO base media file. Sample positions refer to the bundled master.
window.TicketMovie=(()=>{
  function binary(s){
    if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s);
    const a=atob(s),b=new Uint8Array(a.length);
    for(let i=0;i<a.length;i++)b[i]=a.charCodeAt(i);
    return b;
  }
  const formats={
    2160:{width:3840,fps:30,bitrate:44000000,level:'33',label:'4K'},
    1080:{width:1920,fps:60,bitrate:22000000,level:'2a',label:'1080P'},
    720:{width:1280,fps:30,bitrate:7800000,level:'1f',label:'720P'}
  };
  // Download only the intro and ending for the requested resolution.
  const loaded=new WeakMap();
  async function loadBytes(source,signal,progress){
    signal.throwIfAborted();
    if(loaded.has(source))return loaded.get(source);
    const bytes=new Uint8Array(source.size);
    let next=0,received=0;
    const pending=new AbortController();
    const stop=()=>pending.abort();
    signal.addEventListener('abort',stop,{once:true});
    async function worker(){
      while(next<source.pieces.length){
        const {file,at,length}=source.pieces[next++];
        for(let attempt=0;attempt<3;attempt++){
          pending.signal.throwIfAborted();
          try{
            const r=await fetch(file,{signal:pending.signal,credentials:'omit',mode:'same-origin'});
            if(!r.ok)throw Error('HTTP '+r.status);
            const part=new Uint8Array(await r.arrayBuffer());
            if(part.length!==length)throw Error('模板文件不完整');
            bytes.set(part,at);
            received+=length;
            progress(0,Math.floor(received/source.size*100));
            break;
          }catch(e){
            pending.signal.throwIfAborted();
            if(attempt===2)throw Error('模板下载失败。请检查网络后重新生成，照片和构图已保留。');
            await new Promise(done=>setTimeout(done,600*(attempt+1)));
          }
        }
      }
    }
    try{
      progress(0,0);
      await Promise.all([worker(),worker(),worker()]);
      signal.throwIfAborted();
      if(received!==source.size)throw Error('模板下载不完整，请重新生成。');
      loaded.set(source,bytes);
      return bytes;
    }finally{
      stop();
      signal.removeEventListener('abort',stop);
    }
  }
  function loadScript(name,signal){
    signal.throwIfAborted();
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      const finish=error=>{
        signal.removeEventListener('abort',stop);
        script.remove();error?reject(error):resolve();
      };
      const stop=()=>finish(signal.reason);
      signal.addEventListener('abort',stop,{once:true});
      script.src='assets/'+name+'.js';
      script.onload=()=>finish();
      script.onerror=()=>finish(Error('4K 素材加载失败。请检查网络连接或网页文件是否完整。'));
      document.head.append(script);
    });
  }
  async function load4K(signal){
    if(!window.TICKET4K)await loadScript('uhd',signal);
    const m=window.TICKET4K;
    if(!m||m.edition!==CUT.edition||!m.idx[0]?.[2]||!m.idx[CUT.endFrame]?.[2]||
       m.width!==3840||m.height!==2160||m.step!==2)
      throw Error('4K 素材与当前影片版本不匹配，请重新打开完整网页。');
    return m;
  }
  function load(){
    const m=window.TICKET;
    if(m.edition!==CUT.edition||!m.idx[CUT.endFrame]?.[2]||m.idx.length!==CUT.totalFrames||CUT.duration*60!==CUT.totalFrames)
      throw Error('模板时间轴与视频版本不匹配');
    return 'assets/preview.mp4?v=mobile1';
  }
  const string=s=>new TextEncoder().encode(s);
  const zeros=n=>new Uint8Array(n);
  function numbers(size,vs){
    const bytes=zeros(vs.length*size),view=new DataView(bytes.buffer);
    vs.forEach((v,i)=>size===4?view.setUint32(i*4,v):view.setUint16(i*2,v));
    return bytes;
  }
  const u32=(...n)=>numbers(4,n),u16=(...n)=>numbers(2,n);
  function concat(...xs){
    const bytes=zeros(xs.reduce((n,b)=>n+b.byteLength,0));
    let i=0;for(const x of xs){bytes.set(x,i);i+=x.byteLength}return bytes;
  }
  function box(type,...xs){
    return concat(u32(8+xs.reduce((n,b)=>n+b.byteLength,0)),string(type),...xs);
  }
  const full=(type,flags,...xs)=>box(type,u32(flags),...xs);
  function mux(samples,desc,w,h,fps){
    const n=samples.length,step=60000/fps;
    if(n!==CUT.duration*fps||!desc||new Set(samples.map(s=>s.id)).size!==n||samples.some(s=>s.id<0||s.id>=n))
      throw Error('浏览器编码时丢失了画面，请尝试切换清晰度后重试。');
    const prefix=binary(TICKET.prefix),audio=binary(TICKET.moov);
    const keys=[],sizes=[],ctts=[];
    let total=0;
    samples.forEach(({key,id,bytes},i)=>{
      if(key)keys.push(i+1);total+=bytes.length;sizes.push(bytes.length);
      const offset=step*(id-i);
      if(ctts.at(-1)===offset)ctts[ctts.length-2]++;
      else ctts.push(1,offset);
    });
    const tkhd=full('tkhd',7,u32(0,0,2,0,CUT.duration*1000,0,0,0,0),
      u32(65536,0,0,0,65536,0,0,0,1073741824,w*65536,h*65536));
    const mdhd=full('mdhd',0,u32(0,0,60000,CUT.duration*60000),u16(0x55c4,0));
    const hdlr=full('hdlr',0,u32(0),string('vide'),zeros(12),string('VideoHandler\0'));
    const avc1=box('avc1',zeros(6),u16(1),zeros(16),u16(w,h),u32(0x480000,0x480000,0),
      u16(1),zeros(32),u16(24,65535),box('avcC',desc));
    const stbl=box('stbl',full('stsd',0,u32(1),avc1),full('stts',0,u32(1,n,step)),
      ctts.length>2?full('ctts',0x01000000,u32(ctts.length/2,...ctts)):zeros(0),
      full('stss',0,u32(keys.length,...keys)),full('stsc',0,u32(1,1,n,1)),
      full('stsz',0,u32(0,n,...sizes)),full('stco',0,u32(1,prefix.byteLength+8)));
    const dinf=box('dinf',full('dref',0,u32(1),full('url ',1)));
    const minf=box('minf',full('vmhd',1,zeros(8)),dinf,stbl);
    const video=box('trak',tkhd,box('mdia',mdhd,hdlr,minf));
    // Keep the master's audio track and its AAC priming edit, unmodified.
    return new Blob([prefix,u32(total+8),string('mdat'),...samples.map(s=>s.bytes),box('moov',audio,video)],{type:'video/mp4'});
  }
  const tick=()=>new Promise(r=>setTimeout(r,2));
  async function render(h,draw,onprogress,signal){
    if(!window.isSecureContext||!window.VideoEncoder||!window.VideoDecoder)
      throw Error('当前环境无法导出 MP4。请用新版电脑端 Chrome 或 Edge 打开此链接。');
    const {width:w,fps,bitrate,level}=formats[h],step=60/fps,uhd=h===2160;
    const cfg={width:w,height:h,bitrate,framerate:fps,
      latencyMode:uhd?'realtime':'quality',avc:{format:'avc'}};
    let config;
    for(const profile of uhd?['6400','4d00','4200']:['4200','4d00','6400']){
      const c={...cfg,codec:'avc1.'+profile+level};
      if((await VideoEncoder.isConfigSupported(c)).supported){config=c;break}
    }
    if(!config)throw Error(uhd?'当前设备不支持 4K H.264 编码，请改选 1080P 或 720P。照片和构图已保留。':'当前浏览器不支持此规格的 H.264 编码。请使用电脑端 Chrome 或 Edge，或切换清晰度后再试。');
    const source=uhd?await load4K(signal):TICKET;
    signal.throwIfAborted();
    const decCfg={codec:source.codec,description:binary(source.config),codedWidth:source.width||1920,codedHeight:source.height||1080};
    if(uhd&&!(await VideoDecoder.isConfigSupported(decCfg)).supported)
      throw Error('当前设备无法解码 4K 素材，请改选 1080P 或 720P。');
    const bytes=await loadBytes(source,signal,onprogress);
    const transfer=uhd&&typeof OffscreenCanvas!=='undefined'&&
      typeof OffscreenCanvas.prototype.transferToImageBitmap==='function';
    const canvas=transfer?new OffscreenCanvas(w,h):document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:uhd});
    const samples=[];
    let encoder,decoder,description,failure,reported=-1;
    const check=()=>{signal.throwIfAborted();if(failure)throw failure};
    const fail=e=>{failure=e};
    function output(chunk,meta){
      const bytes=zeros(chunk.byteLength);chunk.copyTo(bytes);
      if(meta?.decoderConfig?.description)description=new Uint8Array(meta.decoderConfig.description);
      samples.push({bytes,id:Math.round(chunk.timestamp*fps/1e6),key:chunk.type==='key'});
      const pc=Math.floor(99*samples.length/(CUT.duration*fps));
      if(pc!==reported){onprogress(pc);reported=pc}
    }
    const timestamp=i=>Math.round(i*1e6/60);
    function put(i,frame){
      // Hand off the completed surface instead of retaining a series of 32 MB canvases.
      const bitmap=transfer&&!frame?canvas.transferToImageBitmap():null;
      let f=frame;
      try{
        if(!f)f=new VideoFrame(bitmap||canvas,{timestamp:timestamp(i),duration:timestamp(i+step)-timestamp(i)});
        encoder.encode(f,{keyFrame:i%120===0||i===CUT.endFrame||i===CUT.startFrame});
      }finally{
        if(!frame)f?.close();
        bitmap?.close();
      }
    }
    function decoded(frame){
      try{
        const i=Math.round(frame.timestamp*60/1e6);
        if(i%step||signal.aborted||failure)return;
        if(frame.displayWidth===w&&frame.displayHeight===h)put(i,frame);
        else{ctx.drawImage(frame,0,0,w,h);put(i)}
      }catch(e){fail(e)}finally{frame.close()}
    }
    async function wait(){
      const started=performance.now();
      while(encoder.encodeQueueSize>=(uhd?3:5)||decoder.decodeQueueSize>=(uhd?3:6)){
        check();
        if(performance.now()-started>30000)
          throw Error('设备编码超时，请关闭其他应用后重试，或选择较低清晰度。照片和构图已保留。');
        await tick();
      }
      check();
    }
    async function clip(from,to){
      for(let i=from;i<to;i+=source.step||1){
        await wait();
        const [pos,len,key]=source.idx[i];
        decoder.decode(new EncodedVideoChunk({type:key?'key':'delta',timestamp:timestamp(i),
          data:bytes.subarray(pos,pos+len)}));
        if(i%16===0)await tick();
      }
      await decoder.flush();check();
    }
    try{
      encoder=new VideoEncoder({output,error:fail});encoder.configure(config);
      decoder=new VideoDecoder({output:decoded,error:fail});decoder.configure(decCfg);
      await clip(0,CUT.startFrame);
      if(uhd){await encoder.flush();check()}
      for(let i=CUT.startFrame;i<CUT.endFrame;i++){
        if(i%step)continue;
        await wait();
        // Bound the album queue to six 4K frames, independent of codec lookahead.
        if(uhd&&i>CUT.startFrame&&(i-CUT.startFrame)%12===0){await encoder.flush();check()}
        await draw(ctx,i/60);check();put(i);
        if(i%6===0)await tick();
      }
      await clip(CUT.endFrame,CUT.totalFrames);
      await encoder.flush();check();
      return mux(samples,description,w,h,fps);
    }finally{
      if(decoder&&decoder.state!=='closed')decoder.close();
      if(encoder&&encoder.state!=='closed')encoder.close();
      canvas.width=1;
    }
  }
  return {load,render,formats};
})();
