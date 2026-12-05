/* v2 (2026-11-10): the button shows even without ?hub= (default https://tiny-worlds-sims.vercel.app/); ?hub= still overrides.
   Botón "⌂ Menú" para volver al menú principal de la colección (Micro Mundos).
   Aparece sólo si la simulación se abrió desde el menú (?hub=<url>) o si ya se abrió así en esta pestaña.
   Al volver añade ?lang= con el idioma actual de la simulación (<html lang>), aunque se haya cambiado dentro.
   Opciones en la etiqueta <script>: data-mount="#selector" (insertar dentro de ese contenedor) o data-pos="top-left|bottom-left|top-right". */
(function () {
  var KEY = 'hubReturn', q = new URLSearchParams(location.search), raw = q.get('hub'), url = null;
  function ok(u) { if (!u) return null; try { var x = new URL(u, location.href); if (x.protocol === 'file:') return x.href; if (x.protocol === 'https:' && /(^|\.)vercel\.app$/.test(x.hostname)) return x.href; if (x.protocol === 'http:' && /^(127\.0\.0\.1|localhost)$/.test(x.hostname)) return x.href; } catch (e) {} return null; }
  if (raw) { url = ok(raw); try { if (url) sessionStorage.setItem(KEY, url); } catch (e) {} }
  if (!url) { try { url = ok(sessionStorage.getItem(KEY) || ''); } catch (e) {} }
  if (!url) url = 'https://tiny-worlds-sims.vercel.app/'; // v2 2026-11-10: always visible, default = Tiny Worlds hub
  var me = document.currentScript;
  function lang() { var l = (document.documentElement.lang || q.get('lang') || 'en').slice(0, 2); return l === 'es' ? 'es' : 'en'; }
  function target() { try { var u = new URL(url); u.searchParams.set('lang', lang()); return u.href; } catch (e) { return url; } }
  function go() { try { localStorage.setItem('mm_lang', lang()); } catch (e) {} location.href = target(); }
  function add() {
    var en = lang() === 'en', b = document.createElement('a'); b.id = 'hubBack'; b.href = target(); b.textContent = en ? '⌂ Menu' : '⌂ Menú'; b.title = en ? 'Back to the main menu' : 'Volver al menú principal'; b.setAttribute('aria-label', b.title);
    var css = 'font:600 13px/1 Inter,"Segoe UI",system-ui,sans-serif;color:#eef3ff;text-decoration:none;padding:8px 12px;border-radius:999px;background:rgba(12,18,40,.62);border:1px solid rgba(200,215,255,.28);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 6px 20px rgba(0,0,10,.35);white-space:nowrap;pointer-events:auto;z-index:9999;';
    var mount = me && me.dataset.mount && document.querySelector(me.dataset.mount);
    if (me && me.dataset.mount && !mount && (add.n = (add.n || 0) + 1) < 40) { setTimeout(add, 100); return; } // v2: wait for UI built by JS
    if (mount) { b.style.cssText = css + 'display:inline-block;'; mount.insertBefore(b, mount.firstChild); }
    else { var pos = (me && me.dataset.pos) || 'bottom-left', s = 'position:fixed;'; s += pos.indexOf('top') === 0 ? 'top:calc(10px + env(safe-area-inset-top));' : 'bottom:calc(10px + env(safe-area-inset-bottom));'; s += /right/.test(pos) ? 'right:10px;' : 'left:10px;'; if (me && me.dataset.offset) s += me.dataset.offset; b.style.cssText = css + s; document.body.appendChild(b); }
    setTimeout(function () { try { window.dispatchEvent(new Event('resize')); } catch (e) {} }, 60); // la barra cambió de alto: que la página recalcule su diseño
    var fresh = function () { b.href = target(); }; b.addEventListener('pointerdown', fresh); b.addEventListener('focus', fresh);
    b.addEventListener('click', function (e) { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) { fresh(); return; } e.preventDefault(); go(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Home' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) go(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();
