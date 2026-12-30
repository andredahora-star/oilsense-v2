'use client'
//
// Dashboard
//
// Esta e a primeira tela que o cliente abre, e por isso ela nao responde
// "quantas coisas existem" e sim "o que exige decisao hoje". Um numero
// como "121 ativos monitorados" nao muda nada no dia de ninguem; ja
// "10 de 121 com laudo" diz onde esta o buraco, e "2 fora de criterio"
// diz onde agir.
//
// Os modulos vem do tenant: um parque sem redutores nao deve ver um card
// de redutores vazio, porque card vazio parece sistema quebrado.
//
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import Sidebar from '@/components/Sidebar'
import MapaDaFrota from '@/components/MapaDaFrota'
import {
  getFleetStatus, FAIXA_LABEL, dataCurta,
  type FleetRow, type Faixa,
} from '@/lib/interventions'

const COR_FAIXA: Record<string, string> = {
  sem: 'rgba(148,163,184,.22)',
  segue: '#10b981',
  tratar: '#d97706',
  substituir: '#dc2626',
}

interface Pendencia {
  id: string
  titulo: string
  status: string | null
  prazo: string | null
  responsavel: string | null
  prioridade: string | null
}

function atrasada(p: Pendencia): boolean {
  if (!p.prazo || p.status === 'concluida') return false
  return p.prazo < new Date().toISOString().slice(0, 10)
}

