// Camada de dados das intervencoes de campo.
//
// O ciclo tem dois trilhos que correm em paralelo: a execucao em campo e o
// ciclo do fluido. Nao ha maquina de estados rigida — o que se garante e que
// toda mudanca fica registrada com data, em intervention_state_events.

import type { SupabaseClient } from '@supabase/supabase-js'

export const ESTADOS = [
  'programado',
  'liberado',
  'em_execucao',
  'reparo_em_cura',
  'estanqueidade_aprovada',
  'devolvido',
  'amostra_em_laboratorio',
  'laudo_recebido',
  'classificado',
  'dossie_fechado',
] as const

export type Estado = (typeof ESTADOS)[number]

/** Estado so da tela: a view fleet_status devolve isto para a maquina que
 *  ainda nao teve nenhuma intervencao. Nunca e gravado em interventions. */
export const NAO_PROGRAMADO = 'nao_programado' as const
export type EstadoPainel = Estado | typeof NAO_PROGRAMADO

export const ESTADO_LABEL: Record<EstadoPainel, string> = {
  nao_programado: 'Nao programado',
  programado: 'Programado',
  liberado: 'Liberado',
  em_execucao: 'Em execucao',
  reparo_em_cura: 'Reparo em cura',
  estanqueidade_aprovada: 'Estanqueidade aprovada',
  devolvido: 'Devolvido',
  amostra_em_laboratorio: 'Amostra em laboratorio',
  laudo_recebido: 'Laudo recebido',
  classificado: 'Classificado',
  dossie_fechado: 'Dossie fechado',
}

/** Quem move cada estado adiante — a coluna "responsavel" do painel. */
export const ESTADO_DONO: Record<EstadoPainel, 'CONTRATANTE' | 'H-END' | 'OilSense'> = {
  nao_programado: 'CONTRATANTE',
  programado: 'CONTRATANTE',
  liberado: 'CONTRATANTE',
  em_execucao: 'H-END',
  reparo_em_cura: 'OilSense',
  estanqueidade_aprovada: 'OilSense',
  devolvido: 'H-END',
  amostra_em_laboratorio: 'OilSense',
  laudo_recebido: 'OilSense',
  classificado: 'OilSense',
  dossie_fechado: 'OilSense',
}

/** Em que ponto do ciclo cada estado esta — define a cor na tela. */
export function faseDoEstado(estado?: string | null): 'parado' | 'campo' | 'laboratorio' | 'fechado' {
  if (estado === 'dossie_fechado') return 'fechado'
  if (estado === 'amostra_em_laboratorio' || estado === 'laudo_recebido' || estado === 'classificado') {
    return 'laboratorio'
  }
  if (!estado || estado === NAO_PROGRAMADO || estado === 'programado' || estado === 'liberado') return 'parado'
  return 'campo'
}

export const COR_FASE: Record<ReturnType<typeof faseDoEstado>, string> = {
  parado: '#cbd5e1',
  campo: '#d97706',
  laboratorio: '#2563eb',
  fechado: '#0d9488',
}

export type Faixa = 'segue' | 'tratar' | 'substituir'

export const FAIXA_LABEL: Record<Faixa, string> = {
  segue: 'Faixa 1 - Segue',
  tratar: 'Faixa 2 - Tratar',
  substituir: 'Faixa 3 - Substituir',
}

export const FAIXA_BADGE: Record<Faixa, string> = {
  segue: 'badge-normal',
  tratar: 'badge-atencao',
  substituir: 'badge-critico',
}

/**
 * Limites do fluido. Os de ester vegetal NAO sao os de oleo mineral:
 * agua se le como saturacao relativa (NBR 15422, IEEE C57.147) e o DGA
 * se interpreta pela IEEE C57.155.
 */
export const LIMITES = {
  vegetal: { rigidez_kv: 35, saturacao_pct: 30, acidez_mgkoh: 0.3, combustao_c: 300 },
  mineral: { rigidez_kv: 40, saturacao_pct: 20, acidez_mgkoh: 0.15, combustao_c: null as number | null },
}

export function limitesPara(oilType?: string | null) {
  const vegetal = (oilType || '').toLowerCase().includes('veget') ||
                  (oilType || '').toLowerCase().includes('ester')
  return vegetal ? LIMITES.vegetal : LIMITES.mineral
}

