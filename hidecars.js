// MAIN world: グローバル D.TRAFFIC を書き換えて周囲の車（一般車）を消す／戻す
(function () {
  if (window.__zkHideCarsInstalled) return;
  window.__zkHideCarsInstalled = true;
  var root = document.documentElement, orig = null;
  var origBounce = null;
  function bounceTick() {
    var C = window.D && window.D.CAR;
    if (!C || typeof C.wallBounce !== 'number') return;
    if (!origBounce) origBounce = { b: C.wallBounce, m: C.wallBounceMax };
    var off = root.getAttribute('data-zk-nobounce') === '1';
    C.wallBounce = off ? 0 : origBounce.b;       // 壁に当たったときの反発
    C.wallBounceMax = off ? 0 : origBounce.m;
  }
  function tick() {
    bounceTick();
    var D = window.D, T = D && D.TRAFFIC;
    if (!T || typeof T.n !== 'number') return;
    if (!orig) orig = { n: T.n, killR: T.killR };
    if (root.getAttribute('data-zk-hidecars') === '1') {
      T.n = 0;      // 新規スポーンなし
      T.killR = -1; // 既存の車は次フレームで全て削除
    } else {
      T.n = orig.n;
      T.killR = orig.killR;
    }
  }
  // ---- G.step を包む：壁で減速しない / 道路から逸脱しない（無限の壁）/ 浮上 ----
  var hover = false, hoverBase = null, hoverOff = 30, airV = null, lastGood = null, landed = false, runT = 0, hud = null, lastQ = null;
  var hudT = 0, KEYS = {}, airCache = null, airStr = '';
  function air() {
    var t = attr('data-zk-air');
    if (t !== airStr) {
      airStr = t;
      var o = {}; try { o = JSON.parse(t) || {}; } catch (e) {}
      function n(v, d) { v = parseFloat(v); return v >= 0 ? v : d; }
      airCache = { spd: n(o.spd, 200) / 3.6, acc: n(o.acc, 40), brk: n(o.brk, 40), turn: n(o.turn, 1.5), climb: n(o.climb, 30) };
    }
    return airCache;
  }
  window.addEventListener('keydown', function (e) { KEYS[e.code] = true; }, true);
  window.addEventListener('keyup', function (e) { KEYS[e.code] = false; }, true);
  function attr(n) { return root.getAttribute(n); }
  function setHud() {
    if (!hud) {
      hud = document.createElement('div');
      hud.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:4px 12px;border-radius:10px;font:700 14px system-ui,sans-serif;color:#111;background:rgba(123,227,255,.9);pointer-events:none;display:none';
      hud.textContent = '浮上中：WASD移動 / ←→旋回 / ↑↓高度 / Spaceで着陸';
      (document.body || root).appendChild(hud);
    }
    hud.style.display = hover ? '' : 'none';
  }
  function toggleHover() {
    hover = !hover; hoverBase = null; airV = null;
    var H0 = parseFloat(attr('data-zk-hoverh')); hoverOff = H0 >= 0 ? H0 : 30;
    if (!hover) { landed = true; lastQ = null; }
    setHud();
  }
  // Space：ゲームが動いている間だけ横取りする（メニューのボタン操作は邪魔しない）
  window.addEventListener('keydown', function (e) {
    if (e.code !== 'Space' || attr('data-zk-hover') !== '1' || performance.now() - runT > 300) return;
    var t = e.target;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (!e.repeat) toggleHover();
  }, true);
  window.addEventListener('keyup', function (e) {
    if (e.code === 'Space' && attr('data-zk-hover') === '1' && performance.now() - runT < 300) e.stopImmediatePropagation();
  }, true);

  function linked(a, b) {
    function has(list, road) { for (var i = 0; list && i < list.length; i++) if (list[i] && list[i].road === road) return true; return false; }
    return has(a.next, b) || has(a.exits, b) || has(b.next, a) || has(b.exits, a);
  }
  var stepWrapped = false;
  function wrapStep() {
    var G = window.G;
    if (stepWrapped || !G || typeof G.step !== 'function') return;
    stepWrapped = true;
    var origStep = G.step;
    G.step = function (S, inp, dt) {
      var P = S && S.P;
      if (!P || !(dt > 0)) return origStep.apply(this, arguments);
      runT = performance.now();
      if (attr('data-zk-hover') !== '1' && hover) { hover = false; setHud(); }
      var noWall = attr('data-zk-nowall') === '1', sky = attr('data-zk-skywall') === '1';
      var yaw0 = P.yaw, x0 = P.x, z0 = P.z, vx0 = P.vx, vz0 = P.vz, v0 = Math.hypot(vx0, vz0);
      var r = origStep.apply(this, arguments);
      var q = S.pq;

      if (hover) {
        // 空中モード：水平移動・旋回・高度をすべてこちらで制御（地上の倍率とは独立）。壁判定は無視される
        var A = air();
        if (hoverBase === null) hoverBase = q ? q.h : P.y;
        else if (q) hoverBase = q.h;
        if (!airV) airV = { x: vx0, z: vz0 };
        // 旋回（←→）
        var st = (KEYS.ArrowRight ? 1 : 0) - (KEYS.ArrowLeft ? 1 : 0);
        P.yaw = yaw0 + st * A.turn * dt; P.yawRate = st * A.turn;
        var fx = Math.cos(P.yaw), fz = Math.sin(P.yaw), lx = Math.sin(P.yaw), lz = -Math.cos(P.yaw);
        // 前後左右（W/S/A/D）
        var fi = (KEYS.KeyW ? 1 : 0) - (KEYS.KeyS ? 1 : 0), li = (KEYS.KeyA ? 1 : 0) - (KEYS.KeyD ? 1 : 0);
        var tx = fi * fx + li * lx, tz = fi * fz + li * lz, tl = Math.hypot(tx, tz);
        if (tl > 0) {
          tx = tx / tl * A.spd; tz = tz / tl * A.spd;
          var dx = tx - airV.x, dz = tz - airV.z, dl = Math.hypot(dx, dz), mx = A.acc * dt;
          if (dl <= mx) { airV.x = tx; airV.z = tz; } else { airV.x += dx / dl * mx; airV.z += dz / dl * mx; }
        } else {
          var sp = Math.hypot(airV.x, airV.z), db = A.brk * dt;
          if (sp <= db) { airV.x = 0; airV.z = 0; } else { airV.x -= airV.x / sp * db; airV.z -= airV.z / sp * db; }
        }
        P.vx = airV.x; P.vz = airV.z; P.x = x0 + airV.x * dt; P.z = z0 + airV.z * dt;
        P.spd = Math.hypot(airV.x, airV.z);
        // 高度（↑↓）
        hoverOff = Math.max(0, hoverOff + ((KEYS.ArrowUp ? 1 : 0) - (KEYS.ArrowDown ? 1 : 0)) * A.climb * dt);
        P.y += (hoverBase + hoverOff - P.y) * Math.min(1, dt * 6);
        P.vy = 0; P.offT = 0; P.stuckT = 0; P.scrape = 0; P.air = P.air || 1;
        var nowT = performance.now();
        if (hud && nowT - hudT > 100) {
          hudT = nowT;
          var pr = ['W', 'A', 'S', 'D'].filter(function (c) { return KEYS['Key' + c]; }).join('') + (KEYS.ArrowUp ? '↑' : '') + (KEYS.ArrowDown ? '↓' : '') + (KEYS.ArrowLeft ? '←' : '') + (KEYS.ArrowRight ? '→' : '');
          hud.textContent = '浮上中 ' + Math.round(Math.hypot(airV.x, airV.z) * 3.6) + 'km/h  高度 ' + Math.round(P.y - hoverBase) + 'm  入力[' + pr + ']  （WASD移動 ←→旋回 ↑↓高度 Space着陸）';
        }
        return r;
      }

      if (noWall && P.scrape && !(inp && inp.br > 0)) {
        var v1 = Math.hypot(P.vx, P.vz);
        if (v1 > 0.01 && v1 < v0) { var f = v0 / v1; P.vx *= f; P.vz *= f; }
      }

      if (sky) {
        // 壁が無限の高さにあるものとして、道路の幅から出ないよう位置と速度を補正する
        if (q && q.w) {
          if (lastQ && q.road !== lastQ.road && !linked(lastQ.road, q.road)) {
            // 壁を越えて接続のない別の道路（反対車線・折り返し先など）に出た：越える前に戻す
            var pn = { x: Math.sin(lastQ.yaw), z: -Math.cos(lastQ.yaw) }, pv = P.vx * pn.x + P.vz * pn.z;
            P.x = x0; P.z = z0; P.vx -= pn.x * pv; P.vz -= pn.z * pv;
            return r;
          }
          lastQ = { road: q.road, yaw: q.yaw };
          var Dv = window.D, hw = Math.min(0.95, Dv.VEHICLES[(P.type || 0) % Dv.VEHICLES.length].w / 2 + 0.02);
          var lim = Math.max(0.2, q.w / 2 - 0.35 - hw), limL = lim + (q.bay || 0);
          var nx = Math.sin(q.yaw), nz = -Math.cos(q.yaw), u = q.u;
          var over = u > limL ? u - limL : u < -lim ? u + lim : 0;
          if (over) {
            P.x -= nx * over; P.z -= nz * over;
            var vN = P.vx * nx + P.vz * nz;
            if ((over > 0 && vN > 0) || (over < 0 && vN < 0)) { P.vx -= nx * vN; P.vz -= nz * vN; }
          }
          lastGood = { x: P.x, z: P.z };
          landed = false;
        } else if (lastGood) {
          var d = Math.hypot(P.x - lastGood.x, P.z - lastGood.z);
          if (landed || d < 25) { lastQ = null; P.x = lastGood.x; P.z = lastGood.z; P.vx = P.vz = 0; } else lastGood = null;
        }
      }
      return r;
    };
  }
  setInterval(function () { tick(); wrapStep(); }, 300);
})();
