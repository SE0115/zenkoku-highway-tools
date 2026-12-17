// ISOLATED world: 設定の同期 + 仮想コントローラー
(function () {
  var root = document.documentElement;
  var DEFAULTS = { noPause: true, pad: true, hideCars: false, speedK: 1, accK: 1, brakeK: 1, gripK: 1, speedRec: false, noWall: false, noBounce: false, skyWall: false, hover: false, hoverH: 30, airSpd: 200, airAcc: 40, airBrk: 40, airTurn: 1.5, airClimb: 30 };
  var padEl = null;

  function apply(s) {
    root.setAttribute('data-zk-nopause', s.noPause ? '1' : '0');
    root.setAttribute('data-zk-skywall', s.skyWall ? '1' : '0');
    root.setAttribute('data-zk-hover', s.hover ? '1' : '0');
    root.setAttribute('data-zk-hoverh', String(s.hoverH));
    root.setAttribute('data-zk-air', JSON.stringify({ spd: s.airSpd, acc: s.airAcc, brk: s.airBrk, turn: s.airTurn, climb: s.airClimb }));
    try { localStorage.setItem('zk.skyWall', s.skyWall ? '1' : '0'); localStorage.setItem('zk.hover', s.hover ? '1' : '0'); } catch (e) {}
    root.setAttribute('data-zk-nobounce', s.noBounce ? '1' : '0');
    try { localStorage.setItem('zk.noBounce', s.noBounce ? '1' : '0'); } catch (e) {}
    root.setAttribute('data-zk-nowall', s.noWall ? '1' : '0');
    try { localStorage.setItem('zk.noWall', s.noWall ? '1' : '0'); } catch (e) {}
    root.setAttribute('data-zk-hidecars', s.hideCars ? '1' : '0');
    try { localStorage.setItem('zk.speedK', String(s.speedK || 1)); localStorage.setItem('zk.accK', String(s.accK || 1)); localStorage.setItem('zk.brakeK', String(s.brakeK || 1)); localStorage.setItem('zk.gripK', String(s.gripK || 1)); localStorage.setItem('zk.speedRec', s.speedRec ? '1' : '0'); } catch (e) {}
    if (padEl) padEl.style.display = s.pad ? '' : 'none';
  }
  chrome.storage.local.get(DEFAULTS, function (s) { cur = s; apply(s); });
  var cur = DEFAULTS;
  chrome.storage.onChanged.addListener(function (ch) {
    for (var k in ch) cur[k] = ch[k].newValue;
    apply(cur);
  });
  apply(cur);

  // ---- 仮想キー ----
  var KEYS = [
    { code: 'ArrowUp', label: '▲', pos: 'u', name: 'アクセル' },
    { code: 'ArrowLeft', label: '◀', pos: 'l', name: '左' },
    { code: 'ArrowDown', label: '▼', pos: 'd', name: 'ブレーキ' },
    { code: 'ArrowRight', label: '▶', pos: 'r', name: '右' }
  ];
  var DBL = 350; // ダブルクリック判定(ms)

  function fire(type, code) {
    var ev = new KeyboardEvent(type, { code: code, key: code, bubbles: true, cancelable: true });
    window.dispatchEvent(ev);
  }

  function build() {
    var host = document.createElement('div');
    host.id = 'zk-vpad';
    var sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML =
      '<style>' +
      ':host{all:initial}' +
      '.pad{position:fixed;left:calc(12px + env(safe-area-inset-left,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:2147483647;' +
      'display:grid;grid-template-columns:repeat(3,54px);grid-template-rows:repeat(2,54px);gap:6px;touch-action:none;user-select:none;-webkit-user-select:none}' +
      'button{all:unset;box-sizing:border-box;width:54px;height:54px;border-radius:12px;display:flex;align-items:center;justify-content:center;' +
      'font:700 20px system-ui,sans-serif;color:#f4f6fb;background:rgba(8,12,22,.55);border:1px solid rgba(255,255,255,.25);cursor:pointer;touch-action:none;backdrop-filter:blur(6px)}' +
      'button.on{background:rgba(255,176,58,.75);color:#111}' +
      'button.lock{background:rgba(123,227,255,.8);color:#111;box-shadow:0 0 0 2px #fff inset}' +
      '.u{grid-column:2;grid-row:1}.l{grid-column:1;grid-row:2}.d{grid-column:2;grid-row:2}.r{grid-column:3;grid-row:2}' +
      '</style><div class="pad"></div>';
    var pad = sh.querySelector('.pad');

    KEYS.forEach(function (k) {
      var b = document.createElement('button');
      b.className = k.pos; b.textContent = k.label;
      b.title = k.name + '：押している間ホールド／ダブルクリックでロック（もう一度ダブルクリックで解除）';
      var st = { held: false, locked: false, last: 0, id: null };

      function press() { if (!st.held) { st.held = true; fire('keydown', k.code); b.classList.add('on'); } }
      function release() { if (st.held) { st.held = false; fire('keyup', k.code); b.classList.remove('on'); } }

      b.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        var now = performance.now(), dbl = now - st.last < DBL;
        st.last = dbl ? 0 : now; // 3連打で誤判定しないようリセット
        st.id = e.pointerId;
        try { b.setPointerCapture(e.pointerId); } catch (x) {}
        if (st.locked) {
          if (dbl) { st.locked = false; b.classList.remove('lock'); st.unlocking = true; }
          return;
        }
        press();
        if (dbl) { st.locked = true; b.classList.add('lock'); }
      });
      function up(e) {
        if (e.pointerId !== st.id) return;
        st.id = null;
        if (st.locked) return;
        st.unlocking = false;
        release();
      }
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      pad.appendChild(b);
    });
    return host;
  }

  function mount() {
    if (padEl || !document.body) return;
    padEl = build();
    document.body.appendChild(padEl);
    apply(cur);
  }
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);
})();
