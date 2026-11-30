/* A4 roster PDF built in the browser (canvas -> JPEG -> PDF). No libraries, no server renderer,
 * so the layout is identical on every phone and desktop. Exposes window.RosterPdf.build(). */
(function () {
  'use strict';
  const W = 1654, H = 2339;            // A4 at 200 dpi
  const M = 92;                        // page margin
  const CW = W - 2 * M;
  const FONT = '"Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans Gurmukhi", "Noto Sans Devanagari", sans-serif';
  const C = { ink: '#14221a', green: '#1a4d2a', green2: '#2d7a47', soft: '#e8f1ea', line: '#c9d6cc', muted: '#5d6d63', zebra: '#f6faf7', chip: '#ffffff' };
  const pad2 = n => String(n).padStart(2, '0');

  function toMin(t) { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function fmt12(t) { const m = toMin(t); if (m == null) return t || ''; let h = Math.floor(m / 60); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + pad2(m % 60) + ' ' + ap; }
  function loadImg(src) { return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function drawMark(ctx, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 48, s / 48);
    ctx.beginPath(); rr(ctx, 0, 0, 48, 48, 12); ctx.clip();
    ctx.fillStyle = '#14532d'; ctx.fillRect(0, 0, 48, 48);
    ctx.fillStyle = '#1d6b3a'; ctx.beginPath(); ctx.arc(40, 6, 22, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fill(new Path2D('M24 8c5.2 7 9.5 11.6 9.5 17.4a9.5 9.5 0 0 1-19 0C14.5 19.6 18.8 15 24 8Z'));
    ctx.strokeStyle = '#14532d'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.stroke(new Path2D('M24 20v17M24 28c3.2-.6 5.2-2.2 6.2-4.8'));
    ctx.fillStyle = '#c8923a'; ctx.beginPath(); ctx.arc(35.5, 35.5, 3, 0, 7); ctx.fill();
    ctx.restore();
  }
  function wrap(ctx, text, maxW) {
    const words = String(text).split(/\s+/).filter(Boolean); const out = []; let cur = '';
    words.forEach(w => { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { out.push(cur); cur = w; } });
    if (cur) out.push(cur); return out.length ? out : [''];
  }

  async function build(opts) {
    const { date, slots, settings, longDate } = opts;
    const logo = await loadImg('assets/kisaan-logo.jpg');
    const staffed = slots.filter(s => s.staff.length);
    const lineNames = []; (opts.lineOrder || []).forEach(l => { if (staffed.some(s => s.line === l)) lineNames.push(l); });
    staffed.forEach(s => { if (lineNames.indexOf(s.line) < 0) lineNames.push(s.line); });
    const people = new Set(); staffed.forEach(s => s.staff.forEach(x => people.add(x.name.toLowerCase())));

    const pages = []; let cv, ctx, y, pageTop;
    const FOOT = 120, LIMIT = H - M - FOOT;

    function noteBox(text) {
      ctx.font = '500 27px ' + FONT;
      const lines = []; text.split(/\n/).forEach(par => wrap(ctx, par, CW - 2 * 28).forEach(l => lines.push(l)));
      const h = 58 + lines.length * 37 + 22;
      ctx.fillStyle = '#fff8e1'; rr(ctx, M, y, CW, h, 16); ctx.fill(); ctx.strokeStyle = '#f0cf7a'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#8a5a00'; ctx.font = '800 22px ' + FONT; ctx.fillText('NOTE FOR ALL STAFF', M + 28, y + 40);
      ctx.fillStyle = C.ink; ctx.font = '500 27px ' + FONT; lines.forEach((l, i) => ctx.fillText(l, M + 28, y + 80 + i * 37));
      y += h + 30;
    }
    function newPage() {
      cv = document.createElement('canvas'); cv.width = W; cv.height = H; ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.textBaseline = 'alphabetic';
      pages.push(cv); y = M;
      if (pages.length === 1) header(); else miniHeader();
      pageTop = y;
    }

    function header() {
      const logoH = 112; let tx = M;
      if (logo) { const lw = logo.width * (logoH / logo.height); ctx.save(); rr(ctx, M, y, lw, logoH, 16); ctx.clip(); ctx.drawImage(logo, M, y, lw, logoH); ctx.restore(); tx = M + lw + 28; }
      else { drawMark(ctx, M, y, logoH); tx = M + logoH + 28; }
      ctx.fillStyle = C.ink; ctx.textAlign = 'left';
      const title = String(settings.COMPANY_NAME || 'KISAAN PRODUCTION FLOOR').toUpperCase();
      ctx.font = '800 34px ' + FONT; const pillW = ctx.measureText(longDate).width + 56;
      let tf = 54; ctx.font = '800 ' + tf + 'px ' + FONT;
      while (tf > 30 && ctx.measureText(title).width > W - M - pillW - 30 - tx) { tf -= 2; ctx.font = '800 ' + tf + 'px ' + FONT; }
      ctx.fillText(title, tx, y + 54);
      ctx.fillStyle = C.muted; ctx.font = '500 29px ' + FONT;
      ctx.fillText(settings.SUB_TITLE || '', tx, y + 98);
      // date pill (right)
      ctx.font = '800 34px ' + FONT; const dw = ctx.measureText(longDate).width + 56;
      const px = W - M - dw;
      ctx.fillStyle = C.soft; rr(ctx, px, y - 4, dw, 60, 14); ctx.fill();
      ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = C.green; ctx.textAlign = 'center'; ctx.fillText(longDate, px + dw / 2, y + 38);
      ctx.textAlign = 'right'; ctx.fillStyle = C.muted; ctx.font = '600 26px ' + FONT;
      ctx.fillText('Operators: ' + people.size + '   |   Lines: ' + lineNames.length, W - M, y + 88);
      if (opts.plannedBy) { ctx.fillStyle = C.green; ctx.font = '700 26px ' + FONT; ctx.fillText('Planned by: ' + opts.plannedBy, W - M, y + 124); }
      ctx.textAlign = 'left';
      y += logoH + 40;
      ctx.fillStyle = C.green; ctx.fillRect(M, y, CW, 6); y += 34;
      if (opts.note && opts.note.trim()) noteBox(opts.note.trim());
    }
    function miniHeader() {
      ctx.fillStyle = C.green; ctx.font = '800 32px ' + FONT; ctx.textAlign = 'left';
      ctx.fillText(String(settings.COMPANY_NAME || '').toUpperCase(), M, y + 30);
      ctx.fillStyle = C.muted; ctx.font = '600 28px ' + FONT; ctx.textAlign = 'right'; ctx.fillText(longDate, W - M, y + 30); ctx.textAlign = 'left';
      y += 52; ctx.fillStyle = C.green; ctx.fillRect(M, y, CW, 4); y += 32;
    }

    // columns
    const col = { time: 0.17, ops: 0.44, duty: 0.29, sign: 0.10 };
    const cx = {}; let acc = M;
    ['time', 'ops', 'duty', 'sign'].forEach(k => { cx[k] = { x: acc, w: Math.round(CW * col[k]) }; acc += cx[k].w; });
    cx.sign.w = M + CW - cx.sign.x;
    const PAD = 20, BANNER = 74, THEAD = 56;

    function measureRow(r0) {
      const s = r0.s; ctx.font = '700 27px ' + FONT;
      // operator chips layout
      const chipH = 50, gap = 10, maxW = cx.ops.w - 2 * PAD; let cxp = 0, cyp = 0; const chips = [];
      r0.names.forEach(n => {
        const w = Math.min(ctx.measureText(n).width + 32, maxW);
        if (cxp + w > maxW && cxp > 0) { cxp = 0; cyp += chipH + gap; }
        chips.push({ n, x: cxp, y: cyp, w }); cxp += w + gap;
      });
      const opsH = cyp + chipH;
      ctx.font = '500 27px ' + FONT;
      const dutyLines = wrap(ctx, r0.task || '', cx.duty.w - 2 * PAD);
      const dutyH = dutyLines.length * 36;
      const timeH = r0.first ? (s.end ? 76 : 40) : 0;
      const h = Math.max(opsH, dutyH, timeH, 52) + 2 * 20;
      return { s, chips, dutyLines, h, first: r0.first, count: r0.names.length };
    }

    function drawBanner(name, meta, contd) {
      ctx.fillStyle = C.green; rr(ctx, M, y, CW, BANNER, 14); ctx.fill();
      ctx.fillRect(M, y + BANNER - 16, CW, 16); // square off the bottom corners
      ctx.fillStyle = '#35b36a'; ctx.beginPath(); ctx.arc(M + 34, y + BANNER / 2, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '800 33px ' + FONT; ctx.textAlign = 'left';
      ctx.fillText(name.toUpperCase() + (contd ? '  (contd.)' : ''), M + 60, y + BANNER / 2 + 12);
      ctx.fillStyle = '#cfe6d6'; ctx.font = '600 25px ' + FONT; ctx.textAlign = 'right';
      ctx.fillText(meta, W - M - 26, y + BANNER / 2 + 9); ctx.textAlign = 'left';
      y += BANNER;
      ctx.fillStyle = C.soft; ctx.fillRect(M, y, CW, THEAD);
      ctx.fillStyle = C.muted; ctx.font = '800 22px ' + FONT;
      ctx.fillText('START / END', cx.time.x + PAD, y + 36);
      ctx.fillText('ASSIGNED OPERATORS', cx.ops.x + PAD, y + 36);
      ctx.fillText('DUTY / TASK', cx.duty.x + PAD, y + 36);
      ctx.textAlign = 'center'; ctx.fillText('SIGN', cx.sign.x + cx.sign.w / 2, y + 36); ctx.textAlign = 'left';
      ctx.fillStyle = C.line; ctx.fillRect(M, y + THEAD - 2, CW, 2);
      y += THEAD;
    }

    function drawRow(r, idx) {
      ctx.fillStyle = idx % 2 ? C.zebra : '#fff'; ctx.fillRect(M, y, CW, r.h);
      // time
      if (r.first) { ctx.fillStyle = C.ink; ctx.font = '800 31px ' + FONT; ctx.fillText(fmt12(r.s.start), cx.time.x + PAD, y + 20 + 31); }
      if (r.first && r.s.end) { ctx.fillStyle = C.muted; ctx.font = '600 25px ' + FONT; ctx.fillText('to ' + fmt12(r.s.end), cx.time.x + PAD, y + 20 + 31 + 38); }
      // operators
      r.chips.forEach(c => {
        const bx = cx.ops.x + PAD + c.x, by = y + 20 + c.y;
        ctx.fillStyle = '#fff'; rr(ctx, bx, by, c.w, 50, 10); ctx.fill();
        ctx.strokeStyle = '#b9c9bd'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = C.ink; ctx.font = '700 27px ' + FONT;
        let label = c.n; while (ctx.measureText(label).width > c.w - 24 && label.length > 3) label = label.slice(0, -2);
        if (label !== c.n) label = label.trim() + '…';
        ctx.fillText(label, bx + 16, by + 34);
      });
      // duty
      ctx.fillStyle = '#2b3b31'; ctx.font = '500 27px ' + FONT;
      r.dutyLines.forEach((ln, i) => ctx.fillText(ln, cx.duty.x + PAD, y + 20 + 28 + i * 36));
      // sign box
      ctx.strokeStyle = '#9db1a3'; ctx.lineWidth = 2.5; rr(ctx, cx.sign.x + cx.sign.w / 2 - 24, y + r.h / 2 - 24, 48, 48, 8); ctx.stroke();
      // row divider
      ctx.fillStyle = '#e3eae5'; ctx.fillRect(M, y + r.h - 2, CW, 2);
      y += r.h;
    }

    newPage();
    lineNames.forEach(name => {
      const lineSlots = staffed.filter(s => s.line === name).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
      const rows = [];
      lineSlots.forEach(s => {
        const groups = []; s.staff.forEach(x => { const t = x.task || s.def || ''; let g = groups.find(q => q.task === t); if (!g) { g = { task: t, names: [] }; groups.push(g); } g.names.push(x.name); });
        groups.forEach((g, i) => rows.push(measureRow({ s: s, task: g.task, names: g.names, first: i === 0 })));
      });
      const total = lineSlots.reduce((n, s) => n + s.staff.length, 0);
      const meta = lineSlots.length + ' slot' + (lineSlots.length > 1 ? 's' : '') + '  •  ' + total + ' operator' + (total > 1 ? 's' : '');
      let i = 0, first = true;
      while (i < rows.length) {
        if (y + BANNER + THEAD + rows[i].h > LIMIT && y > pageTop) newPage();
        const segTop = y;
        drawBanner(name, meta, !first);
        let n = 0;
        while (i < rows.length && (n === 0 || y + rows[i].h <= LIMIT)) { drawRow(rows[i], n); i++; n++; }
        ctx.strokeStyle = C.line; ctx.lineWidth = 3; rr(ctx, M, segTop, CW, y - segTop, 14); ctx.stroke();
        y += 34; first = false;
        // vertical column guides
        ctx.fillStyle = '#e3eae5';
        ['ops', 'duty', 'sign'].forEach(k => ctx.fillRect(cx[k].x, segTop + BANNER, 2, y - 34 - segTop - BANNER));
      }
    });

    // footers
    const gen = new Date(); const stamp = gen.getDate() + ' ' + gen.toLocaleString('en-GB', { month: 'short' }) + ' ' + gen.getFullYear() + ', ' + pad2(gen.getHours()) + ':' + pad2(gen.getMinutes());
    pages.forEach((p, i) => {
      const c = p.getContext('2d'); const fy = H - M - FOOT + 30;
      c.fillStyle = C.line; c.fillRect(M, fy, CW, 3);
      c.fillStyle = C.muted; c.font = '500 25px ' + FONT; c.textAlign = 'left';
      wrap(c, settings.FOOTER_NOTE || '', CW * 0.62).slice(0, 2).forEach((ln, k) => c.fillText(ln, M, fy + 42 + k * 32));
      c.textAlign = 'right'; c.fillText('Page ' + (i + 1) + ' of ' + pages.length, W - M, fy + 42); c.fillText('Generated ' + stamp, W - M, fy + 74);
    });

    const jpegs = [];
    for (const p of pages) {
      const blob = await new Promise(res => p.toBlob(res, 'image/jpeg', 0.92));
      jpegs.push({ bytes: new Uint8Array(await blob.arrayBuffer()), w: W, h: H });
    }
    return new Blob([makePdf(jpegs)], { type: 'application/pdf' });
  }

  function makePdf(jpegs) {
    const enc = new TextEncoder(); const chunks = []; const offs = []; let len = 0;
    const push = d => { const b = typeof d === 'string' ? enc.encode(d) : d; chunks.push(b); len += b.length; };
    const obj = (id, fn) => { offs[id] = len; push(id + ' 0 obj\n'); fn(); push('endobj\n'); };
    const n = jpegs.length;
    push('%PDF-1.4\n');
    obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>\n'));
    obj(2, () => push('<< /Type /Pages /Kids [' + jpegs.map((_, i) => (5 + 3 * i) + ' 0 R').join(' ') + '] /Count ' + n + ' >>\n'));
    jpegs.forEach((j, i) => {
      const im = 3 + 3 * i, ct = 4 + 3 * i, pg = 5 + 3 * i;
      obj(im, () => { push('<< /Type /XObject /Subtype /Image /Width ' + j.w + ' /Height ' + j.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + j.bytes.length + ' >>\nstream\n'); push(j.bytes); push('\nendstream\n'); });
      const content = 'q 595.28 0 0 841.89 0 0 cm /Im' + i + ' Do Q';
      obj(ct, () => push('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream\n'));
      obj(pg, () => push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im' + i + ' ' + im + ' 0 R >> >> /Contents ' + ct + ' 0 R >>\n'));
    });
    const xref = len, total = 3 * n + 3;
    let x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (let id = 1; id < total; id++) x += String(offs[id]).padStart(10, '0') + ' 00000 n \n';
    push(x); push('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    const out = new Uint8Array(len); let p = 0; chunks.forEach(c => { out.set(c, p); p += c.length; });
    return out;
  }

  function toBase64(u8) { let s = ''; const CH = 0x8000; for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH)); return btoa(s); }

  window.RosterPdf = { build, toBase64 };
})();
