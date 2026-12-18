// MAIN world: 画面ドラッグで視点を回す（ダブルクリックで正面に戻る）
(function () {
  if (window.__zkCamInstalled) return;
  window.__zkCamInstalled = true;
  var yaw = 0, pitch = 0, id = null, px = 0, py = 0;

  window.addEventListener('pointerdown', function (e) {
    if (!e.target || e.target.id !== 'c' || e.button !== 0) return;
    id = e.pointerId; px = e.clientX; py = e.clientY;
    try { e.target.setPointerCapture(id); } catch (x) {}
  }, true);
  window.addEventListener('pointermove', function (e) {
    if (e.pointerId !== id) return;
    yaw += (e.clientX - px) * 0.008;
    pitch = Math.max(-0.5, Math.min(1.3, pitch + (e.clientY - py) * 0.006));
    px = e.clientX; py = e.clientY;
  }, true);
  function end(e) { if (e.pointerId === id) id = null; }
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
  window.addEventListener('dblclick', function (e) { if (e.target && e.target.id === 'c') yaw = pitch = 0; }, true);

  function rotY(v, a) { var c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c]; }
  function rotAxis(v, k, a) { // ロドリゲスの回転公式（k は単位ベクトル）
    var c = Math.cos(a), s = Math.sin(a), d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c);
    return [v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d,
            v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d,
            v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d];
  }
  function turn(S) {
    var cam = S.cam, P = S.P, f = cam.fwd, up = cam.up;
    var rx = f[1] * up[2] - f[2] * up[1], ry = f[2] * up[0] - f[0] * up[2], rz = f[0] * up[1] - f[1] * up[0];
    var rl = Math.hypot(rx, ry, rz) || 1, right = rotY([rx / rl, ry / rl, rz / rl], yaw);
    var fwd = rotAxis(rotY(f, yaw), right, -pitch), u = rotAxis(rotY(up, yaw), right, -pitch);
    var pos = cam.pos;
    if (cam.mode !== 1) { // 追従視点は車を中心に回り込む。運転席視点は首を振るだけ
      var piv = [P.x, P.y + 1.2, P.z];
      var o = rotAxis(rotY([pos[0] - piv[0], pos[1] - piv[1], pos[2] - piv[2]], yaw), right, -pitch);
      pos = [piv[0] + o[0], Math.max(P.y + 0.4, piv[1] + o[1]), piv[2] + o[2]];
    }
    return Object.assign({}, cam, { pos: pos, fwd: fwd, up: u });
  }
  var t = setInterval(function () {
    var G = window.G;
    if (!G || typeof G.frameState !== 'function') return;
    clearInterval(t);
    var orig = G.frameState;
    G.frameState = function (S) {
      var fs = orig.apply(this, arguments);
      if ((yaw || pitch) && fs && fs.cam && S && S.P) fs.cam = turn(S);
      return fs;
    };
  }, 300);
})();
