'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import Sidebar from '@/components/Sidebar'
import {
  getFleetStatus, agruparPorCircuito, faseDoEstado, COR_FASE,
  ESTADO_LABEL, ESTADO_DONO, FAIXA_LABEL, FAIXA_BADGE, dataCurta,
  type FleetRow,
} from '@/lib/interventions'

export default function Interventions() {
  const { user, subId, company, loading, isAdmin, alertCount, supabase } = useAuth()
  const [frota, setFrota] = useState<FleetRow[]>([])
  const [search, setSearch] = useState('')
  const [filtro, setFiltro] = useState('todas')
  const [carregando, setCarregando] = useState(true)
  const router = useRouter()

  useEffect(() => {
    if (!subId) return
    getFleetStatus(supabase, subId).then(linhas => { setFrota(linhas); setCarregando(false) })
  }, [subId])

  if (loading) return <div className="loading-screen"><div className="spinner"/><span className="loading-text">Carregando...</span></div>

  const emPrograma = frota.filter(m => m.estado !== 'nao_programado')
  const fechadas   = frota.filter(m => m.estado === 'dossie_fechado')
  const comLaudo   = frota.filter(m => m.ultima_coleta)
  const circuitos  = agruparPorCircuito(frota)
  const temCircuito = frota.some(m => m.circuito)

  const visiveis = frota.filter(m => {
    const texto = (m.identificacao || '') + ' ' + (m.numero_serie || '') + ' ' + (m.circuito || '')
    if (search && !texto.toLowerCase().includes(search.toLowerCase())) return false
    if (filtro === 'programa')  return m.estado !== 'nao_programado'
    if (filtro === 'parada')    return m.estado === 'nao_programado'
    if (filtro === 'fechada')   return m.estado === 'dossie_fechado'
    return true
  })

  return (
    <div className="app-layout">
      <Sidebar email={user?.email} company={company} isAdmin={isAdmin} alertCount={alertCount} />
      <main className="main-content">
        <header className="page-header">
          <div>
            <h1 className="page-title">Intervencoes</h1>
            <p className="page-subtitle">
              {frota.length} aerogerador{frota.length !== 1 ? 'es' : ''} no cadastro
              {emPrograma.length > 0
                ? ` - ${emPrograma.length} em programa`
                : ' - nenhum em programa ainda'}
            </p>
          </div>
        </header>

        <div className="page-body">
          <div className="stat-grid" style={{marginBottom:'20px'}}>
            {[
              {l:'Aerogeradores', v:frota.length,          c:'var(--text)'},
              {l:'Em programa',   v:emPrograma.length,     c:'var(--yellow)'},
              {l:'Com laudo',     v:comLaudo.length,       c:'var(--blue)'},
              {l:'Dossie fechado',v:fechadas.length,       c:'var(--accent)'},
            ].map(s => (
              <div key={s.l} className="stat-card" style={{padding:'14px 18px'}}>
                <div className="stat-value" style={{fontSize:'24px', color:s.c}}>{s.v}</div>
                <div className="stat-label">{s.l}</div>
              </div>
            ))}
          </div>

          {temCircuito && (
            <div className="card" style={{marginBottom:'20px', padding:'18px'}}>
              <div style={{fontSize:'13px', fontWeight:600, marginBottom:'4px'}}>Mapa da frota</div>
              <div style={{fontSize:'12px', color:'var(--text-muted)', marginBottom:'14px'}}>
                Um quadrado por aerogerador, uma linha por circuito. O circuito e a unidade de campanha:
                a equipe sobe uma vez e atende as maquinas todas.
              </div>

              {circuitos.map(({circuito, maquinas}) => (
                <div key={circuito} style={{display:'flex', alignItems:'center', gap:'8px', marginBottom:'4px'}}>
                  <div style={{flex:'0 0 46px', textAlign:'right', fontSize:'11px', color:'var(--text-muted)'}}>
                    {circuito}
                  </div>
                  <div style={{display:'flex', gap:'3px', flex:1, minWidth:0}}>
                    {maquinas.map(m => (
                      <div
                        key={m.transformer_id}
                        title={`${m.identificacao} - ${ESTADO_LABEL[m.estado] || m.estado}`}
                        onClick={() => m.intervention_id && router.push('/interventions/' + m.intervention_id)}
                        style={{
                          flex:1, minWidth:0, aspectRatio:'1 / 1', borderRadius:'2px',
                          background: COR_FASE[faseDoEstado(m.estado)],
                          cursor: m.intervention_id ? 'pointer' : 'default',
                        }}
                      />
                    ))}
                  </div>
                </div>
              ))}

              <div style={{display:'flex', flexWrap:'wrap', gap:'14px', marginTop:'14px', fontSize:'11px', color:'var(--text-muted)'}}>
                {[
                  {c:COR_FASE.parado,      l:'Nao programado'},
                  {c:COR_FASE.campo,       l:'Em campo'},
                  {c:COR_FASE.laboratorio, l:'Em laboratorio'},
                  {c:COR_FASE.fechado,     l:'Dossie fechado'},
                ].map(s => (
                  <span key={s.l} style={{display:'inline-flex', alignItems:'center', gap:'6px'}}>
                    <i style={{width:'11px', height:'11px', borderRadius:'2px', background:s.c, display:'inline-block'}} />
                    {s.l}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div style={{display:'flex', gap:'10px', marginBottom:'16px', flexWrap:'wrap'}}>
            <input
              className="input"
              style={{flex:'1 1 240px'}}
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por TAG, serie ou circuito..."
            />
            <select className="input select" style={{flex:'0 0 190px'}} value={filtro} onChange={e => setFiltro(e.target.value)}>
              <option value="todas">Todas</option>
              <option value="programa">Em programa</option>
              <option value="parada">Nao programadas</option>
              <option value="fechada">Dossie fechado</option>
            </select>
          </div>

          {carregando ? (
            <div className="empty-state"><div className="empty-title">Carregando frota...</div></div>
          ) : visiveis.length === 0 ? (
            <div className="empty-state">
              <div className="empty-title">Nenhum resultado</div>
              <div className="empty-text">Ajuste a busca ou o filtro</div>
            </div>
          ) : visiveis.map(m => (
            <div
              key={m.transformer_id}
              className="row-item"
              style={{cursor: m.intervention_id ? 'pointer' : 'default'}}
              onClick={() => m.intervention_id && router.push('/interventions/' + m.intervention_id)}
            >
              <div style={{
                width:'8px', height:'34px', borderRadius:'4px', flexShrink:0,
                background: COR_FASE[faseDoEstado(m.estado)],
              }} />

              <div style={{flex:1, minWidth:0}}>
                <div style={{fontSize:'13px', fontWeight:600}}>{m.identificacao || '--'}</div>
                <div style={{fontSize:'11px', color:'var(--text-muted)'}}>
                  {m.numero_serie ? 'Serie ' + m.numero_serie : 'Serie a ler na placa'}
                  {m.circuito ? ' - Circuito ' + m.circuito : ''}
                  {m.intervention_codigo ? ' - ' + m.intervention_codigo : ''}
                </div>
              </div>

              <div style={{flex:'0 0 auto', textAlign:'right'}}>
                <div style={{fontSize:'12px'}}>{ESTADO_LABEL[m.estado] || m.estado}</div>
                <div style={{fontSize:'11px', color:'var(--text-muted)'}}>
                  {m.estado === 'nao_programado'
                    ? 'aguarda programacao'
                    : `${ESTADO_DONO[m.estado]} - desde ${dataCurta(m.estado_em)}`}
                </div>
              </div>

              {m.ultima_faixa && (
                <span className={'badge ' + FAIXA_BADGE[m.ultima_faixa]} style={{flexShrink:0}}>
                  {FAIXA_LABEL[m.ultima_faixa]}
                </span>
              )}
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}
