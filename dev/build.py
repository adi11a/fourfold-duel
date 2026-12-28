# writes index.html from dev/index.src.html, with fresh addresses for changed files:  python3 dev/build.py
import os,hashlib
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); out='.'; h=open('dev/index.src.html',encoding='utf-8').read()
v=lambda f:f+'?v='+hashlib.sha1(open(out+'/'+f,'rb').read()).hexdigest()[:8] # new address on every change, so nobody plays an old cached copy
def q(a,b):
    global h
    assert h.count(a)==1,(h.count(a),a); h=h.replace(a,b)
q('<label class="f" for="nick">Name','<label class="f" for="code">Room code<input id="code" maxlength="8" autocomplete="off" spellcheck="false"></label>\n    <label class="f" for="nick">Name')
q('#nick,#diff,#bcls{','#code{text-transform:uppercase;font-weight:800;letter-spacing:.12em}\n#code,#nick,#diff,#bcls{')
q('<claude-share hidden><button id="share">Invite a friend</button></claude-share>','<button id="invite" hidden>Copy invite link</button>')
q('<script src="three.min.js"></script>',f'<script src="{v("three.min.js")}"></script>')
q('<script src="game.js"></script>',''.join(f'<script src="{v(f)}"></script>\n' for f in ['peerjs.min.js','p2p.js','game.js']))
for f in ['dungeon_art.js','dungeon.js','island.js']: q(f'<script src="{f}"></script>',f'<script src="{v(f)}"></script>')
import re; h=re.sub(r'<meta name="claude:search"[^>]*>','<meta name="description" content="A free 3D gladiator duel in the browser: sword, bow or magic, for two players online, and a co-op dungeon for up to four.">',h)
open(out+'/index.html','w',encoding='utf-8').write(h); open(out+'/.nojekyll','w').close()
