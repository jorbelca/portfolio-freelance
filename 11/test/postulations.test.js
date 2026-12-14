import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesOfferUrl,filterPostulations,dailyPostulations,periodPostulations,applicationsToday,rejectionsToday} from '../public/postulations.js';

test('URL search matches primary and alternative URLs, ignores case and surrounding whitespace',()=>{
  const offer={url:'https://example.com/Job/123',publications:[{url:'https://portal.es/456'}]};
  assert.equal(matchesOfferUrl(offer,' HTTPS://EXAMPLE.COM/job/123 '),true);
  assert.equal(matchesOfferUrl(offer,'portal.es/456'),true);
  assert.equal(matchesOfferUrl(offer,'missing'),false);
  assert.equal(matchesOfferUrl({},''),true);
  assert.equal(matchesOfferUrl({},'missing'),false);
});

test('URL search ignores the source tracking parameter',()=>{
  const saved='https://taptapnetworks.applytojob.com/apply/i7SWICv0u8/AI-Automation-Engineer-entry-Level';
  assert.equal(matchesOfferUrl({url:saved},`${saved}?source=GS`),true);
});

test('URL search matches Sistema Nacional de Empleo by its stable offer ID',()=>{
  const saved='https://www.sistemanacionalempleo.es/OfertaDifusionWEB/detalleOferta.do?modo=inicio&id=172026002169&ret=B&idFlujo=GHsOsELa6PmCjijsewddYRt0705';
  const queried='https://www.sistemanacionalempleo.es/OfertaDifusionWEB/detalleOferta.do?modo=inicio&id=172026002169&ret=B&idFlujo=Oq5oo6gAFGyi9cXJnVZswK62331';
  assert.equal(matchesOfferUrl({url:saved},queried),true);
  assert.equal(matchesOfferUrl({url:saved},queried.replace('172026002169','172026002170')),false);
});

test('URL search matches Ashby offers with or without a trailing slash',()=>{
  const saved='https://jobs.ashbyhq.com/almedia/ebbef1cb-ea12-4e5d-93ec-3e18359457e1';
  assert.equal(matchesOfferUrl({url:saved},`${saved}/`),true);
  assert.equal(matchesOfferUrl({url:saved},`${saved.slice(0,-1)}2/`),false);
});

test('URL search finds the saved Workday application by tenant and full requisition ID',()=>{
  const saved='https://juliusbaer.wd3.myworkdayjobs.com/en-US/External/job/Junior-Frontend-Engineer-100---f-m-d-_r-20206-1';
  const variant='https://juliusbaer.wd3.myworkdayjobs.com/External/job/Madrid/Junior-Frontend-Engineer-100---f-m-d-_r-20206-1?utm_source=spain-devjobs.com&utm_medium=job_board';
  const offer={url:'https://example.com/job/123',publications:[{url:saved}]};
  assert.equal(matchesOfferUrl(offer,variant),true);
  assert.equal(matchesOfferUrl(offer,variant.replace('juliusbaer','another-company')),false);
  assert.equal(matchesOfferUrl(offer,variant.replace('r-20206-1','r-20206')),false);
  assert.equal(matchesOfferUrl(offer,'https://example.com/job/123?utm_source=test#details'),true);
  assert.equal(matchesOfferUrl(offer,'https://example.com/job/123?id=456'),false);
});

test('URL search identifies Indra offers with and without a brand prefix',()=>{
  const saved='https://careers.indragroup.com/Minsait/job/Madrid-Desarrolladora-Junior-Java-MD/978237755/';
  const variant='https://careers.indragroup.com/job/Madrid-Desarrolladora-Junior-Java-MD/978237755/';
  const offer={url:saved};
  assert.equal(matchesOfferUrl(offer,variant),true);
  assert.equal(matchesOfferUrl(offer,`${variant.slice(0,-1)}?utm_source=job_board&source=search#details`),true);
  assert.equal(matchesOfferUrl(offer,variant.replace('978237755','978237756')),false);
  assert.equal(matchesOfferUrl(offer,variant.replace('careers.indragroup.com','jobs.example.com')),false);
  assert.equal(matchesOfferUrl(offer,`${variant}similar/`),false);
});

test('URL search matches a Viaplay Teamtailor URL to its saved NENT URL',()=>{
  const saved='https://nent.teamtailor.com/jobs/8781717-junior-fullstack-developer';
  const queried='https://careers.viaplaygroup.com/jobs/8781717-junior-fullstack-developer';
  const offer={url:'https://example.com/job/123',publications:[{url:saved}]};
  assert.equal(matchesOfferUrl(offer,queried),true);
  assert.equal(matchesOfferUrl(offer,queried.replace('8781717','8781718')),false);
});

test('URL search finds the same EURES offer with language parameters',()=>{
  const saved='https://europa.eu/eures/portal/jv-se/jv-details/NjM3MTAyNSAxMjE';
  const variant=saved+'?jvDisplayLanguage=sv&lang=en';
  assert.equal(matchesOfferUrl({url:saved},variant),true);
  assert.equal(matchesOfferUrl({url:variant},saved),true);
  assert.equal(matchesOfferUrl({url:saved},variant.replace('MjE','MjI')),false);
  assert.equal(matchesOfferUrl({url:saved},variant.replace('europa.eu','europa.eu.example.test')),false);
});

