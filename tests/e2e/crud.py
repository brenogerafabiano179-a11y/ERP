"""E2E de CRUD por módulo, com conferência no banco. Uso: python tests/e2e/crud.py <email>
Cada etapa roda isolada: uma falha é registrada e o roteiro continua."""
import sys, asyncio, json, subprocess, re
from playwright.async_api import async_playwright, expect

BASE = 'http://localhost:3000'
RES = []

def sql(q, *a):
    js = """const {Client}=require('pg');(async()=>{const c=new Client({connectionString:'postgres://postgres@127.0.0.1:54329/postgres'});await c.connect();
const r=await c.query(process.argv[1], JSON.parse(process.argv[2]));console.log(JSON.stringify(Array.isArray(r)?[]:r.rows));await c.end()})()"""
    r = subprocess.run(['node', '-e', js, q, json.dumps(list(a))], capture_output=True, text=True, cwd='.')
    if r.returncode: raise RuntimeError(r.stderr[-400:])
    return json.loads(r.stdout or '[]')

PAG = {}
async def etapa(nome, fn):
    try:
        await fn(); RES.append(('OK', nome, ''))
    except Exception as e:
        msg = str(e)
        alvo = re.search(r"waiting for (.+)", msg)
        RES.append(('FALHOU', nome, msg.split('\n')[0][:160] + (' | ' + alvo.group(1)[:160] if alvo else '')))
        if 'pg' in PAG: await PAG['pg'].screenshot(path=f"/tmp/falha_{len(RES)}.png")

