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

/**
 * A partir de 'devolvido' a maquina ja voltou para o contratante e o que
 * esta registrado deixa de ser rascunho: o checklist e os anexos passam a
 * ser a prova do que foi feito em campo, e e essa prova que sustenta a
 * medicao. Dai em diante o cliente le e nao escreve.
 *
 * O admin continua podendo corrigir, porque erro de digitacao existe e
 * trancar quem emitiu o documento nao protege ninguem.
 */
export const ESTADOS_DE_REGISTRO_FECHADO: Estado[] = [
  'devolvido',
  'amostra_em_laboratorio',
  'laudo_recebido',
  'classificado',
  'dossie_fechado',
]

export function registroTravado(estado?: string | null, isAdmin?: boolean): boolean {
  if (isAdmin) return false
  return ESTADOS_DE_REGISTRO_FECHADO.includes(estado as Estado)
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
  /** Item do checklist a que a foto serve de prova. Opcional. */
  checklist_item?: string | null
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

// ---------------------------------------------------------------------
// Fotos
//
// Foto de campo e outro bicho: vem as dezenas, de uma vez, e ninguem vai
// preencher titulo e codigo cinquenta vezes. Entao: sobe em lote, com
// tipo fixo em 'foto', e so depois, nas que importam, aponta para o item
// do checklist que ela prova.
//
// A compressao acontece aqui no navegador. Foto de celular vem com 4 a 8
// MB; cinquenta por maquina, nas 121, passaria de 30 GB. Reduzida para
// 1600 px de lado maior, cada uma fica na casa de 300 KB e o carimbo de
// TAG, data e hora continua legivel.
// ---------------------------------------------------------------------

/** Lado maximo da foto depois de reduzida. O carimbo ainda se le. */
export const LADO_MAXIMO_FOTO = 1600

/**
 * Reduz a foto no navegador antes de subir.
 *
 * Devolve o arquivo original, sem mexer, quando nao e imagem, quando o
 * navegador nao sabe decodificar (HEIC do iPhone, por exemplo), quando
 * ja esta pequena, ou quando o resultado ficaria maior que o original.
 */
export async function comprimirImagem(
  arquivo: File,
  ladoMaximo = LADO_MAXIMO_FOTO,
  qualidade = 0.82,
): Promise<File> {
  if (typeof document === 'undefined') return arquivo
  if (!arquivo.type.startsWith('image/')) return arquivo

  let bitmap: ImageBitmap
  try {
    // from-image respeita a orientacao EXIF: foto de celular em pe nao
    // pode chegar deitada no relatorio.
    bitmap = await createImageBitmap(arquivo, { imageOrientation: 'from-image' })
  } catch {
    return arquivo
  }

  const maior = Math.max(bitmap.width, bitmap.height)
  if (maior <= ladoMaximo && arquivo.size <= 600 * 1024) {
    bitmap.close()
    return arquivo
  }

  const escala = Math.min(1, ladoMaximo / maior)
  const largura = Math.max(1, Math.round(bitmap.width * escala))
  const altura = Math.max(1, Math.round(bitmap.height * escala))

  const canvas = document.createElement('canvas')
  canvas.width = largura
  canvas.height = altura
  const ctx = canvas.getContext('2d')
  if (!ctx) { bitmap.close(); return arquivo }
  ctx.drawImage(bitmap, 0, 0, largura, altura)
  bitmap.close()

  const blob = await new Promise<Blob | null>(pronto =>
    canvas.toBlob(pronto, 'image/jpeg', qualidade),
  )
  if (!blob || blob.size >= arquivo.size) return arquivo

  const nome = arquivo.name.replace(/\.[^.]+$/, '') + '.jpg'
  return new File([blob], nome, { type: 'image/jpeg', lastModified: arquivo.lastModified })
}

export interface ResultadoDasFotos {
  enviadas: number
  falhas: { nome: string; motivo: string }[]
}

/**
 * Sobe varias fotos de uma vez. Uma falha nao derruba o lote: o que deu
 * certo fica, e o que falhou volta nomeado para quem enviou.
 */
export async function enviarFotos(
  sb: SupabaseClient,
  dados: {
    subscriptionId: string
    interventionId: string
    arquivos: File[]
    item?: string | null
    emitidoEm?: string | null
    aoProgresso?: (feito: number, total: number, nome: string) => void
  },
): Promise<ResultadoDasFotos> {
  const falhas: ResultadoDasFotos['falhas'] = []
  let enviadas = 0
  const total = dados.arquivos.length

  for (let i = 0; i < total; i++) {
    const original = dados.arquivos[i]
    dados.aoProgresso?.(i, total, original.name)

    try {
      const arquivo = await comprimirImagem(original)
      const caminho =
        `${dados.subscriptionId}/${dados.interventionId}/` +
        `foto-${Date.now()}-${i}-${nomeSeguro(arquivo.name)}`

      const { error: erroUpload } = await sb.storage
        .from(BUCKET_DOCS)
        .upload(caminho, arquivo, { upsert: false, contentType: arquivo.type })
      if (erroUpload) { falhas.push({ nome: original.name, motivo: erroUpload.message }); continue }

      const { error: erroLinha } = await sb.from('intervention_documents').insert({
        subscription_id: dados.subscriptionId,
        intervention_id: dados.interventionId,
        tipo: 'foto',
        titulo: original.name.replace(/\.[^.]+$/, '').slice(0, 120) || 'Foto',
        checklist_item: dados.item || null,
        emitido_em: dados.emitidoEm || null,
        arquivo_path: caminho,
        arquivo_nome: original.name,
        arquivo_bytes: arquivo.size,
      })

      if (erroLinha) {
        // nao deixa arquivo orfao no bucket
        await sb.storage.from(BUCKET_DOCS).remove([caminho])
        falhas.push({ nome: original.name, motivo: erroLinha.message })
        continue
      }
      enviadas++
    } catch (e: any) {
      falhas.push({ nome: original.name, motivo: e?.message || 'erro ao preparar o arquivo' })
    }
  }

  dados.aoProgresso?.(total, total, '')
  return { enviadas, falhas }
}

/**
 * Um link assinado por foto, numa chamada so. O bucket e privado, e
 * pedir um a um faria cinquenta idas ao servidor para montar a galeria.
 */
export async function urlsDasFotos(
  sb: SupabaseClient,
  docs: InterventionDocument[],
  segundos = 3600,
): Promise<Record<string, string>> {
  const comArquivo = docs.filter(d => d.arquivo_path)
  if (comArquivo.length === 0) return {}

  const { data } = await sb.storage
    .from(BUCKET_DOCS)
    .createSignedUrls(comArquivo.map(d => d.arquivo_path as string), segundos)

  const mapa: Record<string, string> = {}
  ;(data || []).forEach((assinada: any, i: number) => {
    if (assinada && assinada.signedUrl && comArquivo[i]) mapa[comArquivo[i].id] = assinada.signedUrl
  })
  return mapa
}

/** Aponta a foto para o item do checklist que ela prova, ou desfaz. */
export async function marcarItemDaFoto(sb: SupabaseClient, docId: string, item: string | null) {
  return sb.from('intervention_documents').update({ checklist_item: item || null }).eq('id', docId)
}

// ---------------------------------------------------------------------
// O certificado do laboratorio
//
// O arquivo pertence a analise, nao a intervencao: a maioria das maquinas
// com laudo nunca teve intervencao aberta. Vai para o mesmo bucket, numa
// pasta propria, mantendo o tenant como primeira pasta — que e o que o
// RLS do Storage confere.
// ---------------------------------------------------------------------

export async function anexarCertificado(
  sb: SupabaseClient,
  dados: { subscriptionId: string; analiseId: string; arquivo: File },
): Promise<{ erro: string | null }> {
  const caminho =
    `${dados.subscriptionId}/laudos/${dados.analiseId}-${nomeSeguro(dados.arquivo.name)}`

  const { error: erroUpload } = await sb.storage
    .from(BUCKET_DOCS)
    .upload(caminho, dados.arquivo, { upsert: true, contentType: dados.arquivo.type })
  if (erroUpload) return { erro: 'Falha ao enviar o certificado: ' + erroUpload.message }

  const { error } = await sb
    .from('lab_analyses')
    .update({
      arquivo_path: caminho,
      arquivo_nome: dados.arquivo.name,
      arquivo_bytes: dados.arquivo.size,
    })
    .eq('id', dados.analiseId)

  if (error) {
    await sb.storage.from(BUCKET_DOCS).remove([caminho])
    return { erro: 'Arquivo enviado, mas o registro falhou: ' + error.message }
  }
  return { erro: null }
}

/** Link temporario para abrir o certificado. O bucket e privado. */
export async function abrirCertificado(sb: SupabaseClient, a: LabAnalysis): Promise<string | null> {
  if (!a.arquivo_path) return null
  const { data } = await sb.storage.from(BUCKET_DOCS).createSignedUrl(a.arquivo_path, 120)
  return data?.signedUrl || null
}

export function tamanhoLegivel(bytes?: number | null): string {
  if (!bytes && bytes !== 0) return '--'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB'
  return (bytes / 1024 / 1024).toFixed(1) + ' MB'
}



// ---------------------------------------------------------------------
// Modelos de checklist
//
// O checklist nao e escrito a mao em cada intervencao: vem de um modelo.
// O item e COPIADO para a intervencao no momento em que o modelo e
// aplicado, entao revisar o modelo depois nao reescreve o passado.
// ---------------------------------------------------------------------

export interface ChecklistTemplate {
  id: string
  codigo: string
  nome: string
  revisao: string
  tipo: 'base' | 'condicional'
  gatilho: string | null
  descricao: string | null
  ativo: boolean
  /** O modelo base que entra sozinho quando uma intervencao e aberta. */
  padrao?: boolean
}

export const BLOCO_LABEL: Record<string, string> = {
  // PO-OS-CL-003 — preventiva com a maquina em operacao
  instrumentos: 'Instrumentos',
  condutores: 'Condutores',
  torque: 'Torque',
  estrutural: 'Inspecao estrutural',
  protecoes: 'Protecoes intrinsecas',
  eletromecanicos: 'Eletromecanicos',
  // PO-OS-CL-001 — intervencao de reparo em dois dias
  liberacao: 'Portao de liberacao (Anexo D)',
  dia1_manha: 'Dia 1 - manha: acesso, liberacao e limpeza',
  dia1_tarde: 'Dia 1 - tarde: inspecao, dispositivos e reaperto',
  coleta: 'Dia 1 - fechamento: coleta do fluido',
  dia2_preparacao: 'Dia 2 - manha: preparacao da superficie',
  dia2_aplicacao: 'Dia 2 - aplicacao e cura',
  dia2_fechamento: 'Dia 2 - tarde: vedacao, estanqueidade e devolucao',
  tanque: 'Tanque e parte ativa',
  painel: 'Painel e alojamento',
  acessorios: 'Acessorios e protecoes',
}

export async function listarTemplates(sb: SupabaseClient, tipo?: 'base' | 'condicional') {
  let q = sb.from('checklist_templates').select('*').eq('ativo', true).order('codigo')
  if (tipo) q = q.eq('tipo', tipo)
  const { data } = await q
  return (data || []) as ChecklistTemplate[]
}

/**
 * O modelo base que entra sozinho ao abrir uma intervencao.
 *
 * Antes era o primeiro por codigo, o que prendia toda intervencao nova ao
 * procedimento de reparo. Agora quem decide e a marcacao `padrao` no banco;
 * o primeiro por codigo so vale se ninguem estiver marcado.
 */
export async function modeloPadrao(sb: SupabaseClient): Promise<ChecklistTemplate | null> {
  const base = await listarTemplates(sb, 'base')
  return base.find(t => t.padrao) || base[0] || null
}

/** Copia os itens do modelo para a intervencao. Nao duplica o que ja esta la. */
export async function aplicarTemplate(
  sb: SupabaseClient,
  interventionId: string,
  templateId: string,
  origem: 'base' | 'condicional',
): Promise<{ erro: string | null; itens: number }> {
  const { data: itens } = await sb
    .from('checklist_template_items')
    .select('item, bloco, pergunta, ordem')
    .eq('template_id', templateId)
    .order('ordem')

  const linhas = (itens || []).map((i: any) => ({
    intervention_id: interventionId,
    template_id: templateId,
    origem,
    item: i.item,
    bloco: i.bloco,
    pergunta: i.pergunta,
    ordem: i.ordem,
  }))
  if (linhas.length === 0) return { erro: 'O modelo nao tem itens.', itens: 0 }

  const { error } = await sb
    .from('intervention_checklist')
    .upsert(linhas, { onConflict: 'intervention_id,item', ignoreDuplicates: true })

  return { erro: error ? error.message : null, itens: linhas.length }
}

/**
 * Abre uma intervencao e ja aplica o modelo base.
 * O codigo segue a TAG: CL_XV-07 vira CL-XV-07-2026-01.
 */
export async function criarIntervencao(
  sb: SupabaseClient,
  dados: {
    subscriptionId: string
    transformerId: string
    tag: string
    parque?: string | null
    programadaPara: string
    equipe: string[]
    numeroPt?: string
    observacoes?: string
  },
): Promise<{ id: string | null; erro: string | null }> {
  const ano = Number(dados.programadaPara.slice(0, 4)) || new Date().getFullYear()

  const { count } = await sb
    .from('interventions')
    .select('id', { count: 'exact', head: true })
    .eq('transformer_id', dados.transformerId)
    .gte('programada_para', ano + '-01-01')
    .lte('programada_para', ano + '-12-31')

  const seq = String((count || 0) + 1).padStart(2, '0')
  const codigo = `${dados.tag.replace(/_/g, '-')}-${ano}-${seq}`

  const { data, error } = await sb
    .from('interventions')
    .insert({
      subscription_id: dados.subscriptionId,
      transformer_id: dados.transformerId,
      codigo,
      parque: dados.parque || null,
      tag_wtg: dados.tag,
      estado: 'programado',
      programada_para: dados.programadaPara,
      numero_pt: dados.numeroPt || null,
      equipe: dados.equipe,
      observacoes: dados.observacoes || null,
    })
    .select('id')
    .limit(1)

  if (error) return { id: null, erro: 'Nao foi possivel abrir a intervencao: ' + error.message }
  const id = data && data[0] ? data[0].id : null
  if (!id) return { id: null, erro: 'A intervencao foi criada mas nao retornou id.' }

  const base = await modeloPadrao(sb)
  if (base) await aplicarTemplate(sb, id, base.id, 'base')

  return { id, erro: null }
}



// ---------------------------------------------------------------------
// Ficha do ativo
//
// Uma maquina, uma pagina: identificacao, historico de intervencoes,
// serie de ensaios e todo documento ja anexado — de qualquer visita.
// O historico pertence ao numero de serie, nao a posicao no parque.
// ---------------------------------------------------------------------

export interface Transformer {
  id: string
  subscription_id: string
  identificacao: string | null
  numero_serie: string | null
  circuito: string | null
  fabricante: string | null
  potencia_kva: number | null
  tensao_kv: string | null
  localizacao: string | null
  status: string | null
  health_score: number | null
}

export interface LabAnalysis {
  id: string
  data_coleta: string | null
  numero_laudo: string | null
  laboratorio: string | null
  oil_type: string | null
  oil_quality_status: string | null
  faixa: Faixa | null
  rigidez_kv: number | null
  agua_ppm: number | null
  saturacao_agua_pct: number | null
  acidez_mg_koh: number | null
  ponto_combustao_c: number | null
  intervention_id: string | null
  /** Transcrito do laudo, sem reescrita. Nao confundir com a conclusao da plataforma. */
  parecer_laboratorio: string | null
  /** O PDF do certificado, quando anexado. */
  arquivo_path?: string | null
  arquivo_nome?: string | null
  arquivo_bytes?: number | null
}

export interface FichaDoAtivo {
  transformador: Transformer | null
  intervencoes: Intervention[]
  analises: LabAnalysis[]
  documentos: InterventionDocument[]
}

export async function getFichaDoAtivo(sb: SupabaseClient, transformerId: string): Promise<FichaDoAtivo> {
  const [{ data: t }, { data: ints }, { data: ans }] = await Promise.all([
    sb.from('transformers').select('*').eq('id', transformerId).limit(1),
    sb.from('interventions').select('*').eq('transformer_id', transformerId)
      .order('programada_para', { ascending: false, nullsFirst: false }),
    sb.from('lab_analyses').select('*').eq('transformer_id', transformerId)
      .order('data_coleta', { ascending: true, nullsFirst: false }),
  ])

  const intervencoes = (ints || []) as Intervention[]
  let documentos: InterventionDocument[] = []
  if (intervencoes.length > 0) {
    const { data: docs } = await sb
      .from('intervention_documents')
      .select('*')
      .in('intervention_id', intervencoes.map(i => i.id))
      .order('emitido_em', { ascending: false, nullsFirst: false })
    documentos = (docs || []) as InterventionDocument[]
  }

  return {
    transformador: (t && t[0] ? t[0] : null) as Transformer | null,
    intervencoes,
    analises: (ans || []) as LabAnalysis[],
    documentos,
  }
}

/** Verdadeiro quando o valor furou o limite do fluido daquele transformador. */
export function foraDoLimite(a: LabAnalysis, campo: 'rigidez' | 'saturacao' | 'acidez' | 'combustao'): boolean {
  const L = limitesPara(a.oil_type)
  if (campo === 'rigidez')   return a.rigidez_kv != null && a.rigidez_kv < L.rigidez_kv
  if (campo === 'saturacao') return a.saturacao_agua_pct != null && a.saturacao_agua_pct > L.saturacao_pct
  if (campo === 'acidez')    return a.acidez_mg_koh != null && a.acidez_mg_koh > L.acidez_mgkoh
  if (campo === 'combustao') return L.combustao_c != null && a.ponto_combustao_c != null && a.ponto_combustao_c < L.combustao_c
  return false
}
