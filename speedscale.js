// MAIN world: ゲーム定義 D が代入される瞬間に、車の性能（最高速度・加速）を倍率で書き換える
(function () {
  if (window.__zkSpeedInstalled) return;
  window.__zkSpeedInstalled = true;
  var k = parseFloat(localStorage.getItem('zk.speedK'));   // 最高速度の倍率
  var ak = parseFloat(localStorage.getItem('zk.accK'));    // 加速の倍率
  var bk = parseFloat(localStorage.getItem('zk.brakeK')); // ブレーキの倍率
  var gk = parseFloat(localStorage.getItem('zk.gripK'));  // ハンドリング（グリップ）の倍率
  function ok(x) { return x > 0 && isFinite(x) ? x : 1; }
  k = ok(k); ak = ok(ak); bk = ok(bk); gk = ok(gk);
  var nw = localStorage.getItem('zk.noWall') === '1' || localStorage.getItem('zk.noBounce') === '1' || localStorage.getItem('zk.skyWall') === '1' || localStorage.getItem('zk.hover') === '1';
  if (!nw && [k, ak, bk, gk].every(function (x) { return Math.abs(x - 1) < 0.001; })) return; // 全部1.0倍なら何もしない

  // 記録（タイムアタック・ランキング）の送信を、設定がオフの間は止める
  if (localStorage.getItem('zk.speedRec') !== '1') {
    var BLOCK = { tgput: 1, rec: 1 };
    var of = window.fetch;
    window.fetch = function (input, init) {
      try {
        var url = typeof input === 'string' ? input : (input && input.url) || '';
        if (/api\.php/.test(url) && init && typeof init.body === 'string' && BLOCK[JSON.parse(init.body).op]) {
          return Promise.resolve(new Response('{"ok":false}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
        }
      } catch (e) {}
      return of.apply(this, arguments);
    };
  }

  function scaleEng(e) {
    if (!e || e.__zk) return;
    e.__zk = 1;
    if (typeof e.pw === 'number') e.pw *= ak;       // 加速
    if (typeof e.aMax === 'number') e.aMax *= ak;   // 加速
    if (typeof e.drag === 'number') e.drag /= k * k * k; // 最高速度：終端速度が約k倍（v^3 ∝ 出力/空気抵抗）
    if (Array.isArray(e.gears)) e.gears = e.gears.map(function (x) { return x * k; });
  }
  function apply(D) {
    try {
      if (Array.isArray(D.VEHICLES)) D.VEHICLES.forEach(function (v) { scaleEng(v.eng); });
      if (D.ENGINE && Array.isArray(D.ENGINE.gears)) D.ENGINE.gears = D.ENGINE.gears.map(function (x) { return x * k; });
      [D.CAR, D.COCKPIT].forEach(function (c) {
        if (!c || c.__zk) return;
        c.__zk = 1;
        if (typeof c.brake === 'number') c.brake *= bk;       // ブレーキ
        if (typeof c.gripOff === 'number') c.gripOff *= gk;   // 路外のグリップ
      });
      if (D.HANDLING) Object.keys(D.HANDLING).forEach(function (id) {
        var h = D.HANDLING[id];
        if (h && !h.__zk && typeof h.A === 'number') { h.__zk = 1; h.A *= gk; } // 横Gの限界＝グリップ
      });
      var nodes = D.TREE && D.TREE.nodes;
      if (nodes) Object.keys(nodes).forEach(function (id) {
        var n = nodes[id];
        if (n && Array.isArray(n.gears) && !n.__zk) { n.__zk = 1; n.gears = n.gears.map(function (x) { return x * k; }); }
      });
    } catch (e) { console.warn('[zk] speed scale failed', e); }
  }

  var val;
  Object.defineProperty(window, 'D', {
    configurable: true,
    get: function () { return val; },
    set: function (v) {
      apply(v);
      Object.defineProperty(window, 'D', { value: v, writable: true, configurable: true, enumerable: true });
    }
  });
})();
