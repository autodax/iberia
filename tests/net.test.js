// Node test suite for online play. Run: node tests/net.test.js
// A host and several guests talk through an in-memory fake network. Each "page" runs its own copy of the engine,
// exactly like separate browsers would, and the tests check that every copy ends up identical.
global.MAP=require('../src/map.js').MAP;
const E=require('../src/engine.js');
const {createNet,netNormalizeCode}=require('../src/net.js');
const {C,transact,initial,hash,fullHands,CP}=E;

let pass=0,fail=0;const failures=[];
function ok(v,m){if(v)pass++;else{fail++;failures.push(m)}}
async function group(name,f){if(process.env.VERBOSE)console.log('GROUP '+name+' @'+Math.round(process.uptime())+'s');try{await f()}catch(e){fail++;failures.push(name+': '+(e&&e.stack||e).toString().split('\n').slice(0,4).join(' | '))}}
const tick=(ms=0)=>new Promise(r=>setTimeout(r,ms));
async function settle(){for(let i=0;i<8;i++)await tick(0)}

/* ---------- fake network ---------- */
function makeNetwork(){
  const rooms=new Map(),conns=new Set();
  const nw={dropAll(){for(const c of [...conns])c.kill()},rooms,delay:0};
  function pair(){
    const a={send(s){deliver(b,s)},close(){a.kill()},onmessage:null,onclose:null,dead:false,
      kill(){if(a.dead)return;a.dead=true;b.dead=true;conns.delete(a);conns.delete(b);setTimeout(()=>{a.onclose&&a.onclose();b.onclose&&b.onclose()},0)}};
    const b={send(s){deliver(a,s)},close(){a.kill()},onmessage:null,onclose:null,dead:false,kill(){a.kill()}};
    function deliver(to,s){if(to.dead)return;setTimeout(()=>{if(!to.dead&&to.onmessage)to.onmessage(s)},nw.delay)}
    conns.add(a);conns.add(b);return [a,b];
  }
  nw.transport=()=>({
    async host(code,onConnection){if(rooms.has(code))throw Object.assign(Error('taken'),{code:'taken'});rooms.set(code,onConnection);return {close(){rooms.delete(code)}}},
    async join(code){const h=rooms.get(code);if(!h)throw Object.assign(Error('nope'),{code:'notfound'});const [g,s]=pair();setTimeout(()=>h(s),0);return g}
  });
  return nw;
}

/* ---------- one simulated page ---------- */
const VERSION={ui:'test',engine:E.VERSION,map:'m'};
function makePage(nw,label,opts={}){
  const page={label,state:initial('placeholder',4,['sailor','agronomist']),applied:0,asked:[],chosen:[],hist:[],answer:true,pickChoice:undefined,starts:0,loads:0,store:new Map(),tok:new Map()};
  const mem=m=>({getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)});
  const sum=()=>hash(JSON.stringify({...page.state,fx:undefined})).toString(16);
  const hooks={
    getState:()=>page.state,
    loadState:s=>{page.state=s;page.loads++},
    apply:cmd=>{let n;try{n=transact(page.state,cmd)}catch(e){return {ok:false,error:e.needChoice?'Incomplete choices':e.message}}page.hist.push(page.state);page.state=n;page.applied++;return {ok:true,sum:sum()}},
    checksum:sum,
    onStart:g=>{page.state=initial(g.seed,g.difficulty,g.roles);page.starts++;page.game=g},
    ask:async q=>{page.asked.push(q);return page.answer},
    choose:async s=>{page.chosen.push(s);return page.pickChoice!==undefined?page.pickChoice:s.options[0]},
    getCommands:()=>[],rewindCheck:(idx,line)=>page.noRewind?{ok:false,error:'cannot replay'}:{ok:true,label:'Turn 2'},rewind:(idx,line)=>{page.rewinds=(page.rewinds||[]).concat([[idx,line]]);return {ok:true}},
    undo:()=>{if(!page.hist.length)return null;page.state=page.hist.pop();return 'move'},undoLabel:()=>page.hist.length?'move':null
  };
  page.sum=sum;
  page.net=createNet({transport:opts.transport||nw.transport(),hooks,version:opts.version||VERSION,storage:opts.storage||mem(page.store),tokenStore:mem(page.tok),newSeed:()=>opts.seed||('seed'+Math.random().toString(36).slice(2,6)),heartbeat:false});
  {const n=page.net,go=n.start;n.start=function(){if(n.isHost&&n.lobby)n.lobby.seats.forEach((o,k)=>{if(o==null)n.assign(k,'host')});return go.call(n)}}   // tests: the host fills open seats before starting (it has no automatic cover any more)
  return page;
}