export interface FleetRow {
  transformer_id: string
  subscription_id: string
  numero_serie: string | null
  identificacao: string | null
  circuito: string | null
  fabricante: string | null
  localizacao: string | null
  health_score: number | null
  intervention_id: string | null
  intervention_codigo: string | null
  tag_wtg: string | null
  estado: EstadoPainel
  estado_em: string | null
  programada_para: string | null
  ultima_faixa: Faixa | null
  ultima_coleta: string | null
  oil_type: string | null
  pontos_estancados: number
}

export interface Intervention {
  id: string
  subscription_id: string
  transformer_id: string
  codigo: string
  parque: string | null
  tag_wtg: string
  estado: Estado
  estado_em: string
  programada_para: string | null
  iniciada_em: string | null
  concluida_em: string | null
  numero_pt: string | null
  equipe: string[]
  rdo_numero: string | null
  observacoes: string | null
}

export interface ChecklistItem {
  id: string
  item: string
  bloco: string
  pergunta: string
  resposta: 'sim' | 'nao' | 'nao_aplicavel' | null
  observacao: string | null
  respondido_em: string | null
}

export interface Repair {
  id: string
  local: string
  descricao: string | null
  metodo: string
  curado_em: string | null
  estanqueidade_ok: boolean | null
  estanqueidade_em: string | null
  reinspecionar_ate: string | null
  fotos: string[]
}

export interface StateEvent {
  id: string
  de: string | null
  para: string
  mudou_em: string
  nota: string | null
}

export async function getFleetStatus(sb: SupabaseClient, subId: string): Promise<FleetRow[]> {
  const { data } = await sb
    .from('fleet_status')
    .select('*')
    .eq('subscription_id', subId)
  return ((data || []) as FleetRow[]).sort(comparaTag)
}

export async function getIntervention(sb: SupabaseClient, id: string) {
  const [{ data: intervencao }, { data: checklist }, { data: reparos }, { data: eventos }] =
    await Promise.all([
      sb.from('interventions').select('*').eq('id', id).limit(1),
      sb.from('intervention_checklist').select('*').eq('intervention_id', id).order('item'),
      sb.from('intervention_repairs').select('*').eq('intervention_id', id),
      sb.from('intervention_state_events').select('*').eq('intervention_id', id).order('mudou_em'),
    ])

  return {
    intervencao: (intervencao && intervencao[0] ? intervencao[0] : null) as Intervention | null,
    checklist: (checklist || []) as ChecklistItem[],
    reparos: (reparos || []) as Repair[],
    eventos: (eventos || []) as StateEvent[],
  }
}

export async function setEstado(sb: SupabaseClient, id: string, estado: Estado) {
  // A data da mudanca e a trilha em intervention_state_events sao gravadas
  // pelo trigger no banco — nao mandar nada disso daqui.
  return sb.from('interventions').update({ estado }).eq('id', id)
}

export async function responderChecklist(
  sb: SupabaseClient,
  itemId: string,
  resposta: ChecklistItem['resposta'],
  observacao?: string,
) {
  return sb
    .from('intervention_checklist')
    .update({ resposta, observacao: observacao ?? null, respondido_em: new Date().toISOString() })
    .eq('id', itemId)
}

/** Ordem dos circuitos como estao no mapa do site, nao alfabetica. */
export const ORDEM_CIRCUITOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'XV', 'XVI', 'XVIII', 'XXI']

export function ordemCircuito(circuito?: string | null): number {
  const i = ORDEM_CIRCUITOS.indexOf(circuito || '')
  return i === -1 ? 99 : i
}

function comparaTag(a: FleetRow, b: FleetRow): number {
  const porCircuito = ordemCircuito(a.circuito) - ordemCircuito(b.circuito)
  if (porCircuito !== 0) return porCircuito
  return String(a.identificacao || '').localeCompare(String(b.identificacao || ''), 'pt-BR', { numeric: true })
}

export function agruparPorCircuito(frota: FleetRow[]): { circuito: string; maquinas: FleetRow[] }[] {
  const mapa = new Map<string, FleetRow[]>()
  for (const m of frota) {
    const chave = m.circuito || 'Sem circuito'
    if (!mapa.has(chave)) mapa.set(chave, [])
    mapa.get(chave)!.push(m)
  }
  const grupos: { circuito: string; maquinas: FleetRow[] }[] = []
  mapa.forEach((maquinas, circuito) => grupos.push({ circuito, maquinas }))
  return grupos.sort((a, b) => ordemCircuito(a.circuito) - ordemCircuito(b.circuito))
}

