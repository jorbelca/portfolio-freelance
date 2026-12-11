import test from 'node:test';
import assert from 'node:assert/strict';
import {publicationIdentity,samePublication} from '../public/identity.js';
import {checkHistory} from '../src/store.js';
test('ignora el parámetro source de seguimiento al comparar URLs',()=>{
  const saved='https://taptapnetworks.applytojob.com/apply/i7SWICv0u8/AI-Automation-Engineer-entry-Level';
  assert.equal(samePublication(saved,`${saved}?source=GS`),true);
});
test('identifica ofertas de Sistema Nacional de Empleo por ID estable, no por idFlujo',()=>{
  const saved='https://www.sistemanacionalempleo.es/OfertaDifusionWEB/detalleOferta.do?modo=inicio&id=172026002169&ret=B&idFlujo=GHsOsELa6PmCjijsewddYRt0705';
  const queried='https://www.sistemanacionalempleo.es/OfertaDifusionWEB/detalleOferta.do?modo=inicio&id=172026002169&ret=B&idFlujo=Oq5oo6gAFGyi9cXJnVZswK62331';
  assert.equal(publicationIdentity(queried),'sistemanacionalempleo:172026002169');
  assert.equal(samePublication(saved,queried),true);
  assert.equal(samePublication(saved,queried.replace('172026002169','172026002170')),false);
  assert.equal(publicationIdentity('https://www.sistemanacionalempleo.es/OfertaDifusionWEB/detalleOferta.do?idFlujo=flow'),null);
  assert.equal(publicationIdentity(queried.replace('sistemanacionalempleo.es','example.es')),null);
});
test('identifica URLs Ashby con o sin barra final sin confundir tenant ni oferta',()=>{
  const saved='https://jobs.ashbyhq.com/almedia/ebbef1cb-ea12-4e5d-93ec-3e18359457e1';
  const queried=`${saved}/`;
  assert.equal(publicationIdentity(queried),'ashby:almedia:ebbef1cb-ea12-4e5d-93ec-3e18359457e1');
  assert.equal(samePublication(saved,queried),true);
  assert.equal(samePublication(saved,queried.replace('almedia','another-tenant')),false);
  assert.equal(samePublication(saved,queried.replace('ebbef1cb-ea12-4e5d-93ec-3e18359457e1','ebbef1cb-ea12-4e5d-93ec-3e18359457e2')),false);
  assert.equal(publicationIdentity('https://jobs.ashbyhq.com/almedia/not-a-job-id/'),null);
});
test('reconoce variantes sin confundir tenant, portal ni enlaces genéricos',()=>{
  assert.equal(samePublication('https://www.infojobs.net/a/dev/of-i123abc?utm_source=x','https://www.infojobs.net/b/other/of-i123abc'),true);
  assert.equal(samePublication('https://emploive.com/home/jobs/8612917','https://emploive.com/jobs/8612917/junior'),true);
  assert.equal(samePublication('https://www.linkedin.com/jobs/view/dev-123456','https://es.linkedin.com/jobs/view/123456'),true);
  assert.equal(samePublication('https://boards.greenhouse.io/a/jobs/123','https://job-boards.greenhouse.io/a/jobs/123'),true);
  assert.equal(samePublication('https://nent.teamtailor.com/jobs/8781717-junior-fullstack-developer','https://careers.viaplaygroup.com/jobs/8781717-junior-fullstack-developer'),true);
  assert.equal(samePublication('https://nent.teamtailor.com/jobs/8781717-junior-fullstack-developer','https://careers.viaplaygroup.com/jobs/8781718-junior-fullstack-developer'),false);
  assert.equal(samePublication('https://apply.workable.com/a/j/AB12/','https://apply.workable.com/b/j/AB12/'),false);
  assert.equal(samePublication('https://jobs.smartrecruiters.com/a/123-dev','https://jobs.smartrecruiters.com/a/123-other'),true);
  assert.equal(publicationIdentity('https://example.com/careers'),null);
  assert.equal(publicationIdentity('https://infojobs.net.evil.com/of-i123'),null);
  assert.throws(()=>publicationIdentity('javascript:alert(1)'));
});
test('el historial excluye por identidad alternativa y deja coincidencias de texto en revisión',async()=>{
  const row={id:'one',company:'WIRIS',title:'Junior',excluded:true,publication_url:'https://emploive.com/jobs/8612917/junior'};
  const client={query:async()=>({rows:[row]})};
  const result=await checkHistory({url:'https://emploive.com/home/jobs/8612917'},client);
  assert.equal(result.excluded,true);
  assert.equal(result.already_known,true);
  assert.equal(result.needs_review,false);
  const possible=await checkHistory({company:'wiris',title:'Junior'},client);
  assert.equal(possible.excluded,false);
  assert.equal(possible.needs_review,true);
  const ambiguous=await checkHistory({url:row.publication_url},{query:async()=>({rows:[row,{...row,id:'two'}]})});
  assert.equal(ambiguous.needs_review,true);
});
