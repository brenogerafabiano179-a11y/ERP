"""Percorre todas as telas de uma empresa de demonstração em desktop e celular: erros, HTTP e rolagem horizontal.
Uso: python tests/e2e/varredura.py <email> <senha>"""
import sys, asyncio, json, subprocess, os
from playwright.async_api import async_playwright
BASE = 'http://localhost:3000'
def sql(q, *a):
    js = "const {Client}=require('pg');(async()=>{const c=new Client({connectionString:'postgres://postgres@127.0.0.1:54329/postgres'});await c.connect();const r=await c.query(process.argv[1],JSON.parse(process.argv[2]));console.log(JSON.stringify(r.rows));await c.end()})()"
    return json.loads(subprocess.run(['node', '-e', js, q, json.dumps(list(a))], capture_output=True, text=True).stdout or '[]')

async def main(email, senha):
    emp = sql("select m.empresa_id e from membros m join usuarios u on u.id=m.usuario_id where u.email=$1", email)[0]['e']
    um = lambda q: (sql(q, emp) or [{'id': None}])[0]['id']
    ids = {'pessoa': um("select id from pessoas where empresa_id=$1 limit 1"), 'venda': um("select id from vendas where empresa_id=$1 order by numero limit 1"),
           'compra': um("select id from compras where empresa_id=$1 limit 1"), 'os': um("select id from ordens_servico where empresa_id=$1 limit 1")}
    rotas = ['/inicio', '/assistente', '/crm', '/vendas?tipo=orcamento', '/vendas?tipo=pedido', '/vendas/novo?tipo=pedido', '/cadastros/clientes', '/cadastros/fornecedores', '/cadastros/produtos',
             '/servicos', '/servicos/nova', '/projetos', '/estoque', '/estoque?aba=movimentos', '/compras', '/compras/nova', '/financeiro?tipo=receber', '/financeiro?tipo=pagar', '/financeiro/fluxo',
             '/relatorios', '/relatorios?aba=vendas', '/relatorios?aba=inadimplencia', '/pessoas', '/pessoas?aba=comissoes', '/pessoas?aba=estrutura', '/conta',
             '/configuracoes', '/configuracoes/empresa', '/configuracoes/modulos', '/configuracoes/usuarios', '/configuracoes/perfis', '/configuracoes/filiais', '/configuracoes/financeiro',
             '/configuracoes/assinatura', '/configuracoes/auditoria', '/configuracoes/privacidade', '/configuracoes/suporte']
    if ids['pessoa']: rotas.append(f"/cadastros/pessoa/{ids['pessoa']}")
    if ids['venda']: rotas += [f"/vendas/{ids['venda']}", f"/vendas/{ids['venda']}/imprimir"]
    if ids['compra']: rotas.append(f"/compras/{ids['compra']}")
    if ids['os']: rotas.append(f"/servicos/{ids['os']}")
    os.makedirs('/tmp/varredura', exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(); prob = []
        for nome, vp, mob in [('desk', {'width': 1440, 'height': 900}, False), ('cel', {'width': 390, 'height': 844}, True)]:
            ctx = await b.new_context(viewport=vp, is_mobile=mob, has_touch=mob); pg = await ctx.new_page()
            erros = []; pg.on('pageerror', lambda e: erros.append(str(e)[:120]))
            await pg.goto(BASE + '/entrar'); await pg.fill('#email', email); await pg.fill('#senha', senha); await pg.click('button[type=submit]'); await pg.wait_for_url('**/inicio**')
            for r in rotas:
                erros.clear()
                resp = await pg.goto(BASE + r); await pg.wait_for_load_state('networkidle')
                if resp and resp.status >= 400: prob.append(f'{nome} {r}: HTTP {resp.status}')
                if '/sem-acesso' in pg.url: continue
                w = await pg.evaluate('document.documentElement.scrollWidth')
                if w > vp['width'] + 2: prob.append(f'{nome} {r}: largura {w}px (rola na horizontal)')
                txt = await pg.locator('body').inner_text()
                if 'Application error' in txt or 'Something went wrong' in txt: prob.append(f'{nome} {r}: erro de aplicação')
                if erros: prob.append(f'{nome} {r}: {erros[0]}')
                await pg.screenshot(path=f"/tmp/varredura/{nome}_{r.strip('/').replace('/', '_').replace('?', '_').replace('=', '-')[:60]}.png", full_page=True)
            await ctx.close()
        print(len(rotas), 'rotas x 2 telas'); print('PROBLEMAS:', *prob, sep='\n  '); await b.close()
asyncio.run(main(sys.argv[1], sys.argv[2]))
