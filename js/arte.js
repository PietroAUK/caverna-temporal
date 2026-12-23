/*
 * ARTE: toda a pixel art do jogo, desenhada em texto. Cada letra é um pixel e "/" separa as linhas.
 * Desenhos com linhas de até 6 letras são só a metade esquerda: a direita é espelhada.
 * Para trocar um desenho, mude o texto. Cartas e monstros novos sem desenho usam um genérico.
 */
(function (raiz) {
  'use strict';

  const CORES = {
    k: '#1b1d2b', w: '#f4f0e4', r: '#d8483e', o: '#e98a3a', y: '#ffd257', g: '#6fbf62', G: '#35704a',
    b: '#5a9ee0', B: '#38609c', v: '#a47bd6', V: '#5f4191', m: '#a86c3c', M: '#6b4326', a: '#b3bec9',
    A: '#6d7a8c', s: '#f0b98d', p: '#f08fa8', t: '#66d0c3', e: '#e4d9b8', f: '#b9ab84'
  };

  // Exploradores, 12 x 16. "c" é a cor do jogador, "d" a sombra dela e "h" o cabelo.
  const exploradores = {
    jovem: '............/............/....cccc..../...ccycc..../...dddddddd./...hsssss.../...hskssk.../...ssssss.../....ssss..../...cccccc.../..sdccccds../..sdccccds../...dddddd.../...BBBBBB.../...BB..BB.../...MM..MM...',
    adulto: '............/....cccc..../...ccycc..../..dddddddd../...hsssss.../...hskssk.../...hsssss.../...hhhhhh.../....hhhh..../..cccccccc../.sdccccccds./.sdccccccds./...dddddd.../...BBBBBB.../...BB..BB.../...MM..MM...',
    maduro: '............/....cccc..../...ccycc..../..dddddddd../...asssss.../...askssk.../...ssssss.../...saaaas.../....ssss..../..cccccccc../.sdccccccds./.sdccccccds./..dddddddd../...BBBBBB.../...BB..BB.../...MM..MM...',
    idoso: '............/............/............/....cccc..../...ccycc..../..dddddddd../...wssssw.../...wskssk.../...wwwwww.../....wwww.m../..ccwwwwccm./..cccwwccsm./..dddddd..m./...BBBBBB.m./...BB..BB.m./...MM..MM.m.',
    mumia: '............/....eeee..../...eeffee.../...ffeeee.../...eyeeye.../...eeffee.../...ffeeee.../....cccc..../..eccffcce../..feceeeef../..e.ffee.e../..f.eeff.f../....eeee..../...ffeeff.../...ee..ff.../...ff..ee...'
  };

  const desenhos = {
    // Casas
    armadilha: '....../....../w..w.w/aa.aaa/.aaaaa/.A..../A....r/A...rr/.A.A.A/.aaaaa/aaaaaa/......',
    tesouro: '....../....../..mmmm/.mmmmm/.mMMMM/.yyyyy/.mmmyy/.mmmyk/.mmmyy/.mmmmm/.MMMMM/......',
    tempo: '.mmmmm/.mmmmm/..wwww/..wyyy/...wyy/....wy/....wy/...wwy/..wwyy/..wyyy/.mmmmm/.mmmmm',
    evento: '....../.wwwww/.wwwww/.wrrww/.wrrww/.wwwww/.wwwwr/.wwwwr/.wrrww/.wrrww/.wwwww/......',
    duelo: 'w...../ww..../.ww.../..ww../...ww./....ww/.....w/y...ww/.yy.w./..yy../.myy../m..y..',
    encontro: '....../.....r/....rr/....ro/...rro/...roo/...roy/...ryy/....yy/.mMmmm/MmmMmM/......',
    escada: 'eM.../eeeee/eMMMM/eM.../eeeee/eMMMM/eM.../eeeee/eMMMM/eM.../eeeee/eMMMM',

    // Monstros
    morcego: '....../v...../vv...V/vvV.vv/vvvVvv/vvvvvv/.vvvyv/..v.vv/....vw/.....v/....../......',
    gosma: '....../....../....gg/..gggg/.ggwwg/.ggwkg/gggggg/gggggk/ggggkk/gggggg/GGgggG/.G.GGG',
    sindico: '....aa/...ass/...sss/...sks/...sss/...skk/..wwwr/.wwwwr/.swwwr/.s.www/...AAA/...AA.',
    aranha: 'm..mm./m.m..M/.m.MMM/m.MMMM/.mMrMM/..MMMM/.mMMMM/m.MMww/m..MMM/..m.MM/.m..../.m....',
    esqueleto: '..wwww/.wwwww/.wkkww/.wkkww/.wwwwk/..wwww/...wkw/....ww/..wwww/.w..ww/.w.www/...w..',
    cobrador: '...BBB/...BBB/.BBBBB/...sss/...sks/...sss/..BBBw/.BBBBr/.BBBBr/.s.BBB/...BBB/...BB.',
    troll: '...GGG/..gggg/.Ggykg/..gggg/...gkk/..gwgg/.ggggg/gggmmm/gg.mmm/gg.mmm/...ggg/..ggg.',
    gemeas: '....../.ttt../ttttt./tktkt./ttttt./ttktt./ttttt./ttttt./ttttt./ttttt./t.t.t./......',
    relojoeiro: '...yyy/..ywww/.ywwwk/ywwwwk/ywkwwk/ywwwwk/ywwwww/ywwwkk/.ywwww/..ywww/...yyy/..mm..',
    minotauro: 'w...../w..mmm/wwmmmm/..mmmm/..mrmm/..mmmm/...mpp/...pkp/..mmpp/.mmmmm/mmmmmm/mm.mmm',
    dragao: 'r....y/rr..rr/.rrrrr/r.ryrr/rrrrrr/rrrrrk/rr.rrr/r..ryy/..rryy/..rryy/.rr.rr/.r..rr',
    hidra: '....GG/.GG.gg/.gg.yg/ygg.gg/ggg.gk/.gg.gg/..g.gg/..gggg/..gggg/.ggggG/.gggGG/gggggg',

    // Cartas
    frigideira: '..aaaa..../.aAAAAa.../aAAAAAAa../aAAAAAAa../aAAAAAAa../aAAAAAAa../.aAAAAa.../..aaaam.../.......mm./........mm',
    lanterna: '......yyy./.....aayyy/....aaa.yy/...AAaa.../..AAA...../.AAA....../AAA......./AA......../........../..........',
    capacete: '...../...oy/..ooy/.oooy/.oooy/ooooo/yyyyy/...../...../.....',
    guardachuva: '....r/..rrr/.rrrr/rrprr/r.r.r/....A/....A/....A/....A/...AA',
    chinelo: '...bbb..../..bbbbb.../..bwbwb.../..wbbbw.../..bbbbb.../..bbbbb.../...bbb..../...bbb..../...bbb..../....b.....',
    picareta: '.AAAAA..../AA...AAm../.......mA./......mmAA/.....mm..A/....mm...A/...mm...../..mm....../.mm......./mm........',
    espada: '.......AAA/......Aba./.....Aba../....Aba.../y..Aba..../yyAba...../.yya....../.myy....../mm..y...../m.........',
    grito: '...../.rrrr/rkkkk/rkwww/rkkkk/rkkrr/rkrrr/.rrrr/...../.....',
    cafe: '...A.A..../..A.A...../...A.A..../rrrrrrrr../rMMMMMMrrr/rrrrrrrr.r/rrrrrrrrrr/rrrrrrrr../.rrrrrr.../..........',
    panico: '..yyy/.yyyy/yywwy/ywkwy/yywwy/yyyyy/yyykk/.yykk/..yyk/.....',
    maoleve: '...s.s..../.s.s.s.s../.s.s.s.s../.sssssss../.sssssss.s/.ssssssss./.sssssss../..sssss.../..rrrrr.../..rrrrr...',
    caimbra: '....ooo.../...ooo..../..ooo...../.oooooo.../....ooo.../...ooo..../..ooo...../..oo....../.oo......./.o........',
    alongamento: '...../...../.A.../AA.../AAaaa/AAaaa/AA.../.A.../...../.....',
    licenca: '........../..B......./.BBBBBBBB./BBBBBBBBBB/.BBBBBBBB./..B....o../.oooooooo./oooooooooo/.oooooooo./.......o..',
    achados: '...../.mmmm/mmmmy/mMMMy/mmmmm/mmmrr/mmmrr/mmmmm/MMMMM/.....',
    creme: '...../..ppp/..ppp/.bbbb/bbbbb/bbwww/bbwww/bbbbb/.bbbb/.....',
    fonte: '....b/...bb/..b.b/.b..b/.b..A/....A/.AAAA/AAbbb/.AAAA/..AAA',
    boletos: '..AAA/.Awww/.AwAA/.Awww/.AwAA/.Awww/.Awrr/.Awrr/.Awww/..AAA',
    fila: '...../ooooo/ooooo/.owww/oowoo/oowww/.owoo/oowww/ooooo/ooooo',
    virada: '..vvv/.vVVV/vVvvv/vVvVV/vVvVw/vVvVV/vVvvv/.vVVV/..vvv/.....',
    generico: '...../..AAA/..AaA/....A/...AA/...A./...../...A./...../.....'
  };

  const letras = {
    C: '.###./#...#/#..../#..../#..../#...#/.###.', A: '.###./#...#/#...#/#####/#...#/#...#/#...#',
    V: '#...#/#...#/#...#/#...#/#...#/.#.#./..#..', E: '#####/#..../#..../####./#..../#..../#####',
    R: '####./#...#/#...#/####./#.#../#..#./#...#', N: '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#',
    T: '#####/..#../..#../..#../..#../..#../..#..', M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
    P: '####./#...#/#...#/####./#..../#..../#....', O: '.###./#...#/#...#/#...#/#...#/#...#/.###.',
    L: '#..../#..../#..../#..../#..../#..../#####', D: '####./#...#/#...#/#...#/#...#/#...#/####.',
    F: '#####/#..../#..../####./#..../#..../#....', I: '###/.#./.#./.#./.#./.#./###', U: '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
    '!': '##/##/##/##/../../##', ' ': '.../.../.../.../.../.../...'
  };
  const digitos = ['###/#.#/#.#/#.#/###', '.#./##./.#./.#./###', '###/..#/###/#../###', '###/..#/###/..#/###', '#.#/#.#/###/..#/..#',
    '###/#../###/..#/###', '###/#../###/#.#/###', '###/..#/..#/.#./.#.', '###/#.#/###/#.#/###', '###/#.#/###/..#/###'];
  digitos['+'] = '.../.#./###/.#./...';

  const cache = {};
  function imagem(chave, larg, alt, pinta) {
    if (!cache[chave]) {
      const c = document.createElement('canvas');
      c.width = larg;
      c.height = alt;
      const x = c.getContext('2d');
      pinta((cor, a, b, w = 1, h = 1) => { if (!cor) return x.clearRect(a, b, w, h); x.fillStyle = cor; x.fillRect(a, b, w, h); });
      cache[chave] = c.toDataURL();
    }
    return cache[chave];
  }

  const CONTORNO = '#12131f';
  // f positivo clareia, negativo escurece.
  const tom = (cor, f) => '#' + [1, 3, 5].map((i) => { const n = parseInt(cor.slice(i, i + 2), 16); return Math.round(f > 0 ? n + (255 - n) * f : n * (1 + f)).toString(16).padStart(2, '0'); }).join('');

  // O volume vem sozinho: luz de cima e da esquerda, sombra embaixo e à direita, contorno em volta.
  // Por isso todo desenho sai 2 pixels maior que o texto.
  function deTexto(chave, texto, cores) {
    let linhas = texto.split('/');
    if (linhas[0].length <= 6) linhas = linhas.map((l) => l + l.split('').reverse().join(''));
    const larg = linhas[0].length;
    const alt = linhas.length;
    const em = (x, y) => (y >= 0 && y < alt && cores[linhas[y][x]]) || null;
    return imagem(chave, larg + 2, alt + 2, (px) => {
      for (let y = -1; y <= alt; y++) for (let x = -1; x <= larg; x++) {
        let cor = em(x, y);
        if (cor) {
          if (linhas[y][x] !== 'k') {
            if (!em(x, y - 1)) cor = tom(cor, 0.3);
            else if (!em(x, y + 1)) cor = tom(cor, -0.3);
            else if (!em(x + 1, y)) cor = tom(cor, -0.2);
            else if (!em(x - 1, y)) cor = tom(cor, 0.14);
          }
          px(cor, x + 1, y + 1);
        } else if (em(x - 1, y) || em(x + 1, y) || em(x, y - 1) || em(x, y + 1)) px(CONTORNO, x + 1, y + 1);
      }
    });
  }

  const CABELOS = ['#5a3420', '#2f2a35', '#b8632b', '#d9a441', '#7a4a2a', '#3b2a4d'];

  function explorador(fase, cor, id) {
    return deTexto(`exp:${fase}:${cor}:${id}`, exploradores[fase], Object.assign({}, CORES, { c: cor, d: tom(cor, -0.32), h: CABELOS[(id || 0) % CABELOS.length] }));
  }
  const desenho = (nome, reserva) => {
    const n = desenhos[nome] ? nome : reserva || 'generico';
    return deTexto('d:' + n, desenhos[n], CORES);
  };

  function numero(n, cor) {
    const t = String(n);
    return imagem(`n:${t}:${cor}`, t.length * 4 - 1, 5, (px) => {
      t.split('').forEach((d, i) => (digitos[d] || '.../.../###/.../...').split('/').forEach((l, y) => l.split('').forEach((ch, x) => { if (ch === '#') px(cor, i * 4 + x, y); })));
    });
  }

  // Letreiros em relevo, com contorno. O título é cortado pelas camadas da caverna.
  const LETREIROS = {
    camadas: ['#fff0c0', '#ffd36e', '#f0ae52', '#a4e8c4', '#6cc4a0', '#d6bcfa', '#a985e6'],
    ouro: ['#fff6d0', '#ffe28a', '#ffd257', '#ffc53c', '#f5a92e', '#e8912a', '#cf7424'],
    sangue: ['#ffd9cc', '#ff9c85', '#f2705c', '#e2544a', '#c93f40', '#a93238', '#8c2830'],
    prata: ['#ffffff', '#eaf0f7', '#ccd8e6', '#b3c2d6', '#99abc4', '#8094b0', '#6a7d9b']
  };
  function titulo(texto, estilo) {
    const cores = LETREIROS[estilo || 'camadas'];
    let larg = 0;
    const partes = texto.split('').map((ch) => { const l = (letras[ch] || letras[' ']).split('/'); const x = larg; larg += l[0].length * 2 + 2; return [l, x]; });
    return imagem(`t:${texto}:${estilo}`, larg, 18, (px) => {
      const cada = (f) => { for (const [l, x0] of partes) l.forEach((linha, y) => linha.split('').forEach((ch, x) => { if (ch === '#') f(x0 + x * 2 + 1, y * 2 + 1, y); })); };
      cada((x, y) => px(CONTORNO, x - 1, y - 1, 4, 6));
      cada((x, y, i) => px(tom(cores[i], -0.5), x, y + 2, 2, 2));
      cada((x, y, i) => { px(cores[i], x, y, 2, 2); px(tom(cores[i], 0.35), x, y, 2, 1); });
    });
  }

  function bandeira(nac) {
    return imagem('b:' + nac, 12, 8, (px) => {
      if (nac === 'brasileira') { px('#2f9a4c', 0, 0, 12, 8); px('#ffd257', 5, 1, 2, 6); px('#ffd257', 3, 2, 6, 4); px('#ffd257', 2, 3, 8, 2); px('#38609c', 5, 3, 2, 2); }
      else if (nac === 'italiana') { px('#2f9a4c', 0, 0, 4, 8); px('#f4f0e4', 4, 0, 4, 8); px('#d8483e', 8, 0, 4, 8); }
      else if (nac === 'japonesa') { px('#f4f0e4', 0, 0, 12, 8); px('#d8483e', 5, 2, 2, 4); px('#d8483e', 4, 3, 4, 2); }
      else if (nac === 'mexicana') { px('#1f7a4c', 0, 0, 4, 8); px('#f4f0e4', 4, 0, 4, 8); px('#d8483e', 8, 0, 4, 8); px('#6b4326', 5, 3, 2, 2); }
      else if (nac === 'alema') { px('#1b1d2b', 0, 0, 12, 3); px('#d8483e', 0, 3, 12, 3); px('#ffd257', 0, 6, 12, 2); }
      else if (nac === 'suica') { px('#d8483e', 0, 0, 12, 8); px('#f4f0e4', 5, 1, 2, 6); px('#f4f0e4', 3, 3, 6, 2); }
      else { px('#b3bec9', 0, 0, 12, 8); }
    });
  }

  function dado(n) {
    const pontos = { 1: [[4, 4]], 2: [[2, 2], [6, 6]], 3: [[2, 2], [4, 4], [6, 6]], 4: [[2, 2], [6, 2], [2, 6], [6, 6]], 5: [[2, 2], [6, 2], [4, 4], [2, 6], [6, 6]], 6: [[2, 2], [6, 2], [2, 4], [6, 4], [2, 6], [6, 6]] };
    if (!pontos[n]) return numero(n, '#ffd257'); // 7 ou mais: jovens e eventos somam ao dado
    return imagem('dado:' + n, 9, 9, (px) => { px('#f4f0e4', 0, 1, 9, 7); px('#f4f0e4', 1, 0, 7, 9); for (const [x, y] of pontos[n]) px('#1b1d2b', x, y); });
  }

  // ---------- Molduras, texturas e fundos das cartas ----------
  function acaso(semente) { let x = semente; return () => { x = (x * 48271) % 2147483647; return x / 2147483647; }; }

  // Cada anel é [lado iluminado, lado na sombra], de fora para dentro. O miolo fica vazio.
  function moldura(chave, aneis, rebite) {
    const t = aneis.length * 2 + 2;
    return imagem('m:' + chave, t, t, (px) => {
      aneis.forEach(([claro, escuro], i) => {
        const l = t - 2 * i;
        px(claro, i, i, l, 1); px(claro, i, i, 1, l);
        px(escuro, i, t - 1 - i, l, 1); px(escuro, t - 1 - i, i, 1, l);
      });
      if (rebite) for (const [x, y] of [[1, 1], [t - 3, 1], [1, t - 3], [t - 3, t - 3]]) { px(rebite[1], x, y, 2, 2); px(rebite[0], x, y); }
      for (const [x, y] of [[0, 0], [t - 1, 0], [0, t - 1], [t - 1, t - 1]]) px(null, x, y);
    });
  }
  const molduraDoJogador = (cor) => moldura('j:' + cor, [[CONTORNO, CONTORNO], [tom(cor, 0.25), tom(cor, -0.4)], ['#1a2438', '#4a608a']]);

  function textura(chave, base, manchas, n) {
    return imagem('x:' + chave, 48, 48, (px) => {
      const r = acaso(53);
      px(base, 0, 0, 48, 48);
      for (let i = 0; i < n; i++) px(manchas[Math.floor(r() * manchas.length)], Math.floor(r() * 46), Math.floor(r() * 48), 1 + Math.floor(r() * 3), 1);
    });
  }

  // Fundo ilustrado de cada tipo de carta.
  function fundoDaCarta(tipo) {
    const [a, b, c] = { item: ['#8a5a24', '#b87c30', '#e8b252'], poder: ['#7a2434', '#ab3a3e', '#e2694c'], tempo: ['#1f3f74', '#2f639c', '#5ba4d6'], evento: ['#1f5a48', '#2f8060', '#66bf84'] }[tipo];
    return imagem('f:' + tipo, 56, 32, (px) => {
      for (let y = 0; y < 32; y++) for (let x = 0; x < 56; x++) {
        const u = x - 27.5;
        const v = y - 15.5;
        const r = Math.hypot(u, v);
        const ang = Math.atan2(v, u);
        const claro = tipo === 'tempo' ? Math.floor(r / 4) % 2 === 0 : tipo === 'evento' ? Math.sin(ang * 3 + r * 0.45) > 0 : Math.floor((ang / Math.PI + 1) * (tipo === 'poder' ? 9 : 7)) % 2 === 0;
        px(r < 8 + ((x + y) % 2) * 2 ? c : claro ? b : a, x, y);
      }
    });
  }

  function aplicaTexturas() {
    const s = document.documentElement.style;
    const poe = (nome, src) => s.setProperty('--' + nome, `url(${src})`);
    const latao = ['#f0cd84', '#8a5f28'];
    poe('m-painel', moldura('painel', [[CONTORNO, CONTORNO], latao, ['#4a3118', '#c79a4c'], ['#172033', '#45597f']], ['#fff2c4', '#c08a3a']));
    poe('m-botao', moldura('botao', [[CONTORNO, CONTORNO], ['#8ba6cf', '#2a3854'], ['#5a7299', '#364866']]));
    poe('m-ouro', moldura('ouro', [[CONTORNO, CONTORNO], ['#fff3bf', '#a8641c'], ['#ffdf83', '#dd9a2c']]));
    poe('m-luz', moldura('luz', [['#fff6d0', '#fff6d0'], ['#ffc94d', '#ffc94d'], ['#b97a1c', '#b97a1c']]));
    for (const [tipo, cor] of Object.entries({ item: '#d99a35', poder: '#d3503f', tempo: '#3f8ac4', evento: '#3f9a66' })) {
      poe('m-' + tipo, moldura(tipo, [[CONTORNO, CONTORNO], [tom(cor, 0.35), tom(cor, -0.35)], [tom(cor, -0.2), tom(cor, 0.1)]], ['#fff2c4', tom(cor, 0.2)]));
      poe('f-' + tipo, fundoDaCarta(tipo));
    }
    poe('x-ardosia', textura('ardosia', '#2b3b58', ['#30425f', '#273651', '#2e3f5d'], 150));
    poe('x-clara', textura('clara', '#435a7d', ['#4a6388', '#3d5274'], 120));
    poe('x-papel', textura('papel', '#efe3c2', ['#e6d7b0', '#f6ecd2', '#dfcda2'], 130));
    poe('x-breu', textura('breu', '#141b2c', ['#182136', '#101625', '#1b263d'], 190));
  }

  raiz.Arte = { explorador, desenho, numero, titulo, bandeira, dado, molduraDoJogador, aplicaTexturas };
})(typeof globalThis !== 'undefined' ? globalThis : this);
