"""Cria 5 empresas de demonstração pelo onboarding (com dados de exemplo), confere o vocabulário de cada
segmento e tira capturas de tela em desktop e celular. Uso: python tests/e2e/segmentos.py <sufixo>"""
import sys, asyncio, os, re
from playwright.async_api import async_playwright

BASE = 'http://localhost:3000'
SEG = [  # rótulo no onboarding, e-mail, empresa, textos esperados no menu
    ('Clínicas e consultórios', 'clinica', 'Clínica Sorriso Demo', ['Pacientes', 'Atendimentos']),
    ('Oficinas mecânicas', 'oficina', 'Auto Center Demo', ['Clientes', 'Ordens de serviço']),
    ('Lojas e varejo', 'varejo', 'Loja Estilo Demo', ['Clientes', 'Estoque']),
    ('Distribuidoras e atacado', 'distribuidora', 'Distribuidora Capixaba Demo', ['Clientes', 'Compras']),
    ('Agências e empresas de tecnologia', 'agencia', 'Agência Pixel Demo', ['Clientes', 'Projetos e tarefas']),
]
PAGINAS = ['/inicio', '/cadastros/clientes', '/vendas?tipo=pedido', '/financeiro?tipo=receber', '/crm', '/estoque', '/servicos', '/projetos', '/relatorios', '/configuracoes']
os.makedirs('/tmp/telas', exist_ok=True)

async def main(suf):
    async with async_playwright() as p:
        b = await p.chromium.launch()
        problemas = []
        for rot, seg, nome, esperado in SEG:
            ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
            pg = await ctx.new_page(); erros = []
            pg.on('pageerror', lambda e: erros.append(str(e)[:150]))
            await pg.goto(BASE + '/cadastro')
            await pg.fill('#nome', 'Demo ' + seg.title()); await pg.fill('#email', f'{seg}.{suf}@demo.test'); await pg.fill('#senha', 'Demo12345')
            await pg.check('input[name=aceite]'); await pg.click('button[type=submit]')
            await pg.wait_for_url('**/onboarding', timeout=30000); await pg.wait_for_load_state('networkidle'); await pg.wait_for_timeout(400)
            await pg.locator('input').nth(0).fill(nome)
            await pg.get_by_role('button', name='Continuar').click(); await pg.wait_for_timeout(300)
            await pg.get_by_role('button', name=re.compile('^' + re.escape(rot))).first.click(); await pg.wait_for_timeout(300)
            await pg.get_by_role('button', name='Continuar').click(); await pg.wait_for_timeout(300)
            await pg.get_by_role('button', name='Continuar').click(); await pg.wait_for_timeout(300)
            await pg.get_by_text('Começar com dados de exemplo').click()
            await pg.get_by_role('button', name='Concluir e abrir o sistema').click()
            await pg.wait_for_url('**/inicio**', timeout=60000); await pg.wait_for_load_state('networkidle')
            menu = await pg.locator('nav').first.inner_text()
            for t in esperado:
                if t not in menu: problemas.append(f'{seg}: menu sem "{t}"')
            for u in PAGINAS:
                r = await pg.goto(BASE + u); await pg.wait_for_load_state('networkidle')
                if r and r.status >= 400: problemas.append(f'{seg}: {u} → HTTP {r.status}')
                if '/sem-acesso' in pg.url: continue
                await pg.screenshot(path=f'/tmp/telas/{seg}_{u.strip("/").split("?")[0].replace("/", "-") or "raiz"}.png', full_page=True)
            # celular
            m = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, storage_state=await ctx.storage_state())
            mp = await m.new_page()
            for u in ['/inicio', '/vendas/novo?tipo=pedido', '/financeiro?tipo=receber', '/crm']:
                await mp.goto(BASE + u); await mp.wait_for_load_state('networkidle')
                larg = await mp.evaluate('document.documentElement.scrollWidth')
                if larg > 392: problemas.append(f'{seg}: {u} rola na horizontal no celular ({larg}px)')
                await mp.screenshot(path=f'/tmp/telas/m_{seg}_{u.strip("/").split("?")[0].replace("/", "-")}.png', full_page=True)
            if erros: problemas.append(f'{seg}: erros de página {erros[:2]}')
            print('OK', seg); await m.close(); await ctx.close()
        print('PROBLEMAS:', *problemas, sep='\n  ')
        await b.close()

asyncio.run(main(sys.argv[1]))
