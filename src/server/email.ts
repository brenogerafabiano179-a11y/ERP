import 'server-only'

/**
 * E-mails transacionais via Resend (https://resend.com), por HTTP, sem SDK.
 * Configuração: RESEND_API_KEY e EMAIL_REMETENTE (ex.: "Growthfy ERP <nao-responda@growthfytech.com.br>",
 * com o domínio verificado no Resend). Sem configuração, nada é enviado e o motivo fica no log;
 * as telas nunca fingem que um e-mail saiu.
 */
export const emailConfigurado = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_REMETENTE)
export const urlBase = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '')

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

function layout(titulo: string, corpo: string, botao?: { texto: string; url: string }) {
  return `<!doctype html><html><body style="margin:0;background:#f4f6f5;font-family:Arial,Helvetica,sans-serif;color:#1b2621">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:28px 12px"><tr><td align="center">
  <table width="520" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #e3e8e5;border-radius:10px;padding:28px">
  <tr><td style="font-size:14px;font-weight:bold;color:#0b7a5f;padding-bottom:18px">Growthfy ERP</td></tr>
  <tr><td style="font-size:19px;font-weight:bold;padding-bottom:12px">${esc(titulo)}</td></tr>
  <tr><td style="font-size:14px;line-height:1.6;color:#3d4a44">${corpo}</td></tr>
  ${botao ? `<tr><td style="padding:22px 0 6px"><a href="${esc(botao.url)}" style="background:#0b7a5f;color:#fff;text-decoration:none;padding:11px 18px;border-radius:7px;font-size:14px;font-weight:bold;display:inline-block">${esc(botao.texto)}</a></td></tr>
  <tr><td style="font-size:12px;color:#7a8580;padding-top:10px">Se o botão não abrir, copie este endereço: ${esc(botao.url)}</td></tr>` : ''}
  </table><p style="font-size:11px;color:#9aa39f">Você recebeu este e-mail porque tem uma conta no Growthfy ERP.</p></td></tr></table></body></html>`
}

export async function enviarEmail(para: string, assunto: string, titulo: string, corpoHtml: string, botao?: { texto: string; url: string }): Promise<boolean> {
  if (!emailConfigurado()) { console.warn(`[email] não configurado; não enviado: "${assunto}" para ${para.replace(/(.{2}).*@/, '$1***@')}`); return false }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_REMETENTE, to: [para], subject: assunto, html: layout(titulo, corpoHtml, botao) }),
      signal: AbortSignal.timeout(10000),
    })
    if (!r.ok) { console.error('[email] falha', r.status, (await r.text()).slice(0, 300)); return false }
    return true
  } catch (e) { console.error('[email] erro', (e as Error).message); return false }
}

export const emails = {
  recuperarSenha: (para: string, nome: string, link: string) => enviarEmail(para, 'Redefinir sua senha', 'Redefinir senha',
    `Olá, ${esc(nome.split(' ')[0])}. Recebemos um pedido para redefinir a senha da sua conta. O link vale por 1 hora e só pode ser usado uma vez.<br><br>Se não foi você, ignore este e-mail: sua senha continua a mesma.`, { texto: 'Criar nova senha', url: link }),
  senhaAlterada: (para: string, nome: string) => enviarEmail(para, 'Sua senha foi alterada', 'Senha alterada',
    `Olá, ${esc(nome.split(' ')[0])}. A senha da sua conta acabou de ser alterada e as outras sessões foram encerradas.<br><br>Se não foi você, redefina a senha agora e fale com o suporte.`, { texto: 'Redefinir senha', url: `${urlBase()}/recuperar` }),
  convite: (para: string, empresa: string, quem: string, link: string) => enviarEmail(para, `Convite para ${empresa} no Growthfy ERP`, `Você foi convidado para ${empresa}`,
    `${esc(quem)} convidou você para acessar o sistema da empresa <b>${esc(empresa)}</b>. O convite vale por 7 dias.`, { texto: 'Aceitar convite', url: link }),
  fimDoTeste: (para: string, nome: string, empresa: string, dias: number) => enviarEmail(para, dias <= 0 ? 'Seu teste grátis terminou' : `Seu teste grátis termina em ${dias} dia(s)`,
    dias <= 0 ? 'Seu teste terminou' : 'Seu teste está acabando',
    `Olá, ${esc(nome.split(' ')[0])}. ${dias <= 0 ? `O teste de <b>${esc(empresa)}</b> terminou e o sistema ficou em modo somente leitura. Nenhum dado foi apagado.` : `O teste de <b>${esc(empresa)}</b> termina em ${dias} dia(s).`} Escolha um plano para continuar lançando vendas, contas e ordens de serviço.`,
    { texto: 'Ver planos', url: `${urlBase()}/configuracoes/assinatura` }),
  fatura: (para: string, empresa: string, valor: string, vencimento: string) => enviarEmail(para, `Fatura Growthfy ERP · vence em ${vencimento}`, 'Nova fatura disponível',
    `A fatura da assinatura de <b>${esc(empresa)}</b> no valor de <b>${esc(valor)}</b> vence em ${esc(vencimento)}.`, { texto: 'Ver fatura', url: `${urlBase()}/configuracoes/assinatura` }),
}
