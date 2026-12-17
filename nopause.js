// MAIN world: ゲーム本体のリスナーより先に登録し、blur / visibilitychange を握りつぶす
(function () {
  if (window.__zkNoPauseInstalled) return;
  window.__zkNoPauseInstalled = true;
  var root = document.documentElement;
  var enabled = function () { return root.getAttribute('data-zk-nopause') !== '0'; };
  window.addEventListener('blur', function (e) {
    if (e.target === window && enabled()) e.stopImmediatePropagation();
  }, true);
  document.addEventListener('visibilitychange', function (e) {
    if (enabled()) e.stopImmediatePropagation();
  }, true);
})();
