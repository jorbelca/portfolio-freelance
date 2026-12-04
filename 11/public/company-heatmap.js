import {offerState} from './offer-state.js';

export const normalizeCompanyName=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
const companySortOptions=[
  {value:'offers',label:'Total'},
  {value:'applications',label:'Más aplicaciones'},
  {value:'rejected',label:'Más rechazos'},
  {value:'name',label:'Nombre (A-Z)'}
];

export function companyStats(offers, sort='offers') {
  const groups=new Map();
  for (const offer of offers) {
    const name=offer.company.normalize('NFKC').trim().replace(/\s+/g,' ');
    const key=name.toLocaleLowerCase('es');
    if (!groups.has(key)) groups.set(key,{name,total:0,inscrita:0,rechazada:0,pendiente:0});
    const company=groups.get(key);
    company.total++;
    company[offerState(offer)]++;
  }
  const compareName=(a,b)=>a.name.localeCompare(b.name,'es');
  const comparisons={
    offers:(a,b)=>b.total-a.total || compareName(a,b),
    applications:(a,b)=>b.inscrita-a.inscrita || compareName(a,b),
    rejected:(a,b)=>b.rechazada-a.rechazada || compareName(a,b),
    name:compareName
  };
  return [...groups.values()].sort(Object.hasOwn(comparisons,sort)?comparisons[sort]:comparisons.offers);
}

export function companyColor(company,min,max) {
  const intensity=max>min?(company.rechazada-min)/(max-min):0;
  return `rgb(180 35 35 / ${Math.max(0,Math.min(1,intensity))*.65})`;
}

export function renderCompanyHeatmap(offers) {
  const grid=document.querySelector('#company-heatmap');
  const search=document.querySelector('#company-search');
  const sort=document.querySelector('#company-sort');
  const sortValue=document.querySelector('#company-sort-value');
  const detail=document.querySelector('#company-summary');
  grid.replaceChildren();
  const sortIndex=Number(sort.value);
  const selectedSort=companySortOptions[sortIndex] || companySortOptions[0];
  sortValue.textContent=selectedSort.label;
  sort.setAttribute('aria-valuetext',selectedSort.label);
  const stats=companyStats(offers,selectedSort.value);
  const rejections=stats.map(company=>company.rechazada);
  const min=rejections.length?Math.min(...rejections):0;
  const max=rejections.length?Math.max(...rejections):0;
  document.querySelector('#company-scale-min').textContent=`Mínimo: ${min} rechazos`;
  document.querySelector('#company-scale-max').textContent=`Máximo: ${max} rechazos`;
  const summary=company=>`${company.name}: ${company.total} ofertas — ${company.inscrita} inscritas — ${company.rechazada} rechazadas — ${company.pendiente} pendientes`;
  for (const company of stats) {
    const cell=document.createElement('button');
    cell.type='button';
    cell.className='company-cell';
    cell.textContent=company.name.replaceAll('·','—');
    cell.title=summary(company);
    cell.setAttribute('aria-label',summary(company));
    cell.dataset.company=normalizeCompanyName(company.name);
    cell.style.backgroundColor=companyColor(company,min,max);
    const show=()=>{detail.textContent=summary(company);};
    cell.onmouseenter=show;
    cell.onfocus=show;
    cell.onclick=show;
    grid.append(cell);
  }
  const highlight=()=>{
    const query=normalizeCompanyName(search.value.trim());
    let matches=0;
    for (const cell of grid.children) {
      const match=Boolean(query) && cell.dataset.company.includes(query);
      cell.classList.toggle('company-match',match);
      cell.classList.toggle('company-dimmed',Boolean(query) && !match);
      if (match) matches++;
    }
    document.querySelector('#company-count').textContent=`${stats.length} empresas${query?` — ${matches} coincidencias`:''}`;
  };
  search.oninput=highlight;
  sort.oninput=()=>renderCompanyHeatmap(offers);
  detail.textContent=stats.length?'Selecciona una empresa para ver sus cifras.':'No hay empresas con ofertas registradas.';
  highlight();
}