/* a command the way the page builds it: ask the engine for choices until it is satisfied */
function resolve(state,cmd){let ch=[];for(;;){try{transact(state,{...cmd,choices:ch});return {...cmd,choices:ch}}catch(e){if(!e.needChoice)throw e;ch.push(e.needChoice.options[0])}}}
function tryResolve(state,cmd){try{return resolve(state,cmd)}catch(e){return null}}

/* find any legal command for the active player (very small bot): moves, treats, draws, infects, discards */
function botMove(s){
  if(s.status!=='playing')return null;
  const over=fullHands(s);
  if(s.phase==='setup')return null;
  if(over.length){const seat=over[0],card=s.players[seat].hand.find(k=>C[k])||s.players[seat].hand[0];return {type:'discard',seat,card}}
  if(s.phase==='epidemic')return {type:'epidemic'};
  if(s.phase==='infection')return {type:'infect'};
  if(s.phase==='draw')return {type:'draw'};
  const p=s.players[s.active];
  if(s.actions<=0)return {type:'draw'};
  for(const color of ['red','blue','yellow','black'])if(s.cubes[p.city][color]>0){const c=tryResolve(s,{type:'treat',color});if(c)return c}
  const nb=E.ADJ?(E.ADJ[p.city]||[]):[];
  for(const to of (Array.isArray(nb)?nb:Object.keys(nb))){const c=tryResolve(s,{type:'carriage',to:typeof to==='string'?to:to.to||to.id});if(c)return c}
  return {type:'draw'};
}

async function startRoom(nw,guestCount,{players=3,seed='seedA'}={}){
  const host=makePage(nw,'host',{seed});
  const guests=[];
  const code=await host.net.host('Hosty');host.net.release(0);
  for(let i=0;i<guestCount;i++){const g=makePage(nw,'g'+i);guests.push(g);await g.net.join(code,'Guest'+i)}
  await settle();
  host.net.setSettings({players});
  return {host,guests,code};
}
function beginGame(host,guests){
  const r=host.net.start();if(!r.ok)throw Error(r.error);
  const s=host.state;
  const cities=s.players.map(p=>p.hand.find(k=>C[k])||'c22');
  return {cities};
}
async function hostStartsPlay(host){
  const cities=host.state.players.map(p=>p.hand.find(k=>C[k])||Object.keys(C)[0]);
  const cmd=resolve(host.state,{type:'start',cities,first:0});
  const r=await host.net.submit(cmd);if(!r.ok)throw Error(r.error);
}
const allSame=pages=>pages.every(p=>p.sum()===pages[0].sum());

