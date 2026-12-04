import json
h=open('src/app.html').read()
seed=open('datos/cursos.json').read().replace('<','\\u003c')
h=h.replace('/*SEED*/',seed).replace('/*CORE*/',open('src/core.js').read()).replace('/*NUBE*/',open('src/nube.js').read()).replace('/*APP*/',open('src/app.js').read())
open('index.html','w').write(h)
print(len(h))
