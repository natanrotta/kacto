import type {
  MarketplaceArea,
  MarketplaceEmailIntent,
} from "@kacto/shared-types";
import type { MarketplaceModel } from "@modules/marketplace/domain/value-object/marketplace-model";
import { emailsOf } from "@modules/marketplace/util/kit";

interface ReadySeries {
  key: `emails-serie-${string}`;
  area: MarketplaceArea;
  intent: MarketplaceEmailIntent;
  name: string;
  description: string;
  /** The key of each e-mail and the day it is best sent, counted from the
   *  start of the series. */
  steps: [key: string, day: number][];
}

const toModel = ({ steps, ...rest }: ReadySeries): MarketplaceModel => ({
  ...rest,
  kind: "emails",
  emails: emailsOf(steps.map(([key]) => key)).map((email, index) => ({
    ...email,
    name: `${rest.name} · ${index + 1}. ${email.name}`,
    day: steps[index]?.[1] ?? 0,
  })),
});

const READY: ReadySeries[] = [
  {
    key: "emails-serie-prospeccao-fria",
    area: "sales",
    intent: "capture",
    name: "Prospecção fria",
    description:
      "Para quem nunca falou com você: quatro contatos, sem insistir.",
    steps: [
      ["emails-primeiro-contato", 0],
      ["emails-isso-acontece-ai-tambem", 3],
      ["emails-historia-de-um-cliente", 7],
      ["emails-ultima-mensagem", 12],
    ],
  },
  {
    key: "emails-serie-duvida-antes-da-oferta",
    area: "sales",
    intent: "question",
    name: "Dúvida antes da oferta",
    description: "Perguntas primeiro, convite para conversar só no fim.",
    steps: [
      ["emails-uma-pergunta-so", 0],
      ["emails-o-custo-escondido", 4],
      ["emails-duas-formas-de-fazer", 8],
      ["emails-conversa-de-15-minutos", 12],
    ],
  },
  {
    key: "emails-serie-educar-o-lead-novo",
    area: "marketing",
    intent: "attract",
    name: "Educar o lead novo",
    description: "De quem baixou um material até o convite para testar.",
    steps: [
      ["emails-baixou-nosso-material", 0],
      ["emails-dica-de-dois-minutos", 3],
      ["emails-um-erro-comum", 7],
      ["emails-caso-parecido-com-o-seu", 11],
      ["emails-convite-para-testar", 15],
    ],
  },
  {
    key: "emails-serie-depois-da-proposta",
    area: "sales",
    intent: "sell",
    name: "Depois da proposta enviada",
    description: "Tira as dúvidas de quem recebeu a proposta e não respondeu.",
    steps: [
      ["emails-depois-da-proposta", 2],
      ["emails-tirar-a-ultima-duvida", 5],
      ["emails-opcao-menor", 9],
      ["emails-ultima-mensagem", 15],
    ],
  },
  {
    key: "emails-serie-chegada-do-cliente",
    area: "postSale",
    intent: "care",
    name: "Chegada do cliente",
    description: "O primeiro mês do cliente novo, do obrigado à avaliação.",
    steps: [
      ["emails-boas-vindas-do-fundador", 0],
      ["emails-dica-de-uso", 3],
      ["emails-como-foi-a-primeira-semana", 7],
      ["emails-pedido-de-avaliacao", 30],
    ],
  },
  {
    key: "emails-serie-carrinho-em-tres-toques",
    area: "sales",
    intent: "resume",
    name: "Carrinho em três toques",
    description: "Pergunta, lembrete e um incentivo para terminar a compra.",
    steps: [
      ["emails-carrinho-esquecido", 0],
      ["emails-carrinho-abandonado", 1],
      ["emails-cupom-de-desconto", 3],
    ],
  },
  {
    key: "emails-serie-reativar-clientes",
    area: "postSale",
    intent: "resume",
    name: "Reativar clientes",
    description: "Traz de volta quem parou de comprar, ou limpa a lista.",
    steps: [
      ["emails-cliente-que-parou-de-comprar", 0],
      ["emails-o-que-mudou-desde-entao", 5],
      ["emails-sentimos-sua-falta", 10],
      ["emails-ainda-quer-receber", 20],
    ],
  },
  {
    key: "emails-serie-webinar-completo",
    area: "marketing",
    intent: "event",
    name: "Webinar completo",
    description: "Do convite à gravação, para um encontro ao vivo.",
    steps: [
      ["emails-convite-para-webinar", 0],
      ["emails-convite-informal-webinar", 4],
      ["emails-lembrete-do-evento", 6],
      ["emails-obrigado-por-participar", 8],
      ["emails-veja-a-gravacao", 9],
    ],
  },
  {
    key: "emails-serie-lancamento-de-produto",
    area: "marketing",
    intent: "sell",
    name: "Lançamento de produto",
    description: "Dos bastidores às dúvidas de quem ficou na lista.",
    steps: [
      ["emails-bastidores", 0],
      ["emails-lista-de-espera", 4],
      ["emails-pre-venda", 8],
      ["emails-lancamento", 12],
      ["emails-perguntas-frequentes", 15],
    ],
  },
  {
    key: "emails-serie-black-friday-completa",
    area: "marketing",
    intent: "dates",
    name: "Black Friday completa",
    description: "Lista de espera, acesso antecipado, abertura e último dia.",
    steps: [
      ["emails-lista-de-espera", 0],
      ["emails-acesso-antecipado", 5],
      ["emails-black-friday", 7],
      ["emails-ultimo-dia", 9],
    ],
  },
  {
    key: "emails-serie-renovacao-sem-susto",
    area: "postSale",
    intent: "care",
    name: "Renovação sem susto",
    description: "Dois meses de antecedência antes de falar em renovar.",
    steps: [
      ["emails-posso-ajudar-em-algo", 0],
      ["emails-contrato-perto-do-fim", 30],
      ["emails-hora-de-renovar", 60],
    ],
  },
  {
    key: "emails-serie-promotores-da-marca",
    area: "postSale",
    intent: "feedback",
    name: "Promotores da marca",
    description: "Da nota de quem gosta de você até a indicação.",
    steps: [
      ["emails-nota-de-0-a-10", 0],
      ["emails-pedido-de-avaliacao", 5],
      ["emails-pedido-de-indicacao", 12],
      ["emails-so-um-obrigado", 20],
    ],
  },
];

/** Several e-mails applied at once, numbered in the order they go out. Kacto CRM
 *  does not send the sequence: the person makes a campaign for each. */
export const EMAIL_SERIES: MarketplaceModel[] = READY.map(toModel);
