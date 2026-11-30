import asyncio,sys,json
from playwright.async_api import async_playwright
F=''+__import__('pathlib').Path(__file__).resolve().parents[1].joinpath('index.html').as_uri()+'?layout=sidebar&scale=0'
res=[];errs=[]
def ok(c,m):res.append((bool(c),m))
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM') or None)
    for W,H in [(1280,720),(1366,768),(1440,900),(1920,1080),(1024,768)]:
      pg=await b.new_page(viewport={'width':W,'height':H});pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:m.type=='error' and errs.append(m.text))
      await pg.goto(F);await pg.evaluate("state=initial(state.seed,4,['sailor','agronomist']);render()");await pg.wait_for_timeout(300)
      sc=await pg.evaluate("[document.documentElement.scrollHeight<=innerHeight+1,document.documentElement.scrollWidth<=innerWidth+1]")
      ok(all(sc),f'{W}x{H} no page scroll at setup')
      await pg.click('#begin');await pg.wait_for_timeout(200);await pg.evaluate('resetFx()')
      ok(await pg.evaluate("state.phase==='actions'"),f'{W}x{H} game begins')
      bb=await pg.evaluate("(()=>{let a=document.getElementById('app').getBoundingClientRect();return [a.right<=innerWidth+1,a.bottom<=innerHeight+1]})()")
      ok(all(bb),f'{W}x{H} app fits')
      fit=await pg.evaluate("(()=>{let f=document.getElementById('boardFrame').getBoundingClientRect();return Math.abs(f.width/f.height-1521/1080)})()")
      ok(fit<0.02,f'{W}x{H} board aspect snug ({fit:.3f})')
      await pg.screenshot(path=f'/tmp/shot_{W}x{H}.png')
      await pg.close()
    # repo graphics are the default
    pg=await b.new_page(viewport={'width':1366,'height':768});await pg.goto(F);await pg.evaluate("state=initial(state.seed,4,['sailor','agronomist']);render()");await pg.wait_for_function("Object.keys(REPO).length>0",timeout=20000)
    ok(await pg.evaluate("Object.keys(REPO).length>=17&&asset('tokens/cube-red')===REPO['tokens/cube-red']&&asset('tokens/hospital-blue').startsWith('https://')"),'repo graphics used by default: '+str(await pg.evaluate("Object.keys(REPO).length")))
    ok(await pg.evaluate("document.getElementById('assetStatus').textContent.includes('GitHub repo')"),'graphics status shows repo')
    await pg.close()
    # card reveals last a few seconds, then close on their own
    pg=await b.new_page(viewport={'width':1366,'height':768});await pg.goto(F);await pg.evaluate("state=initial(state.seed,4,['sailor','agronomist']);render()");await pg.wait_for_timeout(300)
    await pg.evaluate("queueFx([{kind:'infection',city:'c22'}])");await pg.wait_for_timeout(900)
    ok(await pg.evaluate("fxCurrent&&fxCurrent.kind==='infection'&&!!document.querySelector('#fx .fxBar')"),'infection reveal still showing after 0.9 s at Fast, with timer bar')
    await pg.keyboard.press('Enter');await pg.wait_for_timeout(100)
    ok(await pg.evaluate("!fxCurrent"),'Enter dismisses a reveal')
    await pg.evaluate("$('fxSpeed').value='0';queueFx([{kind:'infection',city:'c22'}])");await pg.wait_for_timeout(7000)
    ok(await pg.evaluate("fxCurrent&&fxCurrent.kind==='infection'"),'Until clicked keeps reveals up')
    ok(await pg.evaluate("$('hands').closest('aside')!==null"),'hands are in the right-hand column')
    await pg.close()
    # cubes appear after the alert closes, flying in
    pg=await b.new_page(viewport={'width':1366,'height':768});pg.on('pageerror',lambda e:errs.append(str(e)));await pg.goto(F);await pg.evaluate("state=initial(state.seed,4,['sailor','agronomist']);render()");await pg.wait_for_timeout(300);await pg.click('#begin');await pg.wait_for_timeout(200);await pg.evaluate('resetFx()')
    await pg.evaluate("(()=>{let s=CP(state);s.phase='infection';s.infectionRemaining=2;s.infectionDrawn=0;s.actions=0;state=s;recompute();render()})()")
    cid=await pg.evaluate("state.infectionDeck[0]");shown=f"COLORS.reduce((a,k)=>a+(cubeView||state.cubes)['{cid}'][k],0)";real=f"COLORS.reduce((a,k)=>a+state.cubes['{cid}'][k],0)"
    b0=await pg.evaluate(real);await pg.evaluate("perform({type:'infect'})");await pg.wait_for_timeout(400)
    ok(await pg.evaluate(real)>b0 and await pg.evaluate(shown)==b0,'new cube hidden while the infection card is on its way')
    ok(await pg.evaluate("!!document.getElementById('infFx')&&!document.querySelector('#fx .fxBox')"),'infection card flies to the discard pile on the board, no center popup')
    await pg.wait_for_function("document.getElementById('flyers').children.length>0",timeout=6000);await pg.wait_for_timeout(150)
    ok(await pg.evaluate("$('flyers').children.length>0&&document.querySelectorAll('#infFx path').length===0"),'cube flies from the card to the city (no guide line)')
    await pg.wait_for_function("!document.getElementById('infFx')",timeout=8000)
    ok(await pg.evaluate(f"{shown}==={real}&&cubeView===null&&$('flyers').children.length===0&&!document.getElementById('infFx')"),'cube lands, the card overlay is gone and the board matches the game state')
    await pg.close()
    # drawn city cards appear over the piles for 2 s, then fly into the hand
    pg=await b.new_page(viewport={'width':1366,'height':768});pg.on('pageerror',lambda e:errs.append(str(e)));await pg.goto(F.replace('?layout=sidebar&scale=0','?scale=0'));await pg.evaluate("state=initial(state.seed,4,['sailor','agronomist']);render()");await pg.wait_for_timeout(300);await pg.click('#begin');await pg.wait_for_timeout(200);await pg.evaluate("document.querySelector('#begin').click()");await pg.wait_for_timeout(300)
    await pg.evaluate("resetFx();(()=>{let s=CP(state);s.phase='actions';s.actions=0;state=s;recompute();render()})()")
    h0=await pg.evaluate("state.players[state.active].hand.length");await pg.evaluate("void perform({type:'draw'})");await pg.wait_for_timeout(1900)
    ok(await pg.evaluate("document.querySelectorAll('#drawFx>div').length===2&&!document.querySelector('#fx .fxBox')"),'two drawn cards show over the player piles, no center pop-up')
    ok(await pg.evaluate(f"state.players[state.active].hand.length>{h0}&&document.querySelectorAll('.hand.active .handCards button').length===({h0})"),'drawn cards stay out of the hand while they are on display')
    await pg.wait_for_function("!document.getElementById('drawFx')",timeout=9000);await pg.wait_for_timeout(200)
    ok(await pg.evaluate("document.querySelectorAll('.hand.active .handCards button').length===state.players[state.active].hand.length"),'drawn cards are in the hand after they fly over')
    await pg.close()
    # epidemic: infection card flies to the discard pile with an Epidemic badge, then cubes follow
    pg=await b.new_page(viewport={'width':1366,'height':768});pg.on('pageerror',lambda e:errs.append(str(e)));await pg.goto(F.replace('?layout=sidebar&scale=0','?scale=0'));await pg.evaluate("state=initial(state.seed,4,['sailor','agronomist']);render()");await pg.wait_for_timeout(300);await pg.click('#begin');await pg.wait_for_timeout(300)
    await pg.evaluate("resetFx();$('fxSpeed').value='0.5';(()=>{let id=MAP.cities[5].id,a=CP(state.cubes);a[id][C[id].color]=(a[id][C[id].color]||0)+3;queueFx([{kind:'epidemic',city:id,rate:3,rateIndex:2,after:a}])})()")
    await pg.wait_for_function("document.getElementById('infBadge')",timeout=5000)
    ok(await pg.evaluate("/Epidemic!/.test(document.getElementById('infBadge').textContent)&&/rate: 3/.test(document.getElementById('infBadge').textContent)&&!document.querySelector('#fx .fxBox')"),'epidemic shown as a badge on the discarded infection card')
    await pg.wait_for_function("document.getElementById('flyers').children.length>0",timeout=6000)
    ok(await pg.evaluate("document.getElementById('flyers').children.length>0"),'epidemic cubes fly out of the card')
    await pg.close()
    # an infection that overflows a city: the cube flies in from the card first, then the outbreak starts
    pg=await b.new_page(viewport={'width':1366,'height':768});pg.on('pageerror',lambda e:errs.append(str(e)));await pg.goto(F.replace('?layout=sidebar&scale=0','?scale=0'));await pg.wait_for_timeout(300);await pg.click('#begin');await pg.wait_for_timeout(300)
    await pg.evaluate("resetFx();$('fxSpeed').value='0.5';document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve();(()=>{let s=CP(state);s.players.forEach((q,i)=>{q.role=['politician','agronomist','railwayman','scientist'][i%4]});s.prevention=null;s.players.forEach(q=>{if(!q.city)q.city=MAP.cities[3].id});s.phase='infection';s.infectionRemaining=2;s.infectionDrawn=0;s.actions=0;let id=s.infectionDeck[0],col=C[id].color,d=3-s.cubes[id][col];s.cubes[id][col]=3;s.supply[col]-=d;state=s;recompute();render()})()")
    await pg.evaluate("window.seq=[];(function w(){let k=fxCurrent&&fxCurrent.kind,b=!!document.querySelector('#fx .alert.outbreak');let l=window.seq[window.seq.length-1];if(!l||l[0]!==k||l[1]!==b)window.seq.push([k,b]);setTimeout(w,40)})()");await pg.evaluate("(busy=false,void perform({type:'infect'}))")
    try: await pg.wait_for_function("window.seq.some(x=>x[0]==='outbreak'&&x[1])",timeout=9000)
    except Exception: print('DEBUG overflow',await pg.evaluate("[JSON.stringify(window.seq),state.phase,state.outbreaks,state.infectionRemaining,state.pendingEvent||null,document.querySelectorAll('dialog[open]').length,state.over||null]"))
    ok(await pg.evaluate("(()=>{let q=window.seq.map(x=>x[0]+(x[1]?'+banner':''));let i=q.indexOf('cubeIn'),j=q.findIndex(x=>x==='outbreak+banner');return i>=0&&j>i&&q.indexOf('infection')<i})()"),'overflow: cube flies in from the infection card before the outbreak banner')
    await pg.close()
    # sailing by ship as a non-Sailor: one matching card -> warn it will be used; several -> told to choose
    SHIP_SETUP="""(n)=>{let s=CP(state);s.players.forEach((q,i)=>{q.role=['politician','agronomist','railwayman','scientist'][i%4]});s.prevention=null;s.phase='actions';s.actions=4;let P=s.players[s.active];let ports=MAP.cities.filter(c=>c.port);let a=ports[0],d=ports.find(c=>c.id!==a.id&&!ADJ[a.id].includes(c.id)&&c.color!==a.color&&C[a.id].port);P.city=a.id;state=s;recompute();{let only=ports.find(c=>c.id!==a.id&&(legal.ship||[]).some(m=>m.to===c.id)&&!(legal.carriage||[]).some(m=>m.to===c.id)&&!(legal.train||[]).some(m=>m.to===c.id));if(only)d=only}
 let col=d.color,deck=s.playerDeck;
 // normalise hand: exactly n cards of color col (swap with deck cards)
 let isCol=k=>C[k]&&C[k].color===col;
 for(let i=0;i<P.hand.length;i++){if(isCol(P.hand[i])&&P.hand.filter(isCol).length>n){let j=deck.findIndex(k=>C[k]&&!isCol(k));let t=P.hand[i];P.hand[i]=deck[j];deck[j]=t}}
 for(let i=0;i<P.hand.length&&P.hand.filter(isCol).length<n;i++){if(!isCol(P.hand[i])&&C[P.hand[i]]){let j=deck.findIndex(k=>isCol(k)&&k!==d.id);let t=P.hand[i];P.hand[i]=deck[j];deck[j]=t}}
 window.__d=d.id;state=s;recompute();render();return [P.hand.filter(isCol).length,d.name,col]}"""
    for n in (1,2):
      pg=await b.new_page(viewport={'width':1366,'height':768});pg.on('pageerror',lambda e:errs.append(str(e)));await pg.goto(F.replace('?layout=sidebar&scale=0','?scale=0'));await pg.wait_for_timeout(300);await pg.click('#begin');await pg.wait_for_timeout(1500)
      await pg.evaluate("resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve()");await pg.evaluate("("+SHIP_SETUP+")("+str(n)+")");await pg.wait_for_timeout(200)
      await pg.evaluate("busy=false;void quickMove(window.__d)")
      try: await pg.wait_for_function("document.getElementById('choiceDialog').open||(mode==='ship'&&/Choose which/.test(document.getElementById('actionHint').textContent))",timeout=6000)
      except Exception: pass
      await pg.wait_for_timeout(200)
      if n==1:
        ok(await pg.evaluate("document.getElementById('choiceDialog').open&&/will be discarded/.test(document.getElementById('choiceTitle').textContent)&&state.actions===4"),'one matching card: ship move warns that the card will be used')
        print('DEBUG ship',await pg.evaluate("[document.getElementById('choiceDialog').open,document.getElementById('choiceOptions').innerHTML.length,state.actions,mode]")) if not await pg.evaluate("!!document.querySelector('#choiceOptions button:last-child')") else None
        await pg.evaluate("(document.querySelector('#choiceOptions button:last-child')||{click(){}}).click()");await pg.wait_for_timeout(300)
        ok(await pg.evaluate("state.actions===4&&mode===''"),'declining the warning cancels the ship move')
      else:
        try: await pg.wait_for_function("mode==='ship'",timeout=2500)
        except Exception: pass
        ok(await pg.evaluate("!document.getElementById('choiceDialog').open&&mode==='ship'&&/Choose which/.test(document.getElementById('actionHint').textContent)"),'several matching cards: player is told to choose one')
      await pg.close()
    # low cube counts pulse red
    pg=await b.new_page(viewport={'width':1366,'height':768});await pg.goto(F.replace('?layout=sidebar&scale=0','?scale=0'));await pg.wait_for_timeout(300);await pg.click('#begin');await pg.wait_for_timeout(300)
    await pg.evaluate("resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve();(()=>{let s=CP(state);s.supply[COLORS[0]]-=s.supply[COLORS[0]]-9;state=s;recompute();render()})()");await pg.wait_for_timeout(300)
    ok(await pg.evaluate("(()=>{let k=COLORS[0],full=document.querySelectorAll('#cubeCounts img.cube[data-k=\"'+k+'\"]:not(.gone)').length;return full===9&&document.querySelectorAll('#cubeCounts img.cube').length===COLORS.reduce((a,c)=>a+state.supply[c],0)})()"),'cube rows show exactly the cubes left in the supply')
    await pg.evaluate("(()=>{let s=CP(state);s.playerDeck=s.playerDeck.slice(0,10);state=s;recompute();render()})()");await pg.wait_for_timeout(200)
    ok(await pg.evaluate("(()=>{let g=document.querySelector('[data-slot=plDeck]');return !!g&&g.classList.contains('lowDeck')&&getComputedStyle(g.querySelector('.badgeBg')).animationName==='deckLowBg'&&!document.querySelector('[data-slot=infDeck] .badgeBg')&&!document.querySelector('[data-slot=infDisc] .badgeBg')})()"),'player deck count pulses red at 10 or fewer; the infection decks show no count')
    await pg.close()
    # supply icons and rules links
    pg=await b.new_page(viewport={'width':1366,'height':768});await pg.goto(F);await pg.evaluate("state=initial(state.seed,4,['sailor','agronomist']);render()");await pg.wait_for_timeout(400)
    ok(await pg.evaluate("[...document.querySelectorAll('#resources img')].filter(i=>!i.hidden&&i.getAttribute('src')).length>=12"),'supply icons shown (4 counters, 4 cubes, 4 research)')
    ok(await pg.evaluate("$('rulesLink').target==='_blank'&&$('rulesLink').href.endsWith('docs/Iberia_rulebook.pdf')&&$('guideLink').href.endsWith('docs/Guide.pdf')"),'Rules and Guide open in a new window')
    await pg.close()
    # undo
    pg=await b.new_page(viewport={'width':1366,'height':768});pg.on('pageerror',lambda e:errs.append(str(e)));await pg.goto(F);await pg.evaluate("state=initial(state.seed,4,['sailor','agronomist']);render()");await pg.wait_for_timeout(300)
    await pg.click('#begin');await pg.wait_for_timeout(200);await pg.evaluate('resetFx()')
    ok(await pg.evaluate("$('undo').hidden"),'undo hidden at start of turn (start reveals hands)')
    c0=await pg.evaluate("state.players[state.active].city")
    await pg.click('#actionButtons >> text=Carriage / boat');await pg.click('#confirm');await pg.wait_for_timeout(200)
    if await pg.evaluate("document.getElementById('choiceDialog').open"):await pg.click('#choiceOptions button >> nth=0');await pg.wait_for_timeout(150)
    c1=await pg.evaluate("state.players[state.active].city")
    ok(c1!=c0 and not await pg.evaluate("$('undo').hidden"),'undo offered after a move')
    t=await pg.get_attribute('#undo','aria-label');ok(t and 'Undo:' in t,'undo label (no hover tooltip): '+str(t))
    await pg.click('#actionButtons >> text=Carriage / boat');await pg.click('#confirm');await pg.wait_for_timeout(200)
    if await pg.evaluate("document.getElementById('choiceDialog').open"):await pg.click('#choiceOptions button >> nth=0');await pg.wait_for_timeout(150)
    ok(await pg.evaluate("state.actions===2"),'two moves made')
    await pg.click('#undo');await pg.wait_for_timeout(150)
    ok(await pg.evaluate(f"state.actions===3&&state.players[state.active].city==='{c1}'"),'undo restores the previous action')
    await pg.keyboard.press('Control+z');await pg.wait_for_timeout(150)
    ok(await pg.evaluate(f"state.actions===4&&state.players[state.active].city==='{c0}'&&commands.length===1"),'Ctrl+Z undoes again, back to start of turn')
    ok(await pg.evaluate("$('message').textContent.startsWith('Undone:')"),'undo message shown')
    ok(await pg.evaluate("$('undo').hidden"),'nothing left to undo')
    await pg.click('#actionButtons >> text=Carriage / boat');await pg.click('#confirm');await pg.wait_for_timeout(200)
    if await pg.evaluate("document.getElementById('choiceDialog').open"):await pg.click('#choiceOptions button >> nth=0');await pg.wait_for_timeout(150)
    await pg.evaluate("state.actions=0;recompute();render()");await pg.click('#nextPhase');await pg.wait_for_timeout(200)
    for _ in range(4):
      if await pg.evaluate("document.getElementById('choiceDialog').open"):await pg.click('#choiceOptions button >> nth=0');await pg.wait_for_timeout(100)
    ok(await pg.evaluate("$('undo').hidden&&history.length===0"),'no undo after drawing cards')
    await pg.close()
    # gameplay in 1366
    pg=await b.new_page(viewport={'width':1366,'height':768});pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto(F)
    # new 4-player game with nurse etc via engine (UI menu path tested separately)
    await pg.evaluate("roleChoice=['sailor','agronomist','railwayman','politician','nurse']");await pg.click('#newButton');await pg.click('.wpath[data-path=local]');await pg.click('.choiceGroup[data-for=playerCount] [data-v="4"]');await pg.click('.wsec[data-step=players] .wnext');await pg.wait_for_timeout(100)
    n=await pg.evaluate("document.querySelectorAll('#roleFields select').length");ok(n==4,'4 role selectors')
    await pg.click('.choiceGroup[data-for=role2] [data-v="nurse"]');await pg.click('.choiceGroup[data-for=role3] [data-v="scientist"]')
    ok(await pg.evaluate("[...document.querySelectorAll('.roleBox .roleText')].length===4"),'each role box shows the ability')
    await pg.click('.wsec[data-step=roles] .wpart[data-path=local] .wnext')
    ok(await pg.evaluate("[...document.querySelectorAll('.wsec[data-step=roles] .roleTag')].length===4"),'role names in the summary')
    await pg.click('.wsec[data-step=roles] .roleTag >> nth=2');ok(await pg.evaluate("!document.querySelector('.wsec[data-step=roles] .rolePop').hidden&&document.querySelector('.wsec[data-step=roles] .rolePop').textContent.includes('Nurse')"),'clicking a role name shows its ability')
    await pg.click('#newGame')
    try:
        await pg.wait_for_selector('#choiceDialog[open]',timeout=1500);await pg.click('#choiceOptions button >> nth=0')   # no question is asked before a game has started
    except Exception: pass
    await pg.wait_for_timeout(200)
    ok(await pg.evaluate("state.players.length===4&&state.players.map(p=>p.role).includes('nurse')"),'4-player game with nurse')
    ok(await pg.evaluate("document.querySelectorAll('.hand').length===4"),'four hands shown')
    await pg.click('#begin');await pg.wait_for_timeout(200);await pg.evaluate('resetFx()')
    # nurse choice dialog might appear
    if await pg.evaluate("document.getElementById('choiceDialog').open"):
      await pg.click('#choiceOptions button >> nth=0');await pg.wait_for_timeout(200)
    ok(await pg.evaluate("state.phase==='actions'&&!!state.prevention"),'begun with prevention token placed')
    ok(await pg.evaluate("[...document.querySelectorAll('#pieces image')].some(i=>i.getAttribute('href')===tokenImg('prevention'))"),'prevention token drawn')
    ok(await pg.evaluate("[...document.querySelectorAll('#pieces image')].some(i=>i.getAttribute('href')===tokenImg('infection_rate'))"),'infection marker drawn')
    ok(await pg.evaluate("[...document.querySelectorAll('#pieces image')].some(i=>i.getAttribute('href')===tokenImg('outbreak'))"),'outbreak marker drawn')
    btns=await pg.evaluate("[...document.querySelectorAll('#actionButtons button')].map(b=>b.textContent)");ok('Carriage / boat' in btns,'carriage shown: '+','.join(btns))
    ok('Research disease' not in btns,'research hidden')
    await pg.click('#actionButtons >> text=Carriage / boat');await pg.wait_for_timeout(100)
    city0=await pg.evaluate("state.players[state.active].city");await pg.click('#confirm');await pg.wait_for_timeout(200)
    if await pg.evaluate("document.getElementById('choiceDialog').open"):await pg.click('#choiceOptions button >> nth=0')
    await pg.wait_for_timeout(150)
    ok(await pg.evaluate(f"state.players[state.active].city!=='{city0}'&&state.actions===3"),'moved, 3 actions left')
    # end actions → draw reveal
    await pg.evaluate("state.actions=0;recompute();render()")
    await pg.click('#nextPhase');await pg.wait_for_timeout(200)
    for _ in range(4):
      if await pg.evaluate("document.getElementById('choiceDialog').open"):await pg.click('#choiceOptions button >> nth=0');await pg.wait_for_timeout(100)
    await pg.evaluate("while(fxCurrent&&fxCurrent.kind==='turn')nextFx()")
    ok(await pg.evaluate("document.getElementById('fx').classList.contains('on')&&document.querySelectorAll('#fx .bigCard').length>=1"),'draw reveal shown')
    await pg.screenshot(path='/tmp/shot_reveal.png')
    await pg.click('#fx');await pg.wait_for_timeout(100)
    # epidemic alert: force
    await pg.evaluate("queueFx([{kind:'epidemic',city:'c22',rate:2},{kind:'outbreak',city:'c22',color:'red',count:3}])");await pg.wait_for_timeout(300)
    while await pg.evaluate("fxCurrent&&fxCurrent.kind!=='epidemic'"):
      await pg.click('#fx');await pg.wait_for_timeout(80)
    ok(await pg.evaluate("!!document.querySelector('#fx .alert h3')&&document.querySelector('#fx .alert h3').textContent==='Epidemic'"),'epidemic alert')
    await pg.screenshot(path='/tmp/shot_epidemic.png')
    await pg.evaluate("if(fxCurrent&&fxCurrent.kind==='epidemic')nextFx()")
    try:await pg.wait_for_function("document.querySelector('#fx .alert h3')?.textContent.toLowerCase().includes('outbreak')",timeout=8000)
    except Exception:pass
    ok(await pg.evaluate("document.querySelector('#fx .alert h3')?.textContent.toLowerCase().includes('outbreak')"),'outbreak alert')
    await pg.evaluate('window.__ob=fxCurrent')
    ok(await pg.evaluate("fxCurrent&&fxCurrent.kind==='outbreak'&&!document.querySelector('#fx .fxSkip button')&&!!document.querySelector('#fx .fxBar')"),'outbreak alert counts down with no Continue button')
    await pg.screenshot(path='/tmp/shot_outbreak.png')
    await pg.wait_for_timeout(5000)
    ok(await pg.evaluate("fxCurrent!==window.__ob"),'outbreak alert dismisses itself')
    # play through infections
    for _ in range(40):
      ph=await pg.evaluate("state.phase")
      if ph=='actions':break
      if await pg.evaluate("document.getElementById('choiceDialog').open"):await pg.click('#choiceOptions button >> nth=0');continue
      if await pg.evaluate("fullHands(state).length>0&&state.phase!=='epidemic'"):
        await pg.evaluate("(()=>{let i=fullHands(state)[0];let k=state.players[i].hand.find(k=>C[k]);perform({type:'discard',seat:i,card:k})})()");await pg.wait_for_timeout(100);continue
      await pg.evaluate("fxQueue=[];nextFx()");await pg.click('#nextPhase');await pg.wait_for_timeout(120)
    ok(await pg.evaluate("state.phase==='actions'&&state.turn===2"),'turn passed to next player')
    # events dialog for each event type renders without error
    evs=await pg.evaluate("Object.keys(EVENTS)")
    for e in evs:
      r=await pg.evaluate(f"(()=>{{try{{let box=document.createElement('div');let f=eventForm('{e}',box,0);f.args;return box.querySelectorAll('select,input,button,p,.eventText').length>0}}catch(x){{return 'ERR '+x.message}}}})()")
      ok(r is True,'event form '+e+' '+str(r))
    # play an event through UI: inject purify_water into hand via engine-friendly swap
    await pg.evaluate("""(()=>{let s=CP(state);let ev='purify_water';if(!s.eventsInGame.includes(ev)){let out=s.eventsInGame[0];s.unusedEvents.splice(s.unusedEvents.indexOf(ev),1,out);s.eventsInGame=s.eventsInGame.filter(x=>x!==out).concat(ev);for(let a of [s.playerDeck,s.discard,...s.players.map(p=>p.hand)]){let j=a.indexOf(out);if(j>=0)a[j]=ev}}for(let a of [s.playerDeck,s.discard,...s.players.map(p=>p.hand)]){let j=a.indexOf(ev);if(j>=0)a.splice(j,1)}s.players[1].hand.push(ev);invariant(s);state=s;recompute();render()})()""")
    await pg.click('.hand >> text=Purify Water');await pg.wait_for_selector('#cardPreview .prevPlay');ok(await pg.evaluate("!!document.querySelector('#cardPreview.pinned')&&!document.querySelector('#cardPreview .prevText')"),'clicking an Event shows the card (no extra text) with a Play button');await pg.click('#cardPreview .prevPlay');await pg.wait_for_selector('#eventDialog[open]')
    for r in ['r01','r02']:
      await pg.click('#eventForm button:has-text("Choose a region on the map")');await pg.wait_for_function('!!mapPick');await pg.evaluate(f"mapPick.pick('{r}')");await pg.wait_for_selector('#eventDialog[open]')
    await pg.click('#eventConfirm');await pg.wait_for_timeout(200)
    ok(await pg.evaluate("state.water.r01===1&&state.water.r02===1&&state.discard.includes('purify_water')"),'Purify Water event via UI')
    ok(await pg.evaluate("[...document.querySelectorAll('#pieces image')].filter(i=>i.getAttribute('href')===tokenImg('purification')).length===2"),'water drops drawn')
    # save / load
    env=await pg.evaluate("JSON.stringify(envelope())")
    await pg.evaluate("state=initial('other',4,['sailor','agronomist']);render()")
    await pg.evaluate(f"restore(JSON.parse({json.dumps(env)}))")
    ok(await pg.evaluate("state.players.length===4&&state.water.r01===1"),'save restore round-trip')
    await pg.screenshot(path='/tmp/shot_4p.png')
    # asset loader: synthesize file
    await pg.evaluate("""(async()=>{let c=document.createElement('canvas');c.width=c.height=64;let g=c.getContext('2d');g.fillStyle='#f0f';g.fillRect(0,0,64,64);let blob=await new Promise(r=>c.toBlob(r));let f=new File([blob],'outbreak.png',{type:'image/png'});Object.defineProperty(f,'webkitRelativePath',{value:'iberia-assets/tokens/outbreak.png'});let g2=new File([blob],'pawn_nurse.png');Object.defineProperty(g2,'webkitRelativePath',{value:'iberia-assets/pawns/pawn_nurse.png'});await loadAssets([f,g2])})()""")
    await pg.wait_for_timeout(200)
    ok(await pg.evaluate("[...document.querySelectorAll('#pieces image')].some(i=>i.getAttribute('href').startsWith('blob:'))"),'local asset replaces token')
    ok(await pg.evaluate("document.getElementById('assetStatus').textContent.startsWith('2 files')"),'asset status')
    # sounds
    ok(await pg.evaluate("Object.keys(EMBED).filter(k=>k.startsWith('sounds/')).length===18"),"18 built-in sounds")
    ok(await pg.evaluate("!sndPrefs.on"),'sound starts muted')
    await pg.evaluate("window.soundLog=[]");await pg.click('#logButton');await pg.wait_for_timeout(50)
    ok(await pg.evaluate("window.soundLog.length===0"),'no sound while muted')
    await pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve()")
    await pg.evaluate("setSound(true)");await pg.wait_for_timeout(300)
    ok(await pg.evaluate("sndPrefs.on&&$('sound').checked"),'sound turns on')
    ok(await pg.evaluate("!window.soundLog.includes('click')"),'no button click sound')
    dur=await pg.evaluate("(async()=>{let out={};for(let n of ['blocked','move','draw','cube','outbreak','epidemic','win','lose']){let b=await soundBuffer(n);out[n]=b?b.duration:0}return out})()")
    ok(all(v>0.05 for v in dur.values()),'all sounds decode '+str({k:round(v,2) for k,v in dur.items()}))
    await pg.evaluate("window.soundLog=[];$('fxSpeed').value='2';resetFx();queueFx([{kind:'playerDraw',seat:0,cards:[state.players[0].hand[0]]}])");await pg.wait_for_timeout(100)
    ok(await pg.evaluate("window.soundLog.includes('draw')"),'draw sound')
    await pg.evaluate("window.soundLog=[];nextFx();let s=CP(state.cubes),c=MAP.cities[3].id;let pre=CP(s);s[c].red=(s[c].red||0)+1;state.cubes=s;queueFx([{kind:'outbreak',city:c,color:'red',count:1,pre,after:s}])");await pg.wait_for_timeout(100)
    ok(await pg.evaluate("window.soundLog.includes('outbreak')"),'outbreak sound')
    await pg.evaluate("nextFx()");await pg.wait_for_timeout(3000)
    ok(await pg.evaluate("window.soundLog.includes('cube')"),'cube landing sound')
    await pg.evaluate("window.soundLog=[];queueFx([{kind:'epidemic',city:MAP.cities[5].id,rate:3,rateIndex:2}])");await pg.wait_for_timeout(100)
    ok(await pg.evaluate("window.soundLog.includes('marker')&&!window.soundLog.includes('epidemic')&&!window.soundLog.includes('draw')"),'epidemic: counter sound only');await pg.evaluate("nextFx()")
    await pg.evaluate("window.soundLog=[];queueFx([{kind:'epidemic',city:MAP.cities[5].id,rate:3,rateIndex:2,preview:true}])");await pg.wait_for_timeout(1600)
    ok(await pg.evaluate("!window.soundLog.includes('epidemic')"),'epidemic: no second sound when the card flies to the discard pile');await pg.evaluate("nextFx()")
    await pg.evaluate("resetFx();$('fxSpeed').value=0.5");
    r=await pg.evaluate("""(()=>{let a=MAP.cities[0].id,b=MAP.cities[1].id,pre=JSON.parse(JSON.stringify(state.cubes));pre[a].red=2;pre[b].red=0;let nx=JSON.parse(JSON.stringify(pre));nx[a].red=1;nx[b].red=1;cubeView=pre;paint();applyCubes(nx,{kind:'patient',color:'red',from:a,to:b,hospital:b});return {flying:$('flyers').children.length,srcLeft:cubeView[a].red,dstShown:cubeView[b].red,a,b}})()""")
    ok(r['flying']==1 and r['srcLeft']==1 and r['dstShown']==0,'patient: cube leaves its city and slides to the next one')
    await pg.wait_for_timeout(1300)
    r2=await pg.evaluate("[cubeView&&cubeView[MAP.cities[1].id].red,$('flyers').children.length]")
    ok((r2[0] is None or r2[0]==1) and r2[1]==0,'patient: flight ends and the cube is handed back to the board');await pg.evaluate("resetFx();render()")
    r=await pg.evaluate("""(()=>{resetFx();let a=MAP.cities[0].id,b=MAP.cities[1].id,pre=JSON.parse(JSON.stringify(state.cubes));pre[a].red=2;pre[b].red=0;let nx=JSON.parse(JSON.stringify(pre));nx[a].red=1;nx[b].red=1;cubeView=pre;paint();queueFx([{kind:'patient',color:'red',from:a,to:b,hospital:b,pre,after:nx}]);return 1})()""");await pg.wait_for_timeout(300)
    ok(await pg.evaluate("!document.querySelector('#fx .alert')&&$('fx').className!=='on'"),'patient: no alert box is shown')
    await pg.wait_for_timeout(1800);ok(await pg.evaluate("!fxCurrent&&$('flyers').children.length===0"),'patient: slide finishes and the queue moves on');await pg.evaluate("resetFx();render()")
    sp=await b.new_page(viewport={'width':1366,'height':768});await sp.goto(F.replace('?layout=sidebar&scale=0','?scale=0'));await sp.wait_for_timeout(300);await sp.click('#begin');await sp.wait_for_timeout(300)
    await sp.evaluate("resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve();state.phase='actions';state.actions=3;render()")
    ok(await sp.evaluate("(()=>{let s=document.querySelector('#activeHand #phaseStatus');return !!s&&s.textContent.includes('Actions')&&s.textContent.includes('1 of 4')&&!s.textContent.includes('used')&&s.querySelectorAll('.pips i').length===4})()"),'status card: shows what the active player is doing, with progress pips')
    await sp.evaluate("queueFx([{kind:'playerDraw',cards:state.players[state.active].hand.slice(0,2),seat:state.active}])");await sp.wait_for_timeout(500)
    ok(await sp.evaluate("(document.querySelector('#phaseStatus')||{textContent:''}).textContent.includes('Drawing cards')"),'status card: says Drawing cards while the draw plays')
    await sp.evaluate("resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve()")
    await sp.evaluate("""(()=>{let s=initial('ch',4,['sailor','agronomist'],{influx:true}),ch=[],cities=s.players.map(p=>p.hand.find(k=>C[k])||'c22');for(;;){try{s=transact(s,{type:'start',cities,first:0,choices:ch});break}catch(e){if(!e.needChoice)throw e;ch.push(e.needChoice.options[0])}}
      for(let c of MAP.cities)for(let k of COLORS){s.supply[k]+=s.cubes[c.id][k];s.cubes[c.id][k]=0}
      let h=MAP.cities.find(c=>c.color==='red').id;s.hospitals.red=h;s.hospWater.red=0;s.waterSupply=8;let n2=ADJ[h].slice(0,2);for(let x of n2){s.cubes[x].red=1;s.supply.red--}
      s.phase='actions';s.actions=1;state=s;recompute();render();window.__h=h;window.__n2=n2;window.__done=false;perform({type:'draw'}).then(()=>window.__done=true)})()""");await sp.wait_for_function("document.getElementById('choiceDialog').open&&[...document.querySelectorAll('#choiceOptions button')].some(b=>/automatically/i.test(b.textContent))",timeout=20000)
    ok(await sp.evaluate("[...document.querySelectorAll('#choiceOptions button')].some(b=>/automatically/i.test(b.textContent))&&[...document.querySelectorAll('#choiceOptions button')].some(b=>/myself/i.test(b.textContent))"),'patients: one prompt offers automatic or manual moves')
    await sp.evaluate("[...document.querySelectorAll('#choiceOptions button')].find(b=>/automatically/i.test(b.textContent)).click()");await sp.wait_for_timeout(2500)
    ok(await sp.evaluate("window.__done&&state.cubes[window.__h].red===1&&!document.querySelector('dialog[open] #choiceOptions button')"),'patients: automatic mode moves them without more questions')
    await sp.evaluate("resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve();render()")
    r=await sp.evaluate("""(()=>{let a=MAP.cities[0].id,b=MAP.cities[1].id,c=MAP.cities[2].id,pre=JSON.parse(JSON.stringify(state.cubes));pre[a].red=4;pre[b].red=0;pre[c].red=0;let nx=JSON.parse(JSON.stringify(pre));nx[a].red=0;nx[b].red=2;nx[c].red=2;$('fxSpeed').value=0.5;cubeView=pre;paint();applyCubes(nx,{kind:'overrun',city:a,color:'red',count:4});return {flying:$('flyers').children.length,srcLeft:cubeView[a].red}})()""")
    ok(r['flying']==4 and r['srcLeft']==0,'overrun: cubes slide out of the hospital city to their new cities')
    await sp.evaluate("resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve()")
    await sp.evaluate("""(()=>{let s=initial('ch',4,['sailor','agronomist'],{influx:true}),ch=[],cities=s.players.map(p=>p.hand.find(k=>C[k])||'c22');for(;;){try{s=transact(s,{type:'start',cities,first:0,choices:ch});break}catch(e){if(!e.needChoice)throw e;ch.push(e.needChoice.options[0])}}
      for(let c of MAP.cities)for(let k of COLORS){s.supply[k]+=s.cubes[c.id][k];s.cubes[c.id][k]=0}
      let h=MAP.cities.find(c=>c.color==='red').id;s.hospitals.red=h;s.hospWater.red=0;s.waterSupply=8;s.cubes[h].red=3;s.supply.red-=3;
      s.phase='infection';s.infectionRemaining=1;s.infectionFromBottom=false;s.revealed=[];s.infectionDeck=s.infectionDeck.filter(x=>x!==h);s.infectionDiscard=s.infectionDiscard.filter(x=>x!==h);s.infectionDeck.unshift(h);
      state=s;recompute();render();window.__h=h;window.__done=false;window.__seenPrev=false;window.__order=null;let iv=setInterval(()=>{if(fxCurrent&&fxCurrent.kind==='overrun'&&fxCurrent.preview)window.__seenPrev=true;if(window.__order===null&&document.getElementById('choiceDialog').open){window.__order=window.__seenPrev;clearInterval(iv)}},30);perform({type:'infect'}).then(()=>window.__done=true)})()""");await sp.wait_for_function("document.getElementById('choiceDialog').open&&[...document.querySelectorAll('#choiceOptions button')].some(b=>/automatically/i.test(b.textContent))&&window.__order!==null",timeout=20000)
    ok(await sp.evaluate("[...document.querySelectorAll('#choiceOptions button')].some(b=>/automatically/i.test(b.textContent))"),'overrun from an infection card: same automatic or manual prompt')
    ok(await sp.evaluate("window.__order===true"),'overrun from an infection card: the card and the overrun are shown before the question')
    await sp.evaluate("[...document.querySelectorAll('#choiceOptions button')].find(b=>/automatically/i.test(b.textContent)).click()")
    try: await sp.wait_for_function("window.__done===true",timeout=20000)
    except Exception: pass
    ok(await sp.evaluate("window.__done&&state.cubes[window.__h].red===0&&!document.querySelector('dialog[open] #choiceOptions button')"),'overrun from an infection card: automatic mode places everyone without more questions')
    await sp.evaluate("resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve()")
    await sp.evaluate("""(()=>{let s=initial('hl',4,['sailor','agronomist']),ch=[],cities=s.players.map(p=>p.hand.find(k=>C[k])||'c22');for(;;){try{s=transact(s,{type:'start',cities,first:0,choices:ch});break}catch(e){if(!e.needChoice)throw e;ch.push(e.needChoice.options[0])}}
      let p=s.players[s.active];while(p.hand.length<9){let k=s.playerDeck.find(x=>C[x]);s.playerDeck.splice(s.playerDeck.indexOf(k),1);p.hand.push(k)}
      s.phase='actions';s.actions=4;state=s;recompute();window.__seat=s.active;drawHide.set(s.active,new Set(p.hand.slice(-2)));render()})()""")
    ok(await sp.evaluate("!document.querySelector('.overNote')&&!document.querySelector('.card.disc')&&fullNow().length===0"),'hand limit: no discard request while the dealt cards are still on their way')
    await sp.evaluate("drawHide.clear();render()")
    ok(await sp.evaluate("!!document.querySelector('.overNote')&&fullNow().length===1"),'hand limit: discard request appears once the cards have landed')
    await sp.evaluate("resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve();render()")
    r=await sp.evaluate("""(()=>{let a=MAP.cities[3].id,pre=JSON.parse(JSON.stringify(state.cubes));pre[a].red=0;let nx=JSON.parse(JSON.stringify(pre));nx[a].red=1;$('fxSpeed').value=0.5;cubeView=pre;paint();let had=!!document.getElementById('infFx');applyCubes(nx,{kind:'infection',city:a});let n=$('flyers').lastElementChild,m=[+n.getAttribute('x')+ +n.getAttribute('width')/2,+n.getAttribute('y')+ +n.getAttribute('height')/2],e=counterPt('red')||INF_EDGE(a);return {had,flying:$('flyers').children.length,dx:Math.abs(m[0]-e[0]),dy:Math.abs(m[1]-e[1])}})()""")
    ok((not r['had']) and r['flying']==1 and r['dx']<2 and r['dy']<2,'infection cube with no card on screen starts at its cube counter, not the middle of the screen')
    ok(await sp.evaluate("['red','blue','black','yellow'].map(k=>document.querySelector('#cubeCounts img.cube[data-k=\"'+k+'\"]').getBoundingClientRect().top).every((t,i,a)=>!i||t>a[i-1])"),'cube rows are ordered red, blue, black, yellow (top to bottom)')
    ok(await sp.evaluate("(()=>{let by={};for(let c of MAP.cities)(by[c.color]=by[c.color]||[]).push(c.id);let h=['yellow','black','blue','red','yellow','red','blue','black'].map((col,i)=>by[col][i]);let o=handOrder(h).map(k=>C[k].color);return JSON.stringify(o)===JSON.stringify(['red','red','blue','blue','black','black','yellow','yellow'])})()"),'hand cards are grouped by color in the order red, blue, black, yellow')
    await sp.evaluate("""(()=>{resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve();let s=initial('pw',4,['sailor','agronomist']),ch=[],cities=s.players.map(p=>p.hand.find(k=>C[k])||'c22');for(;;){try{s=transact(s,{type:'start',cities,first:0,choices:ch});break}catch(e){if(!e.needChoice)throw e;ch.push(e.needChoice.options[0])}}s.phase='actions';s.actions=4;mode='';state=s;recompute();render()})()""");await sp.wait_for_timeout(500)
    ok(await sp.evaluate("document.querySelectorAll('#board polygon[data-regpick]').length>0&&[...document.querySelectorAll('#board path')].some(p=>p.getAttribute('stroke-width')==='36')"),'purification: whole region clickable, railroad strips wider')
    ok(await sp.evaluate("(()=>{mode='purify';render();let n=document.querySelectorAll('#board polygon[data-regpick]').length;$('board').dispatchEvent(new MouseEvent('click',{bubbles:true}));return n>0&&mode===''})()"),'purification: clicking outside the shaded regions cancels')
    await sp.evaluate("""(()=>{resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve();let s=initial('sh',4,['sailor','agronomist']),ch=[],cities=s.players.map(p=>p.hand.find(k=>C[k])||'c22');for(;;){try{s=transact(s,{type:'start',cities,first:0,choices:ch});break}catch(e){if(!e.needChoice)throw e;ch.push(e.needChoice.options[0])}}
      let port=MAP.cities.find(c=>c.port).id;s.players.forEach(q=>q.city=port);s.active=s.players.findIndex(q=>q.role==='sailor');s.phase='actions';s.actions=4;mode='';sel={};state=s;recompute();render();window.__to=[...quickMoves().entries()].find(([k,v])=>v.type==='ship')[0];quickMove(window.__to)})()""")
    await sp.wait_for_function("document.getElementById('choiceDialog').open&&[...document.querySelectorAll('#choiceOptions button')].some(b=>/^Take /.test(b.textContent))",timeout=10000)
    ok(await sp.evaluate("[...document.querySelectorAll('#choiceOptions button')].some(b=>b.textContent==='Go alone')"),'sailor: clicking a port asks whether to take a passenger')
    await sp.evaluate("[...document.querySelectorAll('#choiceOptions button')].find(b=>/^Take /.test(b.textContent)).click()");await sp.wait_for_function("state.players.every(q=>q.city===window.__to)",timeout=10000)
    ok(await sp.evaluate("state.players.every(q=>q.city===window.__to)&&state.actions===3"),'sailor: passenger sails along for one action')
    await sp.evaluate("""(()=>{resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve();let s=initial('om',4,['sailor','agronomist']),ch=[],cities=s.players.map(p=>p.hand.find(k=>C[k])||'c22');for(;;){try{s=transact(s,{type:'start',cities,first:0,choices:ch});break}catch(e){if(!e.needChoice)throw e;ch.push(e.needChoice.options[0])}}
      let p=s.players[s.active];let ev='one_more_day',at=s.playerDeck.indexOf(ev);if(at>=0){s.playerDeck.splice(at,1);p.hand.push(ev)}while(p.hand.length<9){let k=s.playerDeck.find(x=>C[x]);s.playerDeck.splice(s.playerDeck.indexOf(k),1);p.hand.push(k)}
      s.phase='infection';s.infectionRemaining=2;s.infectionDrawn=0;s.actions=0;mode='';sel={};state=s;recompute();render();queueFx([{kind:'handLimit',seat:s.active,count:9,limit:7}])})()""");await sp.wait_for_timeout(400)
    await sp.evaluate("[...document.querySelectorAll('#activeHand button.card.event')][0].click()")
    await sp.wait_for_function("document.getElementById('choiceDialog').open&&[...document.querySelectorAll('#choiceOptions button')].some(b=>/^Play One More Day/.test(b.textContent))",timeout=10000)
    ok(await sp.evaluate("fxCurrent==null||fxCurrent.kind!=='handLimit'"),'hand limit alert does not block playing an Event card')
    await sp.evaluate("[...document.querySelectorAll('#choiceOptions button')].find(b=>/^Play/.test(b.textContent)).click()");await sp.wait_for_function("state.phase==='actions'",timeout=10000)
    ok(await sp.evaluate("document.getElementById('phaseStatus').textContent.includes('Discarding')"),'One More Day with a hand still over the limit: status says Discarding')
    await sp.evaluate("document.querySelector('#activeHand button.disc').click()");await sp.wait_for_function("fullNow().length===0&&!busy",timeout=10000);await sp.wait_for_timeout(300)
    ok(await sp.evaluate("state.actions===2&&document.getElementById('phaseStatus').textContent.includes('0 of 2')"),'One More Day after drawing: status shows 0 of 2 actions used')
    await sp.evaluate("""(()=>{resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve();let s=initial('dk',4,['sailor','agronomist']),ch=[],cities=s.players.map(p=>p.hand.find(k=>C[k])||'c22');for(;;){try{s=transact(s,{type:'start',cities,first:0,choices:ch});break}catch(e){if(!e.needChoice)throw e;ch.push(e.needChoice.options[0])}}
      s.phase='actions';s.actions=0;mode='';sel={};state=s;recompute();render()})()""");await sp.wait_for_timeout(300)
    await sp.wait_for_timeout(900)
    ok(await sp.evaluate("deckCue()==='plDeck'&&document.querySelectorAll('.deckGlow').length===1"),'deck cue: the Player deck jiggles when it is time to draw')
    await sp.evaluate("sndPrefs.on=true;window.soundLog=[]")
    _r=await sp.evaluate("(()=>{let r=[...document.querySelectorAll('.deckArt')].find(g=>g.classList.contains('deckGlow')).querySelector('image').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");await sp.mouse.click(_r[0],_r[1])
    await sp.wait_for_function("state.phase==='infection'",timeout=10000)
    await sp.wait_for_function("deckCue()==='infDeck'",timeout=20000)
    await sp.wait_for_timeout(3400);ok(await sp.evaluate("(window.soundLog||[]).includes('heartbeat')"),'heartbeat sound when the infection step begins');await sp.evaluate("sndPrefs.on=false")
    r0=await sp.evaluate("state.infectionRemaining")
    _r=await sp.evaluate("(()=>{let r=[...document.querySelectorAll('.deckArt')].find(g=>g.classList.contains('deckGlow')).querySelector('image').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");await sp.mouse.click(_r[0],_r[1])
    await sp.wait_for_function("state.infectionRemaining<"+str(r0),timeout=10000)
    await sp.evaluate("sndPrefs.on=true;window.soundLog=[]");await sp.wait_for_function("deckCue()==='infDeck'||state.phase!=='infection'",timeout=20000);await sp.wait_for_timeout(1500)
    ok(await sp.evaluate("state.phase!=='infection'||(window.soundLog||[]).includes('heartbeat')"),'heartbeat again for the next Infection card');await sp.evaluate("sndPrefs.on=false")
    ok(True,'deck glow: clicking the glowing decks draws Player cards, then infects a city')
    await sp.evaluate("""(()=>{resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve();sndPrefs.on=true;window.soundLog=[];let s=initial('dk2',4,['sailor','agronomist']),ch=[],cities=s.players.map(p=>p.hand.find(k=>C[k])||'c22');for(;;){try{s=transact(s,{type:'start',cities,first:0,choices:ch});break}catch(e){if(!e.needChoice)throw e;ch.push(e.needChoice.options[0])}}
      s.phase='actions';s.actions=1;mode='';sel={};state=s;recompute();render();perform({type:'carriage',to:ADJ[s.players[s.active].city][0]})})()""")
    try: await sp.wait_for_function("state.actions===0&&!fxCurrent&&!fxQueue.length&&!busy",timeout=10000)
    except Exception: pass
    await sp.wait_for_timeout(2800)
    ok(await sp.evaluate("deckCue()==='plDeck'&&!!document.querySelector('.deckArt.deckGlow[data-slot=plDeck]')"),'deck cue: the Player deck jiggles right after the last action')
    ok(await sp.evaluate("(window.soundLog||[]).includes('chime')"),'small bell when the Player deck starts to glow')
    ok(await sp.evaluate("document.getElementById('phaseStatus').textContent.includes('Drawing cards')"),'status card: says Drawing cards once the actions are used up')
    ok(await sp.evaluate("""(()=>{resetFx();document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve();let s=initial('rw',4,['railwayman','sailor']),ch=[],cities=s.players.map(p=>p.hand.find(k=>C[k])||'c22');for(;;){try{s=transact(s,{type:'start',cities,first:0,choices:ch});break}catch(e){if(!e.needChoice)throw e;ch.push(e.needChoice.options[0])}}
      let me=s.players.findIndex(q=>q.role==='railwayman');s.active=me;s.phase='actions';s.actions=4;mode='';sel={};state=s;recompute();render();let b0=legal.build.map(c=>c.to).find(b=>ADJ[b].some(n=>n!==s.players[me].city&&possible({type:'build',to:b,to2:n})));mode='build';sel.to=b0;sel.to2='';sel.to2Chosen=false;render();
      let gs=[...document.querySelectorAll('#board .edgeBuild')];return gs.length>0&&gs.every(g=>g.querySelector('.ghostRail'))})()"""),'railwayman: the optional second track has a hover ghost too')
    await sp.evaluate("positionRing()");await sp.wait_for_timeout(700);await sp.evaluate("positionRing()")
    ok(await sp.evaluate("getComputedStyle($('ringEnd')).display==='none'"),'no green draw button by the pawn when drawing is the only thing left')
    await sp.evaluate("""(()=>{let p=state.players[state.active];while(p.hand.length<8){let k=state.playerDeck.find(x=>C[x]);state.playerDeck.splice(state.playerDeck.indexOf(k),1);p.hand.push(k)}recompute();render()})()""");await sp.wait_for_timeout(300)
    ok(await sp.evaluate("(()=>{let pp=$('pawnPanel'),r=pp.getBoundingClientRect(),d=document.querySelector('.deckArt[data-slot=plDeck] image').getBoundingClientRect();return !pp.hidden&&r.left<d.right&&r.right>d.left&&r.top<d.bottom&&r.bottom>d.top})()"),'hand limit note sits on top of the Player deck')
    ok(await sp.evaluate("document.getElementById('phaseStatus').textContent.includes('Discarding')&&document.getElementById('phaseStatus').textContent.includes('0 of 1')"),'status card: Discarding 0 of 1 when over the hand limit');await sp.close()
    await pg.evaluate("window.soundLog=[];let st=state.status;state.status='won';queueFx([{kind:'end',text:'x'}]);nextFx();state.status='lost';queueFx([{kind:'end',text:'x'}]);nextFx();state.status=st")
    ok(await pg.evaluate("window.soundLog.includes('win')&&window.soundLog.includes('lose')"),'win and lose jingles')
    await pg.evaluate("$('volume').value='30';$('volume').dispatchEvent(new Event('input'))")
    await pg.reload();await pg.wait_for_timeout(800)
    ok(await pg.evaluate("sndPrefs.on&&Math.abs(sndPrefs.vol-.3)<.01&&$('volume').value==='30'"),'sound setting and volume remembered')
    # settings saved with the game
    await pg.evaluate("localStorage.removeItem('iberia-settings')");await pg.reload();await pg.wait_for_timeout(300)
    ok(await pg.evaluate("$('fxSpeed').value==='0.5'"),'default reveal speed is Fast')
    await pg.wait_for_function("typeof state!=='undefined'&&state&&document.getElementById('begin')",timeout=10000);await pg.evaluate("state=initial(state.seed,4,['sailor','agronomist']);render()");await pg.wait_for_timeout(300);await pg.click('#begin');await pg.wait_for_function("state.phase!=='setup'",timeout=10000);await pg.wait_for_timeout(300)
    await pg.evaluate("$('fxSpeed').value='0';$('fxSpeed').dispatchEvent(new Event('change'));$('showNames').checked=true;$('showNames').dispatchEvent(new Event('change'))")
    env=await pg.evaluate("envelope().settings")
    ok(env['fxSpeed']=='0' and env['showNames'] is True,'settings included in the save '+str(env))
    ok(await pg.evaluate("JSON.parse(localStorage.getItem(SAVE_KEY)).settings.fxSpeed==='0'"),'settings included in the autosave')
    await pg.reload();await pg.wait_for_timeout(300)
    ok(await pg.evaluate("$('fxSpeed').value==='0'&&$('showNames').checked"),'settings remembered after reload')
    await pg.evaluate("let e=envelope();e.settings={fxSpeed:'2',showRegions:true,showNames:false,sound:true,volume:.4};restore(e)")
    ok(await pg.evaluate("$('fxSpeed').value==='2'&&$('showRegions').checked&&!$('showNames').checked&&Math.abs(sndPrefs.vol-.4)<.01"),'loading a save restores its settings')
    await pg.evaluate("$('fxSpeed').value='0.5';$('showRegions').checked=false;saveSettings()")
    # random seeds
    seeds=set()
    for _ in range(3):
        await pg.reload();await pg.wait_for_timeout(300);seeds.add(await pg.evaluate("state.seed"))
    ok(len(seeds)==3,'each page load gets a new random seed '+str(seeds))
    async def newgame(seed=''):
        await pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve()")
        await pg.evaluate("s=>{roleChoice=['sailor','agronomist','railwayman','politician','nurse'];$('seed').value=s;wiz.path='local';wiz.step='diff';drawWizard();$('newGame').click()}",seed)
        try:
            await pg.wait_for_selector('#choiceDialog[open]',timeout=1500);await pg.click('#choiceOptions button >> nth=0')
        except Exception: pass
        await pg.wait_for_timeout(300)
        return await pg.evaluate("[state.seed,state.eventsInGame.join(),state.players.map(p=>p.hand.join('/')).join(';')]")
    a=await newgame();b2=await newgame()
    ok(a[0]!=b2[0] and (a[1]!=b2[1] or a[2]!=b2[2]),'New game with a blank seed deals differently')
    c1=await newgame('replay-me');c2=await newgame('replay-me')
    ok(c1==c2 and c1[0]=='replay-me','typed seed replays the same deal')
    ok(await pg.evaluate("$('seed').value===''"),'seed field clears after a new game')
    # prevented infections
    await pg.evaluate("window.soundLog=[];$('fxSpeed').value='2';resetFx();let c=MAP.cities[10].id,r=C[c].region_ids[0];queueFx([{kind:'infection',city:c,pre:CP(state.cubes),after:CP(state.cubes),blocked:[{city:c,by:'water',region:r,left:1,n:1}]}])");await pg.wait_for_timeout(1300)
    ok(await pg.evaluate("!!document.getElementById('infBadge')&&/Infection prevented/.test(document.getElementById('infBadge').textContent)&&/urification token used/.test(document.getElementById('infBadge').textContent)&&!document.querySelector('#fx .blocked')"),'prevented infection shown as a badge on the discarded card')
    await pg.evaluate("nextFx()");await pg.wait_for_timeout(150)
    ok(await pg.evaluate("document.querySelectorAll('#flyers .shield').length===0"),'no second shield animation after the badge')
    await pg.wait_for_timeout(500);ok(await pg.evaluate("window.soundLog.filter(x=>x==='blocked').length===1"),'prevented sound plays once')
    await pg.evaluate("$('fxSpeed').value='-1';resetFx();let c=MAP.cities[12].id;queueFx([{kind:'infection',city:c,pre:CP(state.cubes),after:CP(state.cubes),blocked:[{city:c,by:'nurse',region:C[c].region_ids[0],n:1}]}])");await pg.wait_for_timeout(200)
    ok(await pg.evaluate("!!document.querySelector('#fx.on .blocked .brow.nurse')"),'prevented infection shown even with reveals Off')
    await pg.evaluate("nextFx();$('fxSpeed').value='2'")
    # v0.9.19 checks
    ok(await pg.evaluate("let ids=[...MAP.cities.map(c=>c.id)];let o=byCubes(ids);o.every((k,i)=>i===0||cubeTotal(o[i-1])>=cubeTotal(k))"),'travel destinations sorted by cubes')
    ok(await pg.evaluate("let g=[...document.querySelectorAll('#cityList .clGroup')].map(x=>x.classList[1]);g.length>0&&g.every((c,i)=>i===0||CORDER.indexOf(g[i-1])<CORDER.indexOf(c))"),'infected list grouped by color')
    if await pg.evaluate("state.phase==='setup'"):await pg.click('#begin');await pg.wait_for_timeout(300);await pg.evaluate('resetFx()')
    await pg.evaluate("""(()=>{resetFx();let s=state,id=s.infectionDeck[0],col=C[id].color,put=k=>{s.supply[col]-=3-s.cubes[k][col];s.cubes[k][col]=3};for(let w in s.water)s.water[w]=0;s.prevention=null;put(id);let n=ADJ[id][0];put(n);s.phase='infection';s.infectionRemaining=1;s.actions=0;render()})()""")
    await pg.evaluate("perform({type:'infect'})");await pg.wait_for_timeout(300)
    ok(await pg.evaluate("for(let i=0;i<5&&!document.querySelector('#fx .alert.chain');i++)nextFx();!!document.querySelector('#fx .alert.chain .chainPath .step')"),'chain reaction alert')
    ok(await pg.evaluate("let seen=false;for(let i=0;i<12&&(fxCurrent||fxQueue.length);i++){if(document.querySelector('#fx .turnAlert'))seen=true;nextFx()}!seen&&!document.querySelector('#fx .turnAlert')&&/turn/.test($('actionHeading').textContent)"),'turn change shows no banner, heading updated')
    await pg.evaluate("resetFx()")
    # founding dates
    ok(await pg.evaluate("Object.keys(FOUNDED).length===48&&FOUNDED.c44===-1104&&FOUNDED.c20===1072"),'founding dates for all 48 cities')
    # infected city list
    await pg.evaluate("resetFx();let c=MAP.cities[3].id;for(let k of COLORS)state.cubes[c][k]=0;state.cubes[c].red=2;state.cubes[c].blue=1;if(!state.players[0].hand.includes(c))state.players[0].hand.push(c);render()")
    ok(await pg.evaluate("let c=MAP.cities[3],rows=[...document.querySelectorAll('#cityList .clRow')],r=rows.find(x=>x.querySelector('.clName').textContent===c.name);!!r&&r.querySelectorAll('.clCubes img,.clCubes i').length===3&&r.querySelectorAll('.clPawn').length>=1&&rows.length===MAP.cities.filter(x=>COLORS.some(k=>state.cubes[x.id][k])).length"),'infected city list shows cubes and card holders')
    ok(await pg.evaluate("document.documentElement.scrollHeight<=innerHeight+1"),'page still fits without scrolling')
    # v0.9.20 checks
    ok(await pg.evaluate("getComputedStyle(Object.assign(document.body.appendChild(document.createElement('img')),{className:'cube-black'})).filter==='none'&&getComputedStyle(Object.assign(document.body.appendChild(document.createElement('img')),{className:'cube-yellow'})).filter==='none'&&!!document.querySelector('#cubeGlows')&&document.querySelectorAll('#cubeGlows image.cube-glow-black').length===document.querySelectorAll('#pieces image.cube-black').length&&document.querySelectorAll('#cubeGlows image.cube-glow-yellow').length===document.querySelectorAll('#pieces image.cube-yellow').length"),'black and yellow cube glows sit below map cubes only')
    await pg.evaluate("$('logButton')?.click()");await pg.wait_for_timeout(150)
    ok(await pg.evaluate("document.querySelectorAll('.logList .logL.l0').length>0&&document.querySelectorAll('.logList .logL.l1').length>0"),'log indented by turn')
    await pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve()")
    if await pg.evaluate("state.phase==='setup'"):await pg.click('#begin');await pg.wait_for_timeout(300)
    if await pg.evaluate("$('choiceDialog').open"):await pg.click('#choiceOptions button >> nth=0');await pg.wait_for_timeout(300)
    await pg.evaluate("$('newButton').click()");await pg.wait_for_timeout(100);await pg.evaluate("roleChoice[0]='nurse';roleChoice[1]='politician';drawRoleFields()");await pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve();$('seed').value='nurse-map';wiz.path='local';wiz.step='diff';drawWizard();$('newGame').click()");await pg.wait_for_timeout(300)
    if await pg.evaluate("$('choiceDialog').open"):await pg.click('#choiceOptions button >> nth=0');await pg.wait_for_timeout(200)
    if await pg.evaluate("state.phase==='setup'"):await pg.click('#begin');await pg.wait_for_timeout(300)
    if await pg.evaluate("$('choiceDialog').open"):await pg.click('#choiceOptions button >> nth=0');await pg.wait_for_timeout(300)
    await pg.evaluate("resetFx();mode='';render()");await pg.wait_for_timeout(700)
    q=await pg.evaluate("quickMoves().size")
    ok(q>0 and await pg.evaluate("document.querySelectorAll('#board circle.reachDot').length===quickMoves().size"),'reachable cities highlighted with no action chosen')
    to=await pg.evaluate("let p=state.players[state.active];[...quickMoves()].find(([k,v])=>v.type==='carriage'&&C[k].region_ids.length>1)?.[0]||null")
    if to:
        await pg.evaluate("to=>{quickMove(to)}",to);await pg.wait_for_timeout(300)
        ok(await pg.evaluate("to=>state.players[state.active].city===to&&state.prevention===null&&!$('choiceDialog').open",to),'nurse move defers prevention token during action phase')
        await pg.evaluate("state.actions=0;render();perform({type:'draw'})");await pg.wait_for_timeout(300)
        ok(await pg.evaluate("to=>$('choiceDialog').open&&$('choiceDialog').classList.contains('mapPick')&&document.querySelectorAll('#board polygon.pickable').length===C[to].region_ids.length",to),'nurse region choice highlighted on map when actions end')
        r=await pg.evaluate("to=>C[to].region_ids[1]",to)
        await pg.evaluate("r=>{mapPick.pick(r)}",r);await pg.wait_for_timeout(400)
        ok(await pg.evaluate("(a)=>state.players[state.active].city===a[0]&&state.prevention===a[1]&&!$('choiceDialog').open&&!document.querySelector('#board polygon.pickable')",[to,r]),'map click places nurse token when actions end')
    else: ok(False,'no nurse test city found')
    # v0.9.21 checks
    ok(await pg.evaluate("!document.querySelector('#cubeBlackFx feConvolveMatrix')&&!document.querySelector('#cubeBlackFx feMorphology')&&!document.querySelector('#cubeBlackGlowFx feConvolveMatrix')&&!document.querySelector('#cubeBlackGlowFx feMorphology')"),'black cubes have no white outline')
    await pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve();resetFx();state.research=['red','blue'];render()")
    ok(await pg.evaluate("let m=[...document.querySelectorAll('#board image.researchMark')];m.length===2&&m.every(x=>x.getAttribute('filter')==='url(#researchFx)')&&Math.abs(+m[0].getAttribute('y')-990)<12"),'research markers on the microscope silhouettes, no background')
    await pg.evaluate("state.research=[];render()")
    ok(await pg.evaluate("parseFloat(getComputedStyle(document.querySelector('#cityList .clRow')||document.body).borderLeftWidth)>=9"),'infected list rows have wide color edge')
    ok(await pg.evaluate("[...document.querySelectorAll('aside select,dialog select')].every(s=>s.hidden||s.offsetParent===null)"),'no visible dropdowns')
    await pg.evaluate("resetFx();mode='';render()")
    btn=await pg.evaluate("!!legal.carriage.length&&legal.carriage.length>1")
    if btn:
        await pg.click('#actionButtons >> text=Carriage / boat');await pg.wait_for_timeout(100)
        to=await pg.evaluate("document.querySelector('.choiceGroup[data-for=target] .chip:last-child').dataset.v")
        n0=await pg.evaluate("state.actions")
        await pg.click('.choiceGroup[data-for=target] .chip:last-child');await pg.wait_for_timeout(400)
        if await pg.evaluate("$('choiceDialog').open"):await pg.click('#choiceOptions button >> nth=0');await pg.wait_for_timeout(400)
        ok(await pg.evaluate("a=>state.players[state.active].city===a[0]&&state.actions===a[1]-1",[to,n0]),'one click on a destination button moves')
    else: ok(True,'carriage destination test skipped (single option)')
    # v0.10.5 additions: random roles, role-based labels, red outline, click a cube to treat, cube icons on buttons
    seen=set()
    for _ in range(6):
        await pg.reload();await pg.wait_for_timeout(200);seen.add(await pg.evaluate("state.players.map(p=>p.role).join()"))
    ok(len(seen)>=3,'roles differ between page loads '+str(len(seen)))
    await pg.evaluate("state=initial('lab',4,['sailor','agronomist']);render()");await pg.click('#begin');await pg.wait_for_timeout(300);await pg.evaluate('resetFx();mode="";render()')
    ok(await pg.evaluate("!/Player \\d/.test(document.body.innerText.replace(/Player (deck|cards)/gi,''))"),'no Player 1/2 labels')
    ok(await pg.evaluate("(()=>{let d=document.createElement('div');d.style.color=PAWN[state.players[shownActive()].role];document.body.appendChild(d);let ok=getComputedStyle(d).color===getComputedStyle(document.getElementById('turnBox')).borderTopColor;d.remove();return ok})()&&!!document.querySelector('#turnBox #actionArea')&&!!document.querySelector('#turnBox .hand.active')"),'active player outlined in their pawn color')
    await pg.evaluate("let q=state.players[state.active],a=state.cubes[q.city].red;state.cubes[q.city].red=2;state.supply.red-=2-a;recompute();render()");await pg.wait_for_timeout(200)
    n=await pg.evaluate("document.querySelectorAll('#pieces image.treatable').length");ok(n>=1,'cubes in your city are clickable')
    await pg.evaluate("document.querySelector('#pieces image.cube-red.treatable').dispatchEvent(new MouseEvent('click',{bubbles:true}))");await pg.wait_for_timeout(500)
    ok(await pg.evaluate("state.cubes[state.players[state.active].city].red===1&&state.actions===3"),'clicking a cube on the map treats it')
    await pg.evaluate("mode='treat';render()");await pg.wait_for_timeout(200)
    ok(await pg.evaluate("document.querySelectorAll('.choiceGroup[data-for=disease] .chip img, .choiceGroup[data-for=disease] .chip i').length>=1&&!/red|blue|yellow|black/.test(document.querySelector('.choiceGroup[data-for=disease]').innerText)"),'disease buttons show cubes, not color names')
    await pg.evaluate("setSound(false)");ok(await pg.evaluate("!sndPrefs.on"),'mute again')
    r=await pg.evaluate("""(async()=>{ask=async()=>true;startGameLocal('rw1',4,['sailor','agronomist','politician']);
     let step=cmd=>{let ch=[];for(;;){try{let r={...cmd,choices:ch};state=transact(state,r);commands.push(r);return}catch(e){if(!e.needChoice)throw e;ch.push(e.needChoice.options[0])}}};
     step({type:'start',cities:state.players.map(p=>p.hand.find(k=>C[k])||'c22'),first:0});
     let g=0;while(state.turn<7&&state.status==='playing'&&g++<400){let full=fullHands(state),p=state.players[state.active];
      if(full.length&&state.phase!=='epidemic'){let q=state.players[full[0]];step({type:'discard',seat:full[0],card:q.hand.find(k=>C[k])||q.hand[0]})}
      else if(state.phase==='actions'){if(state.actions>0&&g%2){let o=ADJ[p.city];step({type:'carriage',to:o[g%o.length]})}else step({type:'draw'})}
      else if(state.phase==='epidemic')step({type:'epidemic'});else step({type:'infect'})}
     let full=JSON.stringify(state);await rewindToLine(state.log.findIndex(l=>/^Turn 4/.test(l)));
     let a=[state.turn,state.actions,state.phase];undoRewind();return [a,JSON.stringify(state)===full]})()""")
    ok(r[0]==[4,4,'actions'],'going back in time returns to the start of that turn');ok(r[1],'undo going back restores the later game exactly')
    ok(await pg.evaluate("(()=>{drawRoleFields();let b=document.querySelectorAll('#challengeBox input[type=checkbox]');return b.length===5})()"),'new-game dialog lists the challenges')
    await pg.evaluate("ask=async()=>true;chLocal.influx=true;chLocal.hist=['red'];wiz.path='local';wiz.step='diff';drawWizard();$('newGame').click()");await pg.wait_for_timeout(600)
    ok(await pg.evaluate("state.challenges.influx&&state.challenges.hist.join()==='red'&&state.waterSupply===6"),'a new game starts with the chosen challenges')
    await pg.evaluate("chLocal.influx=false;chLocal.hist=[];wiz.path='local';wiz.step='diff';drawWizard();$('newGame').click()");await pg.wait_for_timeout(400)
    # touch screens: first tap on a reachable city arms it, second tap moves there
    tp=await b.new_page(viewport={'width':1440,'height':900});await tp.goto(F.replace('?layout=sidebar&scale=0','?scale=0'));await tp.evaluate("window.__touch=true;state=initial(7,4,['politician','agronomist']);render()");await tp.wait_for_timeout(400);await tp.click('#begin');await tp.wait_for_timeout(4500);await tp.evaluate('resetFx()');await tp.wait_for_timeout(300)
    pos=lambda:tp.evaluate("(()=>{let d=document.querySelector('circle.reachDot');if(!d)return null;let r=d.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")
    q=await pos()
    if q:
      c0=await tp.evaluate("state.players[state.active].city");await tp.mouse.click(q[0],q[1]);await tp.wait_for_timeout(400)
      ok(await tp.evaluate("state.players[state.active].city")==c0,'touch: first tap only previews the move')
      q=await pos();await tp.mouse.click(q[0],q[1]);await tp.wait_for_timeout(700)
      if await tp.evaluate("document.getElementById('choiceDialog').open&&/will be discarded/.test(document.getElementById('choiceTitle').textContent)"):
        await tp.evaluate("document.querySelector('#choiceOptions button').click()");await tp.wait_for_timeout(700)
      ok(await tp.evaluate("state.players[state.active].city")!=c0,'touch: second tap completes the move')
    else:ok(False,'touch: reachable city found')
    # Government Mobilization: Play Event button stays on screen and plays
    await tp.set_viewport_size({'width':1366,'height':600})
    await tp.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close());busy=false;chooseQueue=Promise.resolve()")
    await tp.evaluate("""(()=>{state.phase='actions';let G='government_mobilization',P=state.players[state.active];let arrs=[state.playerDeck,...state.players.map(x=>x.hand),state.playerDiscard].filter(Boolean);let a=arrs.find(x=>x.includes(G));if(a){let i=a.indexOf(G);a[i]=P.hand[0];P.hand[0]=G}render();openEvent(state.active,G)})()""");await tp.wait_for_timeout(800)
    bb=await tp.evaluate("(()=>{let r=document.getElementById('eventConfirm').getBoundingClientRect();return [r.top,r.bottom,innerHeight]})()")
    ok(bb[1]<=bb[2] and bb[0]>0,'Government Mobilization: Play Event button is on screen (short window)')
    await tp.click('#eventConfirm');await tp.wait_for_timeout(1200)
    ok(not await tp.evaluate("state.players[state.active].hand.includes('government_mobilization')"),'Government Mobilization can be played')
    await b.close()
asyncio.run(main())
for c,m in res:print(('PASS ' if c else 'FAIL ')+m)
print('errors:',errs[:10]);print(sum(c for c,_ in res),'/',len(res),'browser checks passed')
