'use client'
//
// Modo de apresentacao
//
// Para abrir numa reuniao, com a tela compartilhada. Tres telas, dados
// reais, nenhuma cifra e nenhuma frase de venda.
//
// A regra que rege esta pagina: nada de conclusao escrita. Nao ha "o
// parque precisa de mais analises", nao ha chamada para acao, nao ha
// comparativo de antes e depois. Os numeros ficam lado a lado e quem
// esta do outro lado da mesa fecha a conta sozinho — e uma conta que a
// pessoa faz vale mais do que uma afirmacao que ela ouve.
//
// Por isso tambem nenhum numero aqui e inventado ou extrapolado: cada
// um sai do banco. Uma projecao qualquer ("se 25% da frota estiver
// fora...") derruba a credibilidade inteira no primeiro engenheiro que
// perguntar como a amostra foi escolhida.
//
import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import MapaDaFrota from '@/components/MapaDaFrota'
import {
  getFleetStatus, getIntervention, listarDocumentos, dataCurta,
  FAIXA_LABEL, limitesPara,
  type FleetRow, type Faixa, type LabAnalysis,
} from '@/lib/interventions'

const COR_FAIXA: Record<string, string> = {
  sem: 'rgba(148,163,184,.22)',
  segue: '#10b981',
  tratar: '#d97706',
  substituir: '#dc2626',
}

interface Vitrine {
  maquina: FleetRow
  /**
   * Quando a equipe de fato executou. Nao usar estado_em: aquilo e a hora
   * da ultima mudanca de estado no banco, que pode ser muito depois do
   * campo — e numa tela que o cliente le, data errada custa caro.
   */
  executadaEm: string | null
  respondidos: number
  totalItens: number
  fotos: number
  documentos: number
  naoConformes: number
}

interface Achado {
  maquina: FleetRow
  analise: LabAnalysis
  semIntervencao: boolean
}

function Numero({ valor, rotulo, cor }: { valor: string; rotulo: string; cor?: string }) {
  return (
    <div>
      <div style={{ fontSize: '42px', fontWeight: 700, lineHeight: 1, color: cor || 'var(--text)' }}>
        {valor}
      </div>
      <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '7px', letterSpacing: '.02em' }}>
        {rotulo}
      </div>
    </div>
  )
}

