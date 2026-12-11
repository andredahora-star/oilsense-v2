'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import Sidebar from '@/components/Sidebar'
import {
  getIntervention, setEstado, responderChecklist,
  ESTADOS, ESTADO_LABEL, ESTADO_DONO, faseDoEstado, COR_FASE, dataCurta,
  type Estado, type Intervention, type ChecklistItem, type Repair, type StateEvent,
} from '@/lib/interventions'

export default function InterventionDetail({ params }: { params: { id: string } }) {
  const { user, subId, company, loading, isAdmin, alertCount, supabase } = useAuth()
  const [intervencao, setIntervencao] = useState<Intervention|null>(null)
  const [checklist, setChecklist] = useState<ChecklistItem[]>([])
  const [reparos, setReparos] = useState<Repair[]>([])
  const [eventos, setEventos] = useState<StateEvent[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const router = useRouter()

  async function recarregar() {
    const r = await getIntervention(supabase, params.id)
    setIntervencao(r.intervencao)
    setChecklist(r.checklist)
    setReparos(r.reparos)
    setEventos(r.eventos)
    setCarregando(false)
  }

  useEffect(() => { if (subId) recarregar() }, [subId, params.id])

  async function mudarEstado(novo: Estado) {
    setSalvando(true); setErro('')
    const { error } = await setEstado(supabase, params.id, novo)
    if (error) setErro('Nao foi possivel mudar o estado: ' + error.message)
    await recarregar()
    setSalvando(false)
  }

  async function responder(item: ChecklistItem, resposta: ChecklistItem['resposta']) {
    setErro('')
    const { error } = await responderChecklist(supabase, item.id, resposta, item.observacao || undefined)
    if (error) setErro('Nao foi possivel salvar a resposta: ' + error.message)
    await recarregar()
  }

  if (loading || carregando) {
    return <div className="loading-screen"><div className="spinner"/><span className="loading-text">Carregando...</span></div>
  }

  if (!intervencao) {
    return (
      <div className="app-layout">
        <Sidebar email={user?.email} company={company} isAdmin={isAdmin} alertCount={alertCount} />
        <main className="main-content">
          <div className="page-body">
            <div className="empty-state">
              <div className="empty-title">Intervencao nao encontrada</div>
              <div className="empty-text">Ela pode ter sido removida, ou e de outra conta</div>
              <button className="btn btn-secondary btn-sm" style={{marginTop:'14px'}} onClick={() => router.push('/interventions')}>
                Voltar
              </button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  const respondidos = checklist.filter(c => c.resposta).length
  const blocos = checklist
    .map(c => c.bloco)
    .filter((b, i, todos) => todos.indexOf(b) === i)
  const equipe = Array.isArray(intervencao.equipe) ? intervencao.equipe : []

  return (
    <div className="app-layout">
      <Sidebar email={user?.email} company={company} isAdmin={isAdmin} alertCount={alertCount} />
      <main className="main-content">
        <header className="page-header">
          <div>
            <h1 className="page-title">{intervencao.tag_wtg}</h1>
            <p className="page-subtitle">
              {intervencao.codigo}
              {intervencao.numero_pt ? ' - PT ' + intervencao.numero_pt : ''}
              {intervencao.parque ? ' - ' + intervencao.parque : ''}
            </p>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={() => router.push('/interventions')}>Voltar</button>
        </header>

        <div className="page-body">
          {erro && (
            <div className="card" style={{padding:'12px 14px', marginBottom:'16px', color:'var(--red)', fontSize:'12px'}}>
              {erro}
            </div>
          )}

          {/* Estado atual e mudanca */}
          <div className="card" style={{padding:'18px', marginBottom:'20px'}}>
            <div style={{display:'flex', alignItems:'center', gap:'12px', flexWrap:'wrap'}}>
              <div style={{
                width:'10px', height:'36px', borderRadius:'5px',
                background: COR_FASE[faseDoEstado(intervencao.estado)],
              }} />
              <div style={{flex:'1 1 200px'}}>
                <div style={{fontSize:'15px', fontWeight:600}}>{ESTADO_LABEL[intervencao.estado]}</div>
                <div style={{fontSize:'11px', color:'var(--text-muted)'}}>
                  Responsavel: {ESTADO_DONO[intervencao.estado]} - desde {dataCurta(intervencao.estado_em)}
                </div>
              </div>
              <select
                className="input select"
                style={{flex:'0 0 230px'}}
                value={intervencao.estado}
                disabled={salvando}
                onChange={e => mudarEstado(e.target.value as Estado)}
              >
                {ESTADOS.map(e => <option key={e} value={e}>{ESTADO_LABEL[e]}</option>)}
              </select>
            </div>

            <div style={{display:'flex', gap:'24px', flexWrap:'wrap', marginTop:'16px', fontSize:'12px'}}>
              <div>
                <div style={{color:'var(--text-muted)', fontSize:'11px'}}>Programada</div>
                {dataCurta(intervencao.programada_para)}
              </div>
              <div>
                <div style={{color:'var(--text-muted)', fontSize:'11px'}}>Iniciada</div>
                {dataCurta(intervencao.iniciada_em)}
              </div>
              <div>
                <div style={{color:'var(--text-muted)', fontSize:'11px'}}>Concluida</div>
                {dataCurta(intervencao.concluida_em)}
              </div>
              <div style={{flex:'1 1 180px'}}>
                <div style={{color:'var(--text-muted)', fontSize:'11px'}}>Equipe</div>
                {equipe.length ? equipe.join(', ') : '--'}
              </div>
            </div>

            {intervencao.observacoes && (
              <div style={{marginTop:'16px', fontSize:'12px', color:'var(--text-muted)', lineHeight:1.5}}>
                {intervencao.observacoes}
              </div>
            )}
          </div>

          <div className="two-col">
            {/* Checklist */}
            <div className="card" style={{padding:'18px'}}>
              <div style={{fontSize:'13px', fontWeight:600, marginBottom:'2px'}}>
                Checklist de campo
              </div>
              <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'14px'}}>
                {respondidos} de {checklist.length} respondidos
              </div>

              {blocos.map(bloco => (
                <div key={bloco} style={{marginBottom:'16px'}}>
                  <div style={{fontSize:'11px', textTransform:'uppercase', letterSpacing:'.04em', color:'var(--text-dim)', marginBottom:'8px'}}>
                    {bloco}
                  </div>
                  {checklist.filter(c => c.bloco === bloco).map(c => (
                    <div key={c.id} style={{padding:'10px 0', borderTop:'1px solid var(--border)'}}>
                      <div style={{fontSize:'12px', lineHeight:1.45, marginBottom:'8px'}}>
                        <span style={{color:'var(--text-dim)', marginRight:'6px'}}>{c.item}</span>
                        {c.pergunta}
                      </div>
                      <div style={{display:'flex', gap:'6px'}}>
                        {([
                          {v:'sim', l:'Sim'},
                          {v:'nao', l:'Nao'},
                          {v:'nao_aplicavel', l:'N/A'},
                        ] as const).map(op => (
                          <button
                            key={op.v}
                            className={'btn btn-sm ' + (c.resposta === op.v ? 'btn-primary' : 'btn-secondary')}
                            onClick={() => responder(c, op.v)}
                          >
                            {op.l}
                          </button>
                        ))}
                      </div>
                      {c.observacao && (
                        <div style={{fontSize:'11px', color:'var(--text-muted)', marginTop:'6px'}}>{c.observacao}</div>
                      )}
                    </div>
                  ))}
                </div>
              ))}

              {checklist.length === 0 && (
                <div style={{fontSize:'12px', color:'var(--text-muted)'}}>Sem itens de checklist.</div>
              )}
            </div>

            <div>
              {/* Reparos */}
              <div className="card" style={{padding:'18px', marginBottom:'16px'}}>
                <div style={{fontSize:'13px', fontWeight:600, marginBottom:'14px'}}>Pontos estancados</div>
                {reparos.length === 0 ? (
                  <div style={{fontSize:'12px', color:'var(--text-muted)'}}>Nenhum reparo registrado.</div>
                ) : reparos.map(r => (
                  <div key={r.id} style={{paddingBottom:'12px', marginBottom:'12px', borderBottom:'1px solid var(--border)'}}>
                    <div style={{fontSize:'12px', fontWeight:600}}>{r.local}</div>
                    {r.descricao && (
                      <div style={{fontSize:'11px', color:'var(--text-muted)', marginTop:'4px', lineHeight:1.45}}>{r.descricao}</div>
                    )}
                    <div style={{fontSize:'11px', color:'var(--text-muted)', marginTop:'6px'}}>
                      Curado: {dataCurta(r.curado_em)} - Estanqueidade:{' '}
                      {r.estanqueidade_ok === null ? 'a testar' : r.estanqueidade_ok ? 'aprovada' : 'reprovada'}
                      {r.reinspecionar_ate ? ' - reinspecionar ate ' + dataCurta(r.reinspecionar_ate) : ''}
                    </div>
                  </div>
                ))}
              </div>

              {/* Trilha de estados */}
              <div className="card" style={{padding:'18px'}}>
                <div style={{fontSize:'13px', fontWeight:600, marginBottom:'2px'}}>Trilha</div>
                <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'14px'}}>
                  Cada mudanca de estado, com a data em que aconteceu.
                </div>
                {eventos.map(ev => (
                  <div key={ev.id} style={{display:'flex', gap:'10px', alignItems:'flex-start', padding:'7px 0'}}>
                    <div style={{
                      width:'8px', height:'8px', borderRadius:'50%', marginTop:'5px', flexShrink:0,
                      background: COR_FASE[faseDoEstado(ev.para)],
                    }} />
                    <div style={{flex:1, minWidth:0}}>
                      <div style={{fontSize:'12px'}}>{ESTADO_LABEL[ev.para as Estado] || ev.para}</div>
                      <div style={{fontSize:'11px', color:'var(--text-muted)'}}>
                        {dataCurta(ev.mudou_em)}
                        {ev.de ? ' - veio de ' + (ESTADO_LABEL[ev.de as Estado] || ev.de) : ' - abertura'}
                      </div>
                      {ev.nota && <div style={{fontSize:'11px', color:'var(--text-muted)'}}>{ev.nota}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