export function dataCurta(valor?: string | null): string {
  if (!valor) return '--'
  // O banco devolve 'YYYY-MM-DD' ou 'YYYY-MM-DDTHH:MM:SS+00'. Passar isso por
  // new Date() e formatar no fuso local empurra a meia-noite UTC para o dia
  // anterior no Brasil — e a tela passaria a discordar dos documentos. Por
  // isso a parte da data e lida direto, sem conversao de fuso.
  const m = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  const d = new Date(valor)
  if (isNaN(d.getTime())) return String(valor)
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}


// ---------------------------------------------------------------------
// Documentos da intervencao
//
// O arquivo vai para o bucket 'documentos', em
//   <subscription_id>/<intervention_id>/<arquivo>
// A primeira pasta e o tenant, e e ela que o RLS do Storage confere.
// ---------------------------------------------------------------------

export const BUCKET_DOCS = 'documentos'

export const TIPOS_DOCUMENTO = [
  'rdo',
  'laudo_fluido',
  'relatorio_tecnico',
  'rca',
  'medicao',
  'certificado',
  'art',
  'foto',
  'checklist',
  'outro',
] as const

export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number]

export const TIPO_DOCUMENTO_LABEL: Record<TipoDocumento, string> = {
  rdo: 'RDO - relatorio diario de obra',
  laudo_fluido: 'Laudo do fluido',
  relatorio_tecnico: 'Relatorio tecnico',
  rca: 'Analise de causa raiz',
  medicao: 'Medicao',
  certificado: 'Certificado',
  art: 'ART',
  foto: 'Registro fotografico',
  checklist: 'Checklist preenchido',
  outro: 'Outro',
}

export interface InterventionDocument {
  id: string
  subscription_id: string
  intervention_id: string
  tipo: TipoDocumento
  codigo: string | null
  titulo: string
  emitido_em: string | null
  arquivo_path: string | null
  arquivo_nome: string | null
  arquivo_bytes: number | null
  observacao: string | null
  created_at: string
}

export async function listarDocumentos(sb: SupabaseClient, interventionId: string) {
  const { data } = await sb
    .from('intervention_documents')
    .select('*')
    .eq('intervention_id', interventionId)
    .order('emitido_em', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
  return (data || []) as InterventionDocument[]
}

/** Tira acento e caractere estranho do nome, que vira caminho no Storage. */
export function nomeSeguro(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120)
}

export async function enviarDocumento(
  sb: SupabaseClient,
  dados: {
    subscriptionId: string
    interventionId: string
    arquivo: File
    tipo: TipoDocumento
    titulo: string
    codigo?: string
    emitidoEm?: string
    observacao?: string
  },
): Promise<{ erro: string | null }> {
  const caminho = `${dados.subscriptionId}/${dados.interventionId}/${Date.now()}-${nomeSeguro(dados.arquivo.name)}`

  const { error: erroUpload } = await sb.storage
    .from(BUCKET_DOCS)
    .upload(caminho, dados.arquivo, { upsert: false })
  if (erroUpload) return { erro: 'Falha ao enviar o arquivo: ' + erroUpload.message }

  const { error: erroLinha } = await sb.from('intervention_documents').insert({
    subscription_id: dados.subscriptionId,
    intervention_id: dados.interventionId,
    tipo: dados.tipo,
    titulo: dados.titulo,
    codigo: dados.codigo || null,
    emitido_em: dados.emitidoEm || null,
    observacao: dados.observacao || null,
    arquivo_path: caminho,
    arquivo_nome: dados.arquivo.name,
    arquivo_bytes: dados.arquivo.size,
  })

  if (erroLinha) {
    // nao deixa arquivo orfao no bucket
    await sb.storage.from(BUCKET_DOCS).remove([caminho])
    return { erro: 'Arquivo enviado, mas o registro falhou: ' + erroLinha.message }
  }
  return { erro: null }
}

/** Link temporario para abrir o arquivo. O bucket e privado. */
export async function abrirDocumento(sb: SupabaseClient, doc: InterventionDocument): Promise<string | null> {
  if (!doc.arquivo_path) return null
  const { data } = await sb.storage.from(BUCKET_DOCS).createSignedUrl(doc.arquivo_path, 60)
  return data?.signedUrl || null
}

export async function removerDocumento(sb: SupabaseClient, doc: InterventionDocument) {
  if (doc.arquivo_path) await sb.storage.from(BUCKET_DOCS).remove([doc.arquivo_path])
  return sb.from('intervention_documents').delete().eq('id', doc.id)
}

export function tamanhoLegivel(bytes?: number | null): string {
  if (!bytes && bytes !== 0) return '--'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB'
  return (bytes / 1024 / 1024).toFixed(1) + ' MB'
}
