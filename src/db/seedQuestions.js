import { EXTRA_SEED_QUESTIONS } from './seedQuestionsExtra.js';
import { PACK3_SEED_QUESTIONS } from './seedQuestionsPack3.js';
import { PACK4_SEED_QUESTIONS } from './seedQuestionsPack4.js';
import { PACK5_SEED_QUESTIONS } from './seedQuestionsPack5.js';
import { PACK6_SEED_QUESTIONS } from './seedQuestionsPack6.js';
import { PACK7_SEED_QUESTIONS } from './seedQuestionsPack7.js';
import { GCM_PART1_SEED_QUESTIONS } from './seedQuestionsGcmPart1.js';
import { GCM_PART2_SEED_QUESTIONS } from './seedQuestionsGcmPart2.js';
import { CF88_PART1_SEED_QUESTIONS } from './seedQuestionsCf88Part1.js';
import { CF88_PART2_SEED_QUESTIONS } from './seedQuestionsCf88Part2.js';
import { ETICA_PART1_SEED_QUESTIONS } from './seedQuestionsEticaPart1.js';
import { ETICA_PART2_SEED_QUESTIONS } from './seedQuestionsEticaPart2.js';
import { LOM_SALVADOR_SEED_QUESTIONS } from './seedQuestionsLomSalvador.js';
import { DESARMAMENTO_SEED_QUESTIONS } from './seedQuestionsDesarmamento.js';
import { MARIA_PENHA_SEED_QUESTIONS } from './seedQuestionsMariaPenha.js';
import { DROGAS_SEED_QUESTIONS } from './seedQuestionsDrogas.js';
import { ABUSO_SEED_QUESTIONS } from './seedQuestionsAbuso.js';
import { CRIME_ORG_SEED_QUESTIONS } from './seedQuestionsCrimeOrg.js';
import { NR23_SEED_QUESTIONS } from './seedQuestionsNr23.js';

export const CATEGORIES = [
  'Conhecimentos Gerais',
  'História',
  'Ciência',
  'Cultura Pop',
  'Games',
  'Geografia',
  'Estatuto das GCM (Lei 13.022)',
  'Constituição Federal (CF/88)',
  'Código de Ética (Dec. 1.171)',
  'LOM de Salvador',
  'Estatuto do Desarmamento (Lei 10.826)',
  'Lei Maria da Penha (Lei 11.340)',
  'Lei de Drogas (Lei 11.343)',
  'Abuso de Autoridade (Lei 13.869)',
  'Combate ao Crime Organizado (Lei 15.358)',
  'NR-23 (Proteção Contra Incêndios)',
];

