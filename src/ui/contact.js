import { CONTACT } from '../config.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validate(form) {
  const errors = {};
  const v = (n) => form.elements[n].value.trim();
  if (v('nome').length < 2) errors.nome = 'Informe seu nome.';
  if (v('empresa').length < 2) errors.empresa = 'Informe a empresa.';
  // Um canal de retorno basta; o que vier preenchido precisa ser válido.
  if (!v('email') && !v('telefone')) errors.email = 'Informe e-mail ou telefone.';
  if (v('email') && !EMAIL_RE.test(v('email'))) errors.email = 'Informe um e-mail válido.';
  if (v('telefone') && v('telefone').replace(/\D/g, '').length < 10) errors.telefone = 'Informe um telefone com DDD.';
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
    `Nome: ${d.nome}`, `Empresa: ${d.empresa}`, d.email && `E-mail: ${d.email}`, d.telefone && `Telefone: ${d.telefone}`,
    d.frota && `Frota: ${d.frota}`, d.desafio && `Problema: ${d.desafio}`,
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
  const submitText = submit.querySelector('span');
  const done = dialog.querySelector('[data-contact-done]');
  const doneTitle = done.querySelector('[data-done-title]');
  const doneLink = done.querySelector('[data-done-link]');
  const setStatus = (msg, tone = '') => { status.textContent = msg; status.dataset.tone = tone; };

  const showForm = () => {
    done.hidden = true;
    form.hidden = false;
    submitText.textContent = 'Solicitar apresentação';
    dialog.setAttribute('aria-labelledby', 'contact-title');
  };
  const showDone = (title, text, link = '') => {
    form.reset();
    setStatus('');
    doneTitle.textContent = title;
    done.querySelector('[data-done-text]').textContent = text;
    doneLink.hidden = !link;
    if (link) doneLink.href = link;
    form.hidden = true;
    done.hidden = false;
    dialog.setAttribute('aria-labelledby', 'contact-done-title');
    doneTitle.focus();
  };

  const open = (prefill = {}) => {
    setStatus('');
    showForm();
    if (prefill.desafio) form.elements.desafio.value = prefill.desafio;
    if (prefill.frota) form.elements.frota.value = prefill.frota;
    if (prefill.desafio) setStatus('Incluímos o resumo que você montou no campo do problema. Edite à vontade.');
    dialog.showModal();
    document.body.classList.add('no-scroll');
    form.elements.nome.focus();
  };
  openWith = open;
  const close = () => dialog.close();
  dialog.addEventListener('close', () => document.body.classList.remove('no-scroll'));
  document.querySelectorAll('[data-open-contact]').forEach((b) => b.addEventListener('click', () => open()));
  dialog.querySelectorAll('[data-close-contact]').forEach((b) => b.addEventListener('click', close));
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });

  form.addEventListener('input', (e) => {
    // e-mail e telefone dependem um do outro: corrigir um pode liberar o outro
    const names = ['email', 'telefone'].includes(e.target.name) ? ['email', 'telefone'] : [e.target.name];
    const errs = validate(form);
    names.map((n) => form.elements[n]).filter((el) => el.getAttribute('aria-invalid') === 'true').forEach((el) => {
      el.setAttribute('aria-invalid', errs[el.name] ? 'true' : 'false');
      el.closest('.field').querySelector('.field__err').textContent = errs[el.name] || '';
    });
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
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) throw new Error(String(res.status));
        showDone('Recebemos sua solicitação.', 'Nossa equipe vai falar com você pelo contato informado.');
      } catch (err) {
        // 503: o servidor está sem canal configurado; 429: passou do limite de envios
        setStatus({
          503: 'O envio ainda não está ativo neste site. Nenhuma mensagem foi enviada.',
          429: 'Recebemos muitos pedidos agora. Tente mais tarde: seus dados continuam aqui.',
        }[err.message] || 'Não foi possível enviar agora. Seus dados continuam aqui.', 'error');
        submitText.textContent = 'Tentar de novo';
      } finally {
        submit.disabled = false;
        dialog.classList.remove('is-sending');
      }
      return;
    }

    if (CONTACT.WHATSAPP_NUMBER) {
      const url = `https://wa.me/${CONTACT.WHATSAPP_NUMBER}?text=${encodeURIComponent(whatsappText(data))}`;
      window.open(url, '_blank', 'noopener');
      showDone('Abrimos o WhatsApp.', 'Falta você enviar a mensagem por lá: ela já está pronta.', url);
      return;
    }

    // Nenhum canal configurado: não fingimos o envio.
    console.warn('[Truss] Configure CONTACT.FORM_ENDPOINT ou CONTACT.WHATSAPP_NUMBER em src/config.js.');
    setStatus('Dados validados, mas o envio ainda não está configurado neste site. Nenhuma mensagem foi enviada.', 'warn');
  });
}
