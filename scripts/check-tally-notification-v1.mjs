import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import handler, { buildResendPayload } from '../netlify/functions/tally-webhook.mjs';
import { frenchDate } from '../netlify/lib/tally-notification-v1.mjs';

const fixture = english => ({eventType:'FORM_RESPONSE',eventId:'synthetic',data:{formId:english?'eqOGYl':'nPrj8V',formName:'Devis <test>',submissionId:'synthetic',createdAt:'2026-12-06T08:30:00Z',fields:[
  {key:'first',label:english?'First name':'Prénom',type:'INPUT_TEXT',value:'Camille <test>'},
  {key:'email',label:english?'Email address':'Adresse email',type:'INPUT_EMAIL',value:'test@example.com'},
  {key:'phone',label:english?'WhatsApp number':'Numéro Whatsapp',type:'INPUT_PHONE_NUMBER',value:'+33 6 00 00 00 00'},
  {key:english?'question_DDjxN5':'question_0Br4pB',type:'RESPONDENT_COUNTRY',value:'FR'},
  {key:'start',label:english?'Start date':'Date début',type:'INPUT_DATE',value:'2027-12-04'},
  {key:'end',label:english?'End date':'Date fin',type:'INPUT_DATE',value:'2027-12-11'},
  {key:'guests',label:english?'Number of guests':'Nombre de personnes',type:'DROPDOWN',value:['two'],options:[{id:'two',text:'2'}]},
  {key:'message',label:'Message',type:'TEXTAREA',value:'Première ligne\n<Test> & deuxième ligne'},
  {key:'originPage',label:'originPage',type:'HIDDEN_FIELDS',value:english?'/en/contact/?private=x':'/contact/?private=x'},
]}});
for(const english of [false,true]) {
  const p=buildResendPayload(fixture(english)); const n=p.notificationV1;
  assert.equal(Object.keys(p.answers).length,9);
  assert.equal(n.country,'France');
  assert.equal(n.dates,'Du 4 au 11 décembre 2027');
  assert.equal(n.guests,'2 pax');
  assert.equal(n.guestsHtml,'2 pax');
  assert.match(n.text,/Équipage : 2 pax/);
  assert.equal(n.version,english?'Anglaise':'Française');
  assert.match(n.submittedAt,/5 décembre 2026/);
  assert.match(n.submittedAt,/22:30/);
  assert.equal(n.message,'Première ligne\n<Test> & deuxième ligne');
  assert.match(n.messageHtml,/Première ligne<br>&lt;Test&gt; &amp;/);
  assert.equal(n.origin.includes('private'),false);
  assert.equal(n.nameHtml.includes('<test>'),false);
  assert.equal(n.otherText,'');
}
assert.equal(frenchDate('2027-12-04'),'4 décembre 2027');
assert.equal(frenchDate('2027-02-30'),'2027-02-30');
const extra=fixture(false);extra.data.fields.push({key:'extra',label:'Autre souhait',value:['A','B']},{key:'extra2',label:'Autre souhait',value:0});
assert.match(buildResendPayload(extra).notificationV1.otherText,/Autre souhait : A, B\n\nAutre souhait : 0/);
const long=fixture(false);long.data.fields[7].value='Très long & <message>\n'.repeat(2000);
assert.equal(buildResendPayload(long).notificationV1.message,long.data.fields[7].value);
const unsafe=fixture(false);unsafe.data.fields[8].value='https://other.example/';
assert.equal(buildResendPayload(unsafe).notificationV1.version,'Non renseigné');
const empty=buildResendPayload({data:{fields:[]}}).notificationV1;
assert.equal(empty.country,'Non renseigné');assert.equal(empty.version,'Non renseigné');
assert.equal(empty.guests,'Non renseigné');
const solo=fixture(false);solo.data.fields[6].options[0].text='1';
assert.equal(buildResendPayload(solo).notificationV1.guests,'1 pax');

const contract=JSON.parse(await readFile(new URL('../emails/tally-notification/contract.json',import.meta.url),'utf8'));
const sample=buildResendPayload(fixture(false));
const values=Object.fromEntries(Object.entries(contract.mapping).map(([key,spec])=>[key,spec.var.split('.').slice(1).reduce((value,part)=>value?.[part],sample)??'']));
const template=await readFile(new URL('../emails/tally-notification/template.html',import.meta.url),'utf8');
const rendered=template.replace(/\{\{\{([A-Z_]+)\}\}\}/g,(_,key)=>{assert(key in values,key);return values[key];});
assert(!rendered.includes('{{{'));assert(!rendered.includes('Voir la demande complète'));
assert(rendered.includes('Origine : France'));assert(rendered.includes('Hello Captain, quelqu’un souhaite rejoindre votre équipage.'));
if(process.env.TGB_NOTIFICATION_PREVIEW) await writeFile(process.env.TGB_NOTIFICATION_PREVIEW,rendered);

const originalFetch=globalThis.fetch;const originalNetlify=globalThis.Netlify;
const requests=[];
try {
  globalThis.Netlify={env:{get:key=>({RESEND_API_KEY:'synthetic',RESEND_NOTIFICATION_EMAIL:'internal@example.com',TALLY_FORM_IDS:'nPrj8V,eqOGYl'}[key])}};
  globalThis.fetch=async(url,options)=>{assert.equal(url,'https://api.resend.com/events/send');requests.push(JSON.parse(options.body));return new Response('{}',{status:202});};
  const response=await handler(new Request('https://example.com/api/tally-webhook',{method:'POST',body:JSON.stringify(fixture(false))}));
  assert.equal(response.status,200);assert.equal(requests.length,1);assert(requests[0].payload.notificationV1);
  assert.equal(requests[0].email,'internal@example.com');
} finally {globalThis.fetch=originalFetch;globalThis.Netlify=originalNetlify;}
console.log('Notification V1 : données FR/EN, dates/Tahiti, choix, pays, texte intégral, réponses supplémentaires, sécurité HTML, mapping et webhook vérifiés sans envoi réseau.');
