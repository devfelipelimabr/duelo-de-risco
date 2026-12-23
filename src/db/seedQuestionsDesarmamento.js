// Estatuto do Desarmamento (Lei nº 10.826/2003 e atualizações vigentes, incluindo Lei nº 15.358/2026)
// 40 perguntas inéditas e juridicamente precisas, divididas exatamente em 8 por nível de dificuldade (1 a 5).
// Distribuição estrita de correctIndex: exatos 10 para cada índice (0, 1, 2, 3).

export const DESARMAMENTO_SEED_QUESTIONS = [
  // ======================== NÍVEL 1 (8 perguntas) ========================
  // 1: index 0
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 1,
    prompt: 'Qual órgão federal é responsável por instituir e manter em todo o território nacional o Sistema Nacional de Armas (Sinarm), conforme o art. 1º da Lei nº 10.826/2003?',
    options: [
      'Ministério da Justiça, no âmbito da Polícia Federal',
      'Comando do Exército, no âmbito do Ministério da Defesa',
      'Conselho Nacional de Justiça e Ministério Público Federal',
      'Secretaria Nacional de Segurança Pública e Polícia Rodoviária Federal',
    ],
    correctIndex: 0,
    explanation: 'O art. 1º da Lei nº 10.826/2003 estabelece que o Sinarm, instituído no Ministério da Justiça, no âmbito da Polícia Federal, tem circunscrição em todo o território nacional.',
  },
  // 2: index 1
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 1,
    prompt: 'De acordo com o art. 3º da Lei nº 10.826/2003, as armas de fogo de uso restrito devem ser registradas em qual órgão competente?',
    options: [
      'Polícia Federal',
      'Comando do Exército',
      'Secretaria de Segurança Pública do Estado',
      'Agência Brasileira de Inteligência (Abin)',
    ],
    correctIndex: 1,
    explanation: 'O parágrafo único do art. 3º da Lei nº 10.826/2003 determina expressamente que as armas de fogo de uso restrito serão registradas no Comando do Exército, na forma do regulamento.',
  },
  // 3: index 2
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 1,
    prompt: 'O Certificado de Registro de Arma de Fogo (Craf), com validade em todo o território nacional, autoriza o proprietário a manter a arma de fogo em quais locais, segundo o art. 5º, caput, da Lei nº 10.826/2003?',
    options: [
      'Em qualquer via pública do Município onde resida, desde que portando o documento original acompanhado de documento de identidade',
      'Em veículos particulares durante trânsito interestadual, independentemente de autorização de porte',
      'Exclusivamente no interior de sua residência ou domicílio, ou dependência desses, ou no seu local de trabalho (desde que seja o titular ou responsável legal)',
      'Em qualquer estabelecimento comercial aberto ao público, mesmo sem ser o proprietário ou responsável legal',
    ],
    correctIndex: 2,
    explanation: 'O art. 5º, caput, da Lei nº 10.826/2003 restringe a posse autorizada pelo Craf exclusivamente ao interior da residência, domicílio, dependências ou local de trabalho do titular/responsável legal.',
  },
  // 4: index 3
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 1,
    prompt: 'Segundo o art. 12 da Lei nº 10.826/2003, como se tipifica penalmente a conduta de possuir ou manter sob sua guarda arma de fogo, acessório ou munição de uso permitido, em desacordo com determinação legal ou regulamentar, no interior de sua residência?',
    options: [
      'Porte ilegal de arma de fogo de uso permitido, com pena de reclusão, de 2 a 4 anos, e multa',
      'Comércio ilegal de arma de fogo, com pena de reclusão, de 6 a 12 anos, e multa',
      'Tráfico internacional de arma de fogo, com pena de reclusão, de 8 a 16 anos, e multa',
      'Posse irregular de arma de fogo de uso permitido, com pena de detenção, de 1 a 3 anos, e multa',
    ],
    correctIndex: 3,
    explanation: 'O art. 12 da Lei nº 10.826/2003 tipifica a posse irregular de arma de fogo de uso permitido (residência/trabalho), com pena de detenção de 1 a 3 anos e multa.',
  },
  // 5: index 0
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 1,
    prompt: 'Qual é a pena cominada pelo art. 13 da Lei nº 10.826/2003 para o crime de omissão de cautela (deixar de observar as cautelas necessárias para impedir que menor de 18 anos ou pessoa com deficiência mental se apodere de arma de fogo)?',
    options: [
      'Detenção, de 1 a 2 anos, e multa',
      'Reclusão, de 3 a 6 anos, e multa',
      'Prisão simples, de 15 dias a 3 meses',
      'Apenas multa administrativa sem sanção penal',
    ],
    correctIndex: 0,
    explanation: 'O art. 13 da Lei nº 10.826/2003 pune a omissão de cautela com pena de detenção de 1 a 2 anos, e multa.',
  },
  // 6: index 1
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 1,
    prompt: 'De acordo com o art. 14 da Lei nº 10.826/2003, qual é a pena para o crime de porte ilegal de arma de fogo de uso permitido sem autorização e em desacordo com determinação legal?',
    options: [
      'Detenção, de 1 a 3 anos, e multa',
      'Reclusão, de 2 a 4 anos, e multa',
      'Reclusão, de 3 a 6 anos, e multa',
      'Reclusão, de 6 a 12 anos, e multa',
    ],
    correctIndex: 1,
    explanation: 'O art. 14 da Lei nº 10.826/2003 estabelece para o porte ilegal de arma de fogo de uso permitido a pena de reclusão, de 2 a 4 anos, e multa.',
  },
  // 7: index 2
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 1,
    prompt: 'Qual dispositivo da Lei nº 10.826/2003 tipifica penalmente o ato de disparar arma de fogo ou acionar munição em lugar habitado ou em suas adjacências, em via pública ou em direção a ela, desde que sem finalidade de outro crime?',
    options: [
      'Art. 12 (Posse irregular)',
      'Art. 14 (Porte ilegal)',
      'Art. 15 (Disparo de arma de fogo)',
      'Art. 16 (Arma de uso restrito)',
    ],
    correctIndex: 2,
    explanation: 'O art. 15 da Lei nº 10.826/2003 define especificamente o crime de disparo de arma de fogo em lugar habitado ou via pública, com pena de reclusão de 2 a 4 anos e multa.',
  },
  // 8: index 3
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 1,
    prompt: 'Segundo o art. 26 da Lei nº 10.826/2003, qual é a regra geral aplicável à fabricação, venda, comercialização e importação de brinquedos, réplicas e simulacros de armas de fogo?',
    options: [
      'São totalmente livres para todas as idades, independentemente de certificação',
      'São permitidas exclusivamente em estabelecimentos escolares',
      'Exigem autorização prévia do Ministério da Educação e Cultura',
      'São expressamente vedadas quando com armas de fogo se possam confundir',
    ],
    correctIndex: 3,
    explanation: 'O art. 26 da Lei nº 10.826/2003 veda a fabricação, venda, comercialização e importação de brinquedos, réplicas e simulacros que com armas reais se possam confundir (com exceções do parágrafo único para instrução/coleção autorizada pelo Exército).',
  },

  // ======================== NÍVEL 2 (8 perguntas) ========================
  // 9: index 0
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 2,
    prompt: 'Para adquirir arma de fogo de uso permitido, o interessado deve comprovar capacidade técnica e aptidão psicológica. Segundo o art. 11-A, § 2º, da Lei nº 10.826/2003, qual é o teto máximo legal cobrado pelo instrutor de armamento e tiro pela comprovação da capacidade técnica?',
    options: [
      'Até R$ 80,00, acrescido do custo da munição',
      'Até o valor fixado pelo Conselho Federal de Psicologia',
      'Até 50% do salário mínimo vigente no país',
      'Valor totalmente livre negociado pelo sindicato patronal',
    ],
    correctIndex: 0,
    explanation: 'O art. 11-A, § 2º, da Lei nº 10.826/2003 estipula que o valor cobrado pelo instrutor de armamento e tiro não poderá exceder R$ 80,00, acrescido do custo da munição.',
  },
  // 10: index 1
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 2,
    prompt: 'Conforme o art. 5º, § 5º, da Lei nº 10.826/2003, incluído pela Lei nº 13.870/2019, o que se considera residência ou domicílio para os residentes em área rural, para fins de posse de arma de fogo?',
    options: [
      'Apenas a edificação principal da fazenda, excluindo os anexos',
      'Toda a extensão do respectivo imóvel rural',
      'Apenas o alojamento dos empregados rurais',
      'Exclusivamente a sede administrativa registrada no Incra',
    ],
    correctIndex: 1,
    explanation: 'O art. 5º, § 5º, da Lei nº 10.826/2003 estabelece que, para residentes em área rural, considera-se residência ou domicílio toda a extensão do respectivo imóvel rural.',
  },
  // 11: index 2
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 2,
    prompt: 'De acordo com o art. 6º, § 7º, da Lei nº 10.826/2003, aos integrantes das guardas municipais dos Municípios que integram regiões metropolitanas é assegurado o porte de arma de fogo em qual circunstância?',
    options: [
      'Em todo o território nacional, 24 horas por dia, inclusive folgas e férias',
      'Apenas durante o deslocamento entre a residência e o quartel da guarda',
      'Exclusivamente quando em serviço',
      'Em âmbito estadual, independentemente de estar ou não em serviço',
    ],
    correctIndex: 2,
    explanation: 'O art. 6º, § 7º, da Lei nº 10.826/2003 prevê expressamente que aos integrantes das guardas municipais dos Municípios integrantes de regiões metropolitanas será autorizado porte de arma de fogo, quando em serviço.',
  },
  // 12: index 3
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 2,
    prompt: 'Qual é o prazo máximo estabelecido pelo art. 4º, § 6º, da Lei nº 10.826/2003 para que a autoridade competente conceda ou recuse com devida fundamentação a autorização de compra de arma de fogo requerida?',
    options: [
      '60 dias úteis prorrogáveis por igual período',
      '10 dias corridos a contar do protocolo',
      '90 dias corridos improrrogáveis',
      '30 dias úteis a contar da data do requerimento do interessado',
    ],
    correctIndex: 3,
    explanation: 'O art. 4º, § 6º, da Lei nº 10.826/2003 estabelece o prazo de 30 dias úteis, a contar da data do requerimento, para a concessão ou recusa fundamentada da autorização de compra.',
  },
  // 13: index 0
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 2,
    prompt: 'Nos termos do art. 25, caput, da Lei nº 10.826/2003, após a elaboração do laudo pericial e sua juntada aos autos, as armas de fogo apreendidas que não mais interessarem à persecução penal devem ser encaminhadas ao Comando do Exército em qual prazo máximo?',
    options: [
      'Até 48 horas para destruição ou doação aos órgãos de segurança pública ou Forças Armadas',
      'Até 24 horas para doação imediata',
      'Até 30 dias após o trânsito em julgado da sentença penal condenatória',
      'Até 10 dias após a realização da audiência de custódia',
    ],
    correctIndex: 0,
    explanation: 'O art. 25, caput, da Lei nº 10.826/2003 determina o encaminhamento ao Comando do Exército no prazo de até 48 horas, para destruição ou doação aos órgãos de segurança ou Forças Armadas.',
  },
  // 14: index 1
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 2,
    prompt: 'Segundo o art. 10, § 2º, da Lei nº 10.826/2003, a autorização de porte de arma de fogo perderá automaticamente sua eficácia em qual das seguintes situações?',
    options: [
      'Caso o portador mude de residência para outro estado da federação sem comunicar a Polícia Federal',
      'Caso o portador seja detido ou abordado em estado de embriaguez ou sob efeito de substâncias químicas ou alucinógenas',
      'Caso o portador deixe de pagar a taxa anual de renovação de porte até o dia 31 de janeiro',
      'Caso o portador utilize transporte público coletivo portando a arma oculta',
    ],
    correctIndex: 1,
    explanation: 'O art. 10, § 2º, da Lei nº 10.826/2003 determina que o porte perderá automaticamente a eficácia se o portador for detido ou abordado em embriaguez ou sob efeito de substâncias químicas/alucinógenas.',
  },
  // 15: index 2
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 2,
    prompt: 'De acordo com o art. 28 da Lei nº 10.826/2003, qual é a idade mínima legal estabelecida como regra geral para que uma pessoa possa adquirir arma de fogo no Brasil?',
    options: [
      '18 anos completos',
      '21 anos completos',
      '25 anos completos',
      '30 anos completos',
    ],
    correctIndex: 2,
    explanation: 'O art. 28 da Lei nº 10.826/2003 fixa expressamente que é vedado ao menor de 25 anos adquirir arma de fogo, ressalvadas as carreiras e entidades específicas previstas no art. 6º.',
  },
  // 16: index 3
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 2,
    prompt: 'Qual é o prazo máximo estipulado no parágrafo único do art. 13 da Lei nº 10.826/2003 para que o proprietário ou diretor responsável de empresa de segurança privada comunique à Polícia Federal e registre ocorrência policial sobre extravio, furto ou roubo de arma sob sua guarda?',
    options: [
      'Nas primeiras 12 horas depois de ocorrido o fato',
      'No prazo improrrogável de 48 horas',
      'Em até 5 dias úteis contados da constatação',
      'Nas primeiras 24 horas depois de ocorrido o fato',
    ],
    correctIndex: 3,
    explanation: 'O art. 13, parágrafo único, da Lei nº 10.826/2003 exige a comunicação à PF e o registro policial nas primeiras 24 horas depois de ocorrido o fato, sob pena de incorrer nas penas de omissão de cautela.',
  },

  // ======================== NÍVEL 3 (8 perguntas) ========================
  // 17: index 0
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 3,
    prompt: 'No tocante ao porte funcional fora de serviço, o art. 6º, § 1º, da Lei nº 10.826/2003 assegura o direito de portar arma de fogo (particular ou institucional) aos integrantes de quais incisos?',
    options: [
      'Integrantes dos incisos I, II, III, V e VI do caput do art. 6º',
      'Exclusivamente aos integrantes das Forças Armadas (inciso I)',
      'Apenas aos auditores da Receita Federal (inciso X)',
      'Aos integrantes de empresas de segurança privada (inciso VIII)',
    ],
    correctIndex: 0,
    explanation: 'O art. 6º, § 1º, da Lei nº 10.826/2003 estipula que os previstos nos incisos I, II, III, V e VI do caput têm direito de portar arma de fogo mesmo fora de serviço (Forças Armadas, órgãos do art. 144 CF, guardas municipais, Abin/GSI, polícias legislativas).',
  },
  // 18: index 1
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 3,
    prompt: 'O art. 6º, inciso XI, da Lei nº 10.826/2003 e o art. 7º-A tratam do porte de arma para servidores dos tribunais do Poder Judiciário e dos Ministérios Públicos. Conforme o § 2º do art. 7º-A (interpretado à luz da jurisprudência do STF na ADI 5157), qual regra rege a designação e limites?',
    options: [
      'O porte é extensivo automaticamente a 100% dos servidores administrativos concursados',
      'O presidente do tribunal ou chefe do MP designará os servidores no exercício de funções de segurança, observado o entendimento do STF quanto à inconstitucionalidade da restrição arbitrária de percentual máximo',
      'A autorização depende de prévia aprovação em concurso público de provas e títulos para delegado federal',
      'O porte é restrito apenas aos magistrados e promotores, sendo vedado a qualquer servidor',
    ],
    correctIndex: 1,
    explanation: 'O STF julgou procedente a ADI 5157 para declarar inconstitucional a expressão que limitava o porte a 50% dos servidores de segurança (§ 2º do art. 7º-A), mantendo a designação institucional pelo presidente do tribunal ou chefe do MP.',
  },
  // 19: index 2
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 3,
    prompt: 'Conforme o art. 6º, § 5º, da Lei nº 10.826/2003, o porte de arma na categoria caçador para subsistência é concedido pela Polícia Federal a residentes em áreas rurais maiores de 25 anos que atendam a requisitos específicos. Qual das seguintes restrições consta expressamente no dispositivo?',
    options: [
      'Arma semiautomática de uso restrito em calibre .40 S&W ou 9mm',
      'Qualquer fuzil de assalto de repetição manual',
      'Arma de uso permitido, de tiro simples, com 1 ou 2 canos, de alma lisa e de calibre igual ou inferior a 16',
      'Pistola semiautomática de calibre .380 ACP com carregador estendido',
    ],
    correctIndex: 2,
    explanation: 'O art. 6º, § 5º, da Lei nº 10.826/2003 restringe o caçador para subsistência a uma arma de uso permitido, tiro simples, 1 ou 2 canos, alma lisa e calibre igual ou inferior a 16.',
  },
  // 20: index 3
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 3,
    prompt: 'De acordo com o art. 23, § 4º, da Lei nº 10.826/2003 (com redação dada pela Lei nº 14.967/2024), quem está autorizado a adquirir insumos e máquinas de recarga de munição para o fim exclusivo de suprimento de suas atividades?',
    options: [
      'Apenas os clubes de tiro esportivo e colecionadores individuais registrados',
      'Qualquer cidadão maior de 25 anos com registro de caçador',
      'Empresas particulares de comércio varejista de vestuário',
      'As instituições de ensino policial, as guardas municipais e as escolas de formação de profissionais de segurança privada',
    ],
    correctIndex: 3,
    explanation: 'O art. 23, § 4º, da Lei nº 10.826/2003 autoriza instituições de ensino policial, guardas municipais (caput art. 6º, III e § 7º) e escolas de segurança privada a adquirir insumos e máquinas de recarga para suprimento interno.',
  },
  // 21: index 0
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 3,
    prompt: 'Segundo o art. 21 da Lei nº 10.826/2003 (e o entendimento consolidado quanto à inconstitucionalidade de vedações absolutas de liberdade provisória pelo STF), qual tratamento legal é dado aos crimes previstos nos arts. 16, 17 e 18 da referida lei?',
    options: [
      'São crimes graves (posse/porte de uso restrito, comércio ilegal e tráfico internacional), cujas prisões em flagrante e cautelares seguem as regras gerais do Código de Processo Penal e da legislação de crimes hediondos quando aplicável',
      'São infrações de menor potencial ofensivo julgadas no Juizado Especial Criminal (Jecrim)',
      'São punidos exclusivamente com pena de prestação de serviços à comunidade',
      'Concedem automática suspensão condicional do processo sem restrições',
    ],
    correctIndex: 0,
    explanation: 'O art. 21 previa vedação de liberdade provisória, declarada inconstitucional pelo STF (ADI 3112). Os crimes são punidos com reclusão de 3 a 6 (art. 16), 6 a 12 (art. 17) e 8 a 16 anos (art. 18), sujeitos às normas de prisão do CPP.',
  },
  // 22: index 1
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 3,
    prompt: 'O art. 19 da Lei nº 10.826/2003 estabelece causa de aumento de pena específica para os crimes de comércio ilegal (art. 17) e tráfico internacional de arma de fogo (art. 18). Qual é esse acréscimo?',
    options: [
      'Aumento de um terço (1/3) se praticados à noite',
      'Aumento da metade (1/2) se a arma, acessório ou munição forem de uso proibido ou restrito',
      'Aumento de dois terços (2/3) se houver concurso de pessoas',
      'Dobro da pena se praticados em zona de fronteira internacional',
    ],
    correctIndex: 1,
    explanation: 'O art. 19 da Lei nº 10.826/2003 determina que nos crimes dos arts. 17 e 18 a pena é aumentada da metade se a arma, acessório ou munição forem de uso proibido ou restrito.',
  },
  // 23: index 2
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 3,
    prompt: 'De acordo com o art. 34 da Lei nº 10.826/2003, quais obrigações são impostas aos promotores de eventos em locais fechados com aglomeração superior a 1.000 pessoas?',
    options: [
      'Exigir que todos os participantes entreguem seus aparelhos celulares na entrada',
      'Contratar obrigatoriamente 50 policiais militares fardados como segurança particular',
      'Adotar, sob pena de responsabilidade, providências necessárias para evitar o ingresso de pessoas armadas (ressalvados eventos garantidos pelo art. 5º, VI, da CF)',
      'Instaladoras de detectores de metais em aeroportos internacionais',
    ],
    correctIndex: 2,
    explanation: 'O art. 34 da Lei nº 10.826/2003 obriga os promotores de grandes eventos (acima de 1.000 pessoas em local fechado) a evitar o ingresso de pessoas armadas, ressalvadas as garantias constitucionais.',
  },
  // 24: index 3
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 3,
    prompt: 'Segundo o art. 5º, § 2º, da Lei nº 10.826/2003, os requisitos de idoneidade, ocupação lícita/residência certa e capacidade técnica/aptidão psicológica (art. 4º) devem ser comprovados periodicamente para renovação do Craf em período não inferior a:',
    options: [
      '1 ano',
      '2 anos',
      '5 anos',
      '3 anos',
    ],
    correctIndex: 3,
    explanation: 'O art. 5º, § 2º, da Lei nº 10.826/2003 estabelece a comprovação periódica em período não inferior a 3 (três) anos para a renovação do Certificado de Registro de Arma de Fogo.',
  },

  // ======================== NÍVEL 4 (8 perguntas) ========================
  // 25: index 0
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 4,
    prompt: 'O art. 16 da Lei nº 10.826/2003 (com redação dada pela Lei nº 13.964/2019 — Pacote Anticrime) tipifica a posse ou porte ilegal de arma de fogo de uso restrito. No § 2º, qual é a pena estabelecida se as condutas envolverem arma de fogo de uso PROIBIDO?',
    options: [
      'Reclusão, de 4 a 12 anos, e multa',
      'Reclusão, de 3 a 6 anos, e multa',
      'Reclusão, de 6 a 12 anos, e multa',
      'Reclusão, de 8 a 16 anos, e multa',
    ],
    correctIndex: 0,
    explanation: 'O art. 16, § 2º, da Lei nº 10.826/2003 fixa reclusão de 4 a 12 anos, e multa, para o envolvimento com arma de fogo de uso proibido.',
  },
  // 26: index 1
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 4,
    prompt: 'O art. 20 da Lei nº 10.826/2003 (atualizado pela Lei nº 13.964/2019) prevê causa de aumento de pena de metade (1/2) nos crimes dos arts. 14, 15, 16, 17 e 18 se:',
    options: [
      'O crime for praticado durante o repouso noturno ou em feriado nacional',
      'O agente for integrante dos órgãos e empresas referidas nos arts. 6º, 7º e 8º desta Lei, ou for reincidente específico em crimes dessa natureza',
      'O agente utilizar veículo blindado na fuga',
      'A arma estiver com numeração raspada e munição ogival',
    ],
    correctIndex: 1,
    explanation: 'O art. 20 da Lei nº 10.826/2003 aumenta a pena da metade se os crimes forem praticados por integrante dos órgãos/empresas dos arts. 6º, 7º e 8º ou se o agente for reincidente específico.',
  },
  // 27: index 2
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 4,
    prompt: 'Qual é a redação e o impacto do art. 21-A da Lei nº 10.826/2003, incluído recentemente pela Lei nº 15.358/2026 (Marco Legal do Combate ao Crime Organizado / "Lei Antifacção")?',
    options: [
      'Isenta de pena o réu que colaborar com delação premiada em até 72 horas após a prisão',
      'Equipara automaticamente qualquer posse de arma a crime hediondo inafiançável',
      'Nos crimes dos arts. 12, 14 e 16, a pena é aumentada de 2/3 (dois terços) se praticados em concurso com crime da Lei de Drogas (11.343/2006), ligados ao comércio ilícito de entorpecentes ou para assegurar o sucesso da mercancia',
      'Proíbe o uso de algemas em audiência de custódia para acusados de porte de arma',
    ],
    correctIndex: 2,
    explanation: 'O art. 21-A, acrescentado pela Lei nº 15.358/2026, introduziu a majorante de 2/3 (dois terços) nos crimes de posse irregular (art. 12), porte (art. 14) e posse/porte de uso restrito (art. 16) em concurso com tráfico ou ligados à mercancia de drogas.',
  },
  // 28: index 3
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 4,
    prompt: 'Conforme o art. 16, § 1º, da Lei nº 10.826/2003, incorre nas mesmas penas do caput (reclusão de 3 a 6 anos e multa) quem porta, possui ou fornece arma de fogo com numeração, marca ou qualquer outro sinal de identificação:',
    options: [
      'Apenas pintado com tinta acrílica de fácil remoção',
      'Inscrito em código binário digital',
      'Original de fábrica sem certificado de garantia',
      'Raspado, suprimido ou adulterado',
    ],
    correctIndex: 3,
    explanation: 'O art. 16, § 1º, inciso IV, da Lei nº 10.826/2003 tipifica expressamente a conduta de portar, possuir, adquirir, transportar ou fornecer arma com numeração, marca ou sinal de identificação raspado, suprimido ou adulterado.',
  },
  // 29: index 0
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 4,
    prompt: 'De acordo com o art. 17, § 2º, da Lei nº 10.826/2003 (incluído pela Lei nº 13.964/2019), incorre na pena de comércio ilegal (reclusão de 6 a 12 anos e multa) quem vende ou entrega arma, acessório ou munição, sem autorização, a:',
    options: [
      'Agente policial disfarçado, quando presentes elementos probatórios razoáveis de conduta criminal preexistente (flagrante esmitigado/ação controlada)',
      'Qualquer cidadão maior de idade sem antecedentes criminais',
      'Membros da diretoria de clubes de tiro cadastrados no Exército',
      'Menores de 18 anos acompanhados pelos responsáveis legais',
    ],
    correctIndex: 0,
    explanation: 'O art. 17, § 2º, da Lei nº 10.826/2003 equipara e pune a venda a agente policial disfarçado (com conduta criminal preexistente razoável) nas mesmas penas do comércio ilegal.',
  },
  // 30: index 1
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 4,
    prompt: 'O art. 34-A da Lei nº 10.826/2003 (incluído pela Lei nº 13.964/2019) dispõe sobre o Banco Nacional de Perfis Balísticos. Quem é o órgão responsável pela gestão desse banco de dados?',
    options: [
      'O Comando do Exército (Dlog)',
      'A unidade oficial de perícia criminal',
      'A Agência Brasileira de Inteligência (Abin)',
      'O Departamento Penitenciário Nacional (Depen)',
    ],
    correctIndex: 1,
    explanation: 'O art. 34-A, § 3º, da Lei nº 10.826/2003 determina que o Banco Nacional de Perfis Balísticos será gerido pela unidade oficial de perícia criminal.',
  },
  // 31: index 2
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 4,
    prompt: 'Segundo o art. 25, § 1º-A, da Lei nº 10.826/2003 (incluído pela Lei nº 13.886/2019), as armas de fogo e munições apreendidas em decorrência do tráfico de drogas (ou adquiridas com recursos do tráfico), perdidas em favor da União, devem ser destinadas com prioridade para:',
    options: [
      'Leilão público aberto a colecionadores particulares',
      'Descarte ecológico em alto-mar supervisionado pela Marinha',
      'Os órgãos de segurança pública e do sistema penitenciário da unidade da federação responsável pela apreensão',
      'Doação exclusiva para museus históricos militares',
    ],
    correctIndex: 2,
    explanation: 'O art. 25, § 1º-A, estabelece que armas e munições apreendidas no tráfico de drogas, após perícia e vistoria de bom estado, devem ser destinadas com prioridade para os órgãos de segurança pública e sistema penitenciário do estado responsável.',
  },
  // 32: index 3
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 4,
    prompt: 'Em relação ao crime de comércio ilegal de arma de fogo (art. 17 da Lei nº 10.826/2003), o § 1º equipara à atividade comercial ou industrial qual situação?',
    options: [
      'Apenas empresas multinacionais importadoras com sede em capitais',
      'A doação gratuita entre familiares de primeiro grau',
      'O descarte de armamento obsoleto em lixeiras municipais',
      'Qualquer forma de prestação de serviços, fabricação ou comércio irregular ou clandestino, inclusive o exercido em residência',
    ],
    correctIndex: 3,
    explanation: 'O art. 17, § 1º, da Lei nº 10.826/2003 equipara à atividade comercial ou industrial qualquer forma de prestação de serviços, fabricação ou comércio irregular ou clandestino, inclusive em residência.',
  },

  // ======================== NÍVEL 5 (8 perguntas) ========================
  // 33: index 0
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 5,
    prompt: 'À luz da jurisprudência consolidada do Supremo Tribunal Federal (STF) e das inovações legislativas até 2026, qual é a tese jurídica e o entendimento aplicável ao porte de arma de fogo por integrantes das Guardas Municipais (art. 6º, inciso III, e ADI 5538 / ADI 5948 / ADC 38)?',
    options: [
      'É plenamente constitucional o porte de arma por todas as guardas municipais do país, desde que atendidos os requisitos legais de formação funcional em estabelecimento de ensino de atividade policial e mecanismos de controle interno, não podendo ser restringido por critérios populacionais municipais',
      'O porte de arma é absolutamente vedado a qualquer guarda municipal, competindo exclusividade às Polícias Militares estaduais',
      'As guardas municipais possuem porte automático irrestrito e perpétuo, dispensando qualquer curso de formação ou controle interno',
      'O porte de arma municipal restringe-se exclusivamente aos guardas das capitais dos estados, sendo inconstitucional em municípios do interior',
    ],
    correctIndex: 0,
    explanation: 'Em ADC 38, ADI 5538 e ADI 5948, o STF firmou tese de que todas as guardas municipais podem portar arma de fogo, desde que cumpridos os requisitos de capacitação, formação policial e controle interno, afastando restrições populacionais.',
  },
  // 34: index 1
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 5,
    prompt: 'Analise os crimes de Posse Irregular (art. 12), Porte Ilegal de Uso Permitido (art. 14) e Porte de Uso Restrito (art. 16) da Lei nº 10.826/2003. Qual é a distinção dogmática correta quanto ao núcleo do tipo e ao elemento espacial (jurisprudência do STJ)?',
    options: [
      'Ambos os crimes punem exatamente a mesma conduta com idêntica pena, diferenciando-se apenas pela cor da arma',
      'A posse irregular restringe-se ao interior da residência ou local de trabalho do titular/responsável legal; já o porte ilegal abrange a conduta de portar, transportar ou trazer consigo a arma fora desses limites espaciais protegidos',
      'O porte ilegal só se configura se houver disparo em via pública, caso contrário é sempre posse irregular',
      'A posse irregular exige dolo específico de comércio clandestino de munições',
    ],
    correctIndex: 1,
    explanation: 'A jurisprudência pacífica do STJ diferencia o art. 12 (posse restrita à residência/local de trabalho do responsável) do art. 14 (porte fora da esfera espacial autorizada, exigindo lesão ou perigo abstrato à incolumidade pública em circulação).',
  },
  // 35: index 2
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 5,
    prompt: 'Considerando as penas abstratas cominadas nos crimes do Estatuto do Desarmamento (Lei nº 10.826/2003), assinale a alternativa que relaciona corretamente o delito à sua respectiva pena privativa de liberdade (após alterações da Lei nº 13.964/2019):',
    options: [
      'Posse irregular de arma de uso permitido (art. 12): reclusão, de 4 a 8 anos, e multa',
      'Porte ilegal de arma de uso permitido (art. 14): detenção, de 6 meses a 1 ano',
      'Comércio ilegal de arma de fogo (art. 17): reclusão, de 6 a 12 anos, e multa',
      'Disparo de arma de fogo (art. 15): prisão simples, de 10 a 20 dias',
    ],
    correctIndex: 2,
    explanation: 'O art. 17 da Lei nº 10.826/2003 (com redação da Lei 13.964/2019) comina reclusão de 6 a 12 anos, e multa. O art. 12 é detenção de 1 a 3 anos; o art. 14 é reclusão de 2 a 4 anos; o art. 15 é reclusão de 2 a 4 anos.',
  },
  // 36: index 3
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 5,
    prompt: 'Sobre o crime de Tráfico Internacional de Arma de Fogo (art. 18 da Lei nº 10.826/2003, com redação da Lei nº 13.964/2019), qual é a pena cominada no caput e sua relação dogmática com o contrabando (art. 334-A do Código Penal)?',
    options: [
      'Pena de reclusão, de 2 a 4 anos; absorvido integralmente pelo crime de descaminho',
      'Pena de detenção de 1 a 3 anos; competindo o julgamento aos Juizados Especiais Federais',
      'Pena de reclusão, de 20 a 30 anos; sendo classificado como crime hediondo inafiançável e imprescritível',
      'Pena de reclusão, de 8 a 16 anos, e multa; aplicando-se o princípio da especialidade, o tráfico internacional de armas do Estatuto prevalece sobre o crime genérico de contrabando do Código Penal',
    ],
    correctIndex: 3,
    explanation: 'O art. 18 prevê reclusão de 8 a 16 anos, e multa. Pelo princípio da especialidade, o Estatuto do Desarmamento afasta a incidência do art. 334-A do CP quando o objeto material específico for arma de fogo, acessório ou munição.',
  },
  // 37: index 0
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 5,
    prompt: 'No que tange às formas equiparadas do crime de posse ou porte de arma de fogo de uso restrito (art. 16, § 1º, da Lei nº 10.826/2003), qual das seguintes condutas NÃO está prevista expressamente como equiparada no parágrafo?',
    options: [
      'Conduzir veículo automotor sob efeito de álcool transportando arma registrada',
      'Suprimir ou alterar marca, numeração ou sinal de identificação de arma',
      'Possuir, detiver, fabricar ou empregar artefato explosivo ou incendiário sem autorização',
      'Produzir, recarregar ou reciclar sem autorização legal, ou adulterar munição ou explosivo',
    ],
    correctIndex: 0,
    explanation: 'Conduzir sob efeito de álcool transportando arma registrada não é tipo penal do art. 16, § 1º (embora possa incidir o art. 10, § 2º, sobre perda de eficácia do porte). As outras três opções constam exatamente nos incisos I, III e VI do art. 16, § 1º.',
  },
  // 38: index 1
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 5,
    prompt: 'Examinando o art. 15 da Lei nº 10.826/2003 (disparo de arma de fogo), qual é o entendimento consolidado na jurisprudência do STJ sobre a absorção do disparo pelo crime de homicídio ou roubo?',
    options: [
      'O disparo nunca é absorvido, aplicando-se sempre o concurso material obrigatório de crimes em qualquer hipótese fática',
      'O crime de disparo de arma de fogo é absorvido pelo crime-fim (homicídio ou roubo) quando constitui ato de execução ou meio normal de consumação daquele (princípio da consunção), desde que esgotado o potencial lesivo no crime principal',
      'O disparo absorve o homicídio culposo, mas responde em concurso formal com o homicídio doloso',
      'O disparo praticado antes de roubo constitui contravenção penal de vias de fato',
    ],
    correctIndex: 1,
    explanation: 'Pela jurisprudência do STJ, aplica-se o princípio da consunção quando o disparo de arma de fogo é o meio executório ou ato preparatório imediato do crime fim (homicídio/roubo), ficando por este absorvido se exaurido seu dolo na empreitada criminosa principal.',
  },
  // 39: index 2
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 5,
    prompt: 'A respeito das normas de registro balístico e identificação introduzidas na Lei nº 10.826/2003 (como o art. 2º, inciso X, e o art. 34-A), qual é a finalidade principal da exigência de testes de raiamento e microestriamento de projétil pelo fabricante?',
    options: [
      'Aumentar o valor de mercado das armas comercializadas no mercado interno',
      'Garantir que a arma não enferruje quando exposta a umidade excessiva',
      'Possibilitar a identificação da arma de fogo utilizada em crimes por meio do confronto balístico dos estojos e projéteis deflagrados cadastrados no Banco Nacional de Perfis Balísticos',
      'Permitir o funcionamento automático de miras holográficas de trânsito',
    ],
    correctIndex: 2,
    explanation: 'O cadastro de características de raiamento/microestriamento (art. 2º, X) e o Banco Nacional de Perfis Balísticos (art. 34-A) visam subsidiar investigações criminais mediante confronto balístico de projéteis e estojos apreendidos.',
  },
  // 40: index 3
  {
    category: 'Estatuto do Desarmamento (Lei 10.826)',
    difficulty: 5,
    prompt: 'Considerando a sistemática das isenções de taxas previstas no art. 11, § 2º, da Lei nº 10.826/2003, quais categorias de pessoas e instituições estão expressamente isentas do pagamento das taxas de registro e porte de arma?',
    options: [
      'Exclusivamente os parlamentares federais e magistrados de tribunais superiores',
      'Todas as empresas privadas de segurança e transporte de valores cadastradas na Polícia Federal',
      'Nenhuma instituição é isenta, sendo obrigatório o recolhimento de taxas em todos os casos sem exceção',
      'As pessoas e instituições referidas nos incisos I a VII e X e no § 5º do art. 6º da Lei (Forças Armadas, órgãos de segurança pública, guardas municipais, Abin/GSI, polícias legislativas, agentes prisionais, guardas portuárias, Receita Federal e caçadores de subsistência)',
    ],
    correctIndex: 3,
    explanation: 'O art. 11, § 2º, da Lei nº 10.826/2003 isenta expressamente do pagamento de taxas os órgãos e agentes enumerados nos incisos I a VII, X e § 5º do art. 6º (forças armadas, policiais, guardas municipais, ABIN, agentes prisionais, auditores fiscais e caçadores de subsistência).',
  }
];
