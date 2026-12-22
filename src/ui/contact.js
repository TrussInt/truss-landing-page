import { CONTACT } from '../config.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validate(form) {
  const errors = {};
  const v = (n) => form.elements[n].value.trim();
  if (v('nome').length < 2) errors.nome = 'Informe seu nome.';
  if (v('empresa').length < 2) errors.empresa = 'Informe a empresa.';
  if (!EMAIL_RE.test(v('email'))) errors.email = 'Informe um e-mail válido.';
  if (v('telefone').replace(/\D/g, '').length < 10) errors.telefone = 'Informe um telefone com DDD.';
  return errors;
}

function showErrors(form, errors) {
  ['nome', 'empresa', 'email', 'telefone'].forEach((n) => {
    const input = form.elements[n];
    const err = input.closest('.field').querySelector('.field__err');
    input.setAttribute('aria-invalid', errors[n] ? 'true' : 'false');
    err.textContent = errors[n] || '';
  });
  const first = Object.keys(errors)[0];
  if (first) form.elements[first].focus();
}

function whatsappText(d) {
  return [
    'Olá! Gostaria de agendar uma apresentação da Truss Intelligence.',
    `Nome: ${d.nome}`, `Empresa: ${d.empresa}`, `E-mail: ${d.email}`, `Telefone: ${d.telefone}`,
    d.frota && `Frota: ${d.frota}`, d.desafio && `Desafio: ${d.desafio}`,
  ].filter(Boolean).join('\n');
}

let openWith = () => {};

/** Abre o contato já com contexto (ex.: resultado do diagnóstico ou do simulador). */
export function openContact(prefill) {
  openWith(prefill);
}

export function initContact() {
  const dialog = document.querySelector('[data-contact]');
  const form = dialog.querySelector('[data-contact-form]');
  const status = dialog.querySelector('[data-contact-status]');
  const submit = dialog.querySelector('[data-contact-submit]');
  const setStatus = (msg, tone = '') => { status.textContent = msg; status.dataset.tone = tone; };

  const open = (prefill = {}) => {
    setStatus('');
    if (prefill.desafio) form.elements.desafio.value = prefill.desafio;
    if (prefill.frota) form.elements.frota.value = prefill.frota;
    if (prefill.desafio) setStatus('Incluímos o resumo que você montou no campo de desafio. Edite à vontade.');
    dialog.showModal();
    document.body.classList.add('no-scroll');
    form.elements.nome.focus();
  };
  openWith = open;
  const close = () => dialog.close();
  dialog.addEventListener('close', () => document.body.classList.remove('no-scroll'));
  document.querySelectorAll('[data-open-contact]').forEach((b) => b.addEventListener('click', () => open()));
  dialog.querySelector('[data-close-contact]').addEventListener('click', close);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });

  form.addEventListener('input', (e) => {
    if (e.target.getAttribute('aria-invalid') === 'true') {
      const errs = validate(form);
      const n = e.target.name;
      e.target.setAttribute('aria-invalid', errs[n] ? 'true' : 'false');
      e.target.closest('.field').querySelector('.field__err').textContent = errs[n] || '';
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errors = validate(form);
    showErrors(form, errors);
    if (Object.keys(errors).length) { setStatus('Revise os campos destacados.', 'error'); return; }

    const data = Object.fromEntries(new FormData(form));

    if (CONTACT.FORM_ENDPOINT) {
      submit.disabled = true;
      dialog.classList.add('is-sending');
      setStatus('Enviando…');
      try {
        const res = await fetch(CONTACT.FORM_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error(String(res.status));
        form.reset();
        setStatus('Recebemos sua solicitação. Nossa equipe entrará em contato em breve.', 'success');
      } catch {
        setStatus('Não foi possível enviar agora. Tente novamente em instantes.', 'error');
      } finally {
        submit.disabled = false;
        dialog.classList.remove('is-sending');
      }
      return;
    }

    if (CONTACT.WHATSAPP_NUMBER) {
      const url = `https://wa.me/${CONTACT.WHATSAPP_NUMBER}?text=${encodeURIComponent(whatsappText(data))}`;
      window.open(url, '_blank', 'noopener');
      setStatus('Abrimos o WhatsApp com sua mensagem pronta. Basta confirmar o envio por lá.', 'success');
      return;
    }

    // Nenhum canal configurado: não fingimos o envio.
    console.warn('[Truss] Configure CONTACT.FORM_ENDPOINT ou CONTACT.WHATSAPP_NUMBER em src/config.js.');
    setStatus('Dados validados, mas o envio ainda não está configurado neste site. Nenhuma mensagem foi enviada.', 'warn');
  });
}
