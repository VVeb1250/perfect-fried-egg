import base64
f=lambda p:open(p).read()
css=''
R={'thai':'U+0E01-0E5B,U+200C-200D,U+25CC','latin':'U+0000-00FF,U+2000-206F'}
for w in (500,800):
    for s,u in R.items():
        b=base64.b64encode(open(f'kanit/package/files/kanit-{s}-{w}-normal.woff2','rb').read()).decode()
        css+=f'@font-face{{font-family:Kanit;font-weight:{w};src:url(data:font/woff2;base64,{b}) format("woff2");unicode-range:{u}}}\n'
h=f('src/page.html')
for k,v in {'/*FONTS*/':'/* Kanit, SIL Open Font License 1.1, (c) The Kanit Project Authors */\n'+css+f('src/kanji.css'),'/*STYLE*/':f('src/style.css'),'/*THREE*/':f('lib/three.iife.js').replace('</script','<\\/script'),'/*CORE*/':f('src/core.js'),'/*VIEW*/':f('src/view.js'),'/*GAME*/':f('src/game.js')}.items():
    assert h.count(k)==1,k; h=h.replace(k,v)
open('index.html','w').write(h); print(len(h))
