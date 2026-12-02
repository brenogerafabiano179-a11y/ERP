'use client'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell, Legend } from 'recharts'
import { moeda, moedaCurta } from '@/lib/formato'

const eixo = { fontSize: 11.5, fill: '#667085' }
const tip = {
  contentStyle: { borderRadius: 8, border: '1px solid #e4e7ec', boxShadow: '0 8px 24px -8px rgb(16 24 40 / .18)', fontSize: 12.5 },
  labelStyle: { color: '#0f1728', fontWeight: 600, marginBottom: 4 },
}

export function GraficoReceitaDespesa({ dados }: { dados: { mes: string; receitas: number; despesas: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={dados} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={3}>
        <CartesianGrid vertical={false} stroke="#eef0f3" />
        <XAxis dataKey="mes" tick={eixo} axisLine={false} tickLine={false} />
        <YAxis tick={eixo} axisLine={false} tickLine={false} tickFormatter={(v) => moedaCurta(v).replace(/^R\$\s/, '')} width={52} />
        <Tooltip {...tip} formatter={(v) => moeda(Number(v))} cursor={{ fill: '#f2f4f7' }} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
        <Bar dataKey="receitas" name="Recebido" fill="#0b7a5f" radius={[3, 3, 0, 0]} maxBarSize={28} />
        <Bar dataKey="despesas" name="Pago" fill="#b9c2cf" radius={[3, 3, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function GraficoSaldo({ dados }: { dados: { dia: string; saldo: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={dados} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="gs" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0b7a5f" stopOpacity={0.22} /><stop offset="100%" stopColor="#0b7a5f" stopOpacity={0} /></linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="#eef0f3" />
        <XAxis dataKey="dia" tick={eixo} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis tick={eixo} axisLine={false} tickLine={false} tickFormatter={(v) => moedaCurta(v).replace(/^R\$\s/, '')} width={56} />
        <Tooltip {...tip} formatter={(v) => moeda(Number(v))} />
        <Area type="monotone" dataKey="saldo" name="Saldo projetado" stroke="#0b7a5f" strokeWidth={2} fill="url(#gs)" />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function GraficoBarrasH({ dados, cor = '#0b7a5f' }: { dados: { nome: string; valor: number }[]; cor?: string }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, dados.length * 34)}>
      <BarChart data={dados} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="nome" tick={eixo} axisLine={false} tickLine={false} width={150} />
        <Tooltip {...tip} formatter={(v) => moeda(Number(v))} cursor={{ fill: '#f2f4f7' }} />
        <Bar dataKey="valor" name="Valor" radius={[0, 3, 3, 0]} maxBarSize={18}>
          {dados.map((_, i) => <Cell key={i} fill={cor} fillOpacity={1 - i * 0.08} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
