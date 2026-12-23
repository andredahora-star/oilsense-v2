'use client'
import { useEffect, useState, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import Sidebar from '@/components/Sidebar'
import TrendChart from '@/components/TrendChart'
import AgentDuval from '@/components/AgentDuval'
import DuvalChat from '@/components/DuvalChat'
import { calcSeverity } from '@/lib/duvalBrain'
import MapaDaFrota from '@/components/MapaDaFrota'
import {
  getFleetStatus, FAIXA_LABEL, dataCurta, anexarCertificado, abrirCertificado,
  type FleetRow, type LabAnalysis,
} from '@/lib/interventions'

const GASES = ['H2', 'CH4', 'C2H2', 'C2H4', 'C2H6', 'CO', 'CO2', 'Furfural']
const GAS_KEYS = ['h2', 'ch4', 'c2h2', 'c2h4', 'c2h6', 'co', 'co2', 'furfural']
const gasColors: Record<string, string> = { h2: '#2563eb', ch4: '#7c3aed', c2h2: '#dc2626', c2h4: '#d97706', c2h6: '#059669', co: '#ca8a04', co2: '#0d9488', furfural: '#db2777' }
const FQ_FIELDS: { key: string; label: string; unit: string; norm: string }[] = [
  { key: 'rigidez_kv', label: 'Rigidez Dielétrica', unit: 'kV', norm: 'NBR IEC 60156' },
  { key: 'agua_ppm', label: 'Teor de Água', unit: 'ppm', norm: 'NBR 10710' },
  { key: 'acidez_mg_koh', label: 'Acidez', unit: 'mgKOH/g', norm: 'NBR 14248' },
  { key: 'tensao_interfacial_mn_m', label: 'Tensão Interfacial', unit: 'mN/m', norm: 'NBR 6234' },
  { key: 'fator_potencia_pct', label: 'Fator de Potência', unit: '%', norm: 'NBR 12133' },
  { key: 'cor_astm', label: 'Cor', unit: 'ASTM', norm: 'NBR 14483' },
  { key: 'densidade', label: 'Densidade', unit: 'g/cm³', norm: 'NBR 7148' },
]

// Cor do quadrado no mapa: a leitura do fluido, nao a fase da execucao.
const COR_FAIXA: Record<string, string> = {
  sem: 'rgba(148,163,184,.22)',
  segue: '#10b981',
  tratar: '#d97706',
  substituir: '#dc2626',
}

function fmtDate(d?: string) { return d ? new Date(d + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '' }

function List() {
  const { user, subId, company, loading, isAdmin, alertCount, supabase } = useAuth()
  // O certificado em PDF fica com a analise. Aqui e onde todos estao
  // listados juntos, entao e o lugar mais rapido para anexar em lote.
  const [anexando, setAnexando] = useState<string | null>(null)
  const [erroCert, setErroCert] = useState('')

  async function anexar(a: any, arquivo: File | null) {
    if (!arquivo || !subId) return
    setErroCert(''); setAnexando(a.id)
    const { erro } = await anexarCertificado(supabase, {
      subscriptionId: a.subscription_id || subId,
      analiseId: a.id,
      arquivo,
    })
    if (erro) setErroCert(erro)
    else await carregar()
    setAnexando(null)
  }

  async function abrirCert(a: any) {
    const url = await abrirCertificado(supabase, a as LabAnalysis)
    if (url) window.open(url, '_blank', 'noopener')
    else setErroCert('Nao foi possivel abrir o certificado.')
  }
  const [items, setItems] = useState<any[]>([])
  const [frota, setFrota] = useState<FleetRow[]>([])
  const [trendGas, setTrendGas] = useState('h2')
  const params = useSearchParams()
  const tid = params.get('transformer')
  const router = useRouter()

  async function carregar() {
    if (!subId) return
    let q = supabase.from('lab_analyses').select('*, transformers(identificacao,numero_serie,localizacao)').eq('subscription_id', subId).order('data_coleta', { ascending: true })
    if (tid) q = q.eq('transformer_id', tid)
    const { data }: any = await q
    setItems(data || [])
    // O mapa precisa da frota inteira, nao so das maquinas que ja tem laudo:
    // o quadrado vazio e justamente a informacao que falta.
    if (!tid) setFrota(await getFleetStatus(supabase, subId))
  }

  useEffect(() => { carregar() }, [subId, tid])

  if (loading) return <div className="loading-screen"><div className="spinner" /><span className="loading-text">Carregando...</span></div>

  const timeline = [...items].reverse()          // mais recente primeiro (lista)
  const latest = items[items.length - 1]         // mais recente (topo)
  const trendPairs = items.filter((a: any) => a[trendGas] != null).map((a: any) => ({ v: Number(a[trendGas]), d: a.data_coleta }))
  const trendValues = trendPairs.map(p => p.v)
  const trendLabels = trendPairs.map(p => fmtDate(p.d))
  const tName = latest?.transformers?.identificacao || latest?.transformers?.numero_serie || 'Transformador'

  // Contexto para o chat do Duval
  let chatContext = ''
  if (tid && latest) {
    const g = (k: string) => Number(latest[k]) || 0
    const sev = calcSeverity(g('h2'), g('ch4'), g('c2h2'), g('c2h4'), g('c2h6'), g('co'), g('co2'), g('furfural'))
    chatContext = [
      `Transformador: ${tName}${latest.transformers?.localizacao ? ' — ' + latest.transformers.localizacao : ''}.`,
      `Última análise (${fmtDate(latest.data_coleta)}): H2=${g('h2')} CH4=${g('ch4')} C2H2=${g('c2h2')} C2H4=${g('c2h4')} C2H6=${g('c2h6')} CO=${g('co')} CO2=${g('co2')} Furfural=${g('furfural')} ppm. Óleo: ${latest.oil_type || 'Mineral'}.`,
      `Severidade calculada: ${sev.level} (score ${sev.score}/100, Duval ${sev.duval_code}, IEEE condição ${sev.ieee_condition}/4).`,
      `Total de análises deste ativo: ${items.length}.`,
    ].join('\n')
  }

  return (
    <div className="app-layout">
      <Sidebar email={user?.email} company={company} isAdmin={isAdmin} alertCount={alertCount} />
      <main className="main-content">
        <header className="page-header">
          <div>
            <h1 className="page-title">Análises{tid ? ' · ' + tName : ''}</h1>
            <p className="page-subtitle">{items.length} análise{items.length !== 1 ? 's' : ''}{tid ? ' deste ativo' : ''}</p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {tid && <button className="btn btn-secondary btn-sm" onClick={() => router.push('/assets/' + tid)}>Ficha do ativo</button>}
            {tid && <button className="btn btn-secondary btn-sm" onClick={() => router.push('/analyses')}>Todos os ativos</button>}
            <button className="btn btn-primary btn-sm" onClick={() => router.push('/import')}>Importar</button>
          </div>
        </header>

        <div className="page-body">
          {erroCert && (
            <div className="card" style={{padding:'12px 14px', marginBottom:'16px', color:'var(--red)', fontSize:'12px'}}>
              {erroCert}
            </div>
          )}
          {/* Mapa por faixa do fluido. A lista abaixo e cronologica e responde
              "o que chegou"; o mapa responde "como esta a frota", que e outra
              pergunta e nao cabe numa sequencia. */}
          {!tid && frota.length > 0 && (
            <MapaDaFrota
              frota={frota}
              titulo="Frota por condicao do fluido"
              explicacao={'A cor vem do ultimo laudo de cada aerogerador. Quadrado apagado e maquina ' +
                          'sem laudo nenhum — e o que o ciclo 1 existe para preencher. Clique para ver ' +
                          'as analises daquela maquina.'}
              cor={m => COR_FAIXA[m.ultima_faixa || 'sem']}
              rotulo={m => [
                m.identificacao,
                m.ultima_faixa ? FAIXA_LABEL[m.ultima_faixa] : 'sem laudo',
                m.ultima_coleta ? 'coleta ' + dataCurta(m.ultima_coleta) : '',
              ].filter(Boolean).join(' \u00b7 ')}
              destacar={m => m.ultima_faixa === 'substituir'}
              aoClicar={m => router.push('/analyses?transformer=' + m.transformer_id)}
              legenda={[
                { cor: COR_FAIXA.sem,        rotulo: 'Sem laudo' },
                { cor: COR_FAIXA.segue,      rotulo: 'Segue em operacao' },
                { cor: COR_FAIXA.tratar,     rotulo: 'Tratamento indicado' },
                { cor: COR_FAIXA.substituir, rotulo: 'Substituicao do fluido' },
              ]}
            />
          )}
          {items.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">&#9123;</div>
              <div className="empty-title">Nenhuma análise ainda</div>
              <div className="empty-text">Importe laudos DGA para ver os gases, a tendência e o diagnóstico DUVAL</div>
            </div>
          ) : (
            <>
              {/* Tendência + Agente Duval + Chat (apenas na visão de um ativo) */}
              {tid && (
                <>
                  {trendValues.length >= 2 && (
                    <div className="card" style={{ marginBottom: '16px' }}>
                      <div className="trend-head">
                        <span className="agent-title">Tendência das Análises — {GASES[GAS_KEYS.indexOf(trendGas)]} (ppm)</span>
                        <div className="gas-pills">
                          {GAS_KEYS.map((k, i) => (
                            <button key={k} className={'gas-pill' + (trendGas === k ? ' active' : '')} onClick={() => setTrendGas(k)}>{GASES[i]}</button>
                          ))}
                        </div>
                      </div>
                      <TrendChart values={trendValues} labels={trendLabels} color={gasColors[trendGas]} />
                      <div className="trend-stats">
                        <div className="trend-stat"><div className="k">Primeira</div><div className="v">{trendValues[0]} <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>ppm</span></div><div className="d">{trendLabels[0]}</div></div>
                        <div className="trend-stat"><div className="k">Atual</div><div className="v" style={{ color: gasColors[trendGas] }}>{trendValues[trendValues.length - 1]} <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>ppm</span></div><div className="d">{trendLabels[trendLabels.length - 1]}</div></div>
                      </div>
                    </div>
                  )}
                  {trendValues.length < 2 && (
                    <div className="card" style={{ marginBottom: '16px' }}>
                      <div className="trend-head"><span className="agent-title">Curva de Tendência</span></div>
                      <div style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.6 }}>
                        A curva de evolução dos gases aparece com <b>2 ou mais análises deste ativo</b> em datas diferentes. Este ativo tem <b>{items.length}</b> análise{items.length !== 1 ? 's' : ''}. Importe um novo laudo com o <b>mesmo número de série</b> para visualizar a tendência.
                      </div>
                    </div>
                  )}
                  {latest && (
                    <div className="two-col" style={{ marginBottom: '16px' }}>
                      <AgentDuval analysis={latest} />
                      <DuvalChat context={chatContext} suggestions={['Por que a severidade está assim?', 'O que fazer agora?', 'Qual a tendência do C2H2?']} />
                    </div>
                  )}
                </>
              )}

              {!tid && (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px', padding: '10px 12px', background: 'var(--accent-soft)', borderRadius: '8px' }}>
                  Dica: clique no <b>nome de um ativo</b> abaixo para abrir a curva de tendência, o painel do Agente Duval e o chat daquele transformador.
                </div>
              )}

              {/* Timeline de análises */}
              {timeline.map((a, idx) => {
                const vals = GAS_KEYS.map(k => a[k])
                const prev = idx < timeline.length - 1 ? timeline[idx + 1] : null
                return (
                  <div key={a.id} className="card" style={{ marginBottom: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px', gap: '12px' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '14px', fontWeight: '600', marginBottom: '4px' }}>
                          {tid ? (a.transformers?.identificacao || a.transformers?.numero_serie || 'Transformador') : (
                            <button style={{ background: 'none', border: 'none', color: 'var(--accent-text)', cursor: 'pointer', fontSize: '14px', fontWeight: '600', padding: 0 }} onClick={() => router.push('/analyses?transformer=' + a.transformer_id)}>
                              {a.transformers?.identificacao || a.transformers?.numero_serie || 'Transformador'}
                            </button>
                          )}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                          <span>Laudo {a.numero_laudo || '-'}</span>
                          <span>{a.laboratorio || '-'}</span>
                          {a.data_coleta && <span>{fmtDate(a.data_coleta)}</span>}
                          <span>{a.oil_type || 'Mineral'}</span>
                        </div>
                      </div>
                      {a.severity && <span className={'badge badge-' + a.severity} style={{ flexShrink: 0 }}>{a.severity}</span>}
                    </div>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: '8px' }}>Cromatografia (DGA)</div>
                    <div className="gas-grid">
                      {GASES.map((gname, i) => {
                        const v = vals[i]; const pv = prev ? prev[GAS_KEYS[i]] : null
                        const delta = (v != null && pv != null) ? v - pv : null
                        const hi = v != null && ((gname === 'C2H2' && v > 1) || (gname === 'H2' && v > 150) || (gname === 'CH4' && v > 130))
                        return (
                          <div key={gname} className="gas-cell" style={hi ? { borderColor: 'rgba(220,38,38,.35)' } : {}}>
                            <div className="gas-name">{gname}</div>
                            <div className="gas-value" style={{ color: v != null ? (hi ? '#dc2626' : 'var(--text)') : 'var(--text-dim)' }}>{v != null ? v : '-'}</div>
                            {v != null && <div className="gas-unit">ppm</div>}
                            {delta != null && delta !== 0 && <div style={{ fontSize: '9px', marginTop: '3px', color: delta > 0 ? '#dc2626' : '#059669', fontWeight: '600' }}>{delta > 0 ? '+' : ''}{delta.toFixed(0)}</div>}
                          </div>
                        )
                      })}
                    </div>
                    {FQ_FIELDS.some(f => a[f.key] != null) && (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '14px', marginBottom: '8px' }}>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.05em' }}>Físico-Química</div>
                          {a.oil_quality_status && <span className={'badge badge-' + (a.oil_quality_status === 'bom' ? 'normal' : a.oil_quality_status === 'atencao' ? 'medium' : 'critical')} style={{ fontSize: '10px' }}>{a.oil_quality_status}</span>}
                        </div>
                        <div className="gas-grid">
                          {FQ_FIELDS.map(f => {
                            const v = a[f.key]
                            const isIssue = a.oil_quality_issues && v != null && a.oil_quality_issues.includes(f.norm)
                            return (
                              <div key={f.key} className="gas-cell" style={isIssue ? { borderColor: 'rgba(220,38,38,.35)' } : {}}>
                                <div className="gas-name">{f.label}</div>
                                <div className="gas-value" style={{ color: v != null ? (isIssue ? '#dc2626' : 'var(--text)') : 'var(--text-dim)' }}>{v != null ? v : '-'}</div>
                                {v != null && <div className="gas-unit">{f.unit}</div>}
                              </div>
                            )
                          })}
                        </div>
                        {a.oil_quality_issues && (
                          <div style={{ fontSize: '11px', color: '#d97706', marginTop: '8px', lineHeight: 1.5 }}>{a.oil_quality_issues.split(' | ').join(' • ')}</div>
                        )}
                      </>
                    )}
                    {!tid && a.diagnostic && (
                      <div className="diagnostic-box">
                        <div className="diagnostic-label">Parecer DUVAL</div>
                        <div className="diagnostic-text">{a.diagnostic}</div>
                      </div>
                    )}
                    {a.parecer_laboratorio && (
                      <div className="diagnostic-box">
                        <div className="diagnostic-label">Parecer do laboratorio{a.laboratorio ? ' · ' + a.laboratorio : ''}</div>
                        <div className="diagnostic-text">{a.parecer_laboratorio}</div>
                      </div>
                    )}

                    {/* O PDF original do certificado, guardado junto da analise */}
                    <div style={{display:'flex', alignItems:'center', gap:'10px', flexWrap:'wrap',
                                 marginTop:'12px', paddingTop:'12px', borderTop:'1px solid var(--border)'}}>
                      <span style={{fontSize:'11px', color:'var(--text-muted)'}}>Certificado em PDF</span>
                      {a.arquivo_path ? (
                        <>
                          <button className="btn btn-secondary btn-sm" onClick={() => abrirCert(a)}>
                            Abrir {a.numero_laudo ? 'laudo ' + a.numero_laudo : 'certificado'}
                          </button>
                          <span style={{fontSize:'11px', color:'var(--text-dim)'}}>{a.arquivo_nome}</span>
                        </>
                      ) : (
                        <label className="btn btn-secondary btn-sm" style={{cursor:'pointer', margin:0}}>
                          {anexando === a.id ? 'Enviando...' : 'Anexar o PDF'}
                          <input
                            type="file"
                            accept="application/pdf"
                            style={{display:'none'}}
                            disabled={anexando === a.id}
                            onChange={e => anexar(a, e.target.files && e.target.files[0] ? e.target.files[0] : null)}
                          />
                        </label>
                      )}
                    </div>
                  </div>
                )
              })}
            </>
          )}
        </div>
      </main>
    </div>
  )
}

export default function Analyses() {
  return (
    <Suspense fallback={<div className="loading-screen"><div className="spinner" /><span className="loading-text">Carregando...</span></div>}>
      <List />
    </Suspense>
  )
}
