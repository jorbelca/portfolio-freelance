import {cleanUrl,publicationIdentity} from './identity.js';
import {normalizeCompanyName} from './company-heatmap.js';
import {offerState} from './offer-state.js';

const madridDate=now=>now.toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'});

export function dailyPostulations(offers) {
  const days={};
  const add=(date,kind)=>{
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const parsed=new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0,10)!==date) return;
    days[date] ||= {applications:0,rejections:0};
    days[date][kind]++;
  };
  for (const offer of offers) {
    if (offer.application_state && offer.application_state!=='sin_candidatura') {
      add(offer.submitted_at?.slice(0,10),'applications');
    }
    if ((offer.application_state || offer.review_state==='descartada')
      && offerState(offer)==='rechazada'
      && offer.state_changed_at) {
      add(madridDate(new Date(offer.state_changed_at)),'rejections');
    }
  }
  return days;
}

export function periodPostulations(offers,period='day') {
  if (!['day','week','month'].includes(period)) throw new RangeError(`Unsupported activity period: ${period}`);
  const days=dailyPostulations(offers),dates=Object.keys(days).sort();
  if (!dates.length) return [];
  const startOfPeriod=date=>{
    const start=new Date(`${date}T00:00:00Z`);
    if (period==='week') start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
    if (period==='month') start.setUTCDate(1);
    return start;
  };
  const keyOf=date=>period==='month'?date.slice(0,7):date;
  const totals=new Map();
  for (const [date,counts] of Object.entries(days)) {
    const key=keyOf(startOfPeriod(date).toISOString().slice(0,10));
    const total=totals.get(key) || {applications:0,rejections:0};
    total.applications+=counts.applications;
    total.rejections+=counts.rejections;
    totals.set(key,total);
  }
  const first=startOfPeriod(dates[0]),last=startOfPeriod(dates.at(-1)),result=[];
  const formatter=new Intl.DateTimeFormat('es-ES',period==='day'
    ?{day:'numeric',month:'short',timeZone:'UTC'}
    :period==='week'
      ?{day:'numeric',month:'short',timeZone:'UTC'}
      :{month:'short',year:'numeric',timeZone:'UTC'});
  for (let current=new Date(first);current<=last;) {
    const key=period==='month'?current.toISOString().slice(0,7):current.toISOString().slice(0,10);
    const dateLabel=formatter.format(current);
    result.push({
      key,
      label:period==='week'?`Semana del ${dateLabel}`:dateLabel,
      applications:totals.get(key)?.applications || 0,
      rejections:totals.get(key)?.rejections || 0
    });
    if (period==='week') current.setUTCDate(current.getUTCDate()+7);
    else if (period==='month') current.setUTCMonth(current.getUTCMonth()+1);
    else current.setUTCDate(current.getUTCDate()+1);
  }
  return result;
}

export function matchesOfferUrl(offer,query) {
  const term=query.trim();
  if (!term) return true;
  let normalized;
  try { normalized=cleanUrl(term); } catch {}
  const identity=publicationIdentity(normalized);
  const fragment=term.toLowerCase();
  return [offer.url,...(offer.publications || []).map(item=>item.url)].filter(Boolean).some(url=>{
    if (identity) return publicationIdentity(url)===identity;
    return url.toLowerCase().includes(fragment) || Boolean(normalized && cleanUrl(url)===normalized);
  });
}

export function filterPostulations(offers,{company,url,state,days},now=new Date()) {
  const companyTerm=normalizeCompanyName(company.trim());
  const urlTerm=url.trim();
  const hasSearch=Boolean(companyTerm || urlTerm);
  const today=madridDate(now);
  let firstDay;
  if (days) {
    const start=new Date(`${today}T00:00:00Z`);
    start.setUTCDate(start.getUTCDate()-days+1);
    firstDay=start.toISOString().slice(0,10);
  }
  return offers.filter(offer=>{
    const submitted=offer.submitted_at?.slice(0,10);
    const matchesCompany=Boolean(companyTerm) && normalizeCompanyName(offer.company).includes(companyTerm);
    const matchesUrl=Boolean(urlTerm) && matchesOfferUrl(offer,urlTerm);
    return (!state || offerState(offer)===state)
      && (!hasSearch || matchesCompany || matchesUrl)
      && (!firstDay || (submitted && submitted>=firstDay && submitted<=today));
  });
}

export function applicationsToday(offers,now=new Date()) {
  const today=madridDate(now);
  return offers.filter(offer=>offer.application_state && offer.application_state!=='sin_candidatura' && offer.submitted_at?.slice(0,10)===today).length;
}

export function rejectionsToday(offers,now=new Date()) {
  const today=madridDate(now);
  return offers.filter(offer=>(offer.application_state || offer.review_state==='descartada')
    && offerState(offer)==='rechazada'
    && offer.state_changed_at
    && madridDate(new Date(offer.state_changed_at))===today).length;
}
