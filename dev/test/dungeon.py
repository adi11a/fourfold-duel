import os; os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs("out",exist_ok=True)
import asyncio,sys
from playwright.async_api import async_playwright
PLAY='''([choices,end])=>{const D=duel,G=dungeon,out=[];let t=G.__t||1;const step=n=>{for(let i=0;i<n;i++)D.step(.02,t+=.02);G.__t=t};const K=(c,d)=>dispatchEvent(new KeyboardEvent(d?'keydown':'keyup',{code:c}));const tap=()=>{K('KeyX',1);step(1);K('KeyX',0)};const hold=n=>{K('KeyX',1);step(n);K('KeyX',0)};
 step(20);const R=G.run,D3=(a,b)=>a.eye.sub(b.eye).normalize();
 const heal=()=>{D.me.hp=100;D.me.ar=60;D.me.mana=100;D.me.cd=0;if(D.me.dead){D.me.dead=false}};
 const kill=(r,max=5000)=>{let n=0;while(r.state<2&&n++<max){heal();const m=G.beasts.find(m=>!m.dead&&!m.friend&&m.act!=='rise'&&m.act!=='kneel');if(G.beasts.some(m=>m.act==='kneel'&&!m.dead))return n;if(m)D.cast(D.me,'R',m.eye.sub(D.me.eye).normalize());step(4)}if(r.state<2){const ob=D.obst.filter(o=>{const m=G.beasts.find(m=>!m.dead&&!m.friend);if(!m)return 0;const dx=m.pos.x-D.me.pos.x,dz=m.pos.z-D.me.pos.z,L=dx*dx+dz*dz,u=Math.max(0,Math.min(1,((o.x-D.me.pos.x)*dx+(o.z-D.me.pos.z)*dz)/L));return Math.hypot(D.me.pos.x+dx*u-o.x,D.me.pos.z+dz*u-o.z)<(o.r||1)+.3});D.setAuto(true);let k=0;while(r.state<2&&k++<4000){heal();step(1)}D.setAuto(false);out.push('?? stationary thrower blocked by '+ob.length+' pillar(s); moving player finished: '+(r.state===2)+' in '+(k*.02).toFixed(0)+'s')}return n};
 for(const c of choices){const g=+c[0],v=c[1];for(const r of R.rooms.filter(r=>r.god===g&&!['shrine','secret'].includes(r.kind))){D.me.pos.copy(r.entry);step(15);
   if(r.kind==='fight'){D.me.pos.copy(r.at(-3.4,0));step(5);kill(r)}
   if(r.kind==='statues')for(const e of r.order){const s=r.statues.find(s=>s.el===e);D.me.pos.set(s.x+(r.cx-s.x)*.45,0,s.z+(r.cz-s.z)*.45);step(3);heal();D.cast(D.me,e,D.me.eye.clone().set(s.x,1.4,s.z).sub(D.me.eye).normalize());step(60)}
   if(r.kind==='light')r.answer.concat(0).forEach((a,i)=>{let n=0;if(i<4)while(+r.pz[i]!==a&&n++<9){const o=r.mirrorO[i];D.me.pos.set(o.x+1.3,0,o.z);step(1);tap()}});
   if(/bridge|blades|furnace/.test(r.kind)){D.me.pos.copy(r.at(4.3,0));step(10)}
   step(120);heal();if(r.state!==2)out.push('!! '+r.kind+' not solved, me '+D.me.pos.toArray().map(v=>v.toFixed(1))+' room '+r.cx+','+r.cz+' '+G.beasts.filter(m=>!m.dead).map(m=>[m.type,m.act,Math.round(m.hp),Math.round(m.armor),m.pos.toArray().map(v=>v.toFixed(1)),'room'+m.room,'at'+m.at.toFixed(1)].join(' ')).join(' | '))}
  const s=R.rooms.find(r=>r.kind==='shrine'&&r.god===g);D.me.pos.copy(s.entry);step(5);const o=v==='h'?s.altar:s.hoard;D.me.pos.set(o.x-s.f[0]*1.6,0,o.z-s.f[1]*1.6);step(2);const p=G.state().prompt;hold(90);step(30);
  const x=s.exit;let back='no exit';if(x){D.me.pos.set(x.x,0,x.z+.5);step(2);tap();step(3);back=G.state().room}
  out.push(G.GODS[g].n+' ['+p+'] fate '+G.fate+' laurels '+G.laurels+' chests in shrine '+G.things.filter(o=>o.chest&&o.room===s.id).length+' back in '+back)}
 if(end==='flee'){D.me.pos.set(0,0,.5);step(3);out.push(G.state().prompt);hold(110);step(5);out.push('over '+G.over);return out.join('\\n')}
 const b=R.rooms.find(r=>r.kind==='boss');D.me.pos.copy(b.entry);step(5);D.me.pos.copy(b.at(-5,0));step(60);const m=G.beasts.find(m=>m.type==='minotaur');out.push('minotaur hp '+Math.round(m.max)+' might '+m.might+' friends '+G.beasts.filter(m=>m.friend).map(m=>m.type).join(','));
 const h0=m.hp;if(G.fate[3]==='1'){D.me.pos.copy(b.at(-6,5));for(let i=0;i<400;i++){heal();step(1)}out.push('friends alone dealt '+Math.round(h0-m.hp)+' in 8 s')}
 kill(b);const kn=G.beasts.find(m=>m.act==='kneel');if(kn){step(20);D.me.pos.set(kn.pos.x+2,0,kn.pos.z);step(2);out.push('kneels: '+G.state().prompt+' | '+G.state().tablet);if(end==='spare')hold(110);else{step(200);kill(b);let n=0;while(b.state<2&&n++<300){heal();D.cast(D.me,'R',kn.eye.sub(D.me.eye).normalize());step(4)}}}
 step(60);out.push('boss room '+b.state+' boss chests '+G.things.filter(o=>o.boss).length);const x=b.exit;D.me.pos.set(x.x,0,x.z+.6);step(3);out.push(G.state().prompt);tap();step(5);out.push('over '+G.over+' relics '+G.gear.own.join(',')+' endings '+G.gear.ends);return out.join('\\n')}'''
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    async def r(route):
      f=route.request.url.split('?')[0].split('/')[-1] or 'index.html'; await route.fulfill(path='../../'+(f if f!='index.html' else 'dev/index.src.html'),content_type='text/javascript' if f.endswith('js') else 'font/woff2' if f.endswith('2') else 'text/html')
    c=await b.new_context(viewport={'width':1280,'height':760}); await c.route('**/*',r); q=await c.new_page(); q.on('pageerror',lambda e:print('ERR',str(e)[:500])); q.on('console',lambda m:print('C',m.text[:400]) if m.type=='error' else None); await q.goto('http://x.test/'); await q.wait_for_timeout(1500); await q.evaluate('window.__stop=1;window.AudioContext=undefined;window.webkitAudioContext=undefined'); await q.click('#delve'); await q.wait_for_timeout(200)
    print(await q.evaluate('''()=>{const G=dungeon,bad=[];let sec=0,kinds={};for(let s=1;s<=400;s++){const R=G.plan(s*7919);sec+=R.rooms.filter(r=>r.kind==='secret').length;for(const q of R.rooms[0].quads)kinds[q.kind]=(kinds[q.kind]||0)+1;
      for(const r of R.rooms){if(r.kind==='statues'&&(!r.clues.length||r.clues.length>4))bad.push(s+' clues');if(r.kind==='light'&&!r.pz)bad.push(s+' light')}
      const seen=new Set(),st=[[0,0]];while(st.length){const[x,z]=st.pop(),k=x+','+z;if(seen.has(k))continue;const c=R.tile(x,z);if(c===' '||c==='#')continue;seen.add(k);st.push([x+1,z],[x-1,z],[x,z+1],[x,z-1])}for(const r of R.rooms)if(!seen.has(Math.round(r.cx/2)+','+Math.round(r.cz/2)))bad.push(s+' cut off '+r.kind);
      // walkable without pits from the centre to every Way
      const w=new Set(),q=[[0,0]];while(q.length){const[x,z]=q.pop(),k=x+','+z;if(w.has(k))continue;if(R.tile(x,z)!=='.')continue;w.add(k);q.push([x+1,z],[x-1,z],[x,z+1],[x,z-1])}for(const d of R.rooms[0].doors)if(!w.has(Math.round(d.x/2)+','+Math.round(d.z/2)))bad.push(s+' way blocked');for(const p of R.rooms[0].props)if(R.tile(Math.round(p.x/2),Math.round(p.z/2))==='#')bad.push(s+' prop in wall')}
      return '400 cities, hidden chambers per run '+(sec/400).toFixed(2)+', quarters '+JSON.stringify(kinds)+', problems '+bad.length+' '+bad.slice(0,6)}'''))
    async def run(name,ch,end):
      if await q.evaluate("document.getElementById('menu').hidden"): await q.evaluate("document.getElementById('leave').click()"); await q.wait_for_timeout(300)
      await q.evaluate("document.getElementById('delve').click()"); await q.wait_for_timeout(200); print('---',name); print(await q.evaluate(PLAY,[ch,end])); await q.wait_for_timeout(7600)
    await run('straight to the boss',[],'slay'); await run('three helped, spare',['0h','1h','3h'],'spare'); await run('robbed three',['0r','2r','3r'],'slay'); await run('help Neptune, flee',['2h'],'flee')
    # camps
    await q.evaluate("document.getElementById('delve').click()"); await q.wait_for_timeout(200)
    print(await q.evaluate('''()=>{const D=duel,G=dungeon;let t=9e3;const step=n=>{for(let i=0;i<n;i++)D.step(.02,t+=.02)};step(10);const h=G.run.rooms[0];const o=[];for(const q of h.quads){D.me.hp=100;D.me.pos.set(q.x*.6,0,q.z*.6);step(30);o.push(q.kind+': '+G.beasts.filter(m=>!m.dead).map(m=>m.type).join(','));for(const m of G.beasts)m.die();step(160)}const d=h.doors[0];D.me.pos.set(d.x,0,d.z);step(2);o.push(G.state().tablet);G.fate='0200';step(900);o.push('hunters after robbing the Oracle: '+G.beasts.length);return o.join('\\n')}'''))
    await b.close()
asyncio.run(main())
