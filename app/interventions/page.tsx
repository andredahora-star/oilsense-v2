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
import MapaDaFrota from '@/components/MapaDaFrota'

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
            <MapaDaFrota
              frota={frota}
              titulo="Mapa da frota"
              explicacao={'Um quadrado por aerogerador, uma linha por circuito. O circuito e a unidade de ' +
                          'campanha: a equipe sobe uma vez e atende as maquinas todas. Clique em qualquer ' +
                          'aerogerador para abrir a ficha dele; a borda vermelha marca fluido fora de criterio.'}
              cor={m => COR_FASE[faseDoEstado(m.estado)]}
              rotulo={m => [
                m.identificacao,
                ESTADO_LABEL[m.estado] || m.estado,
                m.ultima_faixa ? 'fluido: ' + FAIXA_LABEL[m.ultima_faixa] : 'sem laudo',
                m.pontos_estancados > 0 ? m.pontos_estancados + ' ponto(s) estancado(s)' : '',
              ].filter(Boolean).join(' \u00b7 ')}
              destacar={m => !!m.ultima_faixa && m.ultima_faixa !== 'segue'}
              aoClicar={m => router.push('/assets/' + m.transformer_id)}
              legenda={[
                { cor: COR_FASE.parado,      rotulo: 'Nao programado' },
                { cor: COR_FASE.campo,       rotulo: 'Em campo' },
                { cor: COR_FASE.laboratorio, rotulo: 'Em laboratorio' },
                { cor: COR_FASE.fechado,     rotulo: 'Dossie fechado' },
              ]}
            />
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
