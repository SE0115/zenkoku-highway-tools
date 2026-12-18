// コミュニティのチャット：自分の書き込みに「編集」「削除」を常に出す。
// サイトの「取り消し」と同じ通信を使う。できるかどうかはサーバーが決める。
(() => {
  const API = '/hub/api/chat.php';
  const deleted = document.createElement('style'); // 消した行は、描き直されても出さない
  const ids = [];

  const base = document.createElement('style');
  base.textContent =
    '.zk-own{display:flex;gap:6px;justify-content:flex-end;margin-top:2px}' +
    '.zk-own button{font:11px system-ui,sans-serif;padding:1px 8px;border:1px solid #c9ced6;' +
    'border-radius:6px;background:#fff;color:#333;cursor:pointer}' +
    '.zk-own button:disabled{opacity:.5}';

  async function del(id) {
    try {
      const r = await fetch(API, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Hub': '1' },
        body: JSON.stringify({ op: 'del', id })
      });
      return await r.json();
    } catch (e) {
      return { ok: false, message: '通信できませんでした' };
    }
  }

  // その行と同じスレッドの入力欄
  function composer(row) {
    for (let p = row.parentElement; p; p = p.parentElement) {
      const ta = p.querySelector('textarea[aria-label^="書き込み"]');
      if (ta) return ta;
    }
    return null;
  }

  async function run(row, edit, buttons) {
    const id = Number(row.id.slice(3));
    const body = row.querySelector('.cc-b');
    const text = body ? body.textContent : '';
    let ta = null;
    if (edit) {
      ta = composer(row);
      // 投稿し直せない場所では、消す前にやめる
      if (!ta || ta.disabled || !text) return alert('この書き込みは、ここでは編集できません');
      if (ta.value.trim() && !confirm('入力欄の書きかけは消えます。続けますか？')) return;
      if (!confirm('元の書き込みを削除して、本文を入力欄に戻します。\n直して送信すると、一番新しい書き込みになります（返信先と「いいね」は引き継がれません）。')) return;
    } else if (!confirm('この書き込みを削除しますか？（元に戻せません）')) {
      return;
    }
    buttons.forEach(b => { b.disabled = true; });
    const j = await del(id);
    if (!j.ok) {
      buttons.forEach(b => { b.disabled = false; });
      return alert(j.message || '削除できませんでした');
    }
    ids.push('#cm-' + id);
    deleted.textContent = ids.join(',') + '{display:none!important}';
    if (ta) {
      ta.value = text;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.focus();
    }
  }

  function decorate() {
    document.querySelectorAll('.cc-m.-mine[id^="cm-"]').forEach(row => {
      if (row.querySelector(':scope > .zk-own')) return;
      const box = document.createElement('div');
      box.className = 'zk-own';
      const buttons = ['編集', '削除'].map(label => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.addEventListener('click', e => {
          e.stopPropagation();
          run(row, label === '編集', buttons);
        });
        box.appendChild(b);
        return b;
      });
      row.appendChild(box);
    });
  }

  function start() {
    document.head.append(base, deleted);
    new MutationObserver(decorate).observe(document.body, { childList: true, subtree: true });
    decorate();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