(async()=>{
  await group('room code cleanup',()=>{ok(netNormalizeCode(' k7-qm4 ')==='K7QM4','upper-cased and cleaned');ok(netNormalizeCode('o0i1')==='','look-alike characters removed')});

  await group('host and guests meet in a lobby',async()=>{
    const nw=makeNetwork();const {host,guests,code}=await startRoom(nw,2,{players:3});
    ok(code.length===5,'five character code');
    ok(host.net.lobby.people.length===3,'host sees everyone');
    ok(guests[0].net.lobby.people.length===3&&guests[1].net.lobby.people.length===3,'guests see everyone');
    ok(guests[0].net.myId!==guests[1].net.myId,'distinct ids');
    guests[0].net.claim(0);guests[1].net.claim(1);await settle();
    ok(host.net.lobby.seats[0]===guests[0].net.myId&&host.net.lobby.seats[1]===guests[1].net.myId,'claims reach the host');
    guests[1].net.claim(0);await settle();
    ok(host.net.lobby.seats[0]===guests[0].net.myId,'cannot take a seat someone else holds');
    ok(guests[0].net.mine(0)&&!guests[0].net.mine(1),'mine() reflects the claim');
    ok(!guests[0].net.mine(2)&&!host.net.mine(2),'nobody acts for an unclaimed seat, not even the host');
    host.net.assign(2,guests[0].net.myId);await settle();
    ok(guests[0].net.mine(2),'host can assign a seat');
    guests[0].net.release(2);await settle();
    ok(host.net.lobby.seats[2]===null,'guest can release a seat');
    ok(!guests[0].net.setSettings({players:2}).ok,'guests cannot change settings');
  });

  await group('start sends the same deal to everyone',async()=>{
    const nw=makeNetwork();const {host,guests}=await startRoom(nw,2,{players:3,seed:'dealX'});
    host.net.setSettings({difficulty:5});
    ok(host.net.start().ok,'host starts');await settle();
    ok(allSame([host,...guests]),'identical opening state on all pages');
    ok(host.state.players.length===3&&host.state.seed==='dealX','state built from the host settings');
    ok(guests[0].net.lobby.phase==='playing','lobby phase is playing');
    ok(!guests[0].net.start().ok,'guest cannot start');
  });

  await group('commands are checked and relayed in order',async()=>{
    const nw=makeNetwork();const {host,guests}=await startRoom(nw,2,{players:3});
    guests[0].net.claim(0);guests[1].net.claim(1);await settle();
    host.net.start();await settle();
    ok((await guests[0].net.submit({type:'start',cities:[],first:0,choices:[]})).ok===false,'guest cannot send start');
    await hostStartsPlay(host);await settle();
    ok(host.state.phase==='actions'&&allSame([host,...guests]),'start applied everywhere');
    const active=host.state.active;
    // the guest who does NOT own the active seat is refused
    const wrong=active===0?guests[1]:guests[0];
    const mv=botMove(host.state);
    const r1=await wrong.net.submit(mv);
    ok(!r1.ok&&/played by someone else/.test(r1.error),'a non-owner is refused: '+r1.error);
    ok(allSame([host,...guests]),'a refused command changes nothing');
    // the owner succeeds
    const owner=active===0?guests[0]:active===1?guests[1]:host;
    const before=host.state.log.length;
    const r2=await owner.net.submit(mv);
    ok(r2.ok,'owner accepted: '+(r2.error||''));await settle();
    ok(host.state.log.length>before&&allSame([host,...guests]),'accepted command is on every page');
    ok(host.net.seq===2&&guests[0].net.seq===2&&guests[1].net.seq===2,'sequence numbers agree (start + one move)');
    // an illegal command from the owner is rejected by the engine
    const bad=await owner.net.submit({type:'build',to:'nowhere',choices:[]});
    ok(!bad.ok,'engine rejects an illegal command');
    ok(allSame([host,...guests]),'still identical after a rejection');
  });

  await group('discards and events belong to the seat named in the command',async()=>{
    const nw=makeNetwork();const {host,guests}=await startRoom(nw,2,{players:3});
    guests[0].net.claim(0);guests[1].net.claim(1);await settle();host.net.start();await settle();await hostStartsPlay(host);await settle();
    const s=host.state;const seat=1,card=s.players[seat].hand[0];
    const r=await guests[0].net.submit({type:'discard',seat,card,choices:[]});
    ok(!r.ok&&/someone else/.test(r.error),'guest 0 cannot discard from seat 1');
    const ev=Object.keys(E.EVENTS);
    const r2=await guests[0].net.submit({type:'event',seat:1,card:ev[0],args:{},choices:[]});
    ok(!r2.ok,'guest 0 cannot play an Event from seat 1\'s hand');
  });

  await group('a whole game stays in sync (bot plays every seat)',async()=>{
    for(const seed of ['g1','g2','g3']){
      const nw=makeNetwork();const {host,guests}=await startRoom(nw,2,{players:3,seed});
      guests[0].net.claim(0);guests[1].net.claim(1);await settle();host.net.start();await settle();await hostStartsPlay(host);await settle();
      const pages=[host,...guests];let moves=0,rejected=0;
      while(host.state.status==='playing'&&moves<600){
        const cmd=botMove(host.state);if(!cmd)break;
        const s=host.state;const seat=(cmd.type==='discard'||cmd.type==='event')?cmd.seat:s.active;
        const who=seat===0?guests[0]:seat===1?guests[1]:host;
        const r=await who.net.submit(cmd.choices?cmd:resolve(s,cmd));
        if(!r.ok)rejected++;moves++;
        if(moves%10===0)await settle();
      }
      await settle();
      ok(moves>20,'seed '+seed+': played '+moves+' commands');
      ok(allSame(pages),'seed '+seed+': all three pages identical after '+moves+' commands, status '+host.state.status);
      ok(rejected<moves*.2,'seed '+seed+': few rejections ('+rejected+')');
      ok(guests[0].net.seq===host.net.seq,'seed '+seed+': same sequence');
    }
  });

  await group('state size for a joining or resyncing player',async()=>{
    const nw=makeNetwork();const {host,guests}=await startRoom(nw,1,{players:4});
    host.net.start();await settle();await hostStartsPlay(host);await settle();
    const bytes=JSON.stringify(host.state).length;
    ok(bytes<400000,'full state is '+bytes+' bytes');
    console.log('   (full state size: '+bytes+' bytes)');
  });

  await group('a late joiner gets the whole game',async()=>{
    const nw=makeNetwork();const {host,guests,code}=await startRoom(nw,1,{players:2});
    host.net.start();await settle();await hostStartsPlay(host);await settle();
    for(let i=0;i<6;i++){const cmd=botMove(host.state);if(!cmd)break;await host.net.submit(cmd.choices?cmd:resolve(host.state,cmd))}
    await settle();
    const late=makePage(nw,'late');await late.net.join(code,'Late');await settle();
    ok(late.loads>=1&&late.sum()===host.sum(),'late joiner holds the same state');
    ok(late.net.seq===host.net.seq,'late joiner has the sequence number');
    const cmd=botMove(host.state);const r=await late.net.submit(cmd.choices?cmd:resolve(host.state,cmd));
    ok(!r.ok,'a spectator cannot act');
  });

  await group('a guest that drops and returns keeps its seat and catches up',async()=>{
    const nw=makeNetwork();const {host,guests,code}=await startRoom(nw,2,{players:3});
    guests[0].net.claim(0);guests[1].net.claim(1);await settle();host.net.start();await settle();await hostStartsPlay(host);await settle();
    const g=guests[1],gid=g.net.myId;
    // simulate this guest's connection failing, while the host carries on for the dropped seat
    for(const c of [...nw.rooms.keys()]);
    g.net.leave&&0;
    // hard-kill every connection, then let guest 1 reconnect with the same token
    nw.dropAll();await settle();
    ok(!host.net.lobby.people.find(p=>p.id===gid).connected,'host notices the drop');
    ok(!host.net.mine(1),'the host has no cover for an absent player');
    // reconnect (fresh page object with the same token store)
    const back=makePage(nw,'back');back.tok=g.tok;
    // reuse the same token store by joining through a page that shares it
    back.net=createNet({transport:nw.transport(),hooks:{getState:()=>back.state,loadState:s=>{back.state=s},apply:cmd=>{try{back.state=transact(back.state,cmd)}catch(e){return {ok:false,error:e.message}}return {ok:true,sum:hash(JSON.stringify({...back.state,fx:undefined})).toString(16)}},checksum:()=>0,onStart:gm=>{back.state=initial(gm.seed,gm.difficulty,gm.roles)},ask:async()=>true},version:VERSION,tokenStore:{getItem:k=>g.tok.get(k)||null,setItem:()=>{},removeItem:()=>{}},newSeed:()=>'x',heartbeat:false});
    await back.net.join(code,'Guest1');await settle();
    ok(back.net.myId===gid,'returning guest gets the same identity');
    ok(host.net.lobby.seats[1]===gid&&back.net.mine(1),'and the same seat');
    ok(hash(JSON.stringify({...back.state,fx:undefined})).toString(16)===host.sum(),'and the current state');
  });

  await group('a guest whose browser cannot save its ID still keeps its seat when reconnecting',async()=>{
    const nw=makeNetwork();const {host,guests,code}=await startRoom(nw,1,{players:2});
    // replace the guest page's ID storage with one that refuses to save (private windows, some phones)
    const g=guests[0];
    const broken=makePage(nw,'broken');
    broken.net=createNet({transport:nw.transport(),hooks:{getState:()=>broken.state,loadState:s=>{broken.state=s},apply:cmd=>{try{broken.state=transact(broken.state,cmd)}catch(e){return {ok:false,error:e.message}}return {ok:true,sum:hash(JSON.stringify({...broken.state,fx:undefined})).toString(16)}},checksum:()=>0,onStart:gm=>{broken.state=initial(gm.seed,gm.difficulty,gm.roles)},ask:async()=>true},version:VERSION,tokenStore:{getItem:()=>null,setItem:()=>{throw Error('storage blocked')},removeItem:()=>{}},newSeed:()=>'x',heartbeat:false});
    await broken.net.join(code,'Brokie');await settle();
    broken.net.claim(1);await settle();
    const id=broken.net.myId;ok(host.net.lobby.seats[1]===id,'claimed a seat');
    nw.dropAll();await tick(400);ok(broken.net.status!=='connected','drop noticed by the guest');
    for(let i=0;i<40&&!(broken.net.status==='connected');i++)await tick(250);await tick(300);
    ok(broken.net.status==='connected','guest reconnected');
    ok(broken.net.myId===id,'same identity after reconnecting even though nothing could be saved');
    ok(host.net.lobby.people.filter(p=>p.name.startsWith('Brokie')).length===1,'host sees one Brokie, not a duplicate');
    ok(broken.net.mine(1),'guest still controls its seat');
  });
  await group('a seat held by an away player can be taken over by a connected guest',async()=>{
    const nw=makeNetwork();const {host,guests,code}=await startRoom(nw,1,{players:2});
    // a guest that can join once and never again, like someone whose phone went to sleep for good
    let joins=0;const base=nw.transport();
    const ghost=makePage(nw,'ghost',{transport:{host:base.host.bind(base),join:async c=>{if(++joins>1)throw Object.assign(Error('offline'),{code:'net'});return base.join(c)}}});
    await ghost.net.join(code,'Ghost');await settle();
    ghost.net.claim(0);await settle();
    const gid=ghost.net.myId;ok(host.net.lobby.seats[0]===gid,'ghost holds seat 1');
    nw.dropAll();await tick(500);
    ok(host.net.lobby.people.find(p=>p.id===gid).connected===false,'host sees the ghost as away');
    guests[0].net.claim(0);await tick(1500);   // the first guest reconnects after the same drop, then claims
    for(let i=0;i<30&&host.net.lobby.seats[0]===gid;i++){guests[0].net.claim(0);await tick(300)}
    ok(host.net.lobby.seats[0]===guests[0].net.myId,'a connected guest took the away player\'s seat');
    ok(guests[0].net.mine(0),'and now controls it');
  });
  await group('a connected player\'s seat cannot be taken',async()=>{
    const nw=makeNetwork();const {host,guests}=await startRoom(nw,2,{players:2});
    guests[0].net.claim(0);await settle();guests[1].net.claim(0);await settle();
    ok(host.net.lobby.seats[0]===guests[0].net.myId,'still held by the connected owner');
  });
  await group('desync is detected and repaired',async()=>{
    const nw=makeNetwork();const {host,guests}=await startRoom(nw,1,{players:2});
    guests[0].net.claim(0);await settle();host.net.start();await settle();await hostStartsPlay(host);await settle();
    // corrupt the guest's copy, then play one more command
    guests[0].state=CP(guests[0].state);guests[0].state.outbreaks=7;
    const cmd=botMove(host.state);const who=host.state.active===0?guests[0]:host;const rr=await who.net.submit(cmd.choices?cmd:resolve(host.state,cmd));ok(rr.ok,'command accepted by the host');
    await settle();await settle();
    ok(guests[0].loads>=1,'guest asked for and loaded a fresh state');
    ok(guests[0].sum()===host.sum(),'states match again');
  });

  await group('version mismatch is refused with a clear message',async()=>{
    const nw=makeNetwork();const host=makePage(nw,'host');const code=await host.net.host('H');
    const old=makePage(nw,'old',{version:{ui:'0.0.1',engine:E.VERSION,map:'m'}});
    let msg='';try{await old.net.join(code,'Old')}catch(e){msg=e.message}
    ok(/version mismatch/i.test(msg),'refused: '+msg);
    ok(!old.net.active,'refused guest is not left half joined');
    const bad=makePage(nw,'bad');let m2='';try{await bad.net.join('ZZZZZ','X')}catch(e){m2=e.message}
    ok(/No room found/.test(m2),'unknown code explained: '+m2);
  });

  await group('room is full at 8 people',async()=>{
    const nw=makeNetwork();const host=makePage(nw,'host');const code=await host.net.host('H');
    const gs=[];for(let i=0;i<7;i++){const g=makePage(nw,'g'+i);await g.net.join(code,'G'+i);gs.push(g)}
    const extra=makePage(nw,'extra');let msg='';try{await extra.net.join(code,'X')}catch(e){msg=e.message}
    ok(/full/i.test(msg),'ninth person refused: '+msg);
  });

  await group('asking another seat for consent',async()=>{
    const nw=makeNetwork();const {host,guests}=await startRoom(nw,2,{players:3});
    guests[0].net.claim(0);guests[1].net.claim(1);await settle();host.net.start();await settle();
    guests[1].answer=true;
    ok(await guests[0].net.askSeat(1,'Ana: do you agree?')===true&&guests[1].asked.length===1,'guest asks another guest');
    guests[1].answer=false;
    ok(await guests[0].net.askSeat(1,'Ana: again?')===false,'a "no" comes back as false');
    host.answer=true;
    ok(await guests[0].net.askSeat(2,'Host seat: ok?')===true&&host.asked.length===1,'a seat the host plays is answered by the host');
    guests[0].answer=true;
    ok(await host.net.askSeat(0,'Host asks guest 0')===true&&guests[0].asked.length===1,'host asks a guest');
  });

  await group('remote choice prompt goes to the moved role seat (Palliative Care Nurse)',async()=>{
    const nw=makeNetwork();const {host,guests}=await startRoom(nw,2,{players:3});
    host.net.setSettings({roles:['sailor','palliative_nurse','railwayman']});
    guests[0].net.claim(0);guests[1].net.claim(1);await settle();host.net.start();await settle();
    const spec={title:'Palliative Care Nurse: bring a disease cube along to Cádiz?',options:['none','red'],labels:['No cube','Bring a red cube']};
    guests[1].pickChoice='red';
    ok(await guests[0].net.chooseSeat(1,spec)==='red'&&guests[1].chosen.length===1&&guests[0].chosen.length===0,'guest Sailor prompts guest Palliative Care Nurse');
    guests[1].pickChoice=null;
    ok(await host.net.chooseSeat(1,spec)===null&&guests[1].chosen.length===2,'host Railwayman receives null when remote nurse cancels');
    guests[1].pickChoice='bogus';
    ok(await guests[0].net.chooseSeat(1,spec)===null,'invalid remote choice value is rejected as null');
    host.pickChoice='none';
    ok(await guests[0].net.chooseSeat(2,spec)==='none'&&host.chosen.length===1,'guest can prompt host-owned seat');
    // Verify engine tags needChoice.seat with the Palliative Care Nurse's seat when moved as a passenger
    let st=CP(host.state);st.phase='actions';st.active=0;st.actions=4;
    const port1=Object.keys(C).find(k=>C[k].port),port2=Object.keys(C).find(k=>C[k].port&&k!==port1);
    st.players[0].city=port1;st.players[1].city=port1;st.cubes[port1].red=1;st.cubes[port2].red=0;
    let nc=null;try{transact(st,{type:'ship',to:port2,passenger:1,consent:true,choices:[]})}catch(e){nc=e.needChoice}
    ok(nc&&nc.seat===1&&nc.options.includes('red')&&nc.options.includes('none'),'engine tags Palliative Care Nurse carry choice with seat 1');
  });

  await group('asking to go back to an earlier turn',async()=>{
    const nw=makeNetwork();const {host,guests}=await startRoom(nw,2,{players:3});
    guests[0].net.claim(0);guests[1].net.claim(1);await settle();host.net.start();await settle();
    host.answer=true;guests[0].answer=true;guests[1].answer=true;
    let l0=guests[1].loads;
    let r=await guests[0].net.rewind(3,'Turn 2: Sailor');
    ok(r.ok&&host.rewinds&&host.rewinds.length===1&&host.rewinds[0][0]===3,'a guest can ask, and the host goes back when everyone agrees');
    ok(host.asked.length===1&&guests[1].asked.length===1&&guests[0].asked.length===0,'the other players are asked, not the person who asked');
    ok(/Ana|Player|G/.test(host.asked[0])||host.asked[0].includes('Turn 2'),'the question names the turn');
    ok(guests[1].loads>l0,'everyone receives the new game state');
    guests[1].answer=false;
    r=await guests[0].net.rewind(3,'Turn 2: Sailor');
    ok(!r.ok&&/did not agree/.test(r.error)&&host.rewinds.length===1,'one "no" stops it and nothing changes');
    guests[1].answer=true;host.noRewind=true;
    r=await guests[1].net.rewind(3,'Turn 2: Sailor');
    ok(!r.ok&&/cannot replay/.test(r.error),'refused up front when the host copy cannot be replayed');
    host.noRewind=false;host.answer=true;
    r=await host.net.rewind(3,'Turn 2: Sailor');
    ok(r.ok&&host.rewinds.length===2,'the host can ask too');
  });

  await group('challenges are chosen in the lobby and reach every player',async()=>{
    const nw=makeNetwork();const {host,guests}=await startRoom(nw,1,{players:2});
    ok(host.net.setSettings({challenges:{influx:true,hist:['black','red','bogus']}}).ok,'host sets challenges');
    await settle();
    ok(guests[0].net.lobby.settings.challenges.influx===true&&guests[0].net.lobby.settings.challenges.hist.join()==='red,black','guest sees them (unknown ones dropped)');
    guests[0].net.claim(0);await settle();host.net.start();await settle();
    ok(host.game&&host.game.challenges&&host.game.challenges.influx&&host.game.challenges.hist.length===2,'the game starts with them');
  });

  await group('host refresh: room can be resumed with the same code and game',async()=>{
    const nw=makeNetwork();const {host,guests,code}=await startRoom(nw,1,{players:2});
    guests[0].net.claim(0);await settle();host.net.start();await settle();await hostStartsPlay(host);await settle();
    for(let i=0;i<4;i++){const cmd=botMove(host.state);if(!cmd)break;const s=host.state;const seat=(cmd.type==='discard')?cmd.seat:s.active;await (seat===0?guests[0]:host).net.submit(cmd.choices?cmd:resolve(s,cmd))}
    await settle();
    const saved=host.store;const sumBefore=host.sum(),seqBefore=host.net.seq;
    ok(!!host.net.savedHost(),'a snapshot exists');
    // the host page disappears
    nw.rooms.delete(code);nw.dropAll();await settle();
    const host2=makePage(nw,'host2',{storage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)}});
    const c2=await host2.net.resumeHost('Hosty');
    ok(c2===code,'same room code');ok(host2.sum()===sumBefore&&host2.net.seq===seqBefore,'same game and sequence');
    ok(host2.net.lobby.seats[0]===guests[0].net.myId,'seat ownership restored');
  });

  await group('leaving gives up seats',async()=>{
    const nw=makeNetwork();const {host,guests}=await startRoom(nw,2,{players:3});
    guests[0].net.claim(0);await settle();
    guests[0].net.leave();await settle();
    ok(host.net.lobby.seats[0]===null,'seat freed');ok(host.net.lobby.people.length===2,'person removed');
    ok(!guests[0].net.active,'guest is out');
    host.net.leave();await settle();ok(!host.net.active&&!host.net.savedHost(),'host leaving closes the room and forgets the snapshot');
  });

  await group('online undo: the player whose turn it is asks, the host agrees',async()=>{
    const nw=makeNetwork();const {host,guests}=await startRoom(nw,2,{players:3});
    guests[0].net.claim(0);await settle();host.net.start();await settle();await hostStartsPlay(host);await settle();
    const move=()=>{const p=host.state.players[host.state.active];return resolve(host.state,{type:'carriage',to:Object.keys(C).find(k=>transactOk(host.state,{type:'carriage',to:k}))})};
    const transactOk=(st,c)=>{try{transact(st,resolve(st,c));return true}catch(e){return false}};
    const before=host.sum();
    let r=await guests[0].net.submit(move());ok(r.ok,'guest moves');await settle();
    ok(host.state.actions===3&&allSame([host,...guests]),'move reached everyone');
    ok(guests[1].net.undo&&!(await guests[1].net.undo()).ok,'a player who is not on turn cannot undo');
    r=await guests[0].net.undo();await settle();
    ok(r.ok,'undo needs no approval');ok(host.state.actions===4&&host.sum()===before,'host state is back');ok(allSame([host,...guests]),'all pages show the same state again');
    ok(!host.asked.some(q=>/undo/i.test(q)),'the host was not asked');
    r=await guests[0].net.submit(move());ok(r.ok,'play continues after an undo');await settle();ok(allSame([host,...guests]),'still in step');
    r=await host.net.undo();ok(!r.ok&&host.state.actions===3,'the host cannot undo another player\u2019s turn');
  });

  console.log(pass+' checks passed, '+fail+' failed');
  if(fail){console.log(failures.map(f=>' - '+f).join('\n'));process.exit(1)}
  process.exit(0);
})();
