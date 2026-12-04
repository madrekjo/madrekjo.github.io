/**
 * sso-worker.js
 *
 * Cloudflare Worker for unified Google SSO across all platform sections.
 *
 * Flow:
 * 1. /login?target=/chat/        (target يجب أن يكون ضمن سجلّ SECTIONS)
 * 2. Google OAuth
 * 3. /callback
 * 4. Verify Google ID token
 * 5. Mint Supabase sessions لكل قسم نشط في SECTIONS (active فقط)
 * 6. Store sessions in D1 (ticket)
 * 7. Redirect to the requested app
 *
 * الأقسام المؤجلة (status: "maintenance") تُحال مباشرة إلى صفحة
 * «تحت الصيانة» — لا يُمنح لها أي جلسة حتى تُفعَّل في سجلّ SECTIONS.
 */

const DEFAULT_APP_ORIGIN = "https://madrekjo.github.io,https://madrekjo.study";

const GOOGLE_AUTH_ENDPOINT =
  "https://accounts.google.com/o/oauth2/v2/auth";

const GOOGLE_TOKEN_ENDPOINT =
  "https://oauth2.googleapis.com/token";

const GOOGLE_CERTS_ENDPOINT =
  "https://www.googleapis.com/oauth2/v3/certs";

const SUPPORTED_ISSUERS = [
  "https://accounts.google.com",
  "accounts.google.com",
];

/** صفحة «تحت الصيانة» الموحدة (تُنشر في جذر الموقع). */
const MAINTENANCE_URL =
  "https://madrekjo.github.io/maintenance.html";

/**
 * سجلّ أقسام المنصة الموحّدة.
 *
 * - `target`: مسار القسم على الموقع (يُستخدم مع ?target=...)
 * - `key`: مفتاح الجلسة في حمولة التذكرة (تستهلكه واجهة القسم)
 * - `name`: الاسم الظاهر في صفحة الصيانة
 * - `status`: "active" → يُمنح جلسة في الدخول الموحد،
 *             "maintenance" → القسم مؤجل (دخوله مغلق ويُحال للصيانة)
 * - `supabaseUrl`/`anonKey`: قاعدة القسم ومفتاحه القابل للنشر.
 *   تُملأ عند نقل القسم من maintenance إلى active.
 *
 * أي قسم نضيفه لاحقاً: أضِفه هنا مع supabaseUrl + anonKey + status
 * ثم وزّع صفحة AuthCallback في واجهته — صفر تغيير في باقي الوركر.
 */
