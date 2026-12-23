/*
 * DADOS DO JOGO: tudo aqui pode ser mudado sem mexer no motor.
 * Todos os números são provisórios até vocês jogarem.
 *
 * Punições possíveis (monstros e armadilhas):
 *   { tipo: 'morte' }
 *   { tipo: 'perdeItens', n: 1 }      n: 99 = todos
 *   { tipo: 'perdeCartas', n: 2 }
 *   { tipo: 'idade', n: 10 }          positivo envelhece, negativo rejuvenesce
 *   { tipo: 'recua', n: 3 }
 *   { tipo: 'forca', n: -2 }          dura até o fim da próxima rodada
 */
(function (raiz) {
  'use strict';

  const config = {
    minJogadores: 3,
    maxJogadores: 6,
    casasPorSetor: 10,
    setores: 3,
    idadeMinima: 18,
    idadeMaxima: 90,
    idadeMumia: 110,
    estaminaMumia: 3,
    limiteMao: 7,
    limiteItens: 3,
    dueloSoUmaVez: true, // true: cada casa de duelo vale uma vez por tabuleiro
    cartasTesouro: 2,
    cartasTesouroMumia: 1,
    forcaMonstroPorReinicio: 1,
    // Casas de tempo: um valor é sorteado a cada visita.
    tempoVivo: [-20, -10, 10, 20],
    tempoMumia: [-20],
    versoes: {
      normal: { nome: 'Normal', reinicios: 3 },
      longa: { nome: 'Longa', reinicios: 5 }
    }
  };

  // Quantas casas de cada tipo há em cada setor, do 1 ao 3 (cada soma deve dar casasPorSetor).
  // Mais casas de duelo deixam a partida mais curta.
  const casasDoSetor = [
    { monstro: 3, armadilha: 1, tesouro: 2, tempo: 2, evento: 1, duelo: 1, encontro: 0 },
    { monstro: 3, armadilha: 1, tesouro: 1, tempo: 2, evento: 1, duelo: 1, encontro: 1 },
    { monstro: 3, armadilha: 1, tesouro: 2, tempo: 2, evento: 1, duelo: 1, encontro: 0 }
  ];
  const tiposDeCasa = {
    monstro: { nome: 'Monstro' },
    armadilha: { nome: 'Armadilha' },
    tesouro: { nome: 'Tesouro' },
    tempo: { nome: 'Tempo' },
    evento: { nome: 'Evento' },
    duelo: { nome: 'Duelo' },
    encontro: { nome: 'Encontro' }
  };

  const faixas = [
    { id: 'jovem', nome: '18 a 29', de: 18, ate: 29, forca: 4, estamina: 4, cartas: 2, itens: 0, poder: 'Fôlego', texto: 'Soma 1 ao dado de movimento.' },
    { id: 'adulto', nome: '30 a 49', de: 30, ate: 49, forca: 5, estamina: 3, cartas: 3, itens: 0, poder: 'Auge', texto: 'Sem poder extra.' },
    { id: 'maduro', nome: '50 a 69', de: 50, ate: 69, forca: 3, estamina: 3, cartas: 4, itens: 1, poder: 'Experiência', texto: 'Compra 1 carta a mais em tesouros.' },
    { id: 'idoso', nome: '70 a 90', de: 70, ate: 90, forca: 2, estamina: 2, cartas: 5, itens: 1, poder: 'Sabedoria', texto: 'Olha uma casa fechada por rodada (usa a ação).' }
  ];

  const nacionalidades = {
    brasileira: { nome: 'Brasileira', poder: 'Jeitinho', texto: 'Rola de novo o dado de movimento uma vez por rodada.' },
    italiana: { nome: 'Italiana', poder: 'Marmita da nonna', texto: 'Descarta uma carta para ganhar 2 de força no combate.' },
    japonesa: { nome: 'Japonesa', poder: 'Pontualidade', texto: 'Se for o primeiro a encerrar a rodada, compra 1 carta.' },
    mexicana: { nome: 'Mexicana', poder: 'Pimenta', texto: 'Ignora a primeira armadilha de cada tabuleiro.' },
    alema: { nome: 'Alemã', poder: 'Engenharia', texto: 'Ganha 1 de força se tiver 2 ou mais itens.' },
    suica: { nome: 'Suíça', poder: 'Relógio', texto: 'O primeiro envelhecimento de cada rodada é 10 anos menor.' }
  };

  /*
   * Cartas. "copias" é quantas existem no baralho.
   * efeito: 'combate' (soma força em um combate), 'idade', 'roubaItem',
   *         'forca' (temporária), 'trocaLugar', 'trocaEvento', 'compra'
   * alvo: 'eu', 'qualquer', 'outro' ou 'outroVivo'
   */
  const cartas = {
    frigideira: { tipo: 'item', nome: 'Frigideira da vó', forca: 1, copias: 4, texto: 'Já viu coisa pior que monstro.' },
    lanterna: { tipo: 'item', nome: 'Lanterna sem pilha', forca: 1, copias: 3, texto: 'Serve para bater.' },
    capacete: { tipo: 'item', nome: 'Capacete de obra', forca: 1, copias: 3, texto: 'Obra parada desde 1987.' },
    guardachuva: { tipo: 'item', nome: 'Guarda-chuva pontudo', forca: 2, copias: 3, texto: 'Não chove na caverna. Ainda bem.' },
    chinelo: { tipo: 'item', nome: 'Chinelo teleguiado', forca: 2, copias: 3, texto: 'Nunca errou um alvo.' },
    picareta: { tipo: 'item', nome: 'Picareta de verdade', forca: 2, copias: 2, texto: 'O único item que faz sentido aqui.' },
    espada: { tipo: 'item', nome: 'Espada do museu', forca: 3, copias: 2, texto: 'Tinha uma placa de "não tocar".' },

    grito: { tipo: 'poder', nome: 'Grito de guerra', efeito: 'combate', n: 2, copias: 4, texto: 'Soma 2 de força em um combate.' },
    cafe: { tipo: 'poder', nome: 'Café triplo', efeito: 'combate', n: 3, copias: 3, texto: 'Soma 3 de força em um combate.' },
    panico: { tipo: 'poder', nome: 'Força do pânico', efeito: 'combate', n: 5, copias: 1, texto: 'Soma 5 de força em um combate.' },
    maoleve: { tipo: 'poder', nome: 'Mão leve', efeito: 'roubaItem', alvo: 'outroVivo', copias: 3, texto: 'Pega um item sorteado de outro jogador.' },
    caimbra: { tipo: 'poder', nome: 'Cãibra traiçoeira', efeito: 'forca', n: -2, alvo: 'outroVivo', copias: 3, texto: 'O alvo perde 2 de força até o fim da próxima rodada.' },
    alongamento: { tipo: 'poder', nome: 'Alongamento', efeito: 'forca', n: 2, alvo: 'eu', copias: 2, texto: 'Ganhe 2 de força até o fim da próxima rodada.' },
    licenca: { tipo: 'poder', nome: 'Dá licença?', efeito: 'trocaLugar', alvo: 'outro', copias: 2, texto: 'Troque de lugar com outro jogador.' },
    achados: { tipo: 'poder', nome: 'Achados e perdidos', efeito: 'compra', n: 2, copias: 3, texto: 'Compre 2 cartas.' },

    creme: { tipo: 'tempo', nome: 'Creme anti-idade', efeito: 'idade', n: -10, alvo: 'qualquer', copias: 5, texto: 'Um jogador rejuvenesce 10 anos.' },
    fonte: { tipo: 'tempo', nome: 'Fonte da juventude', efeito: 'idade', n: -20, alvo: 'qualquer', copias: 3, texto: 'Um jogador rejuvenesce 20 anos.' },
    boletos: { tipo: 'tempo', nome: 'Boletos atrasados', efeito: 'idade', n: 10, alvo: 'qualquer', copias: 4, texto: 'Um jogador envelhece 10 anos.' },
    fila: { tipo: 'tempo', nome: 'Fila do cartório', efeito: 'idade', n: 20, alvo: 'qualquer', copias: 3, texto: 'Um jogador envelhece 20 anos.' },

    virada: { tipo: 'evento', nome: 'A caverna mudou de ideia', efeito: 'trocaEvento', copias: 2, texto: 'Troque o evento atual por outro sorteado.' }
  };

  /*
   * Monstros. setor: 1, 2 ou 3. coop: true = precisa de pelo menos um ajudante.
   * tesouros: cartas ganhas ao vencer.
   */
  const monstros = {
    morcego: { nome: 'Morcego com sono', setor: 1, forca: 3, tesouros: 1, punicao: { tipo: 'recua', n: 2 } },
    gosma: { nome: 'Gosma carente', setor: 1, forca: 4, tesouros: 1, punicao: { tipo: 'perdeCartas', n: 1 } },
    sindico: { nome: 'Síndico da caverna', setor: 1, forca: 5, tesouros: 2, punicao: { tipo: 'perdeItens', n: 1 } },
    aranha: { nome: 'Aranha tricoteira', setor: 1, forca: 6, tesouros: 2, punicao: { tipo: 'idade', n: 10 } },

    esqueleto: { nome: 'Esqueleto sem noção', setor: 2, forca: 6, tesouros: 2, punicao: { tipo: 'forca', n: -2 } },
    cobrador: { nome: 'Cobrador eterno', setor: 2, forca: 7, tesouros: 2, punicao: { tipo: 'perdeItens', n: 99 } },
    troll: { nome: 'Troll de comentários', setor: 2, forca: 8, tesouros: 2, punicao: { tipo: 'morte' } },
    gemeas: { nome: 'Gêmeas do eco', setor: 2, forca: 9, tesouros: 3, coop: true, punicao: { tipo: 'perdeCartas', n: 3 } },

    relojoeiro: { nome: 'Relojoeiro maluco', setor: 3, forca: 8, tesouros: 2, punicao: { tipo: 'idade', n: 30 } },
    minotauro: { nome: 'Minotauro perdido', setor: 3, forca: 9, tesouros: 2, punicao: { tipo: 'morte' } },
    dragao: { nome: 'Dragão aposentado', setor: 3, forca: 11, tesouros: 3, punicao: { tipo: 'morte' } },
    hidra: { nome: 'Hidra em reunião', setor: 3, forca: 12, tesouros: 4, coop: true, punicao: { tipo: 'perdeItens', n: 99 } }
  };

  const armadilhas = {
    buraco: { nome: 'Buraco disfarçado de tapete', punicao: { tipo: 'recua', n: 3 } },
    cola: { nome: 'Chão de cola', punicao: { tipo: 'forca', n: -1 } },
    gas: { nome: 'Gás do envelhecimento', punicao: { tipo: 'idade', n: 10 } },
    pombo: { nome: 'Pombo ladrão', punicao: { tipo: 'perdeCartas', n: 1 } },
    ima: { nome: 'Ímã gigante', punicao: { tipo: 'perdeItens', n: 1 } }
  };

  /*
   * Eventos: um fica ativo por vez.
   * Duradouros: forcaFaixa, monstros, movimento, semItens
   * Imediatos: idadeVivos, idadeMumias, compraTodos
   */
  const eventos = {
    calmaria: { nome: 'Calmaria suspeita', texto: 'Nada acontece. Desconfie.' },
    academia: { nome: 'Academia subterrânea', texto: 'Quem tem de 18 a 29 anos ganha 1 de força.', forcaFaixa: { jovem: 1 } },
    crise: { nome: 'Crise da meia-idade', texto: 'Quem tem de 30 a 49 anos perde 2 de força.', forcaFaixa: { adulto: -2 } },
    bingo: { nome: 'Bingo na caverna', texto: 'Quem tem 50 anos ou mais ganha 2 de força.', forcaFaixa: { maduro: 2, idoso: 2 } },
    luacheia: { nome: 'Lua cheia (dá para ver?)', texto: 'Monstros ganham 2 de força.', monstros: 2 },
    greve: { nome: 'Greve dos monstros', texto: 'Monstros perdem 2 de força.', monstros: -2 },
    lama: { nome: 'Lama até o joelho', texto: 'O dado de movimento vale 2 a menos (mínimo 1).', movimento: -2 },
    ladeira: { nome: 'Ladeira abaixo', texto: 'O dado de movimento vale 1 a mais.', movimento: 1 },
    ferrugem: { nome: 'Ferrugem relâmpago', texto: 'Itens não dão força.', semItens: true },
    ventovelho: { nome: 'Vento da velhice', texto: 'Todos os vivos envelhecem 10 anos.', idadeVivos: 10 },
    ventonovo: { nome: 'Vento da juventude', texto: 'Todos rejuvenescem 10 anos, até as múmias.', idadeVivos: -10, idadeMumias: -10 },
    promocao: { nome: 'Queima de estoque', texto: 'Todos compram 1 carta.', compraTodos: 1 }
  };

  raiz.Dados = { config, casasDoSetor, tiposDeCasa, faixas, nacionalidades, cartas, monstros, armadilhas, eventos };
})(typeof globalThis !== 'undefined' ? globalThis : this);
