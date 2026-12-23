/**
 * CONFIGURAÇÃO DE CONTATO
 *
 * O formulário vai para o servidor da própria página (servidor.mjs), que tem a
 * chave e o e-mail de destino no ambiente. Sem eles, o servidor responde 503 e
 * a página avisa que o envio não está ativo — nunca simula um envio.
 *
 * Prioridade de envio: FORM_ENDPOINT → WHATSAPP_NUMBER → aviso de configuração.
 */
export const CONTACT = {
  /** WhatsApp oficial, apenas dígitos com DDI e DDD. Ex.: '5511999999999' */
  WHATSAPP_NUMBER: '',

  /** Quem recebe o formulário via POST (JSON). Outro endereço exige liberar o connect-src no nginx.conf. */
  FORM_ENDPOINT: '/api/contato',

  /** E-mail comercial exibido no rodapé. Deixe vazio para ocultar. */
  EMAIL: '',
};