const SECTIONS = [
  { target: "/chat/", key: "chat", name: "الدردشة", status: "active",
    supabaseUrl: "https://romocwtqzdnovfgtmwzb.supabase.co",
    anonKey: "sb_publishable_FxIiY1SHBKXkoByvKu0-Jg_msr2Qd45" },
  { target: "/achievement/", key: "achievement", name: "الإنجاز", status: "active",
    supabaseUrl: "https://ugpqavdyvtsahgnurpmn.supabase.co",
    anonKey: "sb_publishable_Ylinf6pKgM5zDcXrpAG1Zg_u5H3GRJ9" },
  { target: "/anon/", key: "anon", name: "أنا مجهول", status: "active",
    supabaseUrl: "https://jmucsccdxxizvqtkyieq.supabase.co",
    anonKey: "sb_publishable_9z430osiEJbuJ2vaENWixw_hHCUGb0L" },
  { target: "/sutur/", key: "sutur", name: "بين السطور", status: "active",
    supabaseUrl: "https://cfwnarueaparjbetagpi.supabase.co",
    anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNmd25hcnVlYXBhcmpiZXRhZ3BpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg5NzQ5MTQsImV4cCI6MjEwNDU1MDkxNH0.a96Oho0lpnX2Dtpa2q52m8BH1j_1-jr1ws95ET-aIqU" },
  { target: "/ask/", key: "ask", name: "اكتب سؤالك", status: "maintenance",
    supabaseUrl: "https://khqhlznlummkjdpssbds.supabase.co",
    anonKey: "sb_publishable_LJ47l76NmFo4lpLbMhi1WA_rO7WvtGC" },
  // أجر وثواب والتلاوات تتشاركان نفس مشروع Supabase (njdvogv…).
  { target: "/ajr/", key: "ajr", name: "أجر وثواب", status: "active",
    supabaseUrl: "https://njdvogvquzofnqqwyvyl.supabase.co",
    anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5qZHZvZ3ZxdXpvZm5xcXd5dnlsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxOTIyODQsImV4cCI6MjEwMzc2ODI4NH0.a0zbP1xm8rFuoTFSvbscdWo7HPZR2a9Dq3DEtZf_ua4" },
  { target: "/talaawat/", key: "talaawat", name: "التلاوات", status: "active",
    supabaseUrl: "https://njdvogvquzofnqqwyvyl.supabase.co",
    anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5qZHZvZ3ZxdXpvZm5xcXd5dnlsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxOTIyODQsImV4cCI6MjEwMzc2ODI4NH0.a0zbP1xm8rFuoTFSvbscdWo7HPZR2a9Dq3DEtZf_ua4" },
  { target: "/teacher-files/", key: "teacherFiles", name: "ملفات المعلمين", status: "maintenance",
    supabaseUrl: "https://gmqzdbdvybutfrjtgejr.supabase.co",
    anonKey: "sb_publishable_11T_W4ZNdJ74LfX22cWTPg_5XxYTd2B" },
];

/** الأقسام النشطة فقط تُمنح جلسات عند الدخول الموحد. */
const ACTIVE_SECTIONS = SECTIONS.filter(
  (s) => s.status === "active"
);

/* ---------------------------------------------------------------
   تطبيع وجهة العودة (target)
   ---------------------------------------------------------------
   كانت الوركر ترفض أي وجهة غير موجودة حرفياً في SECTIONS وتُعيد
   400 «Unknown target "..."» — فأي رابط داخلي مثل /index.html أو
   /2009/index.html أو /sutur/?v=63 كان يُفشل تسجيل الدخول برسالة
   خام أمام المستخدم.

   الآن: أي مسار داخلي مقبول، ونُقرنه إلى قسم معروف (أو "/")،
   مع منع التحويل إلى موقع خارجي (open redirect).
   --------------------------------------------------------------- */

/**
 * يقبل المسار الداخلي فقط.
 * يرجع null إن كان المسار خارجياً أو مشبوهاً (//evil.com أو /\evil.com).
 */
function safeLocalPath(raw) {
  if (typeof raw !== "string") return null;

  const value = raw.trim();

  if (!value) return null;
  if (!value.startsWith("/")) return null;   /* رابط كامل أو بروتوكول */
  if (value.startsWith("//")) return null;   /* //evil.com */
  if (value.startsWith("/\\")) return null;  /* /\evil.com */
  if (value.includes("\\")) return null;      /* /\ أو \ */
  if (value.includes("\n") || value.includes("\r")) return null;
  if (value.length > 2048) return null;

  return value;
}

/**
 * يقنّن المسار إلى وجهة معروفة: "/" أو مسار قسم في SECTIONS.
 * أي مسار آخر (صفحة عميقة مثل /2009/engineering.html) → "/".
 */
function canonicalTarget(raw) {
  const safe = safeLocalPath(raw);

  if (!safe) return "/";

  let path = safe.split("#")[0].split("?")[0];

  path = path.replace(/\/{2,}/g, "/");
  path = path.replace(/\/index\.html$/i, "/");

  if (!path || path === "/") return "/";

  const dir = path.endsWith("/") ? path : `${path}/`;

  const section = SECTIONS.find(
    (s) => dir === s.target || dir.startsWith(s.target)
  );

  return section ? section.target : "/";
}

/** وجهة العودة الكاملة (مع الاستعلام والجزء) بعد نجاح الدخول. */
function safeReturnPath(raw) {
  return safeLocalPath(raw) || "/";
}

/* ---------------------------------------------------------------
   الحظر الموحد (مركزي): قائمة المحظورين تعيش في قاعدة الشات
   (romocwtqzdnovfgtmwzb) عبر جدول global_bans + RPC is_global_banned.
   الوركر يفحصها عند كل تسجيل دخول قبل منح الجلسات، فيُحرم
   المحظور من كل الأقسام دفعة واحدة.
   --------------------------------------------------------------- */
const CENTRAL_BAN_URL =
  "https://romocwtqzdnovfgtmwzb.supabase.co";
const CENTRAL_BAN_KEY =
  "sb_publishable_FxIiY1SHBKXkoByvKu0-Jg_msr2Qd45";

/** فحص القائمة المركزية: هل البريد محظور حظراً موحداً؟ فشل الفحص =
 *  عدم تأكيد — يُمرَّر (fail-open) ليُسجَّل في السجلات فقط. */
async function isGlobalBanned(env, email) {
  if (!email) return false;

  try {
    const res = await fetch(
      `${CENTRAL_BAN_URL}/rest/v1/rpc/is_global_banned`,
      {
        method: "POST",
        headers: {
          apikey: CENTRAL_BAN_KEY,
          Authorization: `Bearer ${CENTRAL_BAN_KEY}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          p_email: email.toLowerCase(),
        }),
      }
    );

    if (!res.ok) {
      console.error(
        `[sso] is_global_banned check failed (${res.status})`,
        email.toLowerCase()
      );
      return false;
    }

    const result = await res.json();
    return result === true;
  } catch (err) {
    console.error(
      "[sso] is_global_banned check threw:",
      err
    );
    return false;
  }
}

const TICKET_TTL_SECONDS = 300;


/* =========================================================
   Base64URL helpers
   ========================================================= */

function b64urlEncode(str) {
  const bytes = new TextEncoder().encode(str);

  let bin = "";

  for (const b of bytes) {
    bin += String.fromCharCode(b);
  }

  return btoa(bin)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}


function b64urlDecode(str) {
  const pad =
    str.length % 4 === 0
      ? ""
      : "=".repeat(4 - (str.length % 4));

  const b64 =
    str
      .replace(/-/g, "+")
      .replace(/_/g, "/") + pad;

  const bin = atob(b64);

  const bytes = new Uint8Array(bin.length);

  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }

  return new TextDecoder().decode(bytes);
}


function b64urlToArrayBuffer(str) {
  const pad =
    str.length % 4 === 0
      ? ""
      : "=".repeat(4 - (str.length % 4));

  const b64 =
    str
      .replace(/-/g, "+")
      .replace(/_/g, "/") + pad;

  const bin = atob(b64);

  const bytes = new Uint8Array(bin.length);

  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }

  return bytes.buffer;
}


/* =========================================================
   Crypto helpers
   ========================================================= */

async function hmacSign(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    {
      name: "HMAC",
      hash: "SHA-256",
    },
    false,
    ["sign"]
  );

  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(message)
  );

  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}


function constantTimeEqual(a, b) {
  if (
    typeof a !== "string" ||
    typeof b !== "string" ||
    a.length !== b.length
  ) {
    return false;
  }

  let diff = 0;

  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return diff === 0;
}


function parseJwt(token) {
  const parts = token.split(".");

  if (parts.length !== 3) {
    return null;
  }

  try {
    const header = JSON.parse(
      b64urlDecode(parts[0])
    );

    const payload = JSON.parse(
      b64urlDecode(parts[1])
    );

    return {
      header,
      payload,
    };
  } catch {
    return null;
  }
}


/* =========================================================
   Google ID Token verification
   ========================================================= */

async function verifyIdToken(env, token) {
  const parsed = parseJwt(token);

  if (!parsed) {
    console.error(
      "[sso][google] Could not parse Google ID token"
    );

    return null;
  }

  const { header, payload } = parsed;

  const now = Math.floor(Date.now() / 1000);

  console.log("[sso][google] ID token claims:", {
    issuer: payload.iss || null,
    audienceMatches:
      payload.aud === env.GOOGLE_CLIENT_ID,
    emailVerified:
      payload.email_verified ?? null,
    hasEmail:
      Boolean(payload.email),
    expiresIn:
      typeof payload.exp === "number"
        ? payload.exp - now
        : null,
  });

  if (
    payload.aud !==
    env.GOOGLE_CLIENT_ID
  ) {
    console.error(
      "[sso][google] Audience mismatch"
    );

    return null;
  }

  if (
    !SUPPORTED_ISSUERS.includes(
      payload.iss
    )
  ) {
    console.error(
      "[sso][google] Invalid issuer:",
      payload.iss
    );

    return null;
  }

  if (
    typeof payload.exp !== "number" ||
    payload.exp < now
  ) {
    console.error(
      "[sso][google] ID token expired"
    );

    return null;
  }

  if (
    typeof payload.iat === "number" &&
    payload.iat > now + 300
  ) {
    console.error(
      "[sso][google] Invalid issued-at time"
    );

    return null;
  }

  const certsRes = await fetch(
    GOOGLE_CERTS_ENDPOINT
  );

  if (!certsRes.ok) {
    console.error(
      "[sso][google] Failed to fetch Google JWKS:",
      certsRes.status
    );

    return null;
  }

  const certs = await certsRes.json();

  const jwk = (certs.keys || []).find(
    (k) =>
      k.kid === header.kid &&
      k.kty === "RSA"
  );

  if (!jwk) {
    console.error(
      "[sso][google] Matching Google signing key not found"
    );

    return null;
  }

  const publicKey =
    await crypto.subtle.importKey(
      "jwk",
      {
        kty: "RSA",
        n: jwk.n,
        e: jwk.e,
        alg: "RS256",
      },
      {
        name:
          "RSASSA-PKCS1-v1_5",
        hash: "SHA-256",
      },
      false,
      ["verify"]
    );

  const [h, b, s] =
    token.split(".");

  const ok =
    await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      publicKey,
      b64urlToArrayBuffer(s),
      new TextEncoder().encode(
        `${h}.${b}`
      )
    );

  if (!ok) {
    console.error(
      "[sso][google] Google ID token signature invalid"
    );

    return null;
  }

  console.log(
    "[sso][google] ID token verified successfully"
  );

  return payload;
}


/* =========================================================
   Supabase session
   ========================================================= */

async function mintSession(
  env,
  label,
  supabaseUrl,
  anonKey,
  idToken
) {
  const endpoint =
    `${supabaseUrl}/auth/v1/token?grant_type=id_token`;

  console.log(
    `\n[sso][debug][${label}] ================================`
  );

  console.log(
    `[sso][debug][${label}] Starting Supabase session creation`
  );

  console.log(
    `[sso][debug][${label}] URL:`,
    endpoint
  );

  console.log(
    `[sso][debug][${label}] URL valid:`,
    Boolean(supabaseUrl)
  );

  console.log(
    `[sso][debug][${label}] ANON key present:`,
    Boolean(anonKey)
  );

  console.log(
    `[sso][debug][${label}] ANON key length:`,
    typeof anonKey === "string"
      ? anonKey.length
      : 0
  );

  console.log(
    `[sso][debug][${label}] Google ID token present:`,
    Boolean(idToken)
  );

  console.log(
    `[sso][debug][${label}] Google ID token length:`,
    typeof idToken === "string"
      ? idToken.length
      : 0
  );

  if (!supabaseUrl) {
    throw new Error(
      `${label}: SUPABASE_URL missing`
    );
  }

  if (!anonKey) {
    throw new Error(
      `${label}: ANON_KEY missing`
    );
  }

  if (!idToken) {
    throw new Error(
      `${label}: Google ID token missing`
    );
  }

  let res;

  try {
    res = await fetch(endpoint, {
      method: "POST",

      headers: {
        apikey: anonKey,
        Authorization:
          `Bearer ${anonKey}`,
        "Content-Type":
          "application/json",
        Accept:
          "application/json",
      },

      body: JSON.stringify({
        provider: "google",
        id_token: idToken,
      }),
    });
  } catch (networkError) {
    console.error(
      `[sso][debug][${label}] Network error:`,
      networkError
    );

    throw new Error(
      `${label}: Supabase network request failed`
    );
  }

  console.log(
    `[sso][debug][${label}] HTTP status:`,
    res.status
  );

  console.log(
    `[sso][debug][${label}] HTTP status text:`,
    res.statusText
  );

  console.log(
    `[sso][debug][${label}] Content-Type:`,
    res.headers.get(
      "content-type"
    )
  );

  console.log(
    `[sso][debug][${label}] Server:`,
    res.headers.get("server")
  );

  console.log(
    `[sso][debug][${label}] Request ID:`,
    res.headers.get(
      "x-request-id"
    )
  );

  const rawBody =
    await res.text();

  /*
   * IMPORTANT:
   * We intentionally print the raw response from Supabase.
   *
   * We DO NOT print:
   * - anon key
   * - Google ID token
   * - access token
   * - refresh token
   */

  console.log(
    `[sso][debug][${label}] RAW SUPABASE RESPONSE:`,
    rawBody
  );

  let body = null;

  try {
    body =
      JSON.parse(rawBody);
  } catch {
    console.log(
      `[sso][debug][${label}] Response is not JSON`
    );
  }

  if (!res.ok) {
    // Safe diagnostic: only status + error/error_description/msg from Supabase.
    // Never logs any token, key, or the raw response body.
    const safe = body || {};
    console.error(
      `[sso][diagnostic][${label}] SUPABASE REQUEST FAILED`,
      {
        project: label,
        status: res.status,
        error: safe.error || null,
        error_description: safe.error_description || null,
        msg: safe.msg || null,
      }
    );

    throw new Error(
      `${label}: Supabase returned HTTP ${res.status}`
    );
  }

  if (
    !body ||
    !body.access_token
  ) {
    // Safe diagnostic: only status + error/error_description/msg.
    const safe = body || {};
    console.error(
      `[sso][diagnostic][${label}] SUPABASE RESPONSE HAS NO ACCESS TOKEN`,
      {
        project: label,
        status: res.status,
        error: safe.error || null,
        error_description: safe.error_description || null,
        msg: safe.msg || null,
      }
    );

    throw new Error(
      `${label}: Supabase did not return access_token`
    );
  }

  console.log(
    `[sso][debug][${label}] Session created successfully`
  );

  console.log(
    `[sso][debug][${label}] ================================\n`
  );

  return body;
}


/* =========================================================
   CORS
   ========================================================= */

function allowedOrigins(env) {
  const raw =
    env.ALLOWED_ORIGINS ||
    DEFAULT_APP_ORIGIN;

  return raw
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
}


function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin":
      origin,

    "Access-Control-Allow-Methods":
      "GET, OPTIONS",

    "Access-Control-Allow-Headers":
      "Content-Type, Authorization",

    "Access-Control-Max-Age":
      "86400",

    Vary: "Origin",
  };
}


/* =========================================================
   /login
   ========================================================= */

async function handleLogin(
  request,
  env
) {
  const url =
    new URL(request.url);

  // الوجهة كما طلبها الموقع: نقبل أي مسار داخلي، ونُرجع "/" لغير الآمن.
  const requestedTarget =
    url.searchParams.get(
      "target"
    ) ||
    "/";

  // الوجهة المُقنَّنة (قسم معروف أو "/") — تُستعمل لاختيار القسم.
  const target =
    canonicalTarget(
      requestedTarget
    );

  // وجهة العودة الكاملة (مسار داخلي آمن) — تُحفظ في التذكرة.
  const returnTo =
    safeReturnPath(
      requestedTarget
    );

  // "/" = الرئيسية: وجهة دخول صالحة دون أن تكون قسماً.
  const section =
    target === "/"
      ? null
      : SECTIONS.find(
          (s) => s.target === target
        );

  // الأقسام المؤجلة (لم يُربط بالدخول الموحد بعد) → صفحة تحت الصيانة.
  if (section && section.status !== "active") {
    console.log(
      "[sso][login] Section deferred (maintenance):",
      section.key
    );

    return Response.redirect(
      `${MAINTENANCE_URL}?section=${encodeURIComponent(
        section.key
      )}`,
      302
    );
  }

  const statePayload =
    b64urlEncode(
      JSON.stringify({
        target,
        returnTo,
        nonce:
          crypto.randomUUID(),
      })
    );

  const sig =
    await hmacSign(
      env.SSO_HMAC_KEY,
      statePayload
    );

  const state =
    `${statePayload}.${sig}`;

  const redirectUri =
    env.REDIRECT_URI ||
    `${new URL(request.url).origin}/callback`;

  const authUrl =
    new URL(
      GOOGLE_AUTH_ENDPOINT
    );

  authUrl.searchParams.set(
    "client_id",
    env.GOOGLE_CLIENT_ID
  );

  authUrl.searchParams.set(
    "redirect_uri",
    redirectUri
  );

  authUrl.searchParams.set(
    "response_type",
    "code"
  );

  authUrl.searchParams.set(
    "scope",
    "openid email profile"
  );

  authUrl.searchParams.set(
    "state",
    state
  );

  authUrl.searchParams.set(
    "prompt",
    "select_account"
  );

  authUrl.searchParams.set(
    "access_type",
    "offline"
  );

  console.log(
    "[sso][login] Redirecting to Google",
    {
      target,
      redirectUri,
    }
  );

  return Response.redirect(
    authUrl.toString(),
    302
  );
}


/* =========================================================
   /callback
   ========================================================= */

async function handleCallback(
  request,
  env
) {
  const url =
    new URL(request.url);

  console.log(
    "\n[sso][callback] =================================="
  );

  console.log(
    "[sso][callback] Callback received"
  );

  console.log(
    "[sso][callback] Origin:",
    url.origin
  );

  const error =
    url.searchParams.get(
      "error"
    );

  if (error) {
    console.error(
      "[sso][callback] Google returned error:",
      error
    );

    return new Response(
      `Google rejected the login: ${error}`,
      {
        status: 400,
      }
    );
  }

  const code =
    url.searchParams.get(
      "code"
    );

  const state =
    url.searchParams.get(
      "state"
    );

  if (!code || !state) {
    return new Response(
      "Missing code or state",
      {
        status: 400,
      }
    );
  }

  console.log(
    "[sso][callback] Google authorization code received"
  );

  console.log(
    "[sso][callback] State received"
  );

  const parts =
    state.split(".");

  if (parts.length !== 2) {
    return new Response(
      "Invalid state",
      {
        status: 400,
      }
    );
  }

  const [
    statePayload,
    sig,
  ] = parts;

  const expected =
    await hmacSign(
      env.SSO_HMAC_KEY,
      statePayload
    );

  if (
    !constantTimeEqual(
      sig,
      expected
    )
  ) {
    console.error(
      "[sso][callback] State signature mismatch"
    );

    return new Response(
      "Invalid state",
      {
        status: 400,
      }
    );
  }

  let parsed;

  try {
    parsed =
      JSON.parse(
        b64urlDecode(
          statePayload
        )
      );
  } catch {
    return new Response(
      "Invalid state",
      {
        status: 400,
      }
    );
  }

  // نقنّن الوجهة: "/" أو قسم معروف. لا نرفض الطلب أبداً — الرفض كان
  // يُظهر «Invalid state» أمام المستخدم.
  const target =
    canonicalTarget(
      parsed &&
        parsed.target
    );

  const returnTo =
    safeReturnPath(
      parsed &&
        parsed.returnTo
    );

  console.log(
    "[sso][callback] Target:",
    target
  );

  /* -------------------------------------------------------
     Exchange Google authorization code
     ------------------------------------------------------- */

  const redirectUri =
    env.REDIRECT_URI ||
    `${new URL(request.url).origin}/callback`;

  console.log(
    "[sso][google] Exchanging authorization code"
  );

  console.log(
    "[sso][google] Redirect URI:",
    redirectUri
  );

  let tokenRes;

  try {
    tokenRes =
      await fetch(
        GOOGLE_TOKEN_ENDPOINT,
        {
          method: "POST",

          headers: {
            "Content-Type":
              "application/x-www-form-urlencoded",
          },

          body:
            new URLSearchParams({
              code,
              client_id:
                env.GOOGLE_CLIENT_ID,
              client_secret:
                env.GOOGLE_CLIENT_SECRET,
              redirect_uri:
                redirectUri,
              grant_type:
                "authorization_code",
            }),
        }
      );
  } catch (err) {
    console.error(
      "[sso][google] Network error while exchanging code:",
      err
    );

    return new Response(
      "Google token exchange network error",
      {
        status: 502,
      }
    );
  }

  const tokenRaw =
    await tokenRes.text();

  let tokenData = null;

  try {
    tokenData =
      JSON.parse(tokenRaw);
  } catch {
    console.error(
      "[sso][google] Google returned non-JSON response"
    );
  }

  console.log(
    "[sso][google] Token exchange HTTP status:",
    tokenRes.status
  );

  if (!tokenRes.ok) {
    // Safe diagnostic: only status + error/error_description. Never the code,
    // client_secret, or any token from Google's response body.
    const safe = tokenData || {};
    console.error(
      "[sso][google] Token exchange failed:",
      {
        status:
          tokenRes.status,
        error:
          safe.error || null,
        error_description:
          safe.error_description || null,
      }
    );

    return new Response(
      "Token exchange with Google failed",
      {
        status: 502,
      }
    );
  }

  if (
    !tokenData ||
    !tokenData.id_token
  ) {
    console.error(
      "[sso][google] Google did not return an ID token",
      {
        responseKeys:
          tokenData
            ? Object.keys(
                tokenData
              )
            : [],
      }
    );

    return new Response(
      "Google did not return an ID token",
      {
        status: 502,
      }
    );
  }

  console.log(
    "[sso][google] Google token exchange successful"
  );

  /* -------------------------------------------------------
     Verify Google ID token
     ------------------------------------------------------- */

  const claims =
    await verifyIdToken(
      env,
      tokenData.id_token
    );

  if (!claims) {
    return new Response(
      "Invalid id_token from Google",
      {
        status: 401,
      }
    );
  }

  if (
    claims.email_verified === false
  ) {
    return new Response(
      "Email is not verified",
      {
        status: 401,
      }
    );
  }

  console.log(
    "[sso][google] Google account verified"
  );

  /* -------------------------------------------------------
     الحظر الموحد: رفض المحظور قبل منح أي جلسة (كل الأقسام)
     ------------------------------------------------------- */

  const banned =
    await isGlobalBanned(
      env,
      claims.email
    );

  if (banned) {
    console.warn(
      `[sso] Global ban hit for "${claims.email}" — login denied`
    );

    const banAppOrigin =
      (env.APP_ORIGIN ||
        DEFAULT_APP_ORIGIN)
        .split(",")[0]
        .trim();

    return Response.redirect(
      `${banAppOrigin}/login/?banned=1`,
      302
    );
  }

  /* -------------------------------------------------------
     Mint Supabase sessions (لكل الأقسام النشطة فقط)
     ------------------------------------------------------- */

  let sessions = {};

  try {
    console.log(
      "[sso] Starting Supabase sessions..."
    );

    // منح مرن: الصمود مدخل فردي لا يُسقط الدخول كاملاً. قسمٌ فشل
    // (مثل: لم يُفعَّل مزود Google في قاعدته بعد) يُسجَّل فقط ولا يظهر
    // في التذكرة، حتى لا ينقطع تسجيل الدخول على سائر الأقسام.
    const results = await Promise.allSettled(
      ACTIVE_SECTIONS.map(
        async (section) =>
          mintSession(
            env,
            section.key,
            section.supabaseUrl,
            section.anonKey,
            tokenData.id_token
          )
      )
    );

    results.forEach((res, i) => {
      const section = ACTIVE_SECTIONS[i];
      if (res.status === "fulfilled") {
        sessions[section.key] = res.value;
      } else {
        console.error(
          `[sso] mintSession failed for "${section.key}":`,
          res.reason?.message || "unknown error"
        );
      }
    });
  } catch (err) {
    console.error(
      "[sso] mintSession loop error:",
      err
    );

    return new Response(
      "Failed to create sessions",
      {
        status: 502,
      }
    );
  }

  // بدون أي جلسة ناجحة لا معنى للدخول — نرفض.
  if (Object.keys(sessions).length === 0) {
    console.error(
      "[sso] No sessions could be minted for any section"
    );

    return new Response(
      "Failed to create sessions",
      {
        status: 502,
      }
    );
  }

  console.log(
    "[sso] Active Supabase sessions created successfully",
    Object.keys(sessions)
  );

  /* -------------------------------------------------------
     Ticket storage (D1)
     ------------------------------------------------------- */

  const ticket =
    crypto.randomUUID();

  const now =
    Date.now();

  try {
    await env.madrekjo_sso_db
      .prepare(
        "INSERT INTO tickets (id, payload, created_at, expires_at) VALUES (?, ?, ?, ?)"
      )
      .bind(
        ticket,
        JSON.stringify({
          ...sessions,

          target,
          returnTo,
        }),
        now,
        now +
          TICKET_TTL_SECONDS *
            1000
      )
      .run();
  } catch (err) {
    console.error(
      "[sso] D1 ticket insert failed:",
      err
    );

    return new Response(
      "Failed to store login ticket",
      {
        status: 502,
      }
    );
  }

  console.log(
    "[sso] Sessions stored in D1"
  );

  const appOrigin =
    (env.APP_ORIGIN ||
      DEFAULT_APP_ORIGIN)
      .split(",")[0]
      .trim();

  const destination =
    `${appOrigin}/login?ticket=${encodeURIComponent(
      ticket
    )}`;

  console.log(
    "[sso] Redirecting to application:",
    destination.replace(
      /ticket=[^&]+/,
      "ticket=REDACTED"
    )
  );

  console.log(
    "[sso][callback] ==================================\n"
  );

  return Response.redirect(
    destination,
    302
  );
}


/* =========================================================
   /session
   ========================================================= */

async function handleSession(
  request,
  env
) {
  const origin =
    request.headers.get(
      "Origin"
    );

  const allowed =
    allowedOrigins(env);

  if (
    !origin ||
    !allowed.includes(origin)
  ) {
    console.error(
      "[sso][session] Forbidden origin:",
      origin
    );

    return new Response(
      "Forbidden origin",
      {
        status: 403,
      }
    );
  }

  if (
    request.method ===
    "OPTIONS"
  ) {
    return new Response(
      null,
      {
        status: 204,
        headers:
          corsHeaders(origin),
      }
    );
  }

  if (
    request.method !== "GET"
  ) {
    return new Response(
      "Method not allowed",
      {
        status: 405,
      }
    );
  }

  const url =
    new URL(request.url);

  const ticket =
    url.searchParams.get(
      "ticket"
    );

  if (!ticket) {
    return new Response(
      "Missing ticket",
      {
        status: 400,
      }
    );
  }

  let storeRaw = null;

  try {
    const rows =
      await env.madrekjo_sso_db
        .prepare(
          "SELECT payload FROM tickets WHERE id = ? AND expires_at > ?"
        )
        .bind(
          ticket,
          Date.now()
        )
        .first();

    storeRaw =
      rows?.payload ??
      null;
  } catch (err) {
    console.error(
      "[sso] D1 ticket read failed:",
      err
    );
  }

  if (storeRaw === null) {
    // احتياط لما قبل D1: التحقق من KV القديم إن وُجد (تذاكر قديمة).
    const kvRaw =
      await env.SSO_KV.get(
        `ticket:${ticket}`
      ).catch(() => null);

    if (kvRaw) {
      await env.SSO_KV
        .delete(`ticket:${ticket}`)
        .catch(() => null);
    }

    storeRaw = kvRaw;
  }

  if (!storeRaw) {
    return new Response(
      "Ticket not found or expired",
      {
        status: 401,
      }
    );
  }

  // حذف التذكرة من D1 بعد استخدامها (مرة واحدة فقط).
  await env.madrekjo_sso_db
    .prepare(
      "DELETE FROM tickets WHERE id = ?"
    )
    .bind(ticket)
    .run()
    .catch((err) => {
      console.error(
        "[sso] D1 ticket delete failed:",
        err
      );
    });

  return new Response(
    storeRaw,
    {
      status: 200,

      headers: {
        "Content-Type":
          "application/json",

        "Cache-Control":
          "no-store",

        ...corsHeaders(
          origin
        ),
      },
    }
  );
}


/* =========================================================
   Main
   ========================================================= */

// التحقق من رمز الدعوة مباشرة عبر service role (بدون الحاجة لنشر Edge Function).
// إن لم يتوفّر السرّ في بيئة الوركر، نرجع لاستدعاء دالة code-login القديمة.
/* =========================================================
   Section provisioning for code login
   - provisionSectionTokens: ensures the account exists in each
     section project and returns a one-time magic-link token_hash.
   - provisionSessionsFromTokens: exchanges those hashes for real
     sessions (used by the server-side ticket flow).
   Service keys come from Worker secrets.
   ========================================================= */
const PROVISION_SERVICE_ENV = {
  anon: "ANON_SERVICE_ROLE_KEY",
  sutur: "SUTUR_SERVICE_ROLE_KEY",
  ajr: "AJR_SERVICE_ROLE_KEY",
  talaawat: "AJR_SERVICE_ROLE_KEY",
};

async function provisionSectionTokens(env, email, metadata) {
  const tokens = {};
  const debug = {};
  if (!email) return { tokens, debug };

  const targets = ACTIVE_SECTIONS.filter((s) => PROVISION_SERVICE_ENV[s.key]);
  const byUrl = new Map();
  for (const s of targets) {
    if (!byUrl.has(s.supabaseUrl)) byUrl.set(s.supabaseUrl, []);
    byUrl.get(s.supabaseUrl).push(s);
  }

  await Promise.all(
    Array.from(byUrl.entries()).map(async ([url, list]) => {
      const keys = list.map((s) => s.key);
      const svc = env[PROVISION_SERVICE_ENV[list[0].key]];
      if (!svc) {
        keys.forEach((k) => (debug[k] = "no_key"));
        return;
      }
      const headers = {
        apikey: svc,
        Authorization: `Bearer ${svc}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      };
      try {
        const created = await fetch(`${url}/auth/v1/admin/users`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            email,
            email_confirm: true,
            user_metadata: metadata || {},
          }),
        });
        if (!created.ok) {
          const txt = await created.text().catch(() => "");
          if (!/already|registered|exists|duplicate/i.test(txt)) {
            console.error("[sso][provision] create failed", url, created.status, txt.slice(0, 200));
            keys.forEach((k) => (debug[k] = "create_failed"));
            return;
          }
        }

        const linkRes = await fetch(`${url}/auth/v1/admin/generate_link`, {
          method: "POST",
          headers,
          body: JSON.stringify({ type: "magiclink", email }),
        });
        if (!linkRes.ok) {
          console.error("[sso][provision] link failed", url, linkRes.status);
          keys.forEach((k) => (debug[k] = "link_failed"));
          return;
        }
        const linkData = await linkRes.json().catch(() => null);
        const tokenHash =
          linkData?.properties?.hashed_token || linkData?.hashed_token || null;
        if (!tokenHash) {
          keys.forEach((k) => (debug[k] = "link_failed"));
          return;
        }
        keys.forEach((k) => {
          tokens[k] = { token_hash: tokenHash };
          debug[k] = "ok";
        });
      } catch (err) {
        console.error("[sso][provision] threw", url, err);
        keys.forEach((k) => (debug[k] = "error"));
      }
    })
  );

  return { tokens, debug };
}

