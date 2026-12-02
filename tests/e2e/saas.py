"""E2E Fase 6: assinatura, suporte e painel Growthfy (acesso separado). Uso: python tests/e2e/saas.py <email>"""
import sys, asyncio
from playwright.async_api import async_playwright
BASE = 'http://localhost:3000'

async def main(email):
    async with async_playwright() as p:
        b = await p.chromium.launch()
        cli = await b.new_page(viewport={'width': 1440, 'height': 900})
        erros = []
        for pg in [cli]:
            pg.on('pageerror', lambda e: erros.append('PAGEERROR ' + str(e)))
        await cli.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await cli.goto(BASE + '/cadastro')
        await cli.fill('#nome', 'Cliente SaaS'); await cli.fill('#email', email); await cli.fill('#senha', 'Senha1234')
        await cli.check('input[name=aceite]'); await cli.click('button[type=submit]')
        await cli.wait_for_url('**/onboarding', timeout=30000); await cli.wait_for_load_state('networkidle'); await cli.wait_for_timeout(500)
        await cli.locator('input').nth(0).fill('Loja SaaS Teste')
        await cli.get_by_role('button', name='Continuar').click(); await cli.wait_for_timeout(400)
        await cli.get_by_role('button', name='Varejo').first.click(); await cli.wait_for_timeout(300)
        await cli.get_by_role('button', name='Continuar').click(); await cli.wait_for_timeout(300)
        await cli.get_by_role('button', name='Continuar').click()
        await cli.get_by_role('button', name='Concluir e abrir o sistema').click()
        await cli.wait_for_url('**/inicio**', timeout=30000)
        # cliente tenta o painel: deve cair no login do painel
        await cli.goto(BASE + '/admin'); print('cliente em /admin →', cli.url.replace(BASE, ''))
        # assinatura
        await cli.goto(BASE + '/configuracoes/assinatura'); await cli.wait_for_load_state('networkidle')
        await cli.get_by_role('button', name='Escolher este plano').first.click()
        await cli.get_by_role('button', name='Confirmar').click()
        await cli.get_by_text('Growthfy ERP · plano').first.wait_for(timeout=15000); print('OK plano escolhido e fatura gerada')
        # suporte
        await cli.goto(BASE + '/configuracoes/suporte'); await cli.wait_for_load_state('networkidle')
        await cli.get_by_role('button', name='Abrir chamado').click()
        await cli.locator('dialog input[name=assunto]').fill('Dúvida sobre nota fiscal')
        await cli.locator('dialog textarea[name=texto]').fill('Como emito NF-e a partir de um pedido faturado?')
        await cli.get_by_role('dialog').get_by_role('button', name='Enviar').click()
        await cli.get_by_text('Dúvida sobre nota fiscal').first.wait_for(timeout=10000); print('OK chamado aberto')

        ctx2 = await b.new_context(viewport={'width': 1440, 'height': 900}); adm = await ctx2.new_page()
        adm.on('pageerror', lambda e: erros.append('ADMIN ' + str(e)))
        await adm.goto(BASE + '/admin/entrar')
        await adm.fill('input[name=email]', 'dono@growthfy.test'); await adm.fill('input[name=senha]', 'errada')
        await adm.get_by_role('button', name='Entrar').click(); await adm.get_by_text('E-mail ou senha incorretos').wait_for(); print('OK senha errada recusada')
        await adm.fill('input[name=senha]', 'SenhaForte!2026x'); await adm.get_by_role('button', name='Entrar').click()
        await adm.wait_for_url(BASE + '/admin', timeout=15000); await adm.get_by_text('MRR').wait_for(); print('OK painel visão geral')
        await adm.screenshot(path='/tmp/admin.png')
        # admin tenta o sistema do cliente: sem sessão de cliente → login de cliente
        await adm.goto(BASE + '/inicio'); print('admin em /inicio →', adm.url.replace(BASE, ''))
        await adm.goto(BASE + '/admin/faturas'); await adm.wait_for_load_state('networkidle')
        linha = adm.locator('tr', has_text='Loja SaaS Teste')
        await linha.get_by_role('button', name='Dar baixa').click(); await adm.get_by_role('button', name='Confirmar').click()
        await adm.wait_for_timeout(1500); print('OK baixa de fatura')
        await adm.goto(BASE + '/admin/suporte'); await adm.get_by_text('Dúvida sobre nota fiscal').first.click()
        await adm.get_by_placeholder('Resposta ao cliente').fill('Olá! A emissão de NF-e depende da integração fiscal, prevista no roadmap.')
        await adm.get_by_role('button', name='Enviar').click(); await adm.wait_for_timeout(1500); print('OK chamado respondido')
        for u in ['/admin/empresas', '/admin/planos', '/admin/config', '/admin/auditoria']:
            await adm.goto(BASE + u); await adm.wait_for_load_state('networkidle'); print('OK', u, await adm.title())
        # cliente vê empresa ativa e resposta
        await cli.goto(BASE + '/configuracoes/assinatura'); await cli.wait_for_load_state('networkidle')
        print('status cliente ativa:', await cli.get_by_text('Ativa', exact=True).first.is_visible())
        await cli.goto(BASE + '/configuracoes/suporte'); await cli.wait_for_load_state('networkidle'); print('resposta visível:', await cli.get_by_text('integração fiscal').first.is_visible())
        # papel suporte não acessa planos
        ctx3 = await b.new_context(); sup = await ctx3.new_page()
        await sup.goto(BASE + '/admin/entrar'); await sup.fill('input[name=email]', 'suporte@growthfy.test'); await sup.fill('input[name=senha]', 'SenhaSuporte!2026')
        await sup.get_by_role('button', name='Entrar').click(); await sup.wait_for_url(BASE + '/admin', timeout=15000)
        await sup.goto(BASE + '/admin/planos'); print('suporte em /admin/planos →', sup.url.replace(BASE, ''))
        print('ERROS:', erros[:5])
        await b.close()

asyncio.run(main(sys.argv[1]))
