'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import Sidebar from '@/components/Sidebar'
import FotosDaIntervencao from '@/components/FotosDaIntervencao'
import {
  getIntervention, setEstado, responderChecklist,
  ESTADOS, ESTADO_LABEL, ESTADO_DONO, faseDoEstado, COR_FASE, dataCurta,
  registroTravado,
  listarDocumentos, enviarDocumento, abrirDocumento, removerDocumento,
  TIPOS_DOCUMENTO, TIPO_DOCUMENTO_LABEL, tamanhoLegivel,
  listarTemplates, aplicarTemplate, BLOCO_LABEL,
  type ChecklistTemplate,
  type Estado, type Intervention, type ChecklistItem, type Repair, type StateEvent,
  type InterventionDocument, type TipoDocumento,
} from '@/lib/interventions'

export default function InterventionDetail({ params }: { params: { id: string } }) {
  const { user, subId, company, loading, isAdmin, alertCount, supabase } = useAuth()
  const [intervencao, setIntervencao] = useState<Intervention|null>(null)
  const [checklist, setChecklist] = useState<ChecklistItem[]>([])
  const [reparos, setReparos] = useState<Repair[]>([])
  const [eventos, setEventos] = useState<StateEvent[]>([])
  const [documentos, setDocumentos] = useState<InterventionDocument[]>([])
  const [arquivo, setArquivo] = useState<File|null>(null)
  const [docTipo, setDocTipo] = useState<TipoDocumento>('relatorio_tecnico')
  const [docTitulo, setDocTitulo] = useState('')
  const [docCodigo, setDocCodigo] = useState('')
  const [docData, setDocData] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [modelos, setModelos] = useState<ChecklistTemplate[]>([])
  const [condEscolhido, setCondEscolhido] = useState('')
  const [aplicando, setAplicando] = useState(false)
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
    setDocumentos(await listarDocumentos(supabase, params.id))
    setModelos(await listarTemplates(supabase))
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

  async function acrescentarModelo() {
    if (!condEscolhido) { setErro('Escolha o checklist antes de acrescentar.'); return }
    const modelo = modelos.find(m => m.id === condEscolhido)
    if (!modelo) { setErro('Modelo nao encontrado.'); return }
    setAplicando(true); setErro('')
    const { erro: falha } = await aplicarTemplate(supabase, params.id, modelo.id, modelo.tipo)
    if (falha) setErro('Nao foi possivel acrescentar: ' + falha)
    else setCondEscolhido('')
    await recarregar()
    setAplicando(false)
  }

  async function subirDocumento() {
    if (!arquivo) { setErro('Escolha um arquivo antes de enviar.'); return }
    if (!intervencao) return
    setEnviando(true); setErro('')
    // O dono do arquivo e a intervencao, nao o tenant que esta selecionado
    // na barra lateral — senao um admin com outro cliente aberto gravaria
    // na pasta errada e o RLS barraria o registro.
    const { erro: falha } = await enviarDocumento(supabase, {
      subscriptionId: intervencao.subscription_id,
      interventionId: params.id,
      arquivo,
      tipo: docTipo,
      titulo: docTitulo.trim() || arquivo.name,
      codigo: docCodigo.trim(),
      emitidoEm: docData || undefined,
    })
    if (falha) setErro(falha)
    else { setArquivo(null); setDocTitulo(''); setDocCodigo(''); setDocData('') }
    await recarregar()
    setEnviando(false)
  }

  async function verDocumento(doc: InterventionDocument) {
    const url = await abrirDocumento(supabase, doc)
    if (url) window.open(url, '_blank', 'noopener')
    else setErro('Nao foi possivel abrir o arquivo.')
  }

  async function apagarDocumento(doc: InterventionDocument) {
    setErro('')
    const { error } = await removerDocumento(supabase, doc)
    if (error) setErro('Nao foi possivel remover: ' + error.message)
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

  // A foto tem area propria logo abaixo: a lista de documentos fica com
  // o que se abre e se le, e nao com cinquenta linhas de JPG.
  const fotos = documentos.filter(d => d.tipo === 'foto')
  const outrosDocumentos = documentos.filter(d => d.tipo !== 'foto')

  const respondidos = checklist.filter(c => c.resposta).length
  const blocos = checklist
    .map(c => c.bloco)
    .filter((b, i, todos) => todos.indexOf(b) === i)
  const equipe = Array.isArray(intervencao.equipe) ? intervencao.equipe : []

  // Depois de devolvida, a intervencao vira prova e nao rascunho. Para o
  // cliente a tela fica de leitura; o admin segue podendo corrigir.
  const travado = registroTravado(intervencao.estado, isAdmin)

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
          <div style={{display:'flex', gap:'8px'}}>
            <button className="btn btn-primary btn-sm" onClick={() => router.push('/interventions/' + params.id + '/relatorio')}>
              Relatorio da maquina
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => router.push('/interventions')}>Voltar</button>
          </div>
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
                disabled={salvando || travado}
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

              {travado && (
                <div style={{
                  fontSize:'11px', lineHeight:1.5, color:'var(--text-muted)',
                  background:'rgba(13,148,136,.07)', border:'1px solid rgba(13,148,136,.2)',
                  borderRadius:'6px', padding:'9px 11px', marginBottom:'14px',
                }}>
                  A maquina ja foi devolvida. O que esta aqui e o registro do que foi
                  executado em campo e sustenta a medicao, por isso nao e mais editavel.
                  Divergencia se resolve abrindo uma pendencia, nao mudando a resposta.
                </div>
              )}

              {blocos.map(bloco => (
                <div key={bloco} style={{marginBottom:'16px'}}>
                  <div style={{fontSize:'11px', textTransform:'uppercase', letterSpacing:'.04em', color:'var(--text-dim)', marginBottom:'8px'}}>
                    {BLOCO_LABEL[bloco] || bloco}
                  </div>
                  {checklist.filter(c => c.bloco === bloco).map(c => (
                    <div key={c.id} style={{padding:'10px 0', borderTop:'1px solid var(--border)'}}>
                      <div style={{fontSize:'12px', lineHeight:1.45, marginBottom:'8px'}}>
                        <span style={{color:'var(--text-dim)', marginRight:'6px'}}>{c.item}</span>
                        {c.pergunta}
                      </div>
                      {travado ? (
                        <span className={'badge ' + (
                          c.resposta === 'nao' ? 'badge-critico'
                          : c.resposta === 'sim' ? 'badge-normal'
                          : 'badge-atencao'
                        )}>
                          {c.resposta === 'sim' ? 'Sim'
                            : c.resposta === 'nao' ? 'Nao'
                            : c.resposta === 'nao_aplicavel' ? 'N/A'
                            : 'Sem resposta'}
                        </span>
                      ) : (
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
                      )}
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

              {modelos.length > 0 && (
                <div style={{borderTop:'1px solid var(--border)', paddingTop:'14px', marginTop:'4px'}}>
                  <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'8px'}}>
                    Acrescente o checklist da inspecao contratada, ou o bloco de um achado de campo.
                    O que nao foi encontrado nao entra — e a ausencia tambem fica registrada.
                  </div>
                  <div style={{display:'flex', gap:'8px', flexWrap:'wrap'}}>
                    <select
                      className="input select"
                      style={{flex:'1 1 200px', fontSize:'12px'}}
                      value={condEscolhido}
                      onChange={e => setCondEscolhido(e.target.value)}
                    >
                      <option value="">Escolha o checklist...</option>
                      <optgroup label="Inspecao contratada">
                        {modelos.filter(t => t.tipo === 'base').map(t => (
                          <option key={t.id} value={t.id}>{t.codigo} {t.revisao} - {t.nome}</option>
                        ))}
                      </optgroup>
                      <optgroup label="Achado em campo">
                        {modelos.filter(t => t.tipo === 'condicional').map(t => (
                          <option key={t.id} value={t.id}>{t.nome}</option>
                        ))}
                      </optgroup>
                    </select>
                    <button className="btn btn-secondary btn-sm" disabled={aplicando || travado} onClick={acrescentarModelo}>
                      {aplicando ? 'Acrescentando...' : 'Acrescentar'}
                    </button>
                  </div>
                </div>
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

          {/* Documentos */}
          <div className="card" style={{padding:'18px', marginTop:'20px'}}>
            <div style={{fontSize:'13px', fontWeight:600, marginBottom:'2px'}}>Documentos</div>
            <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'14px'}}>
              RDO, laudos, relatorios, ART e certificados desta intervencao. Os arquivos ficam
              privados ao cliente. Foto tem area propria, logo abaixo.
            </div>

            <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(170px, 1fr))', gap:'10px', marginBottom:'12px'}}>
              <div>
                <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'4px'}}>Arquivo</div>
                <input
                  type="file"
                  className="input"
                  style={{padding:'7px'}}
                  onChange={e => setArquivo(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
                />
              </div>
              <div>
                <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'4px'}}>Tipo</div>
                <select className="input select" value={docTipo} onChange={e => setDocTipo(e.target.value as TipoDocumento)}>
                  {TIPOS_DOCUMENTO.filter(t => t !== 'foto').map(t => (
                    <option key={t} value={t}>{TIPO_DOCUMENTO_LABEL[t]}</option>
                  ))}
                </select>
              </div>
              <div>
                <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'4px'}}>Titulo</div>
                <input className="input" value={docTitulo} onChange={e => setDocTitulo(e.target.value)} placeholder="Opcional - usa o nome do arquivo" />
              </div>
              <div>
                <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'4px'}}>Codigo</div>
                <input className="input" value={docCodigo} onChange={e => setDocCodigo(e.target.value)} placeholder="MD-OS-CL-001" />
              </div>
              <div>
                <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'4px'}}>Emitido em</div>
                <input type="date" className="input" value={docData} onChange={e => setDocData(e.target.value)} />
              </div>
            </div>

            <button className="btn btn-primary btn-sm" disabled={enviando || !arquivo} onClick={subirDocumento}>
              {enviando ? 'Enviando...' : 'Enviar documento'}
            </button>

            <div style={{marginTop:'18px'}}>
              {outrosDocumentos.length === 0 ? (
                <div style={{fontSize:'12px', color:'var(--text-muted)'}}>Nenhum documento anexado ainda.</div>
              ) : outrosDocumentos.map(d => (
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
                  {!travado && (
                    <button className="btn btn-danger btn-sm" onClick={() => apagarDocumento(d)}>Remover</button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* O registro fotografico e prova de execucao, nao material de
              leitura do cliente: sao centenas de fotos por maquina, e em
              grade elas afogam o checklist, que e o que a pessoa veio ler.
              As fotos continuam no banco e sustentam o relatorio; quem
              precisa olhar foto e quem executou. */}
          {isAdmin && (
            <FotosDaIntervencao
              supabase={supabase}
              subscriptionId={intervencao.subscription_id}
              interventionId={params.id}
              emitidoEm={intervencao.programada_para}
              fotos={fotos}
              checklist={checklist}
              travado={travado}
              aoMudar={recarregar}
            />
          )}
        </div>
      </main>
    </div>
  )
}