const BASE_SEED_QUESTIONS = [
  // ======================== CONHECIMENTOS GERAIS (15) ========================
  // Difficulty 1
  {
    category: 'Conhecimentos Gerais',
    difficulty: 1,
    prompt: 'Quantos dias tem um ano bissexto?',
    options: ['364', '365', '366', '367'],
    correctIndex: 2,
    explanation: 'Um ano bissexto possui 366 dias, com a adição do dia 29 de fevereiro.',
  },
  {
    category: 'Conhecimentos Gerais',
    difficulty: 1,
    prompt: 'Qual é o idioma oficial do Brasil?',
    options: ['Espanhol', 'Português', 'Francês', 'Italiano'],
    correctIndex: 1,
    explanation: 'O português é o único idioma oficial da República Federativa do Brasil.',
  },
  {
    category: 'Conhecimentos Gerais',
    difficulty: 1,
    prompt: 'Quantos minutos existem em duas horas?',
    options: ['60', '90', '120', '150'],
    correctIndex: 2,
    explanation: 'Cada hora tem 60 minutos, portanto duas horas equivalem a 120 minutos.',
  },
  // Difficulty 2
  {
    category: 'Conhecimentos Gerais',
    difficulty: 2,
    prompt: 'Qual é a moeda oficial do Japão?',
    options: ['Won', 'Yuan', 'Iene', 'Baht'],
    correctIndex: 2,
    explanation: 'O iene (JPY) é a moeda oficial do Japão desde 1871.',
  },
  {
    category: 'Conhecimentos Gerais',
    difficulty: 2,
    prompt: 'Quantas casas possui um tabuleiro tradicional de xadrez?',
    options: ['48', '64', '81', '100'],
    correctIndex: 1,
    explanation: 'O tabuleiro de xadrez tem 8 fileiras por 8 colunas, totalizando 64 casas.',
  },
  {
    category: 'Conhecimentos Gerais',
    difficulty: 2,
    prompt: 'Qual instrumento musical possui 88 teclas em seu formato padrão moderno?',
    options: ['Acordeão', 'Cravo', 'Piano', 'Órgão de tubos'],
    correctIndex: 2,
    explanation: 'O piano moderno padrão possui 88 teclas: 52 brancas e 36 pretas.',
  },
  // Difficulty 3
  {
    category: 'Conhecimentos Gerais',
    difficulty: 3,
    prompt: 'Qual é o significado da sigla ONU?',
    options: [
      'Organização das Nações Unidas',
      'Ordem Nacional Universal',
      'Organização de Negócios Unidos',
      'Observatório das Nações Unidas',
    ],
    correctIndex: 0,
    explanation: 'ONU significa Organização das Nações Unidas, fundada em 1945.',
  },
  {
    category: 'Conhecimentos Gerais',
    difficulty: 3,
    prompt: 'Na bandeira do Brasil, qual é a frase escrita na faixa branca central?',
    options: [
      'Independência ou Morte',
      'Ordem e Progresso',
      'Liberdade e Justiça',
      'Paz e Prosperidade',
    ],
    correctIndex: 1,
    explanation: 'A frase "Ordem e Progresso" foi inspirada no lema positivista de Auguste Comte.',
  },
  {
    category: 'Conhecimentos Gerais',
    difficulty: 3,
    prompt: 'Em que país surgiu o alfabeto braille?',
    options: ['Alemanha', 'Inglaterra', 'França', 'Itália'],
    correctIndex: 2,
    explanation: 'O sistema foi criado na França por Louis Braille no início do século XIX.',
  },
  // Difficulty 4
  {
    category: 'Conhecimentos Gerais',
    difficulty: 4,
    prompt: 'Qual é o nome do tratado internacional que criou a União Europeia em 1992?',
    options: [
      'Tratado de Versalhes',
      'Tratado de Maastricht',
      'Tratado de Tordesilhas',
      'Tratado de Westfália',
    ],
    correctIndex: 1,
    explanation: 'O Tratado de Maastricht foi assinado em 1992 e estabeleceu formalmente a União Europeia.',
  },
  {
    category: 'Conhecimentos Gerais',
    difficulty: 4,
    prompt: 'Qual destas obras foi escrita por Machado de Assis?',
    options: ['O Cortiço', 'Dom Casmurro', 'Vidas Secas', 'Grande Sertão: Veredas'],
    correctIndex: 1,
    explanation: 'Dom Casmurro, publicado em 1899, é um dos romances mais célebres de Machado de Assis.',
  },
  {
    category: 'Conhecimentos Gerais',
    difficulty: 4,
    prompt: 'Qual é a unidade de medida usada no Sistema Internacional para intensidade luminosa?',
    options: ['Lúmen', 'Lux', 'Candela', 'Watt'],
    correctIndex: 2,
    explanation: 'A candela (cd) é a unidade de base do SI para medir intensidade luminosa.',
  },
  // Difficulty 5
  {
    category: 'Conhecimentos Gerais',
    difficulty: 5,
    prompt: 'Qual foi o primeiro país do mundo a adotar o sufrágio feminino em eleições nacionais?',
    options: ['Finlândia', 'Nova Zelândia', 'Suécia', 'Austrália'],
    correctIndex: 1,
    explanation: 'A Nova Zelândia concedeu às mulheres o direito ao voto em eleições nacionais em 1893.',
  },
  {
    category: 'Conhecimentos Gerais',
    difficulty: 5,
    prompt: 'Qual é o nome do algoritmo de consenso originalmente introduzido pelo Bitcoin?',
    options: [
      'Proof of Stake',
      'Proof of Work',
      'Delegated Proof of Stake',
      'Practical Byzantine Fault Tolerance',
    ],
    correctIndex: 1,
    explanation: 'O Bitcoin utiliza Proof of Work (Prova de Trabalho) com a função hash SHA-256.',
  },
  {
    category: 'Conhecimentos Gerais',
    difficulty: 5,
    prompt: 'Quem projetou o Museu de Arte Contemporânea de Niterói (MAC)?',
    options: ['Lúcio Costa', 'Paulo Mendes da Rocha', 'Oscar Niemeyer', 'Ruy Ohtake'],
    correctIndex: 2,
    explanation: 'O MAC de Niterói, inaugurado em 1996, foi projetado pelo arquiteto Oscar Niemeyer.',
  },

  // ======================== HISTÓRIA (15) ========================
  // Difficulty 1
  {
    category: 'História',
    difficulty: 1,
    prompt: 'Em que ano foi proclamada a Independência do Brasil?',
    options: ['1500', '1808', '1822', '1889'],
    correctIndex: 2,
    explanation: 'A Independência do Brasil foi proclamada por Dom Pedro I em 7 de setembro de 1822.',
  },
  {
    category: 'História',
    difficulty: 1,
    prompt: 'Qual navegador português liderou a esquadra que chegou ao Brasil em 1500?',
    options: ['Vasco da Gama', 'Pedro Álvares Cabral', 'Fernão de Magalhães', 'Bartolomeu Dias'],
    correctIndex: 1,
    explanation: 'Pedro Álvares Cabral comandava a expedição que aportou em Porto Seguro em abril de 1500.',
  },
  {
    category: 'História',
    difficulty: 1,
    prompt: 'Em que continente surgiram as pirâmides de Gizé?',
    options: ['Ásia', 'Europa', 'África', 'América'],
    correctIndex: 2,
    explanation: 'As pirâmides de Gizé ficam no Egito, localizado no nordeste do continente africano.',
  },
  // Difficulty 2
  {
    category: 'História',
    difficulty: 2,
    prompt: 'Qual evento marcou o fim da monarquia no Brasil em 1889?',
    options: [
      'Abolição da Escravatura',
      'Proclamação da República',
      'Revolução de 1930',
      'Inconfidência Mineira',
    ],
    correctIndex: 1,
    explanation: 'A Proclamação da República ocorreu em 15 de novembro de 1889, liderada por Deodoro da Fonseca.',
  },
  {
    category: 'História',
    difficulty: 2,
    prompt: 'Em que ano terminou a Segunda Guerra Mundial?',
    options: ['1939', '1942', '1945', '1950'],
    correctIndex: 2,
    explanation: 'A Segunda Guerra Mundial terminou em 1945, após a rendição da Alemanha e do Japão.',
  },
  {
    category: 'História',
    difficulty: 2,
    prompt: 'Quem assinou a Lei Áurea em 1888, abolindo a escravidão no Brasil?',
    options: ['Dom Pedro II', 'Princesa Isabel', 'Marechal Deodoro', 'José Bonifácio'],
    correctIndex: 1,
    explanation: 'A Princesa Isabel assinou a Lei Áurea em 13 de maio de 1888, durante a regência.',
  },
  // Difficulty 3
  {
    category: 'História',
    difficulty: 3,
    prompt: 'Qual império antigo era governado por Júlio César como ditador perpétuo antes da era imperial?',
    options: ['Império Persa', 'Império Otomano', 'República Romana', 'Império Macedônico'],
    correctIndex: 2,
    explanation: 'Júlio César foi líder político e militar nos anos finais da República Romana, assassinado em 44 a.C.',
  },
  {
    category: 'História',
    difficulty: 3,
    prompt: 'Em que ano caiu o Muro de Berlim?',
    options: ['1985', '1989', '1991', '1993'],
    correctIndex: 1,
    explanation: 'O Muro de Berlim caiu em 9 de novembro de 1989, simbolizando o fim da Guerra Fria.',
  },
  {
    category: 'História',
    difficulty: 3,
    prompt: 'Qual foi o principal objetivo das Grandes Navegações portuguesas no século XV?',
    options: [
      'Descobrir a Antártida',
      'Encontrar uma rota marítima para as Índias',
      'Colonizar a Austrália',
      'Construir o Canal de Suez',
    ],
    correctIndex: 1,
    explanation: 'Portugal buscava uma rota marítima própria até as Índias para o comércio de especiarias.',
  },
  // Difficulty 4
  {
    category: 'História',
    difficulty: 4,
    prompt: 'Quem foi o líder da Revolta dos Palmares que se tornou símbolo da resistência negra no Brasil?',
    options: ['Tiradentes', 'Zumbi dos Palmares', 'Duque de Caxias', 'Antônio Conselheiro'],
    correctIndex: 1,
    explanation: 'Zumbi foi o último e mais célebre líder do Quilombo dos Palmares no século XVII.',
  },
  {
    category: 'História',
    difficulty: 4,
    prompt: 'Em que cidade foi assinada a Declaração de Independência dos Estados Unidos em 1776?',
    options: ['Nova York', 'Boston', 'Filadélfia', 'Washington'],
    correctIndex: 2,
    explanation: 'O documento foi aprovado pelo Congresso Continental na Filadélfia em 4 de julho de 1776.',
  },
  {
    category: 'História',
    difficulty: 4,
    prompt: 'Qual civilização pré-colombiana construiu a cidade de Machu Picchu?',
    options: ['Asteca', 'Maia', 'Inca', 'Olmeca'],
    correctIndex: 2,
    explanation: 'Machu Picchu foi erguida pelo Império Inca no século XV, nos Andes peruanos.',
  },
  // Difficulty 5
  {
    category: 'História',
    difficulty: 5,
    prompt: 'Qual batalha naval de 1805 consolidou a supremacia marítima britânica sobre Napoleão Bonaparte?',
    options: [
      'Batalha de Waterloo',
      'Batalha de Trafalgar',
      'Batalha de Lepanto',
      'Batalha de Austerlitz',
    ],
    correctIndex: 1,
    explanation: 'Na Batalha de Trafalgar, a frota britânica do almirante Nelson derrotou a armada franco-espanhola.',
  },
  {
    category: 'História',
    difficulty: 5,
    prompt: 'Qual foi o nome do código de leis babilônico gravado em pedra por volta de 1750 a.C.?',
    options: [
      'Lei das Doze Tábuas',
      'Código de Hamurabi',
      'Código de Justiniano',
      'Éditos de Asoka',
    ],
    correctIndex: 1,
    explanation: 'O Código de Hamurabi é um dos conjuntos de leis escritas mais antigos preservados da história.',
  },
  {
    category: 'História',
    difficulty: 5,
    prompt: 'Qual tratado de 1750 substituiu o Tratado de Tordesilhas na definição das fronteiras da América do Sul?',
    options: [
      'Tratado de Madri',
      'Tratado de Utrecht',
      'Tratado de Methuen',
      'Tratado de Petrópolis',
    ],
    correctIndex: 0,
    explanation: 'O Tratado de Madri aplicou o princípio do uti possidetis, ampliando oficialmente o território brasileiro.',
  },

  // ======================== CIÊNCIA (15) ========================
  // Difficulty 1
  {
    category: 'Ciência',
    difficulty: 1,
    prompt: 'Qual é a fórmula química da água?',
    options: ['CO2', 'H2O', 'O2', 'NaCl'],
    correctIndex: 1,
    explanation: 'Cada molécula de água é composta por dois átomos de hidrogênio e um de oxigênio (H2O).',
  },
  {
    category: 'Ciência',
    difficulty: 1,
    prompt: 'Qual planeta do Sistema Solar é conhecido como o Planeta Vermelho?',
    options: ['Vênus', 'Marte', 'Júpiter', 'Saturno'],
    correctIndex: 1,
    explanation: 'Marte tem coloração avermelhada devido à presença de óxido de ferro em sua superfície.',
  },
  {
    category: 'Ciência',
    difficulty: 1,
    prompt: 'Qual órgão do corpo humano é responsável por bombear o sangue?',
    options: ['Pulmão', 'Fígado', 'Coração', 'Rim'],
    correctIndex: 2,
    explanation: 'O coração impulsiona o sangue pelo sistema circulatório levando oxigênio e nutrientes às células.',
  },
  // Difficulty 2
  {
    category: 'Ciência',
    difficulty: 2,
    prompt: 'Qual gás as plantas absorvem principalmente durante a fotossíntese?',
    options: ['Oxigênio', 'Nitrogênio', 'Dióxido de carbono', 'Hélio'],
    correctIndex: 2,
    explanation: 'Na fotossíntese, as plantas usam luz solar, água e CO2 para produzir glicose e liberar oxigênio.',
  },
  {
    category: 'Ciência',
    difficulty: 2,
    prompt: 'Qual é o símbolo químico do elemento ouro na Tabela Periódica?',
    options: ['Ag', 'Au', 'Fe', 'Cu'],
    correctIndex: 1,
    explanation: 'O símbolo Au vem do latim "aurum", que significa ouro.',
  },
  {
    category: 'Ciência',
    difficulty: 2,
    prompt: 'Qual é o maior planeta do Sistema Solar?',
    options: ['Saturno', 'Netuno', 'Júpiter', 'Urano'],
    correctIndex: 2,
    explanation: 'Júpiter é o maior planeta do Sistema Solar tanto em massa quanto em diâmetro.',
  },
  // Difficulty 3
  {
    category: 'Ciência',
    difficulty: 3,
    prompt: 'Qual partícula subatômica possui carga elétrica negativa?',
    options: ['Próton', 'Nêutron', 'Elétron', 'Fóton'],
    correctIndex: 2,
    explanation: 'Elétrons têm carga negativa, prótons têm carga positiva e nêutrons são eletricamente neutros.',
  },
  {
    category: 'Ciência',
    difficulty: 3,
    prompt: 'Qual cientista formulou a teoria da seleção natural publicada em "A Origem das Espécies"?',
    options: ['Gregor Mendel', 'Charles Darwin', 'Louis Pasteur', 'Isaac Newton'],
    correctIndex: 1,
    explanation: 'Charles Darwin publicou "A Origem das Espécies" em 1859, revolucionando a biologia.',
  },
  {
    category: 'Ciência',
    difficulty: 3,
    prompt: 'Qual é a velocidade aproximada da luz no vácuo?',
    options: ['300 km/s', '3.000 km/s', '30.000 km/s', '300.000 km/s'],
    correctIndex: 3,
    explanation: 'A luz viaja no vácuo a aproximadamente 299.792 km/s (cerca de 300.000 km/s).',
  },
  // Difficulty 4
  {
    category: 'Ciência',
    difficulty: 4,
    prompt: 'Qual organela celular é responsável pela produção da maior parte do ATP na respiração aeróbica?',
    options: ['Ribossomo', 'Mitocôndria', 'Complexo de Golgi', 'Lisossomo'],
    correctIndex: 1,
    explanation: 'As mitocôndrias geram energia química em forma de ATP através da respiração celular.',
  },
  {
    category: 'Ciência',
    difficulty: 4,
    prompt: 'Quem foi a primeira pessoa a ganhar dois Prêmios Nobel em áreas científicas distintas?',
    options: ['Albert Einstein', 'Marie Curie', 'Linus Pauling', 'Richard Feynman'],
    correctIndex: 1,
    explanation: 'Marie Curie venceu o Nobel de Física em 1903 e o Nobel de Química em 1911.',
  },
  {
    category: 'Ciência',
    difficulty: 4,
    prompt: 'Qual é o número atômico do carbono?',
    options: ['4', '6', '8', '12'],
    correctIndex: 1,
    explanation: 'O carbono possui 6 prótons em seu núcleo, o que define seu número atômico como 6.',
  },
  // Difficulty 5
  {
    category: 'Ciência',
    difficulty: 5,
    prompt: 'Qual lei da termodinâmica afirma que a entropia de um sistema isolado nunca diminui?',
    options: ['Lei Zero', 'Primeira Lei', 'Segunda Lei', 'Terceira Lei'],
    correctIndex: 2,
    explanation: 'A Segunda Lei da Termodinâmica estabelece o aumento da entropia em processos espontâneos.',
  },
  {
    category: 'Ciência',
    difficulty: 5,
    prompt: 'Qual molécula transporta aminoácidos até o ribossomo durante a síntese proteica?',
    options: ['DNA polimerase', 'RNA mensageiro (mRNA)', 'RNA transportador (tRNA)', 'RNA ribossômico (rRNA)'],
    correctIndex: 2,
    explanation: 'O tRNA carrega aminoácidos específicos e pareia seu anticódon ao códon do mRNA no ribossomo.',
  },
  {
    category: 'Ciência',
    difficulty: 5,
    prompt: 'Qual é o nome do limite gravitacional ao redor de um buraco negro além do qual nem a luz escapa?',
    options: ['Limite de Chandrasekhar', 'Horizonte de eventos', 'Raio de Roche', 'Esfera de Dyson'],
    correctIndex: 1,
    explanation: 'O horizonte de eventos define a fronteira sem retorno ao redor de um buraco negro.',
  },

  // ======================== CULTURA POP (15) ========================
  // Difficulty 1
  {
    category: 'Cultura Pop',
    difficulty: 1,
    prompt: 'Qual é o nome do bruxo protagonista da saga literária criada por J. K. Rowling?',
    options: ['Frodo Bolseiro', 'Harry Potter', 'Percy Jackson', 'Luke Skywalker'],
    correctIndex: 1,
    explanation: 'Harry Potter é o jovem bruxo de Hogwarts que protagoniza os sete livros da série.',
  },
  {
    category: 'Cultura Pop',
    difficulty: 1,
    prompt: 'Qual super-herói da DC Comics é conhecido como o "Cavaleiro das Trevas"?',
    options: ['Superman', 'Flash', 'Batman', 'Aquaman'],
    correctIndex: 2,
    explanation: 'Batman, alter ego de Bruce Wayne, é o vigilante de Gotham City conhecido como Cavaleiro das Trevas.',
  },
  {
    category: 'Cultura Pop',
    difficulty: 1,
    prompt: 'Qual estúdio de animação criou o personagem Mickey Mouse?',
    options: ['DreamWorks', 'Disney', 'Pixar', 'Illumination'],
    correctIndex: 1,
    explanation: 'Mickey Mouse foi criado por Walt Disney e Ub Iwerks em 1928, estreando em Steamboat Willie.',
  },
  // Difficulty 2
  {
    category: 'Cultura Pop',
    difficulty: 2,
    prompt: 'Qual banda britânica lançou o álbum clássico "Abbey Road" em 1969?',
    options: ['The Rolling Stones', 'Queen', 'The Beatles', 'Pink Floyd'],
    correctIndex: 2,
    explanation: 'Abbey Road é o décimo primeiro álbum de estúdio dos Beatles, famoso pela foto na faixa de pedestres.',
  },
  {
    category: 'Cultura Pop',
    difficulty: 2,
    prompt: 'Na série "Stranger Things", como se chama a dimensão sombria paralela?',
    options: ['Mundo Invertido', 'Terra Média', 'Zona Fantasma', 'Submundo'],
    correctIndex: 0,
    explanation: 'No Brasil, "The Upside Down" foi traduzido oficialmente como Mundo Invertido.',
  },
  {
    category: 'Cultura Pop',
    difficulty: 2,
    prompt: 'Qual filme da Pixar conta a história de brinquedos que ganham vida quando humanos não estão olhando?',
    options: ['Monstros S.A.', 'Toy Story', 'Procurando Nemo', 'Divertida Mente'],
    correctIndex: 1,
    explanation: 'Toy Story (1995) foi o primeiro longa-metragem totalmente animado por computador da história.',
  },
  // Difficulty 3
  {
    category: 'Cultura Pop',
    difficulty: 3,
    prompt: 'Quem dirigiu o filme brasileiro "Cidade de Deus" (2002)?',
    options: ['Walter Salles', 'José Padilha', 'Fernando Meirelles', 'Kleber Mendonça Filho'],
    correctIndex: 2,
    explanation: 'Cidade de Deus foi dirigido por Fernando Meirelles e codirigido por Kátia Lund.',
  },
  {
    category: 'Cultura Pop',
    difficulty: 3,
    prompt: 'Qual mangá criado por Eiichiro Oda acompanha Monkey D. Luffy em busca de um tesouro lendário?',
    options: ['Naruto', 'Bleach', 'One Piece', 'Dragon Ball'],
    correctIndex: 2,
    explanation: 'One Piece é publicado desde 1997 e se tornou o mangá mais vendido da história.',
  },
  {
    category: 'Cultura Pop',
    difficulty: 3,
    prompt: 'Em "O Senhor dos Anéis", qual é o nome da montanha onde o Um Anel precisa ser destruído?',
    options: ['Montanha Solitária', 'Montanha da Perdição', 'Monte Olimpo', 'Caradhras'],
    correctIndex: 1,
    explanation: 'O Um Anel foi forjado por Sauron na Montanha da Perdição (Mount Doom), em Mordor.',
  },
  // Difficulty 4
  {
    category: 'Cultura Pop',
    difficulty: 4,
    prompt: 'Qual filme sul-coreano venceu o Oscar de Melhor Filme em 2020?',
    options: ['Oldboy', 'Minari', 'Parasita', 'Invasão Zumbi'],
    correctIndex: 2,
    explanation: 'Parasita, dirigido por Bong Joon-ho, foi o primeiro filme em língua não inglesa a vencer Melhor Filme.',
  },
  {
    category: 'Cultura Pop',
    difficulty: 4,
    prompt: 'Qual compositor é o autor das trilhas sonoras icônicas de Star Wars, Jurassic Park e Indiana Jones?',
    options: ['Hans Zimmer', 'John Williams', 'Ennio Morricone', 'Howard Shore'],
    correctIndex: 1,
    explanation: 'John Williams é um dos compositores mais premiados do cinema, vencedor de cinco Oscars.',
  },
  {
    category: 'Cultura Pop',
    difficulty: 4,
    prompt: 'Qual álbum de Michael Jackson é o disco mais vendido de todos os tempos?',
    options: ['Bad', 'Dangerous', 'Thriller', 'Off the Wall'],
    correctIndex: 2,
    explanation: 'Lançado em 1982, Thriller superou a marca de 65 milhões de cópias vendidas mundialmente.',
  },
  // Difficulty 5
  {
    category: 'Cultura Pop',
    difficulty: 5,
    prompt: 'Qual diretor japonês assinou a animação "A Viagem de Chihiro", vencedora do Oscar em 2003?',
    options: ['Makoto Shinkai', 'Hayao Miyazaki', 'Satoshi Kon', 'Isao Takahata'],
    correctIndex: 1,
    explanation: 'Hayao Miyazaki dirigiu A Viagem de Chihiro pelo Studio Ghibli, vencendo o Oscar de Melhor Animação.',
  },
  {
    category: 'Cultura Pop',
    difficulty: 5,
    prompt: 'Em "Breaking Bad", qual pseudônimo Walter White adota no mundo do crime?',
    options: ['Saul Goodman', 'Gus Fring', 'Heisenberg', 'Tuco'],
    correctIndex: 2,
    explanation: 'Walter White escolhe o nome Heisenberg em homenagem ao físico alemão Werner Heisenberg.',
  },
  {
    category: 'Cultura Pop',
    difficulty: 5,
    prompt: 'Qual filme de 1941 dirigido por Orson Welles é famoso pelo mistério da palavra "Rosebud"?',
    options: ['Casablanca', 'Cidadão Kane', 'Um Corpo que Cai', 'Tempos Modernos'],
    correctIndex: 1,
    explanation: 'Cidadão Kane (Citizen Kane) revolucionou a linguagem cinematográfica e começa com a palavra "Rosebud".',
  },

  // ======================== GAMES (15) ========================
  // Difficulty 1
  {
    category: 'Games',
    difficulty: 1,
    prompt: 'Qual é o nome do encanador mascote da Nintendo?',
    options: ['Sonic', 'Mario', 'Crash', 'Mega Man'],
    correctIndex: 1,
    explanation: 'Mario foi criado por Shigeru Miyamoto e é o personagem mais reconhecido da Nintendo.',
  },
  {
    category: 'Games',
    difficulty: 1,
    prompt: 'Qual jogo de blocos e sobrevivência desenvolvido pela Mojang se tornou o mais vendido da história?',
    options: ['Terraria', 'Roblox', 'Minecraft', 'Fortnite'],
    correctIndex: 2,
    explanation: 'Minecraft ultrapassou 300 milhões de cópias vendidas em múltiplas plataformas.',
  },
  {
    category: 'Games',
    difficulty: 1,
    prompt: 'Qual é o nome do protagonista verde que você controla na série "The Legend of Zelda"?',
    options: ['Zelda', 'Link', 'Ganon', 'Epona'],
    correctIndex: 1,
    explanation: 'Link é o herói jogável da série, enquanto Zelda é a princesa de Hyrule.',
  },
  // Difficulty 2
  {
    category: 'Games',
    difficulty: 2,
    prompt: 'Qual empresa desenvolveu a série de jogos "Grand Theft Auto" (GTA)?',
    options: ['Ubisoft', 'Electronic Arts', 'Rockstar Games', 'Bethesda'],
    correctIndex: 2,
    explanation: 'A franquia Grand Theft Auto é produzida pela Rockstar North e publicada pela Rockstar Games.',
  },
  {
    category: 'Games',
    difficulty: 2,
    prompt: 'Em "Pokémon", qual é o número de Pikachu na Pokédex Nacional?',
    options: ['001', '007', '025', '150'],
    correctIndex: 2,
    explanation: 'Pikachu ocupa a posição #025 na Pokédex Nacional da franquia Pokémon.',
  },
  {
    category: 'Games',
    difficulty: 2,
    prompt: 'Qual jogo de futebol eletrônico da EA passou a se chamar "EA Sports FC" em 2023?',
    options: ['PES', 'FIFA', 'Rocket League', 'Football Manager'],
    correctIndex: 1,
    explanation: 'Após o fim do licenciamento com a FIFA, a Electronic Arts rebatizou a série para EA Sports FC.',
  },
  // Difficulty 3
  {
    category: 'Games',
    difficulty: 3,
    prompt: 'Qual estúdio japonês criou os jogos "Dark Souls", "Bloodborne" e "Elden Ring"?',
    options: ['Capcom', 'Square Enix', 'FromSoftware', 'Konami'],
    correctIndex: 2,
    explanation: 'A FromSoftware, liderada por Hidetaka Miyazaki, popularizou o subgênero Soulslike.',
  },
  {
    category: 'Games',
    difficulty: 3,
    prompt: 'Em "The Last of Us", qual é o nome da jovem imune ao fungo Cordyceps?',
    options: ['Tess', 'Abby', 'Ellie', 'Sarah'],
    correctIndex: 2,
    explanation: 'Ellie é escoltada por Joel através dos Estados Unidos pós-apocalípticos por ser imune à infecção.',
  },
  {
    category: 'Games',
    difficulty: 3,
    prompt: 'Qual mapa clássico de "Counter-Strike" é ambientado no Oriente Médio e possui os bombsites A e B famosos pelo meio?',
    options: ['Nuke', 'Dust II', 'Office', 'Vertigo'],
    correctIndex: 1,
    explanation: 'Dust II (de_dust2) é um dos mapas competitivos mais icônicos da história dos jogos de tiro.',
  },
  // Difficulty 4
  {
    category: 'Games',
    difficulty: 4,
    prompt: 'Qual jogo venceu o prêmio de Jogo do Ano (GOTY) no The Game Awards 2023?',
    options: [
      'The Legend of Zelda: Tears of the Kingdom',
      'Alan Wake 2',
      'Baldur\'s Gate 3',
      'Marvel\'s Spider-Man 2',
    ],
    correctIndex: 2,
    explanation: 'Baldur\'s Gate 3, da Larian Studios, conquistou o prêmio de Jogo do Ano no The Game Awards 2023.',
  },
  {
    category: 'Games',
    difficulty: 4,
    prompt: 'Em "God of War" (2018), qual é o nome do filho de Kratos?',
    options: ['Baldur', 'Atreus', 'Deimos', 'Mimir'],
    correctIndex: 1,
    explanation: 'Atreus acompanha Kratos na jornada pelos reinos da mitologia nórdica.',
  },
  {
    category: 'Games',
    difficulty: 4,
    prompt: 'Qual é o nome da inteligência artificial antagonista nos jogos da série "Portal"?',
    options: ['Cortana', 'SHODAN', 'GLaDOS', 'VEGA'],
    correctIndex: 2,
    explanation: 'GLaDOS (Genetic Lifeform and Disk Operating System) comanda os testes da Aperture Science.',
  },
  // Difficulty 5
  {
    category: 'Games',
    difficulty: 5,
    prompt: 'Qual foi o primeiro console doméstico comercial a popularizar cartuchos intercambiáveis em 1976?',
    options: ['Atari 2600', 'Fairchild Channel F', 'Magnavox Odyssey', 'Intellivision'],
    correctIndex: 1,
    explanation: 'O Fairchild Channel F, lançado em 1976, foi o primeiro console com cartuchos ROM programáveis.',
  },
  {
    category: 'Games',
    difficulty: 5,
    prompt: 'Quem é o criador da série "Metal Gear" e diretor de "Death Stranding"?',
    options: ['Shinji Mikami', 'Hideo Kojima', 'Yu Suzuki', 'Tetsuya Nomura'],
    correctIndex: 1,
    explanation: 'Hideo Kojima criou Metal Gear em 1987 e fundou o estúdio independente Kojima Productions.',
  },
  {
    category: 'Games',
    difficulty: 5,
    prompt: 'Em "Chrono Trigger" (1995), qual é o nome da entidade alienígena que ameaça destruir o mundo em 1999 d.C.?',
    options: ['Kefka', 'Sephiroth', 'Lavos', 'Magus'],
    correctIndex: 2,
    explanation: 'Lavos caiu na Terra na pré-história e desperta em 1999 d.C., motivando a viagem no tempo do grupo.',
  },

  // ======================== GEOGRAFIA (15) ========================
  // Difficulty 1
  {
    category: 'Geografia',
    difficulty: 1,
    prompt: 'Qual é a capital do Brasil?',
    options: ['Rio de Janeiro', 'São Paulo', 'Brasília', 'Salvador'],
    correctIndex: 2,
    explanation: 'Brasília foi inaugurada em 21 de abril de 1960 como a capital federal do Brasil.',
  },
  {
    category: 'Geografia',
    difficulty: 1,
    prompt: 'Qual é o maior oceano do planeta Terra?',
    options: ['Oceano Atlântico', 'Oceano Índico', 'Oceano Pacífico', 'Oceano Ártico'],
    correctIndex: 2,
    explanation: 'O Oceano Pacífico cobre cerca de um terço da superfície total da Terra.',
  },
  {
    category: 'Geografia',
    difficulty: 1,
    prompt: 'Em qual região do Brasil está localizado o estado do Amazonas?',
    options: ['Nordeste', 'Norte', 'Centro-Oeste', 'Sudeste'],
    correctIndex: 1,
    explanation: 'O Amazonas é o maior estado brasileiro em extensão territorial e fica na Região Norte.',
  },
  // Difficulty 2
  {
    category: 'Geografia',
    difficulty: 2,
    prompt: 'Qual é o país com a maior extensão territorial do mundo?',
    options: ['Canadá', 'China', 'Estados Unidos', 'Rússia'],
    correctIndex: 3,
    explanation: 'A Rússia possui mais de 17 milhões de km², estendendo-se pela Europa Oriental e pelo norte da Ásia.',
  },
  {
    category: 'Geografia',
    difficulty: 2,
    prompt: 'Qual cordilheira percorre a borda ocidental da América do Sul?',
    options: ['Himalaia', 'Alpes', 'Cordilheira dos Andes', 'Montanhas Rochosas'],
    correctIndex: 2,
    explanation: 'A Cordilheira dos Andes é a mais longa cadeia montanhosa continental do mundo.',
  },
  {
    category: 'Geografia',
    difficulty: 2,
    prompt: 'Qual é a capital da Austrália?',
    options: ['Sydney', 'Melbourne', 'Camberra', 'Brisbane'],
    correctIndex: 2,
    explanation: 'Camberra foi planejada para ser a capital australiana como solução de compromisso entre Sydney e Melbourne.',
  },
  // Difficulty 3
  {
    category: 'Geografia',
    difficulty: 3,
    prompt: 'Qual deserto quente é o maior do mundo em área?',
    options: ['Deserto de Gobi', 'Deserto do Atacama', 'Deserto do Saara', 'Deserto da Arábia'],
    correctIndex: 2,
    explanation: 'O Saara ocupa cerca de 9,2 milhões de km² no norte da África, sendo o maior deserto quente da Terra.',
  },
  {
    category: 'Geografia',
    difficulty: 3,
    prompt: 'Quantos estados possui o Brasil, sem contar o Distrito Federal?',
    options: ['24', '25', '26', '27'],
    correctIndex: 2,
    explanation: 'O Brasil é dividido em 26 estados e 1 Distrito Federal, somando 27 unidades federativas.',
  },
  {
    category: 'Geografia',
    difficulty: 3,
    prompt: 'Qual rio atravessa a cidade do Cairo antes de desaguar no Mar Mediterrâneo?',
    options: ['Rio Tigre', 'Rio Nilo', 'Rio Congo', 'Rio Zambeze'],
    correctIndex: 1,
    explanation: 'O Rio Nilo corta o Egito de sul a norte e forma um fértil delta no Mar Mediterrâneo.',
  },
  // Difficulty 4
  {
    category: 'Geografia',
    difficulty: 4,
    prompt: 'Qual estreito separa a Europa da África entre a Espanha e o Marrocos?',
    options: [
      'Estreito de Bósforo',
      'Estreito de Gibraltar',
      'Estreito de Ormuz',
      'Estreito de Bering',
    ],
    correctIndex: 1,
    explanation: 'O Estreito de Gibraltar conecta o Oceano Atlântico ao Mar Mediterrâneo com apenas cerca de 14 km de largura.',
  },
  {
    category: 'Geografia',
    difficulty: 4,
    prompt: 'Qual é o ponto mais alto do território brasileiro?',
    options: ['Pico da Bandeira', 'Pico da Neblina', 'Monte Roraima', 'Pedra da Mina'],
    correctIndex: 1,
    explanation: 'O Pico da Neblina, no Amazonas, atinge 2.995 metros de altitude segundo o IBGE.',
  },
  {
    category: 'Geografia',
    difficulty: 4,
    prompt: 'Qual país sul-americano NÃO faz fronteira com o Brasil?',
    options: ['Paraguai', 'Bolívia', 'Equador', 'Suriname'],
    correctIndex: 2,
    explanation: 'Na América do Sul, apenas Chile e Equador não possuem fronteira terrestre com o Brasil.',
  },
  // Difficulty 5
  {
    category: 'Geografia',
    difficulty: 5,
    prompt: 'Qual é a capital do Cazaquistão?',
    options: ['Almaty', 'Astana', 'Tashkent', 'Bishkek'],
    correctIndex: 1,
    explanation: 'Astana é a capital do Cazaquistão desde 1997 (tendo usado temporariamente o nome Nur-Sultan entre 2019 e 2022).',
  },
  {
    category: 'Geografia',
    difficulty: 5,
    prompt: 'Qual lago localizado na Sibéria é o mais profundo do mundo?',
    options: ['Lago Vitória', 'Lago Titicaca', 'Lago Baikal', 'Mar Cáspio'],
    correctIndex: 2,
    explanation: 'O Lago Baikal, na Rússia, atinge 1.642 metros de profundidade e concentra cerca de 20% da água doce líquida superficial.',
  },
  {
    category: 'Geografia',
    difficulty: 5,
    prompt: 'Qual linha imaginária passa pelo estado do Amapá no Brasil, dividindo o planeta em Hemisfério Norte e Hemisfério Sul?',
    options: [
      'Trópico de Capricórnio',
      'Linha do Equador',
      'Trópico de Câncer',
      'Meridiano de Greenwich',
    ],
    correctIndex: 1,
    explanation: 'A Linha do Equador (latitude 0°) atravessa Macapá, capital do Amapá, onde fica o Marco Zero.',
  },
];

