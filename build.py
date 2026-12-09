"""Build the standalone game: python3 build.py -> index.html (+ versioned copy)."""
import base64,json,io,glob,os,re
from PIL import Image
d=lambda p:open(p,encoding='utf-8').read()
def uri(p,maxw=128):
    im=Image.open(p).convert('RGBA');w,h=im.size
    if max(w,h)>maxw:im=im.resize((round(w*maxw/max(w,h)),round(h*maxw/max(w,h))),Image.LANCZOS)
    b=io.BytesIO();im.save(b,'PNG',optimize=True);return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
norm=lambda s:re.sub(r'_','-',s.lower())
# every PNG in assets/ becomes a built-in graphic at tokens/<name>; a local asset folder still overrides it
def ekey(p):
    rel=norm(os.path.splitext(os.path.relpath(p,'assets').replace(os.sep,'/'))[0])
    return rel if '/' in rel else 'tokens/'+rel
EMBED={ekey(p):uri(p,160 if 'railroad' in p else 128) for p in sorted(glob.glob('assets/**/*.png',recursive=True))}
for p in sorted(glob.glob('assets/sounds/*.mp3')+glob.glob('assets/sounds/*.wav')):
    mime='audio/wav' if p.endswith('.wav') else 'audio/mpeg'
    EMBED[ekey(p)]=f'data:{mime};base64,'+base64.b64encode(open(p,'rb').read()).decode()
T=lambda k:EMBED['tokens/'+k]
TOKENS={'water':T('purification'),'prevention':T('prevention'),'infection':T('infection-rate'),'outbreak':T('outbreak'),'rail':T('railroad')}
board='data:image/jpeg;base64,'+base64.b64encode(open('assets/board.jpeg','rb').read()).decode()
eng=d('src/engine.js').replace("if(typeof module!=='undefined')","if(false)")
mp=d('src/map.js').replace('if(typeof module!=="undefined")','if(false)')
ice='const NET_ICE='+json.dumps(json.loads(d('src/ice.json')))+';'
net=d('src/net.js').replace("if(typeof module!=='undefined')","if(false)")
vid=d('src/video.js')
REPO_FILES=sorted(os.path.relpath(p,'assets').replace(os.sep,'/') for p in glob.glob('assets/**/*',recursive=True) if os.path.isfile(p))
js=mp+'\n'+ice+'\n'+net+'\n'+vid+'\nconst REPO_FILES='+json.dumps(REPO_FILES)+';\nconst TOKENS='+json.dumps(TOKENS)+';\nconst EMBED='+json.dumps(EMBED)+';\n'+eng+'\n'+d('src/ui.js')
import time
def f64(p):return base64.b64encode(open(p,'rb').read()).decode()
fonts_css=(
    "@font-face{font-family:'Literata';font-style:normal;font-weight:400 700;font-display:swap;src:url(data:font/woff2;base64,"+f64('src/vendor/fonts/literata-latin-ext.woff2')+") format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}"
    "@font-face{font-family:'Literata';font-style:normal;font-weight:400 700;font-display:swap;src:url(data:font/woff2;base64,"+f64('src/vendor/fonts/literata-latin.woff2')+") format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}"
    "@font-face{font-family:'Literata';font-style:italic;font-weight:400 700;font-display:swap;src:url(data:font/woff2;base64,"+f64('src/vendor/fonts/literata-latin-italic.woff2')+") format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}"
)
html=d('src/index.html').replace('/*FONTS*/',fonts_css).replace('/*CSS*/',d('src/style.css')).replace('/*BOARD*/',board).replace('/*PEERJS*/',d('src/vendor/peerjs.min.js').replace('</script','<\\/script')).replace('/*JS*/',js.replace('</script','<\\/script'))
ver=re.search(r"UI_VERSION='([\d.]+)'",d('src/ui.js')).group(1)
os.makedirs('versions',exist_ok=True)
out=['index.html','versions/iberia-v'+ver+'.html']
html=html.replace('__BUILD__',time.strftime('%b %d %H:%M',time.gmtime())+' UTC')
for f in out:open(f,'w',encoding='utf-8').write(html)
print(len(html),'bytes ->',', '.join(out),'|',len(EMBED),'built-in graphics and sounds')

# versions/index.html: list of every playable version
vs=sorted(glob.glob('versions/iberia-v*.html'),key=lambda f:[int(x) for x in re.findall(r'\d+',os.path.basename(f))],reverse=True)
items=''.join('<li><a href="%s">%s</a>%s</li>'%(os.path.basename(f),os.path.basename(f)[7:-5],' (current)' if i==0 else '') for i,f in enumerate(vs))
open('versions/index.html','w',encoding='utf-8').write('<!doctype html><meta charset="utf-8"><title>Iberia versions</title><style>body{background:#516b60;font-family:system-ui,sans-serif;color:#2e4339;margin:0;padding:40px}main{max-width:520px;margin:auto;background:#f6e8cd;border:2px solid #c9ab72;border-radius:8px;padding:20px 28px}a{color:#2e4339;font-weight:600}li{margin:8px 0}</style><main><h1>Iberia prototype versions</h1><p><a href="../">Play the current version</a></p><ul>'+items+'</ul></main>')