async function provisionSessionsFromTokens(env, tokens) {
  const sessions = {};
  if (!tokens) return sessions;

  const byUrl = new Map();
  for (const s of ACTIVE_SECTIONS) {
    const ent = tokens[s.key];
    if (!ent || !ent.token_hash) continue;
    if (!byUrl.has(s.supabaseUrl)) {
      byUrl.set(s.supabaseUrl, { hash: ent.token_hash, anonKey: s.anonKey, keys: [] });
    }
    byUrl.get(s.supabaseUrl).keys.push(s.key);
  }

  await Promise.all(
    Array.from(byUrl.entries()).map(async ([url, info]) => {
      try {
        const res = await fetch(`${url}/auth/v1/verify`, {
          method: "POST",
          headers: { apikey: info.anonKey, "Content-Type": "application/json" },
          body: JSON.stringify({ type: "magiclink", token_hash: info.hash }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.access_token || !data?.refresh_token) {
          console.error("[sso][provision] verify failed", url, res.status);
          return;
        }
        const payload = {
          access_token: data.access_token,
          refresh_token: data.refresh_token,
        };
        info.keys.forEach((k) => (sessions[k] = payload));
      } catch (err) {
        console.error("[sso][provision] verify threw", url, err);
      }
    })
  );

  return sessions;
}

async function handleProvisionSections(request, env) {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  const json = (body, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const auth = request.headers.get("Authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "missing_token" }, 401);

  const base = env.ACHIEVEMENT_SUPABASE_URL;
  const anon = env.ACHIEVEMENT_ANON_KEY;
  if (!base || !anon) return json({ error: "server_not_configured" }, 503);

  const body = await request.json().catch(() => ({}));
  const wantSessions = body?.mode === "sessions";

  try {
    const res = await fetch(`${base}/auth/v1/user`, {
      headers: { apikey: anon, Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return json({ error: "invalid_token" }, 401);
    const user = await res.json().catch(() => null);
    if (!user?.email) return json({ error: "no_email" }, 400);

    const prov = await provisionSectionTokens(
      env,
      String(user.email).toLowerCase(),
      user.user_metadata || {}
    );

    // The central /login/ page exchanges token_hash client-side, while the
    // achievement app needs ready sessions to store in the shared payload.
    if (!wantSessions) {
      return json({ ok: true, sections: prov.tokens, debug: prov.debug });
    }

    const sessions = await provisionSessionsFromTokens(env, prov.tokens);
    const sections = {};
    for (const key of Object.keys(prov.tokens)) {
      const s = sessions[key];
      sections[key] = s
        ? { access_token: s.access_token, refresh_token: s.refresh_token }
        : null;
    }
    return json({ ok: true, sections, debug: prov.debug });
  } catch (err) {
    console.error("[sso][provision-sections] failed:", err);
    return json({ error: "provision_failed" }, 500);
  }
}

async function achievementCodeLogin(env, code, email, ip) {
  const base = env.ACHIEVEMENT_SUPABASE_URL;
  const svc = env.ACHIEVEMENT_SERVICE_ROLE_KEY;
  if (!base || !svc) return null;

  const headers = {
    apikey: svc,
    Authorization: `Bearer ${svc}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const rpc = async (name, body) => {
    const r = await fetch(`${base}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return r.json();
  };

  const allowed = await rpc("register_code_attempt", {
    p_key: ip || "unknown",
    p_max: 10,
    p_window_seconds: 600,
  });
  if (allowed === false) return { error: "too_many_attempts" };

  const val = await rpc("validate_access_code", { p_code: code });
  if (!val?.valid) {
    const reasons = {
      not_found: "wrong_code",
      expired: "code_expired",
      used_up: "code_used_up",
    };
    return { error: reasons[val?.reason] || "code_invalid" };
  }

  const accounts = await rpc("invited_accounts_for_code", { p_code: code });
  const list = Array.isArray(accounts) ? accounts : [];
  if (list.length === 0) {
    return { ok: true, mode: "signup", message: val?.message || "" };
  }

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  let target = null;
  if (email && EMAIL_RE.test(String(email))) {
    const norm = String(email).trim().toLowerCase();
    target = list.find((a) => (a.email || "").toLowerCase() === norm) || null;
    if (!target) return { error: "email_mismatch" };
  } else if (list.length === 1) {
    target = list[0];
  } else {
    return { ok: true, mode: "choose", count: list.length };
  }
  if (!target?.email) return { error: "account_missing_email" };

  const lr = await fetch(`${base}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers,
    body: JSON.stringify({ type: "magiclink", email: target.email }),
  });
  if (!lr.ok) return { error: "link_failed" };
  const ld = await lr.json().catch(() => null);
  const token = ld?.properties?.hashed_token || ld?.hashed_token || null;
  if (!token) return { error: "link_failed" };

  return {
    ok: true,
    mode: "login",
    name: target.name || "",
    email: target.email,
    token_hash: token,
  };
}

async function handleCodeLogin(request, env) {
  const url = new URL(request.url);

  const code = (url.searchParams.get("code") || "").replace(/\D/g, "").padStart(6, "0");
  const email = url.searchParams.get("email") || undefined;
  const requestedTarget = url.searchParams.get("target") || "/achievement/";
  const target = canonicalTarget(requestedTarget);
  const returnTo = safeReturnPath(requestedTarget);

  const appOrigin = (env.APP_ORIGIN || DEFAULT_APP_ORIGIN).split(",")[0].trim();

  // كود غير صالح → صفحة الدخول (التي تقرأ ?code=)
  if (code.length !== 6) {
    return Response.redirect(
      `${appOrigin}/achievement/login/?code=${encodeURIComponent(code)}`,
      302
    );
  }

  // تحقق من الرمز: مباشرة عبر service role، مع رجوع احتياطي إلى Edge Function.
  let data = null;
  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  try {
    data = await achievementCodeLogin(env, code, email, ip);
  } catch (err) {
    console.error("[sso][code-login] inline check failed:", err);
  }
  if (!data) {
    try {
      const res = await fetch(
        `${env.ACHIEVEMENT_SUPABASE_URL}/functions/v1/code-login`,
        {
          method: "POST",
          headers: {
            apikey: env.ACHIEVEMENT_ANON_KEY,
            Authorization: `Bearer ${env.ACHIEVEMENT_ANON_KEY}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ code, email }),
        }
      );
      data = await res.json().catch(() => null);
    } catch (err) {
      console.error("[sso][code-login] edge function call failed:", err);
    }
  }

  // رمز جديد (لا حساب) أو اختيار إيميل → صفحة الدخول (signup/disambiguation)
  if (!data || data.mode === "signup" || data.mode === "choose" || data.error) {
    const qs = new URLSearchParams({ code });
    if (data?.error) qs.set("err", data.error);
    return Response.redirect(
      `${appOrigin}/achievement/login/?${qs.toString()}`,
      302
    );
  }

  // mode=login → تحقق من magic link للحصول على access/refresh tokens
  const tokenHash = data.token_hash;
  if (!tokenHash) {
    return Response.redirect(
      `${appOrigin}/achievement/login/?code=${encodeURIComponent(code)}`,
      302
    );
  }

  let session = null;
  try {
    const verifyRes = await fetch(
      `${env.ACHIEVEMENT_SUPABASE_URL}/auth/v1/verify`,
      {
        method: "POST",
        headers: {
          apikey: env.ACHIEVEMENT_ANON_KEY,
          Authorization: `Bearer ${env.ACHIEVEMENT_ANON_KEY}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          type: "magiclink",
          token_hash: tokenHash,
        }),
      }
    );
    session = await verifyRes.json().catch(() => null);
    if (!verifyRes.ok || !session?.access_token) {
      console.error("[sso][code-login] verify failed:", verifyRes.status, session);
      return Response.redirect(
        `${appOrigin}/achievement/login/?code=${encodeURIComponent(code)}`,
        302
      );
    }
  } catch (err) {
    console.error("[sso][code-login] verify threw:", err);
    return Response.redirect(
      `${appOrigin}/achievement/login/?code=${encodeURIComponent(code)}`,
      302
    );
  }

  // تخزين تذكرة (D1) — جلسة الإنجاز فقط (الأقسام الأخرى ملغاة/صيانة)
  // Provision the remaining sections for the same email and mint real
  // sessions server-side, so the ticket already carries every section.
  let provisioned = {};
  try {
    const prov = await provisionSectionTokens(
      env,
      session?.user?.email,
      session?.user?.user_metadata || {}
    );
    provisioned = await provisionSessionsFromTokens(env, prov.tokens);
    console.log("[sso][code-login] provision debug", prov.debug);
  } catch (err) {
    console.error("[sso][code-login] provision failed:", err);
  }

  const ticket = crypto.randomUUID();
  const now = Date.now();
  try {
    await env.madrekjo_sso_db
      .prepare(
        "INSERT INTO tickets (id, payload, created_at, expires_at) VALUES (?, ?, ?, ?)"
      )
      .bind(
        ticket,
        JSON.stringify({
          ...provisioned,
          achievement: {
            access_token: session.access_token,
            refresh_token: session.refresh_token,
          },
          target,
          returnTo,
        }),
        now,
        now + TICKET_TTL_SECONDS * 1000
      )
      .run();
  } catch (err) {
    console.error("[sso][code-login] D1 ticket insert failed:", err);
    return new Response("Failed to store login ticket", { status: 502 });
  }

  const destination = `${appOrigin}/login?ticket=${encodeURIComponent(ticket)}`;
  return Response.redirect(destination, 302);
}

// نظير دالة code-signup داخل الوركر: يستهلك الرمز وينشئ الحساب ويولّد token_hash،
// حتى يعمل الدخول بالرمز دون نشر Edge Functions على المشروع الجديد.
async function achievementCodeSignup(env, body) {
  const base = env.ACHIEVEMENT_SUPABASE_URL;
  const svc = env.ACHIEVEMENT_SERVICE_ROLE_KEY;
  if (!base || !svc) return null;

  const headers = {
    apikey: svc,
    Authorization: `Bearer ${svc}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const code = String(body.code || "").replace(/\D/g, "").padStart(6, "0");
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const name = String(body.name || "").trim().slice(0, 40);
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (code.length !== 6) return { error: "code_required" };
  if (!EMAIL_RE.test(email)) return { error: "invalid_email" };
  if (password.length < 6) return { error: "weak_password" };
  if (!name) return { error: "name_required" };

  const rpc = async (fn, args) => {
    const r = await fetch(`${base}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers,
      body: JSON.stringify(args),
    });
    if (!r.ok) throw new Error(`${fn}: ${r.status}`);
    return r.json();
  };

  let consume;
  try {
    consume = await rpc("consume_access_code", { p_code: code });
  } catch {
    return { error: "db_error" };
  }
  if (!consume?.ok) {
    const reasons = {
      not_found: "wrong_code",
      expired: "code_expired",
      used_up: "code_used_up",
    };
    return { error: reasons[consume?.reason] || "code_invalid" };
  }

  const refund = async () => {
    try { await rpc("refund_access_code", { p_code: code }); } catch { /* Ignore */ }
  };

  const cr = await fetch(`${base}/auth/v1/admin/users`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name, via_invite: true, invited_code: code },
    }),
  });
  if (!cr.ok) {
    await refund();
    const txt = await cr.text().catch(() => "");
    if (/already|exists|duplicate/i.test(txt)) return { error: "email_exists" };
    return { error: "create_failed" };
  }
  const created = await cr.json().catch(() => ({}));

  let token = null;
  try {
    const lr = await fetch(`${base}/auth/v1/admin/generate_link`, {
      method: "POST",
      headers,
      body: JSON.stringify({ type: "magiclink", email }),
    });
    if (lr.ok) {
      const ld = await lr.json().catch(() => ({}));
      token = ld?.properties?.hashed_token || ld?.hashed_token || null;
    }
  } catch { /* الجلسة الفورية اختيارية */ }

  return { ok: true, user_id: created?.id || null, email, token_hash: token };
}

// نقطة JSON تستخدمها صفحة /login/ بدل Edge Functions غير المنشورة.
async function handleAchAuthJson(request, env, kind) {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  const json = (body, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  try {
    const body = await request.json().catch(() => ({}));
    const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
    let data = null;

    try {
      data = kind === "login"
        ? await achievementCodeLogin(env, String(body.code || ""), body.email, ip)
        : await achievementCodeSignup(env, body);
    } catch (err) {
      console.error(`[sso][${kind}-json] inline failed:`, err);
    }

    // رجوع احتياطي إلى الدالة القديمة إن لم يتوفّر سرّ service role.
    if (!data) {
      const base = env.ACHIEVEMENT_SUPABASE_URL;
      const key = env.ACHIEVEMENT_ANON_KEY;
      if (base && key) {
        const fn = kind === "login" ? "code-login" : "code-signup";
        const res = await fetch(`${base}/functions/v1/${fn}`, {
          method: "POST",
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(kind === "login"
            ? { code: body.code, email: body.email }
            : { code: body.code, name: body.name, email: body.email, password: body.password }),
        });
        data = await res.json().catch(() => null);
      }
    }

    return json(data || { error: "code_check_failed" }, data?.error ? 400 : 200);
  } catch {
    return json({ error: "bad_request" }, 400);
  }
}

// بديل دوال Supabase غير المنشورة على المشروع الجديد (admin / الجولات / الدعم).
// يستخدم نفس سرّ الخدمة المخزّن في الوركر، ويتحقق من هوية المتصل عبر Supabase Auth.
async function handleAchFunction(request, env, name) {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  const json = (body, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  const base = env.ACHIEVEMENT_SUPABASE_URL;
  const svc = env.ACHIEVEMENT_SERVICE_ROLE_KEY;
  const anon = env.ACHIEVEMENT_ANON_KEY;
  if (!base || !svc || !anon) return json({ error: "server_not_configured" }, 503);

  const authHeader = request.headers.get("Authorization");
  if (!authHeader) return json({ error: "Missing auth" }, 401);
  const authRes = await fetch(`${base}/auth/v1/user`, {
    headers: { apikey: anon, Authorization: authHeader },
  });
  if (!authRes.ok) return json({ error: "Unauthorized" }, 401);
  const caller = await authRes.json().catch(() => null);
  if (!caller?.id) return json({ error: "Unauthorized" }, 401);

  const svcHeaders = {
    apikey: svc,
    Authorization: `Bearer ${svc}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const parse = async (res, label) => {
    const txt = await res.text().catch(() => "");
    let data = txt;
    try { data = txt ? JSON.parse(txt) : null; } catch { /* نص عادي */ }
    if (!res.ok) throw new Error(data?.message || data?.error || `${label}: ${res.status}`);
    return data;
  };
  const rest = (path, opts = {}) =>
    fetch(`${base}/rest/v1/${path}`, {
      ...opts,
      headers: { ...svcHeaders, ...(opts.headers || {}) },
    }).then((r) => parse(r, path));
  const adminRest = (path, opts = {}) =>
    fetch(`${base}/auth/v1/admin/${path}`, {
      ...opts,
      headers: { ...svcHeaders, ...(opts.headers || {}) },
    }).then((r) => parse(r, `admin/${path}`));

  const requireAdmin = async () => {
    const roles = await rest(`user_roles?user_id=eq.${caller.id}&role=eq.admin&select=role`);
    if (!Array.isArray(roles) || roles.length === 0) return false;
    return true;
  };

  try {
    const body = await request.json().catch(() => ({}));

    if (name === "admin-delete-user") {
      if (!(await requireAdmin())) return json({ error: "Forbidden" }, 403);
      const userId = body?.userId;
      if (!userId) return json({ error: "Missing userId" }, 400);
      const target = await adminRest(`users/${encodeURIComponent(userId)}`).catch(() => null);
      const protectedEmails = ["abdalrahmanjarrah94@gmail.com", "abdalrhmanmaaith24@gmail.com"];
      if (protectedEmails.includes(String(target?.user?.email || "").toLowerCase())) {
        return json({ error: "لا يمكن حذف حساب المشرف الأعلى" }, 403);
      }
      await rest(`tasks?user_id=eq.${userId}`, { method: "DELETE" });
      await rest(`user_roles?user_id=eq.${userId}`, { method: "DELETE" });
      await rest(`profiles?user_id=eq.${userId}`, { method: "DELETE" });
      await adminRest(`users/${encodeURIComponent(userId)}`, { method: "DELETE" });
      return json({ success: true });
    }

    if (name === "admin-update-task") {
      if (!(await requireAdmin())) return json({ error: "Forbidden" }, 403);
      const { taskId, duration } = body || {};
      if (!taskId || duration == null) return json({ error: "Missing taskId or duration" }, 400);
      await rest(`tasks?id=eq.${taskId}`, {
        method: "PATCH",
        body: JSON.stringify({ duration }),
      });
      return json({ success: true });
    }

    if (name === "admin-reset-all-tasks") {
      if (!(await requireAdmin())) return json({ error: "Forbidden" }, 403);
      await rest("tasks?id=neq.00000000-0000-0000-0000-000000000000", { method: "DELETE" });
      return json({ success: true });
    }

    if (name === "admin-user-actions") {
      if (!(await requireAdmin())) return json({ error: "Forbidden" }, 403);
      const { action } = body || {};
      if (action === "delete_task") {
        await rest(`tasks?id=eq.${body.taskId}`, { method: "DELETE" });
      } else if (action === "update_task") {
        const allowed = ["duration", "title", "is_success", "completed"];
        const safe = {};
        for (const k of allowed) {
          if (body.updates && Object.prototype.hasOwnProperty.call(body.updates, k)) safe[k] = body.updates[k];
        }
        if (Object.keys(safe).length === 0) return json({ error: "No allowed fields to update" }, 400);
        await rest(`tasks?id=eq.${body.taskId}`, { method: "PATCH", body: JSON.stringify(safe) });
      } else if (action === "reset_user") {
        await rest(`tasks?user_id=eq.${body.userId}`, { method: "DELETE" });
      } else if (action === "reduce_hours") {
        let remaining = Number(body.minutesToRemove);
        if (!remaining || remaining <= 0) return json({ error: "Invalid minutes" }, 400);
        const tasks = await rest(
          `tasks?user_id=eq.${body.userId}&completed=eq.true&is_success=eq.true&category=eq.daily&order=created_at.desc`,
        );
        for (const t of tasks || []) {
          if (remaining <= 0) break;
          if (t.duration <= remaining) {
            remaining -= t.duration;
            await rest(`tasks?id=eq.${t.id}`, { method: "DELETE" });
          } else {
            await rest(`tasks?id=eq.${t.id}`, {
              method: "PATCH",
              body: JSON.stringify({ duration: t.duration - remaining }),
            });
            remaining = 0;
          }
        }
      } else if (action === "get_user_email") {
        const target = await adminRest(`users/${encodeURIComponent(body.userId)}`).catch(() => null);
        return json({
          success: true,
          email: target?.user?.email ?? null,
          created_at: target?.user?.created_at ?? null,
        });
      } else if (action === "get_protected_super_admin") {
        const protectedEmails = ["abdalrahmanjarrah94@gmail.com", "abdalrhmanmaaith24@gmail.com"];
        const listed = await adminRest("users?page=1&per_page=1000").catch(() => ({}));
        const users = Array.isArray(listed) ? listed : listed?.users || [];
        const userIds = users
          .filter((u) => protectedEmails.includes(String(u.email || "").toLowerCase()))
          .map((u) => u.id);
        return json({
          success: true,
          userId: userIds[0] ?? null,
          userIds,
          emails: protectedEmails,
        });
      } else {
        return json({ error: "Unknown action", received: action ?? null }, 400);
      }
      return json({ success: true });
    }

    if (name === "send-support-message") {
      const trimmed = typeof body?.content === "string" ? body.content.trim() : "";
      if (!trimmed || trimmed.length > 4000) return json({ error: "Invalid content" }, 400);
      const admins = await rest("user_roles?role=eq.admin&select=user_id");
      const targets = (Array.isArray(admins) ? admins : []).map((r) => r.user_id).filter(Boolean);
      if (targets.length === 0) return json({ error: "No admins available" }, 503);
      await rest("messages", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(targets.map((id) => ({ sender_id: caller.id, receiver_id: id, content: trimmed }))),
      });
      return json({ success: true });
    }

    if (name === "finalize-round") {
      const roundId = body?.roundId;
      if (!roundId || typeof roundId !== "string") return json({ error: "Missing roundId" }, 400);
      const roundRows = await rest(`rounds?id=eq.${roundId}&select=*`);
      const round = Array.isArray(roundRows) ? roundRows[0] : null;
      if (!round) return json({ error: "Round not found" }, 404);
      if (round.credited) return json({ success: true, alreadyCredited: true });
      if (new Date(round.ends_at).getTime() > Date.now()) return json({ error: "Round not yet ended" }, 400);

      const roles = await rest(`user_roles?user_id=eq.${caller.id}&role=eq.admin&select=role`).catch(() => []);
      const isAdmin = Array.isArray(roles) && roles.length > 0;
      if (!isAdmin && round.creator_id !== caller.id) return json({ error: "Forbidden" }, 403);

      const MINUTE_MS = 60000;
      const computeWorkMs = (r, fromMs, toMs) => {
        const start = new Date(r.starts_at).getTime();
        const end = new Date(r.ends_at).getTime();
        const from = Math.max(fromMs, start);
        const to = Math.min(toMs, end);
        if (to <= from) return 0;
        const work = Math.max(0, Number(r.work_minutes) * MINUTE_MS);
        const restMs = Math.max(0, Number(r.break_minutes) * MINUTE_MS);
        if (work <= 0) return 0;
        if (restMs <= 0) return to - from;
        const cycle = work + restMs;
        let total = 0;
        const first = Math.floor(Math.max(0, from - start) / cycle);
        const last = Math.floor(Math.max(0, to - start) / cycle);
        for (let i = first; i <= last; i += 1) {
          const ws = start + i * cycle;
          const we = ws + work;
          total += Math.max(0, Math.min(to, we) - Math.max(from, ws));
        }
        return total;
      };

      const startMs = new Date(round.starts_at).getTime();
      const endMs = new Date(round.ends_at).getTime();
      const fullMinutes = Math.max(1, Math.ceil(computeWorkMs(round, startMs, endMs) / MINUTE_MS));
      const participants = await rest(`round_participants?round_id=eq.${roundId}&select=user_id,joined_at`);
      let creditedMinutes = 0;
      const rows = [];
      for (const p of Array.isArray(participants) ? participants : []) {
        const joinedMs = Math.max(new Date(p.joined_at).getTime(), startMs);
        const duration = Math.min(fullMinutes, Math.ceil(computeWorkMs(round, joinedMs, endMs) / MINUTE_MS));
        if (duration <= 0) continue;
        creditedMinutes += duration;
        rows.push({
          user_id: p.user_id,
          title: `جولة: ${round.title}`,
          category: "daily",
          duration,
          daily_unit: "minutes",
          started_at: new Date(joinedMs).toISOString(),
          ends_at: new Date(endMs).toISOString(),
          completed: true,
          is_success: true,
        });
      }
      if (rows.length > 0) {
        await rest("tasks", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(rows) });
      }
      await rest(`rounds?id=eq.${roundId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "ended", credited: true }),
      });
      return json({ success: true, credited: creditedMinutes, count: rows.length });
    }

    return json({ error: "Unknown function", received: name }, 404);
  } catch (err) {
    console.error(`[sso][ach:${name}] failed:`, err);
    return json({ error: err instanceof Error ? err.message : "server_error" }, 500);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path === "/provision-sections") {
        return await handleProvisionSections(request, env);
      }

      if (request.method === "OPTIONS") {
        return handleSession(request, env);
      }

      if (path === "/code-login" && request.method === "GET") {
        return await handleCodeLogin(request, env);
      }

      if (path === "/code-login-json" && request.method === "POST") {
        return await handleAchAuthJson(request, env, "login");
      }

      if (path === "/code-signup-json" && request.method === "POST") {
        return await handleAchAuthJson(request, env, "signup");
      }

      if (path.startsWith("/ach/") && request.method === "POST") {
        return await handleAchFunction(request, env, path.slice("/ach/".length));
      }

      if (path === "/login" && request.method === "GET") {
        return await handleLogin(request, env);
      }

      if (
        path === "/callback" &&
        request.method ===
          "GET"
      ) {
        return await handleCallback(
          request,
          env
        );
      }

      if (
        path === "/session" &&
        request.method ===
          "GET"
      ) {
        return await handleSession(
          request,
          env
        );
      }

      if (
        path === "/" ||
        path === "/health"
      ) {
        return new Response(
          "OK",
          {
            status: 200,
          }
        );
      }

      return new Response(
        "Not found",
        {
          status: 404,
        }
      );
    } catch (err) {
      console.error(
        "[sso] UNHANDLED ERROR:",
        err
      );

      return new Response(
        "Internal error",
        {
          status: 500,
        }
      );
    }
  },
};