export default function Dashboard() {
  const { user, subId, company, loading, isAdmin, modulos, supabase } = useAuth()
  const [frota, setFrota] = useState<FleetRow[]>([])
  const [analises, setAnalises] = useState<any[]>([])
  const [pendencias, setPendencias] = useState<Pendencia[]>([])
  const [alertas, setAlertas] = useState<any[]>([])
  const [redutores, setRedutores] = useState<any[]>([])
  const [carregando, setCarregando] = useState(true)
  const router = useRouter()

  const temRedutores = modulos?.redutores !== false

  useEffect(() => {
    if (!subId) return
    let vivo = true
    ;(async () => {
      const [f, an, pend, al] = await Promise.all([
        getFleetStatus(supabase, subId),
        supabase.from('lab_analyses')
          .select('*, transformers(identificacao,numero_serie)')
          .eq('subscription_id', subId)
          .order('data_coleta', { ascending: false, nullsFirst: false })
          .limit(6),
        (isAdmin
          ? supabase.from('service_orders').select('*').eq('subscription_id', subId)
          : supabase.from('service_orders').select('*').eq('subscription_id', subId).eq('interno', false)),
        supabase.from('alerts')
          .select('*, transformers(identificacao)')
          .eq('subscription_id', subId).eq('resolved', false)
          .order('created_at', { ascending: false }),
      ])
      if (!vivo) return
      setFrota(f)
      setAnalises(an.data || [])
      setPendencias((pend.data || []) as Pendencia[])
      setAlertas(al.data || [])

      if (temRedutores) {
        const { data } = await supabase.from('gearboxes').select('*')
          .eq('subscription_id', subId).order('health_score', { ascending: true }).limit(6)
        if (vivo) setRedutores(data || [])
      }
      if (vivo) setCarregando(false)
    })()
    return () => { vivo = false }
  }, [subId, temRedutores, isAdmin])

  if (loading || (subId && carregando)) return (
    <div className="loading-screen"><div className="spinner" /><span className="loading-text">Carregando OilSense...</span></div>
  )

  const total = frota.length
  const comLaudo = frota.filter(m => m.ultima_faixa).length
  const foraDeCriterio = frota.filter(m => m.ultima_faixa === 'tratar' || m.ultima_faixa === 'substituir')
  const emAberto = pendencias.filter(p => p.status !== 'concluida')
  const atrasadas = emAberto.filter(atrasada)
  const cobertura = total ? Math.round((comLaudo / total) * 100) : 0

  // O que exige decisao: fluido fora de criterio primeiro, depois a
  // pendencia que estourou o prazo. Sem nada disso, a tela diz que nao ha
  // nada a decidir — e isso tambem e informacao.
  const decisoes: { tag: string; motivo: string; cor: string; ir: () => void }[] = [
    ...foraDeCriterio.map(m => ({
      tag: m.identificacao || m.numero_serie || 'Ativo',
      motivo: 'Fluido em ' + (m.ultima_faixa ? FAIXA_LABEL[m.ultima_faixa as Faixa] : '--').toLowerCase() +
              (m.ultima_coleta ? ' — coleta de ' + dataCurta(m.ultima_coleta) : ''),
      cor: COR_FAIXA[m.ultima_faixa || 'sem'],
      ir: () => router.push('/assets/' + m.transformer_id),
    })),
    ...atrasadas.map(p => ({
      tag: p.titulo,
      motivo: 'Pendencia vencida em ' + dataCurta(p.prazo) +
              (p.responsavel ? ' — com ' + p.responsavel : ''),
      cor: '#dc2626',
      ir: () => router.push('/orders'),
    })),
  ]

  const cards = [
    {
      rotulo: 'Cobertura da frota', valor: comLaudo + ' de ' + total,
      nota: cobertura + '% com analise de oleo',
      cor: cobertura >= 50 ? '#10b981' : '#c2740a', href: '/assets',
    },
    {
      rotulo: 'Fora de criterio', valor: String(foraDeCriterio.length),
      nota: foraDeCriterio.length ? 'exigem tratamento do fluido' : 'nenhuma maquina fora',
      cor: foraDeCriterio.length ? '#dc2626' : '#10b981', href: '/analyses',
    },
    {
      rotulo: 'Alertas abertos', valor: String(alertas.length),
      nota: alertas.length ? 'nao resolvidos' : 'nenhum alerta aberto',
      cor: alertas.length ? '#dc2626' : '#10b981', href: '/alerts',
    },
    {
      rotulo: 'Pendencias', valor: String(emAberto.length),
      nota: atrasadas.length ? atrasadas.length + ' fora do prazo' : 'nenhuma atrasada',
      cor: atrasadas.length ? '#dc2626' : emAberto.length ? '#c2740a' : '#10b981', href: '/orders',
    },
  ]

  return (
    <div className="app-layout">
      <Sidebar email={user?.email} company={company} isAdmin={isAdmin} alertCount={alertas.length} />
      <main className="main-content">
        <header className="page-header">
          <div>
            <h1 className="page-title">{company || 'Campo Largo'}</h1>
            <p className="page-subtitle">
              {analises[0]?.data_coleta
                ? 'Ultima coleta registrada: ' + dataCurta(analises[0].data_coleta)
                : 'Nenhuma analise registrada ainda'}
            </p>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => router.push('/import')}>
            Importar Laudos
          </button>
        </header>

        <div className="page-body">
          <div className="stat-grid">
            {cards.map(c => (
              <div key={c.rotulo} className="stat-card" onClick={() => router.push(c.href)}>
                <div className="stat-value" style={{ color: c.cor }}>{c.valor}</div>
                <div className="stat-label">{c.rotulo}</div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '3px' }}>{c.nota}</div>
              </div>
            ))}
          </div>

          {/* O que exige decisao */}
          <div className="card card-lg" style={{ marginBottom: '20px' }}>
            <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '2px' }}>Exige decisao</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '14px' }}>
              Maquina com fluido fora de criterio e pendencia com prazo vencido. O que nao esta
              aqui nao precisa de voce hoje.
            </div>
            {decisoes.length === 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Nada exigindo decisao no momento.
              </div>
            ) : decisoes.map((d, i) => (
              <div key={i} className="row-item" onClick={d.ir}>
                <div style={{ width: '8px', height: '30px', borderRadius: '4px', flexShrink: 0, background: d.cor }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '12px', fontWeight: 600 }}>{d.tag}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{d.motivo}</div>
                </div>
              </div>
            ))}
          </div>

          <MapaDaFrota
            frota={frota}
            titulo="Mapa da frota"
            explicacao="O parque inteiro esta cadastrado aqui: um quadrado por aerogerador, uma linha por circuito. A cor e a condicao do fluido; o cinza e a maquina que ainda nao tem diagnostico. Clique para abrir a ficha."
            cor={m => COR_FAIXA[m.ultima_faixa || 'sem']}
            rotulo={m => (m.identificacao || '') +
              (m.ultima_faixa ? ' — ' + FAIXA_LABEL[m.ultima_faixa as Faixa] : ' — sem analise')}
            destacar={m => m.ultima_faixa === 'tratar' || m.ultima_faixa === 'substituir'}
            aoClicar={m => router.push('/assets/' + m.transformer_id)}
            legenda={[
              { cor: COR_FAIXA.sem, rotulo: 'Sem diagnostico' },
              { cor: COR_FAIXA.segue, rotulo: 'Faixa 1 - Segue' },
              { cor: COR_FAIXA.tratar, rotulo: 'Faixa 2 - Tratar' },
              { cor: COR_FAIXA.substituir, rotulo: 'Faixa 3 - Substituir' },
            ]}
          />

          <div className="two-col" style={{ marginTop: '20px' }}>
            <div className="card card-lg">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <span style={{ fontSize: '13px', fontWeight: 600 }}>Ultimas analises</span>
                <button className="btn btn-secondary btn-sm" onClick={() => router.push('/analyses')}>Ver todas</button>
              </div>
              {analises.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Nenhuma analise registrada.</div>
              ) : analises.map(a => (
                <div key={a.id} className="row-item"
                     onClick={() => router.push('/analyses?transformer=' + a.transformer_id)}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '12px', fontWeight: 600 }}>
                      {a.transformers?.identificacao || a.transformers?.numero_serie || 'Transformador'}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {dataCurta(a.data_coleta)}
                      {a.numero_laudo ? ' · laudo ' + a.numero_laudo : ''}
                      {a.oil_type ? ' · ' + a.oil_type : ''}
                    </div>
                  </div>
                  {a.faixa && (
                    <span className={'badge badge-' +
                      (a.faixa === 'substituir' ? 'critico' : a.faixa === 'tratar' ? 'atencao' : 'normal')}>
                      {FAIXA_LABEL[a.faixa as Faixa]}
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="card card-lg">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <span style={{ fontSize: '13px', fontWeight: 600 }}>Pendencias abertas</span>
                <button className="btn btn-secondary btn-sm" onClick={() => router.push('/orders')}>Ver todas</button>
              </div>
              {emAberto.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Nenhuma pendencia aberta.</div>
              ) : emAberto.slice(0, 6).map(p => (
                <div key={p.id} className="row-item" onClick={() => router.push('/orders')}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '12px', fontWeight: 600 }}>{p.titulo}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {p.responsavel || 'sem responsavel'}
                      {p.prazo ? ' · prazo ' + dataCurta(p.prazo) : ' · sem prazo'}
                    </div>
                  </div>
                  {atrasada(p) && <span className="badge badge-critico">Atrasada</span>}
                </div>
              ))}
            </div>
          </div>

          {/* Redutores so aparecem para quem tem o modulo: card vazio
              passa a impressao de sistema quebrado. */}
          {temRedutores && (
            <div className="card card-lg" style={{ marginTop: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <span style={{ fontSize: '13px', fontWeight: 600 }}>Saude dos redutores</span>
                <button className="btn btn-secondary btn-sm" onClick={() => router.push('/gearboxes')}>Ver todos</button>
              </div>
              {redutores.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Nenhum redutor cadastrado. Importe laudos de oleo lubrificante para cadastra-los.
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '14px' }}>
                  {redutores.map(g => {
                    const score = g.health_score || 0
                    const cor = score >= 85 ? '#10b981' : score >= 70 ? '#c2740a' : '#dc2626'
                    return (
                      <div key={g.id} style={{ cursor: 'pointer' }}
                           onClick={() => router.push('/lube-analyses?gearbox=' + g.id)}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                          <span style={{ fontSize: '13px', fontWeight: 500 }}>{g.identificacao || g.numero_serie}</span>
                          <span style={{ fontSize: '13px', fontWeight: 700, color: cor }}>{score}</span>
                        </div>
                        <div className="health-bar-wrap">
                          <div className="health-bar-fill" style={{ width: score + '%', background: cor }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
