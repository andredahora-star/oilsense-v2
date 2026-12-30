'use client'
import { useEffect, useState } from 'react'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { useRouter } from 'next/navigation'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

/** Onde fica o tenant escolhido pelo admin. A Sidebar grava, o useAuth le. */
export const TENANT_KEY = 'oilsense:tenant'

/**
 * Modo "ver como o cliente".
 *
 * Fica em sessionStorage de proposito: vale para esta aba, e some quando
 * ela fecha. Ninguem esquece o modo ligado e conclui, dias depois, que
 * perdeu o acesso de admin.
 *
 * Nao e seguranca — e um espelho. Serve para olhar a propria tela com os
 * olhos de quem vai receber o acesso, antes de a conta existir.
 */
export const MODO_CLIENTE_KEY = 'oilsense:modo-cliente'

export function modoCliente(): boolean {
  if (typeof window === 'undefined') return false
  return window.sessionStorage.getItem(MODO_CLIENTE_KEY) === '1'
}

export function verComoCliente(ligar: boolean) {
  if (typeof window === 'undefined') return
  if (ligar) window.sessionStorage.setItem(MODO_CLIENTE_KEY, '1')
  else window.sessionStorage.removeItem(MODO_CLIENTE_KEY)
  window.location.reload()
}

/** Modulos que o cliente enxerga. Vem de subscriptions.modulos. */
export interface Modulos {
  transformadores?: boolean
  redutores?: boolean
}

export interface Tenant {
  id: string
  company_name: string | null
  is_admin: boolean
  modulos: Modulos
}

const MODULOS_PADRAO: Modulos = { transformadores: true, redutores: true }

/**
 * Resolve qual tenant esta em uso.
 *
 * Para o cliente comum o RLS devolve uma linha so. Para o admin devolve
 * todas, e por isso a escolha precisa ser explicita: vem do localStorage
 * (gravado pelo seletor da Sidebar) e, na falta dele, cai na propria conta.
 */
export async function resolverTenant(
  sb: SupabaseClient
): Promise<{ tenant: Tenant | null; todos: Tenant[]; contaAdmin: boolean }> {
  const { data } = await sb
    .from('subscriptions')
    .select('id, company_name, is_admin, modulos')
    .order('company_name')

  const todos: Tenant[] = (data || []).map((s: any) => ({
    id: s.id,
    company_name: s.company_name,
    is_admin: !!s.is_admin,
    modulos: { ...MODULOS_PADRAO, ...(s.modulos || {}) },
  }))

  // Ser admin e propriedade da CONTA, nao do tenant que esta aberto na tela.
  // O RLS devolve uma linha so para o cliente e todas para o admin, entao
  // basta haver uma linha admin entre elas. Ler is_admin do tenant escolhido
  // era o que fazia o admin virar cliente ao abrir um cliente — e perder o
  // proprio seletor que o traria de volta.
  const contaAdmin = todos.some(t => t.is_admin)

  if (todos.length === 0) return { tenant: null, todos, contaAdmin: false }

  const escolhido = typeof window !== 'undefined' ? window.localStorage.getItem(TENANT_KEY) : null
  const tenant = todos.find(t => t.id === escolhido) || todos.find(t => t.is_admin) || todos[0]
  return { tenant, todos, contaAdmin }
}

export function useAuth() {
  const [user, setUser]   = useState<any>(null)
  const [subId, setSubId] = useState<string|null>(null)
  const [company, setCompany] = useState('')
  const [isAdmin, setIsAdmin] = useState(false)
  const [modulos, setModulos] = useState<Modulos>(MODULOS_PADRAO)
  const [loading, setLoading] = useState(true)
  const [alertCount, setAlertCount] = useState(0)
  const router = useRouter()

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) { router.push('/login'); return }
      setUser(session.user)
      // IMPORTANTE: nao filtrar por .eq('user_id', ...) aqui — subscriptions.user_id
      // guarda o criador original da conta, nao quem pode acessar. Deixar o RLS
      // filtrar sozinho. E nao usar .single(): com RLS de admin a query devolve
      // mais de uma linha e .single() lanca erro silencioso.
      const { tenant, contaAdmin } = await resolverTenant(supabase)
      // No modo espelho o app inteiro passa a tratar o admin como cliente.
      setIsAdmin(contaAdmin && !modoCliente())
      if (tenant) {
        setSubId(tenant.id)
        setCompany(tenant.company_name || '')
        setModulos(tenant.modulos)
        const { count } = await supabase.from('alerts').select('id',{count:'exact',head:true}).eq('subscription_id',tenant.id).eq('resolved',false)
        setAlertCount(count||0)
      }
      setLoading(false)
    })
  }, [])

  return { user, subId, company, loading, isAdmin, modulos, alertCount, supabase }
}
