'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { useRouter } from 'next/navigation'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

/** Onde fica o tenant escolhido pelo admin. A Sidebar grava, o useAuth le. */
export const TENANT_KEY = 'oilsense:tenant'

export function useAuth() {
  const [user, setUser]   = useState<any>(null)
  const [subId, setSubId] = useState<string|null>(null)
  const [company, setCompany] = useState('')
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [alertCount, setAlertCount] = useState(0)
  const router = useRouter()

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) { router.push('/login'); return }
      setUser(session.user)
      // IMPORTANTE: nao filtrar por .eq('user_id', ...) aqui — com o modelo
      // multiusuario, subscriptions.user_id so guarda o criador original da
      // conta, nao quem pode acessar. O RLS de subscriptions ja resolve isso
      // via subscription_members (qualquer membro da empresa passa), entao
      // basta deixar o RLS filtrar sozinho.
      // Tambem nao usar .single() aqui — com RLS de admin habilitada, a query
      // pode retornar mais de uma linha, e .single() lanca erro silencioso
      // deixando subId travado em null.
      //
      // E nao usar .limit(1): para o admin o RLS devolve TODOS os tenants, e
      // sem ordem definida o app caia num cliente arbitrario. Agora a escolha
      // e explicita (TENANT_KEY, gravado pelo seletor da Sidebar) e o padrao e
      // a propria conta do admin.
      const { data: subs } = await supabase
        .from('subscriptions')
        .select('id, company_name, is_admin')
        .order('company_name')
      const escolhido = typeof window !== 'undefined' ? window.localStorage.getItem(TENANT_KEY) : null
      const sub = (subs && subs.length > 0)
        ? (subs.find(s => s.id === escolhido) || subs.find(s => s.is_admin) || subs[0])
        : null
      if (sub) {
        setSubId(sub.id)
        setCompany(sub.company_name||'')
        setIsAdmin(!!sub.is_admin)
        const { count } = await supabase.from('alerts').select('id',{count:'exact',head:true}).eq('subscription_id',sub.id).eq('resolved',false)
        setAlertCount(count||0)
      }
      setLoading(false)
    })
  }, [])

  return { user, subId, company, loading, isAdmin, alertCount, supabase }
}
