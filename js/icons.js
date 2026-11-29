/* ========================================
   مدارك جو — مكتبة الأيقونات الموحّدة
   SVG خطية خفيفة بدل الإيموجيات العشوائية
   ======================================== */
(function () {
  'use strict';

  var P = {
    'book-open': '<path d="M12 6.5C9.8 5 7.4 4.5 4 4.5v14c3.4 0 5.8.5 8 2 2.2-1.5 4.6-2 8-2v-14c-3.4 0-5.8.5-8 2Z"/><path d="M12 6.5v14"/>',
    'file-text': '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h5"/>',
    'zap': '<path d="M13 2 5 13h6l-1 9 8-11h-6l1-9Z"/>',
    'book': '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
    'target': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
    'eye-off': '<path d="M3 3l18 18"/><path d="M10.6 10.6a3 3 0 0 0 4.2 4.2"/><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c5 0 9 4.5 10 7-.5 1.2-1.4 2.6-2.6 3.8M6.3 6.4C4.6 7.7 3.2 9.3 2 12c1 2.5 5 7 10 7 1.4 0 2.7-.3 3.9-.8"/>',
    'mic': '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>',
    'layers': '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 17l9 5 9-5"/>',
    'heart': '<path d="M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 22l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
    'video': '<rect x="2" y="5" width="15" height="14" rx="3"/><path d="m17 10 5-3v10l-5-3"/>',
    'library': '<path d="M4 4h5v16H4zM10 4h5v16h-5z"/><path d="m17.5 5.2 2.4.7-3.5 13.6-2.4-.7"/>',
    'key': '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8-8M17 3l3 3-2.5 2.5-3-3"/>',
    'ban': '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
    'shield-alert': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="M12 8v5M12 17h.01"/>',
    'star': '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z"/>',
    'sparkles': '<path d="m12 3 1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/>',
    'crown': '<path d="m3 7 4.5 4L12 4l4.5 7L21 7l-2 12H5L3 7Z"/><path d="M7 21h10"/>',
    'graduation': '<path d="m2 9 10-5 10 5-10 5L2 9Z"/><path d="M6 11v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/><path d="M22 9v6"/>',
    'link': '<path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1 1"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2a5 5 0 1 0 7.1 7.1l1-1"/>',
    'mail': '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    'instagram': '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>',
    'x': '<path d="M4 4h4.5L20 20h-4.5L4 4Z"/><path d="M20 4 4 20"/>',
    'play': '<path d="M8 5.5 19 12 8 18.5v-13Z"/>',
    'users': '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.6M17 14.5a6.5 6.5 0 0 1 4.5 5.5"/>',
    'trophy': '<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M9 21h6M10 17h4"/>',
    'user-search': '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20a6.5 6.5 0 0 1 10.3-5.3"/><circle cx="17" cy="17" r="3"/><path d="m19.2 19.2 2 2"/>',
    'monitor': '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
    'heart-pulse': '<path d="M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 22l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/><path d="M7 12h3l2-3 2 6 2-3h3"/>',
    'briefcase': '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 12h18"/>',
    'flask': '<path d="M9 3h6M10 3v6L4.6 19a1.5 1.5 0 0 0 1.3 2h12.2a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7.5 15h9"/>',
    'dna': '<path d="M7 3c0 5 10 5 10 10S7 18 7 21M17 3c0 5-10 5-10 10s10 5 10 8"/><path d="M8 7h8M8 17h8"/>',
    'globe': '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    'ruler': '<path d="m3 15 12-12 6 6L9 21l-6-6Z"/><path d="m8 10 2 2M11 7l2 2M14 4l2 2"/>',
    'brain': '<path d="M9.5 4A3 3 0 0 0 4 6.5c-1.5.8-2 2.7-1 4a3 3 0 0 0 1 4.5A3 3 0 0 0 9.5 20V4Z"/><path d="M14.5 4A3 3 0 0 1 20 6.5c1.5.8 2 2.7 1 4a3 3 0 0 1-1 4.5A3 3 0 0 1 14.5 20V4Z"/><path d="M9.5 9h5M9.5 14h5"/>',
    'message': '<path d="M21 12a8 8 0 0 1-8 8H7l-4 2 1.3-4A8 8 0 1 1 21 12Z"/>',
    'coins': '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    'landmark': '<path d="m3 10 9-6 9 6H3Z"/><path d="M5 10v9M10 10v9M14 10v9M19 10v9M3 21h18"/>',
    'moon-star': '<path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z"/><path d="m17 3 .6 1.4L19 5l-1.4.6L17 7l-.6-1.4L15 5l1.4-.6L17 3Z"/>',
    'pen': '<path d="m15 5 4 4L9 19l-5 1 1-5L15 5Z"/><path d="m13 7 4 4"/>',
    'school': '<path d="m3 9 9-5 9 5-9 5-9-5Z"/><path d="M6 11v6c0 1.7 2.7 3 6 3s6-1.3 6-3v-6M21 9v6"/>',
    'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    'bot': '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 14h.01M15 14h.01M9 17h6"/><circle cx="12" cy="4" r="1.5"/>',
    'lightbulb': '<path d="M9 18h6M10 22h4"/><path d="M8.5 15a6 6 0 1 1 7 0c-.8.6-1.2 1.4-1.3 2H9.8c-.1-.6-.5-1.4-1.3-2Z"/>',
    'lock': '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    'settings': '<circle cx="12" cy="12" r="3"/><path d="M12 2.5h.1A1.7 1.7 0 0 1 13.7 4v.4a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.3-.3 2 2-.3.3a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1H21v3h-.3a1.7 1.7 0 0 0-1.5 1 1.7 1.7 0 0 0 .3 1.9l.3.3-2 2-.3-.3a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.4a1.7 1.7 0 0 1-1.6 1.5H12a1.7 1.7 0 0 1-1.7-1.5v-.4a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.3.3-2-2 .3-.3a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3v-3h.3a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.3-.3 2-2 .3.3a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5V4a1.7 1.7 0 0 1 1.6-1.5H12Z"/>',
    'refresh': '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.3 9A7 7 0 0 1 18 7l2 5M17.7 15A7 7 0 0 1 6 17l-2-5"/>',
    'hourglass': '<path d="M7 3h10M7 21h10M8 3v4l4 5-4 5v4M16 3v4l-4 5 4 5v4"/>',
    'arrow-up': '<path d="M12 20V4M6 10l6-6 6 6"/>',
    'pin': '<path d="M12 21s6-6.3 6-11a6 6 0 0 0-12 0c0 4.7 6 11 6 11Z"/><circle cx="12" cy="10" r="2"/>',
    'hand': '<path d="M8 12V5a1.5 1.5 0 0 1 3 0v5-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v7c0 4-2.5 7-6.5 7S7 19 6 16l-2-3a1.5 1.5 0 0 1 2.5-1.7L8 12Z"/>',
    'folder': '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z"/>',
    'rocket': '<path d="M12 3c3.5 2 5.5 5.5 5.5 9.5L12 17l-5.5-4.5C6.5 8.5 8.5 5 12 3Z"/><circle cx="12" cy="10" r="2"/><path d="m7 15-3 3 4-1M17 15l3 3-4-1M10 19l2 3 2-3"/>',
    'sprout': '<path d="M12 21v-8M12 13C8 13 5 10 5 6c4 0 7 3 7 7ZM12 13c4 0 7-3 7-7-4 0-7 3-7 7Z"/>',
    'dumbbell': '<path d="M4 9v6M8 7v10M16 7v10M20 9v6M8 12h8"/>',
    'clock': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    'flame': '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-9-1 2-2 3-3 3 0-3-1-5-3-7 0 4-4 6-4 13 0 4 3 7 7 7Z"/>',
    'alert-triangle': '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 9v5M12 17h.01"/>',
    'x-circle': '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
    'compass': '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
    'arrow-left': '<path d="M20 12H4M10 6l-6 6 6 6"/>',
    'arrow-right': '<path d="M4 12h16M14 6l6 6-6 6"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'menu': '<path d="M4 7h16M4 12h16M4 17h16"/>',
    'flag': '<path d="M5 21V4m0 0h12l-2 4 2 4H5"/>',
    'shield-check': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
    'calculator': '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/>',
    'home': '<path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10M10 20v-6h4v6"/>',
    'discord': '<path d="M8 6.5A13 13 0 0 1 12 6a13 13 0 0 1 4 .5c2.7 3.3 3.3 6.9 3 10.5a12 12 0 0 1-4 2l-1-1.6a8 8 0 0 0-4 0l-1 1.6a12 12 0 0 1-4-2c-.3-3.6.3-7.2 3-10.5Z"/><path d="M9.5 12h.01M14.5 12h.01"/>'
  };

  // إيموجي → اسم أيقونة موحّد
  var E = {
    '📚': 'book-open', '📖': 'book', '📝': 'file-text', '⚡': 'zap', '🎯': 'target',
    '🫥': 'eye-off', '🎙️': 'mic', '🎤': 'mic', '🃏': 'layers', '🕌': 'heart',
    '🎬': 'video', '🎥': 'video', '🔑': 'key', '🚫': 'ban', '⛔': 'ban',
    '🛡️': 'shield-alert', '⭐': 'star', '🌟': 'star', '✨': 'sparkles', '👑': 'crown',
    '🎓': 'graduation', '🔗': 'link', '📬': 'mail', '📧': 'mail', '✉️': 'mail',
    '🐦': 'x', '📸': 'instagram', '▶️': 'play', '👥': 'users', '🏆': 'trophy',
    '🕵️': 'user-search', '💻': 'monitor', '🏥': 'heart-pulse', '💼': 'briefcase',
    '🧪': 'flask', '🧬': 'dna', '🌍': 'globe', '🌏': 'globe', '📐': 'ruler',
    '🧠': 'brain', '💭': 'message', '💰': 'coins', '🏛️': 'landmark', '☪️': 'moon-star',
    '🖊️': 'pen', '✏️': 'pen', '🏫': 'school', '✅': 'check-circle', '✔️': 'check-circle',
    '🤖': 'bot', '💡': 'lightbulb', '🔒': 'lock', '⚙️': 'settings', '🔄': 'refresh',
    '⏳': 'hourglass', '⬆️': 'arrow-up', '📌': 'pin', '👋': 'hand', '📂': 'folder',
    '🗂️': 'folder', '🚀': 'rocket', '🌱': 'sprout', '👣': 'sparkles', '💪': 'dumbbell',
    '⏰': 'clock', '🔥': 'flame', '⚠️': 'alert-triangle', '❌': 'x-circle',
    '🧭': 'compass', '🎁': 'flag', '📘': 'book', '📗': 'book', '📙': 'book',
    '🧮': 'calculator', '📟': 'calculator', '📱': 'monitor',
    '🇬🇧': 'globe', '🇺🇸': 'globe', '🇯🇴': 'globe', '🇫🇷': 'globe',
    '📊': 'calculator', '🔍': 'user-search', '🔔': 'sparkles', '🔙': 'arrow-left'
  };

  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function svg(name, cls) {
    var body = P[name];
    if (!body) return '';
    return '<svg class="mk-icon ' + escapeHTML(cls || '') + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ' +
      'aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  function nameOf(value) {
    var v = String(value == null ? '' : value).trim();
    if (E[v]) return E[v];
    if (P[v]) return v;
    // نص يبدأ بإيموجي (مثل "🧪 الكيمياء")
    var first = v.split(/\s+/)[0];
    return E[first] || '';
  }

  function resolve(value, cls) {
    var n = nameOf(value);
    if (n) return svg(n, cls);
    return escapeHTML(value == null ? '' : value);
  }

  function stripEmoji(text) {
    var v = String(text == null ? '' : text).trim();
    var first = v.split(/\s+/)[0];
    if (E[first]) return v.slice(first.length).trim();
    return v;
  }

  function hydrate(root) {
    var scope = root || document;
    if (!scope.querySelectorAll) return;
    var nodes = scope.querySelectorAll('[data-icon]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var html = svg(el.getAttribute('data-icon'), el.getAttribute('data-icon-class') || '');
      if (html) {
        el.innerHTML = html;
        el.removeAttribute('data-icon');
      }
    }
  }

  window.MadarekIcons = {
    svg: svg,
    resolve: resolve,
    nameOf: nameOf,
    stripEmoji: stripEmoji,
    hydrate: hydrate,
    list: Object.keys(P)
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { hydrate(document); });
  } else {
    hydrate(document);
  }
})();
