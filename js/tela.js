/* TELA: desenha o estado e transforma cliques em ações do motor. Não decide regra nenhuma. */
(function () {
  'use strict';
  const D = Dados;
  const M = Motor;
  const A = Arte;
  const Q = Cenario;
  const CORES = ['#f2b84b', '#58b4e6', '#ee6f5c', '#86cf72', '#c394f2', '#f4a0cb'];
  const CHAVE = 'caverna-temporal-partida-2';
  const app = document.getElementById('app');
  const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');

  let e = null;             // partida
  let quemVe = null;        // jogador cuja mão está na tela
  let cortina = false;      // esperando passar o aparelho
  let cartaAberta = null;   // carta clicada
  let inicioDoPasso = null; // linha do diário em que o jogador começou a andar
  let ofertaAtual = null;   // recompensa escolhida ao pedir ajuda
  let janela = null;        // 'diario' ou o número do jogador com o balão aberto
  let espera = 900;         // ritmo dos robôs, em ms
  let relogio = null;
  let resultado = null;     // combate que acabou de acontecer, com as linhas do diário
  let rolou = false;        // o dado acabou de rolar
  let botoes = [];          // ações dos botões desenhados
  let anterior = {};        // idade e força já mostradas, para destacar mudanças
  let online = null;        // partida em rede: { eu, dono, n, fora, pilotos, sala, caiu }
  let fila = [];            // estados que chegaram enquanto a pessoa lia um combate
  let recado = '';          // aviso mostrado no menu
  const convite = Rede.limpaCodigo(location.hash);
  let modo = 'online';      // aba do menu: 'online' ou 'aqui'
  let meuNome = Rede.guardadas().nome;
  let codigo = convite;
  let copiou = false;
  let mesa = [
    { nome: 'Jogador 1', robo: false }, { nome: 'Bento', robo: true },
    { nome: 'Cida', robo: true }, { nome: 'Duda', robo: true }
  ];

  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const humanos = () => e.jogadores.filter((p) => !p.robo);
  // Quem está diante desta tela decide por este jogador?
  const controla = (id) => (online ? id === online.eu : !e.jogadores[id].robo);
  const nome = (id) => esc(e.jogadores[id].nome);
  const plural = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
  function salva() { try { localStorage.setItem(CHAVE, JSON.stringify(e)); } catch (x) { /* sem armazenamento */ } }
  function lePartida() { try { return JSON.parse(localStorage.getItem(CHAVE)); } catch (x) { return null; } }
  function apaga() { try { localStorage.removeItem(CHAVE); } catch (x) { /* sem armazenamento */ } }

  // ---------- Peças pequenas ----------
  const img = (src, classe, alt) => `<img class="px ${classe || ''}" src="${src}" alt="${alt || ''}" draggable="false">`;
  const num = (n, cor, classe) => img(A.numero(n, cor), 'num ' + (classe || ''), String(n));
  const faseDaIdade = (p) => (p.vivo ? M.faixa(p.idade).id : 'mumia');
  const boneco = (p, classe) => img(A.explorador(faseDaIdade(p), CORES[p.id], p.id), 'boneco ' + (classe || ''), '');
  const icone = (id) => A.desenho(id.split('#')[0]);
  function acaoDe(f) { botoes.push(f); return `data-b="${botoes.length - 1}"`; }
  const botao = (rotulo, f, classe) => `<button type="button" ${acaoDe(f)} class="bt ${classe || ''}">${rotulo}</button>`;

  // ---------- Andamento ----------
  function faz(acao) {
    if (online) { cartaAberta = null; return Rede.age(acao, online.n); }
    const ultima = e.registro[e.registro.length - 1];
    const pos = e.jogadores[e.vez].pos;
    if (acao.tipo === 'andar') inicioDoPasso = e.registro.length;
    M.aplicar(e, acao);
    cartaAberta = null;
    rolou = acao.tipo === 'rolar' || acao.tipo === 'rerolar';
    salva();
    if (acao.tipo === 'enfrentar' || acao.tipo === 'duelar') return mostraResultado(ultima, pos);
    segue();
  }

  // Quem lutou lê o resultado com calma; combate só de robôs passa sozinho.
  function mostraResultado(ultima, pos) {
    const c = e.cena;
    const gente = [c.a, c.b].concat(c.ajudantes || []).some((id) => id !== undefined && !e.jogadores[id].robo);
    if (!gente && espera < 300) return segue();
    resultado = Object.assign({ pos, linhas: e.registro.slice(e.registro.lastIndexOf(ultima) + 1) }, c);
    clearTimeout(relogio);
    if (!gente) relogio = setTimeout(continua, espera * 2);
    desenha();
  }
  function continua() { clearTimeout(relogio); resultado = null; cartaAberta = null; if (online) avanca(); else segue(); }

  // ---------- Partida online ----------
  function ouve(m) {
    if (m.t === 'nao') { recado = m.texto; online = null; return sai(); }
    if (m.t === 'caiu') { online.caiu = true; return desenha(); }
    online.caiu = false;
    if (m.t === 'presenca') { online.fora = m.fora; online.pilotos = m.pilotos; return desenha(); }
    if (m.t === 'sala') { limpaTela(); online.sala = m; online.eu = m.eu; online.dono = m.dono; return desenha(); }
    fila.push(m);
    if (resultado) desenha(); else avanca();
  }
  function avanca() {
    while (fila.length) {
      const m = fila.shift();
      Object.assign(online, { eu: m.eu, dono: m.dono, n: m.n, fora: m.fora, pilotos: m.pilotos });
      e = m.e;
      quemVe = m.eu;
      if (cartaAberta && !e.jogadores[m.eu].mao.includes(cartaAberta)) cartaAberta = null;
      rolou = m.acao === 'rolar' || m.acao === 'rerolar';
      if (m.acao === 'andar') inicioDoPasso = m.desde;
      if (m.luta) {
        resultado = m.luta;
        clearTimeout(relogio);
        if (![m.luta.a, m.luta.b].concat(m.luta.ajudantes || []).includes(m.eu)) relogio = setTimeout(continua, 2000);
        break;
      }
    }
    desenha();
  }
  function entraNaRede(comeca) {
    recado = '';
    online = { fora: [], pilotos: [] };
    comeca();
    desenha();
  }
  function limpaTela() {
    clearTimeout(relogio);
    e = null; quemVe = null; resultado = null; cortina = false; janela = null; cartaAberta = null; inicioDoPasso = null; anterior = {}; fila = [];
  }

  function segue() {
    clearTimeout(relogio);
    const id = M.decisor(e);
    if (id !== null) {
      const p = e.jogadores[id];
      if (p.robo) relogio = setTimeout(() => faz(Robo.decide(e)), espera);
      else if (quemVe !== id) { quemVe = id; cortina = humanos().length > 1; if (cortina) janela = null; }
    }
    desenha();
  }

  function sai() {
    if (online) { Rede.sai(!e || e.fase === 'fim'); online = null; } else if (e && e.fase === 'fim') apaga();
    limpaTela();
    desenha();
  }

  function telaCheia() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  }

  // ---------- Menu ----------
  function capa() {
    const idades = [['jovem', 18], ['adulto', 40], ['maduro', 60], ['idoso', 85], ['mumia', 110]];
    return `<main class="menu"><div class="capa"><h1>${img(A.titulo('CAVERNA'), 'titulo', 'Caverna')}${img(A.titulo('TEMPORAL'), 'titulo', 'temporal')}</h1>
      <div class="desfile" role="img" aria-label="Um explorador envelhecendo dos 18 anos até virar múmia aos 110">${idades.map(([f, n]) => `<span>${img(A.explorador(f, CORES[0], 0), 'boneco')}${num(n, '#f4f0e4')}</span>`).join('')}</div>
      <p>Entre jovem, saia velho ou nem saia. O último vivo ganha.</p></div>`;
  }

  function menu() {
    const aba = (id, rotulo) => `<button type="button" class="bt ${modo === id ? 'ligado' : ''}" aria-pressed="${modo === id}" ${acaoDe(() => { modo = id; recado = ''; desenha(); })}>${rotulo}</button>`;
    return `${capa()}<div class="ficha-mesa"><div class="abas">${aba('online', 'Jogar online')}${aba('aqui', 'Todos neste aparelho')}</div>
      ${recado ? `<p class="recado-menu" role="alert">${esc(recado)}</p>` : ''}${modo === 'online' ? menuOnline() : menuAqui()}</div></main>`;
  }

  function menuOnline() {
    const g = Rede.guardadas();
    const cria = () => entraNaRede(() => Rede.cria(meuNome, ouve));
    const entra = () => {
      if (Rede.limpaCodigo(codigo).length < 6) { recado = 'O código da sala tem 6 letras e números.'; return desenha(); }
      entraNaRede(() => Rede.entra(codigo, meuNome, ouve));
    };
    let h = '';
    if (g.dono) h += botao(`Voltar à sala ${esc(g.dono)}, que você criou`, () => entraNaRede(() => Rede.volta(ouve)));
    if (g.visita && g.visita !== Rede.limpaCodigo(codigo)) h += botao(`Voltar à sala ${esc(g.visita)}`, () => entraNaRede(() => Rede.entra(g.visita, meuNome, ouve)));
    h += `<label class="campo">Seu nome <input id="meu-nome" maxlength="16" autocomplete="off" value="${esc(meuNome)}" placeholder="Como vão te chamar"></label>`;
    const comCodigo = `<label class="campo">Código da sala <input id="codigo" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(codigo)}" placeholder="6 letras e números"></label>${botao('Entrar na sala', entra, convite ? 'principal' : '')}`;
    const semCodigo = `${botao('Criar uma sala', cria, convite ? '' : 'principal')}`;
    return h + (convite ? comCodigo + '<p class="ou">ou</p>' + semCodigo : semCodigo + '<p class="ou">ou entre na sala de alguém</p>' + comCodigo);
  }

  function sala() {
    const s = online.sala;
    let h = `${capa()}<div class="ficha-mesa">`;
    if (!s) return h + `<h2>Conectando</h2><p>${online.caiu ? 'A conexão falhou. Tentando de novo.' : 'Isso leva alguns segundos.'}</p>${botao('Cancelar', sai)}</div></main>`;
    const falta = D.config.minJogadores - s.lugares.length;
    const link = /^http/.test(location.protocol) ? location.href.split('#')[0] + '#' + s.codigo : '';
    h += `<div class="convite"><span>Código da sala</span><b class="codigo">${esc(s.codigo)}</b>${link ? botao(copiou ? 'Link copiado' : 'Copiar o link do convite', () => { copiou = true; if (navigator.clipboard) navigator.clipboard.writeText(link).catch(() => {}); desenha(); setTimeout(() => { copiou = false; if (online && !e) desenha(); }, 2500); }) : ''}</div>
      <h2>${plural(s.lugares.length, 'explorador', 'exploradores')} na sala</h2><div class="mesa">${s.lugares.map((l, i) => `<div class="linha">${img(A.explorador('adulto', CORES[i], i), 'boneco')}<span class="quem-esta"><b>${esc(l.nome)}</b> ${i === s.eu ? 'você' : l.robo ? 'robô' : l.fora ? 'caiu, esperando voltar' : i === 0 ? 'criou a sala' : ''}</span>${s.dono && i ? botao('Tirar', () => Rede.tira(i)) : ''}</div>`).join('')}</div>`;
    if (online.caiu) h += '<p class="recado-menu" role="alert">Conexão perdida. Tentando voltar.</p>';
    if (s.dono) {
      if (s.lugares.length < D.config.maxJogadores) h += botao('Adicionar um robô', () => Rede.robo());
      h += `<label class="versao">Duração <select id="versao-sala">${Object.entries(D.config.versoes).map(([k, v]) => `<option value="${k}" ${k === s.versao ? 'selected' : ''}>${v.nome}: ${v.reinicios + 1} tabuleiros</option>`).join('')}</select></label>`;
      h += falta > 0 ? `<p>${falta === 1 ? 'Falta 1 explorador' : `Faltam ${falta} exploradores`} para começar. Convide alguém ou adicione robôs.</p>` : botao('Começar a partida', () => Rede.comeca(), 'principal');
      h += '<p class="nota">Deixe esta página aberta até o fim: a partida roda no seu aparelho.</p>';
    } else h += `<p>${esc(s.lugares[0].nome)} começa a partida quando todos chegarem.</p>`;
    return h + `${botao('Sair da sala', sai)}</div></main>`;
  }

  function menuAqui() {
    const salvo = lePartida();
    let h = '';
    if (salvo && salvo.fase !== 'fim') h += botao('Continuar a partida salva', () => { e = salvo; if (e.duelo) e.duelo.bonus = e.duelo.bonus || 0; quemVe = null; segue(); }, 'principal');
    h += '<h2>Quem vai jogar</h2><div class="mesa">';
    mesa.forEach((j, i) => {
      h += `<div class="linha">${img(A.explorador('adulto', CORES[i], i), 'boneco')}<input data-nome="${i}" maxlength="16" aria-label="Nome do jogador ${i + 1}" value="${esc(j.nome)}">` +
        `<select data-tipo="${i}" aria-label="Tipo do jogador ${i + 1}"><option value="">Pessoa</option><option value="r" ${j.robo ? 'selected' : ''}>Robô</option></select>` +
        (mesa.length > D.config.minJogadores ? `<button type="button" class="bt" aria-label="Tirar ${esc(j.nome)}" ${acaoDe(() => { mesa.splice(i, 1); desenha(); })}>Tirar</button>` : '') + '</div>';
    });
    h += '</div>';
    if (mesa.length < D.config.maxJogadores) h += botao('Adicionar jogador', () => { mesa.push({ nome: 'Jogador ' + (mesa.length + 1), robo: false }); desenha(); });
    h += `<label class="versao">Duração <select id="versao">${Object.entries(D.config.versoes).map(([k, v]) => `<option value="${k}">${v.nome}: ${v.reinicios + 1} tabuleiros</option>`).join('')}</select></label>`;
    h += botao('Entrar na caverna', () => {
      const versao = document.getElementById('versao').value;
      e = M.novaPartida({ jogadores: mesa.map((j, i) => ({ nome: j.nome.trim() || 'Jogador ' + (i + 1), robo: j.robo })), versao });
      e.enfeite = Math.floor(Math.random() * 99999); // enfeites da caverna, sem efeito no jogo
      quemVe = null;
      anterior = {};
      segue();
    }, 'principal');
    return h;
  }

  // ---------- Caverna ----------
  const noLugar = (pos) => e.jogadores.filter((p) => p.pos === pos)
    .map((p) => `<span class="pino ${!resultado && e.fase !== 'fim' && M.decisor(e) === p.id ? 'ativo' : ''}" data-boneco="${p.id}" title="${esc(p.nome)}">${boneco(p)}</span>`).join('');

  function caverna(acoes) {
    const eu = quemVe === null ? null : e.jogadores[quemVe];
    const alvo = {};
    if (eu) {
      for (const a of acoes) {
        if (a.tipo === 'andar') alvo[eu.pos + a.casas] = a;
        if (a.tipo === 'espiar' && !cartaAberta) alvo[a.casa] = a;
      }
    }
    const luta = resultado ? resultado.pos : ['monstro', 'ajuda', 'duelo'].includes(e.fase) ? e.jogadores[e.vez].pos : 0;
    let h = `<div class="ponta entrada"><b class="rotulo">Entrada</b><span class="pinos">${noLugar(0)}</span></div>`;
    e.casas.forEach((c, i) => {
      const pos = i + 1;
      const l10 = Math.floor(i / 10);
      const l5 = Math.floor(i / 5);
      const lugar = `--c10:${(l10 % 2 ? 9 - (i % 10) : i % 10) + 2};--l10:${l10 + 1};--c5:${(l5 % 2 ? 4 - (i % 5) : i % 5) + 1};--l5:${l5 + 2}`;
      const espiada = !!eu && !c.revelada && eu.espiadas.includes(pos);
      const vista = c.revelada || espiada;
      let dica = vista ? D.tiposDeCasa[c.tipo].nome : 'Casa fechada';
      if (vista && c.tipo === 'monstro') dica = `${D.monstros[c.monstro].nome}, força ${M.forcaMonstro(e, c.monstro)}`;
      if (vista && c.tipo === 'armadilha') dica = D.armadilhas[c.armadilha].nome;
      if (c.usada) dica += ', já resolvida';
      if (espiada) dica += ', só você sabe';
      const gente = noLugar(pos);
      const classe = `casa s${c.setor - 1} ${vista ? 'aberta' : 'fechada'} ${espiada ? 'espiada' : ''} ${c.usada ? 'usada' : ''} ${gente ? 'com-gente' : ''} ${pos === luta ? 'luta' : ''}`;
      const forca = vista && c.tipo === 'monstro' && !c.usada ? num(M.forcaMonstro(e, c.monstro), '#ffd257', 'forca-monstro') : '';
      const dentro = `<span class="n">${num(pos, '#ffffff')}</span>${vista ? img(c.tipo === 'monstro' ? A.desenho(c.monstro, 'gosma') : A.desenho(c.tipo), 'icone') : ''}${forca}<span class="pinos">${gente}</span>`;
      const espia = alvo[pos] && alvo[pos].tipo === 'espiar';
      h += alvo[pos]
        ? `<button type="button" ${acaoDe(() => faz(alvo[pos]))} class="${classe} alvo ${espia ? 'olho' : ''}" style="${lugar}" title="${esc(dica)}" aria-label="${espia ? 'Espiar' : 'Andar até'} a casa ${pos}: ${esc(dica)}">${dentro}</button>`
        : `<div class="${classe}" style="${lugar}" title="${esc(dica)}">${dentro}</div>`;
    });
    const fim = alvo[M.FINAL];
    const dentroFim = `<b class="rotulo">Final</b><span class="pinos">${noLugar(M.FINAL)}</span>`;
    h += fim ? `<button type="button" ${acaoDe(() => faz(fim))} class="ponta final alvo" aria-label="Andar até o final">${dentroFim}</button>` : `<div class="ponta final">${dentroFim}</div>`;
    return `<section class="caverna" aria-label="Tabuleiro">${h}</section>`;
  }

  // ---------- Jogadores ----------
  // Quando uma ação pede um alvo, a escolha é feita clicando no próprio jogador.
  function miras(acoes) {
    const m = {};
    if (cartaAberta) {
      for (const a of acoes) if (a.carta === cartaAberta && a.alvo !== undefined) m[a.alvo] = [a, 'Usar'];
      return m;
    }
    const pedidos = acoes.filter((a) => a.tipo === 'pedirAjuda');
    const ofertas = [...new Set(pedidos.map((a) => a.oferta))];
    if (!ofertas.includes(ofertaAtual)) ofertaAtual = ofertas[0];
    for (const a of pedidos) if (a.oferta === ofertaAtual) m[a.alvo] = [a, `Ajuda +${M.forca(e, e.jogadores[a.alvo])}`];
    for (const a of acoes) if (a.tipo === 'apoiar') m[a.alvo] = [a, 'Apoiar'];
    return m;
  }

  function grupo(acoes) {
    const mira = miras(acoes);
    const cel = e.jogadores.map((p) => {
      const cor = `style="--m:url(${A.molduraDoJogador(CORES[p.id])});--vida:${Math.min(1, p.idade / D.config.idadeMaxima) || 0};--tom:${!p.vivo ? '#8494ad' : p.idade < 50 ? '#8fdc7c' : p.idade < 70 ? '#ffd257' : p.idade < 81 ? '#ff9a4a' : '#ff5f4e'}"`;
      const abre = acaoDe(() => { janela = janela === p.id ? null : p.id; desenha(); });
      if (!p.nac) return `<button type="button" class="jog" ${cor} ${abre}><span class="nicho">${boneco(p)}</span><span class="dados"><b class="nome">${esc(p.nome)}</b><span>escolhendo</span></span></button>`;
      const max = M.estaminaMaxima(p);
      const resta = p.encerrou ? 0 : Math.max(0, max - p.turnosUsados);
      const f = M.forca(e, p);
      const antes = anterior[p.id];
      const mudou = antes && antes.idade !== p.idade ? (p.idade > antes.idade ? 'envelheceu' : 'rejuvenesceu') : '';
      anterior[p.id] = { idade: p.idade };
      const vez = !resultado && e.fase !== 'fim' && M.decisor(e) === p.id;
      const m = mira[p.id];
      const resumo = `${m ? m[1] + ': ' : ''}${p.nome}: ${p.vivo ? 'força ' + f : 'múmia'}, ${p.idade} anos, estamina ${resta} de ${max}, ${plural(p.mao.length, 'carta', 'cartas')}`;
      return `<button type="button" class="jog ${vez ? 'vez' : ''} ${p.vivo ? '' : 'morto'} ${m ? 'mira' : ''}" ${cor} aria-label="${esc(resumo)}" title="${esc(resumo)}" ${m ? acaoDe(() => faz(m[0])) : abre}>
        <span class="nicho">${boneco(p)}</span><span class="dados"><b class="nome">${esc(p.nome)}</b><span class="idade ${mudou}">${online && online.fora.includes(p.id) ? (online.pilotos.includes(p.id) ? 'robô no lugar' : 'caiu') : p.idade + ' anos'}</span>
        <span class="pontos" title="Estamina: ${resta} de ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < resta ? 'cheio' : ''}"></i>`).join('')}</span>
        <span class="itens">${p.itens.map((id) => img(icone(id), 'mini')).join('')}</span></span>
        <span class="forca">${p.vivo ? num(f, '#ffffff') + '<small>força</small>' : '<small>múmia</small>'}</span>${m ? `<b class="etiqueta">${m[1]}</b>` : ''}</button>`;
    }).join('');
    const aberto = typeof janela === 'number' ? e.jogadores[janela] : null;
    return `<section class="grupo" style="--n:${e.jogadores.length}" aria-label="Jogadores">${cel}${aberto ? `<div class="balao" style="--i:${aberto.id}">${detalhes(aberto)}</div>` : ''}</section>`;
  }

  function detalhes(p) {
    if (!p.nac) return `<h2>${esc(p.nome)}</h2><p>Ainda está escolhendo o explorador.</p>`;
    const f = M.faixaDe(p);
    const n = D.nacionalidades[p.nac];
    const linha = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
    const estado = p.vivo ? '' : p.apoia !== null ? `Assombra a caverna e apoia ${nome(p.apoia)}.` : M.podeReviver(e) ? `Volta à vida se chegar a ${D.config.idadeMaxima} anos ou menos.` : 'Ninguém mais revive nesta partida.';
    return `<h2>${esc(p.nome)}, ${p.idade} anos ${img(A.bandeira(p.nac), 'bandeira')} ${n.nome}</h2>${estado ? `<p>${estado}</p>` : ''}<dl>
      ${f ? linha(f.poder, f.texto) : ''}${linha(n.poder, n.texto)}
      ${linha('Itens', p.itens.map((id) => `${esc(M.carta(id).nome)} (+${M.carta(id).forca})`).join(', ') || 'Nenhum')}
      ${p.efeitos.length ? linha('Efeitos', p.efeitos.map((x) => `${x.n > 0 ? '+' : ''}${x.n} de força até a rodada ${x.ate}`).join(', ')) : ''}
      ${linha('Cartas na mão', p.mao.length)}</dl>`;
  }

  const emLinhas = (l) => l.map((r) => `<div class="${r.tipo}">${esc(r.texto)}</div>`).join('');
  const linhasDiario = (n) => emLinhas(e.registro.slice(-n));

  // ---------- Mão ----------
  const textoCarta = (c) => (c.tipo === 'item' ? `+${c.forca} de força. ${c.texto}` : c.texto);
  // O que o clique na carta faz, escrito na própria carta.
  function verboDaCarta(minhas) {
    const a = minhas[0];
    if (a.tipo === 'descartar') return 'Descartar';
    if (a.tipo === 'reforcar') return minhas.length > 1 ? 'Reforçar' : a.marmita ? 'Marmita: +2' : `Reforçar: +${M.carta(a.carta).n}`;
    if (M.carta(a.carta).tipo === 'item') return a.troca ? 'Trocar item' : 'Equipar';
    return 'Jogar';
  }
  function mao(p, acoes) {
    const minhaVez = !resultado && M.decisor(e) === p.id;
    const cartas = p.mao.map((id) => {
      const c = M.carta(id);
      const minhas = minhaVez ? acoes.filter((a) => a.carta === id) : [];
      const clique = acaoDe(() => {
        if (minhas.length === 1 && ['descartar', 'reforcar'].includes(minhas[0].tipo)) return faz(minhas[0]);
        cartaAberta = cartaAberta === id ? null : id;
        desenha();
      });
      return `<button type="button" ${clique} class="carta ${c.tipo} ${minhas.length ? '' : 'parada'} ${cartaAberta === id ? 'escolhida' : ''}" aria-pressed="${cartaAberta === id}" title="${esc(textoCarta(c))}">
        <span class="quadro">${img(icone(id), 'icone')}${c.forca || c.efeito === 'combate' ? `<span class="selo">${num('+' + (c.forca || c.n), '#ffffff')}</span>` : ''}</span><b>${esc(c.nome)}</b><span class="txt">${esc(textoCarta(c))}</span>${minhas.length ? `<span class="verbo">${verboDaCarta(minhas)}</span>` : ''}</button>`;
    }).join('');
    return `<section class="mao" aria-label="Mão de ${esc(p.nome)}">${cartas || `<p class="vazia">${esc(p.nome)} não tem cartas. Tesouros e monstros vencidos dão mais.</p>`}</section>`;
  }

  // ---------- Arena: o combate aparece no painel e o tabuleiro continua à vista ----------
  function arena() {
    const c = e.combate;
    let x = null;
    if (resultado) x = resultado;
    else if (c && e.fase === 'monstro') x = { tipo: 'monstro', a: e.vez, ajudantes: c.ajudantes.map((a) => a.id), monstro: c.monstro, ta: M.forcaDoGrupo(e), tb: M.forcaMonstro(e, c.monstro) };
    else if (c && e.fase === 'ajuda') { const q = M.decisor(e); x = { tipo: 'monstro', a: e.vez, ajudantes: c.ajudantes.map((a) => a.id).concat(q), monstro: c.monstro, ta: M.forcaDoGrupo(e) + M.forca(e, e.jogadores[q]), tb: M.forcaMonstro(e, c.monstro) }; }
    else if (e.fase === 'duelo') { const q = e.duelo.rival; x = { tipo: 'duelo', a: e.vez, b: q, ta: M.forca(e, e.jogadores[e.vez]) + e.duelo.bonus, tb: M.forca(e, e.jogadores[q]) }; }
    if (!x) return '';
    const setor = (x.setor || e.casas[e.jogadores[e.vez].pos - 1].setor) - 1;
    const time = [x.a].concat(x.ajudantes || []);
    const lado = (dentro, legenda, total, quem, d) => `<div class="lutador ${quem} ${resultado ? (x.vencedor === quem ? 'ganhou' : x.vencedor ? 'perdeu' : '') : ''}"><div class="corpos">${dentro}</div>
      <div class="placa"><b>${legenda}</b>${d ? img(A.dado(d), 'dadinho', 'dado ' + d) : ''}${num(total, quem === 'a' ? '#ffffff' : '#ffd257')}</div></div>`;
    const faixa = !resultado ? '' : !x.vencedor ? ['EMPATE!', 'prata'] : x.tipo === 'duelo' ? ['DUELO!', 'ouro'] : x.vencedor === 'a' ? ['VENCEU!', 'ouro'] : ['PERDEU!', 'sangue'];
    return `<div class="arena ${resultado ? 'golpe' : ''}" data-setor="${setor}">
      ${lado(time.map((id) => boneco(e.jogadores[id])).reverse().join(''), nome(x.a) + (time.length > 1 ? ` +${time.length - 1}` : ''), x.ta, 'a', x.da)}
      ${faixa ? img(A.titulo(faixa[0], faixa[1]), 'faixa', '') : ''}
      ${x.tipo === 'duelo' ? lado(boneco(e.jogadores[x.b], 'virado'), nome(x.b), x.tb, 'b', x.db) : lado(img(A.desenho(x.monstro, 'gosma'), 'bicho'), D.monstros[x.monstro].nome, x.tb, 'b')}</div>`;
  }

  // ---------- Painel: diz o que fazer agora ----------
  const oferta = (o) => (o === 'tesouro' ? '1 carta do tesouro' : o === 'carta' ? '1 carta sorteada da mão' : esc(M.carta(o).nome));
  function textoPunicao(x) {
    if (x.tipo === 'morte') return 'você morre';
    if (x.tipo === 'perdeItens') return x.n > 10 ? 'perde todos os itens' : `perde ${plural(x.n, 'item', 'itens')}`;
    if (x.tipo === 'perdeCartas') return `perde ${plural(x.n, 'carta', 'cartas')}`;
    if (x.tipo === 'idade') return `envelhece ${x.n} anos`;
    if (x.tipo === 'recua') return `recua ${x.n} casas`;
    return `fica com ${x.n} de força até o fim da próxima rodada`;
  }

  const PASSOS = [['Rolar', ['inicio']], ['Andar', ['andar']], ['Casa', ['monstro', 'ajuda', 'duelo']], ['Ação', ['acao', 'descartar']]];
  const passos = () => `<ol class="passos" aria-label="Etapas do turno">${PASSOS.map(([n, f]) => `<li ${f.includes(e.fase) ? 'aria-current="step"' : ''}>${n}</li>`).join('')}</ol>`;

  function moldaPainel(classe, luta, titulo, corpo, extra, botoesHtml) {
    return `<section class="painel ${classe} ${luta ? 'com-luta' : ''}" aria-live="polite">${luta}<div class="recado"><div class="chamada"><div><h2>${titulo}</h2>${corpo}</div>${extra}</div>${botoesHtml ? `<div class="botoes">${botoesHtml}</div>` : ''}</div></section>`;
  }

  function painel(acoes) {
    const luta = arena();
    if (resultado) {
      const auto = [resultado.a, resultado.b].concat(resultado.ajudantes || []).every((id) => id === undefined || !controla(id));
      return moldaPainel('minha', luta, resultado.tipo === 'duelo' ? 'Fim do duelo' : 'Fim do combate', `<div class="ultimas">${emLinhas(resultado.linhas.slice(1).slice(-3))}</div>`, '', auto ? '' : botao('Continuar', continua, 'principal'));
    }
    const p = e.jogadores[M.decisor(e)];
    const dado = e.fase === 'andar' && e.dado ? img(A.dado(e.dado), 'dado ' + (rolou ? 'rola' : ''), 'Dado: ' + e.dado) : '';
    if (online && !controla(p.id) && online.fora.includes(p.id) && !online.pilotos.includes(p.id)) {
      return moldaPainel('', luta, `${esc(p.nome)} caiu`, `<p>A partida espera a volta.${online.dono ? ' Se demorar, um robô pode jogar até lá.' : ''}</p>`, dado, online.dono ? botao('Pôr um robô no lugar', () => Rede.piloto(p.id)) : '');
    }
    if (!controla(p.id)) return moldaPainel('', luta, e.fase === 'ajuda' ? `${esc(p.nome)} decide se ajuda` : `Vez de ${esc(p.nome)}`, `<div class="ultimas">${linhasDiario(luta ? 2 : 4)}</div>`, dado, '');

    const de = (t) => acoes.filter((a) => a.tipo === t);
    const b = (a, rotulo, principal) => botao(rotulo, () => faz(a), principal ? 'principal' : '');
    const par = (t) => `<p>${t}</p>`;
    let titulo = '';
    let corpo = '';
    let h = '';

    if (e.fase === 'inicio') {
      const resta = M.estaminaMaxima(p) - p.turnosUsados;
      titulo = `Sua vez, ${esc(p.nome)}`;
      corpo = par(`Role o dado para andar. ${resta === 1 ? 'Este é seu último turno' : `Você ainda tem ${resta} turnos`} nesta rodada.`);
      h = b({ tipo: 'rolar' }, 'Rolar o dado', true) + (de('encerrar').length ? b({ tipo: 'encerrar' }, 'Parar por aqui (+1 carta)') : '');
    } else if (e.fase === 'andar') {
      titulo = `Ande até ${plural(e.dado, 'casa', 'casas')}`;
      corpo = par('Clique em uma casa iluminada do tabuleiro.');
      if (de('rerolar').length) h = b({ tipo: 'rerolar' }, 'Jeitinho: rolar de novo');
    } else if (e.fase === 'monstro') {
      const c = e.combate;
      const m = D.monstros[c.monstro];
      const pedidos = de('pedirAjuda');
      const ofertas = [...new Set(pedidos.map((a) => a.oferta))];
      titulo = m.coop && !c.ajudantes.length ? 'Este só cai com ajuda' : M.forcaDoGrupo(e) > M.forcaMonstro(e, c.monstro) ? 'Sua força já dá para vencer' : 'Sua força ainda não basta';
      corpo = par(`Vencer dá ${plural(m.tesouros, 'carta', 'cartas')}. Se perder, ${textoPunicao(m.punicao)}.`);
      if (ofertas.length) {
        corpo += '<p class="pedido">Para pedir ajuda, clique em um jogador iluminado.</p>';
      }
      h = b({ tipo: 'enfrentar' }, 'Enfrentar', true);
      if (ofertas.length) h += `<label class="recompensa">Quem ajudar ganha <select id="oferta">${ofertas.map((o) => `<option value="${o}" ${o === ofertaAtual ? 'selected' : ''}>${oferta(o)}</option>`).join('')}</select></label>`;
    } else if (e.fase === 'ajuda') {
      titulo = `${nome(e.vez)} pede sua ajuda`;
      corpo = par(`A conta já inclui sua força. Vencendo, você ganha ${oferta(e.combate.pedido.oferta)}. Perdendo, você perde um item ou uma carta.`);
      h = b({ tipo: 'aceitar' }, 'Ajudar', true) + b({ tipo: 'recusar' }, 'Recusar');
    } else if (e.fase === 'duelo') {
      titulo = `Duelo contra ${nome(e.duelo.rival)}`;
      corpo = par(`Cada um soma um dado à força, e o menor total morre.${de('reforcar').length ? ' Antes, clique nas cartas de reforço que quiser usar.' : ''}`);
      h = b({ tipo: 'duelar' }, 'Duelar', true);
    } else if (e.fase === 'descartar') {
      titulo = 'Mão cheia';
      corpo = par(`Descarte ${plural(p.mao.length - D.config.limiteMao, 'carta', 'cartas')}: clique nas que não quer.`);
    } else {
      titulo = 'Jogue uma carta ou termine o turno';
      const l = e.registro.slice(inicioDoPasso === null ? -1 : inicioDoPasso).slice(-2);
      corpo = `<div class="ultimas">${emLinhas(l)}</div>${de('espiar').length ? par('Você também pode clicar em uma casa fechada para espiar.') : ''}`;
      if (de('passar').length) h = b({ tipo: 'passar' }, 'Terminar o turno', true);
    }
    if (de('apoiar').length) corpo += par('Você não revive mais. Clique em um jogador vivo para apoiar.');

    // Carta escolhida: o painel explica, e as outras opções continuam no lugar.
    if (cartaAberta && p.mao.includes(cartaAberta)) {
      const c = M.carta(cartaAberta);
      const minhas = acoes.filter((a) => a.carta === cartaAberta);
      const comAlvo = minhas.some((a) => a.alvo !== undefined);
      const aviso = !minhas.length ? (c.efeito === 'combate' ? 'Só serve contra monstros e em duelos.' : 'Não dá para usar agora.')
        : comAlvo ? '<b>Clique em um jogador iluminado.</b>' : minhas[0].troca ? `<b>Você já tem ${D.config.limiteItens} itens. Qual sai?</b>` : '';
      titulo = esc(c.nome);
      corpo = par(`${minhas.length && minhas[0].troca ? `+${c.forca} de força.` : esc(textoCarta(c))} ${aviso}`);
      const rotulo = (a) => (a.tipo === 'reforcar' ? (a.marmita ? 'Pôr na marmita: +2' : `Reforçar: +${c.n}`) : a.troca ? `${esc(M.carta(a.troca).nome)} (+${M.carta(a.troca).forca})` : verboDaCarta(minhas));
      const usos = comAlvo ? '' : minhas.map((a) => b(a, rotulo(a), minhas.length === 1)).join('');
      if (usos) h = usos + h.replace('bt principal', 'bt');
    }
    return moldaPainel('minha', luta, titulo, passos() + corpo, dado, h);
  }

  // ---------- Telas que tomam o lugar da caverna ----------
  function escolha(acoes) {
    const p = e.jogadores[e.vez];
    if (!controla(p.id)) return `<section class="palco"><h2>${esc(p.nome)} está escolhendo</h2></section>`;
    return `<section class="palco"><h2>${esc(p.nome)}, quem vai entrar na caverna?</h2><div class="opcoes">${acoes.map((a) => {
      const f = M.faixa(a.idade);
      const n = D.nacionalidades[a.nac];
      return `<button type="button" class="opcao" ${acaoDe(() => faz(a))}><span class="vitrine">${img(A.explorador(f.id, CORES[p.id], p.id), 'boneco grande')}</span>
        <span class="quem"><b>${a.idade} anos</b> ${img(A.bandeira(a.nac), 'bandeira')} ${n.nome}</span>
        <span>Força ${f.forca}, estamina ${f.estamina}, ${f.cartas} cartas${f.itens ? ' e 1 item' : ''}</span>
        <span class="poder"><b>${f.poder}.</b> ${f.texto}</span><span class="poder"><b>${n.poder}.</b> ${n.texto}</span></button>`;
    }).join('')}</div></section>`;
  }

  function fim() {
    const v = e.jogadores[e.vencedor];
    return `<section class="palco vitoria"><i class="raios"></i>${Array.from({ length: 26 }, (_, i) => `<i class="confete" style="left:${(i * 37) % 100}%;background:${CORES[i % 6]};animation-delay:${((i * 13) % 17) / 10}s"></i>`).join('')}${img(A.titulo('VENCEU!', 'ouro'), 'faixa', '')}${boneco(v, 'enorme')}<h2>${esc(v.nome)} venceu com ${v.idade} anos</h2>
      <p>${e.motivoFim === 'último vivo' ? 'Foi quem restou com vida' : 'Levou o combate final'}, depois de ${plural(e.rodada, 'rodada', 'rodadas')} e ${plural(e.reinicios + 1, 'tabuleiro', 'tabuleiros')}.</p>
      ${e.mencoes.length ? `<p>Menção honrosa para ${e.mencoes.map(nome).join(', ')}, que apoiou do além.</p>` : ''}
      <div class="botoes">${!online ? botao('Nova partida', sai, 'principal') : online.dono ? botao('Jogar de novo com esta sala', () => Rede.deNovo(), 'principal') : ''}${botao('Ver o diário', () => { janela = 'diario'; desenha(); })}</div></section>`;
  }

  function sobreposta() {
    if (janela !== 'diario') return '';
    const fecha = () => { janela = null; desenha(); };
    const dentro = `<h2>Diário da expedição</h2><div class="registro" tabindex="0">${linhasDiario(200)}</div>`;
    return `<div class="veu" ${acaoDe(fecha)}></div><section class="janela" role="dialog" aria-modal="true">${dentro}${botao('Fechar', fecha, 'principal fechar')}</section>`;
  }

  // ---------- Desenho ----------
  function lugares() {
    const m = {};
    for (const x of app.querySelectorAll('.caverna [data-boneco]')) m[x.dataset.boneco] = x.getBoundingClientRect();
    return m;
  }

  function cenarios() {
    const secao = app.querySelector('.caverna');
    if (secao) Q.caverna(secao, e.casas, (e.enfeite || 0) + e.reinicios);
    const luta = app.querySelector('.arena');
    if (luta) Q.arena(luta, +luta.dataset.setor);
    const capa = app.querySelector('.capa');
    if (capa) Q.capa(capa);
  }

  function desenha() {
    const antes = lugares();
    const teclado = document.activeElement && app.contains(document.activeElement) && document.activeElement.matches(':focus-visible') && !document.activeElement.matches('input, select');
    botoes = [];
    if (!e) {
      const foco = document.activeElement && document.activeElement.id;
      app.innerHTML = online ? sala() : menu();
      if (foco && document.getElementById(foco)) document.getElementById(foco).focus();
      cenarios();
      return;
    }
    if (cortina) {
      app.innerHTML = `<main class="cortina">${boneco(e.jogadores[quemVe], 'enorme')}<h1>Passe o aparelho para ${nome(quemVe)}</h1><p>Os outros não podem olhar a tela.</p>${botao('Sou eu, pode mostrar', () => { cortina = false; desenha(); }, 'principal')}</main>`;
      return;
    }
    const id = resultado ? null : M.decisor(e);
    const humanoDecide = id !== null && controla(id) && !(online && online.caiu);
    const acoes = humanoDecide ? M.acoesLegais(e) : [];
    // Com várias pessoas, a mão só aparece para quem está decidindo.
    const mostraMao = quemVe !== null && (resultado || !['escolha', 'fim'].includes(e.fase)) && (online || humanos().length === 1 || humanoDecide);
    const vista = quemVe;
    if (!mostraMao) quemVe = null; // esconde também as casas espiadas
    const ev = e.evento ? D.eventos[e.evento] : null;
    const jogando = !!resultado || !['escolha', 'fim'].includes(e.fase);
    app.innerHTML = `<main class="jogo ${jogando ? '' : 'sem-mao'}">
      <header class="topo"><span class="marcas"><span>Rodada <b>${e.rodada}</b></span><span>Tabuleiro <b>${e.reinicios + 1}</b> de ${M.limiteReinicios(e) + 1}</span></span>
        <span class="evento">${online && online.caiu ? '<b>Conexão perdida.</b> Tentando voltar à sala.' : ev ? `<b>${ev.nome}.</b> ${ev.texto}` : 'A caverna ainda está quieta.'}</span>
        <label class="ritmo" ${online && !online.dono ? 'hidden' : ''}><span>Robôs</span> <select id="ritmo" aria-label="Ritmo dos robôs">${[[1800, 'devagar'], [900, 'normal'], [150, 'rápido']].map(([v, n]) => `<option value="${v}" ${v === espera ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        ${botao('Diário', () => { janela = 'diario'; desenha(); }, 'abre-diario')}${botao('Tela cheia', telaCheia, 'cheia')}${botao('Sair', sai)}</header>
      ${grupo(acoes)}
      ${jogando ? caverna(acoes) : e.fase === 'escolha' ? escolha(acoes) : fim()}
      <aside class="diario"><h2>Diário da expedição</h2><div class="registro" tabindex="0">${linhasDiario(80)}</div></aside>
      ${jogando ? `<div class="base">${painel(acoes)}${mostraMao ? mao(e.jogadores[vista], acoes) : '<section class="mao"></section>'}</div>` : ''}
      ${sobreposta()}</main>`;
    quemVe = vista;
    rolou = false;
    cenarios();
    for (const r of app.querySelectorAll('.registro')) r.scrollTop = r.scrollHeight;
    // Os bonecos andam de onde estavam até a casa nova, em passos de pixel art.
    if (!semMovimento.matches) {
      for (const x of app.querySelectorAll('.caverna [data-boneco]')) {
        const a = antes[x.dataset.boneco];
        const d = x.getBoundingClientRect();
        if (a && (Math.abs(a.left - d.left) > 30 || Math.abs(a.top - d.top) > 30)) {
          x.animate([{ transform: `translate(${a.left - d.left}px, ${a.top - d.top}px)` }, { transform: 'none' }], { duration: Math.min(420, espera), easing: 'steps(8, end)' });
        }
      }
    }
    if (teclado) { const f = app.querySelector('.janela .bt, .painel .bt, .casa.alvo, .palco button'); if (f) f.focus(); }
  }

  app.addEventListener('click', (ev) => {
    const alvo = ev.target.closest('[data-b]');
    // O balão de um jogador fecha com qualquer clique fora dele.
    const balao = typeof janela === 'number' && !ev.target.closest('.jog, .balao');
    if (balao) janela = null;
    if (alvo) botoes[+alvo.dataset.b]();
    else if (balao) desenha();
  });
  app.addEventListener('input', (ev) => {
    const d = ev.target.dataset;
    if (d.nome !== undefined) mesa[+d.nome].nome = ev.target.value;
    if (d.tipo !== undefined) mesa[+d.tipo].robo = ev.target.value === 'r';
    if (ev.target.id === 'ritmo') { espera = +ev.target.value; if (online) Rede.ritmo(espera); }
    if (ev.target.id === 'meu-nome') meuNome = ev.target.value;
    if (ev.target.id === 'codigo') codigo = ev.target.value;
    if (ev.target.id === 'versao-sala') Rede.versao(ev.target.value);
    if (ev.target.id === 'oferta') { ofertaAtual = ev.target.value; desenha(); }
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && janela !== null) { janela = null; desenha(); } });

  let ajuste = null;
  window.addEventListener('resize', () => { clearTimeout(ajuste); ajuste = setTimeout(cenarios, 80); });

  A.aplicaTexturas();
  desenha();
})();