test('today counts only the current Madrid day, including rejected applications once',()=>{
  const offers=[
    {application_state:'enviada',submitted_at:'2026-11-17T00:00:00Z',publications:[{},{}]},
    {application_state:'rechazada_empresa',submitted_at:'2026-11-17T10:00:00Z'},
    {application_state:'enviada',submitted_at:'2026-11-16T00:00:00Z'},
    {application_state:'rechazada_empresa',submitted_at:null},
    {application_state:'sin_candidatura',submitted_at:'2026-11-17T00:00:00Z'},
    {}
  ];
  assert.equal(applicationsToday(offers,new Date('2026-11-16T23:30:00Z')),2);
  assert.equal(applicationsToday(offers,new Date('2026-11-16T22:30:00Z')),1);
  assert.equal(applicationsToday(offers,new Date('2026-11-17T23:30:00Z')),0);
  assert.equal(applicationsToday([],new Date('2026-11-17T12:00:00Z')),0);
});

test('today rejection count uses the rejection change date in Madrid, not application date',()=>{
  const offers=[
    {application_state:'rechazada_empresa',submitted_at:'2026-11-10T00:00:00Z',state_changed_at:'2026-11-16T23:30:00Z'},
    {application_state:'retirada',state_changed_at:'2026-11-17T10:00:00Z'},
    {application_state:'rechazada_empresa',submitted_at:'2026-11-17T00:00:00Z',state_changed_at:'2026-11-16T22:30:00Z'},
    {application_state:'enviada',state_changed_at:'2026-11-17T10:00:00Z'},
    {application_state:'rechazada_empresa',state_changed_at:null},
    {}
  ];
  assert.equal(rejectionsToday(offers,new Date('2026-11-16T23:30:00Z')),2);
  assert.equal(rejectionsToday(offers,new Date('2026-11-16T22:30:00Z')),1);
  assert.equal(rejectionsToday([],new Date('2026-11-17T12:00:00Z')),0);
});

test('calendar counts applications by submission date and rejections by Madrid change date',()=>{
  const offers=[
    {application_state:'enviada',submitted_at:'2026-03-01T00:00:00Z'},
    {application_state:'rechazada_empresa',submitted_at:'2026-03-02T00:00:00Z',state_changed_at:'2026-03-01T23:30:00Z'},
    {application_state:'rechazada_empresa',submitted_at:'2026-02-28T00:00:00Z',state_changed_at:'2026-03-02T09:00:00Z'},
    {application_state:'sin_candidatura',submitted_at:'2026-03-02T00:00:00Z',state_changed_at:'2026-03-02T09:00:00Z'},
    {application_state:'rechazada_empresa',state_changed_at:'no es una fecha'},
    {application_state:'enviada',submitted_at:'2026-02-31T00:00:00Z'},
    {}
  ];
  assert.deepEqual(dailyPostulations(offers),{
    '2026-03-01':{applications:1,rejections:0},
    '2026-03-02':{applications:1,rejections:2},
    '2026-02-28':{applications:1,rejections:0}
  });
});

test('activity periods aggregate days, weeks and months and fill gaps',()=>{
  const offers=[
    {application_state:'enviada',submitted_at:'2026-03-01T00:00:00Z'},
    {application_state:'rechazada_empresa',submitted_at:'2026-03-02T00:00:00Z',state_changed_at:'2026-03-01T23:30:00Z'},
    {application_state:'rechazada_empresa',submitted_at:'2026-04-04T00:00:00Z',state_changed_at:'2026-04-04T09:00:00Z'}
  ];
  assert.deepEqual(periodPostulations(offers,'week').map(({key,applications,rejections})=>({key,applications,rejections})),[
    {key:'2026-02-23',applications:1,rejections:0},
    {key:'2026-03-02',applications:1,rejections:1},
    {key:'2026-03-09',applications:0,rejections:0},
    {key:'2026-03-16',applications:0,rejections:0},
    {key:'2026-03-23',applications:0,rejections:0},
    {key:'2026-03-30',applications:1,rejections:1}
  ]);
  assert.deepEqual(periodPostulations(offers,'month').map(({key,applications,rejections})=>({key,applications,rejections})),[
    {key:'2026-03',applications:2,rejections:1},
    {key:'2026-04',applications:1,rejections:1}
  ]);
  assert.deepEqual(periodPostulations([],'day'),[]);
  assert.throws(()=>periodPostulations(offers,'year'),RangeError);
});

test('company or URL search combines with submission period and status filters',()=>{
  const today=new Date('2026-11-16T23:30:00Z');
  const base={company:'Ágora Digital',url:'https://example.com/jobs/123',application_state:'enviada'};
  const dated=(date,changes={})=>({...base,...changes,submitted_at:date && `${date}T00:00:00Z`});
  const offers=[
    dated('2026-11-17'),dated('2026-11-11'),dated('2026-11-10'),dated(null),dated('2026-11-18'),
    dated('2026-11-17',{company:'Otra empresa'}),
    dated('2026-11-17',{url:'https://example.com/jobs/456'}),
    dated('2026-11-17',{application_state:'rechazada_empresa'})
  ];
  const filters={company:' AGORA ',url:'jobs/123',state:'inscrita',days:7};
  assert.deepEqual(filterPostulations(offers,filters,today),[offers[0],offers[1],offers[5],offers[6]]);
  assert.deepEqual(filterPostulations(offers,{...filters,days:1},today),[offers[0],offers[5],offers[6]]);
  assert.deepEqual(filterPostulations(offers,{...filters,days:0},today),offers.slice(0,7));
});
