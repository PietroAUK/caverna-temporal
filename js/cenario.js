/*
 * CENÁRIO: pinta a caverna, a capa e a arena dos combates, pixel por pixel.
 * O enfeite de cada casa fechada é sorteado pela posição, nunca pelo tipo: a pintura não entrega o que há dentro.
 */
(function (raiz) {
  'use strict';

  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mistura = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const PRETO = [14, 16, 30];
  const BRANCO = [255, 250, 230];

  // rocha: do mais escuro ao mais claro. parede: fundo das câmaras.
  const SETORES = [
    { rocha: ['#4b2d1d', '#80522f', '#a87340', '#c48e52', '#edc383'], parede: ['#2b1b1f', '#3b2625', '#6b442c'], luz: '#ffb252' },
    { rocha: ['#15353a', '#285850', '#3f7a67', '#5a9a7f', '#a5d9a8'], parede: ['#0f252d', '#16353b', '#23605a'], luz: '#8ff5c0' },
    { rocha: ['#24183f', '#43306c', '#543e82', '#7458a8', '#c0a4ee'], parede: ['#191231', '#251a47', '#463180'], luz: '#e0a0ff' }
  ].map((s) => ({ rocha: s.rocha.map(rgb), parede: s.parede.map(rgb), luz: rgb(s.luz) }));

  const CEU = ['#24306b', '#43438c', '#7a4f9a', '#c5647f', '#f0935c', '#ffcf7d'].map(rgb);
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16 - 0.5);
  const trama = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

  // ---------- Ruídos ----------
  function acaso(x, y, s) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function suave(x, y, tam, s) {
    const a = Math.floor(x / tam);
    const b = Math.floor(y / tam);
    let u = x / tam - a;
    let v = y / tam - b;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const cima = acaso(a, b, s) * (1 - u) + acaso(a + 1, b, s) * u;
    const baixo = acaso(a, b + 1, s) * (1 - u) + acaso(a + 1, b + 1, s) * u;
    return cima * (1 - v) + baixo * v;
  }
  // Pedras irregulares: distância até a borda e um número sorteado por pedra.
  function pedra(x, y, tam, s) {
    const a = Math.floor(x / tam);
    const b = Math.floor(y / tam);
    let d1 = 1e9; let d2 = 1e9; let id = 0; let cx = 0; let cy = 0;
    for (let j = b - 1; j <= b + 1; j++) for (let i = a - 1; i <= a + 1; i++) {
      const px = (i + acaso(i, j, s)) * tam;
      const py = (j + acaso(i, j, s + 1)) * tam;
      const d = Math.hypot(x - px, y - py);
      if (d < d1) { d2 = d1; d1 = d; id = acaso(i, j, s + 2); cx = px; cy = py; } else if (d < d2) d2 = d;
    }
    return { borda: d2 - d1, id, alto: x - cx + y - cy };
  }

  // Cada camada tem um material: arenito em faixas, seixos com musgo e cristal lapidado.
  function tomDaRocha(s, x, y) {
    if (s === 0) {
      const v = suave(x, y, 10, 1) * 0.55 + suave(x, y, 4, 2) * 0.45 + Math.sin((y + suave(x, 0, 16, 3) * 9) * 0.75) * 0.17;
      return v < 0.3 ? 1 : v < 0.6 ? 2 : v < 0.8 ? 3 : 4;
    }
    const p = pedra(x, y, s === 1 ? 8 : 10, s * 10);
    if (s === 1) {
      if (p.borda < 1.1) return 0;
      if (p.alto < -3.5) return 3;
      return p.alto > 3 || p.id < 0.25 ? 1 : 2;
    }
    if (p.borda < 0.9) return p.id > 0.7 ? 3 : 2;
    return p.id < 0.62 ? 1 : p.id < 0.94 ? 2 : 3;
  }

  // ---------- Enfeites ("0" a "4" são os tons da rocha) ----------
  const TINTAS = { m: '#8c5a30', M: '#5a371f', c: '#b57a42', y: '#ffd257', g: '#7fe0a8', G: '#3da07a', w: '#f0ffe8', v: '#b67cf0', V: '#7a49bd', l: '#f0d5ff', e: '#7ccf5c', E: '#46934a' };
  for (const k in TINTAS) TINTAS[k] = rgb(TINTAS[k]);
  const ENFEITES = [
    ['.4444../400004./4044404/4040404/4044004/400004./.4444..', '44....44/.444444./.000000./44....44', '..y..../.yy..y./......./y...yy.', '0....../.00..../..0.00./..000../...0.../....0..'],
    ['.eee.../eeEee../.EeeEe./..EEE..', '.4.4.4./4444444/.40004./440.044/.40004./4444444/.4.4.4.', '0....../.0..0../.000.../...00../.....0.', '.33.../3443../3433..'],
    ['...l.../..lv.../.llvv../.lvvV../llvvVV./.vVVV..', 'y..yy../.yy..../......y/..y.yy.', '..l....../.lvV..l../lvvVVlvV./.vVV..V..', '4....../.4..../..44.../....4..']
  ];
  const COGUMELOS = '..ggg..../.gwggg.../gggggwg../.GGGGG.../...w..gg./...w.gwgg/...w..w../...w..w..';
  const CRISTAIS = '...l...../..lvV..../..lvV.l../..lvVlvV./l.lvVlvV./vVlvVlvVl/vVlvVlvVV';

  // ---------- Pintura ----------
  function pinta(cv, W, H, op) {
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    const im = ctx.createImageData(W, H);
    const d = im.data;
    const ar = new Uint8Array(W * H);
    const claridade = new Float32Array(W * H);
    const chamas = [];
    const semente = op.semente || 0;
    const poe = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; };
    const eAr = (x, y) => x >= 0 && y >= 0 && x < W && y < H && ar[y * W + x] === 1;
    const carimba = (texto, x0, y0, s) => texto.split('/').forEach((l, y) => { for (let x = 0; x < l.length; x++) { const t = l[x]; if (t !== '.') poe(x0 + x, y0 + y, t >= '0' && t <= '4' ? SETORES[s].rocha[+t] : TINTAS[t]); } });
    function acende(x0, y0, r) {
      for (let y = Math.max(0, y0 - r); y < Math.min(H, y0 + r); y++) for (let x = Math.max(0, x0 - r); x < Math.min(W, x0 + r); x++) {
        const f = 1 - Math.hypot(x - x0, y - y0) / r;
        if (f > 0) claridade[y * W + x] += f;
      }
    }

    // 1. Escava as câmaras.
    for (const c of op.celas) {
      if (!c.aberta) continue;
      const chaoBase = c.chao || 3;
      for (let x = Math.max(0, c.x0); x < Math.min(W, c.x1); x++) {
        const lado = Math.min(x - c.x0, c.x1 - 1 - x);
        const ponta = Math.pow(acaso(x >> 1, c.y0, 31), 7) * (c.y1 - c.y0) * 0.22;
        const topo = c.y0 + 2 + Math.floor(suave(x, c.y0, 5, 11) * 3 + ponta) + Math.max(0, 4 - lado);
        const chao = c.y1 - chaoBase - (suave(x, c.y1, 6, 12) > 0.6 ? 1 : 0);
        for (let y = Math.max(0, topo); y < Math.min(H, chao); y++) {
          if (!c.esq && x - c.x0 < 1 + Math.floor(suave(c.x0, y, 4, 13) * 3)) continue;
          if (!c.dir && c.x1 - 1 - x < 1 + Math.floor(suave(c.x1, y, 4, 14) * 3)) continue;
          ar[y * W + x] = 1;
        }
      }
      const w = c.x1 - c.x0;
      const h = c.y1 - c.y0;
      c.luz = c.s === 0 ? { x: c.x0 + Math.max(3, Math.round(w * 0.15)), y: c.y0 + Math.round(h * 0.5) } : { x: c.x0 + Math.round(w * 0.17), y: c.y1 - chaoBase - 5 };
      acende(c.luz.x, c.luz.y - 2, Math.round(Math.max(w * 0.8, h * 0.7)));
      if (c.larga) acende(c.x1 - (c.luz.x - c.x0), c.luz.y - 2, Math.round(Math.max(w * 0.45, h * 0.7)));
    }

    // 2. Céu, rocha e paredes.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const horizonte = op.horizonte ? op.horizonte(x) : -1;
      if (y < horizonte) { poe(x, y, ceu(x, y, horizonte, op.larguraCeu || W)); continue; }
      const s = op.setor(x, y);
      const S = SETORES[s];
      if (ar[y * W + x]) {
        const n = suave(x, y, 7, 21) * 0.6 + suave(x, y, 3, 22) * 0.4;
        const f = Math.max(0, Math.min(3, Math.floor((claridade[y * W + x] + trama(x, y) * 0.26) * 4)));
        poe(x, y, mistura(mistura(S.parede[n < 0.5 ? 0 : 1], S.parede[2], f * 0.3), S.luz, f * 0.075));
        continue;
      }
      let t = tomDaRocha(s, x, y);
      if (eAr(x, y - 1)) t = 4;
      else if (eAr(x, y - 2)) t = 3;
      else if (eAr(x, y + 1)) t = 0;
      else if (eAr(x - 1, y) || eAr(x + 1, y)) t = 3;
      let cor = S.rocha[t];
      if (horizonte >= 0 && y < horizonte + 3) cor = y < horizonte + 1 ? TINTAS.e : TINTAS.E;
      poe(x, y, cor);
    }

    // 3. Blocos, enfeites, luzes e escoramentos.
    const pixel = (x, y) => { const i = (y * W + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    for (const c of op.celas) {
      const w = c.x1 - c.x0;
      const h = c.y1 - c.y0;
      const S = SETORES[c.s];
      if (c.solta) { /* sem bordas de casa */ } else {
        for (let x = c.x0; x < c.x1; x++) for (const y of [c.y0, c.y1 - 1]) if (x >= 0 && x < W && y >= 0 && y < H && !eAr(x, y)) poe(x, y, y === c.y0 ? mistura(pixel(x, y), BRANCO, 0.2) : mistura(pixel(x, y), PRETO, 0.6));
        for (let y = c.y0; y < c.y1; y++) for (const x of [c.x0, c.x1 - 1]) if (x >= 0 && x < W && y >= 0 && y < H && !eAr(x, y)) poe(x, y, x === c.x0 ? mistura(pixel(x, y), BRANCO, 0.14) : mistura(pixel(x, y), PRETO, 0.6));
      }
      const sorte = acaso(c.pos || 0, semente, 41);
      if (!c.aberta) {
        const l = ENFEITES[c.s];
        const texto = l[Math.floor(sorte * l.length)];
        if (acaso(c.pos, semente, 42) > 0.25) carimba(texto, c.x0 + Math.round(w * 0.3 + acaso(c.pos, semente, 43) * (w * 0.6 - 9)), c.y0 + Math.round(h * 0.42 + acaso(c.pos, semente, 44) * h * 0.18), c.s);
        continue;
      }
      if (c.s === 0) {
        if (sorte > 0.45 && !c.larga && w > 24) {
          for (const x of [c.x0 + 1, c.x1 - 3]) for (let y = c.y0 + 3; y < c.y1 - 3; y++) { poe(x, y, TINTAS.c); poe(x + 1, y, TINTAS.M); }
          for (let x = c.x0; x < c.x1; x++) { poe(x, c.y0 + 2, TINTAS.c); poe(x, c.y0 + 3, TINTAS.m); poe(x, c.y0 + 4, TINTAS.M); }
        }
        for (const x of c.larga ? [c.luz.x, c.x1 - (c.luz.x - c.x0) - 2] : [c.luz.x]) {
          for (let y = 0; y < 5; y++) { poe(x, c.luz.y + y, TINTAS.c); poe(x + 1, c.luz.y + y, TINTAS.M); }
          chamas.push([x - 2, c.luz.y - 7]);
        }
      } else {
        const planta = c.s === 1 ? COGUMELOS : CRISTAIS;
        const alto = planta.split('/').length;
        carimba(planta, c.x0 + 2, c.y1 - (c.chao || 3) - alto, c.s);
        if (c.larga || sorte > 0.5) carimba(planta, c.x1 - 11, c.y1 - (c.chao || 3) - alto, c.s);
        // Cipós no verde, cristais pendurados na ametista.
        for (let x = c.x0 + 3; x < c.x1 - 3; x++) {
          if (acaso(x, c.y0, 51) < 0.8) continue;
          let y = c.y0 + 2;
          while (y < c.y1 && !eAr(x, y)) y++;
          const n = 1 + Math.floor(acaso(x, c.y0, 52) * h * 0.16);
          for (let k = 0; k < n; k++) poe(x, y + k, c.s === 1 ? (k % 2 ? TINTAS.E : TINTAS.e) : (k === n - 1 ? TINTAS.l : TINTAS.v));
        }
      }
    }
    for (const b of op.escadas || []) {
      for (let y = b.y0; y < b.y1; y++) for (let x = b.x - 1; x < b.x + 9; x++) poe(x, y, mistura(PRETO, SETORES[1].parede[1], 0.3));
      for (let y = b.y0 - 2; y < b.y1 + 2; y++) {
        for (const x of [b.x, b.x + 6]) { poe(x, y, TINTAS.c); poe(x + 1, y, TINTAS.M); }
        if ((y - b.y0 + 30) % 3 === 0) for (let x = b.x + 2; x < b.x + 6; x++) poe(x, y, TINTAS.c);
      }
    }
    if (op.portal) portal(op.portal, poe);
    ctx.putImageData(im, 0, 0);
    return chamas;
  }

  function ceu(x, y, horizonte, larg) {
    const t = Math.max(0, Math.min(4.99, (y / horizonte) * 5 + trama(x, y)));
    let cor = CEU[Math.round(t)];
    if (y < horizonte * 0.5 && acaso(x, y, 61) > 0.992) cor = BRANCO;
    const r = Math.max(4, Math.min(horizonte * 0.16, larg * 0.1));
    const dist = Math.hypot(x - larg * 0.76, y - horizonte * 0.56);
    if (dist < r) cor = dist < r * 0.72 ? [255, 243, 196] : [255, 222, 140];
    const nuvem = suave(x, y * 3.2, 15, 62);
    if (y > horizonte * 0.2 && y < horizonte * 0.66 && nuvem > 0.74) cor = mistura(cor, BRANCO, nuvem > 0.8 ? 0.5 : 0.28);
    if (y > horizonte * (0.92 - suave(x, 0, 19, 63) * 0.34)) cor = [104, 72, 128];
    if (y > horizonte * (1 - suave(x, 0, 11, 64) * 0.26)) cor = [66, 54, 104];
    if (y > horizonte - 1 - Math.pow(acaso(x, 0, 65), 5) * 3) cor = TINTAS.e;
    return cor;
  }

  // O fim do tabuleiro é um redemoinho de tempo dentro de um arco de pedra.
  function portal(c, poe) {
    const cx = (c.x0 + c.x1 - 1) / 2;
    const cy = c.y0 + (c.y1 - c.y0) * (c.y1 - c.y0 > c.x1 - c.x0 ? 0.42 : 0.5);
    const rx = Math.min((c.x1 - c.x0) * 0.42, (c.y1 - c.y0) * 0.44);
    const ry = Math.min((c.y1 - c.y0) * 0.44, rx * 1.5);
    const cores = ['#5b2fa0', '#8a4fd8', '#c98bff', '#ffd98a', '#fff6d8'].map(rgb);
    for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) {
      const u = (x - cx) / rx;
      const v = (y - cy) / ry;
      const r = Math.hypot(u, v);
      if (r > 1.02) continue;
      if (r > 0.8) { const ang = Math.floor((Math.atan2(v, u) / Math.PI + 1) * 7); poe(x, y, SETORES[2].rocha[v < -0.2 ? 4 : ang % 2 ? 2 : 3]); continue; }
      if (r > 0.72) { poe(x, y, PRETO); continue; }
      const giro = Math.sin(Math.atan2(v, u) * 3 + r * 9);
      poe(x, y, cores[Math.max(0, Math.min(4, Math.floor((1 - r) * 4 + giro * 0.8 + trama(x, y) * 0.8)))]);
    }
  }

  // ---------- Encaixe na página ----------
  const lePixel = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--p')) || 2;
  let folha = null;
  function folhaDaChama() {
    if (folha) return folha;
    const quadros = ['..o../..o../.oyo./.oyo./oywyo/oywyo/.oyo.', '...o./.o.../.oyo./oyyo./oywyo/oywyo/.oyo.', '.o.../...o./.oyo./.oyyo/oywyo/oywyo/.oyo.'];
    const cor = { o: '#f0782e', y: '#ffc94d', w: '#fff6d0' };
    const cv = document.createElement('canvas');
    cv.width = 15;
    cv.height = 7;
    const x = cv.getContext('2d');
    quadros.forEach((q, i) => q.split('/').forEach((l, b) => l.split('').forEach((t, a) => { if (cor[t]) { x.fillStyle = cor[t]; x.fillRect(i * 5 + a, b, 1, 1); } })));
    folha = `url(${cv.toDataURL()})`;
    return folha;
  }

  // Cada lugar guarda a última pintura: só repinta quando algo muda.
  const guardados = {};
  function poeFundo(lugar, alvo, chave, p, W, H, op) {
    const g = guardados[lugar] || (guardados[lugar] = { no: document.createElement('div'), chave: '' });
    if (g.chave !== chave) {
      g.chave = chave;
      const cv = document.createElement('canvas');
      const chamas = pinta(cv, W, H, op());
      cv.style.width = W * p + 'px';
      cv.style.height = H * p + 'px';
      g.no.className = 'cenario';
      g.no.setAttribute('aria-hidden', 'true');
      g.no.replaceChildren(cv, ...chamas.map(([x, y], i) => {
        const f = document.createElement('i');
        f.className = 'chama';
        f.style.cssText = `left:${x * p}px;top:${y * p}px;width:${5 * p}px;height:${7 * p}px;background-image:${folhaDaChama()};background-size:${15 * p}px ${7 * p}px;--anda:${-15 * p}px;animation-delay:-${(i * 0.17) % 0.6}s`;
        return f;
      }));
    }
    alvo.prepend(g.no);
  }

  function caverna(secao, casas, semente) {
    const p = lePixel();
    const r = secao.getBoundingClientRect();
    const mede = (el) => {
      const q = el.getBoundingClientRect();
      const x = (n) => Math.round((n - r.left - secao.clientLeft) / p);
      const y = (n) => Math.round((n - r.top - secao.clientTop) / p);
      return { x0: x(q.left), x1: x(q.right), y0: y(q.top), y1: y(q.bottom) };
    };
    const W = Math.ceil(secao.clientWidth / p);
    const H = Math.ceil(secao.clientHeight / p);
    if (W < 10 || H < 10) return;
    const chave = [W, H, p, semente, casas.map((c) => +c.revelada).join('')].join();
    poeFundo('caverna', secao, chave, p, W, H, () => {
      const celas = [...secao.querySelectorAll('.casa')].map((el, i) => Object.assign(mede(el), { s: casas[i].setor - 1, aberta: casas[i].revelada, pos: i + 1 }));
      const escadas = [];
      celas.forEach((c, i) => {
        const prox = celas[i + 1];
        if (!prox) return;
        if (Math.abs(prox.y0 - c.y0) < 3) {
          if (c.aberta && prox.aberta) { if (prox.x0 > c.x0) { c.dir = true; prox.esq = true; } else { c.esq = true; prox.dir = true; } }
        } else escadas.push({ x: c.x0 > W / 2 ? c.x1 - 12 : c.x0 + Math.round((c.x1 - c.x0) * 0.5), y0: c.y1 - 5, y1: prox.y0 + 7 });
      });
      const entrada = mede(secao.querySelector('.entrada'));
      const final = mede(secao.querySelector('.final'));
      const linhas = celas.map((c) => [c.y1, c.s]);
      return {
        celas, escadas, semente, portal: final, larguraCeu: entrada.x1,
        horizonte: (x) => (x < entrada.x1 && entrada.y0 < 3 ? Math.round(entrada.y0 + (entrada.y1 - entrada.y0) * 0.78) : -1),
        setor: (x, y) => { if (x >= final.x0 && x < final.x1 && y >= final.y0) return 2; if (x < entrada.x1 && y < entrada.y1) return 0; for (const [y1, s] of linhas) if (y < y1) return s; return 2; }
      };
    });
  }

  function capa(el) {
    const p = innerWidth >= 1000 ? 4 : 3;
    const r = el.getBoundingClientRect();
    const W = Math.ceil(r.width / p);
    const H = Math.ceil(r.height / p);
    if (W < 10 || H < 10) return;
    const t = el.querySelector('h1').getBoundingClientRect();
    const f = el.querySelector('.desfile').getBoundingClientRect();
    const y = (n) => Math.round((n - r.top) / p);
    const x = (n) => Math.round((n - r.left) / p);
    poeFundo('capa', el, [W, H, p, y(f.top)].join(), p, W, H, () => {
      const chao = y((t.bottom + f.top) / 2);
      const sala = { x0: Math.max(2, x(f.left) - 14), x1: Math.min(W - 2, x(f.right) + 14), y0: y(f.top) - 5, y1: y(f.bottom) + 4, s: 0, aberta: true, larga: true, solta: true, pos: 3, chao: 4 };
      const fundo = sala.y1 + 5;
      const passo = Math.max(6, (H - fundo) / 2);
      return { celas: [sala], horizonte: () => chao, setor: (a, b) => { const n = b + suave(a, 0, 13, 71) * 6 - 3; return n < fundo ? 0 : n < fundo + passo ? 1 : 2; } };
    });
  }

  function arena(el, setor) {
    const p = Math.max(2, lePixel());
    const W = Math.ceil(el.clientWidth / p);
    const H = Math.ceil(el.clientHeight / p);
    if (W < 10 || H < 10) return;
    const g = Math.max(2, Math.min(10, Math.floor(Math.min(el.clientHeight * 0.44 / 18, el.clientWidth / 60))));
    el.style.setProperty('--g', g + 'px');
    el.style.setProperty('--gm', g + (g > 3 ? 2 : 1) + 'px');
    const chao = Math.max(5, Math.round(H * 0.2));
    el.style.setProperty('--chao-arena', chao * p + 'px');
    poeFundo('arena', el, [W, H, p, setor].join(), p, W, H, () => ({
      celas: [{ x0: 0, y0: 0, x1: W, y1: H, s: setor, aberta: true, larga: true, solta: true, esq: true, dir: true, pos: 5, chao }], setor: () => setor
    }));
  }

  raiz.Cenario = { caverna, capa, arena };
})(typeof globalThis !== 'undefined' ? globalThis : this);
