// إعدادات SSO الموحدة عبر Cloudflare Worker
// القيم هنا قيم عامة (publishable/anon) وليست أسراراً.
// المشروع الشقيق: الإنجاز (achievement)

// رابط الـ Worker الفعلي على Cloudflare (workers.dev)
export const SSO_AUTH_BASE_URL = "https://madrekjo-sso.madrekjo.workers.dev";

export const SSO_TARGET = "/chat/";

// مشروع الإنجاز (achievement) — المشروع الشقيق المستخدم لإنشاء جلسته عند تسجيل الدخول الموحد.
// لا ننقل أي أسرار هنا؛ هذه القيم publishable/anon عامة.
export const SIBLING_SUPABASE_URL = "https://ugpqavdyvtsahgnurpmn.supabase.co";
export const SIBLING_SUPABASE_ANON_KEY =
  "sb_publishable_Ylinf6pKgM5zDcXrpAG1Zg_u5H3GRJ9";
