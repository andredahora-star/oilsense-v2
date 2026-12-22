'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import Sidebar from '@/components/Sidebar'
import {
  getFleetStatus, agruparPorCircuito, faseDoEstado, COR_FASE,
  ESTADO_LABEL, ESTADO_DONO, FAIXA_LABEL, FAIXA_BADGE, dataCurta,
  criarIntervencao,
  type FleetRow,
} from '@/lib/interventions'

// Cada quadrado do mapa e um aerogerador, e clicar nele abre a ficha daquele
// ativo. Antes so abria quando ja existia intervencao — ou seja, em 2 das 121.
function Turbina() {
  return (
    <svg viewBox="0 0 24 24" width="58%" height="58%" fill="none"
         style={{color:'rgba(255,255,255,.82)', pointerEvents:'none'}} aria-hidden="true">
      <path d="M12 12.6V21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
      <path d="M12 11V3.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
      <path d="M13.2 12.2l6.6 3.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
      <path d="M10.8 12.2l-6.6 3.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
      <circle cx="12" cy="11.9" r="1.5" fill="currentColor"/>
    </svg>
  )
}

export default function Interventions() {
  const { user, subId, company, loading, isAdmin, alertCount, supabase } = useAuth()
  const [frota, setFrota] = useState<FleetRow[]>([])
  const [search, setSearch] = useState('')
  const [filtro, setFiltro] = useState('todas')
  const [carregando, setCarregando] = useState(true)
  const [abrindo, setAbrindo] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [novaTag, setNovaTag] = useState('')
  const [novaData, setNovaData] = useState('')
  const [novaEquipe, setNovaEquipe] = useState('')
  const [novaPt, setNovaPt] = useState('')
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

  async function abrirIntervencao() {
    const maquina = frota.find(m => m.identificacao === novaTag)
    if (!maquina) { setErro('Escolha o aerogerador.'); return }
    if (!novaData) { setErro('Informe a data programada.'); return }
    setSalvando(true); setErro('')
    const { id, erro: falha } = await criarIntervencao(supabase, {
      subscriptionId: maquina.subscription_id,
      transformerId: maquina.transformer_id,
      tag: maquina.identificacao || '',
      parque: maquina.localizacao,
      programadaPara: novaData,
      equipe: novaEquipe.split(',').map(x => x.trim()).filter(Boolean),
      numeroPt: novaPt.trim(),
    })
    setSalvando(false)
    if (falha || !id) { setErro(falha || 'Falha ao abrir.'); return }
    router.push('/interventions/' + id)
  }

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
          <button className="btn btn-primary btn-sm" onClick={() => { setAbrindo(!abrindo); setErro('') }}>
            {abrindo ? 'Cancelar' : 'Nova intervencao'}
          </button>
        </header>

        <div className="page-body">
          {abrindo && (
            <div className="card" style={{padding:'18px', marginBottom:'20px'}}>
              <div style={{fontSize:'13px', fontWeight:600, marginBottom:'2px'}}>Abrir intervencao</div>
              <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'14px'}}>
                A intervencao nasce no estado programado e ja recebe o checklist do procedimento
                PO-OS-CL-001. Os blocos condicionais entram depois, se o achado aparecer.
              </div>

              <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(180px, 1fr))', gap:'10px'}}>
                <div>
                  <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'4px'}}>Aerogerador</div>
                  <select className="input select" value={novaTag} onChange={e => setNovaTag(e.target.value)}>
                    <option value="">Escolha...</option>
                    {frota.map(m => (
                      <option key={m.transformer_id} value={m.identificacao || ''}>{m.identificacao}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'4px'}}>Data programada</div>
                  <input type="date" className="input" value={novaData} onChange={e => setNovaData(e.target.value)} />
                </div>
                <div>
                  <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'4px'}}>Equipe</div>
                  <input className="input" value={novaEquipe} onChange={e => setNovaEquipe(e.target.value)} placeholder="Nomes separados por virgula" />
                </div>
                <div>
                  <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'4px'}}>PT (opcional)</div>
                  <input className="input" value={novaPt} onChange={e => setNovaPt(e.target.value)} placeholder="PT-0000" />
                </div>
              </div>

              <div style={{display:'flex', alignItems:'center', gap:'12px', marginTop:'14px', flexWrap:'wrap'}}>
                <button className="btn btn-primary btn-sm" disabled={salvando} onClick={abrirIntervencao}>
                  {salvando ? 'Abrindo...' : 'Abrir e aplicar checklist'}
                </button>
                {erro && <span style={{fontSize:'12px', color:'var(--red)'}}>{erro}</span>}
              </div>
            </div>
          )}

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
                a equipe sobe uma vez e atende as maquinas todas. Clique em qualquer aerogerador
                para abrir a ficha dele; a borda vermelha marca fluido fora de criterio.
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
                        title={[
                          m.identificacao,
                          ESTADO_LABEL[m.estado] || m.estado,
                          m.ultima_faixa ? 'fluido: ' + FAIXA_LABEL[m.ultima_faixa] : 'sem laudo',
                          m.pontos_estancados > 0 ? m.pontos_estancados + ' ponto(s) estancado(s)' : '',
                        ].filter(Boolean).join(' · ')}
                        onClick={() => router.push('/assets/' + m.transformer_id)}
                        style={{
                          flex:1, minWidth:0, aspectRatio:'1 / 1', borderRadius:'3px',
                          background: COR_FASE[faseDoEstado(m.estado)],
                          cursor:'pointer', position:'relative',
                          display:'flex', alignItems:'center', justifyContent:'center',
                          outline: m.ultima_faixa && m.ultima_faixa !== 'segue' ? '2px solid var(--red)' : 'none',
                          outlineOffset:'-2px',
                        }}
                      >
                        <Turbina />
                      </div>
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
              style={{cursor:'pointer'}}
              // Com intervencao aberta, a linha leva ao dossie dela. Sem
              // intervencao, leva a ficha do ativo — nunca para em lugar nenhum.
              onClick={() => router.push(m.intervention_id
                ? '/interventions/' + m.intervention_id
                : '/assets/' + m.transformer_id)}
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
