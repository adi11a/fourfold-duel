import os; os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs("out",exist_ok=True)
# class balance: the game's own bot plays both sides, no drawing.  python3 cls.py seconds
import asyncio,sys
from playwright.async_api import async_playwright
JS='''([a,b,n,lvl])=>{const D=duel,$=i=>document.getElementById(i);$('diff').value=lvl;$('bcls').value=b;const r=[0,0,0,0,0,0];D.setAuto(true);Object.defineProperty(D.bot,'build',{configurable:true,get:()=>D.me.build,set(){}});let t=1;
 $('leave').click();$('c-'+a).click();$('solo').click();
 let w0=0,l0=0,T=0,hitT=0;for(let i=0;i<n*1500&&r[0]+r[1]<n;i++){D.step(.02,t+=.02);if(D.phase==='play')T+=.02;
  if(D.bot.deaths!==w0||D.me.deaths!==l0){if(D.bot.deaths>w0){r[0]++;if(D.bot.fell)r[3]++}if(D.me.deaths>l0){r[1]++;if(D.me.fell)r[3]++}w0=D.bot.deaths;l0=D.me.deaths;r[2]+=T;T=0;D.phaseT=9}
  if(D.phase==='match'){$('again').click();w0=l0=0;T=0}
  if(T>120){r[4]++;D.me.hurt(999);}
 }return r}'''
async def main():
  n=int((sys.argv+['20'])[1]);pairs=[('mage','sword'),('mage','bow'),('sword','bow')]
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    async def job(ps):
      c=await b.new_context(viewport={'width':300,'height':200})
      async def r(route):
        u=route.request.url; f=u.split('/')[-1] or 'index.html'
        await route.fulfill(path='../../'+(f if f!='index.html' else 'dev/index.src.html'),content_type='text/javascript' if f.endswith('js') else 'font/woff2' if f.endswith('2') else 'text/html')
      await c.route('**/*',r); q=await c.new_page(); q.on('pageerror',lambda e:print('ERR',e)); await q.goto('http://x.test/'); await q.wait_for_function('document.body.dataset.ready'); await q.evaluate('window.__stop=1;window.AudioContext=undefined;window.webkitAudioContext=undefined')
      for lvl in ('1','2'):
       for a,z in ps:
        x=await q.evaluate(JS,[a,z,n,lvl]); y=await q.evaluate(JS,[z,a,n,lvl]); x=[x[0]+y[1],x[1]+y[0]]+[x[i]+y[i] for i in (2,3,4)]; m=max(1,x[0]+x[1]); print(f'lvl{lvl} {a:5} vs {z:5} {100*x[0]/m:5.1f}%  round {x[2]/m:5.1f}s  ringout {100*x[3]/m:4.1f}%  timeouts {x[4]}',flush=True)
    await asyncio.gather(job(pairs[:1]+pairs[2:]),job(pairs[1:2])); await b.close()
asyncio.run(main())
