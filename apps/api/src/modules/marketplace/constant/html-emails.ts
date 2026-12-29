import type {
  MarketplaceArea,
  MarketplaceEmailIntent,
} from "@kacto/shared-types";
import type { MarketplaceModel } from "@modules/marketplace/domain/value-object/marketplace-model";
import {
  bulletin,
  coupon,
  firstName,
  invitation,
  letter,
  notice,
  offer,
  showcase,
  story,
} from "@modules/marketplace/util/email-layout";

interface ReadyHtml {
  key: `emails-${string}`;
  area: MarketplaceArea;
  intent: MarketplaceEmailIntent;
  name: string;
  description: string;
  subject: string;
  html: string;
}

const toModel = ({ subject, html, ...rest }: ReadyHtml): MarketplaceModel => ({
  ...rest,
  kind: "emails",
  emails: [{ name: rest.name, subject, format: "HTML", html, text: null }],
});

const PRODUCT = "[seu produto]";
const WHILE_IT_LASTS =
  "Válido até [data] ou enquanto houver estoque. [Outras condições da oferta]";
const READ_REPLIES = "Dúvidas? É só responder este e-mail.";

const READY: ReadyHtml[] = [
  // Relacionamento
  {
    key: "emails-boas-vindas",
    area: "postSale",
    intent: "care",
    name: "Boas-vindas",
    description: "O primeiro e-mail de quem acabou de chegar.",
    subject: `${firstName("Olá")}, que bom ter você aqui`,
    html: letter({
      title: "Que bom ter você aqui",
      text: [
        "A partir de hoje você faz parte da [sua empresa]. Obrigado pela confiança.",
        "Para começar bem, faça só uma coisa agora: [primeiro passo do cliente]. Leva poucos minutos e o resto fica mais fácil depois.",
        "Vamos escrever de vez em quando, só quando houver algo útil para você.",
      ],
      button: { label: "Dar o primeiro passo", link: "[link]" },
      note: READ_REPLIES,
    }),
  },
  {
    key: "emails-newsletter-mensal",
    area: "marketing",
    intent: "care",
    name: "Newsletter mensal",
    description: "O resumo do mês em quatro blocos.",
    subject: "O que aconteceu em [mês]",
    html: bulletin({
      title: "O que aconteceu em [mês]",
      text: ["Um resumo rápido do mês, para ler em dois minutos."],
      blocks: [
        [
          "O que lançamos",
          "[Uma ou duas frases sobre a novidade do mês.]",
          "[link]",
        ],
        [
          "O que aprendemos",
          "[Algo que deu certo, ou que deu errado, e o que mudou.]",
        ],
        [
          "Vale a leitura",
          "[Título do conteúdo e por que ele é útil.]",
          "[link]",
        ],
        ["Anote na agenda", "[Evento, data ou prazo do próximo mês.]"],
      ],
      note: "Sobre o que você quer ler no próximo mês? Responda este e-mail e conte.",
    }),
  },
  {
    key: "emails-newsletter-curta",
    area: "marketing",
    intent: "care",
    name: "Newsletter curta",
    description: "Três indicações de leitura para a semana.",
    subject: "Três leituras para esta semana",
    html: bulletin({
      title: "Três leituras para esta semana",
      text: [
        "Separamos três textos sobre [assunto]. Se só der tempo de ler um, comece pelo primeiro.",
      ],
      blocks: [
        [
          "1. [Título do primeiro texto]",
          "[Em uma frase, o que a pessoa vai aprender.]",
          "[link]",
        ],
        [
          "2. [Título do segundo texto]",
          "[Em uma frase, o que a pessoa vai aprender.]",
          "[link]",
        ],
        [
          "3. [Título do terceiro texto]",
          "[Em uma frase, o que a pessoa vai aprender.]",
          "[link]",
        ],
      ],
      note: "Leu algo bom esta semana? Responda com o link, que a gente lê também.",
    }),
  },
  {
    key: "emails-feliz-aniversario",
    area: "postSale",
    intent: "dates",
    name: "Feliz aniversário",
    description: "Parabéns com um presente em forma de cupom.",
    subject: `Feliz aniversário, ${firstName("hoje é o seu dia")}!`,
    html: coupon({
      title: "Feliz aniversário!",
      text: [
        "Hoje o dia é seu, e a gente não ia deixar passar em branco. Preparamos um presente para você usar quando quiser neste mês.",
      ],
      benefit: "[Seu presente, como 15% de desconto]",
      code: "[CUPOM]",
      button: { label: "Usar meu presente", link: "[link]" },
      note: "Válido até [data], uma vez por cliente.",
    }),
  },
  {
    key: "emails-um-ano-juntos",
    area: "postSale",
    intent: "care",
    name: "Um ano juntos",
    description: "Marca o primeiro ano do cliente com você.",
    subject: "Faz um ano que estamos juntos",
    html: letter({
      title: "Faz um ano que estamos juntos",
      text: [
        "Há um ano você escolheu a [sua empresa]. Parece pouco, mas aconteceu bastante coisa: [o que o cliente fez ou conquistou nesse ano].",
        "Obrigado por ficar. Sabemos que você poderia ter escolhido outro caminho em qualquer momento.",
        "Para o próximo ano, o que a gente poderia fazer melhor? Responda este e-mail com uma coisa só.",
      ],
    }),
  },
  {
    key: "emails-obrigado-pela-compra",
    area: "postSale",
    intent: "care",
    name: "Obrigado pela compra",
    description: "Agradece e explica o que acontece agora.",
    subject: `Obrigado, ${firstName("de verdade")}. E agora?`,
    html: letter({
      title: "Obrigado pela compra. E agora?",
      text: [
        `Recebemos o seu pedido de ${PRODUCT}. Daqui para a frente funciona assim:`,
        "1. [O que acontece hoje]",
        "2. [O que acontece em seguida, e em quanto tempo]",
        "3. [Como a pessoa recebe ou começa a usar]",
        "Se alguma coisa sair diferente disso, responda este e-mail e a gente resolve.",
      ],
      button: { label: "Acompanhar meu pedido", link: "[link]" },
    }),
  },
  {
    key: "emails-programa-de-fidelidade",
    area: "postSale",
    intent: "care",
    name: "Programa de fidelidade",
    description: "Mostra os benefícios de quem já é cliente.",
    subject: "Seus benefícios como cliente",
    html: showcase({
      eyebrow: "Programa de fidelidade",
      title: "Seus benefícios como cliente",
      text: [
        "Quem já é cliente tem algumas vantagens que nem sempre lembra de usar. As suas são estas:",
      ],
      items: [
        ["[Primeiro benefício]", "[Como funciona, em uma frase.]"],
        ["[Segundo benefício]", "[Como funciona, em uma frase.]"],
        ["[Terceiro benefício]", "[Como funciona, em uma frase.]"],
      ],
      button: { label: "Ver meus benefícios", link: "[link]" },
      note: "Regras completas em [link do regulamento].",
    }),
  },
  {
    key: "emails-retrospectiva-do-ano",
    area: "marketing",
    intent: "care",
    name: "Retrospectiva do ano",
    description: "O ano em números, com o que vem depois.",
    subject: "Nosso ano em números",
    html: bulletin({
      title: "Nosso ano em números",
      text: [
        "Antes de virar a página, um resumo honesto do que fizemos este ano.",
      ],
      blocks: [
        [
          "[Número] clientes atendidos",
          "[O que esse número significa para quem está lendo.]",
        ],
        [
          "[Número] melhorias entregues",
          "[A que mais fez diferença, e por quê.]",
        ],
        [
          "1 coisa que não deu certo",
          "[O que não funcionou e o que mudou por causa disso.]",
        ],
        ["O que vem no próximo ano", "[Uma ou duas coisas já decididas.]"],
      ],
      note: "Obrigado por ter feito parte disso.",
    }),
  },
  // Promoção
  {
    key: "emails-promocao-simples",
    area: "sales",
    intent: "sell",
    name: "Promoção simples",
    description: "Um produto, um desconto e um botão.",
    subject: `[Desconto] em ${PRODUCT} até [data]`,
    html: offer({
      eyebrow: "Promoção",
      title: `[Desconto] em ${PRODUCT}`,
      text: [
        `Até [data], ${PRODUCT} sai mais barato. É o mesmo produto, com a mesma garantia.`,
        "Serve para você se [para quem o produto é indicado].",
      ],
      price: ["De [preço normal]", "Por [preço com desconto]"],
      button: { label: "Quero aproveitar", link: "[link]" },
      note: WHILE_IT_LASTS,
    }),
  },
  {
    key: "emails-oferta-com-prazo",
    area: "sales",
    intent: "sell",
    name: "Oferta com prazo",
    description: "Para uma condição que acaba mesmo em uma data.",
    subject: "Só até [data]",
    html: offer({
      eyebrow: "Só até [data]",
      title: "[A oferta, em uma frase]",
      text: [
        "Esta condição vale até [data], às [hora]. Depois disso, o valor volta ao normal.",
        "O que está incluído: [primeiro item], [segundo item] e [terceiro item].",
      ],
      price: ["De [preço normal]", "Por [preço da oferta]"],
      button: { label: "Garantir esta condição", link: "[link]" },
      note: WHILE_IT_LASTS,
    }),
  },
  {
    key: "emails-ultimo-dia",
    area: "sales",
    intent: "sell",
    name: "Último dia",
    description: "O lembrete final da promoção. Use só no último dia.",
    subject: "Termina hoje",
    html: offer({
      eyebrow: "Último dia",
      title: "Termina hoje, às [hora]",
      text: [
        `Se você estava pensando em levar ${PRODUCT} com [desconto], hoje é o último dia.`,
        "Se não for para agora, tudo bem. Só não queríamos que passasse sem você saber.",
      ],
      button: { label: "Ver a oferta", link: "[link]" },
      note: WHILE_IT_LASTS,
    }),
  },
  {
    key: "emails-cupom-de-desconto",
    area: "sales",
    intent: "sell",
    name: "Cupom de desconto",
    description: "Um código para usar na hora de pagar.",
    subject: `${firstName("Oi")}, um cupom para você`,
    html: coupon({
      title: "Um cupom para você",
      text: [
        "Separamos um desconto para você. É só copiar o código e colar na hora de pagar.",
      ],
      benefit: "[Desconto] em [onde vale]",
      code: "[CUPOM]",
      button: { label: "Usar o cupom", link: "[link]" },
      note: "Válido até [data]. Não soma com outras promoções.",
    }),
  },
  {
    key: "emails-lancamento",
    area: "marketing",
    intent: "sell",
    name: "Lançamento",
    description: "Apresenta um produto novo e para quem ele serve.",
    subject: `Chegou: ${PRODUCT}`,
    html: offer({
      eyebrow: "Novidade",
      title: `Chegou ${PRODUCT}`,
      text: [
        "Fizemos para quem [problema que o produto resolve].",
        "Com ele você consegue [primeiro resultado], [segundo resultado] e [terceiro resultado].",
        "Não é para todo mundo: se você [quando não vale a pena], fique com [alternativa].",
      ],
      button: { label: "Conhecer", link: "[link]" },
      note: READ_REPLIES,
    }),
  },
  {
    key: "emails-acesso-antecipado",
    area: "marketing",
    intent: "sell",
    name: "Acesso antecipado",
    description: "Abre antes para quem pediu para ser avisado.",
    subject: "Abriu para você primeiro",
    html: offer({
      eyebrow: "Acesso antecipado",
      title: "Abriu para você primeiro",
      text: [
        "Você pediu para saber antes, e aqui está: [a condição] já está valendo para quem entrou na lista.",
        "Para todo mundo, abre em [data].",
      ],
      price: ["De: [preço normal]", "Por: [preço especial]"],
      button: { label: "Entrar antes", link: "[link]" },
      note: "Este acesso vale até [data]. [Outras condições]",
    }),
  },
  {
    key: "emails-pre-venda",
    area: "marketing",
    intent: "sell",
    name: "Pré-venda",
    description: "Compra antecipada, com a data de entrega clara.",
    subject: "Compre antes de todo mundo",
    html: offer({
      eyebrow: "Pré-venda",
      title: `${PRODUCT}, antes de todo mundo`,
      text: [
        "Abrimos a pré-venda para quem está na nossa lista. Quem compra agora recebe primeiro e paga menos.",
        "A entrega começa em [data]. [O que acontece se atrasar.]",
      ],
      price: [
        "No lançamento: [preço normal]",
        "Na pré-venda: [preço especial]",
      ],
      button: { label: "Reservar o meu", link: "[link]" },
      note: "Pré-venda até [data]. [Outras condições]",
    }),
  },
  {
    key: "emails-frete-gratis",
    area: "sales",
    intent: "sell",
    name: "Frete grátis",
    description: "Tira o frete da conta por alguns dias.",
    subject: "Frete grátis até [data]",
    html: coupon({
      title: "Frete grátis até [data]",
      text: [
        "Se o frete era o que faltava para decidir, ele fica por nossa conta até [data].",
      ],
      benefit: "Frete grátis em compras acima de [valor]",
      code: "[CUPOM]",
      button: { label: "Escolher produtos", link: "[link]" },
      note: "Vale para [região de entrega].",
    }),
  },
  {
    key: "emails-combo",
    area: "sales",
    intent: "sell",
    name: "Combo",
    description: "Produtos que saem mais barato juntos.",
    subject: "Leve junto e pague menos",
    html: showcase({
      eyebrow: "Combo",
      title: "Leve junto e pague menos",
      text: [
        "Quem compra um costuma precisar do outro. Juntos, saem por [preço do combo] em vez de [soma dos preços].",
      ],
      items: [
        ["[Primeiro produto]", "[Para que serve.]", "[preço]"],
        ["[Segundo produto]", "[Por que combina com o primeiro.]", "[preço]"],
        ["[Terceiro produto]", "[Por que combina com os outros.]", "[preço]"],
      ],
      button: { label: "Quero o combo", link: "[link]" },
      note: WHILE_IT_LASTS,
    }),
  },
  {
    key: "emails-venda-complementar",
    area: "postSale",
    intent: "sell",
    name: "Venda complementar",
    description: "Sugestões para quem já comprou.",
    subject: "Combina com o que você já tem",
    html: showcase({
      title: "Combina com o que você já tem",
      text: [
        `Você comprou ${PRODUCT} com a gente. Estes três costumam ajudar quem usa:`,
      ],
      items: [
        [
          "[Primeira sugestão]",
          "[O que melhora para quem já tem o produto.]",
          "[preço]",
        ],
        [
          "[Segunda sugestão]",
          "[O que melhora para quem já tem o produto.]",
          "[preço]",
        ],
        [
          "[Terceira sugestão]",
          "[O que melhora para quem já tem o produto.]",
          "[preço]",
        ],
      ],
      button: { label: "Ver as sugestões", link: "[link]" },
      note: READ_REPLIES,
    }),
  },
  {
    key: "emails-mais-vendidos",
    area: "sales",
    intent: "sell",
    name: "Mais vendidos",
    description: "A lista dos campeões de venda do mês.",
    subject: "O que todo mundo está levando",
    html: showcase({
      eyebrow: "Mais vendidos de [mês]",
      title: "O que todo mundo está levando",
      text: ["Se você não sabe por onde começar, comece pelo que mais sai."],
      items: [
        ["1. [Produto]", "[Por que as pessoas escolhem este.]", "[preço]"],
        ["2. [Produto]", "[Por que as pessoas escolhem este.]", "[preço]"],
        ["3. [Produto]", "[Por que as pessoas escolhem este.]", "[preço]"],
      ],
      button: { label: "Ver todos", link: "[link]" },
    }),
  },
  {
    key: "emails-de-volta-ao-estoque",
    area: "sales",
    intent: "sell",
    name: "De volta ao estoque",
    description: "Avisa quem esperava um produto que tinha acabado.",
    subject: `Voltou: ${PRODUCT}`,
    html: offer({
      eyebrow: "De volta ao estoque",
      title: `${PRODUCT} voltou`,
      text: [
        "Você pediu para avisar quando chegasse. Chegou.",
        "Recebemos [quantidade] unidades. Da última vez, acabou em [tempo].",
      ],
      button: { label: "Quero o meu", link: "[link]" },
      note: "Não reservamos sem a compra. A próxima reposição está prevista para [data].",
    }),
  },
  {
    key: "emails-so-para-clientes",
    area: "postSale",
    intent: "sell",
    name: "Só para clientes",
    description: "Uma condição que não está aberta ao público.",
    subject: "Isto não está no site",
    html: coupon({
      title: "Isto não está no site",
      text: [
        "Esta condição é só para quem já é cliente. Não anunciamos em lugar nenhum, e este código foi feito para esta lista.",
      ],
      benefit: "[A condição especial]",
      code: "[CUPOM]",
      button: { label: "Usar agora", link: "[link]" },
      note: "Válido até [data], uma vez por cliente.",
    }),
  },
  // Datas
  {
    key: "emails-ano-novo",
    area: "marketing",
    intent: "dates",
    name: "Ano-Novo",
    description: "Uma mensagem de começo de ano, sem oferta.",
    subject: `${firstName("Oi")}, um bom começo de ano`,
    html: letter({
      title: "Um bom começo de ano",
      text: [
        "Ano novo não resolve nada sozinho, mas ajuda a olhar para o que importa.",
        "Que este seja o ano em que [desejo ligado ao que o cliente busca].",
        "Voltamos a atender em [data]. Se precisar de algo antes, fale com [contato de plantão].",
      ],
    }),
  },
  {
    key: "emails-carnaval",
    area: "marketing",
    intent: "dates",
    name: "Carnaval",
    description: "Oferta e horários antes do feriado.",
    subject: "Antes da folia",
    html: offer({
      eyebrow: "Carnaval",
      title: "Resolva antes da folia",
      text: [
        "Para quem vai viajar, descansar ou cair no samba: pedidos feitos até [data] chegam antes do feriado.",
        "[A oferta de Carnaval, em uma frase.]",
      ],
      button: { label: "Pedir agora", link: "[link]" },
      note: "Fechamos de [data] a [data]. Voltamos a atender em [data].",
    }),
  },
  {
    key: "emails-volta-as-aulas",
    area: "marketing",
    intent: "dates",
    name: "Volta às aulas",
    description: "O que falta para começar o ano letivo.",
    subject: "Tudo pronto para a volta às aulas",
    html: showcase({
      eyebrow: "Volta às aulas",
      title: "Falta alguma coisa na lista?",
      text: [
        "Reunimos o que mais pedem nesta época, para resolver tudo de uma vez.",
      ],
      items: [
        ["[Primeiro item]", "[Detalhe que ajuda a escolher.]", "[preço]"],
        ["[Segundo item]", "[Detalhe que ajuda a escolher.]", "[preço]"],
        ["[Terceiro item]", "[Detalhe que ajuda a escolher.]", "[preço]"],
      ],
      button: { label: "Montar minha lista", link: "[link]" },
      note: "Pedidos até [data] chegam antes do primeiro dia de aula.",
    }),
  },
  {
    key: "emails-dia-da-mulher",
    area: "marketing",
    intent: "dates",
    name: "Dia da Mulher",
    description: "Reconhecimento, sem transformar a data em promoção.",
    subject: "Para elas, hoje e sempre",
    html: letter({
      title: "Para elas, hoje e sempre",
      text: [
        "Hoje queremos falar das mulheres que fazem a [sua empresa]: [nomes e o que cada uma faz].",
        "Também é dia de olhar para o que ainda falta. Aqui, este ano, nosso compromisso é [compromisso concreto].",
        "Às clientes, às parceiras e à nossa equipe: obrigado.",
      ],
    }),
  },
  {
    key: "emails-pascoa",
    area: "marketing",
    intent: "dates",
    name: "Páscoa",
    description: "Opções de Páscoa, com o prazo da encomenda.",
    subject: "Páscoa com [sua empresa]",
    html: showcase({
      eyebrow: "Páscoa",
      title: "Para dividir na Páscoa",
      text: [
        "As encomendas vão até [data]. Escolha com calma, e a gente cuida do resto.",
      ],
      items: [
        ["[Primeira opção]", "[O que vem, para quantas pessoas.]", "[preço]"],
        ["[Segunda opção]", "[O que vem, para quantas pessoas.]", "[preço]"],
        ["[Terceira opção]", "[O que vem, para quantas pessoas.]", "[preço]"],
      ],
      button: { label: "Fazer a encomenda", link: "[link]" },
      note: "Entregas em [região], até [data].",
    }),
  },
  {
    key: "emails-dia-das-maes",
    area: "marketing",
    intent: "dates",
    name: "Dia das Mães",
    description: "Ideias de presente por faixa de preço.",
    subject: "Já escolheu o presente dela?",
    html: showcase({
      eyebrow: "Dia das Mães",
      title: "Já escolheu o presente dela?",
      text: [
        "Três ideias, para três bolsos. Todas chegam a tempo se você pedir até [data].",
        'Esta data não é fácil para você? Responda com "não quero" e não mandamos mais nada sobre ela.',
      ],
      items: [
        ["[Até um valor]", "[O presente e por que ela vai gostar.]", "[preço]"],
        [
          "[Até outro valor]",
          "[O presente e por que ela vai gostar.]",
          "[preço]",
        ],
        [
          "[Para caprichar]",
          "[O presente e por que ela vai gostar.]",
          "[preço]",
        ],
      ],
      button: { label: "Escolher o presente", link: "[link]" },
      note: "[Prazo e condições de troca do presente.]",
    }),
  },
  {
    key: "emails-dia-dos-namorados",
    area: "marketing",
    intent: "dates",
    name: "Dia dos Namorados",
    description: "Presentes para quem deixou para a última hora, ou não.",
    subject: "Presentes que dizem mais",
    html: showcase({
      eyebrow: "Dia dos Namorados",
      title: "Presentes que dizem mais",
      text: [
        "Presente bom é o que mostra que você prestou atenção. Alguns que costumam acertar:",
      ],
      items: [
        ["[Primeiro presente]", "[Para quem gosta de quê.]", "[preço]"],
        ["[Segundo presente]", "[Para quem gosta de quê.]", "[preço]"],
        ["[Terceiro presente]", "[Para quem gosta de quê.]", "[preço]"],
      ],
      button: { label: "Ver presentes", link: "[link]" },
      note: "Pedidos até [data] chegam antes do dia 12.",
    }),
  },
  {
    key: "emails-dia-dos-pais",
    area: "marketing",
    intent: "dates",
    name: "Dia dos Pais",
    description: "Presentes para o pai que diz que não precisa de nada.",
    subject: "Para o seu pai",
    html: showcase({
      eyebrow: "Dia dos Pais",
      title: "Para o pai que diz que não precisa de nada",
      text: ["Ele vai dizer que não precisava. E vai usar no dia seguinte."],
      items: [
        ["[Primeiro presente]", "[Para o pai que gosta de quê.]", "[preço]"],
        ["[Segundo presente]", "[Para o pai que gosta de quê.]", "[preço]"],
        ["[Terceiro presente]", "[Para o pai que gosta de quê.]", "[preço]"],
      ],
      button: { label: "Escolher o presente", link: "[link]" },
      note: "Pedidos até [data] chegam a tempo.",
    }),
  },
  {
    key: "emails-dia-do-cliente",
    area: "postSale",
    intent: "dates",
    name: "Dia do Cliente",
    description: "Um agradecimento em forma de cupom.",
    subject: `${firstName("Oi")}, hoje o dia é seu`,
    html: coupon({
      title: "Hoje o dia é seu",
      text: [
        "Dia do Cliente existe para lembrar a gente do óbvio: sem você, isto aqui não existiria. Obrigado.",
      ],
      benefit: "[Seu presente de hoje]",
      code: "[CUPOM]",
      button: { label: "Usar hoje", link: "[link]" },
      note: "Válido só hoje, [data].",
    }),
  },
  {
    key: "emails-dia-das-criancas",
    area: "marketing",
    intent: "dates",
    name: "Dia das Crianças",
    description: "Presentes por idade, para facilitar a escolha.",
    subject: "A lista das crianças",
    html: showcase({
      eyebrow: "Dia das Crianças",
      title: "A lista das crianças, por idade",
      text: ["Para acertar no presente mesmo sem conhecer tão bem a criança."],
      items: [
        [
          "Até 3 anos: [presente]",
          "[Por que funciona nesta idade.]",
          "[preço]",
        ],
        [
          "De 4 a 7 anos: [presente]",
          "[Por que funciona nesta idade.]",
          "[preço]",
        ],
        [
          "De 8 a 12 anos: [presente]",
          "[Por que funciona nesta idade.]",
          "[preço]",
        ],
      ],
      button: { label: "Ver por idade", link: "[link]" },
      note: "Pedidos até [data] chegam antes do dia 12.",
    }),
  },
  {
    key: "emails-black-friday",
    area: "marketing",
    intent: "dates",
    name: "Black Friday",
    description: "A abertura da Black Friday, com o preço de antes à vista.",
    subject: "Começou a Black Friday",
    html: offer({
      eyebrow: "Black Friday",
      title: "[Desconto] em [produtos], de verdade",
      text: [
        "Sem metade do dobro: o preço de antes é o que cobrávamos em [mês].",
        "Vale até [data], às [hora], ou até acabar o estoque.",
      ],
      price: ["Em [mês]: [preço normal]", "Hoje: [preço de Black Friday]"],
      button: { label: "Ver as ofertas", link: "[link]" },
      note: WHILE_IT_LASTS,
    }),
  },
  {
    key: "emails-natal",
    area: "marketing",
    intent: "dates",
    name: "Natal",
    description: "Boas festas, com os horários do fim do ano.",
    subject: `Boas festas, ${firstName("de todos nós")}`,
    html: letter({
      title: "Boas festas",
      text: [
        "Este ano teve [algo marcante do ano para a empresa e os clientes]. Obrigado por estar por perto.",
        "Que o seu Natal seja com quem importa, e sem pressa.",
        "Estaremos fechados de [data] a [data]. Em caso de urgência, fale com [contato de plantão].",
      ],
    }),
  },
  // Conteúdo
  {
    key: "emails-material-para-baixar",
    area: "marketing",
    intent: "attract",
    name: "Material para baixar",
    description: "Entrega o material que a pessoa pediu.",
    subject: "Seu [material] está pronto",
    html: offer({
      eyebrow: "Material gratuito",
      title: "Seu [material] está pronto",
      text: [
        "Aqui está o que você pediu. São [número] páginas, e dá para ler em [tempo].",
        "Se estiver sem tempo, vá direto para [a parte mais útil].",
      ],
      button: { label: "Baixar agora", link: "[link]" },
      note: "Ficou com alguma dúvida depois de ler? Responda este e-mail.",
    }),
  },
  {
    key: "emails-caso-de-sucesso",
    area: "marketing",
    intent: "attract",
    name: "Caso de sucesso",
    description: "A história de um cliente, com o resultado em destaque.",
    subject: "Como [cliente] resolveu [problema]",
    html: story({
      title: "Como [cliente] resolveu [problema]",
      text: [
        "[Cliente] é [o que a empresa ou a pessoa faz] e nos deixou contar esta história.",
      ],
      steps: [
        ["O problema", "[O que acontecia antes, com um exemplo do dia a dia.]"],
        ["O que já tinha tentado", "[O que não funcionou, e por quê.]"],
        ["O que mudou", "[O que foi feito, passo a passo.]"],
      ],
      result: [
        "[Resultado em número]",
        "[Em quanto tempo, comparado com o quê]",
      ],
      button: { label: "Ler a história completa", link: "[link]" },
      note: "Resultados variam de acordo com cada caso.",
    }),
  },
  {
    key: "emails-guia-passo-a-passo",
    area: "marketing",
    intent: "attract",
    name: "Guia passo a passo",
    description: "Ensina uma tarefa inteira dentro do e-mail.",
    subject: "[Tarefa] em cinco passos",
    html: bulletin({
      title: "[Tarefa] em cinco passos",
      text: [
        "Dá para fazer hoje, em [tempo]. Você vai precisar de [o que é necessário].",
      ],
      blocks: [
        ["1. [Primeiro passo]", "[O que fazer e como saber que deu certo.]"],
        ["2. [Segundo passo]", "[O que fazer e como saber que deu certo.]"],
        ["3. [Terceiro passo]", "[O que fazer e como saber que deu certo.]"],
        ["4. [Quarto passo]", "[O que fazer e como saber que deu certo.]"],
        ["5. [Quinto passo]", "[O que fazer e como saber que deu certo.]"],
      ],
      note: "Travou em algum passo? Responda com o número dele.",
    }),
  },
  {
    key: "emails-artigos-do-mes",
    area: "marketing",
    intent: "attract",
    name: "Artigos do mês",
    description: "Os textos mais lidos do blog no mês.",
    subject: "O melhor do blog em [mês]",
    html: bulletin({
      title: "O melhor do blog em [mês]",
      text: ["Os textos que mais gente leu até o fim neste mês."],
      blocks: [
        ["[Título do mais lido]", "[Resumo em duas linhas.]", "[link]"],
        ["[Título do segundo]", "[Resumo em duas linhas.]", "[link]"],
        ["[Título do terceiro]", "[Resumo em duas linhas.]", "[link]"],
      ],
      button: { label: "Ver todos os artigos", link: "[link do blog]" },
    }),
  },
  {
    key: "emails-video-ou-aula",
    area: "marketing",
    intent: "attract",
    name: "Vídeo ou aula",
    description: "Convida para assistir a uma aula gravada.",
    subject: "Aula nova: [tema]",
    html: invitation({
      eyebrow: "Aula nova",
      title: "[Tema da aula]",
      text: [
        "Nesta aula, [quem apresenta] mostra [o que a pessoa vai aprender], do começo ao fim.",
      ],
      facts: [
        ["Duração", "[duração]"],
        ["Para quem", "[nível ou perfil]"],
        ["Ao final", "[o que a pessoa saberá fazer]"],
      ],
      button: { label: "Assistir", link: "[link]" },
      note: READ_REPLIES,
    }),
  },
  {
    key: "emails-perguntas-frequentes",
    area: "service",
    intent: "attract",
    name: "Perguntas frequentes",
    description: "Responde as quatro dúvidas que mais chegam.",
    subject: "O que mais nos perguntam",
    html: bulletin({
      title: "O que mais nos perguntam",
      text: [
        "Juntamos as quatro perguntas que mais chegam, com a resposta direta.",
      ],
      blocks: [
        ["[Primeira pergunta]?", "[Resposta em duas ou três frases.]"],
        ["[Segunda pergunta]?", "[Resposta em duas ou três frases.]"],
        ["[Terceira pergunta]?", "[Resposta em duas ou três frases.]"],
        ["[Quarta pergunta]?", "[Resposta em duas ou três frases.]"],
      ],
      note: "Sua pergunta não está aqui? Responda este e-mail com ela.",
    }),
  },
  // Evento
  {
    key: "emails-convite-para-evento",
    area: "marketing",
    intent: "event",
    name: "Convite para evento",
    description: "Convite presencial com data, hora e lugar.",
    subject: "Você é nosso convidado",
    html: invitation({
      eyebrow: "Convite",
      title: "[Nome do evento]",
      text: [
        "Queremos ter você com a gente. Vamos falar sobre [tema], com [quem participa].",
        "[O que a pessoa leva de lá, em uma frase.]",
      ],
      facts: [
        ["Quando", "[data], às [hora]"],
        ["Onde", "[endereço]"],
        ["Valor", "[valor, ou gratuito]"],
      ],
      button: { label: "Confirmar presença", link: "[link]" },
      note: "Vagas limitadas a [número] pessoas. Confirme até [data].",
    }),
  },
  {
    key: "emails-convite-para-webinar",
    area: "marketing",
    intent: "event",
    name: "Convite para webinar",
    description: "Convite para um encontro ao vivo, pela internet.",
    subject: "Ao vivo: [tema], dia [data]",
    html: invitation({
      eyebrow: "Ao vivo e gratuito",
      title: "[Tema do webinar]",
      text: [
        "Um encontro para quem [problema ou objetivo do público].",
        "Você vai ver: [primeiro ponto], [segundo ponto] e [terceiro ponto]. No fim, respondemos perguntas.",
      ],
      facts: [
        ["Quando", "[data], às [hora]"],
        ["Duração", "[duração]"],
        ["Com", "[quem apresenta]"],
      ],
      button: { label: "Quero participar", link: "[link]" },
      note: "Não pode na hora? Inscreva-se mesmo assim: mandamos a gravação.",
    }),
  },
  {
    key: "emails-inscricao-confirmada",
    area: "marketing",
    intent: "event",
    name: "Inscrição confirmada",
    description: "Confirma a inscrição e diz como participar.",
    subject: "Sua inscrição está confirmada",
    html: notice({
      title: "Sua inscrição está confirmada",
      text: [
        "Seu lugar está garantido em [nome do evento]. Guarde este e-mail, porque tudo o que você precisa está aqui.",
      ],
      facts: [
        ["Quando", "[data], às [hora]"],
        ["Onde", "[endereço ou link]"],
        ["Leve", '[o que levar, ou "nada"]'],
      ],
      button: { label: "Colocar na agenda", link: "[link]" },
      note: "Não vai poder ir? Responda este e-mail para liberar a vaga.",
    }),
  },
  {
    key: "emails-lembrete-do-evento",
    area: "marketing",
    intent: "event",
    name: "Lembrete do evento",
    description: "Para mandar na véspera.",
    subject: `É amanhã, ${firstName("não esqueça")}`,
    html: invitation({
      eyebrow: "É amanhã",
      title: "[Nome do evento]",
      text: [
        "Só passando para lembrar. Chegue alguns minutos antes, para começarmos na hora.",
      ],
      facts: [
        ["Quando", "Amanhã, às [hora]"],
        ["Onde", "[endereço ou link]"],
      ],
      button: { label: "Ver como chegar ou entrar", link: "[link]" },
      note: "Tem alguma pergunta para levarmos? Responda este e-mail.",
    }),
  },
  {
    key: "emails-obrigado-por-participar",
    area: "marketing",
    intent: "event",
    name: "Obrigado por participar",
    description: "Agradece e entrega o que foi prometido.",
    subject: "Obrigado por estar com a gente",
    html: letter({
      title: "Obrigado por estar com a gente",
      text: [
        "Foi muito bom ter você em [nome do evento].",
        "Como prometido, aqui estão [os materiais, a apresentação ou os links citados].",
        "Uma pergunta, para o próximo ser melhor: qual parte você teria cortado?",
      ],
      button: { label: "Pegar os materiais", link: "[link]" },
    }),
  },
  {
    key: "emails-veja-a-gravacao",
    area: "marketing",
    intent: "event",
    name: "Veja a gravação",
    description: "Para quem se inscreveu e não conseguiu ir.",
    subject: "Perdeu? A gravação está aqui",
    html: invitation({
      eyebrow: "Gravação",
      title: "[Tema do encontro]",
      text: [
        "Acontece. A gravação está inteira, e você pode ver no seu tempo. Se tiver só dez minutos, comece por [minuto da melhor parte].",
      ],
      facts: [
        ["Duração", "[duração]"],
        ["Disponível", "até [data]"],
      ],
      button: { label: "Assistir à gravação", link: "[link]" },
      note: "Ficou com dúvida em algum ponto? Responda este e-mail.",
    }),
  },
  // Retorno
  {
    key: "emails-reativacao",
    area: "postSale",
    intent: "resume",
    name: "Reativação",
    description: "Retoma o contato com quem parou de aparecer.",
    subject: "Faz tempo que você não aparece",
    html: letter({
      title: "Faz tempo que você não aparece",
      text: [
        "Notamos que faz um tempo que você não [compra, acessa ou visita]. Não tem problema: cada um tem seu momento.",
        "Desde a última vez, mudou bastante coisa por aqui: [primeira novidade] e [segunda novidade].",
        "Se quiser dar uma olhada, a porta está aberta. Se foi algo que fizemos, conte respondendo este e-mail.",
      ],
      button: { label: "Ver o que mudou", link: "[link]" },
    }),
  },
  {
    key: "emails-sentimos-sua-falta",
    area: "postSale",
    intent: "resume",
    name: "Sentimos sua falta",
    description: "Um incentivo para voltar a comprar.",
    subject: "Volte com [desconto]",
    html: coupon({
      title: "Sentimos sua falta",
      text: [
        "Faz [tempo] desde a sua última compra. Se faltava um empurrãozinho para voltar, aqui está ele.",
      ],
      benefit: "[Desconto] para voltar",
      code: "[CUPOM]",
      button: { label: "Voltar a comprar", link: "[link]" },
      note: "Válido até [data], uma vez por cliente.",
    }),
  },
  {
    key: "emails-carrinho-abandonado",
    area: "sales",
    intent: "resume",
    name: "Carrinho abandonado",
    description: "Lembra o que ficou no carrinho.",
    subject: "Seu carrinho ainda está aqui",
    html: showcase({
      title: "Seu carrinho ainda está aqui",
      text: [
        "Guardamos o que você escolheu. Se parou por causa de alguma dúvida, responda este e-mail que a gente ajuda.",
      ],
      items: [
        ["[Produto do carrinho]", "[Tamanho, cor ou modelo]", "[preço]"],
        ["[Produto do carrinho]", "[Tamanho, cor ou modelo]", "[preço]"],
      ],
      button: { label: "Voltar ao carrinho", link: "[link]" },
      note: "O carrinho fica guardado até [data]. O estoque não é reservado.",
    }),
  },
  {
    key: "emails-hora-de-renovar",
    area: "postSale",
    intent: "resume",
    name: "Hora de renovar",
    description: "Avisa o vencimento e o que acontece depois.",
    subject: "Seu plano vence em breve",
    html: notice({
      title: "Seu plano vence em breve",
      text: [
        "Seu plano está perto do vencimento. Para continuar sem interrupção, a renovação precisa ser feita até a data abaixo.",
      ],
      facts: [
        ["Plano", "[nome do plano]"],
        ["Vence em", "[data]"],
        ["Renovação", "[valor e forma de pagamento]"],
        ["Se não renovar", "[o que acontece]"],
      ],
      button: { label: "Renovar agora", link: "[link]" },
      note: "Quer mudar de plano ou cancelar? Responda este e-mail, sem burocracia.",
    }),
  },
  {
    key: "emails-novidades-do-produto",
    area: "postSale",
    intent: "care",
    name: "Novidades do produto",
    description: "O que mudou, contado pelo que a pessoa ganha.",
    subject: `O que há de novo em ${PRODUCT}`,
    html: bulletin({
      title: `O que há de novo em ${PRODUCT}`,
      text: [
        "Três mudanças que já estão valendo. [O que a pessoa precisa fazer para usar.]",
      ],
      blocks: [
        [
          "[Primeira novidade]",
          "Antes, [como era]. Agora, [como ficou].",
          "[link]",
        ],
        [
          "[Segunda novidade]",
          "Antes, [como era]. Agora, [como ficou].",
          "[link]",
        ],
        [
          "[Terceira novidade]",
          "Antes, [como era]. Agora, [como ficou].",
          "[link]",
        ],
      ],
      note: "Qual melhoria você quer ver em seguida? Responda e a gente anota.",
    }),
  },
  {
    key: "emails-dica-de-uso",
    area: "postSale",
    intent: "care",
    name: "Dica de uso",
    description: "Mostra um recurso que quase ninguém descobre.",
    subject: "Você já usa isto?",
    html: letter({
      title: "Você já usa isto?",
      text: [
        `Tem uma coisa em ${PRODUCT} que quase ninguém descobre sozinho: [o recurso].`,
        "Serve para [o que resolve]. Para usar: [passo 1], depois [passo 2].",
        "Teste hoje e veja se economiza algum tempo.",
      ],
      button: { label: "Ver como funciona", link: "[link]" },
    }),
  },
  // Opinião
  {
    key: "emails-pesquisa-de-satisfacao",
    area: "postSale",
    intent: "feedback",
    name: "Pesquisa de satisfação",
    description: "Uma pergunta e quatro respostas, cada uma com o seu link.",
    subject: "Como foi sua experiência?",
    html: notice({
      title: "Como foi sua experiência?",
      text: [
        "Você passou por [atendimento, compra ou visita] há pouco. Como foi? Um clique basta.",
      ],
      scale: {
        answers: ["Ruim", "Regular", "Boa", "Ótima"],
        link: "link da resposta",
      },
      note: "Lemos todas as respostas. Se algo deu errado, responda este e-mail e a gente resolve.",
    }),
  },
  {
    key: "emails-nota-de-0-a-10",
    area: "postSale",
    intent: "feedback",
    name: "Nota de 0 a 10",
    description: "A pergunta do NPS, com um link para cada nota.",
    subject: "De 0 a 10, quanto nos indicaria?",
    html: notice({
      title: "De 0 a 10, quanto nos indicaria?",
      text: [
        "Se um amigo pedisse uma indicação, qual a chance de você falar da [sua empresa]?",
      ],
      scale: {
        answers: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
        link: "link da nota",
        ends: ["Não indicaria", "Indicaria com certeza"],
      },
      note: "Quer contar o motivo da nota? Responda este e-mail.",
    }),
  },
  {
    key: "emails-avalie-sua-compra",
    area: "postSale",
    intent: "feedback",
    name: "Avalie sua compra",
    description: "Pede uma nota de 1 a 5 para o produto que chegou.",
    subject: "O que achou do seu pedido?",
    html: notice({
      title: "O que achou do seu pedido?",
      text: [
        `${PRODUCT} já chegou por aí? Conte o que achou. Sua avaliação ajuda quem está em dúvida.`,
      ],
      scale: {
        answers: ["1", "2", "3", "4", "5"],
        link: "link da nota",
        ends: ["Não gostei", "Gostei muito"],
      },
      note: "Chegou com defeito ou diferente do que pediu? Responda este e-mail antes de avaliar.",
    }),
  },
  {
    key: "emails-ajude-a-escolher",
    area: "marketing",
    intent: "feedback",
    name: "Ajude a escolher",
    description: "Uma votação entre duas opções.",
    subject: "Qual você prefere?",
    html: showcase({
      eyebrow: "Votação",
      title: "Qual você prefere?",
      text: [
        "Estamos entre duas opções e preferimos perguntar a adivinhar. Responda este e-mail com A ou B.",
      ],
      items: [
        ["Opção A: [nome]", "[O que tem de diferente.]"],
        ["Opção B: [nome]", "[O que tem de diferente.]"],
      ],
      button: { label: "Votar", link: "[link da votação]" },
      note: "A votação vai até [data]. Contamos o resultado para todo mundo.",
    }),
  },
  // Comunicado
  {
    key: "emails-mudanca-de-preco",
    area: "operations",
    intent: "notice",
    name: "Mudança de preço",
    description: "Comunica o reajuste com antecedência e clareza.",
    subject: "Nossos preços mudam em [data]",
    html: notice({
      title: "Nossos preços mudam em [data]",
      text: [
        "Vamos reajustar os preços, e você está sabendo com antecedência.",
        "O motivo: [o motivo, em uma frase]. O último reajuste foi em [mês e ano].",
      ],
      facts: [
        ["Hoje", "[valor atual]"],
        ["Novo valor", "[valor novo]"],
        ["A partir de", "[data]"],
        ["Seu contrato", "[o que muda para quem já é cliente]"],
      ],
      note: "Se isso pesar no seu orçamento, responda este e-mail antes de [data] para vermos opções.",
    }),
  },
  {
    key: "emails-novo-endereco-ou-horario",
    area: "operations",
    intent: "notice",
    name: "Novo endereço ou horário",
    description: "Onde e quando atendemos a partir de agora.",
    subject: "Mudamos: veja onde e quando",
    html: notice({
      title: "Mudamos: veja onde e quando",
      text: [
        "A partir de [data], atendemos em outro lugar e em outro horário. Telefone e e-mail continuam os mesmos.",
      ],
      facts: [
        ["Endereço", "[novo endereço]"],
        ["Horário", "[dias e horários]"],
        ["Como chegar", "[ponto de referência ou estacionamento]"],
      ],
      button: { label: "Abrir no mapa", link: "[link do mapa]" },
    }),
  },
  {
    key: "emails-manutencao-programada",
    area: "operations",
    intent: "notice",
    name: "Manutenção programada",
    description: "Avisa a parada e o que fica fora do ar.",
    subject: "Vamos parar por [duração] em [data]",
    html: notice({
      title: "Vamos parar por [duração] em [data]",
      text: [
        "Precisamos fazer uma manutenção. Escolhemos o horário de menor uso, mas algumas coisas ficam fora do ar.",
      ],
      facts: [
        ["Começa", "[data], às [hora]"],
        ["Termina", "[data], às [hora]"],
        ["Fora do ar", "[o que não funciona]"],
        ["Continua", "[o que segue funcionando]"],
      ],
      button: { label: "Acompanhar a situação", link: "[link]" },
      note: "Você não precisa fazer nada. Seus dados não mudam.",
    }),
  },
  {
    key: "emails-atualizacao-dos-termos",
    area: "operations",
    intent: "notice",
    name: "Atualização dos termos",
    description: "Resume em linguagem simples o que mudou nos termos.",
    subject: "Atualizamos nossos termos",
    html: notice({
      title: "Atualizamos nossos termos",
      text: [
        "Mudamos os nossos termos de uso e a política de privacidade. Em linguagem simples, o que muda é isto:",
        "1. [Primeira mudança]",
        "2. [Segunda mudança]",
      ],
      facts: [
        ["Valem desde", "[data]"],
        ["Se discordar", "[o que a pessoa pode fazer]"],
      ],
      button: { label: "Ler o texto completo", link: "[link]" },
      note: READ_REPLIES,
    }),
  },
  {
    key: "emails-recesso-e-feriado",
    area: "operations",
    intent: "notice",
    name: "Recesso e feriado",
    description: "Os dias fechados e quem chamar em urgência.",
    subject: "Como funcionamos no feriado",
    html: notice({
      title: "Como funcionamos no feriado",
      text: [
        "Para você se programar, estes são os nossos horários em [feriado ou recesso].",
      ],
      facts: [
        ["Fechado", "de [data] a [data]"],
        ["Voltamos", "[data], às [hora]"],
        ["Urgências", "[contato de plantão]"],
      ],
      note: "Mensagens enviadas nesse período serão respondidas a partir de [data].",
    }),
  },
  // Segmento
  {
    key: "emails-hora-do-retorno",
    area: "segment",
    intent: "resume",
    name: "Hora do retorno",
    description: "Para clínicas: chama o paciente para voltar.",
    subject: "Está na hora do seu retorno",
    html: notice({
      title: "Está na hora do seu retorno",
      text: [
        "Pelo nosso controle, está na época de você voltar para uma nova consulta. Escolha o melhor horário, que a gente reserva.",
      ],
      facts: [
        ["Horários", "[dias e horários de atendimento]"],
        ["Endereço", "[endereço]"],
      ],
      button: { label: "Marcar horário", link: "[link]" },
      note: "Já marcou ou voltou recentemente? Então desconsidere este aviso.",
    }),
  },
  {
    key: "emails-imoveis-selecionados",
    area: "segment",
    intent: "sell",
    name: "Imóveis selecionados",
    description: "Para imobiliárias: três imóveis da região procurada.",
    subject: "Imóveis novos em [região]",
    html: showcase({
      eyebrow: "[Região]",
      title: "Três imóveis que acabaram de entrar",
      text: [
        "Separamos pelo que você nos contou: [perfil da busca]. Se algum chamar a atenção, visitamos juntos.",
      ],
      items: [
        ["[Tipo e bairro]", "[Quartos, vagas e área]", "[preço]"],
        ["[Tipo e bairro]", "[Quartos, vagas e área]", "[preço]"],
        ["[Tipo e bairro]", "[Quartos, vagas e área]", "[preço]"],
      ],
      button: { label: "Agendar uma visita", link: "[link]" },
      note: "Mudou o que você procura? Responda este e-mail. [Nome e CRECI]",
    }),
  },
  {
    key: "emails-matriculas-abertas",
    area: "segment",
    intent: "sell",
    name: "Matrículas abertas",
    description: "Para escolas e cursos: a turma que vai começar.",
    subject: "Matrículas abertas para [turma]",
    html: invitation({
      eyebrow: "Matrículas abertas",
      title: "[Nome do curso ou turma]",
      text: [
        "Abrimos as matrículas para a próxima turma. O curso é para quem [perfil do aluno].",
        "Antes de decidir, você pode assistir a uma aula: é só responder este e-mail.",
      ],
      facts: [
        ["Início", "[data]"],
        ["Aulas", "[dias e horários]"],
        ["Investimento", "[valor e condições]"],
      ],
      button: { label: "Fazer a matrícula", link: "[link]" },
      note: "Matrículas até [data], ou até completar a turma de [número] alunos.",
    }),
  },
  {
    key: "emails-cardapio-da-semana",
    area: "segment",
    intent: "sell",
    name: "Cardápio da semana",
    description: "Para restaurantes: os pratos da semana.",
    subject: "O que sai do forno esta semana",
    html: showcase({
      eyebrow: "Semana de [data]",
      title: "O que sai do forno esta semana",
      text: [
        "Os pratos que preparamos para os próximos dias. Dá para comer aqui, retirar ou receber em casa.",
      ],
      items: [
        ["[Prato]", "[Ingredientes principais e dia]", "[preço]"],
        ["[Prato]", "[Ingredientes principais e dia]", "[preço]"],
        ["[Prato]", "[Ingredientes principais e dia]", "[preço]"],
      ],
      button: { label: "Pedir ou reservar", link: "[link]" },
      note: "Alergia ou restrição? Avise no pedido. Funcionamos [dias e horários].",
    }),
  },
  {
    key: "emails-roteiros-de-viagem",
    area: "segment",
    intent: "attract",
    name: "Roteiros de viagem",
    description: "Para agências: destinos para a próxima temporada.",
    subject: "Para onde vamos em [mês]?",
    html: showcase({
      eyebrow: "Roteiros de [mês]",
      title: "Para onde vamos em [mês]?",
      text: [
        "Três ideias de viagem para a época, com o que está incluído em cada uma.",
      ],
      items: [
        [
          "[Destino], [número] noites",
          "[O que está incluído]",
          "A partir de [preço]",
        ],
        [
          "[Destino], [número] noites",
          "[O que está incluído]",
          "A partir de [preço]",
        ],
        [
          "[Destino], [número] noites",
          "[O que está incluído]",
          "A partir de [preço]",
        ],
      ],
      button: { label: "Montar meu roteiro", link: "[link]" },
      note: "Preços por pessoa, em [tipo de quarto], sujeitos a disponibilidade na data da reserva.",
    }),
  },
  {
    key: "emails-revisao-do-veiculo",
    area: "segment",
    intent: "resume",
    name: "Revisão do veículo",
    description: "Para oficinas: a revisão que está para vencer.",
    subject: "Seu carro pede revisão",
    html: notice({
      title: "Seu carro pede revisão",
      text: [
        "Pela data da última visita, está na hora de revisar o carro. Costuma sair mais barato do que esperar aparecer um problema.",
      ],
      facts: [
        ["Última visita", "[data]"],
        ["O que olhamos", "[itens da revisão]"],
        ["Tempo", "[quanto demora]"],
        ["Valor", "[valor ou a partir de quanto]"],
      ],
      button: { label: "Agendar a revisão", link: "[link]" },
      note: "Nada é trocado sem você aprovar antes.",
    }),
  },
  {
    key: "emails-conta-de-luz-menor",
    area: "segment",
    intent: "attract",
    name: "Conta de luz menor",
    description: "Para energia solar: um caso real, com a conta na mão.",
    subject: "Quanto você pagaria com energia solar?",
    html: story({
      title: "Quanto você pagaria com energia solar?",
      text: [
        "Em vez de prometer, mostramos a conta de [cliente que autorizou], de [cidade].",
      ],
      steps: [
        ["Antes", "Conta média de [valor] por mês, em [tipo de imóvel]."],
        ["O que instalamos", "[Número] painéis, em [tempo de instalação]."],
        ["Quanto custou", "[Investimento], pago em [forma de pagamento]."],
      ],
      result: ["[Valor da conta hoje]", "por mês, desde [data]"],
      button: { label: "Simular a minha conta", link: "[link]" },
      note: "O resultado depende do consumo, do telhado e da distribuidora. Fazemos o cálculo antes de você decidir.",
    }),
  },
  {
    key: "emails-vagas-abertas",
    area: "segment",
    intent: "notice",
    name: "Vagas abertas",
    description: "Para recrutar: as vagas, com o salário à vista.",
    subject: "Estamos contratando",
    html: bulletin({
      title: "Estamos contratando",
      text: [
        "Procuramos pessoas para [área ou equipe]. Se não for para você, talvez conheça alguém.",
      ],
      blocks: [
        [
          "[Primeira vaga]",
          "[O que a pessoa vai fazer. Local, jornada e salário.]",
          "[link]",
        ],
        [
          "[Segunda vaga]",
          "[O que a pessoa vai fazer. Local, jornada e salário.]",
          "[link]",
        ],
      ],
      button: { label: "Ver todas as vagas", link: "[link]" },
      note: "Candidaturas até [data]. [Quando e como vocês respondem.]",
    }),
  },
];

/** E-mails in HTML, on the eight layouts. What only the account knows is
 *  between square brackets, the addresses of the buttons too. */
export const HTML_EMAILS: MarketplaceModel[] = READY.map(toModel);
