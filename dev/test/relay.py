import os; os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs("out",exist_ok=True)
import asyncio,subprocess,time,sys
from playwright.async_api import async_playwright
sv=subprocess.Popen(['node','-e',"require('peer').PeerServer({port:9123,host:'127.0.0.1',path:'/'})"]); br=subprocess.Popen(['node','broker.js','9124']); br2=subprocess.Popen(['node','broker.js','9125']); web=subprocess.Popen(['python3','-m','http.server','8098','--bind','127.0.0.1','-d','../..'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(2)
S="()=>[duel.live,duel.foe.kind,duel.phase,Math.round(duel.me.hp),Math.round(duel.foe.hp),p2p.via,p2p.status]"
STEP="window.__stop=1;setInterval(()=>duel.step(.03,performance.now()/1000),30)"
async def main():
  async with async_playwright() as p:
    arg=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
    b=await p.chromium.launch(args=arg)
    async def pg(code,name,ice="{iceServers:[],iceTransportPolicy:'relay'}"):
      c=await b.new_context(viewport={'width':400,'height':300}); await c.add_init_script("window.P2P_TEST={host:'127.0.0.1',port:9123,path:'/',secure:false,config:"+ice+"};window.P2P_RELAY=['ws://127.0.0.1:9124','ws://127.0.0.1:9125']"); q=await c.new_page()
      q.on('pageerror',lambda e:print('ERR',name,e)); await q.goto('http://127.0.0.1:8098/'); await q.wait_for_function('document.body.dataset.ready'); await q.evaluate(STEP)
      if code: await q.fill('#code',code)
      await q.fill('#nick',name); return q
    a=await pg(None,'Adilla'); code=await a.input_value('#code'); await a.click('#online'); await a.wait_for_timeout(1500)
    f=await pg(code,'Friend'); await f.click('#online'); t=time.time()
    await a.wait_for_function('duel.live',timeout=30000); await f.wait_for_function('duel.live',timeout=30000); print('paired via relay in',round(time.time()-t,1),await a.evaluate(S),await f.evaluate(S),await a.evaluate('duel.foe.name'))
    await a.evaluate("setInterval(()=>{duel.me.mana=100;if(duel.foe.kind==='net')duel.cast(duel.me,'AF',duel.foe.eye.sub(duel.me.eye).normalize())},50)"); await a.wait_for_function("duel.me.deaths+duel.foe.deaths>0",timeout=90000); await a.wait_for_timeout(1000); print('hits land',await a.evaluate(S),await f.evaluate(S),'score',await a.evaluate('duel.foe.deaths'),await f.evaluate('duel.me.deaths'))
    t=time.time(); await f.reload(); await f.wait_for_function('document.body.dataset.ready'); await f.evaluate(STEP); await f.fill('#code',code); await f.click('#online'); await f.wait_for_function('duel.live',timeout=40000); print('guest reload back',round(time.time()-t,1))
    br.kill(); t=time.time(); await a.wait_for_timeout(2500); await a.wait_for_function('duel.live',timeout=60000); await f.wait_for_function('duel.live',timeout=60000); print('first relay dies, live again after',round(time.time()-t,1))
    t=time.time(); await a.reload(); await a.wait_for_function('document.body.dataset.ready'); await a.evaluate(STEP); await a.fill('#code',code); await a.click('#online'); await a.wait_for_function('duel.live',timeout=60000); await f.wait_for_function('duel.live',timeout=60000); print('host reload back',round(time.time()-t,1))
    await f.evaluate("document.getElementById('leave').click()"); t=time.time(); await a.wait_for_function("duel.foe.kind==='bot'",timeout=15000); print('leave seen',round(time.time()-t,1)); await a.evaluate("document.getElementById('leave').click()"); await a.wait_for_timeout(800)
    P=[a,f,await pg(code,'Third'),await pg(code,'Fourth')]
    for q in P: await q.evaluate("document.getElementById('delve').click()"); await q.wait_for_timeout(700)
    await a.wait_for_timeout(16000); 
    for q in P: print('dungeon mates',await q.evaluate('[dungeon.party.size,p2p.via,p2p.status,dungeon.leads()]'))
    await P[2].evaluate("dungeon.leads()"); await a.wait_for_timeout(6000)
    await b.close()
try: asyncio.run(main())
finally:
  for x in (sv,br,br2,web): x.kill()
