/*
 * MOTOR DE REGRAS: não conhece a tela.
 *
 *   const e = Motor.novaPartida({ jogadores: [{ nome, robo }], semente, versao });
 *   Motor.decisor(e)       índice de quem precisa decidir agora (ou null no fim)
 *   Motor.acoesLegais(e)   tudo o que essa pessoa pode fazer
 *   Motor.aplicar(e, acao) executa uma ação legal (altera o estado)
 *
 * O estado é só dados (dá para salvar em JSON), e todo sorteio usa e.rng.
 *
 * Fases: escolha, inicio, andar, monstro, ajuda, duelo, acao, descartar, fim
 */
(function (raiz) {
  'use strict';
  const D = raiz.Dados;
  const C = D.config;
  const TOTAL_CASAS = C.casasPorSetor * C.setores;
  const FINAL = TOTAL_CASAS + 1;

  // ---------- Sorteio ----------
  function aleatorio(e) {
    e.rng = (e.rng + 0x6d2b79f5) | 0;
    let t = e.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const inteiro = (e, n) => Math.floor(aleatorio(e) * n);
  const sorteia = (e, lista) => lista[inteiro(e, lista.length)];
  const dado = (e) => 1 + inteiro(e, 6);
  function embaralha(e, lista) {
    for (let i = lista.length - 1; i > 0; i--) {
      const j = inteiro(e, i + 1);
      [lista[i], lista[j]] = [lista[j], lista[i]];
    }
    return lista;
  }

  // ---------- Consultas ----------
  const carta = (id) => D.cartas[id.split('#')[0]];
  const faixa = (idade) => D.faixas.find((f) => idade >= f.de && idade <= f.ate) || null;
  const faixaDe = (p) => (p.vivo ? faixa(p.idade) : null);
  const vivos = (e) => e.jogadores.filter((p) => p.vivo);
  const evento = (e) => (e.evento ? D.eventos[e.evento] : {});
  const limiteReinicios = (e) => C.versoes[e.versao].reinicios;
  const podeReviver = (e) => e.reinicios < limiteReinicios(e);
  const estaminaMaxima = (p) => (p.vivo ? faixaDe(p).estamina : C.estaminaMumia);
  const terminouRodada = (p) => p.encerrou || p.turnosUsados >= estaminaMaxima(p);

  function forca(e, p) {
    if (!p.vivo) return 0;
    const f = faixaDe(p);
    const ev = evento(e);
    let total = f.forca;
    if (!ev.semItens) for (const id of p.itens) total += carta(id).forca;
    if (p.nac === 'alema' && p.itens.length >= 2) total += 1;
    if (ev.forcaFaixa && ev.forcaFaixa[f.id]) total += ev.forcaFaixa[f.id];
    for (const x of p.efeitos) total += x.n;
    return Math.max(0, total);
  }

  const forcaMonstro = (e, id) =>
    Math.max(1, D.monstros[id].forca + (evento(e).monstros || 0) + e.reinicios * C.forcaMonstroPorReinicio);

  function forcaDoGrupo(e) {
    const c = e.combate;
    return forca(e, e.jogadores[e.vez]) + c.bonus +
      c.ajudantes.reduce((s, a) => s + forca(e, e.jogadores[a.id]), 0);
  }

  function decisor(e) {
    if (e.fase === 'fim') return null;
    if (e.fase === 'ajuda') return e.combate.pedido.alvo;
    return e.vez;
  }

  // ---------- Registro ----------
  function conta(e, chave) { e.contagem[chave] = (e.contagem[chave] || 0) + 1; }
  function anota(e, texto, tipo) { e.registro.push({ rodada: e.rodada, texto, tipo: tipo || '' }); }
  const anos = (n) => `${Math.abs(n)} anos`;

  // ---------- Cartas ----------
  function compra(e, p, n) {
    let compradas = 0;
    for (let i = 0; i < n; i++) {
      if (!e.baralho.length) {
        if (!e.descarte.length) break;
        e.baralho = embaralha(e, e.descarte);
        e.descarte = [];
      }
      p.mao.push(e.baralho.pop());
      compradas++;
    }
    return compradas;
  }
  function tira(lista, id) {
    const i = lista.indexOf(id);
    if (i < 0) throw new Error('Carta não encontrada: ' + id);
    lista.splice(i, 1);
    return id;
  }
  const descartaDaMao = (e, p, id) => e.descarte.push(tira(p.mao, id));

  // ---------- Idade, morte e múmia ----------
  function mudaIdade(e, p, n) {
    if (n > 0 && p.vivo && p.nac === 'suica' && !p.usos.relogio) {
      p.usos.relogio = true;
      n = Math.max(0, n - 10);
      anota(e, `O relógio suíço de ${p.nome} segura 10 anos.`);
    }
    const antes = p.idade;
    if (p.vivo) {
      p.idade = Math.min(C.idadeMaxima, Math.max(C.idadeMinima, p.idade + n));
    } else {
      const minimo = podeReviver(e) ? C.idadeMinima : C.idadeMaxima + 1;
      p.idade = Math.min(C.idadeMumia, Math.max(minimo, p.idade + n));
    }
    const delta = p.idade - antes;
    if (!delta) { anota(e, `${p.nome} continua com ${p.idade} anos.`); return; }
    anota(e, `${p.nome} ${delta > 0 ? 'envelhece' : 'rejuvenesce'} ${anos(delta)} e fica com ${p.idade}.`, 'tempo');
    if (!p.vivo && p.idade <= C.idadeMaxima) {
      p.vivo = true;
      p.apoia = null;
      conta(e, 'ressurreicoes');
      anota(e, `${p.nome} volta à vida!`, 'vida');
    }
  }

  function morre(e, p, causa) {
    p.vivo = false;
    p.idade = C.idadeMumia;
    p.efeitos = [];
    e.descarte.push(...p.itens);
    p.itens = [];
    conta(e, 'mortes:' + causa);
    anota(e, `${p.nome} morre e vira uma múmia de ${C.idadeMumia} anos.`, 'morte');
    const restam = vivos(e);
    if (restam.length === 1) termina(e, restam[0], 'último vivo');
  }

  function termina(e, p, motivo) {
    e.fase = 'fim';
    e.vencedor = p.id;
    e.motivoFim = motivo;
    e.mencoes = e.jogadores.filter((q) => !q.vivo && q.apoia === p.id).map((q) => q.id);
    anota(e, `${p.nome} vence a partida!`, 'vida');
    for (const id of e.mencoes) anota(e, `Menção honrosa para ${e.jogadores[id].nome}, a múmia que apoiou quem venceu.`);
  }

  function pune(e, p, punicao, causa) {
    const n = punicao.n;
    if (punicao.tipo === 'morte') return morre(e, p, causa);
    if (punicao.tipo === 'idade') return mudaIdade(e, p, n);
    if (punicao.tipo === 'recua') {
      p.pos = Math.max(0, p.pos - n);
      return anota(e, `${p.nome} recua para ${p.pos === 0 ? 'a entrada' : 'a casa ' + p.pos}.`);
    }
    if (punicao.tipo === 'forca') {
      p.efeitos.push({ n, ate: e.rodada + 1 });
      return anota(e, `${p.nome} fica com ${n} de força até o fim da próxima rodada.`);
    }
    const lista = punicao.tipo === 'perdeItens' ? p.itens : p.mao;
    const nome = punicao.tipo === 'perdeItens' ? 'item' : 'carta';
    let perdidas = 0;
    while (perdidas < n && lista.length) {
      e.descarte.push(tira(lista, sorteia(e, lista)));
      perdidas++;
    }
    const plural = nome === 'item' ? 'itens' : 'cartas';
    anota(e, perdidas ? `${p.nome} perde ${perdidas} ${perdidas === 1 ? nome : plural}.` : `${p.nome} não tinha ${plural} para perder.`);
  }

  // ---------- Tabuleiro ----------
  function geraTabuleiro(e) {
    const casas = [];
    for (let s = 1; s <= C.setores; s++) {
      const setor = [];
      const bichos = embaralha(e, Object.keys(D.monstros).filter((m) => D.monstros[m].setor === s));
      for (const [tipo, n] of Object.entries(D.casasDoSetor[s - 1])) {
        for (let i = 0; i < n; i++) {
          const casa = { tipo, setor: s, revelada: false, usada: false };
          if (tipo === 'monstro') casa.monstro = bichos[i % bichos.length];
          if (tipo === 'armadilha') casa.armadilha = sorteia(e, Object.keys(D.armadilhas));
          setor.push(casa);
        }
      }
      casas.push(...embaralha(e, setor));
    }
    e.casas = casas;
    for (const p of e.jogadores) {
      p.pos = 0;
      p.usosTabuleiro = {};
      p.espiadas = [];
    }
  }

  // Junta todos numa casa. Reuniões não têm combate.
  function reune(e, pos) {
    for (const p of e.jogadores) p.pos = pos;
  }
  function novoEvento(e) {
    if (!e.eventos.length) e.eventos = embaralha(e, Object.keys(D.eventos).filter((x) => x !== e.evento));
    e.evento = e.eventos.pop();
    const ev = evento(e);
    anota(e, `Evento: ${ev.nome}. ${ev.texto}`, 'evento');
    for (const p of e.jogadores) {
      // Quem já estava vivo ou morto antes do evento recebe só a sua parte.
      const n = p.vivo ? ev.idadeVivos : ev.idadeMumias;
      if (n) mudaIdade(e, p, n);
      if (ev.compraTodos) compra(e, p, ev.compraTodos);
    }
  }

  function chegaAoFinal(e, p) {
    anota(e, `${p.nome} chega ao final do tabuleiro e todos são levados até lá.`, 'encontro');
    reune(e, FINAL);
    if (e.reinicios >= limiteReinicios(e)) return combateFinal(e);
    e.reinicios++;
    geraTabuleiro(e);
    anota(e, `A caverna se reorganiza: tabuleiro ${e.reinicios + 1}.`, 'evento');
    if (!podeReviver(e)) anota(e, 'A partir de agora ninguém mais revive. As múmias passam a assombrar a caverna.', 'morte');
    fimDoTurno(e);
  }

  function combateFinal(e) {
    let grupo = vivos(e);
    anota(e, 'Combate final: dado mais força, o maior total vence!', 'combate');
    // Depois de muitos empates seguidos (quase impossível), decide no sorteio.
    for (let i = 0; grupo.length > 1 && i < 100; i++) {
      const totais = grupo.map((p) => { const d = dado(e); return { p, d, t: d + forca(e, p) }; });
      for (const x of totais) anota(e, `${x.p.nome}: dado ${x.d}, total ${x.t}.`, 'combate');
      const maior = Math.max(...totais.map((x) => x.t));
      grupo = totais.filter((x) => x.t === maior).map((x) => x.p);
      if (grupo.length > 1) anota(e, 'Empate! Os empatados jogam de novo.', 'combate');
    }
    termina(e, grupo.length > 1 ? sorteia(e, grupo) : grupo[0], 'combate final');
  }

  // ---------- Turnos e rodadas ----------
  function marcaEncerrado(e, p, cedo) {
    if (p.encerrou) return;
    p.encerrou = true;
    if (cedo) {
      compra(e, p, 1);
      anota(e, `${p.nome} encerra a rodada mais cedo e compra 1 carta.`);
    }
    if (!e.primeiroEncerrou) {
      e.primeiroEncerrou = true;
      if (p.vivo && p.nac === 'japonesa') {
        compra(e, p, 1);
        anota(e, `Pontualidade: ${p.nome} foi o primeiro a encerrar e compra 1 carta.`);
      }
    }
  }

  function comecaTurno(e, id) {
    e.vez = id;
    e.dado = null;
    e.combate = null;
    e.duelo = null;
    e.fase = 'inicio';
  }

  function novaRodada(e) {
    e.jogadores.forEach((p) => {
      p.efeitos = p.efeitos.filter((x) => x.ate > e.rodada);
      p.turnosUsados = 0;
      p.encerrou = false;
      p.usos = {};
    });
    e.rodada++;
    e.primeiroEncerrou = false;
    anota(e, `Rodada ${e.rodada}.`, 'rodada');
    novoEvento(e);
    comecaTurno(e, 0);
  }

  function fimDoTurno(e) {
    if (e.fase === 'fim') return;
    const p = e.jogadores[e.vez];
    e.combate = null;
    if (p.mao.length > C.limiteMao) { e.fase = 'descartar'; return; }
    e.turnos++;
    if (terminouRodada(p)) marcaEncerrado(e, p, false);
    const n = e.jogadores.length;
    for (let i = 1; i <= n; i++) {
      const q = e.jogadores[(e.vez + i) % n];
      if (!terminouRodada(q)) return comecaTurno(e, q.id);
    }
    novaRodada(e);
  }

  // ---------- Casas ----------
  function resolveCasa(e, p) {
    const casa = e.casas[p.pos - 1];
    const nova = !casa.revelada;
    casa.revelada = true;
    e.fase = 'acao';
    const nome = D.tiposDeCasa[casa.tipo].nome.toLowerCase();
    anota(e, `${p.nome} anda até a casa ${p.pos}${nova ? ' e revela: ' + nome : ' (' + nome + ')'}.`);

    if (casa.tipo === 'monstro') {
      if (casa.usada) return;
      if (!p.vivo) { anota(e, `Monstros ignoram múmias.`); return; }
      e.combate = { monstro: casa.monstro, bonus: 0, ajudantes: [], pedidos: [], pedido: null };
      e.fase = 'monstro';
      anota(e, `${p.nome} encontra ${D.monstros[casa.monstro].nome} (força ${forcaMonstro(e, casa.monstro)}).`, 'combate');
    } else if (casa.tipo === 'armadilha') {
      const a = D.armadilhas[casa.armadilha];
      if (!p.vivo) { anota(e, `${a.nome}: não funciona com múmias.`); return; }
      if (p.nac === 'mexicana' && !p.usosTabuleiro.pimenta) {
        p.usosTabuleiro.pimenta = true;
        anota(e, `${a.nome}! ${p.nome} usa a pimenta e ignora.`);
        return;
      }
      anota(e, `Armadilha: ${a.nome}!`, 'morte');
      pune(e, p, a.punicao, 'armadilha');
    } else if (casa.tipo === 'tesouro') {
      if (casa.usada) return;
      casa.usada = true;
      const f = faixaDe(p);
      const n = compra(e, p, p.vivo ? C.cartasTesouro + (f.id === 'maduro' ? 1 : 0) : C.cartasTesouroMumia);
      anota(e, `${p.nome} compra ${n} ${n === 1 ? 'carta' : 'cartas'} do tesouro.`);
    } else if (casa.tipo === 'tempo') {
      mudaIdade(e, p, sorteia(e, p.vivo ? C.tempoVivo : C.tempoMumia));
    } else if (casa.tipo === 'evento') {
      if (casa.usada) return;
      casa.usada = true;
      novoEvento(e);
    } else if (casa.tipo === 'duelo') {
      if (casa.usada) return;
      if (!p.vivo) { anota(e, 'Múmias não duelam.'); return; }
      if (C.dueloSoUmaVez) casa.usada = true;
      const rival = sorteia(e, vivos(e).filter((q) => q !== p));
      rival.pos = p.pos;
      e.duelo = { rival: rival.id, bonus: 0 };
      e.fase = 'duelo';
      anota(e, `Casa de duelo: ${rival.nome} é teletransportado para enfrentar ${p.nome}!`, 'combate');
    } else if (casa.tipo === 'encontro') {
      if (casa.usada) return;
      casa.usada = true;
      reune(e, p.pos);
      anota(e, 'Casa de encontro: todos são transportados para cá!', 'encontro');
    }
  }

  // ---------- Combate ----------
  function enfrenta(e, p) {
    const c = e.combate;
    const m = D.monstros[c.monstro];
    const nosso = forcaDoGrupo(e);
    const dele = forcaMonstro(e, c.monstro);
    const faltaAjuda = m.coop && !c.ajudantes.length;
    const venceu = nosso > dele && !faltaAjuda;
    anota(e, `${p.nome}${c.ajudantes.length ? ' e ajudantes' : ''} (${nosso}) contra ${m.nome} (${dele}).`, 'combate');
    // Só para a tela mostrar o que aconteceu; nenhuma regra lê isto.
    e.cena = { tipo: 'monstro', setor: e.casas[p.pos - 1].setor, a: p.id, ajudantes: c.ajudantes.map((x) => x.id), monstro: c.monstro, ta: nosso, tb: dele, vencedor: venceu ? 'a' : 'b' };
    if (faltaAjuda) anota(e, `${m.nome} só pode ser vencido com ajuda.`, 'combate');

    if (venceu) {
      conta(e, 'monstrosVencidos');
      e.casas[p.pos - 1].usada = true;
      let tesouros = m.tesouros;
      anota(e, `${m.nome} foi derrotado!`, 'vida');
      for (const a of c.ajudantes) {
        const q = e.jogadores[a.id];
        if (a.oferta === 'tesouro') {
          tesouros--;
          compra(e, q, 1);
          anota(e, `${q.nome} recebe 1 carta do tesouro pela ajuda.`);
        } else if (a.oferta === 'carta') {
          q.mao.push(tira(p.mao, sorteia(e, p.mao)));
          anota(e, `${q.nome} recebe 1 carta de ${p.nome} pela ajuda.`);
        } else {
          q.mao.push(tira(p.itens, a.oferta));
          anota(e, `${q.nome} recebe ${carta(a.oferta).nome} pela ajuda.`);
        }
      }
      const n = compra(e, p, tesouros);
      if (n) anota(e, `${p.nome} fica com ${n} ${n === 1 ? 'carta' : 'cartas'} de tesouro.`);
      e.combate = null;
      e.fase = 'acao';
      return;
    }

    conta(e, 'monstrosPerdidos');
    anota(e, `${m.nome} vence.`, 'morte');
    e.combate = null;
    e.fase = 'acao';
    for (const a of c.ajudantes) {
      const q = e.jogadores[a.id];
      pune(e, q, q.itens.length ? { tipo: 'perdeItens', n: 1 } : { tipo: 'perdeCartas', n: 1 }, 'monstro');
    }
    pune(e, p, m.punicao, 'monstro');
    if (e.fase !== 'fim' && !p.vivo) fimDoTurno(e);
  }

  function duela(e, p) {
    const q = e.jogadores[e.duelo.rival];
    const bonus = e.duelo.bonus;
    e.duelo = null;
    e.fase = 'acao';
    const dp = dado(e);
    const dq = dado(e);
    const tp = dp + forca(e, p) + bonus;
    const tq = dq + forca(e, q);
    e.cena = { tipo: 'duelo', setor: e.casas[p.pos - 1].setor, a: p.id, b: q.id, da: dp, db: dq, ta: tp, tb: tq, vencedor: tp === tq ? '' : tp > tq ? 'a' : 'b' };
    conta(e, 'duelos');
    anota(e, `Duelo! ${p.nome}: dado ${dp}, total ${tp}. ${q.nome}: dado ${dq}, total ${tq}.`, 'combate');
    if (tp === tq) anota(e, 'Empate: nada muda.', 'combate');
    else morre(e, tp > tq ? q : p, 'duelo');
    if (e.fase !== 'fim' && !p.vivo) fimDoTurno(e);
  }

  // ---------- Jogar carta ----------
  function alvosDaCarta(e, p, c) {
    if (c.alvo === 'eu') return [p];
    if (c.alvo === 'qualquer') return e.jogadores;
    if (c.alvo === 'outro') return e.jogadores.filter((q) => q !== p);
    if (c.alvo === 'outroVivo') {
      return vivos(e).filter((q) => q !== p && (c.efeito !== 'roubaItem' || q.itens.length));
    }
    return [null];
  }

  function jogaCarta(e, p, acao) {
    const c = carta(acao.carta);
    const q = acao.alvo === undefined ? null : e.jogadores[acao.alvo];
    if (c.tipo === 'item') {
      tira(p.mao, acao.carta);
      if (acao.troca) e.descarte.push(tira(p.itens, acao.troca));
      p.itens.push(acao.carta);
      anota(e, `${p.nome} equipa ${c.nome} (+${c.forca} de força).`);
      return;
    }
    descartaDaMao(e, p, acao.carta);
    anota(e, `${p.nome} joga ${c.nome}${q && q !== p ? ' em ' + q.nome : ''}.`);
    if (c.efeito === 'idade') mudaIdade(e, q, c.n);
    if (c.efeito === 'forca') q.efeitos.push({ n: c.n, ate: e.rodada + 1 });
    if (c.efeito === 'compra') compra(e, p, c.n);
    if (c.efeito === 'trocaEvento') novoEvento(e);
    if (c.efeito === 'roubaItem') {
      const id = tira(q.itens, sorteia(e, q.itens));
      p.mao.push(id);
      anota(e, `${p.nome} pega ${carta(id).nome} de ${q.nome}.`);
    }
    if (c.efeito === 'trocaLugar') {
      [p.pos, q.pos] = [q.pos, p.pos];
    }
  }

  // ---------- Ações legais ----------
  function duelosPossiveis(p) {
    const lista = [{ tipo: 'duelar' }];
    // Sem limite de reforços: a fase só acaba quando a pessoa escolhe duelar.
    for (const id of p.mao) {
      if (carta(id).efeito === 'combate') lista.push({ tipo: 'reforcar', carta: id });
      if (p.nac === 'italiana') lista.push({ tipo: 'reforcar', carta: id, marmita: true });
    }
    return lista;
  }
  function apoiosPossiveis(e, p) {
    if (p.vivo || podeReviver(e)) return [];
    if (p.apoia !== null && e.jogadores[p.apoia].vivo) return [];
    return vivos(e).map((q) => ({ tipo: 'apoiar', alvo: q.id }));
  }

  function acoesLegais(e) {
    const id = decisor(e);
    if (id === null) return [];
    const p = e.jogadores[id];
    const lista = [];

    if (e.fase === 'escolha') {
      for (const idade of p.opcoes.idades) for (const nac of p.opcoes.nacs) lista.push({ tipo: 'escolher', idade, nac });
    } else if (e.fase === 'inicio') {
      lista.push({ tipo: 'rolar' });
      // Exige pelo menos um turno por rodada, senão a partida poderia nunca andar.
      if (p.turnosUsados >= 1) lista.push({ tipo: 'encerrar' });
      lista.push(...apoiosPossiveis(e, p));
    } else if (e.fase === 'andar') {
      const max = Math.min(e.dado, FINAL - p.pos);
      for (let casas = 1; casas <= max; casas++) lista.push({ tipo: 'andar', casas });
      if (p.vivo && p.nac === 'brasileira' && !p.usos.jeitinho) lista.push({ tipo: 'rerolar' });
    } else if (e.fase === 'monstro') {
      const c = e.combate;
      const m = D.monstros[c.monstro];
      lista.push({ tipo: 'enfrentar' });
      const prometido = (o) => c.ajudantes.filter((a) => a.oferta === o).length;
      // Cartas prometidas a ajudantes não podem ser gastas.
      if (p.mao.length > prometido('carta')) {
        for (const x of p.mao) {
          if (carta(x).efeito === 'combate') lista.push({ tipo: 'reforcar', carta: x });
          if (p.nac === 'italiana') lista.push({ tipo: 'reforcar', carta: x, marmita: true });
        }
      }
      for (const q of vivos(e)) {
        if (q === p || c.pedidos.includes(q.id)) continue;
        if (prometido('tesouro') < m.tesouros) lista.push({ tipo: 'pedirAjuda', alvo: q.id, oferta: 'tesouro' });
        if (prometido('carta') < p.mao.length) lista.push({ tipo: 'pedirAjuda', alvo: q.id, oferta: 'carta' });
        for (const it of p.itens) if (!prometido(it)) lista.push({ tipo: 'pedirAjuda', alvo: q.id, oferta: it });
      }
    } else if (e.fase === 'ajuda') {
      lista.push({ tipo: 'aceitar' }, { tipo: 'recusar' });
    } else if (e.fase === 'duelo') {
      lista.push(...duelosPossiveis(p));
    } else if (e.fase === 'descartar') {
      for (const x of p.mao) lista.push({ tipo: 'descartar', carta: x });
    } else if (e.fase === 'acao') {
      lista.push({ tipo: 'passar' });
      for (const x of p.mao) {
        const c = carta(x);
        if (c.efeito === 'combate') continue;
        if (c.tipo === 'item') {
          if (!p.vivo) continue; // múmias não usam itens
          if (p.itens.length < C.limiteItens) lista.push({ tipo: 'jogar', carta: x });
          else for (const troca of p.itens) lista.push({ tipo: 'jogar', carta: x, troca });
          continue;
        }
        for (const q of alvosDaCarta(e, p, c)) lista.push(q ? { tipo: 'jogar', carta: x, alvo: q.id } : { tipo: 'jogar', carta: x });
      }
      if (p.vivo && faixaDe(p).id === 'idoso' && !p.usos.sabedoria) {
        e.casas.forEach((casa, i) => {
          if (!casa.revelada && !p.espiadas.includes(i + 1)) lista.push({ tipo: 'espiar', casa: i + 1 });
        });
      }
      lista.push(...apoiosPossiveis(e, p));
    }
    return lista;
  }

  const chave = (a) => JSON.stringify(Object.keys(a).filter((k) => a[k] !== undefined).sort().map((k) => [k, a[k]]));

  // ---------- Aplicar ----------
  function aplicar(e, acao) {
    const k = chave(acao);
    if (!acoesLegais(e).some((a) => chave(a) === k)) throw new Error('Ação não permitida agora: ' + JSON.stringify(acao));
    const p = e.jogadores[decisor(e)];

    switch (acao.tipo) {
      case 'escolher': {
        p.idade = acao.idade;
        p.nac = acao.nac;
        const f = faixaDe(p);
        compra(e, p, f.cartas);
        for (let i = 0; i < f.itens; i++) {
          const pos = e.baralho.findIndex((id) => carta(id).tipo === 'item');
          if (pos >= 0) p.itens.push(e.baralho.splice(pos, 1)[0]);
        }
        anota(e, `${p.nome} entra na caverna: ${p.idade} anos, nacionalidade ${D.nacionalidades[p.nac].nome.toLowerCase()}.`);
        if (e.vez + 1 < e.jogadores.length) e.vez++;
        else { anota(e, 'Rodada 1.', 'rodada'); comecaTurno(e, 0); }
        break;
      }
      case 'apoiar':
        p.apoia = acao.alvo;
        anota(e, `A múmia ${p.nome} passa a apoiar ${e.jogadores[acao.alvo].nome}.`);
        break;
      case 'encerrar':
        marcaEncerrado(e, p, true);
        fimDoTurno(e);
        break;
      case 'rolar':
      case 'rerolar': {
        if (acao.tipo === 'rolar') p.turnosUsados++;
        else { p.usos.jeitinho = true; anota(e, `${p.nome} dá um jeitinho e rola de novo.`); }
        const f = faixaDe(p);
        e.dado = Math.max(1, dado(e) + (f && f.id === 'jovem' ? 1 : 0) + (evento(e).movimento || 0));
        e.fase = 'andar';
        anota(e, `${p.nome} pode andar até ${e.dado} ${e.dado === 1 ? 'casa' : 'casas'}.`);
        break;
      }
      case 'andar':
        p.pos += acao.casas;
        if (p.pos >= FINAL) chegaAoFinal(e, p);
        else resolveCasa(e, p);
        break;
      case 'reforcar': {
        const n = acao.marmita ? 2 : carta(acao.carta).n;
        (e.duelo || e.combate).bonus += n;
        anota(e, `${p.nome} ${acao.marmita ? 'abre a marmita da nonna' : 'usa ' + carta(acao.carta).nome}: ${n} de força a mais.`);
        descartaDaMao(e, p, acao.carta);
        break;
      }
      case 'pedirAjuda':
        e.combate.pedidos.push(acao.alvo);
        e.combate.pedido = { alvo: acao.alvo, oferta: acao.oferta };
        e.fase = 'ajuda';
        break;
      case 'aceitar':
      case 'recusar': {
        const c = e.combate;
        if (acao.tipo === 'aceitar') c.ajudantes.push({ id: p.id, oferta: c.pedido.oferta });
        anota(e, `${p.nome} ${acao.tipo === 'aceitar' ? 'aceita ajudar' : 'recusa ajudar'} ${e.jogadores[e.vez].nome}.`, 'combate');
        c.pedido = null;
        e.fase = 'monstro';
        break;
      }
      case 'enfrentar':
        enfrenta(e, p);
        break;
      case 'duelar':
        duela(e, p);
        break;
      case 'jogar':
        jogaCarta(e, p, acao);
        fimDoTurno(e);
        break;
      case 'espiar':
        p.usos.sabedoria = true;
        p.espiadas.push(acao.casa);
        anota(e, `${p.nome} usa a sabedoria e espia a casa ${acao.casa}.`);
        fimDoTurno(e);
        break;
      case 'descartar':
        descartaDaMao(e, p, acao.carta);
        if (p.mao.length <= C.limiteMao) fimDoTurno(e);
        break;
      case 'passar':
        fimDoTurno(e);
        break;
    }
    return e;
  }

  // ---------- Nova partida ----------
  function novaPartida(op) {
    const n = op.jogadores.length;
    if (n < C.minJogadores || n > C.maxJogadores) throw new Error(`O jogo é para ${C.minJogadores} a ${C.maxJogadores} jogadores.`);
    const e = {
      versao: op.versao || 'normal',
      rng: (op.semente === undefined ? Math.floor(Math.random() * 2147483647) : op.semente) | 0,
      fase: 'escolha', vez: 0, rodada: 1, turnos: 0, reinicios: 0,
      dado: null, combate: null, duelo: null, primeiroEncerrou: false,
      baralho: [], descarte: [], eventos: [], evento: null, casas: [],
      vencedor: null, motivoFim: null, mencoes: [], registro: [], contagem: {}
    };
    e.jogadores = op.jogadores.map((j, id) => ({
      id, nome: j.nome, robo: !!j.robo, vivo: true, idade: 30, nac: null, opcoes: null,
      pos: 0, mao: [], itens: [], efeitos: [], turnosUsados: 0, encerrou: false,
      usos: {}, usosTabuleiro: {}, espiadas: [], apoia: null
    }));
    for (const [id, c] of Object.entries(D.cartas)) for (let i = 1; i <= c.copias; i++) e.baralho.push(`${id}#${i}`);
    embaralha(e, e.baralho);
    for (const p of e.jogadores) {
      // Duas faixas diferentes, para a escolha ser de verdade.
      const fs = embaralha(e, D.faixas.slice()).slice(0, 2);
      p.opcoes = {
        idades: fs.map((f) => f.de + inteiro(e, f.ate - f.de + 1)),
        nacs: embaralha(e, Object.keys(D.nacionalidades)).slice(0, 2)
      };
    }
    geraTabuleiro(e);
    return e;
  }

  raiz.Motor = {
    novaPartida, decisor, acoesLegais, aplicar,
    forca, forcaMonstro, forcaDoGrupo, faixa, faixaDe, carta, vivos, evento,
    estaminaMaxima, podeReviver, limiteReinicios, FINAL, TOTAL_CASAS,
    // Usados pelos testes:
    _interno: { mudaIdade, morre, reune, novoEvento, pune, comecaTurno, fimDoTurno }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
