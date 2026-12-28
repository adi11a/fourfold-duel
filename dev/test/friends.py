import os; os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs("out",exist_ok=True)
import asyncio,subprocess,time
from playwright.async_api import async_playwright
sv=subprocess.Popen(['node','-e',"require('peer').PeerServer({port:9123,host:'127.0.0.1',path:'/'})"]); w=subprocess.Popen(['python3','-m','http.server','8099','--bind','127.0.0.1','-d','../..'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(2)
S='()=>JSON.stringify(dungeon.state())'
async def main():
  async with async_playwright() as p:
    arg=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-features=WebRtcHideLocalIpsWithMdns']
    b=await p.chromium.launch(args=arg)
    async def pg(n):
      c=await b.new_context(viewport={'width':320,'height':220}); await c.add_init_script("window.P2P_TEST={host:'127.0.0.1',port:9123,path:'/',secure:false,config:{iceServers:[]}}"); q=await c.new_page(); q.on('pageerror',lambda e:print('ERR',n,str(e)[:300])); await q.goto('http://127.0.0.1:8099/#ROOMX'); await q.wait_for_function('document.body.dataset.ready'); await q.evaluate("window.AudioContext=undefined;window.webkitAudioContext=undefined;window.__stop=1;setInterval(()=>duel.step(.04,performance.now()/1000),40)"); await q.evaluate(f"document.getElementById('nick').value='{n}'"); return q
    P=[]
    for n in ('Ann','Bek','Cem'): q=await pg(n); await q.evaluate("document.getElementById('delve').click()"); P.append(q); await q.wait_for_timeout(1800)
    await P[0].wait_for_timeout(2500)
    for n,q in zip('ABC',P): print(n,await q.evaluate(S))
    print('one dungeon for all',len({await q.evaluate('dungeon.run.seed') for q in P})==1)
    for i,q in enumerate(P): await q.evaluate("k=>{const r=dungeon.run.rooms.find(r=>r.kind==='fight');duel.me.pos.copy(r.at(-3.6,k))}",i-1)
    await P[0].wait_for_timeout(2500)
    for n,q in zip('ABC',P): print(n,'monsters',await q.evaluate("dungeon.beasts.map(m=>m.id+':'+m.type+':'+Math.round(m.hp)).join(' ')"))
    await asyncio.gather(*[q.evaluate("document.getElementById('diff').value='1';duel.setAuto(true)") for q in P]); t=time.time()
    try: await P[0].wait_for_function("dungeon.run.rooms.find(r=>r.kind==='fight').state===2",timeout=90000); print('room cleared together in',round(time.time()-t),'s')
    except Exception: print('not cleared')
    await P[1].wait_for_timeout(1200)
    for n,q in zip('ABC',P): print(n,await q.evaluate(S),'gate',await q.evaluate("dungeon.run.rooms.find(r=>r.kind==='fight').doors.find(d=>d.kind==='gate').open"))
    for q in P: await q.evaluate("duel.setAuto(false)")
    T="g=>{const r=dungeon.run.rooms.find(r=>r.kind==='shrine'&&r.god===g);window.__r=r;duel.me.dead=false;duel.me.hp=100;duel.me.pos.copy(r.entry)}"
    await P[2].evaluate(T,0); await P[2].wait_for_timeout(400); await P[2].evaluate("const o=__r.hoard;duel.me.pos.set(o.x-__r.f[0]*1.6,0,o.z-__r.f[1]*1.6);dispatchEvent(new KeyboardEvent('keydown',{code:'KeyX'}))"); await P[2].wait_for_timeout(2600); await P[2].evaluate("dispatchEvent(new KeyboardEvent('keyup',{code:'KeyX'}))")
    print('guest Cem robbed Vulcan; fate seen by all:',[await q.evaluate('dungeon.fate') for q in P],'chests',[await q.evaluate("dungeon.things.filter(o=>o.hoard).length") for q in P] if 0 else '')
    await P[1].evaluate(T,2); await P[1].wait_for_timeout(400); await P[1].evaluate("const o=__r.altar;duel.me.pos.set(o.x-__r.f[0]*1.6,0,o.z-__r.f[1]*1.6);dispatchEvent(new KeyboardEvent('keydown',{code:'KeyX'}))"); await P[1].wait_for_timeout(2600); await P[1].evaluate("dispatchEvent(new KeyboardEvent('keyup',{code:'KeyX'}))")
    print('guest Bek helped Neptune:',[await q.evaluate('dungeon.fate') for q in P],'laurels',[await q.evaluate('dungeon.laurels') for q in P])
    late=await pg('Dora'); await late.evaluate("document.getElementById('delve').click()"); await late.wait_for_timeout(3500); print('late joiner Dora sees fate',await late.evaluate('dungeon.fate'),await late.evaluate(S)); await late.close()
    print('leader state bytes',await P[0].evaluate("(()=>{let n=0;const o=JSON.stringify;return window.claude.use('room').then(r=>o(r.peers().find(p=>p.sameTab).presence).length)})()"))
    await P[0].close(); await P[1].wait_for_timeout(9000); print('leader closed the browser:')
    for n,q in zip('BC',P[1:]): print(n,await q.evaluate(S))
    await b.close()
try: asyncio.run(main())
finally: sv.kill(); w.kill()
