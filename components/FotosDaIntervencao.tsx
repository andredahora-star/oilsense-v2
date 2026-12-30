'use client'
//
// Registro fotografico da intervencao.
//
// Foto de campo chega em lote e ninguem vai preencher formulario cinquenta
// vezes: arrasta a pasta inteira e pronto. O vinculo com o item do
// checklist e opcional, feito depois e so nas fotos que provam um achado —
// que sao a minoria. Numa campanha de cinco maquinas deram doze itens nao
// conformes contra cento e cinquenta e tres conformes.
//
import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  enviarFotos, urlsDasFotos, marcarItemDaFoto, removerDocumento,
  tamanhoLegivel, LADO_MAXIMO_FOTO,
  type InterventionDocument, type ChecklistItem,
} from '@/lib/interventions'

interface Props {
  supabase: SupabaseClient
  subscriptionId: string
  interventionId: string
  /** Data da intervencao: vira a data de emissao das fotos. */
  emitidoEm?: string | null
  fotos: InterventionDocument[]
  checklist: ChecklistItem[]
  /** Registro fechado: a galeria vira so leitura (ver registroTravado). */
  travado?: boolean
  aoMudar: () => Promise<void> | void
}

export default function FotosDaIntervencao({
  supabase, subscriptionId, interventionId, emitidoEm, fotos, checklist, travado, aoMudar,
}: Props) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [arrastando, setArrastando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [feito, setFeito] = useState(0)
  const [total, setTotal] = useState(0)
  const [falhas, setFalhas] = useState<{ nome: string; motivo: string }[]>([])
  const [erro, setErro] = useState('')
  const entrada = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    let vivo = true
    if (fotos.length === 0) { setUrls({}); return }
    urlsDasFotos(supabase, fotos).then(m => { if (vivo) setUrls(m) })
    return () => { vivo = false }
  }, [supabase, fotos])

  async function receber(lista: FileList | File[] | null) {
    if (!lista) return
    const arquivos = Array.from(lista).filter(f => f.type.startsWith('image/'))
    const ignorados = Array.from(lista).length - arquivos.length
    if (arquivos.length === 0) {
      setErro(ignorados > 0 ? 'Nenhum dos arquivos e imagem.' : '')
      return
    }

    setErro(''); setFalhas([]); setEnviando(true)
    setFeito(0); setTotal(arquivos.length)

    const r = await enviarFotos(supabase, {
      subscriptionId,
      interventionId,
      arquivos,
      emitidoEm: emitidoEm || null,
      aoProgresso: (f, t) => { setFeito(f); setTotal(t) },
    })

    setFalhas(r.falhas)
    if (ignorados > 0) {
      setErro(ignorados + (ignorados === 1 ? ' arquivo nao era imagem e ficou de fora.'
                                           : ' arquivos nao eram imagem e ficaram de fora.'))
    }
    await aoMudar()
    setEnviando(false)
    if (entrada.current) entrada.current.value = ''
  }

  async function apontarItem(doc: InterventionDocument, item: string) {
    const { error } = await marcarItemDaFoto(supabase, doc.id, item || null)
    if (error) setErro('Nao foi possivel salvar o item: ' + error.message)
    await aoMudar()
  }

  async function remover(doc: InterventionDocument) {
    const { error } = await removerDocumento(supabase, doc)
    if (error) setErro('Nao foi possivel remover: ' + error.message)
    await aoMudar()
  }

  const comItem = fotos.filter(f => f.checklist_item).length
  const peso = fotos.reduce((s, f) => s + (f.arquivo_bytes || 0), 0)

  return (
    <div className="card" style={{padding:'18px', marginTop:'20px'}}>
      <div style={{fontSize:'13px', fontWeight:600, marginBottom:'2px'}}>Registro fotografico</div>
      <div style={{fontSize:'11px', color:'var(--text-muted)', marginBottom:'14px'}}>
        {travado ? (
          <>
            Fotos tiradas durante a execucao, com o carimbo de TAG, data e hora. Clique para
            abrir em tamanho cheio. A etiqueta verde diz a que item do checklist a foto se refere.
          </>
        ) : (
          <>
            Arraste a pasta inteira da maquina. As fotos sao reduzidas para {LADO_MAXIMO_FOTO} px antes de subir,
            o que mantem o carimbo de TAG, data e hora legivel e evita encher o armazenamento.
          </>
        )}
        {fotos.length > 0 && (
          <> {' '}Hoje sao {fotos.length} {fotos.length === 1 ? 'foto' : 'fotos'} ({tamanhoLegivel(peso)})
          {comItem > 0 ? `, ${comItem} com item apontado` : ''}.</>
        )}
      </div>

      {/* Area de arrastar. Some com o registro fechado: foto nova depois da
          devolucao nao e registro de campo, e documentar isso como se fosse
          atrapalha quem for ler o dossie depois. */}
      {!travado && (
      <div
        onDragOver={e => { e.preventDefault(); setArrastando(true) }}
        onDragLeave={() => setArrastando(false)}
        onDrop={e => { e.preventDefault(); setArrastando(false); receber(e.dataTransfer.files) }}
        onClick={() => !enviando && entrada.current?.click()}
        style={{
          border: '1.5px dashed ' + (arrastando ? 'var(--accent)' : 'var(--border)'),
          background: arrastando ? 'rgba(13,148,136,.06)' : 'transparent',
          borderRadius: '8px',
          padding: '22px 16px',
          textAlign: 'center',
          cursor: enviando ? 'default' : 'pointer',
          transition: 'border-color .12s, background .12s',
        }}
      >
        {enviando ? (
          <>
            <div style={{fontSize:'12px', fontWeight:600}}>Enviando {feito} de {total}...</div>
            <div className="health-bar-wrap" style={{marginTop:'10px', maxWidth:'280px', marginLeft:'auto', marginRight:'auto'}}>
              <div className="health-bar-fill" style={{
                width: (total ? Math.round((feito / total) * 100) : 0) + '%',
                background: 'var(--accent)',
              }} />
            </div>
            <div style={{fontSize:'11px', color:'var(--text-muted)', marginTop:'8px'}}>
              Cada foto e reduzida no navegador antes de subir. Nao feche a pagina.
            </div>
          </>
        ) : (
          <>
            <div style={{fontSize:'12px', fontWeight:600}}>Arraste as fotos aqui</div>
            <div style={{fontSize:'11px', color:'var(--text-muted)', marginTop:'4px'}}>
              ou clique para escolher. Pode mandar a pasta inteira de uma vez.
            </div>
          </>
        )}
        <input
          ref={entrada}
          type="file"
          accept="image/*"
          multiple
          style={{display:'none'}}
          onChange={e => receber(e.target.files)}
        />
      </div>
      )}

      {erro && (
        <div style={{fontSize:'11px', color:'var(--yellow)', marginTop:'10px'}}>{erro}</div>
      )}

      {falhas.length > 0 && (
        <div style={{marginTop:'10px', fontSize:'11px', color:'var(--red)'}}>
          <div style={{fontWeight:600, marginBottom:'3px'}}>
            {falhas.length} {falhas.length === 1 ? 'foto nao subiu' : 'fotos nao subiram'}:
          </div>
          {falhas.slice(0, 6).map((f, i) => (
            <div key={i} style={{color:'var(--text-muted)'}}>{f.nome} - {f.motivo}</div>
          ))}
          {falhas.length > 6 && (
            <div style={{color:'var(--text-muted)'}}>e mais {falhas.length - 6}.</div>
          )}
        </div>
      )}

      {/* Galeria */}
      {fotos.length === 0 ? (
        <div style={{fontSize:'12px', color:'var(--text-muted)', marginTop:'16px'}}>
          Nenhuma foto ainda.
        </div>
      ) : (
        <div style={{
          display:'grid',
          gridTemplateColumns:'repeat(auto-fill, minmax(132px, 1fr))',
          gap:'12px',
          marginTop:'16px',
        }}>
          {fotos.map(f => (
            <div key={f.id}>
              <div
                onClick={() => urls[f.id] && window.open(urls[f.id], '_blank', 'noopener')}
                title={f.arquivo_nome || f.titulo}
                style={{
                  position:'relative',
                  aspectRatio:'1 / 1',
                  borderRadius:'6px',
                  overflow:'hidden',
                  border:'1px solid var(--border)',
                  background:'rgba(148,163,184,.12)',
                  cursor: urls[f.id] ? 'zoom-in' : 'default',
                }}
              >
                {urls[f.id] && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={urls[f.id]}
                    alt={f.titulo}
                    style={{width:'100%', height:'100%', objectFit:'cover', display:'block'}}
                  />
                )}
                {f.checklist_item && (
                  <div style={{
                    position:'absolute', top:'5px', left:'5px',
                    background:'var(--accent)', color:'#fff',
                    fontSize:'9px', fontWeight:700, letterSpacing:'.4px',
                    padding:'2px 5px', borderRadius:'4px',
                  }}>
                    {f.checklist_item}
                  </div>
                )}
              </div>

              {travado ? (
                <div style={{fontSize:'10px', color:'var(--text-muted)', marginTop:'5px', textAlign:'center'}}>
                  {f.checklist_item || '--'}
                </div>
              ) : (
                <>
                  <select
                    className="input select"
                    style={{fontSize:'10px', padding:'4px 6px', marginTop:'5px', width:'100%'}}
                    value={f.checklist_item || ''}
                    onChange={e => apontarItem(f, e.target.value)}
                  >
                    <option value="">Sem item</option>
                    {checklist.map(c => (
                      <option key={c.id} value={c.item}>
                        {c.item} - {c.pergunta.slice(0, 58)}
                      </option>
                    ))}
                  </select>

                  <button
                    className="btn btn-secondary btn-sm"
                    style={{fontSize:'10px', padding:'3px 7px', marginTop:'4px', width:'100%'}}
                    onClick={() => remover(f)}
                  >
                    Remover
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
