import type { User } from "@supabase/supabase-js";
import { achievementSupabase } from "@/integrations/supabase/achievementClient";
import { SSO_AUTH_BASE_URL } from "@/config/sso-config";

export interface SsoResult {
  ok: boolean;
  error?: string;
  user?: User | null;
}

const SSO_SHARED_KEY = "mdk:sso:session";

type SectionSession = { access_token?: string; refresh_token?: string };

function writeSharedSections(payload: Record<string, unknown>): void {
  try {
    localStorage.setItem(SSO_SHARED_KEY, JSON.stringify(payload));
  } catch {
    /* تجاهل */
  }
}

/**
 * يشارك جلسة الإنجاز مع بقية الأقسام: يطلب من الوركر تجهيز جلسات
 * (anon / sutur / ajr / talaawat) ويكتبها في مفتاح الجلسة الموحّد الذي
 * تقرأه بقية الأقسام عند الإقلاع.
 */
export async function shareSessionWithSections(
  session?: SectionSession | null
): Promise<void> {
  const { data } = await achievementSupabase.auth.getSession();
  const main = session?.access_token ? session : data?.session;
  if (!main?.access_token || !main?.refresh_token) return;

  const payload: Record<string, unknown> = {
    achievement: {
      access_token: main.access_token,
      refresh_token: main.refresh_token,
    },
  };

  try {
    const res = await fetch(`${SSO_AUTH_BASE_URL}/provision-sections`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${main.access_token}`,
      },
      body: JSON.stringify({ mode: "sessions" }),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      const sections = (data?.sections || {}) as Record<string, SectionSession | null>;
      for (const key of Object.keys(sections)) {
        const s = sections[key];
        if (s?.access_token && s?.refresh_token) {
          payload[key] = {
            access_token: s.access_token,
            refresh_token: s.refresh_token,
          };
        }
      }
    }
  } catch {
    /* تجهيز الأقسام لا يجب أن يفشل تسجيل الدخول */
  }

  writeSharedSections(payload);
}

async function getAchievementUser(): Promise<User | null> {
  const { data, error } = await achievementSupabase.auth.getUser();
  return !error && data?.user ? data.user : null;
}

/**
 * يستبدل الـticket الصادر من Worker SSO بجلسة الإنجاز.
 *
 * الدردشة قسم اختياري: قد تحتوي التذكرة على جلسة دردشة أو لا تحتوي،
 * وفي كلتا الحالتين يكفي وجود جلسة الإنجاز لإتمام تسجيل الدخول.
 * (جلسة الدردشة — إن وُجدت — يحفظها المتصفح عبر صفحة /login/ المركزية.)
 */
export async function exchangeTicket(ticket: string): Promise<SsoResult> {
  try {
    const res = await fetch(
      `${SSO_AUTH_BASE_URL}/session?ticket=${encodeURIComponent(ticket)}`
    );
    if (!res.ok) return { ok: false, error: `ticket غير صالح (${res.status})` };

    const data = await res.json();
    const achievementSession = data?.achievement;

    if (!achievementSession?.access_token || !achievementSession?.refresh_token) {
      return { ok: false, error: "بيانات جلسة الإنجاز ناقصة" };
    }

    // التذكرة تحمل جلسات بقية الأقسام أيضاً — نحفظها في الجلسة الموحّد
    // حتى تفتح الأقسام (anon / sutur / ajr / talaawat) بنفس الحساب.
    const shared: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data || {})) {
      const s = value as SectionSession | null;
      if (s?.access_token && s?.refresh_token) {
        shared[key] = { access_token: s.access_token, refresh_token: s.refresh_token };
      }
    }
    if (shared.achievement) writeSharedSections(shared);

    const { data: sessionData, error: achErr } =
      await achievementSupabase.auth.setSession({
        access_token: achievementSession.access_token,
        refresh_token: achievementSession.refresh_token,
      });
    if (achErr) {
      return { ok: false, error: `فشل إنشاء جلسة الإنجاز: ${achErr.message}` };
    }

    const achUser = sessionData?.user ?? (await getAchievementUser());
    if (!achUser) {
      return { ok: false, error: "تعذر تأكيد جلسة الإنجاز بعد الدخول" };
    }

    return { ok: true, user: achUser };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "خطأ غير معروف",
    };
  }
}
