const missing = 'Non renseigné';
const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const html = value => escapeHtml(value).replace(/\r\n|\r|\n/g, '<br>');

function answer(field) {
  const resolve = value => field.options?.find(option => option.id === value)?.text ?? value;
  const display = value => {
    if (value === null || value === undefined || value === '') return missing;
    if (Array.isArray(value)) return value.length ? value.map(display).join(', ') : missing;
    if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
    if (typeof value === 'object') return Object.entries(value).map(([key,item]) => `${key} : ${display(item)}`).join('\n');
    return String(value);
  };
  return display(Array.isArray(field.value) ? field.value.map(resolve) : resolve(field.value));
}

export function frenchDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== value) return value;
  return new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(date);
}

export function buildNotificationV1(payload, originPageUrl) {
  const fields = Array.isArray(payload?.data?.fields) ? payload.data.fields.filter(field => field && field.value !== undefined) : [];
  const used = new Set();
  const take = predicate => {
    const field = fields.find(field => !used.has(field) && predicate(field, normalize(field.label || field.title || field.key)));
    if (field) used.add(field);
    return field ? answer(field) : missing;
  };
  const name = take((field,label) => /^(prenom|first\s*name|given\s*name)$/.test(label));
  const email = take((field,label) => field.type === 'INPUT_EMAIL' || /^(email|e-mail|courriel|adresse email|email address)$/.test(label));
  const phone = take((field,label) => field.type === 'INPUT_PHONE_NUMBER' || /whatsapp|telephone|phone number/.test(label));
  const rawCountry = take((field,label) => field.type === 'RESPONDENT_COUNTRY' || ['question_0Br4pB','question_DDjxN5'].includes(field.key) || /^(pays|country)$/.test(label));
  const country = /^[A-Z]{2}$/.test(rawCountry) ? new Intl.DisplayNames(['fr'],{type:'region'}).of(rawCountry) : rawCountry;
  const start = take((field,label) => /^(date debut|date de debut|start date|arrival date)$/.test(label));
  const end = take((field,label) => /^(date fin|date de fin|end date|departure date)$/.test(label));
  const guests = take((field,label) => /^(nombre de personnes|number of guests|number of people)$/.test(label));
  const message = take((field,label) => field.type === 'TEXTAREA' || /message/.test(label));
  const compact = /^\d{4}-\d{2}-\d{2}$/.test(start) && start.slice(0,7) === end.slice(0,7) && frenchDate(start) !== start && frenchDate(end) !== end;
  const dates = start !== missing && end !== missing ? `Du ${compact ? Number(start.slice(8)) : frenchDate(start)} au ${frenchDate(end)}` : `Début : ${frenchDate(start)} — Fin : ${frenchDate(end)}`;
  const guestCount = /^\d+$/.test(guests) ? `${guests} ${guests === '1' ? 'personne' : 'personnes'}` : guests;
  let origin = 'Page non renseignée', version = missing;
  try {
    const url = new URL(originPageUrl);
    if (['https:','http:'].includes(url.protocol)) {
      url.search = ''; url.hash = '';
      origin = url.href;
      version = /^\/en(?:\/|$)/.test(url.pathname) ? 'Anglaise' : 'Française';
    }
  } catch { /* Keep the missing origin explicit, without guessing the site version. */ }
  const extra = fields.filter(field => !used.has(field) && ![field.key,field.label,field.title].some(value => /^(originpage|origin_page|origin-page|page d['’]origine|url de la page)$/i.test(String(value ?? '').trim())));
  const otherText = extra.map(field => `${field.label || field.title || field.key || 'Réponse'} : ${answer(field)}`).join('\n\n');
  const otherHtml = extra.length ? `<h2 style="margin-top:24px;margin-bottom:10px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#203d4d;">Autres réponses</h2>${extra.map(field => `<p style="margin-top:0;margin-bottom:12px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#253a46;"><strong>${html(field.label || field.title || field.key || 'Réponse')}</strong><br>${html(answer(field))}</p>`).join('')}` : '';
  const timestamp = payload.data?.createdAt ?? payload.createdAt;
  const instant = new Date(timestamp);
  const submittedAt = timestamp && Number.isFinite(instant.getTime()) ? `${new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Pacific/Tahiti'}).format(instant)} · heure de Tahiti` : 'Date non renseignée';
  const emailHtml = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(email) ? `<a href="mailto:${escapeHtml(email)}" style="color:#096da8;text-decoration:underline;">${html(email)}</a>` : html(email);
  const tel = phone.replace(/[^+\d]/g,'');
  const phoneHtml = /^\+?\d{3,}$/.test(tel) ? `<a href="tel:${tel}" style="color:#096da8;text-decoration:underline;">${html(phone)}</a>` : html(phone);
  const value = { name,email,phone,country,dates,guests:guestCount,message,version,origin,submittedAt,otherText,otherHtml,
    nameHtml:html(name),emailHtml,phoneHtml,countryHtml:html(country),datesHtml:html(dates),guestsHtml:html(guestCount),messageHtml:html(message),versionHtml:html(version),originHtml:html(origin),submittedAtHtml:html(submittedAt),formNameHtml:html(payload.data?.formName || missing),submissionIdHtml:html(payload.data?.submissionId ?? payload.data?.responseId ?? missing) };
  value.text = `${name}\nEmail : ${email}\nTéléphone / WhatsApp : ${phone}\nOrigine : ${country}\n\nSéjour souhaité : ${dates}\nÉquipage : ${guestCount}\n\nMessage\n${message}${otherText ? `\n\nAutres réponses\n${otherText}` : ''}\n\nOrigine et parcours\nVersion du site consultée : ${version}\nPage de la demande : ${origin}\n\nReçue le ${submittedAt}\nFormulaire : ${payload.data?.formName || missing}\nRéférence : ${payload.data?.submissionId ?? payload.data?.responseId ?? missing}`;
  return value;
}
