// MAIN world: 「道路に戻る」ボタンと、ゲーム中の地図から IC へ直接ワープ
(function () {
  if (window.__zkWarpInstalled) return;
  window.__zkWarpInstalled = true;
  var S = null, runAt = 0, history = [], lastSave = 0, lastBack = 0, backBtn, flipBtn, stopBtn, panel, list, find, builtFor = null;

  function reset(x, y, z, yaw) {
    var P = S.P;
    P.x = x; P.y = y; P.z = z; P.yaw = yaw; P.camY = yaw;
    P.vx = P.vz = P.vy = 0; P.spd = 0; P.yawRate = 0; P.offT = 0; P.stuckT = 0;
    P.q = {}; S.pq = null;
    S.cam.pos = [NaN, NaN, NaN]; // カメラを車の後ろへ作り直させる
    window.dispatchEvent(new Event('zk-warp')); // 浮上・逸脱防止の状態をリセット
  }

  function goBack() {
    if (!S || !history.length) return;
    var now = performance.now(), i = history.length - 1;
    var onRoad = S.pq && Math.abs(S.pq.u) <= S.pq.w / 2 && Math.abs(S.P.y - S.pq.h) < 2;
    // 道路上にいる（または続けて押した）ときは、さらに前の地点へさかのぼる
    if (onRoad || now - lastBack < 5000) while (i > 0 && (now - history[i].t < 4000 || Math.hypot(history[i].x - S.P.x, history[i].z - S.P.z) < 20)) i--;
    var h = history[i];
    history.length = i + 1;
    lastBack = now;
    reset(h.x, h.y, h.z, h.yaw);
  }

  // その場で向きを180度変える（走っていた速さはそのまま、進む向きも反対になる）
  function flip() {
    if (!S || S.watch || performance.now() - runAt > 500) return;
    var P = S.P;
    P.yaw = Math.atan2(Math.sin(P.yaw + Math.PI), Math.cos(P.yaw + Math.PI)); P.camY = P.yaw;
    P.vx = -P.vx; P.vz = -P.vz; P.yawRate = 0;
    S.cam.pos = [NaN, NaN, NaN];
  }
  // その場で速度を0にする（浮上中も止まる）
  function stop() {
    if (!S || S.watch || performance.now() - runAt > 500) return;
    var P = S.P;
    P.vx = P.vz = P.vy = 0; P.spd = 0; P.yawRate = 0; P.crOn = 0;
    window.dispatchEvent(new Event('zk-stop'));
  }
  window.addEventListener('keydown', function (e) {
    if (e.code !== 'KeyB' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    stop();
  });
  window.addEventListener('keydown', function (e) {
    if (e.code !== 'KeyR' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    flip();
  });

  function record(now) {
    var P = S.P, q = S.pq;
    if (now - lastSave < 500 || !q || !q.w) return;
    if (document.documentElement.getAttribute('data-zk-flying') === '1') return;
    if (Math.abs(q.u) > q.w / 2 - 0.5 || Math.abs(P.y - q.h) > 1.5) return; // 道路の内側を走っているときだけ
    var last = history[history.length - 1];
    if (last && Math.hypot(last.x - P.x, last.z - P.z) < 5) return;
    lastSave = now;
    history.push({ t: now, x: P.x, y: q.h, z: P.z, yaw: P.yaw });
    if (history.length > 120) history.shift();
  }

  // ---- IC ワープ ----
  function warpTo(entry) {
    if (!S || S.ta || S.watch) return; // タイムアタック・観戦中は使わない
    window.G.placeAtStart(S, { road: entry.id, s: 20 });
    S.traffic.length = 0; S.nav = null; history = [];
    reset(S.P.x, S.P.y, S.P.z, S.P.yaw);
    var x = document.getElementById('bigmapX'); if (x) x.click(); // 地図を閉じる
  }

  function fillList() {
    var W = window.G.world(), word = find.value.trim();
    list.textContent = '';
    (W.places || []).slice().sort(function (a, b) { return a.hw - b.hw; }).forEach(function (p) {
      if (word && (p.name + p.rn).indexOf(word) < 0) return;
      (p.ent || []).forEach(function (e, i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = p.name + (p.ent.length > 1 ? '（' + (e.dirName || '入口' + (i + 1)) + '）' : '') + '　' + p.rn;
        b.style.cssText = 'display:block;width:100%;text-align:left;margin:2px 0;padding:7px 8px;border:1px solid rgba(255,255,255,.18);border-radius:8px;background:rgba(255,255,255,.06);color:#f4f6fb;font:13px system-ui,sans-serif;cursor:pointer';
        b.onclick = function () { warpTo(e); };
        list.appendChild(b);
      });
    });
  }

  function build() {
    backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.textContent = '↩ 道路に戻る';
    backBtn.style.cssText = 'position:fixed;left:50%;top:44px;transform:translateX(-50%);z-index:2147483646;padding:6px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.3);background:rgba(8,12,22,.66);color:#f4f6fb;font:700 13px system-ui,sans-serif;cursor:pointer;display:none';
    backBtn.onclick = function () { goBack(); backBtn.blur(); };
    flipBtn = document.createElement('button');
    flipBtn.type = 'button';
    flipBtn.textContent = '⟲ 180度反転 (R)';
    flipBtn.style.cssText = backBtn.style.cssText;
    flipBtn.style.top = '80px';
    flipBtn.onclick = function () { flip(); flipBtn.blur(); };
    stopBtn = document.createElement('button');
    stopBtn.type = 'button';
    stopBtn.textContent = '■ 速度を0に (B)';
    stopBtn.style.cssText = backBtn.style.cssText;
    stopBtn.style.top = '116px';
    stopBtn.onclick = function () { stop(); stopBtn.blur(); };
    panel = document.createElement('div');
    panel.style.cssText = 'position:fixed;left:8px;top:8px;bottom:8px;width:230px;z-index:2147483647;display:none;flex-direction:column;gap:6px;padding:8px;border-radius:12px;background:rgba(8,12,22,.9);color:#f4f6fb;font:13px system-ui,sans-serif';
    var head = document.createElement('div'); head.textContent = 'IC へワープ（押すとすぐ移動）';
    find = document.createElement('input'); find.placeholder = 'IC名・道路名で絞り込み';
    find.style.cssText = 'padding:6px;border-radius:8px;border:0;font:13px system-ui,sans-serif';
    find.oninput = fillList;
    list = document.createElement('div'); list.style.cssText = 'overflow-y:auto;flex:1';
    panel.append(head, find, list);
    document.body.append(backBtn, flipBtn, stopBtn, panel);
  }

  function ui() {
    if (!S || !window.G) return;
    if (!backBtn) build();
    var running = performance.now() - runAt < 500;
    var bm = document.getElementById('bigmap');
    var open = bm && !bm.hidden && !S.ta && !S.watch;
    backBtn.style.display = running && history.length && !open ? '' : 'none';
    flipBtn.style.display = stopBtn.style.display = running && !S.watch && !open ? '' : 'none';
    if (open && (panel.style.display === 'none' || builtFor !== window.G.world())) { builtFor = window.G.world(); panel.style.display = 'flex'; fillList(); }
    else if (!open) panel.style.display = 'none';
  }

  var t = setInterval(function () {
    var G = window.G;
    if (!G || typeof G.step !== 'function') return;
    clearInterval(t);
    var orig = G.step;
    G.step = function (state, inp, dt) {
      var r = orig.apply(this, arguments);
      if (dt > 0 && state && state.P) { S = state; runAt = performance.now(); record(runAt); }
      return r;
    };
    setInterval(ui, 200);
  }, 300);
})();
