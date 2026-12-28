import os; os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs("out",exist_ok=True)
import asyncio
from playwright.async_api import async_playwright
J='''(pairs)=>{const D=duel,out=[];let t=1;const st=n=>{for(let i=0;i<n;i++)D.step(.016,t+=.016)};document.getElementById('train')?.click?.();
 for(const [k1,k2,dt] of pairs){D.shots.length=0;D.zones.length=0;D.me.cls;const me=D.me,b=D.bot;for(const a of [me,b]){a.hp=100;a.ar=a.maxAr;a.mana=100;a.cd=0;a.dead=false;a.stun=0;a.burnT=0;a.block=false;a.vel.set(0,0,0);a.kb.set(0,0,0)}
 me.pos.set(0,0,14);b.pos.set(0,0,2);b.cd=99;const w=[...document.querySelectorAll('.num')].length;const dir=(x,y)=>y.eye.sub(x.eye).normalize();me.yaw=0;b.yaw=Math.PI;me.cd=0;b.cd=0;
 const seen=new Set();D.cast(me,k1,dir(me,b));if(dt)st(dt);b.pos.set(0,0,2);b.cd=0;b.mana=100;D.cast(b,k2,dir(b,me));b.cd=99;let own=[];
 for(let i=0;i<70;i++){st(1);b.cd=99;b.pos.set(0,0,2);me.pos.set(0,0,14);document.querySelectorAll('.num').forEach(n=>{if(!/^[0-9]+$/.test(n.textContent))seen.add(n.textContent)})}
 out.push(k1+' vs '+k2+': '+[...seen].join(',')+' | me -'+Math.round(100+me.maxAr-me.hp-me.ar)+' foe -'+Math.round(100+b.maxAr-b.hp-b.ar)+' zones '+D.zones.map(z=>z.kind+z.r).join(','))}return out.join('\\n')}'''
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    async def r(route):
      f=route.request.url.split('?')[0].split('/')[-1] or 'index.html'; await route.fulfill(path='../../'+(f if f!='index.html' else 'dev/index.src.html'),content_type='text/javascript' if f.endswith('js') else 'font/woff2' if f.endswith('2') else 'text/html')
    c=await b.new_context(viewport={'width':1100,'height':700}); await c.route('**/*',r); q=await c.new_page(); q.on('pageerror',lambda e:print('ERR',str(e)[:500])); await q.goto('http://x.test/'); await q.wait_for_timeout(1500); await q.evaluate('window.__stop=1;window.AudioContext=undefined')
    pass
    print(await q.evaluate("[...document.querySelectorAll('button')].map(b=>b.id+':'+b.textContent).join(' | ')"))
    await q.evaluate("[...document.querySelectorAll('button')].find(b=>/Train/.test(b.textContent)).click()"); await q.evaluate("for(let i=0;i<150;i++)duel.step(.016,i*.016)")
    print(await q.evaluate(J,[['F','W',0],['A','F',4],['A','R',4],['R','F',0],['R','W',0],['F','F',0],['FF','b9',0],['FF','F',0],['AF','R',0],['AW','F',0],['AR','AR',0],['W','W',0],['A','FF',8],['A','b9',4],['FR','W',0],['s0','F',0],['b9F','W',0]]))
    # dungeon: friend = second actor made ally
    await b.close()
asyncio.run(main())
