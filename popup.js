var D = { noPause: true, pad: true, hideCars: false, speedK: 1, accK: 1, brakeK: 1, gripK: 1, speedRec: false, noWall: false, noBounce: false, skyWall: false, hover: false, hoverH: 30, airSpd: 200, airAcc: 40, airBrk: 40, airTurn: 1.5, airClimb: 30 };
chrome.storage.local.get(D, function (s) {
  ["noPause", "pad", "hideCars", "speedRec", "noWall", "noBounce", "skyWall", "hover"].forEach(function (k) {
    var el = document.getElementById(k);
    el.checked = !!s[k];
    el.onchange = function () { var o = {}; o[k] = el.checked; chrome.storage.local.set(o); if (k === 'speedRec' || k === 'noWall' || k === 'noBounce' || k === 'skyWall' || k === 'hover') document.getElementById('note').textContent = '※ゲームのページを再読み込みすると反映されます'; };
  });
  ["airSpd", "airAcc", "airBrk", "airTurn", "airClimb"].forEach(function (k) {
    var el = document.getElementById(k); el.value = s[k];
    el.oninput = function () { var v = parseFloat(el.value); if (v >= 0) { var o = {}; o[k] = v; chrome.storage.local.set(o); } };
  });
  var hh = document.getElementById("hoverH");
  hh.value = s.hoverH;
  hh.oninput = function () { var v = parseFloat(hh.value); if (v >= 0) chrome.storage.local.set({ hoverH: v }); };
  ["speedK", "accK", "brakeK", "gripK"].forEach(function (key) {
    var r = document.getElementById(key), n = document.getElementById(key + "N");
    var note = document.getElementById("note");
    function save(v) {
      var o = {}; o[key] = v; chrome.storage.local.set(o);
      note.textContent = "※ゲームのページを再読み込みすると反映されます";
    }
    r.value = s[key]; n.value = s[key];
    r.oninput = function () { n.value = r.value; save(Number(r.value)); };
    n.oninput = function () {
      var v = parseFloat(n.value);
      if (!(v > 0) || !isFinite(v)) return;
      r.value = Math.min(v, Number(r.max)); // スライダーは上限で止まるが、保存する値は入力どおり
      save(v);
    };
  });
});