async def main(email):
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 1440, 'height': 900})
        erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)[:200])); PAG['pg'] = pg
        await pg.route('**/fonts.g*/**', lambda r: r.abort())
        dlg = lambda: pg.locator('dialog[open]')
        async def ir(u):
            await pg.goto(BASE + u); await pg.wait_for_load_state('networkidle')
        async def toast(txt):
            await pg.get_by_text(txt).first.wait_for(timeout=10000)

        sql('delete from limites')  # limites por IP: todas as execuções saem de 127.0.0.1
        await pg.goto(BASE + '/cadastro')
        await pg.fill('#nome', 'Teste CRUD'); await pg.fill('#email', email); await pg.fill('#senha', 'Senha1234')
        await pg.check('input[name=aceite]'); await pg.click('button[type=submit]')
        await pg.wait_for_url('**/onboarding', timeout=30000); await pg.wait_for_load_state('networkidle'); await pg.wait_for_timeout(500)
        await pg.locator('input').nth(0).fill('Loja CRUD')
        await pg.get_by_role('button', name='Continuar').click(); await pg.wait_for_timeout(300)
        await pg.get_by_role('button', name='Varejo').first.click(); await pg.wait_for_timeout(300)
        await pg.get_by_role('button', name='Continuar').click(); await pg.wait_for_timeout(300)
        await pg.get_by_role('button', name='Continuar').click()
        await pg.get_by_role('button', name='Concluir e abrir o sistema').click()
        await pg.wait_for_url('**/inicio**', timeout=30000)
        emp = sql("select e.id from empresas e join membros m on m.empresa_id=e.id join usuarios u on u.id=m.usuario_id where u.email=$1", email)[0]['id']
        sql("update empresas set modulos = (select modulos from planos where codigo='empresa'), plano_id = (select id from planos where codigo='empresa') where id = $1", emp)

        # ---------- Cadastros: cliente
        async def cliente_criar():
            await ir('/cadastros/clientes')
            await pg.get_by_role('button', name=re.compile('^Novo')).first.click()
            await dlg().locator('[name=nome]').fill('Maria Teste')
            await dlg().locator('[name=documento]').fill('529.982.247-25')
            await dlg().locator('[name=telefone]').fill('27999990000')
            await dlg().get_by_role('button', name=re.compile('Salvar')).click()
            await pg.get_by_text('Maria Teste').first.wait_for(timeout=10000)
            assert sql("select documento from pessoas where empresa_id=$1 and nome='Maria Teste'", emp)[0]['documento'] == '52998224725'
        await etapa('Cliente: criar (CPF válido, persistido só com dígitos)', cliente_criar)

        async def cliente_cpf_invalido():
            await ir('/cadastros/clientes')
            await pg.get_by_role('button', name=re.compile('^Novo')).first.click()
            await dlg().locator('[name=nome]').fill('CPF Ruim'); await dlg().locator('[name=documento]').fill('111.111.111-11')
            await dlg().get_by_role('button', name=re.compile('Salvar')).click()
            await pg.wait_for_timeout(1500)
            assert not sql("select 1 from pessoas where empresa_id=$1 and nome='CPF Ruim'", emp), 'aceitou CPF inválido'
            await pg.keyboard.press('Escape')
        await etapa('Cliente: recusa CPF inválido', cliente_cpf_invalido)

        async def cliente_editar():
            pid = sql("select id from pessoas where empresa_id=$1 and nome='Maria Teste'", emp)[0]['id']
            await ir(f'/cadastros/pessoa/{pid}')
            await pg.get_by_role('button', name=re.compile('Editar')).first.click()
            await dlg().locator('[name=nome]').fill('Maria Editada')
            await dlg().get_by_role('button', name=re.compile('Salvar')).click()
            await pg.wait_for_timeout(1500); await pg.reload()
            await pg.get_by_text('Maria Editada').first.wait_for(timeout=8000)
        await etapa('Cliente: editar e persistir após recarregar', cliente_editar)

        async def cliente_desativar_excluir():
            pid = sql("select id from pessoas where empresa_id=$1 and nome='Maria Editada'", emp)[0]['id']
            await ir(f'/cadastros/pessoa/{pid}')
            await pg.get_by_role('button', name='Desativar').click(); await dlg().get_by_role('button', name=re.compile('Confirmar|Desativar')).last.click()
            await pg.wait_for_timeout(1500)
            assert sql("select ativo from pessoas where id=$1", pid)[0]['ativo'] is False
            await ir(f'/cadastros/pessoa/{pid}')
            await pg.get_by_role('button', name='Excluir').click(); await dlg().get_by_role('button', name=re.compile('Confirmar|Excluir')).last.click()
            await pg.wait_for_timeout(2000)
            assert not sql("select 1 from pessoas where id=$1", pid)
        await etapa('Cliente: desativar e excluir (sem histórico)', cliente_desativar_excluir)

        # ---------- Produto
        async def produto_crud():
            await ir('/cadastros/produtos')
            await pg.get_by_role('button', name=re.compile('^Novo')).first.click()
            await dlg().locator('[name=nome]').fill('Camiseta P'); await dlg().locator('[name=preco]').fill('59.9'); await dlg().locator('[name=custo]').fill('25')
            est = dlg().locator('[name=estoque_inicial]')
            if await est.count(): await est.fill('10')
            await dlg().get_by_role('button', name=re.compile('Salvar')).click()
            await pg.get_by_text('Camiseta P').first.wait_for(timeout=10000)
            r = sql("select preco, custo, estoque_atual from produtos where empresa_id=$1 and nome='Camiseta P'", emp)[0]
            assert (float(r['preco']), float(r['custo']), float(r['estoque_atual'])) == (59.9, 25, 10), r
            # editar
            await pg.locator('tr', has_text='Camiseta P').get_by_role('button').first.click()
            await dlg().locator('[name=preco]').fill('64.9'); await dlg().get_by_role('button', name=re.compile('Salvar')).click()
            await pg.wait_for_timeout(1500)
            assert float(sql("select preco from produtos where empresa_id=$1 and nome='Camiseta P'", emp)[0]['preco']) == 64.9
        await etapa('Produto: criar com estoque inicial e editar preço', produto_crud)

        async def produto_excluir():
            await ir('/cadastros/produtos')
            await pg.get_by_role('button', name=re.compile('^Novo')).first.click()
            await dlg().locator('[name=nome]').fill('Item Temporario'); await dlg().locator('[name=preco]').fill('1')
            await dlg().get_by_role('button', name=re.compile('Salvar')).click(); await pg.get_by_text('Item Temporario').first.wait_for(timeout=10000)
            await pg.locator('tr', has_text='Item Temporario').get_by_role('button', name='Excluir').click()
            await dlg().get_by_role('button', name=re.compile('Confirmar|Excluir')).last.click(); await pg.wait_for_timeout(1500)
            assert not sql("select 1 from produtos where empresa_id=$1 and nome='Item Temporario'", emp)
        await etapa('Produto: excluir item sem uso', produto_excluir)

        # ---------- Financeiro
        async def fin_crud():
            await ir('/financeiro?tipo=pagar')
            await pg.get_by_role('button', name=re.compile('^Nov')).first.click()
            await dlg().locator('[name=descricao]').fill('Aluguel loja')
            await dlg().locator('[name=categoria_id]').select_option(index=1)
            await dlg().locator('[name=valor]').fill('1800')
            await dlg().get_by_role('button', name=re.compile('Salvar')).click()
            await pg.get_by_text('Aluguel loja').first.wait_for(timeout=10000)
            lid = sql("select id from lancamentos where empresa_id=$1 and descricao='Aluguel loja'", emp)[0]['id']
            # editar
            await pg.locator('tr', has_text='Aluguel loja').get_by_role('button', name='Ações').click()
            await pg.get_by_role('button', name='Editar', exact=True).click()
            await dlg().locator('[name=valor]').fill('1850'); await dlg().get_by_role('button', name=re.compile('Salvar')).click(); await pg.wait_for_timeout(1500)
            assert float(sql("select valor from lancamentos where id=$1", lid)[0]['valor']) == 1850
            # baixar
            await pg.locator('tr', has_text='Aluguel loja').get_by_role('button', name='Ações').click()
            await pg.get_by_role('button', name='Pagar', exact=True).click()
            await dlg().get_by_role('button', name='Confirmar baixa').click(); await pg.wait_for_timeout(1500)
            assert sql("select status from lancamentos where id=$1", lid)[0]['status'] == 'pago'
        await etapa('Financeiro: criar, editar e baixar conta a pagar', fin_crud)

        async def fin_estornar_cancelar():
            lid = sql("select id from lancamentos where empresa_id=$1 and descricao='Aluguel loja'", emp)[0]['id']
            await ir('/financeiro?tipo=pagar&aba=pagos')
            await pg.locator('tr', has_text='Aluguel loja').get_by_role('button', name='Ações').click()
            await pg.get_by_role('button', name='Estornar baixa').click()
            await dlg().get_by_role('button', name='Estornar', exact=True).click()
            await pg.wait_for_timeout(1500)
            assert sql("select status from lancamentos where id=$1", lid)[0]['status'] == 'aberto'
            await ir('/financeiro?tipo=pagar')
            await pg.locator('tr', has_text='Aluguel loja').get_by_role('button', name='Ações').click()
            await pg.get_by_role('button', name='Cancelar', exact=True).click()
            await dlg().locator('input, textarea').first.fill('Lançado errado')
            await dlg().get_by_role('button', name='Cancelar lançamento').click(); await pg.wait_for_timeout(1500)
            assert sql("select status from lancamentos where id=$1", lid)[0]['status'] == 'cancelado'
        await etapa('Financeiro: estornar baixa e cancelar com motivo', fin_estornar_cancelar)

        # ---------- Vendas: orçamento → edição → aprovar → faturar → cancelar
        sql("insert into pessoas (empresa_id, nome, cliente) values ($1, 'Cliente Venda', true)", emp)
        async def venda_fluxo():
            await ir('/vendas/novo?tipo=orcamento')
            await pg.get_by_placeholder(re.compile('^Buscar cliente')).first.click(); await pg.get_by_role('option', name='Cliente Venda').click()
            await pg.get_by_placeholder(re.compile('^Buscar no catálogo')).first.click(); await pg.get_by_role('option', name=re.compile('Camiseta P')).click()
            await pg.locator('table input[type=number]').first.fill('2')
            await pg.get_by_role('button', name='Criar orçamento').click()
            await pg.wait_for_url(re.compile(r'/vendas/[0-9a-f-]{36}$'), timeout=15000)
            vid = pg.url.rsplit('/', 1)[1]
            assert float(sql("select total from vendas where id=$1", vid)[0]['total']) == 129.8
            await pg.get_by_role('button', name='Aprovar').click(); await dlg().get_by_role('button', name=re.compile('Confirmar|Aprovar')).last.click(); await pg.wait_for_timeout(1500)
            await pg.reload(); await pg.get_by_role('button', name='Faturar').click(); await dlg().get_by_role('button', name='Faturar').click(); await pg.wait_for_timeout(2000)
            r = sql("select status, (select estoque_atual from produtos where empresa_id=$2 and nome='Camiseta P') e, (select count(*)::int from lancamentos where origem_id=$1) l from vendas where id=$1", vid, emp)[0]
            assert (r['status'], float(r['e']), r['l']) == ('faturado', 8, 1), r
            await pg.reload(); await pg.get_by_role('button', name='Cancelar').first.click()
            await dlg().locator('input, textarea').first.fill('Desistiu'); await dlg().get_by_role('button', name='Cancelar documento').click(); await pg.wait_for_timeout(2000)
            r = sql("select status, (select estoque_atual from produtos where empresa_id=$2 and nome='Camiseta P') e from vendas where id=$1", vid, emp)[0]
            assert (r['status'], float(r['e'])) == ('cancelado', 10), r
        await etapa('Vendas: orçamento → aprovar → faturar → cancelar (estoque e financeiro)', venda_fluxo)

        # ---------- Configurações
        async def perfil_crud():
            await ir('/configuracoes/perfis')
            await pg.get_by_role('button', name=re.compile('Novo perfil')).click()
            await dlg().locator('[name=nome]').fill('Caixa da loja')
            await dlg().locator('input[type=checkbox]').first.check()
            await dlg().get_by_role('button', name=re.compile('Salvar')).click(); await pg.wait_for_timeout(1500)
            assert sql("select 1 from perfis where empresa_id=$1 and nome='Caixa da loja'", emp)
        await etapa('Configurações: criar perfil de acesso', perfil_crud)

        async def filial_crud():
            await ir('/configuracoes/filiais')
            await pg.get_by_role('button', name=re.compile('Nova filial')).click()
            await dlg().locator('[name=nome]').fill('Loja Centro'); await dlg().get_by_role('button', name=re.compile('Salvar')).click(); await pg.wait_for_timeout(1500)
            assert sql("select 1 from filiais where empresa_id=$1 and nome='Loja Centro'", emp)
        await etapa('Configurações: criar filial', filial_crud)

        async def estrutura_fin():
            await ir('/configuracoes/financeiro')
            await pg.get_by_role('button', name=re.compile('Categoria')).first.click()
            await dlg().locator('[name=nome]').fill('Marketing digital'); await dlg().get_by_role('button', name=re.compile('Salvar')).click(); await pg.wait_for_timeout(1500)
            await pg.get_by_role('button', name=re.compile('^\\+?\\s*Conta$|Conta$')).first.click()
            await dlg().locator('[name=nome]').fill('Banco Inter'); await dlg().get_by_role('button', name=re.compile('Salvar')).click(); await pg.wait_for_timeout(1500)
            assert sql("select 1 from categorias_financeiras where empresa_id=$1 and nome='Marketing digital'", emp)
            assert sql("select 1 from contas_financeiras where empresa_id=$1 and nome='Banco Inter'", emp)
        await etapa('Configurações: categoria e conta bancária', estrutura_fin)

        async def empresa_salvar():
            await ir('/configuracoes/empresa')
            await pg.locator('[name=telefone]').fill('2733334444'); await pg.get_by_role('button', name=re.compile('Salvar')).first.click(); await pg.wait_for_timeout(1500)
            assert sql("select telefone from empresas where id=$1", emp)[0]['telefone'] == '2733334444'
        await etapa('Configurações: dados da empresa', empresa_salvar)

        async def convite():
            await ir('/configuracoes/usuarios')
            await pg.get_by_role('button', name=re.compile('Convidar')).first.click()
            await dlg().locator('[name=email]').fill('vendedor@crud.test'); await dlg().locator('select').first.select_option(index=1)
            await dlg().get_by_role('button', name=re.compile('Convidar|Enviar|Gerar')).last.click()
            await dlg().locator('input[readonly]').wait_for(timeout=10000)
            assert sql("select 1 from convites where empresa_id=$1 and email='vendedor@crud.test'", emp)
        await etapa('Configurações: convidar usuário', convite)

        async def conta_senha():
            await ir('/conta')
            await pg.locator('[name=atual]').fill('Senha1234'); await pg.locator('[name=senha]').fill('NovaSenha99'); await pg.locator('[name=confirmacao]').fill('NovaSenha99')
            await pg.get_by_role('button', name='Alterar senha').click(); await toast('Senha alterada')
        await etapa('Minha conta: trocar senha', conta_senha)

        async def esqueci():
            ctx2 = await b.new_context(); p2 = await ctx2.new_page()
            await p2.goto(BASE + '/entrar'); await p2.get_by_role('link', name='Esqueci minha senha').click()
            await p2.fill('#email', email); await p2.get_by_role('button', name='Enviar link').click()
            await p2.get_by_text('Se houver uma conta').wait_for(timeout=10000)
            assert sql("select count(*)::int n from redefinicoes_senha r join usuarios u on u.id=r.usuario_id where u.email=$1", email)[0]['n'] == 1
            await ctx2.close()
        await etapa('Recuperação de senha: pedido gera link de uso único', esqueci)

        async def senha_errada():
            ctx2 = await b.new_context(); p2 = await ctx2.new_page()
            await p2.goto(BASE + '/entrar'); await p2.fill('#email', email); await p2.fill('#senha', 'errada000')
            await p2.get_by_role('button', name='Entrar').click(); await p2.get_by_text('E-mail ou senha incorretos').wait_for(timeout=10000)
            await ctx2.close()
        await etapa('Login com senha errada mostra mensagem (não erro interno)', senha_errada)

        for s, n, e in RES: print(f'{s:7} {n}' + (f'\n        → {e}' if e else ''))
        print('ERROS DE PÁGINA:', erros[:5])
        await b.close()

asyncio.run(main(sys.argv[1]))
