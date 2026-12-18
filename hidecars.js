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
    root.setAttribute('data-zk-flying', hover ? '1' : '0');
  }
  function toggleHover() {
    hover = !hover; hoverBase = null; airV = null;
    var H0 = parseFloat(attr('data-zk-hoverh')); hoverOff = H0 >= 0 ? H0 : 30;
    needLand = !hover;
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
  // 浮上をやめたら、いちばん近い道路の上に降ろす（道路の上にいればそのまま真下へ）
  var needLand = false;
  function land(S) {
    var P = S.P, roads = window.G.world().roads, best = null, bs = Infinity;
    for (var k in roads) {
      var r = roads[k];
      if (!r || !r.x || r.closed) continue;
      for (var i = 0; i + 1 < r.x.length; i++) {
        var ax = r.x[i], az = r.z[i], dx = r.x[i + 1] - ax, dz = r.z[i + 1] - az, l2 = dx * dx + dz * dz;
        if (l2 > 2500) continue; // 点が飛んでいる所は結ばない
        var t = l2 ? Math.max(0, Math.min(1, ((P.x - ax) * dx + (P.z - az) * dz) / l2)) : 0;
        var x = ax + dx * t, z = az + dz * t, y = r.y[i] + (r.y[i + 1] - r.y[i]) * t;
        // 水平距離が基本。上下に重なる道路では、高さの近い方を選ぶ
        var score = Math.hypot(P.x - x, P.z - z) + 0.05 * Math.abs(P.y - y);
        if (score < bs) { bs = score; best = { x: x, y: y, z: z, yaw: l2 ? Math.atan2(dz, dx) : r.yaw[i] }; }
      }
    }
    if (!best) return;
    var yaw = Math.cos(P.yaw - best.yaw) < 0 ? best.yaw + Math.PI : best.yaw; // 向いていた方に近い道路の向き
    P.x = best.x; P.y = best.y; P.z = best.z; P.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); P.camY = P.yaw;
    P.vx = P.vz = P.vy = 0; P.spd = 0; P.yawRate = 0; P.air = 0; P.offT = 0; P.stuckT = 0;
    P.q = {}; P.qGood = null; S.pq = null; S.cam.pos = [NaN, NaN, NaN];
    lastQ = null; lastGood = null; landed = false; safe = null; airV = null; hoverBase = null;
  }
  window.addEventListener('zk-stop', function () { airV = null; });
  window.addEventListener('zk-warp', function () {
    needLand = false;
    lastQ = null; lastGood = null; landed = false; airV = null; hoverBase = null;
    if (hover) { hover = false; setHud(); }
  });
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
      if (attr('data-zk-hover') !== '1' && hover) { hover = false; needLand = true; setHud(); }
      if (needLand) { needLand = false; land(S); }
      var noWall = attr('data-zk-nowall') === '1', sky = attr('data-zk-skywall') === '1';
      var yaw0 = P.yaw, x0 = P.x, z0 = P.z, vx0 = P.vx, vz0 = P.vz, v0 = Math.hypot(vx0, vz0);
      var walls0 = S.stats ? S.stats.walls : 0;
      var r = origStep.apply(this, arguments);
      var q = S.pq, touched = false;

      if (hover) {
        // 空中モード：水平移動・旋回・高度をすべてこちらで制御（地上の倍率とは独立）。壁判定は無視される
        var A = air();
        if (hoverBase === null) hoverBase = q ? q.h : P.y;
        else if (q) hoverBase = q.h;
        if (!airV) airV = { x: vx0, z: vz0 };   // 停止ボタンの後は速度0から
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

      // 高速（360km/h超）では起伏で車が跳ね上がり、壁の上を飛び越えるので、路面に押さえる
      if (q && Math.hypot(P.vx, P.vz) > 100) {
        var ground = q.h - Math.tan(q.bank || 0) * q.u;
        if (P.y > ground + 0.3 || P.vy > 0) { P.y = Math.min(P.y, ground); P.vy = 0; P.air = 0; }
      }

      // 保険（峠・サーキット）：壁を抜けた・別の区間へ飛んだときは、直前の位置へ戻す
      if (guard(S, P, q, x0, z0, vx0, vz0, v0)) return r;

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
            touched = true;
            P.x -= nx * over; P.z -= nz * over;
            var vN = P.vx * nx + P.vz * nz;
            if ((over > 0 && vN > 0) || (over < 0 && vN < 0)) { P.vx -= nx * vN; P.vz -= nz * vN; }
          }
          lastGood = { x: P.x, z: P.z };
          landed = false;
        } else if (lastGood) {
          var d = Math.hypot(P.x - lastGood.x, P.z - lastGood.z);
          touched = true;
          if (landed || d < 25) { lastQ = null; P.x = lastGood.x; P.z = lastGood.z; P.vx = P.vz = 0; } else lastGood = null;
        }
      }

      var contact = q && (touched || P.scrape || (S.stats && S.stats.walls > walls0));
      // 跳ね返らない：壁から離れる向きの速度を、接触前に自分で出していた分までに抑え、画面の揺れも消す
      if (contact && attr('data-zk-nobounce') === '1') {
        var side = q.u > 0 ? 1 : -1, ix = -Math.sin(q.yaw) * side, iz = Math.cos(q.yaw) * side;
        var extra = (P.vx * ix + P.vz * iz) - Math.max(0, vx0 * ix + vz0 * iz);
        if (extra > 0) { P.vx -= ix * extra; P.vz -= iz * extra; }
        S.cam.shake = 0;
      }
      // 壁で減速しない：接触したら速度を道路沿いに向け直し、大きさを接触前のまま保つ
      if (noWall && contact) keepSpeed(S, P, q, inp, v0, vx0, vz0);
      return r;
    };
    // すり抜け対策：速すぎるときは1コマを小分けにして、そのたびに壁の判定をする
    var oneStep = G.step;
    G.step = function (S, inp, dt, now) {
      var P = S && S.P;
      if (!P || !(dt > 0) || hover || S.watch) return oneStep.apply(this, arguments);
      var d = Math.min(dt, 1 / 20);             // ゲーム側の1コマの上限と同じ
      if (Math.hypot(P.vx, P.vz) * d <= MAX_MOVE) return oneStep.apply(this, arguments);
      var left = d, t0 = performance.now(), r;
      do {
        var v = Math.hypot(P.vx, P.vz);
        var h = left / Math.max(1, Math.ceil(v * left / MAX_MOVE));
        r = oneStep.call(this, S, inp, h, now, h);
        left -= h;
        // 時間がかかりすぎる速度では残りを捨てる（画面がわずかに遅く進むが、壁は抜けない）
      } while (left > 1e-6 && performance.now() - t0 < 14);
      return r;
    };
  }
  var MAX_MOVE = 3; // 1回の計算で進む距離の上限(m)。ゲームはこれを2分割して壁を判定する
  var safe = null, undone = 0;
  function guard(S, P, q, x0, z0, vx0, vz0, v0) {
    var cont = safe && Math.hypot(x0 - safe.nx, z0 - safe.nz) < 0.5; // ワープや再スタート直後は比べない
    if (cont && v0 > 100 && undone < 5) {
      var bad = !q || q.road !== safe.road;
      if (!bad) {
        var ds = Math.abs(q.s - safe.s);
        if (q.road.len) ds = Math.min(ds, Math.abs(q.road.len - ds)); // 周回コースのつなぎ目
        bad = ds > 25 || Math.abs(q.u) > q.w / 2 + (q.bay || 0) + 0.5;
      }
      if (bad) {
        undone++;
        var tx = Math.cos(safe.yaw), tz = Math.sin(safe.yaw);
        if (vx0 * tx + vz0 * tz < 0) { tx = -tx; tz = -tz; }
        P.x = safe.x; P.z = safe.z; P.y = safe.y; P.vy = 0; P.air = 0;
        P.vx = tx * v0; P.vz = tz * v0; P.yaw = Math.atan2(tz, tx); P.yawRate = 0;
        P.q = Object.assign({}, safe.hint); P.qGood = null;
        safe.nx = P.x; safe.nz = P.z;
        return true;
      }
    }
    undone = 0;
    safe = q && (q.road.touge || q.road.circ)
      ? { x: x0, y: P.y, z: z0, nx: P.x, nz: P.z, road: q.road, s: q.s, yaw: q.yaw, hint: Object.assign({}, P.q) } : null;
    return false;
  }
  function keepSpeed(S, P, q, inp, v0, vx0, vz0) {
    var tx = Math.cos(q.yaw), tz = Math.sin(q.yaw);
    var dir = vx0 * tx + vz0 * tz;                       // 道路のどちら向きに走っていたか
    if (Math.abs(dir) < 0.5) dir = Math.cos(P.yaw) * tx + Math.sin(P.yaw) * tz;
    if (dir < 0) { tx = -tx; tz = -tz; }
    var v1 = Math.hypot(P.vx, P.vz);
    var v = inp && inp.br > 0 ? v1 : Math.max(v0, v1);   // ブレーキ中は大きさを戻さない
    var back = P.vx * Math.cos(P.yaw) + P.vz * Math.sin(P.yaw) < -0.5; // 後退中
    // 壁の内側へ向かう成分（自分で壁から離れようとしている分）だけ残す
    var nx = Math.sin(q.yaw), nz = -Math.cos(q.yaw), side = q.u > 0 ? 1 : -1;
    var away = Math.min(v * 0.5, Math.max(0, -(vx0 * nx + vz0 * nz) * side));
    var along = Math.sqrt(Math.max(0, v * v - away * away));
    P.vx = tx * along - nx * side * away;
    P.vz = tz * along - nz * side * away;
    // 車の鼻先が壁を向いていたら道路の向きに直す
    var head = back ? Math.atan2(-tz, -tx) : Math.atan2(tz, tx);
    if (Math.sin(P.yaw - head) * (nx * -Math.sin(head) + nz * Math.cos(head)) * side > 0 || Math.cos(P.yaw - head) < 0.7) { P.yaw = head; P.yawRate = 0; }
    P.spd = v;
  }
  setInterval(function () { tick(); wrapStep(); }, 300);
})();
