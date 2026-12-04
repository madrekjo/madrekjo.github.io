import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { SIBLING_SUPABASE_URL, SIBLING_SUPABASE_ANON_KEY, SSO_AUTH_BASE_URL } from '@/config/sso-config';

// Supabase client لمشروع الإنجاز (achievement) — المصدر الأساسي لجلسة الدخول والبيانات.
// الدردشة قسم اختياري ولا تُشترط لجلسة الإنجاز.
// Import the achievement client like this:
// import { achievementSupabase } from "@/integrations/supabase/achievementClient";

export const achievementSupabase = createClient<Database>(SIBLING_SUPABASE_URL, SIBLING_SUPABASE_ANON_KEY, {
  auth: {
    storage: localStorage,
    persistSession: true,
    autoRefreshToken: true,
  }
});

// دوال الأدمن/الجولات/الدعم تعمل الآن داخل الوركر (ما اننشرت كـ Edge Functions).
// نُعيد توجيه استدعاءاتها فقط، وبقية الدوال تبقى كما هي.
const PROXIED_FUNCTIONS = new Set([
  'admin-delete-user',
  'admin-update-task',
  'admin-reset-all-tasks',
  'admin-user-actions',
  'send-support-message',
  'finalize-round',
]);

// الدخول/التسجيل بالرمز انتقلا إلى الوركر (لم تُنشر Edge Functions على المشروع الجديد).
const JSON_PROXY: Record<string, string> = {
  'code-login': '/code-login-json',
  'code-signup': '/code-signup-json',
};

const originalInvoke = achievementSupabase.functions.invoke.bind(achievementSupabase.functions);
(achievementSupabase.functions as { invoke: typeof achievementSupabase.functions.invoke }).invoke =
  (async (name: string, options?: { body?: unknown }) => {
    if (JSON_PROXY[name]) {
      try {
        const res = await fetch(`${SSO_AUTH_BASE_URL}${JSON_PROXY[name]}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(options?.body ?? {}),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            data: payload,
            error: Object.assign(new Error(payload?.error || `HTTP ${res.status}`), {
              status: res.status,
              context: { json: async () => payload },
            }),
          };
        }
        return { data: payload, error: null };
      } catch (err) {
        return { data: null, error: err instanceof Error ? err : new Error('worker_unreachable') };
      }
    }

    if (!PROXIED_FUNCTIONS.has(name)) return originalInvoke(name, options as never);

    const { data: { session } } = await achievementSupabase.auth.getSession();
    try {
      const res = await fetch(`${SSO_AUTH_BASE_URL}/ach/${name}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token ?? ''}`,
        },
        body: JSON.stringify(options?.body ?? {}),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { data: null, error: Object.assign(new Error(payload?.error || `HTTP ${res.status}`), { status: res.status }) };
      }
      return { data: payload, error: null };
    } catch (err) {
      return { data: null, error: err instanceof Error ? err : new Error('worker_unreachable') };
    }
  }) as typeof achievementSupabase.functions.invoke;