export default function Apresentacao() {
  const { subId, company, loading, supabase } = useAuth()
  const [frota, setFrota] = useState<FleetRow[]>([])
  const [vitrine, setVitrine] = useState<Vitrine | null>(null)
  const [achado, setAchado] = useState<Achado | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [tela, setTela] = useState(0)
  const router = useRouter()

  useEffect(() => {
    if (!subId) return
    let vivo = true
    ;(async () => {
      const f = await getFleetStatus(supabase, subId)
      if (!vivo) return
      setFrota(f)

      // A vitrine e a maquina com a intervencao mais bem documentada:
      // mais fotos, desempate por itens respondidos. Nao e escolha
      // editorial, e o que o banco tem de mais completo.
      const comIntervencao = f.filter(m => m.intervention_id)
      let melhor: Vitrine | null = null
      for (const m of comIntervencao) {
        const [{ intervencao, checklist }, docs] = await Promise.all([
          getIntervention(supabase, m.intervention_id!),
          listarDocumentos(supabase, m.intervention_id!),
        ])
        const fotos = docs.filter(d => d.tipo === 'foto').length
        const cand: Vitrine = {
          maquina: m,
          executadaEm: intervencao?.concluida_em || intervencao?.iniciada_em || intervencao?.programada_para || null,
          respondidos: checklist.filter(c => c.resposta).length,
          totalItens: checklist.length,
          fotos,
          documentos: docs.filter(d => d.tipo !== 'foto').length,
          naoConformes: checklist.filter(c => c.resposta === 'nao').length,
        }
        if (!melhor || cand.fotos > melhor.fotos ||
            (cand.fotos === melhor.fotos && cand.respondidos > melhor.respondidos)) {
          melhor = cand
        }
      }
      if (vivo) setVitrine(melhor)

      // O achado: a maquina em pior faixa. Se ela nunca recebeu visita de
      // campo, isso e dito — e o fato mais eloquente da tela, e e dado,
      // nao argumento.
      const ordem: Record<string, number> = { substituir: 3, tratar: 2, segue: 1 }
      const pior = f
        .filter(m => m.ultima_faixa)
        .sort((a, b) => (ordem[b.ultima_faixa!] || 0) - (ordem[a.ultima_faixa!] || 0))[0]
      if (pior) {
        const { data } = await supabase.from('lab_analyses').select('*')
          .eq('transformer_id', pior.transformer_id)
          .order('data_coleta', { ascending: false, nullsFirst: false }).limit(1)
        if (vivo && data && data[0]) {
          setAchado({ maquina: pior, analise: data[0] as LabAnalysis, semIntervencao: !pior.intervention_id })
        }
      }
      if (vivo) setCarregando(false)
    })()
    return () => { vivo = false }
  }, [subId])

  const andar = useCallback((passo: number) => {
    setTela(t => Math.min(2, Math.max(0, t + passo)))
  }, [])

  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); andar(1) }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); andar(-1) }
      if (e.key === 'Escape') router.push('/dashboard')
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [andar, router])

  if (loading || (subId && carregando)) return (
    <div className="loading-screen"><div className="spinner" /><span className="loading-text">Carregando...</span></div>
  )

  const total = frota.length
  const comLaudo = frota.filter(m => m.ultima_faixa).length
  const circuitos = new Set(frota.map(m => m.circuito).filter(Boolean)).size
  const inspecionadas = frota.filter(m => m.intervention_id).length

  const lim = achado ? limitesPara(achado.analise.oil_type) : null
  const agua = achado?.analise.agua_ppm
  const rigidez = achado?.analise.rigidez_kv

  return (
    <div style={{
      minHeight: '100vh', background: 'var(--bg, #f8fafc)',
      display: 'flex', flexDirection: 'column',
      padding: '38px 46px 26px',
    }}>
      {/* Cabecalho discreto: identifica o parque e sai da frente. */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '30px' }}>
        <div style={{ fontSize: '12px', color: 'var(--text-muted)', letterSpacing: '.06em', textTransform: 'uppercase' }}>
          {company || 'Campo Largo'}
        </div>
        <button
          onClick={() => router.push('/dashboard')}
          style={{ background: 'none', border: 'none', fontSize: '11px', color: 'var(--text-dim)', cursor: 'pointer' }}
        >
          sair da apresentacao
        </button>
      </div>

      <div style={{ flex: 1 }}>
        {/* 1. O parque ------------------------------------------------ */}
        {tela === 0 && (
          <div>
            <h1 style={{ fontSize: '26px', fontWeight: 600, marginBottom: '6px' }}>O parque</h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '26px', maxWidth: '640px' }}>
              Cada aerogerador do complexo tem ficha, serie e historico proprios dentro da
              plataforma, organizados pelo mesmo circuito que a equipe usa para subir.
            </p>

            <div style={{ display: 'flex', gap: '56px', marginBottom: '30px', flexWrap: 'wrap' }}>
              <Numero valor={String(total)} rotulo="aerogeradores cadastrados" />
              <Numero valor={String(circuitos)} rotulo="circuitos" />
              <Numero valor={String(comLaudo)} rotulo="com analise de oleo" cor="#0d9488" />
              <Numero valor={String(total - comLaudo)} rotulo="ainda sem diagnostico" cor="var(--text-dim)" />
            </div>

            <MapaDaFrota
              frota={frota}
              titulo=""
              explicacao=""
              cor={m => COR_FAIXA[m.ultima_faixa || 'sem']}
              rotulo={m => (m.identificacao || '') +
                (m.ultima_faixa ? ' — ' + FAIXA_LABEL[m.ultima_faixa as Faixa] : ' — sem diagnostico')}
              destacar={m => m.ultima_faixa === 'tratar' || m.ultima_faixa === 'substituir'}
              aoClicar={() => {}}
              legenda={[
                { cor: COR_FAIXA.sem, rotulo: 'Sem diagnostico' },
                { cor: COR_FAIXA.segue, rotulo: 'Faixa 1 - Segue' },
                { cor: COR_FAIXA.tratar, rotulo: 'Faixa 2 - Tratar' },
                { cor: COR_FAIXA.substituir, rotulo: 'Faixa 3 - Substituir' },
              ]}
            />
          </div>
        )}

        {/* 2. Uma maquina por dentro ---------------------------------- */}
        {tela === 1 && vitrine && (
          <div>
            <h1 style={{ fontSize: '26px', fontWeight: 600, marginBottom: '6px' }}>
              Uma maquina por dentro
            </h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '26px', maxWidth: '680px' }}>
              {vitrine.maquina.identificacao}
              {vitrine.maquina.numero_serie ? ' — transformador ' + vitrine.maquina.numero_serie : ''}.
              {' '}Isto e o que fica registrado de cada aerogerador atendido, e continua
              consultavel depois que a equipe desce.
            </p>

            <div style={{ display: 'flex', gap: '56px', marginBottom: '32px', flexWrap: 'wrap' }}>
              <Numero valor={`${vitrine.respondidos}/${vitrine.totalItens}`} rotulo="itens de checklist respondidos" />
              <Numero valor={String(vitrine.fotos)} rotulo="fotos com carimbo de TAG, data e hora" />
              <Numero valor={String(vitrine.naoConformes)}
                      rotulo={vitrine.naoConformes === 1 ? 'nao conformidade registrada' : 'nao conformidades registradas'}
                      cor={vitrine.naoConformes ? '#d97706' : undefined} />
              <Numero valor={String(vitrine.documentos)}
                      rotulo={vitrine.documentos === 1 ? 'documento anexado' : 'documentos anexados'} />
            </div>

            <div className="card" style={{ padding: '20px 22px', maxWidth: '760px' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.75 }}>
                <div>Data da execucao: <b style={{ color: 'var(--text)' }}>{dataCurta(vitrine.executadaEm)}</b></div>
                <div>Condicao do fluido: <b style={{ color: 'var(--text)' }}>
                  {vitrine.maquina.ultima_faixa ? FAIXA_LABEL[vitrine.maquina.ultima_faixa as Faixa] : 'sem analise'}
                </b>{vitrine.maquina.ultima_coleta ? ', coleta de ' + dataCurta(vitrine.maquina.ultima_coleta) : ''}</div>
                <div>Pontos estancados: <b style={{ color: 'var(--text)' }}>{vitrine.maquina.pontos_estancados}</b></div>
              </div>
            </div>
          </div>
        )}

        {/* 3. O que o oleo mostrou ------------------------------------ */}
        {tela === 2 && achado && (
          <div>
            <h1 style={{ fontSize: '26px', fontWeight: 600, marginBottom: '6px' }}>
              O que o oleo mostrou
            </h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '26px', maxWidth: '680px' }}>
              {achado.maquina.identificacao}
              {achado.analise.numero_laudo ? ' — laudo ' + achado.analise.numero_laudo : ''}
              {achado.analise.data_coleta ? ', coleta de ' + dataCurta(achado.analise.data_coleta) : ''}.
              {achado.semIntervencao
                ? ' Esta maquina nao recebeu visita de campo: o que se sabe dela veio da amostra de oleo.'
                : ''}
            </p>

            <div style={{ display: 'flex', gap: '56px', marginBottom: '32px', flexWrap: 'wrap' }}>
              {agua != null && (
                <Numero valor={String(agua)} rotulo="ppm de agua"
                        cor={achado.analise.faixa === 'segue' ? undefined : '#dc2626'} />
              )}
              {rigidez != null && (
                <Numero valor={String(rigidez)} rotulo={'kV de rigidez' + (lim ? ' (criterio: ' + lim.rigidez_kv + ')' : '')} />
              )}
              <Numero
                valor={achado.analise.faixa ? FAIXA_LABEL[achado.analise.faixa].replace('Faixa ', 'F') : '--'}
                rotulo="classificacao do fluido"
                cor={COR_FAIXA[achado.analise.faixa || 'sem']}
              />
            </div>

            {achado.analise.parecer_laboratorio && (
              <div className="card" style={{ padding: '18px 20px', maxWidth: '760px' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: '7px' }}>
                  Parecer do laboratorio, transcrito
                </div>
                <div style={{ fontSize: '12.5px', lineHeight: 1.6, color: 'var(--text-muted)' }}>
                  {achado.analise.parecer_laboratorio}
                </div>
              </div>
            )}

            {/* O fecho. Dois numeros, sem frase em volta. */}
            <div style={{ marginTop: '36px', paddingTop: '18px', borderTop: '1px solid var(--border)', fontSize: '13px', color: 'var(--text-muted)' }}>
              {inspecionadas} {inspecionadas === 1 ? 'aerogerador atendido' : 'aerogeradores atendidos'} em campo.
              {' '}{comLaudo} de {total} com analise de oleo.
            </div>
          </div>
        )}
      </div>

      {/* Navegacao */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '28px' }}>
        <div style={{ display: 'flex', gap: '7px' }}>
          {[0, 1, 2].map(i => (
            <button key={i} onClick={() => setTela(i)} aria-label={'Tela ' + (i + 1)}
              style={{
                width: '26px', height: '3px', borderRadius: '2px', border: 'none', padding: 0, cursor: 'pointer',
                background: i === tela ? 'var(--accent)' : 'var(--border)',
              }} />
          ))}
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-dim)', marginRight: '6px' }}>
            setas do teclado
          </span>
          <button className="btn btn-secondary btn-sm" disabled={tela === 0} onClick={() => andar(-1)}>Voltar</button>
          <button className="btn btn-primary btn-sm" disabled={tela === 2} onClick={() => andar(1)}>Avancar</button>
        </div>
      </div>
    </div>
  )
}
