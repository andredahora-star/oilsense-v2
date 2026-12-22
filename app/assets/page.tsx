'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import Sidebar from '@/components/Sidebar'

export default function Assets() {
  const { user, subId, company, loading, isAdmin, alertCount, supabase } = useAuth()
  const [items, setItems] = useState<any[]>([])
  const [search, setSearch] = useState('')
  // Clicar no contador de Atencao ou Critico filtra a lista por ele. Antes os
  // cartoes eram so numero: mostravam que havia problema e nao levavam a ele.
  const [statusFiltro, setStatusFiltro] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    if (!subId) return
    supabase.from('transformers').select('*').eq('subscription_id', subId).order('health_score', {ascending:true}).then(({data}) => setItems(data||[]))
  }, [subId])

  if (loading) return <div className="loading-screen"><div className="spinner"/><span className="loading-text">Carregando...</span></div>

  const filtered = items.filter(t =>
    ((t.identificacao||'').toLowerCase().includes(search.toLowerCase()) ||
     (t.numero_serie||'').toLowerCase().includes(search.toLowerCase()) ||
     (t.localizacao||'').toLowerCase().includes(search.toLowerCase()))
    && (statusFiltro === null
        || (statusFiltro === 'sem' ? !t.status : t.status === statusFiltro))
  )
  const scoreColor = (s: number) => s >= 85 ? '#10b981' : s >= 70 ? '#fbbf24' : '#ef4444'
  const badgeClass = (s: string) => s === 'critico' ? 'badge-critico' : s === 'atencao' ? 'badge-atencao' : 'badge-normal'
  const badgeLabel = (s: string) => s === 'critico' ? 'Critico' : s === 'atencao' ? 'Atencao' : 'Normal'

  return (
    <div className="app-layout">
      <Sidebar email={user?.email} company={company} isAdmin={isAdmin} alertCount={alertCount} />
      <main className="main-content">
        <header className="page-header">
          <div>
            <h1 className="page-title">Transformadores</h1>
            <p className="page-subtitle">{items.length} transformador{items.length !== 1 ? 'es' : ''} monitorado{items.length !== 1 ? 's' : ''}</p>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => router.push('/import')}>Importar Laudos</button>
        </header>
        <div className="page-body">
          <div className="stat-grid" style={{marginBottom:'20px'}}>
            {[
              {l:'Total',     k:null,       v:items.length, c:'var(--text)'},
              {l:'Sem laudo', k:'sem',      v:items.filter(t=>!t.status).length, c:'var(--text-muted)'},
              {l:'Normal',    k:'normal',   v:items.filter(t=>t.status==='normal').length,  c:'#10b981'},
              {l:'Atencao',   k:'atencao',  v:items.filter(t=>t.status==='atencao').length, c:'#fbbf24'},
              {l:'Critico',   k:'critico',  v:items.filter(t=>t.status==='critico').length, c:'#ef4444'},
            ].map(s => {
              const ativo = statusFiltro === s.k
              return (
                <div
                  key={s.l}
                  className="stat-card"
                  onClick={() => setStatusFiltro(ativo ? null : s.k)}
                  title={s.k ? 'Mostrar so ' + s.l.toLowerCase() : 'Mostrar todos'}
                  style={{padding:'14px 18px', cursor:'pointer',
                          borderColor: ativo ? s.c : undefined,
                          boxShadow: ativo ? 'inset 0 0 0 1px ' + s.c : undefined}}
                >
                  <div className="stat-value" style={{fontSize:'24px', color:s.c}}>{s.v}</div>
                  <div className="stat-label">{s.l}</div>
                </div>
              )
            })}
          </div>
          <div style={{marginBottom:'16px'}}>
            <input className="input" value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por identificacao, serie ou localizacao..." />
          </div>
          {filtered.length === 0 ? (
            <div className="empty-state">
              <div className="empty-title">{search ? 'Nenhum resultado' : 'Nenhum transformador ainda'}</div>
              <div className="empty-text">{!search && 'Importe laudos DGA para cadastrar ativos automaticamente'}</div>
            </div>
          ) : filtered.map(t => {
            // Maquina sem laudo nao tem classificacao. Antes ela aparecia com
            // health 100 e "Normal", o que e o oposto da verdade: ela nao esta
            // boa, ela e desconhecida. Sem dado, a tela diz que nao sabe.
            const semDado = t.health_score == null || !t.status
            const score = t.health_score || 0
            const color = scoreColor(score)
            return (
              <div key={t.id} className="row-item" onClick={() => router.push('/assets/' + t.id)}>
                <div style={{width:'40px',height:'40px',borderRadius:'10px',background:'rgba(59,130,246,.08)',border:'1px solid rgba(59,130,246,.15)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                  <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M8 2L14 5.5V10.5L8 14L2 10.5V5.5L8 2Z" stroke="#3b82f6" strokeWidth="1.5" strokeLinejoin="round"/><circle cx="8" cy="8" r="2" fill="#3b82f6" opacity=".6"/></svg>
                </div>
                <div style={{flex:1, minWidth:0}}>
                  <div style={{fontSize:'14px',fontWeight:'600',marginBottom:'3px',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{t.identificacao || t.numero_serie}</div>
                  <div style={{fontSize:'12px',color:'var(--text-muted)',display:'flex',gap:'10px',flexWrap:'wrap'}}>
                    {t.fabricante && <span>{t.fabricante}</span>}
                    {t.potencia_kva && <span>{t.potencia_kva} kVA</span>}
                    {t.tensao_kv && <span>{t.tensao_kv}</span>}
                    {t.localizacao && <span>{t.localizacao}</span>}
                  </div>
                </div>
                <div style={{display:'flex',alignItems:'center',gap:'12px',flexShrink:0}}>
                  {semDado ? (
                    <>
                      <div style={{width:'80px',textAlign:'right',fontSize:'12px',color:'var(--text-dim)'}}>--</div>
                      <span style={{fontSize:'12px',padding:'3px 10px',borderRadius:'4px',border:'1px dashed var(--border)',color:'var(--text-muted)',whiteSpace:'nowrap'}}>Sem laudo</span>
                    </>
                  ) : (
                    <>
                      <div style={{width:'80px'}}>
                        <div style={{display:'flex',justifyContent:'space-between',marginBottom:'4px'}}>
                          <span style={{fontSize:'11px',color:'var(--text-muted)'}}>Health</span>
                          <span style={{fontSize:'12px',fontWeight:'700',color}}>{score}</span>
                        </div>
                        <div className="health-bar-wrap">
                          <div className="health-bar-fill" style={{width:score+'%', background:color}} />
                        </div>
                      </div>
                      <span className={"badge " + badgeClass(t.status)}>{badgeLabel(t.status)}</span>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </main>
    </div>
  )
}
