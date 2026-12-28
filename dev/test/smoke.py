import os; os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs("out",exist_ok=True)
# Fast check that every mode starts, runs and closes without an error, with a picture of each and the drawing cost.
import asyncio
from playwright.async_api import async_playwright
RUN='let t=window.__t||1;for(let i=0;i<%d;i++)duel.step(.016,t+=.016);window.__t=t;duel.render()'
async def main():
  bad=[]
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    async def r(route):
      f=route.request.url.split('?')[0].split('/')[-1] or 'index.html'; await route.fulfill(path='../../'+(f if f!='index.html' else 'dev/index.src.html'),content_type='text/javascript' if f.endswith('js') else 'font/woff2' if f.endswith('2') else 'text/html')
    c=await b.new_context(viewport={'width':900,'height':540}); await c.route('**/*',r); q=await c.new_page(); q.on('pageerror',lambda e:bad.append(str(e)[:400])); await q.goto('http://x.test/?island'); await q.wait_for_function('document.body.dataset.ready'); await q.evaluate('window.__stop=1;window.AudioContext=undefined')
    for mode in ('solo','delve','isle'):
      await q.evaluate("id=>document.getElementById(id).click()",mode); await q.evaluate(RUN%200)
      await q.evaluate("dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))"); await q.evaluate(RUN%60); await q.evaluate("dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));duel.me.cd=0;duel.me.mana=100;duel.cast(duel.me,'FF',duel.me.eye.clone().set(0,.2,-1).normalize())"); await q.evaluate(RUN%40)
      print(mode,await q.evaluate("({pos:duel.me.pos.toArray().map(v=>+v.toFixed(1)),calls:engine.ren.info.render.calls,triangles:engine.ren.info.render.triangles})")); await q.screenshot(path=f'out/{mode}.png')
      await q.evaluate("document.getElementById('leave').click()"); await q.wait_for_timeout(300)
    await b.close()
  print('ERRORS' if bad else 'OK',*bad,sep='\n  ')
asyncio.run(main())
