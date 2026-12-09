import {pool} from './db.js';
import {offerInput, validId, availabilityStates, reviewStates, applicationStates, actionStates} from './domain.js';
import {createRejectionReason, saveOffer, saveAction, appendPublication, updatePublication, makePrimaryPublication, deletePublication, checkHistory, checkOffersBatch, mergeOffers, listOfferMerges, unmergeOffer} from './store.js';

function pagination(url) {
  const limit=url.searchParams.has('limit')?Number(url.searchParams.get('limit')):null;
  const offset=Number(url.searchParams.get('offset') || 0);
  if ((limit!==null && (!Number.isSafeInteger(limit) || limit<1 || limit>100)) || !Number.isSafeInteger(offset) || offset<0) throw new Error('Paginación inválida: limit 1–100, offset >= 0.');
  return [limit,offset];
}
function patchInput(value,keys) {
  if (!value || typeof value!=='object' || Array.isArray(value) || !Object.keys(value).length || Object.keys(value).some(key=>!keys.includes(key))) throw new Error('Cambios vacíos o campos no admitidos.');
  return value;
}
export async function trackingRoute({url,method,body,send,requireRejectionReason}) {
  const path=url.pathname;
  if (path === '/api/catalogs' && method === 'GET') return send(200,{availability:availabilityStates,review_state:reviewStates,application_state:applicationStates,action_state:actionStates});
  if (path === '/api/companies' && method === 'GET') return send(200,(await pool.query('SELECT id,name FROM companies WHERE ($1::text IS NULL OR name ILIKE $1) ORDER BY name,id LIMIT $2 OFFSET $3',[url.searchParams.has('q')?`%${url.searchParams.get('q')}%`:null,...pagination(url)])).rows);
  if (path === '/api/rejection-reasons' && method === 'GET') return send(200,(await pool.query('SELECT id,name FROM rejection_reasons ORDER BY name,id LIMIT $1 OFFSET $2',pagination(url))).rows);
  if (path === '/api/rejection-reasons' && method === 'POST') return send(201,await createRejectionReason(await body()));
  if (path === '/api/offers' && method === 'GET') {
    const state=url.searchParams.get('application_state');
    if (state && !applicationStates.includes(state)) throw new Error('Estado de candidatura inválido');
    return send(200,(await pool.query(`SELECT summary.*,coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'url',p.url,'is_primary',p.is_primary) ORDER BY p.is_primary DESC,p.created_at,p.id) FROM publications p WHERE p.opportunity_id=summary.id),'[]'::jsonb) AS publications FROM offer_summary summary WHERE ($1::text IS NULL OR company ILIKE $1 OR title ILIKE $1) AND ($2::text IS NULL OR application_state=$2) ORDER BY updated_at DESC,id DESC LIMIT $3 OFFSET $4`,[url.searchParams.has('q')?`%${url.searchParams.get('q')}%`:null,state,...pagination(url)])).rows);
  }
  if (path === '/api/offers' && method === 'POST') return send(201,await saveOffer(null,offerInput(await body()),undefined,{requireRejectionReason}));
  const match = path.match(/^\/api\/offers\/([0-9a-f-]{36})(?:\/(events|publications|actions|merge|merges|unmerge)(?:\/([0-9a-f-]{36})(?:\/(primary))?)?)?$/);
  if (match) {
    const id=validId(match[1]), section=match[2], childId=match[3],publicationAction=match[4];
    if (section==='merge' && method==='POST') return send(200,await mergeOffers(id,await body()));
    if (section==='unmerge' && childId && method==='POST') return send(200,await unmergeOffer(id,{...await body(),source_id:childId}));
    if (section==='merges' && !childId && method==='GET') return send(200,await listOfferMerges(id));
    if (['PUT','PATCH'].includes(method) && !section) {
      const raw = await body();
      let value=raw;
      if (method==='PATCH') {
        const current=(await pool.query('SELECT * FROM offer_summary WHERE id=$1',[id])).rows[0];
        if (!current) return send(404,{error:'Proceso no encontrado'});
        value={...current,...patchInput(raw.patch,['company','company_id','title','availability','review_state','application_state','submitted_at','notes','reason','rejection_reason_id'])};
        if (!Object.hasOwn(raw.patch,'submitted_at')) delete value.submitted_at;
        if (!Object.hasOwn(raw.patch,'rejection_reason_id')) delete value.rejection_reason_id;
      }
      return send(200,await saveOffer(id,offerInput(value),raw.version,{requireRejectionReason}));
    }
    if (method==='GET' && !section) {
      const offer=(await pool.query('SELECT * FROM offer_summary WHERE id=$1',[id])).rows[0];
      if(!offer) {const merged=(await pool.query('SELECT target_id FROM opportunity_merges WHERE source_id=$1 AND undone_at IS NULL',[id])).rows[0];if(merged) return send(410,{error:'Proceso fusionado',target_id:merged.target_id});}
      return send(offer?200:404,offer || {error:'Proceso no encontrado'});
    }
    if (method === 'GET' && !childId) {
      const queries = {
        events:'SELECT * FROM opportunity_events WHERE opportunity_id=$1 OR opportunity_id IN (SELECT source_id FROM opportunity_merges WHERE target_id=$1 AND undone_at IS NULL) ORDER BY id DESC LIMIT $2 OFFSET $3',
        publications:'SELECT p.*,s.label AS source FROM publications p JOIN sources s ON s.id=p.source_id WHERE opportunity_id=$1 ORDER BY is_primary DESC,p.created_at,p.id LIMIT $2 OFFSET $3',
        actions:'SELECT * FROM follow_up_actions WHERE opportunity_id=$1 ORDER BY due_on NULLS LAST,created_at,id LIMIT $2 OFFSET $3'
      };
      if (queries[section]) return send(200,(await pool.query(queries[section],[id,...pagination(url)])).rows);
    }
    if (section === 'publications' && method === 'POST' && !childId) return send(201,await appendPublication(id,await body()));
    if (section === 'publications' && method === 'PUT' && childId) return send(200,await updatePublication(id,childId,await body()));
    if (section === 'publications' && method === 'POST' && childId && publicationAction==='primary') return send(200,await makePrimaryPublication(id,childId,await body()));
    if (section === 'publications' && method === 'DELETE' && childId && !publicationAction) return send(200,await deletePublication(id,childId,await body()));
    if (section === 'actions' && ((method === 'POST' && !childId) || (method === 'PUT' && childId))) return send(childId?200:201,await saveAction(id,childId,await body()));
  }
  if (path === '/api/offers/check-batch' && method === 'POST') return send(200,await checkOffersBatch(await body()));
  if (path === '/api/history/check' && method === 'POST') return send(200,await checkHistory(await body()));
  return false;
}
