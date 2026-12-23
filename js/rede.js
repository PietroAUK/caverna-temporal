/*
 * REDE: partidas online, cada um no seu aparelho.
 *
 * Quem cria a sala é o "dono": o navegador dele guarda a partida completa e aplica as regras.
 * Os outros mandam só a ação que querem fazer e recebem só o que podem ver: a mão dos outros,
 * o baralho e as casas fechadas nunca saem do aparelho do dono.
 * A ligação é direta entre os navegadores (WebRTC); a biblioteca PeerJS só apresenta um ao outro.
 *
 *   Rede.cria(nome, ouve)            abre uma sala nova
 *   Rede.volta(ouve)                 reabre a sala que este aparelho tinha criado
 *   Rede.entra(codigo, nome, ouve)   entra (ou volta) em uma sala
 *   Rede.age(acao, n)                pede uma ação; n é o número do estado que a pessoa viu
 *
 * ouve(m) recebe: sala, estado, presenca, caiu, nao.
 */
(function (raiz) {
  'use strict';
  const M = raiz.Motor;
  const D = raiz.Dados;
  const VERSAO = 1; // aumente quando mudar o formato das mensagens ou as regras
  const PREFIXO = 'caverna-temporal-';
  const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem I, L, O, 0 e 1, que confundem
  const CHAVE_DONO = 'caverna-temporal-sala';
  const CHAVE_VISITA = 'caverna-temporal-visita';
  const PULSO = 5000;
  const SILENCIO = 20000;
  // O mesmo arquivo em três endereços: se um estiver fora do ar, tenta o próximo.
  const BIBLIOTECA = [
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js',
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'
  ];
  const SELO = 'sha256-rV2IcNHjiZFPnLqNNb4xPEMnxp7goiHkgum/diETb+U='; // garante que o arquivo baixado é exatamente este

  let ativa = null; // sala aberta agora, como dono ou visita

  const le = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (x) { return null; } };
  const grava = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (x) { /* sem armazenamento */ } };
  const apaga = (k) => { try { localStorage.removeItem(k); } catch (x) { /* sem armazenamento */ } };
  const sorteio = (n) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => LETRAS[x % LETRAS.length]).join('');
  const limpaNome = (t) => String(t || '').replace(/[<>"&]/g, '').trim().slice(0, 16);
  const limpaCodigo = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  // Textos vindos de outro aparelho nunca viram HTML.
  function limpa(x) {
    if (typeof x === 'string') return x.replace(/[<>"]/g, '');
    if (Array.isArray(x)) return x.map(limpa);
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, limpa(v)]));
    return x;
  }
  function abre(texto) { try { const m = JSON.parse(texto); return m && typeof m === 'object' ? m : {}; } catch (x) { return {}; } }

  let carregando = null;
  const busca = (endereco) => new Promise((ok, erro) => {
    const s = document.createElement('script');
    s.src = endereco;
    s.integrity = SELO;
    s.crossOrigin = 'anonymous';
    s.onload = ok;
    s.onerror = () => { s.remove(); erro(new Error('não carregou')); };
    document.head.append(s);
  });
  function carrega() {
    if (raiz.Peer) return Promise.resolve();
    if (!carregando) {
      carregando = BIBLIOTECA.reduce((p, x) => p.catch(() => busca(x)), Promise.reject(new Error('início')));
      carregando.catch(() => { carregando = null; });
    }
    return carregando;
  }
  // ---------- O que cada um pode ver ----------
  function visao(e, eu) {
    const olho = e.jogadores[eu].espiadas;
    return Object.assign({}, e, {
      rng: 0, baralho: [], descarte: [], eventos: [], contagem: {}, registro: [],
      jogadores: e.jogadores.map((p) => (p.id === eu ? p : Object.assign({}, p, { mao: p.mao.map(() => '?'), espiadas: [], opcoes: null }))),
      casas: e.casas.map((c, i) => (c.revelada || olho.includes(i + 1) ? c : { tipo: '?', setor: c.setor, revelada: false, usada: false }))
    });
  }

  // ---------- Dono da sala ----------
  function dono(s, ouve, nova) {
    const ligados = {};  // lugar -> conexão
    const lidas = {};    // lugar -> linhas do diário já enviadas
    let peer = null;
    let robo = null;
    let ritmo = 900;
    let vivo = true;

    const salva = () => grava(CHAVE_DONO, s);
    const fora = () => s.lugares.map((l, i) => i).filter((i) => i && !s.lugares[i].robo && !ligados[i]);
    const pilotos = () => s.lugares.map((l, i) => i).filter((i) => s.lugares[i].piloto);
    function manda(i, m) {
      const texto = JSON.stringify(m);
      if (i === 0) { const c = JSON.parse(texto); if (c.e) c.e.registro = s.e.registro.slice(); ouve(c); }
      else if (ligados[i] && ligados[i].open) ligados[i].send(texto);
    }
    const cada = (f) => s.lugares.forEach((l, i) => { if (!l.robo) f(i); });

    function mandaSala(i) {
      manda(i, { t: 'sala', codigo: s.codigo, versao: s.versao, eu: i, dono: i === 0, lugares: s.lugares.map((l, j) => ({ nome: l.nome, robo: !!l.robo, fora: fora().includes(j) })) });
    }
    function mandaEstado(i, acao, luta) {
      const desde = lidas[i] || 0;
      lidas[i] = s.e.registro.length;
      manda(i, { t: 'estado', n: s.n, eu: i, dono: i === 0, acao: acao || '', luta: luta || null, e: visao(s.e, i), desde, linhas: s.e.registro.slice(desde), fora: fora(), pilotos: pilotos() });
    }
    function presenca() {
      if (!s.e) return cada(mandaSala);
      cada((i) => manda(i, { t: 'presenca', fora: fora(), pilotos: pilotos() }));
    }

    function vezDoRobo(atraso) {
      clearTimeout(robo);
      const id = vivo && s.e ? M.decisor(s.e) : null;
      if (id !== null && (s.lugares[id].robo || s.lugares[id].piloto)) robo = setTimeout(() => aplica(raiz.Robo.decide(s.e)), atraso);
    }
    function aplica(acao) {
      const e = s.e;
      const antes = e.registro.length;
      const pos = e.jogadores[e.vez].pos;
      M.aplicar(e, acao); // recusa sozinho o que não for permitido
      s.n++;
      const luta = ['enfrentar', 'duelar'].includes(acao.tipo) ? Object.assign({}, e.cena, { pos, linhas: e.registro.slice(antes) }) : null;
      salva();
      cada((i) => mandaEstado(i, acao.tipo, luta));
      vezDoRobo(luta ? ritmo + 2600 : ritmo);
    }
    function pede(i, acao, n) {
      if (!s.e || n !== s.n || M.decisor(s.e) !== i || !acao || typeof acao !== 'object') return;
      try { aplica(acao); } catch (x) { mandaEstado(i); }
    }

    function recebe(con) {
      let lugar = null;
      con.visto = Date.now();
      con.on('data', (texto) => {
        con.visto = Date.now();
        const m = abre(texto);
        if (m.t === 'entra' && lugar === null) lugar = senta(con, m);
        else if (lugar !== null && ligados[lugar] === con) {
          if (m.t === 'acao') pede(lugar, m.acao, m.n);
          if (m.t === 'sai') levanta(lugar, con, true);
        }
      });
      con.on('close', () => { if (lugar !== null) levanta(lugar, con); });
    }
    function senta(con, m) {
      const nega = (texto) => { con.send(JSON.stringify({ t: 'nao', texto })); setTimeout(() => con.close(), 800); return null; };
      if (m.versao !== VERSAO) return nega('Este aparelho está com outra versão do jogo. Atualizem a página nos dois e tentem de novo.');
      const chave = String(m.chave || '').slice(0, 40);
      let i = chave ? s.lugares.findIndex((l) => l.chave === chave) : -1;
      if (i < 0) {
        if (s.e) return nega('Esta partida já começou.');
        if (s.lugares.length >= D.config.maxJogadores) return nega('Esta sala está cheia.');
        s.lugares.push({ nome: limpaNome(m.nome) || 'Jogador ' + (s.lugares.length + 1), chave });
        i = s.lugares.length - 1;
      }
      const velha = ligados[i];
      ligados[i] = con;
      con.lugar = i;
      if (velha) velha.close();
      s.lugares[i].piloto = false;
      salva();
      if (s.e) { lidas[i] = 0; mandaEstado(i); }
      presenca();
      return i;
    }
    function levanta(i, con, deVez) {
      // Na sala de espera os lugares mudam de número, por isso vale o que está na conexão.
      if (con.lugar !== undefined) i = con.lugar;
      if (ligados[i] !== con) return;
      delete ligados[i];
      if (deVez && !s.e) return tira(i);
      presenca();
    }
    function tira(i) {
      if (s.e || i < 1) return;
      if (ligados[i]) { manda(i, { t: 'nao', texto: 'Você saiu da sala.' }); const c = ligados[i]; delete ligados[i]; setTimeout(() => c.close(), 800); }
      s.lugares.splice(i, 1);
      for (let j = i + 1; j <= s.lugares.length; j++) if (ligados[j]) { ligados[j - 1] = ligados[j]; ligados[j - 1].lugar = j - 1; delete ligados[j]; }
      salva();
      presenca();
    }

    function conecta() {
      if (!vivo) return;
      peer = new raiz.Peer(PREFIXO + s.codigo);
      const este = peer;
      const denovo = () => { if (vivo && peer === este) { este.destroy(); setTimeout(conecta, 3000); } };
      este.on('open', () => {
        if (peer !== este) return;
        salva();
        cada((i) => (s.e ? mandaEstado(i) : mandaSala(i)));
        vezDoRobo(1500);
      });
      este.on('connection', recebe);
      // Cair do apresentador não derruba a partida, mas sem ele ninguém novo entra.
      este.on('disconnected', () => setTimeout(() => { if (vivo && peer === este && !este.destroyed) este.reconnect(); }, 2000));
      este.on('error', (x) => {
        if (x.type === 'unavailable-id' && nova) { s.codigo = sorteio(6); return denovo(); }
        if (x.type === 'unavailable-id' || !este.id) { ouve({ t: 'caiu' }); denovo(); }
      });
    }

    const pulso = setInterval(() => {
      for (const i of Object.keys(ligados)) {
        const c = ligados[i];
        if (Date.now() - c.visto > SILENCIO) { levanta(+i, c); c.close(); }
        else if (c.open) c.send('{"t":"oi"}');
      }
    }, PULSO);

    conecta();
    return {
      age: (acao, n) => pede(0, acao, n),
      ritmo: (ms) => { ritmo = ms; },
      robo: () => { const usados = s.lugares.map((l) => l.nome); if (!s.e && s.lugares.length < D.config.maxJogadores) { s.lugares.push({ nome: ['Bento', 'Cida', 'Duda', 'Elza', 'Fábio'].find((n) => !usados.includes(n)) || 'Robô', robo: true }); salva(); presenca(); } },
      tira,
      versao: (v) => { if (D.config.versoes[v]) { s.versao = v; salva(); presenca(); } },
      comeca: () => {
        if (s.lugares.length < D.config.minJogadores) return;
        s.e = M.novaPartida({ jogadores: s.lugares.map((l) => ({ nome: l.nome, robo: l.robo })), versao: s.versao });
        s.e.enfeite = Math.floor(Math.random() * 99999);
        s.n++;
        cada((i) => { lidas[i] = 0; });
        salva();
        cada((i) => mandaEstado(i));
        vezDoRobo(ritmo);
      },
      deNovo: () => { clearTimeout(robo); s.e = null; for (const l of s.lugares) l.piloto = false; salva(); presenca(); },
      piloto: (i) => { if (s.lugares[i] && fora().includes(i)) { s.lugares[i].piloto = true; salva(); presenca(); vezDoRobo(ritmo); } },
      sai: () => {
        vivo = false; clearTimeout(robo); clearInterval(pulso);
        if (!s.e || s.e.fase === 'fim') { cada((i) => { if (i) manda(i, { t: 'nao', texto: 'Quem criou a sala saiu.' }); }); apaga(CHAVE_DONO); }
        const p = peer;
        setTimeout(() => { if (p) p.destroy(); }, 500);
      }
    };
  }

  // ---------- Visita ----------
  function visita(v, ouve) {
    let peer = null;
    let con = null;
    let vivo = true;
    let visto = Date.now();
    let entrou = !!v.entrou;
    let diario = [];
    let espera = null;

    const acaba = (texto) => { para(); apaga(CHAVE_VISITA); ouve({ t: 'nao', texto }); };
    function para() { vivo = false; clearInterval(pulso); clearTimeout(espera); const p = peer; setTimeout(() => { if (p) p.destroy(); }, 500); }
    function caiu() {
      if (!vivo || espera) return;
      ouve({ t: 'caiu' });
      espera = setTimeout(() => { espera = null; conecta(); }, 3000);
    }
    function conecta() {
      if (!vivo) return;
      if (peer) peer.destroy();
      visto = Date.now();
      const este = new raiz.Peer();
      peer = este;
      este.on('open', () => {
        if (peer !== este) return;
        const c = este.connect(PREFIXO + v.codigo, { reliable: true });
        con = c;
        c.on('open', () => c.send(JSON.stringify({ t: 'entra', versao: VERSAO, nome: v.nome, chave: v.chave })));
        c.on('data', (texto) => { if (con === c && vivo) recebe(limpa(abre(texto))); });
        c.on('close', () => { if (con === c) caiu(); });
      });
      este.on('error', (x) => {
        if (peer !== este || !vivo) return;
        if (x.type === 'peer-unavailable' && !entrou) return acaba(`Não achei a sala ${v.codigo}. Confira o código e veja se quem criou está com o jogo aberto.`);
        caiu();
      });
    }
    function recebe(m) {
      visto = Date.now();
      if (m.t === 'oi') return con.send('{"t":"oi"}');
      if (m.t === 'nao') return acaba(m.texto);
      if (!entrou) { entrou = true; v.entrou = true; grava(CHAVE_VISITA, v); }
      if (m.t === 'estado') {
        if (!m.desde) diario = [];
        diario = diario.concat(m.linhas);
        m.e.registro = diario;
      }
      if (['sala', 'estado', 'presenca'].includes(m.t)) ouve(m);
    }
    const pulso = setInterval(() => { if (!espera && Date.now() - visto > SILENCIO) caiu(); }, PULSO);

    conecta();
    return {
      age: (acao, n) => { if (con && con.open) con.send(JSON.stringify({ t: 'acao', acao, n })); },
      sai: (fim) => { if (con && con.open) con.send('{"t":"sai"}'); if (fim) apaga(CHAVE_VISITA); para(); }
    };
  }

  // ---------- Entrada ----------
  function comeca(ouve, cria) {
    fecha();
    const este = { ouve: (m) => { if (ativa === este) { if (m.t === 'nao') ativa = null; ouve(m); } } };
    ativa = este;
    carrega().then(() => { if (ativa === este) este.papel = cria(este.ouve); })
      .catch(() => este.ouve({ t: 'nao', texto: 'Não consegui conectar. Confira a internet e tente de novo.' }));
  }
  function fecha(fim) { const a = ativa; ativa = null; if (a && a.papel) a.papel.sai(fim); }
  const usa = (f) => (...x) => { if (ativa && ativa.papel && ativa.papel[f]) ativa.papel[f](...x); };

  raiz.Rede = {
    cria(nome, ouve) {
      comeca(ouve, (o) => dono({ codigo: sorteio(6), lugares: [{ nome: limpaNome(nome) || 'Jogador 1' }], versao: 'normal', e: null, n: 0 }, o, true));
    },
    volta(ouve) { const s = le(CHAVE_DONO); if (s) comeca(ouve, (o) => dono(s, o, false)); },
    entra(codigo, nome, ouve) {
      const c = limpaCodigo(codigo);
      const antiga = le(CHAVE_VISITA);
      const v = antiga && antiga.codigo === c ? antiga : { codigo: c, nome: limpaNome(nome), chave: sorteio(24) };
      if (!v.entrou) v.nome = limpaNome(nome);
      comeca(ouve, (o) => visita(v, o));
    },
    // Salas em que este aparelho estava, para o menu oferecer a volta.
    guardadas() { const d = le(CHAVE_DONO); const v = le(CHAVE_VISITA); return { dono: d && d.codigo, visita: v && v.codigo, nome: (v && v.nome) || (d && d.lugares[0].nome) || '' }; },
    age: usa('age'), ritmo: usa('ritmo'), robo: usa('robo'), tira: usa('tira'), versao: usa('versao'),
    comeca: usa('comeca'), deNovo: usa('deNovo'), piloto: usa('piloto'), sai: fecha, limpaCodigo,
    _visao: visao // usado pelos testes
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
