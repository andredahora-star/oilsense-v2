'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import Sidebar from '@/components/Sidebar'
import TrendChart from '@/components/TrendChart'
import {
  getFichaDoAtivo, abrirDocumento, urlsDasFotos, foraDoLimite, limitesPara,
  ESTADO_LABEL, FAIXA_LABEL, FAIXA_BADGE, COR_FASE, faseDoEstado,
  TIPO_DOCUMENTO_LABEL, tamanhoLegivel, dataCurta,
  type Transformer, type Intervention, type LabAnalysis, type InterventionDocument,
  type Estado,
} from '@/lib/interventions'

export default function FichaDoAtivo({ params }: { params: { id: string } }) {
  const { user, company, loading, isAdmin, alertCount, supabase } = useAuth()
  const [trafo, setTrafo] = useState<Transformer|null>(null)
  const [intervencoes, setIntervencoes] = useState<Intervention[]>([])
  const [analises, setAnalises] = useState<LabAnalysis[]>([])
  const [documentos, setDocumentos] = useState<InterventionDocument[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [grandeza, setGrandeza] = useState<'rigidez'|'saturacao'|'acidez'>('rigidez')
  // A ficha do ativo mostra uma amostra das fotos, nao o acervo. O acervo
  // fica na intervencao: aqui uma campanha de quarenta fotos viraria um
  // paredao na coluna e empurraria a serie de ensaios para fora da tela.
  const [urlsFotos, setUrlsFotos] = useState<Record<string, string>>({})
  const [verTodasAsFotos, setVerTodasAsFotos] = useState(false)
  const router = useRouter()

  useEffect(() => {
    getFichaDoAtivo(supabase, params.id).then(f => {
      setTrafo(f.transformador)
      setIntervencoes(f.intervencoes)
      setAnalises(f.analises)
      setDocumentos(f.documentos)
      setCarregando(false)
    })
  }, [params.id])

  useEffect(() => {
    const soFotos = documentos.filter(d => d.tipo === 'foto')
    if (soFotos.length === 0) { setUrlsFotos({}); return }
    let vivo = true
    urlsDasFotos(supabase, soFotos).then(m => { if (vivo) setUrlsFotos(m) })
    return () => { vivo = false }
  }, [documentos, supabase])

  async function verDocumento(doc: InterventionDocument) {
    const url = await abrirDocumento(supabase, doc)
    if (url) window.open(url, '_blank', 'noopener')
    else setErro('Nao foi possivel abrir o arquivo.')
  }

  if (loading || carregando) {
    return <div className="loading-screen"><div className="spinner"/><span className="loading-text">Carregando...</span></div>
  }

  if (!trafo) {
    return (
      <div className="app-layout">
        <Sidebar email={user?.email} company={company} isAdmin={isAdmin} alertCount={alertCount} />
        <main className="main-content"><div className="page-body">
          <div className="empty-state">
            <div className="empty-title">Transformador nao encontrado</div>
            <button className="btn btn-secondary btn-sm" style={{marginTop:'14px'}} onClick={() => router.push('/assets')}>Voltar</button>
          </div>
        </div></main>
      </div>
    )
  }

  const limites = limitesPara(analises.length ? analises[analises.length-1].oil_type : null)
  const campo = grandeza === 'rigidez' ? 'rigidez_kv' : grandeza === 'saturacao' ? 'saturacao_agua_pct' : 'acidez_mg_koh'
  const serie = analises.filter(a => (a as any)[campo] != null)
  const valores = serie.map(a => Number((a as any)[campo]))
  const rotulos = serie.map(a => dataCurta(a.data_coleta))

  const fotos = documentos.filter(d => d.tipo === 'foto')
  const outros = documentos.filter(d => d.tipo !== 'foto')
  const ultima = analises.length ? analises[analises.length-1] : null

  return (
    <div className="app-layout">
      <Sidebar email={user?.email} company={company} isAdmin={isAdmin} alertCount={alertCount} />
      <main className="main-content">
        <header className="page-header">
          <div>
            <h1 className="page-title">{trafo.identificacao || 'Sem TAG'}</h1>
            <p className="page-subtitle">
              {trafo.numero_serie ? 'Serie ' + trafo.numero_serie : 'Serie a ler na placa'}
              {trafo.circuito ? ' - Circuito ' + trafo.circuito : ''}
              {trafo.localizacao ? ' - ' + trafo.localizacao : ''}
            </p>
          </div>
          {/* A ficha e o ponto de encontro do ativo: daqui se chega as analises
              dele e ao mapa da frota, sem passar pelo menu. */}
          <div style={{display:'flex', gap:'8px', flexWrap:'wrap'}}>
            <button className="btn btn-secondary btn-sm" onClick={() => router.push('/analyses?transformer=' + trafo.id)}>
              Analises desta maquina
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => router.push('/interventions')}>
              Mapa da frota
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => router.push('/assets')}>Voltar</button>
          </div>
        </header>

        <div className="page-body">
          {erro && (
            <div className="card" style={{padding:'12px 14px', marginBottom:'16px', color:'var(--red)', fontSize:'12px'}}>{erro}</div>
          )}

          {/* Identificacao */}
          <div className="card" style={{padding:'18px', marginBottom:'20px'}}>
            <div style={{fontSize:'13px', fontWeight:600, marginBottom:'14px'}}>Ficha do ativo</div>
            <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(150px, 1fr))', gap:'14px', fontSize:'12px'}}>
              {[
                {l:'Fabricante',  v: trafo.fabricante || '--'},
                {l:'Potencia',    v: trafo.potencia_kva ? trafo.potencia_kva + ' kVA' : '--'},
                {l:'Tensao',      v: trafo.tensao_kv ? trafo.tensao_kv + ' kV' : '--'},
                {l:'Circuito',    v: trafo.circuito || '--'},
                {l:'Fluido',      v: ultima?.oil_type || '--'},
                {l:'Intervencoes',v: String(intervencoes.length)},
                {l:'Ensaios',     v: String(analises.length)},
                {l:'Documentos',  v: String(documentos.length)},
              ].map(x => (
                <div key={x.l}>
                  <div style={{color:'var(--text-muted)', fontSize:'11px'}}>{x.l}</div>
                  {x.v}
                </div>
              ))}
            </div>
            <div style={{fontSize:'11px', color:'var(--text-muted)', marginTop:'14px', lineHeight:1.5}}>
              O historico abaixo pertence ao numero de serie do equipamento. Se o transformador for
              remanejado para outra posicao do parque, ele leva a ficha junto.
            </div>
          </div>

          <div className="two-col">
            {/* Intervencoes */}
            <div className="card" style={{padding:'18px'}}>
              <div style={{fontSize:'13px', fontWeight:600, marginBottom:'14px'}}>Intervencoes</div>
              {intervencoes.length === 0 ? (
                <div style={{fontSize:'12px', color:'var(--text-muted)'}}>Nenhuma intervencao registrada nesta maquina.</div>
              ) : intervencoes.map(i => (
                <div
                  key={i.id}
                  className="row-item"
                  onClick={() => router.push('/interventions/' + i.id)}
                >
                  <div style={{width:'8px', height:'30px', borderRadius:'4px', flexShrink:0,
                               background: COR_FASE[faseDoEstado(i.estado)]}} />
                  <div style={{flex:1, minWidth:0}}>
                    <div style={{fontSize:'12px', fontWeight:600}}>{i.codigo}</div>
                    <div style={{fontSize:'11px', color:'var(--text-muted)'}}>
                      {dataCurta(i.programada_para)}
                      {i.concluida_em ? ' a ' + dataCurta(i.concluida_em) : ''}
                      {i.numero_pt ? ' - PT ' + i.numero_pt : ''}
                    </div>
                  </div>
                  <div style={{fontSize:'11px', color:'var(--text-muted)', flexShrink:0}}>
                    {ESTADO_LABEL[i.estado as Estado] || i.estado}
                  </div>
                </div>
              ))}
            </div>

            {/* Fotos */}
            <div className="card" style={{padding:'18px'}}>
              <div style={{fontSize:'13px', fontWeight:600, marginBottom:'2px'}}>Registro fotografico</div>
              <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'14px'}}>
                Fotos de todas as visitas, para comparar a evolucao de um ponto reparado.
                {fotos.length > 0 && ' ' + fotos.length + (fotos.length === 1 ? ' foto no acervo.' : ' fotos no acervo.')}
              </div>
              {fotos.length === 0 ? (
                <div style={{fontSize:'12px', color:'var(--text-muted)'}}>Nenhuma foto anexada ainda.</div>
              ) : (
                <>
                  <div style={{
                    display:'grid',
                    gridTemplateColumns:'repeat(auto-fill, minmax(76px, 1fr))',
                    gap:'6px',
                  }}>
                    {(verTodasAsFotos ? fotos : fotos.slice(0, 12)).map(d => (
                      <div
                        key={d.id}
                        onClick={() => verDocumento(d)}
                        title={(d.titulo || '') + ' - ' + dataCurta(d.emitido_em || d.created_at)
                               + ' - ' + tamanhoLegivel(d.arquivo_bytes)}
                        style={{
                          aspectRatio:'1 / 1', borderRadius:'5px', overflow:'hidden',
                          border:'1px solid var(--border)', background:'rgba(148,163,184,.12)',
                          cursor:'zoom-in',
                        }}
                      >
                        {urlsFotos[d.id] && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={urlsFotos[d.id]} alt={d.titulo}
                               style={{width:'100%', height:'100%', objectFit:'cover', display:'block'}} />
                        )}
                      </div>
                    ))}
                  </div>
                  {fotos.length > 12 && (
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{marginTop:'10px'}}
                      onClick={() => setVerTodasAsFotos(v => !v)}
                    >
                      {verTodasAsFotos ? 'Mostrar menos' : 'Ver as outras ' + (fotos.length - 12)}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Fluido */}
          <div className="card" style={{padding:'18px', marginTop:'20px'}}>
            <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', gap:'10px', flexWrap:'wrap', marginBottom:'2px'}}>
              <div style={{fontSize:'13px', fontWeight:600, display:'flex', alignItems:'center', gap:'10px', flexWrap:'wrap'}}>
                Serie de ensaios do fluido
                {analises.length > 0 && (
                  // O link tem de estar aqui, junto dos numeros, e nao so no
                  // topo da pagina: e lendo a serie que da vontade de abrir o
                  // laudo inteiro.
                  <button
                    onClick={() => router.push('/analyses?transformer=' + trafo.id)}
                    style={{background:'none', border:'none', padding:0, cursor:'pointer',
                            fontSize:'12px', fontWeight:600, color:'var(--accent)'}}>
                    ver em Analises
                  </button>
                )}
              </div>
              <select className="input select" style={{flex:'0 0 190px', fontSize:'12px'}} value={grandeza} onChange={e => setGrandeza(e.target.value as any)}>
                <option value="rigidez">Rigidez dieletrica (kV)</option>
                <option value="saturacao">Saturacao de agua (%)</option>
                <option value="acidez">Acidez (mg KOH/g)</option>
              </select>
            </div>
            <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'14px'}}>
              Limites de referencia deste fluido: rigidez {limites.rigidez_kv} kV, saturacao {limites.saturacao_pct} %,
              acidez {limites.acidez_mgkoh} mg KOH/g
              {limites.combustao_c ? ', ponto de combustao ' + limites.combustao_c + ' C' : ''}.
            </div>

            {valores.length >= 2 ? (
              <TrendChart values={valores} labels={rotulos} color="#0d9488" />
            ) : (
              <div style={{fontSize:'12px', color:'var(--text-muted)', marginBottom:'14px'}}>
                {analises.length === 0
                  ? 'Nenhum ensaio registrado. A serie comeca na primeira coleta.'
                  : 'Um unico ensaio registrado: a tendencia aparece a partir do segundo.'}
              </div>
            )}

            {analises.length > 0 && (
              <div style={{overflowX:'auto', marginTop:'14px'}}>
                <table style={{width:'100%', borderCollapse:'collapse', fontSize:'11px'}}>
                  <thead>
                    <tr>
                      {['Coleta','Laudo','Rigidez','Saturacao','Acidez','Combustao','Faixa'].map(h => (
                        <th key={h} style={{textAlign:'left', padding:'6px 8px', color:'var(--text-muted)',
                                            borderBottom:'1px solid var(--border)', whiteSpace:'nowrap'}}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {analises.slice().reverse().map(a => (
                      <tr key={a.id}>
                        <td style={{padding:'6px 8px', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap'}}>{dataCurta(a.data_coleta)}</td>
                        <td style={{padding:'6px 8px', borderBottom:'1px solid var(--border)'}}>{a.numero_laudo || '--'}</td>
                        <td style={{padding:'6px 8px', borderBottom:'1px solid var(--border)', color: foraDoLimite(a,'rigidez') ? 'var(--red)' : undefined}}>
                          {a.rigidez_kv ?? '--'}
                        </td>
                        <td style={{padding:'6px 8px', borderBottom:'1px solid var(--border)', color: foraDoLimite(a,'saturacao') ? 'var(--red)' : undefined}}>
                          {a.saturacao_agua_pct ?? '--'}
                        </td>
                        <td style={{padding:'6px 8px', borderBottom:'1px solid var(--border)', color: foraDoLimite(a,'acidez') ? 'var(--red)' : undefined}}>
                          {a.acidez_mg_koh ?? '--'}
                        </td>
                        <td style={{padding:'6px 8px', borderBottom:'1px solid var(--border)', color: foraDoLimite(a,'combustao') ? 'var(--red)' : undefined}}>
                          {a.ponto_combustao_c ?? '--'}
                        </td>
                        <td style={{padding:'6px 8px', borderBottom:'1px solid var(--border)'}}>
                          {a.faixa ? <span className={'badge ' + FAIXA_BADGE[a.faixa]}>{FAIXA_LABEL[a.faixa]}</span> : '--'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Parecer do laboratorio — transcrito, nunca reescrito. Fica
                separado da leitura da plataforma de proposito: um foi assinado
                por quem ensaiou a amostra, o outro e calculado aqui. */}
            {analises.slice().reverse().filter(a => a.parecer_laboratorio).map(a => (
              <div key={'p-' + a.id} style={{marginTop:'16px', paddingTop:'14px', borderTop:'1px solid var(--border)'}}>
                <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'5px'}}>
                  Parecer do laboratorio {a.laboratorio ? '· ' + a.laboratorio : ''}
                  {a.numero_laudo ? ' · laudo ' + a.numero_laudo : ''}
                  {a.data_coleta ? ' · coleta ' + dataCurta(a.data_coleta) : ''}
                </div>
                <blockquote style={{margin:0, paddingLeft:'10px', borderLeft:'2px solid var(--accent)',
                                    fontSize:'12px', lineHeight:1.55, color:'var(--text)'}}>
                  {a.parecer_laboratorio}
                </blockquote>
              </div>
            ))}
          </div>

          {/* Documentos */}
          <div className="card" style={{padding:'18px', marginTop:'20px'}}>
            <div style={{fontSize:'13px', fontWeight:600, marginBottom:'2px'}}>Documentos do ativo</div>
            <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'14px'}}>
              Tudo que foi anexado a esta maquina, de qualquer intervencao. Para anexar, entre na
              intervencao correspondente.
            </div>
            {outros.length === 0 ? (
              <div style={{fontSize:'12px', color:'var(--text-muted)'}}>Nenhum documento anexado ainda.</div>
            ) : outros.map(d => (
              <div key={d.id} className="row-item" style={{cursor:'default'}}>
                <div style={{flex:1, minWidth:0}}>
                  <div style={{fontSize:'12px', fontWeight:600}}>{d.titulo}</div>
                  <div style={{fontSize:'11px', color:'var(--text-muted)'}}>
                    {TIPO_DOCUMENTO_LABEL[d.tipo] || d.tipo}
                    {d.codigo ? ' - ' + d.codigo : ''}
                    {d.emitido_em ? ' - ' + dataCurta(d.emitido_em) : ''}
                    {' - '}{tamanhoLegivel(d.arquivo_bytes)}
                  </div>
                </div>
                <button className="btn btn-secondary btn-sm" onClick={() => verDocumento(d)}>Abrir</button>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}
