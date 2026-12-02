/* PDF builder (v3). Draws each A4 page on a canvas at 200 dpi-ish, then wraps the JPEG pages in a small PDF.
 * Layout: Line & time | Operator | Tasks. No signature column. Note at the bottom. Planner name shown.
 * Nothing is uploaded anywhere: the PDF is returned as a Blob and shared or downloaded on the device.
 * Exposes window.RosterPdf.build(data) -> Promise<Blob>. */
(function () {
  'use strict';
  const W = 1654, H = 2339, M = 70, FOOT = 170;
  const GREEN = '#14532d', TINT = '#e8f3ea', ZEBRA = '#f7faf7', RULE = '#c9d6cc', INK = '#1b2a1f', MUTE = '#5b6b5f', WARN = '#fff4e0', HEAD = '#eef3ee';
  const X1 = M, W1 = 400, X2 = M + 400, W2 = 500, X3 = X2 + W2, W3 = W - M - X3;
  const LH = 40;

  const pad2 = n => (n < 10 ? '0' : '') + n;
  function toMin(t) { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function fmt12(t) {
    const m = toMin(t); if (m == null) return t || '';
    let h = Math.floor(m / 60); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
    return h + ':' + pad2(m % 60) + ' ' + ap;
  }
  function fmtDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return s || '';
    return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
  function loadImg(src) { return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }

  function wrap(ctx, text, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean), out = []; let cur = '';
    words.forEach(w => {
      const t = cur ? cur + ' ' + w : w;
      if (cur && ctx.measureText(t).width > maxW) { out.push(cur); cur = w; } else cur = t;
    });
    if (cur) out.push(cur);
    return out.length ? out : [''];
  }

  async function build(d) {
    const logo = await loadImg('assets/kisaan-logo.jpg');
    const s = d.settings || {};
    const off = d.off || [];
    const pages = [];
    let cv, ctx, y;
    const bottom = () => H - M - FOOT;

    function font(f, color) { ctx.font = f; ctx.fillStyle = color || INK; }
    function tableHead() {
      font('bold 30px Arial', GREEN);
      ctx.fillText('Operator', X1 + 22, y + 14);
      ctx.fillText('Tasks', X3 + 18, y + 14);
      ctx.fillStyle = RULE; ctx.fillRect(M, y + 48, W - 2 * M, 2);
      y += 56;
    }
    function newPage(contd) {
      cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      ctx = cv.getContext('2d'); ctx.textBaseline = 'top';
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
      pages.push(cv); y = M;
      if (contd) {
        font('bold 36px Arial', GREEN);
        ctx.fillText((s.COMPANY_NAME || 'Daily Staff Roster Plan') + ' · ' + fmtDate(d.date) + ' (continued)', M, y);
        y += 70;
        tableHead();
      }
    }
    function need(h) { if (y + h > bottom()) newPage(true); }

    function header() {
      let x = M;
      if (logo) {
        const sc = Math.min(130 / logo.naturalWidth, 130 / logo.naturalHeight);
        const lw = logo.naturalWidth * sc, lh = logo.naturalHeight * sc;
        ctx.drawImage(logo, M + (130 - lw) / 2, M + (130 - lh) / 2, lw, lh); x = M + 130 + 30;
      }
      /* The company name shrinks, if needed, so it never runs into the date on the right. */
      const companyTxt = s.COMPANY_NAME || 'Daily Staff Roster Plan', dateTxt = fmtDate(d.date);
      font('bold 36px Arial', GREEN); const dateW = ctx.measureText(dateTxt).width;
      const avail = W - M - x - dateW - 40;
      for (let size = 60; size >= 40; size -= 4) { font('bold ' + size + 'px Arial', GREEN); if (ctx.measureText(companyTxt).width <= avail || size === 40) break; }
      ctx.fillText(companyTxt, x, M + 4);
      font('32px Arial', MUTE); ctx.fillText(s.SUB_TITLE || '', x, M + 74);
      font('bold 40px Arial', INK); ctx.fillText(d.title || 'Roster', x, M + 118);
      ctx.textAlign = 'right'; font('bold 36px Arial', GREEN); ctx.fillText(dateTxt, W - M, M + 8); ctx.textAlign = 'left';
      font('30px Arial', MUTE); ctx.fillText('Planned by ' + (d.plannedBy || '—'), M, M + 200);
      ctx.fillStyle = RULE; ctx.fillRect(M, M + 246, W - 2 * M, 3);
      y = M + 270;
    }

    function staffLines(st) {
      font('bold 34px Arial'); const nl = wrap(ctx, st.name, W2 - 36);
      font('32px Arial'); const tl = wrap(ctx, st.tasks && st.tasks.length ? st.tasks.join(' • ') : '—', W3 - 36);
      return { nl: nl, tl: tl, h: Math.max(nl.length, tl.length) * LH + 26, empty: !!st.empty };
    }

    /* One full-width band per production line; its time slots sit under the band, people under each slot. */
    function lineBlock(line, shifts) {
      need(64 + 50 + 60);
      ctx.fillStyle = GREEN; ctx.fillRect(M, y, W - 2 * M, 64);
      font('bold 36px Arial', '#ffffff'); ctx.fillText(line, M + 22, y + 14);
      const people = shifts.reduce((a, s) => a + s.staff.length, 0);
      ctx.textAlign = 'right'; font('28px Arial', '#e8f3ea');
      ctx.fillText(shifts.length + (shifts.length > 1 ? ' time slots' : ' time slot') + ' · ' + people + (people === 1 ? ' person' : ' people'), W - M - 22, y + 18);
      ctx.textAlign = 'left';
      y += 64;
      const lt = (shifts[0].tasks || []).map(t => String(t || '').trim()).filter(Boolean);
      if (lt.length) {
        font('italic 28px Arial', MUTE); const tl = wrap(ctx, 'Shift tasks: ' + lt.join(' • '), W - 2 * M - 44);
        const h = tl.length * 36 + 20; need(h);
        ctx.fillStyle = TINT; ctx.fillRect(M, y, W - 2 * M, h);
        let ty = y + 10; tl.forEach(l => { ctx.fillText(l, M + 22, ty); ty += 36; });
        y += h;
      }
      shifts.forEach(sh => {
        const time = fmt12(sh.start) + ' – ' + (sh.end ? fmt12(sh.end) : 'open');
        need(50 + 60);
        ctx.fillStyle = '#d6eadb'; ctx.fillRect(M, y, W - 2 * M, 50);
        font('bold 30px Arial', GREEN); ctx.fillText(time, M + 22, y + 10);
        y += 50;
        sh.staff.forEach((st, i) => {
          font('bold 34px Arial'); const nl = wrap(ctx, st.name, W1 + W2 - 60);
          font('32px Arial'); const tl = wrap(ctx, st.tasks && st.tasks.length ? st.tasks.join(' • ') : '—', W3 - 36);
          const rh = Math.max(nl.length, tl.length) * LH + 26;
          need(rh);
          ctx.fillStyle = i % 2 ? ZEBRA : '#ffffff'; ctx.fillRect(M, y, W - 2 * M, rh);
          font('bold 34px Arial', INK); let ny = y + 13; nl.forEach(l => { ctx.fillText(l, M + 22, ny); ny += LH; });
          font('32px Arial', INK); let ty = y + 13; tl.forEach(l => { ctx.fillText(l, X3 + 18, ty); ty += LH; });
          ctx.fillStyle = RULE; ctx.fillRect(M, y + rh - 2, W - 2 * M, 2);
          y += rh;
        });
        y += 12;
      });
      y += 18;
    }

    newPage(false); header(); tableHead();
    const groups = [], seen = {};
    (d.shifts || []).filter(s => s.staff && s.staff.length).forEach(s => {
      if (!seen[s.line]) { seen[s.line] = []; groups.push({ line: s.line, shifts: seen[s.line] }); }
      seen[s.line].push(s);
    });
    groups.forEach(g => lineBlock(g.line, g.shifts));

    if (off.length) {
      need(70 + 44);
      y += 20;
      font('bold 34px Arial', GREEN); ctx.fillText('Not on duty today', M, y); y += 52;
      off.forEach(o => {
        need(44);
        font('32px Arial', INK);
        ctx.fillText(o.name + (o.reason ? ' — ' + o.reason : ''), M + 18, y); y += 44;
      });
    }

    if (d.note) {
      font('32px Arial', INK); const nl = wrap(ctx, d.note, W - 2 * M - 60);
      const bh = 80 + nl.length * 44;
      need(bh + 20);
      y += 20;
      ctx.fillStyle = WARN; ctx.fillRect(M, y, W - 2 * M, bh);
      font('bold 32px Arial', GREEN); ctx.fillText('Note for staff', M + 30, y + 24);
      font('32px Arial', INK);
      let ny = y + 72; nl.forEach(l => { ctx.fillText(l, M + 30, ny); ny += 44; });
      y += bh;
    }

    const footLines = (() => { const c = document.createElement('canvas').getContext('2d'); c.font = '26px Arial'; return wrap(c, s.FOOTER_NOTE || '', W - 2 * M - 300); })();
    const n = pages.length, jpegs = [];
    for (let i = 0; i < n; i++) {
      const c = pages[i].getContext('2d');
      c.fillStyle = RULE; c.fillRect(M, H - M - FOOT + 20, W - 2 * M, 2);
      c.textBaseline = 'top'; c.font = '26px Arial'; c.fillStyle = MUTE; c.textAlign = 'left';
      let fy = H - M - FOOT + 40; footLines.slice(0, 2).forEach(l => { c.fillText(l, M, fy); fy += 34; });
      c.textAlign = 'right'; c.fillText('Page ' + (i + 1) + ' of ' + n, W - M, H - M - FOOT + 40); c.textAlign = 'left';
      const blob = await new Promise(r => pages[i].toBlob(r, 'image/jpeg', 0.88));
      jpegs.push(new Uint8Array(await blob.arrayBuffer()));
    }
    return makePdf(jpegs);
  }

  /* Minimal PDF container: one A4 page per JPEG image. */
  function makePdf(jpegs) {
    const enc = new TextEncoder(), chunks = [], off = [];
    let len = 0;
    const put = b => { const u = typeof b === 'string' ? enc.encode(b) : b; chunks.push(u); len += u.length; };
    const n = jpegs.length, total = 2 + n * 3;
    put('%PDF-1.4\n%âãÏÓ\n');
    off[1] = len; put('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    const kids = []; for (let i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
    off[2] = len; put('2 0 obj\n<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>\nendobj\n');
    jpegs.forEach((jpg, i) => {
      const p = 3 + i * 3, c = p + 1, im = p + 2;
      const content = 'q 595.28 0 0 841.89 0 0 cm /Im1 Do Q';
      off[p] = len; put(p + ' 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im1 ' + im + ' 0 R >> >> /Contents ' + c + ' 0 R >>\nendobj\n');
      off[c] = len; put(c + ' 0 obj\n<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream\nendobj\n');
      off[im] = len; put(im + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + W + ' /Height ' + H + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n');
      put(jpg); put('\nendstream\nendobj\n');
    });
    const xref = len;
    let x = 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
    for (let i = 1; i <= total; i++) x += String(off[i]).padStart(10, '0') + ' 00000 n \n';
    x += 'trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    put(x);
    return new Blob(chunks, { type: 'application/pdf' });
  }

  window.RosterPdf = { build: build };
})();