function balanceSeedOptions(questions) {
  return questions.map((q, idx) => {
    const targetIdx = idx % 4;
    if (q.correctIndex === targetIdx) {
      return { ...q, options: [...q.options] };
    }
    const options = [...q.options];
    const tmp = options[targetIdx];
    options[targetIdx] = options[q.correctIndex];
    options[q.correctIndex] = tmp;
    return {
      ...q,
      options,
      correctIndex: targetIdx,
    };
  });
}

export const SEED_QUESTIONS = balanceSeedOptions([
  ...BASE_SEED_QUESTIONS,
  ...EXTRA_SEED_QUESTIONS,
  ...PACK3_SEED_QUESTIONS,
  ...PACK4_SEED_QUESTIONS,
  ...PACK5_SEED_QUESTIONS,
  ...PACK6_SEED_QUESTIONS,
  ...PACK7_SEED_QUESTIONS,
  ...GCM_PART1_SEED_QUESTIONS,
  ...GCM_PART2_SEED_QUESTIONS,
  ...CF88_PART1_SEED_QUESTIONS,
  ...CF88_PART2_SEED_QUESTIONS,
  ...ETICA_PART1_SEED_QUESTIONS,
  ...ETICA_PART2_SEED_QUESTIONS,
  ...LOM_SALVADOR_SEED_QUESTIONS,
  ...DESARMAMENTO_SEED_QUESTIONS,
  ...MARIA_PENHA_SEED_QUESTIONS,
  ...DROGAS_SEED_QUESTIONS,
  ...ABUSO_SEED_QUESTIONS,
  ...CRIME_ORG_SEED_QUESTIONS,
  ...NR23_SEED_QUESTIONS,
]);

export function seedQuestions(db) {
  const insert = db.prepare(`
    INSERT OR IGNORE INTO questions (category, difficulty, prompt, options_json, correct_index, explanation)
    VALUES (@category, @difficulty, @prompt, @options_json, @correct_index, @explanation)
  `);

  const insertMany = db.transaction((items) => {
    let inserted = 0;
    for (const q of items) {
      const info = insert.run({
        category: q.category,
        difficulty: q.difficulty,
        prompt: q.prompt,
        options_json: JSON.stringify(q.options),
        correct_index: q.correctIndex,
        explanation: q.explanation,
      });
      inserted += info.changes;
    }
    return inserted;
  });

  return insertMany(SEED_QUESTIONS);
}
