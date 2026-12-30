'use client'
import { agruparPorCircuito, type FleetRow } from '@/lib/interventions'

// ---------------------------------------------------------------------
// Mapa da frota
//
// Um quadrado por aerogerador, uma linha por circuito. O mesmo desenho
// serve a telas diferentes: o que muda e a cor e para onde o clique leva.
// Em Intervencoes a cor e a fase da execucao; em Analises, a faixa do
// fluido. Manter um unico componente e o que impede as duas telas de
// divergirem com o tempo.
// ---------------------------------------------------------------------

export function Turbina() {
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

export interface Legenda { cor: string; rotulo: string }

export default function MapaDaFrota({
  frota, titulo, explicacao, cor, rotulo, destacar, aoClicar, legenda,
}: {
  frota: FleetRow[]
  titulo: string
  explicacao: string
  /** Cor de fundo do quadrado desta maquina. */
  cor: (m: FleetRow) => string
  /** Texto do tooltip. */
  rotulo: (m: FleetRow) => string
  /** Contorno vermelho: maquina que o olho tem de achar sem procurar. */
  destacar?: (m: FleetRow) => boolean
  aoClicar: (m: FleetRow) => void
  legenda: Legenda[]
}) {
  const circuitos = agruparPorCircuito(frota)
  if (!frota.some(m => m.circuito)) return null

  return (
    <div className="card" style={{marginBottom:'20px', padding:'18px'}}>
      {/* Em apresentacao o mapa entra sem titulo nem explicacao: o texto
          esta na tela em volta. Titulo vazio nao deve deixar buraco. */}
      {titulo && <div style={{fontSize:'13px', fontWeight:600, marginBottom:'4px'}}>{titulo}</div>}
      {explicacao && <div style={{fontSize:'12px', color:'var(--text-muted)', marginBottom:'14px'}}>{explicacao}</div>}

      {circuitos.map(({circuito, maquinas}) => (
        <div key={circuito} style={{display:'flex', alignItems:'center', gap:'8px', marginBottom:'4px'}}>
          <div style={{flex:'0 0 46px', textAlign:'right', fontSize:'11px', color:'var(--text-muted)'}}>
            {circuito}
          </div>
          <div style={{display:'flex', gap:'3px', flex:1, minWidth:0}}>
            {maquinas.map(m => (
              <div
                key={m.transformer_id}
                title={rotulo(m)}
                onClick={() => aoClicar(m)}
                style={{
                  flex:1, minWidth:0, aspectRatio:'1 / 1', borderRadius:'3px',
                  background: cor(m), cursor:'pointer',
                  display:'flex', alignItems:'center', justifyContent:'center',
                  outline: destacar && destacar(m) ? '2px solid var(--red)' : 'none',
                  outlineOffset:'-2px',
                }}
              >
                <Turbina />
              </div>
            ))}
          </div>
        </div>
      ))}

      <div style={{display:'flex', flexWrap:'wrap', gap:'14px', marginTop:'14px',
                   fontSize:'11px', color:'var(--text-muted)'}}>
        {legenda.map(s => (
          <span key={s.rotulo} style={{display:'inline-flex', alignItems:'center', gap:'6px'}}>
            <i style={{width:'11px', height:'11px', borderRadius:'2px', background:s.cor, display:'inline-block'}} />
            {s.rotulo}
          </span>
        ))}
      </div>
    </div>
  )
}
