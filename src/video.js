// Built-in multiplayer video & voice chat using Cloudflare Realtime SFU (vanilla WebRTC, no external SDK).
const Video=(()=>{
  const ICE_SERVERS=[{urls:['stun:stun.cloudflare.com:3478','stun:stun.l.google.com:19302']}];
  const IDLE_MS=20*60*1000;
  let joined=false,joining=false,micOn=true,camOn=true,hasCam=false,errMsg='',needGesture=false;
  let idleTimer=null;
  let showSelf=(()=>{try{return localStorage.getItem('iberiaSelfView')==='1'}catch(e){return false}})();
  let localStream=null,pc=null,sessionId='',localTracks={audio:'',video:''};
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
  function stopLocal(){
    if(localStream){for(const t of localStream.getTracks()){try{t.stop()}catch(e){}}localStream=null}
  }
  function bumpIdle(){
    clearTimeout(idleTimer);idleTimer=null;
    if(!joined)return;
    idleTimer=setTimeout(()=>{
      if(!joined)return;
      errMsg='Video ended after 20 minutes of inactivity. Tap Join Video to reconnect.';
      teardown(true);
    },IDLE_MS);
  }
  function teardown(keepErr){
    gen++;
    clearTimeout(idleTimer);idleTimer=null;
    if(pc){try{pc.ontrack=null;pc.onconnectionstatechange=null;pc.close()}catch(e){}pc=null}
    stopLocal();
    sessionId='';localTracks={audio:'',video:''};remoteSubs.clear();midMap.clear();
    joined=false;joining=false;hasCam=false;needGesture=false;
    if(!keepErr)errMsg='';
    try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}
    if(typeof Net!=='undefined'&&Net.active)Net.setVideo(null);
    render();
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
    const vTr=localStream.getVideoTracks()[0];
    hasCam=!!vTr;
    if(vTr){
      vTr.enabled=camOn;
      let t;
      try{
        t=pc.addTransceiver(vTr,{direction:'sendonly',sendEncodings:[
          {rid:'h',maxBitrate:300000,scaleResolutionDownBy:1},
          {rid:'q',maxBitrate:90000,scaleResolutionDownBy:2}
        ]});
      }catch(e){t=pc.addTransceiver(vTr,{direction:'sendonly'})}
      localTracks.video='v-'+uid();
      pubs.push({transceiver:t,trackName:localTracks.video,kind:'video'});
    }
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
    bumpIdle();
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
      try{
        return await navigator.mediaDevices.getUserMedia({
          audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},
          video:{width:{ideal:480},height:{ideal:360},frameRate:{ideal:20,max:24}}
        });
      }catch(e){
        if(e&&(e.name==='NotFoundError'||e.name==='NotReadableError'||e.name==='OverconstrainedError')){
          return await navigator.mediaDevices.getUserMedia({
            audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false
          });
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
  function toggleCam(){
    if(!joined||!localStream||!hasCam)return;
    camOn=!camOn;
    for(const t of localStream.getVideoTracks())t.enabled=camOn;
    publishState();render();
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
    const others=((Net.lobby&&Net.lobby.people)||[]).filter(p=>p.id!==Net.myId&&p.connected&&p.video);
    if(!joined){
      const b=el('button',{type:'button',className:'vidJoin',textContent:joining?'Connecting…':'Join Video',disabled:joining},bar);
      b.onclick=join;
      if(others.length)el('span',{className:'vidHint',textContent:others.length+' in video'},bar);
    }else{
      const m=el('button',{type:'button',className:'vidBtn'+(micOn?' on':' off'),textContent:micOn?'Mic On':'Muted'},bar);
      m.onclick=toggleMic;
      if(hasCam){
        const c=el('button',{type:'button',className:'vidBtn'+(camOn?' on':' off'),textContent:camOn?'Cam On':'Cam Off'},bar);
        c.onclick=toggleCam;
        const sv=el('button',{type:'button',className:'vidBtn'+(showSelf?' on':' off'),textContent:showSelf?'Self On':'Self Off'},bar);
        sv.onclick=toggleSelf;
      }
      if(needGesture){
        const u=el('button',{type:'button',className:'vidBtn warn',textContent:'Tap for sound'},bar);
        u.onclick=resumeAudio;
      }
      const l=el('button',{type:'button',className:'vidBtn leave',textContent:'Leave'},bar);
      l.onclick=()=>teardown(false);
    }
    msg.hidden=!errMsg;msg.textContent=errMsg;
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
      tiles.push({pid:me.id,name:'You',self:true,pip:pipSelf,stream:localStream,micOn,camOn:hasCam&&camOn});
    }
    if(joined&&!remotes.length)el('span',{className:'vidHint',textContent:'Waiting for other player…'},bar);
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
      if(!nm)nm=el('span',{className:'vidName'},tile);
      nm.textContent=t.name;
      let st=tile.querySelector('.vidMic');
      if(!t.micOn){
        if(!st)st=el('span',{className:'vidMic',textContent:'Muted'},tile);
      }else if(st)st.remove();
    }
  }
  function onLobby(){
    bumpIdle();
    render();
    if(joined)enq(()=>syncRemote(gen));
  }
  for(const ev of ['pointerdown','keydown','touchstart'])document.addEventListener(ev,bumpIdle,{passive:true});
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible'&&joined&&pc&&['failed','disconnected','closed'].includes(pc.connectionState)){
      const myGen=gen;
      teardown(false);
      join();
    }
  });
  window.addEventListener('pagehide',()=>{if(joined)teardown(false)});
  return {join,leave:()=>teardown(false),onLobby,render,active:()=>joined||joining};
})();
