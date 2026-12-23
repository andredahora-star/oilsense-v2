'use client'
//
// Relatorio da maquina, montado pela plataforma.
//
// Ate aqui o relatorio da campanha era escrito a mao, uma vez, fora do
// sistema. Isso nao escala para 121 aerogeradores. Esta pagina junta o
// que ja esta no banco — checklist respondido, fotos, laudo do fluido e
// o parecer do laboratorio — e monta o documento da maquina.
//
// Imprime pelo proprio navegador: salvar em PDF e a opcao de destino.
// Sem biblioteca de PDF no servidor, sem fonte para embutir, sem mais
// uma peca para quebrar.
//
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import {
  getIntervention, getFichaDoAtivo, listarDocumentos, urlsDasFotos,
  BLOCO_LABEL, ESTADO_LABEL, dataCurta, FAIXA_LABEL, limitesPara, foraDoLimite,
  type Estado, type Intervention, type ChecklistItem, type Transformer,
  type LabAnalysis, type InterventionDocument,
} from '@/lib/interventions'

const RESPOSTA_LABEL: Record<string, string> = {
  sim: 'Conforme',
  nao: 'Nao conforme',
  nao_aplicavel: 'Nao se aplica',
}

const COR_RESPOSTA: Record<string, string> = {
  sim: '#15803d',
  nao: '#b91c1c',
  nao_aplicavel: '#64748b',
}

// O horario e o do campo, nao o de quem abre o relatorio. Lido no fuso de
// Brasilia e nao no fuso do navegador: senao a mesma inspecao apareceria
// com horas diferentes para o tecnico em Natal e para a engenharia fora
// do pais, e o documento passaria a discordar do RDO assinado em obra.
const FUSO_DO_CAMPO = 'America/Sao_Paulo'

function horaCurta(valor?: string | null): string {
  if (!valor) return '--'
  const d = new Date(valor)
  if (isNaN(d.getTime())) return '--'
  return d.toLocaleTimeString('pt-BR', {
    hour: '2-digit', minute: '2-digit', timeZone: FUSO_DO_CAMPO,
  })
}

