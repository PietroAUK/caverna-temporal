/*
 * ROBÔS: jogadores automáticos simples, para completar a mesa e simular partidas.
 * Só usam o que um jogador de verdade veria (nunca espiam casas fechadas nem mãos alheias).
 */
(function (raiz) {
  'use strict';
  const D = raiz.Dados;
  const M = raiz.Motor;

  const maior = (lista, nota) => lista.reduce((m, x) => { const n = nota(x); return !m || n > m.n ? { x, n } : m; }, null);
  const forcaDaFaixa = (idade) => { const f = M.faixa(idade); return f ? f.forca : 0; };

  function valorCarta(id) {
    const c = M.carta(id);
    if (c.tipo === 'item') return 2 + c.forca * 2;
    if (c.efeito === 'combate') return 1 + c.n;
    return 3;
  }

  function notaDaJogada(e, p, a) {
    const q = a.alvo === undefined ? null : e.jogadores[a.alvo];
    const eu = M.forca(e, p);
    if (a.tipo === 'passar') return 0;
    if (a.tipo === 'espiar') return 0.5 - a.casa / 1000 + (a.casa > p.pos ? 0.2 : -1);
    if (a.tipo === 'apoiar') return 10 + M.forca(e, q);
    const c = M.carta(a.carta);
    if (c.tipo === 'item') return a.troca ? (c.forca - M.carta(a.troca).forca) * 3 : 4 + c.forca;
    if (c.efeito === 'compra') return 3;
    if (c.efeito === 'roubaItem') return 5;
    if (c.efeito === 'forca') return c.n > 0 ? 1.5 : 1 + M.forca(e, q) / 4;
    if (c.efeito === 'trocaEvento') return 0.3;
    if (c.efeito === 'trocaLugar') return -1;
    if (c.efeito === 'idade') {
      if (!q.vivo) {
        if (q !== p || !M.podeReviver(e)) return -5;
        return c.n < 0 ? 9 : -9;
      }
      const depois = Math.min(D.config.idadeMaxima, Math.max(D.config.idadeMinima, q.idade + c.n));
      const ganho = forcaDaFaixa(depois) - forcaDaFaixa(q.idade);
      if (q === p) return ganho * 3 - 1;
      return p.vivo || p.apoia !== q.id ? -ganho * 2 - 1 + M.forca(e, q) / 10 : -5;
    }
    return 0;
  }

  function notaDaCasa(e, p, casas) {
    const pos = p.pos + casas;
    if (pos >= M.FINAL) {
      // O quarto final decide a partida: só quem está forte tem pressa.
      if (!p.vivo || M.podeReviver(e)) return 0.5;
      const outros = M.vivos(e).filter((q) => q !== p).map((q) => M.forca(e, q));
      return M.forca(e, p) >= Math.max(...outros) ? 4 : -2;
    }
    const casa = e.casas[pos - 1];
    const passo = casas * 0.1;
    if (!casa.revelada) return 1 + passo;
    if (casa.tipo === 'tesouro') return (casa.usada ? 0 : 4) + passo;
    if (casa.tipo === 'tempo') return (p.vivo ? 0 : 5) + passo;
    if (!p.vivo || casa.usada) return passo;
    if (casa.tipo === 'monstro') return (M.forca(e, p) > M.forcaMonstro(e, casa.monstro) ? 4 : -4) + passo;
    if (casa.tipo === 'armadilha') return -2 + passo;
    if (casa.tipo === 'duelo') {
      const outros = M.vivos(e).filter((q) => q !== p).map((q) => M.forca(e, q));
      const vantagem = M.forca(e, p) - outros.reduce((s, x) => s + x, 0) / outros.length;
      return (vantagem >= 1 ? 1 + vantagem : -4) + passo;
    }
    return passo;
  }

  // "sorte" devolve um número de 0 a 1. É separada do sorteio da partida.
  function decide(e, sorte) {
    sorte = sorte || Math.random;
    const acoes = M.acoesLegais(e);
    if (acoes.length === 1) return acoes[0];
    const p = e.jogadores[M.decisor(e)];
    const de = (tipo) => acoes.filter((a) => a.tipo === tipo);

    if (e.fase === 'escolha') return acoes[Math.floor(sorte() * acoes.length)];

    if (e.fase === 'inicio') {
      if (de('apoiar').length) return maior(de('apoiar'), (a) => M.forca(e, e.jogadores[a.alvo])).x;
      if (de('encerrar').length && sorte() < 0.15) return de('encerrar')[0];
      return de('rolar')[0];
    }

    if (e.fase === 'andar') {
      const melhor = maior(de('andar'), (a) => notaDaCasa(e, p, a.casas) + sorte() * 0.3);
      if (de('rerolar').length && (melhor.n < 0 || e.dado <= 2)) return de('rerolar')[0];
      return melhor.x;
    }

    if (e.fase === 'monstro') {
      const c = e.combate;
      const m = D.monstros[c.monstro];
      const falta = M.forcaMonstro(e, c.monstro) - M.forcaDoGrupo(e) + 1;
      const precisaAjuda = m.coop && !c.ajudantes.length;
      if (falta <= 0 && !precisaAjuda) return { tipo: 'enfrentar' };
      if (!precisaAjuda) {
        const bastam = de('reforcar').filter((a) => (a.marmita ? 2 : M.carta(a.carta).n) >= falta);
        if (bastam.length) return maior(bastam, (a) => -valorCarta(a.carta)).x;
      }
      const pedidos = de('pedirAjuda').filter((a) => a.oferta === 'tesouro' || a.oferta === 'carta');
      if (pedidos.length) {
        return maior(pedidos, (a) => {
          const f = M.forca(e, e.jogadores[a.alvo]);
          return (f >= falta ? 10 : 0) + f / 10 + (a.oferta === 'tesouro' ? 0.05 : 0);
        }).x;
      }
      if (de('reforcar').length && !precisaAjuda) {
        const total = de('reforcar').filter((a) => !a.marmita).reduce((s, a) => s + M.carta(a.carta).n, 0);
        if (total >= falta) return de('reforcar').find((a) => !a.marmita);
      }
      return { tipo: 'enfrentar' };
    }

    if (e.fase === 'ajuda') {
      const c = e.combate;
      const dono = e.jogadores[e.vez];
      const mata = D.monstros[c.monstro].punicao.tipo === 'morte';
      if (mata && M.vivos(e).length === 2) return { tipo: 'recusar' };
      const vence = M.forcaDoGrupo(e) + M.forca(e, p) > M.forcaMonstro(e, c.monstro);
      // Se o dono é forte demais e o monstro mata, ajudar é menos tentador.
      const chance = (vence ? 0.8 : 0.25) - (mata && M.forca(e, dono) > M.forca(e, p) ? 0.35 : 0);
      return { tipo: sorte() < chance ? 'aceitar' : 'recusar' };
    }

    if (e.fase === 'descartar') return maior(acoes, (a) => -valorCarta(a.carta)).x;

    if (e.fase === 'duelo') {
      // Soma reforços até não ter como perder (vantagem de 5 cobre o pior dado).
      const vantagem = M.forca(e, p) + e.duelo.bonus - M.forca(e, e.jogadores[e.duelo.rival]);
      const reforcos = de('reforcar');
      if (vantagem >= 5 || !reforcos.length) return { tipo: 'duelar' };
      return maior(reforcos, (a) => (a.marmita ? 2 : M.carta(a.carta).n) - valorCarta(a.carta)).x;
    }

    // Fase "acao".
    return maior(acoes, (a) => notaDaJogada(e, p, a) + sorte() * 0.5).x;
  }

  raiz.Robo = { decide };
})(typeof globalThis !== 'undefined' ? globalThis : this);
