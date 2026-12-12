// Built-in multiplayer video & voice chat using Cloudflare Realtime SFU (vanilla WebRTC, no external SDK).
const Video=(()=>{
  const ICE_SERVERS=[{urls:['stun:stun.cloudflare.com:3478','stun:stun.l.google.com:19302']}];
  const IDLE_MS=20*60*1000;
  const WARN_MS=19*60*1000;
  const ZOOMS=[1,1.5,2,2.5];
  let joined=false,joining=false,micOn=true,camOn=true,hasCam=false,camPending=false,errMsg='',needGesture=false;
  let idleTimer=null,warnTimer=null,warnTick=null,warnEnd=0,lastAct=0;
  let showSelf=(()=>{try{return localStorage.getItem('iberiaSelfView')==='1'}catch(e){return false}})();
  let vidZoom=(()=>{try{let v=+localStorage.getItem('iberiaVidZoom');return ZOOMS.includes(v)?v:1}catch(e){return 1}})();
  let vidPan=(()=>{try{let o=JSON.parse(localStorage.getItem('iberiaVidPan')||'null');return o&&Number.isFinite(o.x)&&Number.isFinite(o.y)?{x:Math.max(-1,Math.min(1,o.x)),y:Math.max(-1,Math.min(1,o.y))}:{x:0,y:0}}catch(e){return {x:0,y:0}}})();
  let selectedCamId=(()=>{try{return localStorage.getItem('iberiaVidCam')||''}catch(e){return ''}})();
  function savePan(){try{localStorage.setItem('iberiaVidPan',JSON.stringify(vidPan))}catch(e){}}
  let localStream=null,selfStream=null,vidSender=null,vidTransceiver=null,cropState=null,pc=null,sessionId='',localTracks={audio:'',video:''};
  let remoteSubs=new Map();   // pid -> {sessionId,audioTrack,videoTrack,mids:[],stream:MediaStream}
  let midMap=new Map();       // mid -> {pid,kind}
  let queue=Promise.resolve(),gen=0;

  function sfuBase(){let u=typeof relayUrl==='function'?relayUrl():'';return u?u.replace(/\/+$/,'')+'/sfu':''}
  function enq(fn){const p=queue.then(fn,fn);queue=p.catch(()=>{});return p}
  async function api(method,path,body){
    const base=sfuBase();
    if(!base)throw Error('Video chat requires the Cloudflare relay server.');
    const opt={method,headers:{}};
    if(body!==undefined){opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(body)}
    const r=await fetch(base+path,opt);
    const txt=await r.text();
    let d=null;try{d=txt?JSON.parse(txt):{}}catch(e){throw Error('Unexpected response from video relay')}
    if(!r.ok)throw Error((d&&(d.error||d.errorDescription))||('Video server error ('+r.status+')'));
    return d;
  }
  function waitIce(conn){
    if(conn.iceGatheringState==='complete')return Promise.resolve();
    return new Promise(res=>{
      const done=()=>{conn.removeEventListener('icegatheringstatechange',onChg);clearTimeout(tm);res()};
      const onChg=()=>{if(conn.iceGatheringState==='complete')done()};
      const tm=setTimeout(done,900);
      conn.addEventListener('icegatheringstatechange',onChg);
    });
  }
  function publishState(){
    if(!joined||!sessionId)return Net.setVideo(null);
    Net.setVideo({sessionId,audioTrack:localTracks.audio,videoTrack:hasCam&&camOn?localTracks.video:'',micOn,camOn:hasCam&&camOn});
  }
  function stopLocalVideo(){
    stopCrop();
    if(localStream){
      for(const t of [...localStream.getVideoTracks()]){
        try{t.stop()}catch(e){}
        try{localStream.removeTrack(t)}catch(e){}
      }
    }
    selfStream=null;
  }
  function stopLocal(){
    stopCrop();
    if(localStream){for(const t of localStream.getTracks()){try{t.stop()}catch(e){}}localStream=null}
  }
  function videoConstraints(ignoreDev){
    const c={width:{ideal:480},height:{ideal:360},frameRate:{ideal:20,max:24}};
    if(!ignoreDev&&selectedCamId)c.deviceId={exact:selectedCamId};
    return c;
  }
  async function grabVideoTrack(){
    try{
      const s=await navigator.mediaDevices.getUserMedia({audio:false,video:videoConstraints(false)});
      return s.getVideoTracks()[0]||null;
    }catch(e){
      if(selectedCamId&&e&&(e.name==='NotFoundError'||e.name==='OverconstrainedError')){
        const s=await navigator.mediaDevices.getUserMedia({audio:false,video:videoConstraints(true)});
        return s.getVideoTracks()[0]||null;
      }
      throw e;
    }
  }
  function hideIdleWarn(){
    clearInterval(warnTick);warnTick=null;
    const w=$('videoIdleWarn');if(w)w.remove();
  }
  function showIdleWarn(){
    if(!joined)return;
    hideIdleWarn();
    warnEnd=Date.now()+(IDLE_MS-WARN_MS);
    const w=el('div',{id:'videoIdleWarn',className:'goldAlert',role:'alertdialog'},document.body);
    const h=el('h3',{className:'goldTitle'},w);
    el('span',{className:'vidWarnIco',innerHTML:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>'},h);
    h.append('Video Chat Idle');
    const p=el('p',{className:'goldSub'},w);
    p.append('Disconnecting in ');
    const sec=el('strong',{textContent:'60s'},p);
    p.append(' due to inactivity.');
    el('p',{className:'goldSub muted',textContent:'Move the mouse, tap, or click anywhere to stay connected.'},w);
    const upd=()=>{
      const left=Math.max(1,Math.ceil((warnEnd-Date.now())/1000));
      sec.textContent=left+'s';
    };
    upd();
    warnTick=setInterval(upd,500);
  }
  function bumpIdle(fromUser){
    if(!joined)return;
    if($('videoIdleWarn')&&!fromUser)return;
    hideIdleWarn();
    clearTimeout(warnTimer);warnTimer=null;
    clearTimeout(idleTimer);idleTimer=null;
    warnTimer=setTimeout(showIdleWarn,WARN_MS);
    idleTimer=setTimeout(()=>{
      if(!joined)return;
      hideIdleWarn();
      errMsg='Video ended after 20 minutes of inactivity. Tap Join Video to reconnect.';
      teardown(true);
    },IDLE_MS);
  }
  function onUserAct(){
    if(!joined)return;
    if($('videoIdleWarn')){lastAct=Date.now();bumpIdle(true);return}
    const now=Date.now();
    if(now-lastAct<1000)return;
    lastAct=now;
    bumpIdle(true);
  }
  function stopCrop(){
    if(!cropState)return;
    clearInterval(cropState.tm);
    try{cropState.track.stop()}catch(e){}
    try{cropState.vid.srcObject=null;cropState.vid.remove()}catch(e){}
    cropState=null;
  }
  async function getOutVideoTrack(rawVTr){
    if(!rawVTr)return null;
    if(vidZoom<=1){
      stopCrop();
      try{const cap=rawVTr.getCapabilities&&rawVTr.getCapabilities();if(cap&&cap.zoom)await rawVTr.applyConstraints({advanced:[{zoom:Math.max(cap.zoom.min,Math.min(cap.zoom.max,1))}]})}catch(e){}
      return rawVTr;
    }
    try{
      const cap=rawVTr.getCapabilities&&rawVTr.getCapabilities();
      if(cap&&cap.zoom&&cap.zoom.max>1){
        stopCrop();
        const z=Math.max(cap.zoom.min,Math.min(cap.zoom.max,vidZoom));
        await rawVTr.applyConstraints({advanced:[{zoom:z}]});
        return rawVTr;
      }
    }catch(e){}
    if(cropState){cropState.zoom=vidZoom;return cropState.track}
    const vid=document.createElement('video');
    vid.muted=true;vid.playsInline=true;vid.autoplay=true;
    vid.style.cssText='position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
    vid.srcObject=new MediaStream([rawVTr]);
    document.body.appendChild(vid);
    vid.play().catch(()=>{});
    const cv=document.createElement('canvas');cv.width=480;cv.height=360;
    const ctx=cv.getContext('2d');
    const st={vid,cv,track:null,tm:null,zoom:vidZoom};
    const draw=()=>{
      const vw=vid.videoWidth,vh=vid.videoHeight;
      if(!vw||!vh||vid.readyState<2)return;
      const z=st.zoom,ar=cv.width/cv.height;
      let bw=vw,bh=vh;
      if(vw/vh>ar)bw=vh*ar;else bh=vw/ar;
      const sw=bw/z,sh=bh/z,maxX=(vw-sw)/2,maxY=(vh-sh)/2;
      const sx=Math.max(0,Math.min(vw-sw,maxX+vidPan.x*maxX));
      const sy=Math.max(0,Math.min(vh-sh,maxY+vidPan.y*maxY));
      ctx.drawImage(vid,sx,sy,sw,sh,0,0,cv.width,cv.height);
    };
    st.tm=setInterval(draw,50);
    const cs=cv.captureStream(20);
    st.track=cs.getVideoTracks()[0];
    cropState=st;
    return st.track;
  }
  function teardown(keepErr){
    gen++;
    clearTimeout(warnTimer);warnTimer=null;
    clearTimeout(idleTimer);idleTimer=null;
    hideIdleWarn();
    stopCrop();
    vidSender=null;vidTransceiver=null;selfStream=null;
    if(pc){try{pc.ontrack=null;pc.onconnectionstatechange=null;pc.close()}catch(e){}pc=null}
    stopLocal();
    sessionId='';localTracks={audio:'',video:''};remoteSubs.clear();midMap.clear();
    joined=false;joining=false;hasCam=false;camPending=false;needGesture=false;
    if(!keepErr)errMsg='';
    try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}
    if(typeof Net!=='undefined'&&Net.active)Net.setVideo(null);
    render();
  }
  function addVideoTransceiver(outVTr){
    let t;
    try{
      t=pc.addTransceiver(outVTr,{direction:'sendonly',sendEncodings:[
        {rid:'h',maxBitrate:300000,scaleResolutionDownBy:1},
        {rid:'q',maxBitrate:90000,scaleResolutionDownBy:2}
      ]});
    }catch(e){t=pc.addTransceiver(outVTr,{direction:'sendonly'})}
    vidTransceiver=t;vidSender=t.sender;
    return t;
  }
  async function startSession(myGen){
    const sess=await api('POST','/sessions/new');
    if(myGen!==gen)return;
    sessionId=sess.sessionId;
    pc=new RTCPeerConnection({iceServers:ICE_SERVERS,bundlePolicy:'max-bundle'});
    pc.ontrack=ev=>{
      const info=ev.transceiver&&midMap.get(ev.transceiver.mid);
      if(!info)return;
      const sub=remoteSubs.get(info.pid);
      if(!sub)return;
      const tr=ev.track;
      if(![...sub.stream.getTracks()].some(x=>x.id===tr.id))sub.stream.addTrack(tr);
      render();
    };
    pc.onconnectionstatechange=()=>{
      if(!pc||myGen!==gen)return;
      if(pc.connectionState==='failed'){errMsg='Video connection dropped. Tap Join Video to reconnect.';teardown(true)}
    };
    const pubs=[],uid=()=>Math.random().toString(36).slice(2,8);
    const aTr=localStream.getAudioTracks()[0];
    if(aTr){
      aTr.enabled=micOn;
      const t=pc.addTransceiver(aTr,{direction:'sendonly'});
      localTracks.audio='a-'+uid();
      pubs.push({transceiver:t,trackName:localTracks.audio,kind:'audio'});
    }
    const rawVTr=localStream.getVideoTracks()[0];
    hasCam=!!rawVTr;
    if(rawVTr){
      rawVTr.enabled=camOn;
      const outVTr=await getOutVideoTrack(rawVTr);
      if(myGen!==gen)return;
      outVTr.enabled=camOn;
      selfStream=new MediaStream([outVTr]);
      const t=addVideoTransceiver(outVTr);
      localTracks.video='v-'+uid();
      pubs.push({transceiver:t,trackName:localTracks.video,kind:'video'});
    }else camOn=false;
    const offer=await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitIce(pc);
    if(myGen!==gen)return;
    const reqTracks=pubs.map(x=>({location:'local',mid:x.transceiver.mid,trackName:x.trackName}));
    const res=await api('POST','/sessions/'+sessionId+'/tracks/new',{
      sessionDescription:{type:pc.localDescription.type,sdp:pc.localDescription.sdp},
      tracks:reqTracks
    });
    if(myGen!==gen)return;
    if(res.sessionDescription)await pc.setRemoteDescription(res.sessionDescription);
    joined=true;joining=false;errMsg='';
    publishState();
    bumpIdle(true);
    render();
    enq(()=>syncRemote(myGen));
  }
  async function join(){
    if(joined||joining||!Net.active)return;
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){
      errMsg='This browser does not support camera or microphone chat.';render();return;
    }
    joining=true;errMsg='';micOn=true;camOn=true;const myGen=++gen;render();
    try{if(typeof sndKeep!=='undefined'&&sndKeep)sndKeep.pause()}catch(e){}
    try{if(navigator.audioSession)navigator.audioSession.type='play-and-record'}catch(e){}
    const grab=async()=>{
      const audio={echoCancellation:true,noiseSuppression:true,autoGainControl:true};
      try{
        return await navigator.mediaDevices.getUserMedia({audio,video:videoConstraints(false)});
      }catch(e){
        if(selectedCamId&&e&&(e.name==='NotFoundError'||e.name==='OverconstrainedError')){
          try{return await navigator.mediaDevices.getUserMedia({audio,video:videoConstraints(true)})}catch(e2){e=e2}
        }
        if(e&&(e.name==='NotFoundError'||e.name==='NotReadableError'||e.name==='OverconstrainedError')){
          return await navigator.mediaDevices.getUserMedia({audio,video:false});
        }
        throw e;
      }
    };
    try{
      try{localStream=await grab()}
      catch(e){
        if(/AudioSession/i.test(String(e&&e.message))){
          try{if(navigator.audioSession)navigator.audioSession.type='auto'}catch(_){}
          await new Promise(r=>setTimeout(r,80));
          try{if(navigator.audioSession)navigator.audioSession.type='play-and-record'}catch(_){}
          localStream=await grab();
        }else throw e;
      }
      if(myGen!==gen){stopLocal();return}
      refreshDevices();
      await enq(()=>startSession(myGen));
    }catch(e){
      if(myGen!==gen)return;
      const msg=e&&e.name==='NotAllowedError'?'Camera/microphone permission was denied in your browser.':(e&&e.message)||'Could not start video chat.';
      errMsg=msg;teardown(true);
    }
  }
  async function syncRemote(myGen){
    if(!joined||!pc||!sessionId||myGen!==gen||!Net.active||!Net.lobby)return;
    const people=(Net.lobby.people||[]).filter(p=>p.id!==Net.myId&&p.connected&&p.video&&p.video.sessionId);
    const activeIds=new Set(people.map(p=>p.id));
    // Close tracks for players who left or restarted their SFU session
    const toClose=[];
    for(const [pid,sub] of [...remoteSubs.entries()]){
      const p=people.find(x=>x.id===pid);
      if(!p||p.video.sessionId!==sub.sessionId||p.video.audioTrack!==sub.audioTrack||p.video.videoTrack!==sub.videoTrack){
        for(const mid of sub.mids){toClose.push({mid});midMap.delete(mid)}
        for(const tr of sub.stream.getTracks()){try{tr.stop()}catch(e){}}
        remoteSubs.delete(pid);
      }
    }
    if(toClose.length){
      try{await api('PUT','/sessions/'+sessionId+'/tracks/close',{tracks:toClose,force:true})}catch(e){}
    }
    // Subscribe to new remote tracks
    const wanted=[];const rid=people.length>3?'q':'h';
    for(const p of people){
      if(remoteSubs.has(p.id))continue;
      const v=p.video,sub={sessionId:v.sessionId,audioTrack:v.audioTrack||'',videoTrack:v.videoTrack||'',mids:[],stream:new MediaStream()};
      let hasAny=false;
      if(v.audioTrack){wanted.push({pid:p.id,kind:'audio',req:{location:'remote',sessionId:v.sessionId,trackName:v.audioTrack}});hasAny=true}
      if(v.videoTrack){wanted.push({pid:p.id,kind:'video',req:{location:'remote',sessionId:v.sessionId,trackName:v.videoTrack,simulcast:{preferredRid:rid,priorityOrdering:'asciibetical'}}});hasAny=true}
      if(hasAny)remoteSubs.set(p.id,sub);
    }
    if(wanted.length){
      try{
        const res=await api('POST','/sessions/'+sessionId+'/tracks/new',{tracks:wanted.map(w=>w.req)});
        if(myGen!==gen||!pc)return;
        const rTracks=res.tracks||[];
        rTracks.forEach((rt,idx)=>{
          const w=wanted[idx];if(!w||!rt.mid)return;
          const sub=remoteSubs.get(w.pid);if(!sub)return;
          sub.mids.push(rt.mid);midMap.set(rt.mid,{pid:w.pid,kind:w.kind});
        });
        if(res.requiresImmediateRenegotiation&&res.sessionDescription){
          await pc.setRemoteDescription(res.sessionDescription);
          const ans=await pc.createAnswer();
          await pc.setLocalDescription(ans);
          await api('PUT','/sessions/'+sessionId+'/renegotiate',{
            sessionDescription:{type:pc.localDescription.type,sdp:pc.localDescription.sdp}
          });
        }
      }catch(e){
        for(const w of wanted)remoteSubs.delete(w.pid);
      }
    }
    render();
  }
  function toggleMic(){
    if(!joined||!localStream)return;
    micOn=!micOn;
    for(const t of localStream.getAudioTracks())t.enabled=micOn;
    publishState();render();
  }
  async function toggleCam(){
    if(!joined||!localStream||!hasCam||camPending)return;
    if(camOn){
      camOn=false;
      stopLocalVideo();
      localTracks.video='';
      publishState();render();
      const myGen=gen,oldSender=vidSender,oldTr=vidTransceiver;
      vidSender=null;vidTransceiver=null;
      enq(async()=>{
        if(oldSender){try{await oldSender.replaceTrack(null)}catch(e){}}
        if(oldTr&&oldTr.mid&&pc&&sessionId&&myGen===gen){
          try{await api('PUT','/sessions/'+sessionId+'/tracks/close',{tracks:[{mid:oldTr.mid}],force:true})}catch(e){}
        }
      });
      return;
    }
    camPending=true;errMsg='';render();
    const myGen=gen;
    try{
      const rawVTr=await grabVideoTrack();
      if(myGen!==gen||!joined||!localStream){if(rawVTr)try{rawVTr.stop()}catch(e){}return}
      if(!rawVTr)throw Error('No camera found.');
      localStream.addTrack(rawVTr);
      const outVTr=await getOutVideoTrack(rawVTr);
      if(myGen!==gen||!joined){stopLocalVideo();return}
      selfStream=new MediaStream([outVTr]);
      camOn=true;
      refreshDevices();
      await enq(async()=>{
        if(myGen!==gen||!pc||!sessionId)return;
        const t=addVideoTransceiver(outVTr);
        localTracks.video='v-'+Math.random().toString(36).slice(2,8);
        const offer=await pc.createOffer();
        await pc.setLocalDescription(offer);
        await waitIce(pc);
        if(myGen!==gen||!pc||!sessionId)return;
        const res=await api('POST','/sessions/'+sessionId+'/tracks/new',{
          sessionDescription:{type:pc.localDescription.type,sdp:pc.localDescription.sdp},
          tracks:[{location:'local',mid:t.mid,trackName:localTracks.video}]
        });
        if(myGen!==gen||!pc)return;
        if(res.sessionDescription)await pc.setRemoteDescription(res.sessionDescription);
        publishState();
      });
    }catch(e){
      if(myGen===gen){
        camOn=false;stopLocalVideo();localTracks.video='';
        errMsg=(e&&e.name==='NotAllowedError')?'Camera permission was denied in your browser.':(e&&e.message)||'Could not turn camera back on.';
        publishState();
      }
    }finally{
      if(myGen===gen){camPending=false;render()}
    }
  }
  async function switchCamera(){
    if(!joined||!localStream||!camOn||camPending)return;
    camPending=true;errMsg='';render();
    const myGen=gen;
    try{
      const rawVTr=await grabVideoTrack();
      if(myGen!==gen||!joined||!localStream){if(rawVTr)try{rawVTr.stop()}catch(e){}return}
      if(!rawVTr)throw Error('Selected camera is not available.');
      stopLocalVideo();
      localStream.addTrack(rawVTr);
      const outVTr=await getOutVideoTrack(rawVTr);
      if(myGen!==gen||!joined){stopLocalVideo();return}
      selfStream=new MediaStream([outVTr]);
      if(vidSender){try{await vidSender.replaceTrack(outVTr)}catch(e){}}
      refreshDevices();
    }catch(e){
      if(myGen===gen)errMsg=(e&&e.message)||'Could not switch camera.';
    }finally{
      if(myGen===gen){camPending=false;render()}
    }
  }
  async function refreshDevices(){
    const card=$('videoSettingsCard'),sel=$('vidCamSelect'),hint=$('vidCamHint');
    if(!card||!sel)return;
    if(!navigator.mediaDevices||!navigator.mediaDevices.enumerateDevices){card.hidden=true;return}
    card.hidden=false;
    try{
      const devs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
      sel.replaceChildren();
      el('option',{value:'',textContent:'Automatic (default)'},sel);
      let hasNamed=false,foundSaved=false;
      devs.forEach((d,i)=>{
        if(d.label)hasNamed=true;
        if(d.deviceId&&d.deviceId===selectedCamId)foundSaved=true;
        el('option',{value:d.deviceId,textContent:d.label||('Camera '+(i+1))},sel);
      });
      if(selectedCamId&&!foundSaved){
        el('option',{value:selectedCamId,textContent:'Saved camera (not connected)'},sel);
      }
      sel.value=selectedCamId;
      if(!sel._bound){
        sel._bound=true;
        sel.onchange=()=>{
          selectedCamId=sel.value;
          try{localStorage.setItem('iberiaVidCam',selectedCamId)}catch(e){}
          if(joined&&camOn&&!camPending)switchCamera();
        };
      }
      if(hint){
        hint.textContent=devs.length&&!hasNamed?'Join video once to see camera names.':(!devs.length?'No camera detected on this device.':'');
        hint.hidden=!hint.textContent;
      }
    }catch(e){}
  }
  async function cycleZoom(){
    if(!joined||!localStream||!hasCam)return;
    vidZoom=ZOOMS[(ZOOMS.indexOf(vidZoom)+1)%ZOOMS.length];
    try{localStorage.setItem('iberiaVidZoom',String(vidZoom))}catch(e){}
    const rawVTr=localStream.getVideoTracks()[0];
    if(rawVTr){
      const outVTr=await getOutVideoTrack(rawVTr);
      if(outVTr){
        outVTr.enabled=camOn;
        selfStream=new MediaStream([outVTr]);
        if(vidSender){try{await vidSender.replaceTrack(outVTr)}catch(e){}}
      }
    }
    render();
  }
  function toggleSelf(){
    showSelf=!showSelf;
    try{localStorage.setItem('iberiaSelfView',showSelf?'1':'0')}catch(e){}
    render();
  }
  function attachStream(vid,stream,muted){
    vid.playsInline=true;vid.autoplay=true;vid.muted=muted;
    if(vid.srcObject!==stream)vid.srcObject=stream;
    const p=vid.play();
    if(p&&p.catch)p.catch(()=>{if(!muted){needGesture=true;render()}});
  }
  function resumeAudio(){
    needGesture=false;
    document.querySelectorAll('#videoGrid video').forEach(v=>{if(!v.muted)v.play().catch(()=>{})});
    render();
  }
  const ICO={
    micOn:'<svg viewBox="0 0 24 24"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>',
    micOff:'<svg viewBox="0 0 24 24"><line x1="2" y1="2" x2="22" y2="22"/><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"/><path d="M5 10v2a7 7 0 0 0 12 5"/><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12"/><line x1="12" y1="19" x2="12" y2="22"/></svg>',
    camOn:'<svg viewBox="0 0 24 24"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.934a.5.5 0 0 0-.777-.416L16 11"/><rect x="2" y="6" width="14" height="12" rx="2"/></svg>',
    camOff:'<svg viewBox="0 0 24 24"><path d="M10.66 6H14a2 2 0 0 1 2 2v2.5l5.248-3.062A.5.5 0 0 1 22 7.87v8.196"/><path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
    selfOn:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="14" rx="2"/><rect x="13" y="10" width="6" height="5" rx="1" fill="currentColor" stroke="none"/></svg>',
    selfOff:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="14" rx="2"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
    leave:'<svg viewBox="0 0 24 24"><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="22" y1="2" x2="2" y2="22"/></svg>'
  };
  function icoBtn(cls,svg,tip,fn,parent){
    const b=el('button',{type:'button',className:cls,title:tip,'aria-label':tip,innerHTML:svg},parent);
    b.onclick=fn;return b;
  }
  function personSeatColor(pid){
    if(typeof Net==='undefined'||!Net.lobby||!state||!state.players)return '#4c6b5c';
    const idx=Net.lobby.seats.indexOf(pid);
    if(idx>=0&&state.players[idx]&&typeof PAWN!=='undefined')return PAWN[state.players[idx].role]||'#4c6b5c';
    return '#4c6b5c';
  }
  function render(){
    const host=$('videoStrip');if(!host)return;
    const online=typeof Net!=='undefined'&&Net.active&&Net.status==='connected';
    host.hidden=!online;
    if(!online){if(joined||joining)teardown(false);return}
    host.classList.toggle('joined',joined);
    const bar=$('videoBar'),grid=$('videoGrid'),msg=$('videoMsg');
    if(!bar||!grid||!msg)return;
    bar.replaceChildren();
    bar.classList.toggle('pill',joined);
    const others=((Net.lobby&&Net.lobby.people)||[]).filter(p=>p.id!==Net.myId&&p.connected&&p.video);
    if(!joined){
      const b=el('button',{type:'button',className:'vidJoin',textContent:joining?'Connecting…':'Join Video',disabled:joining},bar);
      b.onclick=()=>join();
      if(others.length)el('span',{className:'vidHint',textContent:others.length+' in video'},bar);
    }else{
      icoBtn('vidIco '+(micOn?'on':'off'),micOn?ICO.micOn:ICO.micOff,micOn?'Mute microphone':'Unmute microphone',toggleMic,bar);
      if(hasCam){
        const cb=icoBtn('vidIco '+(camOn?'on':'off'),camOn?ICO.camOn:ICO.camOff,camOn?'Turn camera off':'Turn camera on',toggleCam,bar);
        cb.disabled=camPending;
        const zb=el('button',{type:'button',className:'vidIco vidZoom '+(vidZoom>1?'on':'off'),title:'Camera zoom ('+vidZoom+'×)','aria-label':'Camera zoom '+vidZoom+'x',textContent:vidZoom+'×'},bar);
        zb.onclick=cycleZoom;
        icoBtn('vidIco '+(showSelf?'on':'off'),showSelf?ICO.selfOn:ICO.selfOff,showSelf?'Hide self-view':'Show self-view',toggleSelf,bar);
      }
      icoBtn('vidIco leave',ICO.leave,'Leave video',()=>teardown(false),bar);
    }
    msg.hidden=!errMsg&&!needGesture&&!(joined&&!others.length);
    if(errMsg)msg.textContent=errMsg;
    else if(needGesture){
      msg.replaceChildren();
      const u=el('button',{type:'button',className:'vidBtn warn',textContent:'Tap for sound'},msg);
      u.onclick=resumeAudio;
    }else if(joined&&!others.length)msg.textContent='Waiting for other player…';
    // Show remote players (full width for 1 remote player); optional self-view sits as PiP over 1 remote tile
    const people=(Net.lobby&&Net.lobby.people)||[];
    const remotes=[];
    for(const p of people){
      if(p.id===Net.myId||!p.connected||!p.video)continue;
      const sub=remoteSubs.get(p.id);
      remotes.push({pid:p.id,name:p.name,self:false,pip:false,stream:sub?sub.stream:null,micOn:p.video.micOn,camOn:p.video.camOn});
    }
    const tiles=remotes.slice();
    const pipSelf=joined&&showSelf&&remotes.length===1;
    if(joined&&showSelf){
      const me=people.find(p=>p.id===Net.myId)||{id:Net.myId,name:Net.name||'You'};
      tiles.push({pid:me.id,name:'You',self:true,pip:pipSelf,stream:selfStream||localStream,micOn,camOn:hasCam&&camOn});
    }
    if(joined&&!remotes.length){}
    grid.classList.toggle('one',remotes.length===1||(remotes.length===0&&tiles.length===1));
    grid.hidden=!tiles.length;
    if(!tiles.length){grid.replaceChildren();return}
    // Reuse existing video elements by pid to avoid flicker
    const keep=new Set(tiles.map(t=>t.pid));
    [...grid.children].forEach(ch=>{if(!keep.has(ch.dataset.pid))ch.remove()});
    for(const t of tiles){
      let tile=grid.querySelector('.vidTile[data-pid="'+t.pid+'"]');
      if(!tile){tile=el('div',{className:'vidTile'},grid);tile.dataset.pid=t.pid}
      tile.style.setProperty('--pc',personSeatColor(t.pid));
      tile.classList.toggle('self',t.self);
      tile.classList.toggle('pip',!!t.pip);
      const canPan=t.self&&!!cropState&&vidZoom>1;
      tile.classList.toggle('pannable',canPan);
      tile.title=canPan?'Drag to re-center · Double-click to reset':'';
      if(t.self&&!tile._panBound){
        tile._panBound=true;
        let drag=null;
        tile.addEventListener('pointerdown',e=>{
          if(!cropState||vidZoom<=1||e.button>0)return;
          drag={x:e.clientX,y:e.clientY,px:vidPan.x,py:vidPan.y,w:tile.clientWidth||120,h:tile.clientHeight||90};
          tile.classList.add('panning');
          try{tile.setPointerCapture(e.pointerId)}catch(_){}
          e.preventDefault();
        });
        tile.addEventListener('pointermove',e=>{
          if(!drag)return;
          const dx=(e.clientX-drag.x)/drag.w,dy=(e.clientY-drag.y)/drag.h;
          vidPan={x:Math.max(-1,Math.min(1,drag.px+dx*2)),y:Math.max(-1,Math.min(1,drag.py-dy*2))};
        });
        const endPan=()=>{if(!drag)return;drag=null;tile.classList.remove('panning');savePan()};
        tile.addEventListener('pointerup',endPan);
        tile.addEventListener('pointercancel',endPan);
        tile.addEventListener('dblclick',()=>{if(!cropState||vidZoom<=1)return;vidPan={x:0,y:0};savePan()});
      }
      let vid=tile.querySelector('video');
      const hasLiveVid=t.stream&&t.camOn&&t.stream.getVideoTracks().length>0;
      if(t.stream&&(hasLiveVid||!t.self)){
        if(!vid){vid=document.createElement('video');tile.prepend(vid)}
        attachStream(vid,t.stream,t.self);
        vid.hidden=!hasLiveVid;
      }else if(vid){vid.srcObject=null;vid.remove()}
      let av=tile.querySelector('.vidAvatar');
      if(!hasLiveVid){
        if(!av)av=el('div',{className:'vidAvatar'},tile);
        av.textContent=(t.name||'?').trim().slice(0,1).toUpperCase();
      }else if(av)av.remove();
      let nm=tile.querySelector('.vidName');
      if(nm)nm.remove();
      let st=tile.querySelector('.vidMic');
      if(!t.micOn){
        if(!st)st=el('span',{className:'vidMic',textContent:'Muted'},tile);
      }else if(st)st.remove();
    }
  }
  function onLobby(){
    bumpIdle(false);
    render();
    if(joined)enq(()=>syncRemote(gen));
  }
  for(const ev of ['pointerdown','pointermove','mousemove','keydown','touchstart','click'])document.addEventListener(ev,onUserAct,{passive:true});
  try{if(navigator.mediaDevices&&navigator.mediaDevices.addEventListener)navigator.mediaDevices.addEventListener('devicechange',refreshDevices)}catch(e){}
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible'&&joined&&pc&&['failed','disconnected','closed'].includes(pc.connectionState)){
      teardown(false);
      join();
    }
  });
  window.addEventListener('pagehide',()=>{if(joined)teardown(false)});
  return {join,leave:()=>teardown(false),onLobby,render,refreshDevices,active:()=>joined||joining};
})();
