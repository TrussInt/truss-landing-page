/**
 * CONFIGURAÇÃO DE CONTATO — preencher antes de publicar.
 *
 * Nenhum contato oficial foi encontrado no projeto, por isso os valores
 * abaixo estão vazios de propósito. Enquanto estiverem vazios, o formulário
 * valida os dados mas informa ao visitante que o envio ainda não está ativo —
 * nunca simula um envio que não aconteceu.
 *
 * Prioridade de envio: FORM_ENDPOINT → WHATSAPP_NUMBER → aviso de configuração.
 */
export const CONTACT = {
  /** WhatsApp oficial, apenas dígitos com DDI e DDD. Ex.: '5511999999999' */
  WHATSAPP_NUMBER: '',

  /**
   * Endpoint que recebe o formulário via POST (JSON).
   * Compatível com Formspree, Getform, uma API própria etc.
   * Ex.: 'https://formspree.io/f/xxxxxxx'
   */
  FORM_ENDPOINT: '',

  /** E-mail comercial exibido no rodapé. Deixe vazio para ocultar. */
  EMAIL: '',
};
