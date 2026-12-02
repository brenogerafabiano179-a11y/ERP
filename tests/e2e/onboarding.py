"""E2E: cadastro → onboarding → painel. Uso: python tests/e2e/onboarding.py <email> <empresa> <segmento-nome>"""
import sys, asyncio
from playwright.async_api import async_playwright

BASE = 'http://localhost:3000'

async def main(email, empresa, seg, shot):
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 1440, 'height': 900})
        erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        pg.on('console', lambda m: erros.append(m.text) if m.type == 'error' and 'fonts.g' not in m.text and 'Failed to load resource' not in m.text else None)
        await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await pg.goto(BASE + '/cadastro')
        await pg.fill('#nome', 'Ana Teste ' + empresa)
        await pg.fill('#email', email)
        await pg.fill('#senha', 'Senha1234')
        await pg.check('input[name=aceite]')
        await pg.click('button[type=submit]')
        await pg.wait_for_url('**/onboarding', timeout=30000)
        await pg.get_by_label('Razão social ou nome da empresa').fill(empresa) if False else None
        inputs = pg.locator('input')
        await inputs.nth(0).fill(empresa)
        await pg.get_by_role('button', name='Continuar').click()
        await pg.get_by_role('button', name=seg).first.click()
        await pg.get_by_role('button', name='Continuar').click()
        await pg.get_by_role('button', name='Continuar').click()
        await pg.get_by_role('button', name='Concluir e abrir o sistema').click()
        await pg.wait_for_url('**/inicio**', timeout=30000)
        await pg.wait_for_timeout(800)
        await pg.screenshot(path=shot, full_page=False)
        print('OK painel:', await pg.title())
        print('ERROS:', erros[:5])
        await b.close()

asyncio.run(main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else '/tmp/painel.png'))
