'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import Sidebar from '@/components/Sidebar'
import {
  getFleetStatus, agruparPorCircuito, dataCurta,
  FAIXA_LABEL, FAIXA_BADGE,
  type FleetRow,
} from '@/lib/interventions'

// ---------------------------------------------------------------------
// Plano de manutencao — ciclo 1
//
// No ciclo 1 a ordem nao sai da condicao das maquinas, porque quase
// nenhuma tem laudo ainda. Sai da logistica: a mobilizacao nao se repete
// dentro da mesma campanha, entao o circuito inteiro sai mais barato por
// aerogerador do que maquinas soltas. A excecao e a maquina com pendencia
// aberta — essa fura a ordem, e arrasta o circuito dela para a frente.
// ---------------------------------------------------------------------

const MOBILIZACAO = 19000     // por campanha, nao por maquina
const POR_WTG = 12500         // intervencao completa de 2 dias

export default function Plano() {
  const { user, subId, company, loading, isAdmin, alertCount, supabase } = useAuth()
  const [frota, setFrota] = useState<FleetRow[]>([])
  const [carregando, setCarregando] = useState(true)
  const router = useRouter()

  useEffect(() => {
    if (!subId) return
    getFleetStatus(supabase, subId).then(f => { setFrota(f); setCarregando(false) })
  }, [subId])

  if (loading || carregando) {
    return <div className="loading-screen"><div className="spinner"/><span className="loading-text">Carregando...</span></div>
  }

  const total = frota.length
  const comBase = frota.filter(m => m.ultima_faixa).length
  const aTratar = frota.filter(m => m.ultima_faixa === 'tratar')
  const aSubstituir = frota.filter(m => m.ultima_faixa === 'substituir')
  const pendencias = frota.filter(m => m.pontos_estancados > 0)

  // Fila de excecao: tudo que fura a ordem logistica por ter assunto aberto.
  const excecoes: { maquina: FleetRow; motivo: string }[] = []
  frota.forEach(m => {
    if (m.ultima_faixa === 'substituir') excecoes.push({ maquina: m, motivo: 'Caracterizacao indica substituicao do fluido' })
    else if (m.ultima_faixa === 'tratar') excecoes.push({ maquina: m, motivo: 'Laudo fora de criterio — tratamento indicado' })
    else if (m.pontos_estancados > 0) excecoes.push({ maquina: m, motivo: m.pontos_estancados + ' ponto(s) estancado(s) — reparo a confirmar' })
  })

  const circuitos = agruparPorCircuito(frota)
  const comExcecao: Record<string, number> = {}
  excecoes.forEach(e => {
    const c = e.maquina.circuito || 'Sem circuito'
    comExcecao[c] = (comExcecao[c] || 0) + 1
  })

  // Ordem das campanhas: circuito com pendencia aberta primeiro — a visita
  // ja esta justificada, e a mesma mobilizacao cobre o circuito inteiro.
  const campanhas = circuitos.slice().sort((a, b) => {
    const ea = comExcecao[a.circuito] || 0
    const eb = comExcecao[b.circuito] || 0
    if (ea !== eb) return eb - ea
    return 0
  })

  const brl = (v: number) => 'R$ ' + v.toLocaleString('pt-BR')
  const pct = total ? Math.round((comBase / total) * 100) : 0

  return (
    <div className="app-layout">
      <Sidebar email={user?.email} company={company} isAdmin={isAdmin} alertCount={alertCount} />
      <main className="main-content">
        <header className="page-header">
          <div>
            <h1 className="page-title">Plano de manutencao</h1>
            <p className="page-subtitle">Ciclo 1 — cobertura da frota e ordem das campanhas</p>
          </div>
        </header>

        <div className="page-body">

          <div className="stat-grid" style={{marginBottom:'20px'}}>
            <div className="stat-card">
              <div className="stat-value">{comBase}<span style={{fontSize:'16px',color:'var(--text-muted)'}}> / {total}</span></div>
              <div className="stat-label">Com linha de base</div>
            </div>
            <div className="stat-card">
              <div className="stat-value" style={{color:'var(--text-muted)'}}>{total - comBase}</div>
              <div className="stat-label">Sem laudo</div>
            </div>
            <div className="stat-card">
              <div className="stat-value" style={{color:'var(--yellow)'}}>{aTratar.length}</div>
              <div className="stat-label">Tratamento indicado</div>
            </div>
            <div className="stat-card">
              <div className="stat-value" style={{color:'var(--red)'}}>{aSubstituir.length + pendencias.length}</div>
              <div className="stat-label">Substituicao ou reparo aberto</div>
            </div>
          </div>

          <div className="card" style={{marginBottom:'20px'}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',marginBottom:'8px'}}>
              <strong style={{fontSize:'14px'}}>Cobertura do ciclo 1</strong>
              <span style={{fontSize:'12px',color:'var(--text-muted)'}}>{pct}% da frota medida</span>
            </div>
            <div className="health-bar-wrap"><div className="health-bar-fill" style={{width:pct+'%', background:'var(--accent)'}} /></div>
            <p style={{fontSize:'12px',color:'var(--text-muted)',marginTop:'10px',marginBottom:0}}>
              O ciclo 1 nao e um plano de condicao — e um plano de cobertura. Enquanto
              houver maquina sem laudo, a priorizacao da frota e estimativa. Cada
              aerogerador medido tira uma unidade dessa incerteza.
            </p>
          </div>

          <h2 style={{fontSize:'15px',fontWeight:700,margin:'24px 0 10px'}}>Fila de excecao</h2>
          {excecoes.length === 0 ? (
            <div className="empty-state"><div className="empty-text">Nenhuma maquina com assunto aberto.</div></div>
          ) : (
            <div style={{display:'flex',flexDirection:'column',gap:'8px',marginBottom:'8px'}}>
              {excecoes.map(e => (
                <div key={e.maquina.transformer_id} className="row-item" onClick={() => router.push('/assets/' + e.maquina.transformer_id)}>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:'14px',fontWeight:600,marginBottom:'3px'}}>{e.maquina.identificacao}</div>
                    <div style={{fontSize:'12px',color:'var(--text-muted)'}}>{e.motivo}</div>
                  </div>
                  <div style={{display:'flex',alignItems:'center',gap:'10px',flexShrink:0}}>
                    {e.maquina.ultima_coleta && (
                      <span style={{fontSize:'11px',color:'var(--text-dim)'}}>{dataCurta(e.maquina.ultima_coleta)}</span>
                    )}
                    {e.maquina.ultima_faixa && (
                      <span className={'badge ' + FAIXA_BADGE[e.maquina.ultima_faixa]}>{FAIXA_LABEL[e.maquina.ultima_faixa]}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          <p style={{fontSize:'12px',color:'var(--text-muted)',marginBottom:'4px'}}>
            Estas maquinas furam a ordem logistica: a visita ja esta justificada por si.
            O circuito de cada uma sobe na fila, porque a mesma mobilizacao cobre as onze.
          </p>

          <h2 style={{fontSize:'15px',fontWeight:700,margin:'24px 0 10px'}}>Campanhas, na ordem</h2>
          <div className="card" style={{padding:0, overflow:'hidden'}}>
            <table style={{width:'100%',borderCollapse:'collapse'}}>
              <thead>
                <tr style={{background:'rgba(255,255,255,.02)'}}>
                  <th style={th}>#</th>
                  <th style={th}>Circuito</th>
                  <th style={th}>WTG</th>
                  <th style={th}>Medidas</th>
                  <th style={th}>Excecoes</th>
                  {isAdmin && <th style={{...th, textAlign:'right'}}>Custo da campanha</th>}
                  {isAdmin && <th style={{...th, textAlign:'right'}}>Por aerogerador</th>}
                </tr>
              </thead>
              <tbody>
                {campanhas.map((c, i) => {
                  const n = c.maquinas.length
                  const custo = MOBILIZACAO + n * POR_WTG
                  const medidas = c.maquinas.filter(m => m.ultima_faixa).length
                  const exc = comExcecao[c.circuito] || 0
                  return (
                    <tr key={c.circuito} style={{borderTop:'1px solid var(--border)'}}>
                      <td style={{...td, color:'var(--text-dim)'}}>{i + 1}</td>
                      <td style={{...td, fontWeight:600}}>{c.circuito}</td>
                      <td style={td}>{n}</td>
                      <td style={{...td, color: medidas ? 'var(--accent)' : 'var(--text-dim)'}}>{medidas}</td>
                      <td style={{...td, color: exc ? 'var(--yellow)' : 'var(--text-dim)'}}>{exc || '--'}</td>
                      {isAdmin && <td style={{...td, textAlign:'right'}}>{brl(custo)}</td>}
                      {isAdmin && <td style={{...td, textAlign:'right', fontWeight:600}}>{brl(Math.round(custo / n))}</td>}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {/* O custo e informacao comercial da OilSense: o cliente ve a ordem
              das campanhas e o porque dela, nao o preco. */}
          {isAdmin ? (
            <p style={{fontSize:'12px',color:'var(--text-muted)',marginTop:'10px'}}>
              Mobilizacao de {brl(MOBILIZACAO)} por campanha e {brl(POR_WTG)} por aerogerador,
              conforme a PDO 093/2026 REV02. A mobilizacao nao se repete enquanto a frente
              estiver em campo: diluida em onze maquinas ela custa {brl(Math.round(MOBILIZACAO / 11))} cada;
              numa maquina sozinha, custa os {brl(MOBILIZACAO)} inteiros. E por isso que a
              campanha e por circuito, e nao por maquina.
            </p>
          ) : (
            <p style={{fontSize:'12px',color:'var(--text-muted)',marginTop:'10px'}}>
              A mobilizacao nao se repete enquanto a frente estiver em campo. Por isso a campanha
              e organizada por circuito, e nao por maquina: subir uma vez e atender as onze sai
              mais eficiente do que atender maquinas soltas.
            </p>
          )}

        </div>
      </main>
    </div>
  )
}

const th: React.CSSProperties = {
  textAlign: 'left', padding: '10px 14px', fontSize: '11px', fontWeight: 600,
  color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.04em',
}
const td: React.CSSProperties = { padding: '11px 14px', fontSize: '13px' }