export default function RelatorioDaIntervencao({ params }: { params: { id: string } }) {
  const { subId, loading, supabase } = useAuth()
  const [intervencao, setIntervencao] = useState<Intervention | null>(null)
  const [checklist, setChecklist] = useState<ChecklistItem[]>([])
  const [transformador, setTransformador] = useState<Transformer | null>(null)
  const [analises, setAnalises] = useState<LabAnalysis[]>([])
  const [fotos, setFotos] = useState<InterventionDocument[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [carregando, setCarregando] = useState(true)
  const router = useRouter()

  useEffect(() => {
    if (!subId) return
    let vivo = true
    ;(async () => {
      const r = await getIntervention(supabase, params.id)
      if (!vivo) return
      setIntervencao(r.intervencao)
      setChecklist(r.checklist)

      const docs = await listarDocumentos(supabase, params.id)
      const sofotos = docs.filter(d => d.tipo === 'foto')
      if (!vivo) return
      setFotos(sofotos)
      if (sofotos.length > 0) setUrls(await urlsDasFotos(supabase, sofotos))

      if (r.intervencao?.transformer_id) {
        const ficha = await getFichaDoAtivo(supabase, r.intervencao.transformer_id)
        if (!vivo) return
        setTransformador(ficha.transformador)
        setAnalises(ficha.analises)
      }
      if (vivo) setCarregando(false)
    })()
    return () => { vivo = false }
  }, [subId, params.id, supabase])

  if (loading || carregando) {
    return <div className="loading-screen"><div className="spinner"/><span className="loading-text">Montando o relatorio...</span></div>
  }

  if (!intervencao) {
    return (
      <div style={{padding:'40px', textAlign:'center'}}>
        <div style={{marginBottom:'14px'}}>Intervencao nao encontrada.</div>
        <button className="btn btn-secondary btn-sm" onClick={() => router.push('/interventions')}>Voltar</button>
      </div>
    )
  }

  const naoConformes = checklist.filter(c => c.resposta === 'nao')
  const conformes = checklist.filter(c => c.resposta === 'sim').length
  const naoAplicaveis = checklist.filter(c => c.resposta === 'nao_aplicavel').length
  const semResposta = checklist.filter(c => !c.resposta).length

  const fotosDoItem = (item: string) => fotos.filter(f => f.checklist_item === item)
  const fotosSoltas = fotos.filter(f => !f.checklist_item)

  const blocos = checklist.map(c => c.bloco).filter((b, i, t) => t.indexOf(b) === i)
  const ultimoLaudo = analises.length > 0 ? analises[analises.length - 1] : null
  const equipe = Array.isArray(intervencao.equipe) ? (intervencao.equipe as string[]) : []

  return (
    <div style={{background:'#fff', color:'#1f2933', minHeight:'100vh'}}>
      <style>{`
        @page { size: A4; margin: 14mm; }
        @media print {
          .nao-imprime { display: none !important; }
          .folha { padding: 0 !important; max-width: none !important; }
          .quebra { break-before: page; }
          .junto { break-inside: avoid; }
        }
        .rel h2 {
          font-size: 13px; color: #0f766e; margin: 22px 0 8px 0;
          border-bottom: 1.5px solid #0f766e; padding-bottom: 4px; break-after: avoid;
        }
        .rel h3 { font-size: 11.5px; color: #134e4a; margin: 14px 0 5px 0; break-after: avoid; }
        .rel table { width: 100%; border-collapse: collapse; font-size: 10.5px; margin-bottom: 10px; }
        .rel th {
          background: #0f766e; color: #fff; text-align: left;
          padding: 5px 7px; font-weight: 600; font-size: 10px;
        }
        .rel td { padding: 5px 7px; border-bottom: .5px solid #d7dde3; vertical-align: top; }
        .rel tr { break-inside: avoid; }
        .rel p { font-size: 10.5px; line-height: 1.55; margin: 0 0 8px 0; }
        .ficha td:first-child { width: 120px; color: #52606d; font-weight: 600; }
      `}</style>

      {/* Barra de acao: nao sai na impressao */}
      <div className="nao-imprime" style={{
        position:'sticky', top:0, zIndex:10,
        background:'#0f172a', padding:'10px 18px',
        display:'flex', gap:'10px', alignItems:'center',
      }}>
        <button className="btn btn-primary btn-sm" onClick={() => window.print()}>
          Imprimir ou salvar em PDF
        </button>
        <button className="btn btn-secondary btn-sm" onClick={() => router.push('/interventions/' + params.id)}>
          Voltar para a intervencao
        </button>
        <span style={{fontSize:'11px', color:'#94a3b8', marginLeft:'4px'}}>
          Na janela de impressao, escolha &quot;Salvar como PDF&quot; no destino.
        </span>
      </div>

      <div className="folha rel" style={{maxWidth:'820px', margin:'0 auto', padding:'28px 24px 60px 24px'}}>

        {/* Cabecalho */}
        <div style={{display:'flex', justifyContent:'space-between', alignItems:'flex-start',
                     borderBottom:'2px solid #0f766e', paddingBottom:'12px', marginBottom:'14px'}}>
          <div>
            <div style={{fontSize:'9.5px', letterSpacing:'.8px', textTransform:'uppercase', color:'#52606d'}}>
              RT-{intervencao.codigo} &nbsp;&bull;&nbsp; emitido em {dataCurta(new Date().toISOString())}
            </div>
            <div style={{fontSize:'19px', fontWeight:700, color:'#0f766e', marginTop:'3px'}}>
              Relatorio de manutencao
            </div>
            <div style={{fontSize:'12px', color:'#334155'}}>
              {intervencao.tag_wtg}{transformador?.numero_serie ? ' — TF-' + transformador.numero_serie : ''}
              {intervencao.parque ? ' — ' + intervencao.parque : ''}
            </div>
          </div>
          <div style={{textAlign:'right', fontSize:'9.5px', color:'#52606d', lineHeight:1.5}}>
            <div style={{fontSize:'13px', fontWeight:700, color:'#1f2933'}}>OilSense</div>
            CNPJ 67.883.729/0001-24<br/>
            Execucao em parceria com H-END
          </div>
        </div>

        {/* Ficha */}
        <table className="ficha">
          <tbody>
            <tr><td>Aerogerador</td><td>{intervencao.tag_wtg}</td></tr>
            <tr><td>Transformador</td><td>
              {transformador?.numero_serie ? 'Serie ' + transformador.numero_serie : 'Serie nao registrada'}
              {transformador?.fabricante ? ' — ' + transformador.fabricante : ''}
              {transformador?.potencia_kva ? ' — ' + transformador.potencia_kva + ' kVA' : ''}
            </td></tr>
            <tr><td>Data</td><td>{dataCurta(intervencao.programada_para)}</td></tr>
            <tr><td>Permanencia</td><td>
              {intervencao.iniciada_em ? horaCurta(intervencao.iniciada_em) : '--'} as{' '}
              {intervencao.concluida_em ? horaCurta(intervencao.concluida_em) : '--'}
            </td></tr>
            <tr><td>Equipe</td><td>{equipe.length > 0 ? equipe.join(', ') : 'Nao registrada'}</td></tr>
            <tr><td>Estado</td><td>{ESTADO_LABEL[intervencao.estado as Estado] || intervencao.estado}</td></tr>
            {intervencao.rdo_numero && <tr><td>RDO</td><td>{intervencao.rdo_numero}</td></tr>}
          </tbody>
        </table>

        {/* Resumo */}
        <h2>1. Resumo da inspecao</h2>
        <table>
          <thead><tr>
            <th>Itens verificados</th><th>Conformes</th><th>Nao conformes</th>
            <th>Nao se aplica</th><th>Sem resposta</th>
          </tr></thead>
          <tbody><tr>
            <td>{checklist.length}</td>
            <td style={{color:COR_RESPOSTA.sim, fontWeight:600}}>{conformes}</td>
            <td style={{color: naoConformes.length > 0 ? COR_RESPOSTA.nao : undefined, fontWeight:600}}>
              {naoConformes.length}
            </td>
            <td>{naoAplicaveis}</td>
            <td style={{color: semResposta > 0 ? '#c2740a' : undefined, fontWeight: semResposta > 0 ? 600 : 400}}>
              {semResposta}
            </td>
          </tr></tbody>
        </table>
        {semResposta > 0 && (
          <p style={{color:'#c2740a'}}>
            Atencao: {semResposta} {semResposta === 1 ? 'item ainda sem resposta' : 'itens ainda sem resposta'}.
            Este relatorio reflete uma inspecao incompleta.
          </p>
        )}
        {intervencao.observacoes && (
          <>
            <h3>Observacao de campo</h3>
            <p>{intervencao.observacoes}</p>
          </>
        )}

        {/* Achados */}
        <h2>2. Nao conformidades registradas</h2>
        {naoConformes.length === 0 ? (
          <p>Nenhuma nao conformidade registrada nesta inspecao.</p>
        ) : (
          <p style={{fontSize:'9.5px', color:'#7b8794'}}>
            O que o campo encontrou fora de conformidade. A observacao de cada item diz se ja foi
            tratado na propria intervencao ou se segue em aberto.
          </p>
        )}
        {naoConformes.map(c => {
          const provas = fotosDoItem(c.item)
          return (
            <div key={c.id} className="junto" style={{
              borderLeft:'3px solid #b91c1c', background:'#fdf3f3',
              padding:'9px 12px', marginBottom:'10px',
            }}>
              <div style={{fontSize:'10px', fontWeight:700, color:'#b91c1c', letterSpacing:'.5px'}}>
                {c.item} &nbsp;&bull;&nbsp; {BLOCO_LABEL[c.bloco] || c.bloco}
              </div>
              <div style={{fontSize:'11px', fontWeight:600, margin:'3px 0'}}>{c.pergunta}</div>
              {c.observacao && (
                <div style={{fontSize:'10.5px', lineHeight:1.55, color:'#334155'}}>{c.observacao}</div>
              )}
              {provas.length > 0 && (
                <div style={{display:'flex', flexWrap:'wrap', gap:'7px', marginTop:'8px'}}>
                  {provas.map(f => urls[f.id] && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img key={f.id} src={urls[f.id]} alt={f.titulo}
                         style={{width:'152px', border:'.5px solid #c3ccd5', borderRadius:'3px'}} />
                  ))}
                </div>
              )}
            </div>
          )
        })}

        {/* Fluido */}
        <h2>3. Analise do fluido isolante</h2>
        {!ultimoLaudo ? (
          <p>Esta maquina nao tem certificado de analise de oleo registrado na plataforma.</p>
        ) : (
          <>
            <p>
              Laudo {ultimoLaudo.numero_laudo || 's/n'}
              {ultimoLaudo.laboratorio ? ', ' + ultimoLaudo.laboratorio : ''}, coleta de{' '}
              {dataCurta(ultimoLaudo.data_coleta)}
              {ultimoLaudo.faixa ? ' — ' + FAIXA_LABEL[ultimoLaudo.faixa] : ''}.
              {' '}Criterios de {limitesPara(ultimoLaudo.oil_type).rigidez_kv === 35 ? 'ester vegetal' : 'oleo mineral'}.
            </p>
            <table>
              <thead><tr><th>Ensaio</th><th>Resultado</th><th>Situacao</th></tr></thead>
              <tbody>
                <tr>
                  <td>Rigidez dieletrica (kV)</td>
                  <td>{ultimoLaudo.rigidez_kv ?? '--'}</td>
                  <td style={{color: foraDoLimite(ultimoLaudo, 'rigidez') ? COR_RESPOSTA.nao : COR_RESPOSTA.sim}}>
                    {foraDoLimite(ultimoLaudo, 'rigidez') ? 'Fora de criterio' : 'Dentro'}
                  </td>
                </tr>
                <tr>
                  <td>Teor de agua (ppm)</td>
                  <td>{ultimoLaudo.agua_ppm ?? '--'}</td>
                  <td style={{color: foraDoLimite(ultimoLaudo, 'saturacao') ? COR_RESPOSTA.nao : COR_RESPOSTA.sim}}>
                    {foraDoLimite(ultimoLaudo, 'saturacao') ? 'Fora de criterio' : 'Dentro'}
                  </td>
                </tr>
                <tr>
                  <td>Indice de neutralizacao (mg KOH/g)</td>
                  <td>{ultimoLaudo.acidez_mg_koh ?? '--'}</td>
                  <td style={{color: foraDoLimite(ultimoLaudo, 'acidez') ? COR_RESPOSTA.nao : COR_RESPOSTA.sim}}>
                    {foraDoLimite(ultimoLaudo, 'acidez') ? 'Fora de criterio' : 'Dentro'}
                  </td>
                </tr>
                <tr>
                  <td>Ponto de combustao (C)</td>
                  <td>{ultimoLaudo.ponto_combustao_c ?? '--'}</td>
                  <td style={{color: foraDoLimite(ultimoLaudo, 'combustao') ? COR_RESPOSTA.nao : COR_RESPOSTA.sim}}>
                    {foraDoLimite(ultimoLaudo, 'combustao') ? 'Fora de criterio' : 'Dentro'}
                  </td>
                </tr>
              </tbody>
            </table>
            {ultimoLaudo.parecer_laboratorio && (
              <>
                <h3>Parecer do laboratorio, transcrito</h3>
                <div style={{
                  borderLeft:'3px solid #94a3b8', background:'#f5f8f8',
                  padding:'8px 12px', fontSize:'10.5px', lineHeight:1.55,
                  whiteSpace:'pre-wrap',
                }}>
                  {ultimoLaudo.parecer_laboratorio}
                </div>
                <p style={{fontSize:'9.5px', color:'#7b8794', fontStyle:'italic'}}>
                  Texto do certificado, sem reescrita. A leitura da OilSense esta nas secoes acima.
                </p>
              </>
            )}
            {analises.length > 1 && (
              <p style={{fontSize:'9.5px', color:'#7b8794'}}>
                Esta maquina tem {analises.length} analises registradas. A tabela mostra a mais recente.
              </p>
            )}
          </>
        )}

        {/* Checklist completo */}
        <h2 className="quebra">4. Checklist aplicado</h2>
        {checklist.length === 0 ? (
          <p>Nenhum item de checklist nesta intervencao.</p>
        ) : blocos.map(bloco => (
          <div key={bloco}>
            <h3>{BLOCO_LABEL[bloco] || bloco}</h3>
            <table>
              <thead><tr>
                <th style={{width:'42px'}}>Item</th>
                <th>Verificacao</th>
                <th style={{width:'78px'}}>Resposta</th>
              </tr></thead>
              <tbody>
                {checklist.filter(c => c.bloco === bloco).map(c => (
                  <tr key={c.id}>
                    <td style={{fontWeight:600}}>{c.item}</td>
                    <td>
                      {c.pergunta}
                      {c.observacao && (
                        <div style={{fontSize:'9.5px', color:'#52606d', marginTop:'2px'}}>{c.observacao}</div>
                      )}
                    </td>
                    <td style={{color: c.resposta ? COR_RESPOSTA[c.resposta] : '#c2740a', fontWeight:600}}>
                      {c.resposta ? RESPOSTA_LABEL[c.resposta] : 'Sem resposta'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

        {/* Fotos sem item */}
        {fotosSoltas.length > 0 && (
          <>
            <h2>5. Registro fotografico</h2>
            <p style={{fontSize:'9.5px', color:'#7b8794'}}>
              Imagens capturadas em campo, com TAG, data e hora gravados na propria foto.
              As que comprovam um achado estao na secao 2.
            </p>
            <div style={{display:'flex', flexWrap:'wrap', gap:'8px'}}>
              {fotosSoltas.map(f => urls[f.id] && (
                <div key={f.id} className="junto" style={{width:'168px'}}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urls[f.id]} alt={f.titulo}
                       style={{width:'100%', border:'.5px solid #c3ccd5', borderRadius:'3px', display:'block'}} />
                  <div style={{fontSize:'8.5px', color:'#52606d', marginTop:'2px'}}>{f.titulo}</div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Assinaturas */}
        <div className="junto" style={{display:'flex', gap:'40px', marginTop:'46px'}}>
          <div style={{flex:1, borderTop:'.8px solid #52606d', paddingTop:'5px', fontSize:'10px', textAlign:'center'}}>
            Responsavel tecnico — OilSense
          </div>
          <div style={{flex:1, borderTop:'.8px solid #52606d', paddingTop:'5px', fontSize:'10px', textAlign:'center'}}>
            Recebimento — cliente
          </div>
        </div>

        <div style={{marginTop:'22px', fontSize:'8.5px', color:'#94a3b8', textAlign:'center'}}>
          RT-{intervencao.codigo} &nbsp;|&nbsp; gerado pela plataforma OilSense a partir do checklist
          respondido em campo, das fotos da intervencao e do certificado de analise do fluido.
        </div>
      </div>
    </div>
  )
}
