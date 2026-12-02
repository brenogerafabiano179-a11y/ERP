export const contato = () => ({
  razao: process.env.EMPRESA_RAZAO || 'Growthfy Tech',
  cnpj: process.env.EMPRESA_CNPJ || null,
  email: process.env.EMAIL_PRIVACIDADE || 'privacidade@growthfytech.com.br',
  foro: process.env.EMPRESA_FORO || 'São Gabriel da Palha/ES',
})
