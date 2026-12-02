"""E2E: cria conta (oficina), cadastra base, e percorre compras → estoque → OS → faturamento → CRM → projetos → pessoas → relatórios.
Uso: python tests/e2e/modulos.py <email>"""
import sys, asyncio, subprocess, json
from playwright.async_api import async_playwright

BASE = 'http://localhost:3000'

def sql(q):
    r = subprocess.run(['node', '-e', f"""
const {{Client}}=require('pg');(async()=>{{const c=new Client({{connectionString:'postgres://postgres@127.0.0.1:54329/postgres'}});await c.connect();
const r=await c.query({json.dumps(q)});console.log(JSON.stringify(Array.isArray(r)?[]:r.rows));await c.end()}})()"""], capture_output=True, text=True, cwd='.')
    if r.returncode: raise RuntimeError(r.stderr)
    return json.loads(r.stdout or '[]')

async def main(email):
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 1440, 'height': 900})
        erros = []
        pg.on('pageerror', lambda e: erros.append('PAGEERROR ' + str(e)))
        pg.on('console', lambda m: erros.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
        await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        # conta + onboarding
        await pg.goto(BASE + '/cadastro')
        await pg.fill('#nome', 'Teste Módulos'); await pg.fill('#email', email); await pg.fill('#senha', 'Senha1234')
        await pg.check('input[name=aceite]'); await pg.click('button[type=submit]')
        await pg.wait_for_url('**/onboarding', timeout=30000)
        await pg.wait_for_load_state('networkidle'); await pg.wait_for_timeout(500)
        await pg.locator('input').nth(0).fill('Oficina Teste'); await pg.screenshot(path='/tmp/onb.png')
        await pg.get_by_role('button', name='Continuar').click()
        await pg.wait_for_timeout(400); await pg.get_by_role('button', name='Oficinas').first.click(); await pg.wait_for_timeout(400)
        await pg.screenshot(path='/tmp/onb2.png')
        await pg.get_by_role('button', name='Continuar').click(); await pg.wait_for_timeout(400)
        await pg.get_by_role('button', name='Continuar').click()
        await pg.get_by_role('button', name='Concluir e abrir o sistema').click()
        await pg.wait_for_url('**/inicio**', timeout=30000)
        emp = sql(f"select e.id from empresas e join membros m on m.empresa_id=e.id join usuarios u on u.id=m.usuario_id where u.email='{email}'")[0]['id']
        sql(f"update empresas set modulos = (select modulos from planos where id = empresas.plano_id) where id = '{emp}'")
        sql(f"""insert into pessoas (empresa_id,nome,cliente,fornecedor) values ('{emp}','Auto Peças Sul',false,true),('{emp}','João Cliente',true,false);
                insert into produtos (empresa_id,nome,preco,custo,estoque_minimo) values ('{emp}','Pastilha de freio',120,0,5);
                insert into produtos (empresa_id,tipo,nome,preco,controla_estoque) values ('{emp}','servico','Mão de obra freio',150,false);
                update colaboradores set comissao_pct=10 where empresa_id='{emp}'""")

        async def visitar(url, texto):
            await pg.goto(BASE + url); await pg.wait_for_load_state('networkidle')
            ok = await pg.get_by_text(texto).first.is_visible()
            print(('OK ' if ok else 'FALHOU ') + url, '' if ok else (await pg.title()))
            return ok

        # Compra → receber
        await visitar('/compras/nova', 'Nova compra')
        await pg.get_by_placeholder('Buscar fornecedor').click(); await pg.get_by_text('Auto Peças Sul').click()
        await pg.get_by_placeholder('Buscar produto').click(); await pg.get_by_role('option', name='Pastilha de freio').click()
        qtd = pg.locator('table input[type=number]')
        await qtd.nth(0).fill('10'); await qtd.nth(1).fill('60')
        await pg.get_by_role('button', name='Salvar compra').click()
        await pg.wait_for_url('**/compras/*', timeout=15000)
        await pg.get_by_role('button', name='Receber mercadoria').click()
        await pg.get_by_role('button', name='Receber', exact=True).click()
        await pg.get_by_text('Contas a pagar geradas').wait_for(timeout=15000)
        print('OK compra recebida')
        await visitar('/estoque', 'Pastilha de freio')
        print('  saldo:', sql(f"select estoque_atual, custo from produtos where empresa_id='{emp}' and nome='Pastilha de freio'"))

        # OS → concluir → faturar
        await visitar('/servicos/nova', 'Ordem de serviço')
        await pg.get_by_placeholder('Buscar cliente').click(); await pg.get_by_text('João Cliente').click()
        await pg.get_by_placeholder('Gol 2015 prata').fill('Onix 2020')
        await pg.get_by_role('button', name='Adicionar serviço ou peça').click()
        await pg.get_by_placeholder('Do catálogo (opcional)').click(); await pg.get_by_role('option', name='Pastilha de freio').click()
        await pg.get_by_role('button', name='Adicionar serviço ou peça').click()
        await pg.get_by_placeholder('Do catálogo (opcional)').last.click(); await pg.get_by_role('option', name='Mão de obra freio').click()
        await pg.get_by_role('button', name='Salvar', exact=True).click()
        await pg.wait_for_url('**/servicos/*', timeout=15000)
        await pg.get_by_role('button', name='Concluir').click(); await pg.get_by_role('button', name='Confirmar').click()
        await pg.get_by_role('button', name='Faturar').wait_for(timeout=15000)
        await pg.get_by_role('button', name='Faturar').click()
        await pg.get_by_role('dialog').get_by_role('button', name='Faturar').click()
        await pg.wait_for_url('**/vendas/*', timeout=15000)
        print('OK OS faturada →', pg.url)
        print('  financeiro:', sql(f"select tipo, origem_tipo, status, valor from lancamentos where empresa_id='{emp}' order by tipo"))
        print('  estoque:', sql(f"select estoque_atual from produtos where empresa_id='{emp}' and nome='Pastilha de freio'"))

        # CRM
        await visitar('/crm', 'CRM e funil de vendas')
        await pg.get_by_role('button', name='Nova oportunidade').click()
        await pg.locator('dialog input[name=titulo]').fill('Revisão completa frota')
        await pg.locator('dialog input[name=contato_nome]').fill('Transportadora X')
        await pg.locator('dialog input[name=valor]').fill('4500')
        await pg.get_by_role('dialog').get_by_role('button', name='Salvar').click()
        await pg.get_by_text('Revisão completa frota').wait_for(timeout=10000)
        print('OK oportunidade criada')

        # Projetos
        await visitar('/projetos', 'Projetos e tarefas')
        await pg.get_by_role('button', name='Nova tarefa em A fazer').click()
        await pg.locator('dialog input[name=titulo]').fill('Organizar almoxarifado')
        await pg.get_by_role('dialog').get_by_role('button', name='Salvar').click()
        await pg.get_by_text('Organizar almoxarifado').wait_for(timeout=10000)
        print('OK tarefa criada')

        await visitar('/pessoas?aba=comissoes', 'Comissões')
        await visitar('/pessoas', 'Colaboradores ativos')
        await visitar('/relatorios', 'Demonstrativo de resultado')
        await visitar('/relatorios?aba=vendas&periodo=mes', 'Faturamento por mês')
        await visitar('/relatorios?aba=inadimplencia', 'Contas a receber vencidas')
        r = await pg.request.get(BASE + '/relatorios/exportar?tipo=dre&periodo=mes')
        print('CSV DRE', r.status, (await r.text())[:120].replace('\r\n', ' | '))
        await pg.goto(BASE + '/relatorios?aba=dre&periodo=mes'); await pg.screenshot(path='/tmp/dre.png', full_page=True)
        await pg.goto(BASE + '/servicos'); await pg.screenshot(path='/tmp/os.png')
        await pg.goto(BASE + '/crm'); await pg.screenshot(path='/tmp/crm.png')
        print('ERROS:', erros[:8])
        await b.close()

asyncio.run(main(sys.argv[1]))
