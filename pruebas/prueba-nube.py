import asyncio, os, sys
AQUI = os.path.dirname(os.path.abspath(__file__)); RAIZ = os.path.dirname(AQUI)
from playwright.async_api import async_playwright
NM = os.path.join(RAIZ, 'node_modules') + '/'
MAP = {'exceljs.min.js': NM + 'exceljs/dist/exceljs.min.js', 'xlsx.full.min.js': NM + 'xlsx/dist/xlsx.full.min.js', 'supabase.js': os.path.join(AQUI, 'mock-supabase.js')}
async def route(r):
    n = r.request.url.split('/')[-1]
    if n in MAP: await r.fulfill(body=open(MAP[n], 'rb').read(), content_type='application/javascript')
    else: await r.abort()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        errs = []
        pg = await b.new_page(viewport={'width': 1280, 'height': 900})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.route('https://cdn.jsdelivr.net/**', route); await pg.route('https://fonts.**', lambda r: r.abort())
        await pg.goto('file://' + os.path.join(RAIZ, 'index.html')); await pg.wait_for_timeout(800)
        await pg.screenshot(path='/tmp/c1_portada.png')
        await pg.screenshot(path='/tmp/c1_portada_full.png', full_page=True)
        # registro
        await pg.click('.pt-nav [data-pt=registro]'); await pg.wait_for_timeout(200)
        await pg.fill('#ptE', 'jefe@hospital.pe'); await pg.fill('#ptP', 'secreto1'); await pg.click('#ptF button'); await pg.wait_for_timeout(300)
        print('tras registro:', (await pg.inner_text('#pt-auth'))[:160].replace('\n', ' | '))
        await pg.click('#pt-auth [data-pt=ingreso]'); await pg.wait_for_timeout(200)
        await pg.fill('#ptE', 'jefe@hospital.pe'); await pg.fill('#ptP', 'secreto1'); await pg.click('#ptF button'); await pg.wait_for_timeout(600)
        print('dialogo:', (await pg.inner_text('#dlgIn'))[:80].replace('\n', ' | '))
        await pg.fill('#niN', 'Hospital Prueba · Residentado'); await pg.click('#niOk'); await pg.wait_for_timeout(600)
        print('dialogo2:', (await pg.inner_text('#dlgIn'))[:80].replace('\n', ' | '))
        await pg.check('[name=npO][value=ejemplo]'); await pg.click('#npOk'); await pg.wait_for_timeout(800)
        print('cuenta:', (await pg.inner_text('#cuenta')).replace('\n', ' | '), '| estado:', await pg.inner_text('#save'))
        print('kpis:', (await pg.inner_text('#kpis')).replace('\n', ' '))
        # edición → guardado
        await pg.click('#bGen'); await pg.click('#gOk'); await pg.wait_for_timeout(2200)
        v = await pg.evaluate('__mock.db.rh_proyectos.map(p=>[p.nombre,p.version,(p.datos.cursos||[]).length])')
        print('proyectos en nube:', v, '| estado:', await pg.inner_text('#save'))
        await pg.screenshot(path='/tmp/c2_app.png')
        # equipo
        await pg.click('#cuEq'); await pg.wait_for_timeout(300)
        await pg.fill('#eqE', 'coord@hospital.pe'); await pg.click('#eqOk'); await pg.wait_for_timeout(400)
        print('equipo:', (await pg.inner_text('#dlgIn'))[:200].replace('\n', ' | '))
        await pg.screenshot(path='/tmp/c3_equipo.png')
        await pg.click('#dlgIn [data-x]')
        # periodos: nuevo vacío
        await pg.click('#cuPer'); await pg.wait_for_timeout(300); await pg.click('#peNew'); await pg.fill('#npN', 'Periodo 2026-1'); await pg.click('#npOk'); await pg.wait_for_timeout(700)
        print('tablero vacío:', (await pg.inner_text('#main'))[:60].replace('\n', ' '))
        await pg.screenshot(path='/tmp/c4_vacio.png')
        # vencer licencia → solo lectura
        await pg.evaluate("__mock.db.rh_instituciones[0].vence='2020-01-01'")
        await pg.click('#cuOut'); await pg.wait_for_timeout(500)
        await pg.fill('#ptE', 'jefe@hospital.pe'); await pg.fill('#ptP', 'secreto1'); await pg.click('#ptF button'); await pg.wait_for_timeout(900)
        print('aviso:', await pg.inner_text('#aviso'))
        await pg.click('[data-t=ajustes]'); await pg.wait_for_timeout(200)
        await pg.click('#aClr'); await pg.wait_for_timeout(200)
        if await pg.is_visible('#cOk'): await pg.click('#cOk')
        await pg.wait_for_timeout(300); print('toast lectura:', await pg.inner_text('#toast'))
        await pg.screenshot(path='/tmp/c5_vencido.png')
        # dueño
        await pg.click('#cuOut'); await pg.wait_for_timeout(400)
        await pg.evaluate("__mock.users.zz={id:'zz',email:'dueno@x.com',password:'dueno123'}")
        await pg.fill('#ptE', 'dueno@x.com'); await pg.fill('#ptP', 'dueno123'); await pg.click('#ptF button'); await pg.wait_for_timeout(700)
        if await pg.is_visible('#niN'):
            await pg.fill('#niN', 'Mi propia sede'); await pg.click('#niOk'); await pg.wait_for_timeout(500)
            if await pg.is_visible('#npOk'): await pg.click('#npOk'); await pg.wait_for_timeout(500)
        await pg.click('#cuSu'); await pg.wait_for_timeout(400)
        await pg.screenshot(path='/tmp/c6_dueno.png')
        await pg.click('#dlgIn [data-mas="1"][data-d="365"]'); await pg.click('#dlgIn [data-g="1"]'); await pg.wait_for_timeout(300)
        print('licencia:', await pg.evaluate("JSON.stringify(__mock.db.rh_instituciones.map(i=>[i.nombre,i.plan,i.vence]))"))
        # demo
        await pg.click('#dlgIn [data-x]'); await pg.click('#cuOut'); await pg.wait_for_timeout(400); await pg.click('.pt-nav [data-pt=demo]'); await pg.wait_for_timeout(300)
        print('demo cuenta:', (await pg.inner_text('#cuenta')).replace('\n', ' '), '| kpis', (await pg.inner_text('#kpis')).split('\n')[0])
        pm = await b.new_page(viewport={'width': 390, 'height': 844}); await pm.route('https://cdn.jsdelivr.net/**', route); await pm.route('https://fonts.**', lambda r: r.abort())
        await pm.goto('file://' + os.path.join(RAIZ, 'index.html')); await pm.wait_for_timeout(600); await pm.screenshot(path='/tmp/c7_movil.png', full_page=True)
        print('ERR', errs); await b.close()
asyncio.run(main())
