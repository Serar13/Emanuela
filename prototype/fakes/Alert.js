// Pe web, Alert din react-native-web nu afișează nimic. În prototip dialogurile
// aplicației (confirmări, erori) apar ca pe telefon și pot fi apăsate.
const CSS = `
.demo-alert-back{position:fixed;inset:0;background:rgba(20,10,14,.45);display:flex;align-items:center;justify-content:center;z-index:99999;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;animation:demoFade .15s ease}
.demo-alert{width:272px;background:rgba(250,246,247,.98);border-radius:14px;overflow:hidden;text-align:center;color:#241A1C;box-shadow:0 12px 40px rgba(0,0,0,.25)}
.demo-alert h3{margin:18px 16px 4px;font-size:17px;font-weight:600}
.demo-alert p{margin:0 16px 16px;font-size:13px;line-height:1.35;white-space:pre-line}
.demo-alert .row{display:flex;border-top:1px solid #e6d9dd}
.demo-alert .row.col{flex-direction:column}
.demo-alert button{flex:1;border:0;background:none;padding:11px 8px;font-size:16px;color:#E92D79;cursor:pointer;border-left:1px solid #e6d9dd}
.demo-alert .row.col button{border-left:0;border-top:1px solid #e6d9dd}
.demo-alert .row button:first-child{border-left:0}
.demo-alert .row.col button:first-child{border-top:0}
.demo-alert button.bold{font-weight:600}
.demo-alert button.destructive{color:#d1242f}
@keyframes demoFade{from{opacity:0}to{opacity:1}}`;

let styled = false;
const Alert = {
  alert(title, message, buttons, options) {
    if (typeof document === 'undefined') return;
    if (!styled) {
      const s = document.createElement('style');
      s.textContent = CSS;
      document.head.appendChild(s);
      styled = true;
    }
    const list = buttons && buttons.length ? buttons : [{ text: 'OK' }];
    const back = document.createElement('div');
    back.className = 'demo-alert-back';
    back.setAttribute('data-demo-alert', '1');
    const box = document.createElement('div');
    box.className = 'demo-alert';
    const h = document.createElement('h3');
    h.textContent = title || '';
    box.appendChild(h);
    if (message) {
      const p = document.createElement('p');
      p.textContent = message;
      box.appendChild(p);
    }
    const row = document.createElement('div');
    row.className = 'row' + (list.length > 2 ? ' col' : '');
    list.forEach((b) => {
      const btn = document.createElement('button');
      btn.textContent = b.text || 'OK';
      if (b.style === 'cancel') btn.className = 'bold';
      if (b.style === 'destructive') btn.className = 'destructive';
      btn.onclick = () => {
        back.remove();
        if (b.onPress) b.onPress();
      };
      row.appendChild(btn);
    });
    box.appendChild(row);
    back.appendChild(box);
    if (options && options.cancelable) back.onclick = (e) => { if (e.target === back) back.remove(); };
    document.body.appendChild(back);
  },
  prompt() {},
};
export default Alert;
