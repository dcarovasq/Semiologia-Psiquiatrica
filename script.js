let TERMS=[], CATS=[], THEME={};

const el = s => document.querySelector(s);
const results = el('#results');
const cats = el('#categories');
const q = el('#q');
const clearBtn = el('#clearBtn');
const resultsTitle = el('#resultsTitle');
const detail = el('#detail');
const closeDetail = el('#closeDetail');

async function load() {
  THEME = await (await fetch('theme.json')).json();
  applyTheme();
  TERMS = await (await fetch('terms.json')).json();

  // Categories
  const counts = {};
  for (const t of TERMS) {
    const cat = (t.category||'').trim() ? t.category : 'Sin categoría';
    counts[cat] = (counts[cat]||0)+1;
  }
  CATS = Object.entries(counts).map(([name,count])=>({name, count, slug: slug(name)})).sort((a,b)=>a.name.localeCompare(b.name,'es'));
  renderCategories();
  renderAZ();

  // Initial
  render(TERMS.slice(0, 60));

  // Deep links
  const params = new URLSearchParams(location.search);
  if (params.has('q')) { q.value = params.get('q'); filter(); }
  if (params.has('cat')) { q.value = `category:${params.get('cat')}`; filter(); }
}

function applyTheme(){
  // Colors
  const root = document.documentElement;
  for (const k in THEME.colors) root.style.setProperty(k, THEME.colors[k]);
  el('#brandName').textContent = THEME.brand_name || 'Glosario';
  el('#titleTag').textContent = THEME.brand_name || 'Glosario';
  el('#brandLogo').src = THEME.logo || 'logo.svg';
  el('#footerNote').textContent = THEME.footer_note || '';
}

function slug(s) {
  return (s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ñ/g,'n').replace(/[^a-z0-9\s\-_/]/g,'').replace(/[\s/_]+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');
}

function renderCategories() {
  cats.innerHTML = '';
  const all = chip(`Todas (${TERMS.length})`, () => { q.value=''; filter(); });
  cats.appendChild(all);
  for (const c of CATS) {
    cats.appendChild(chip(`${c.name} (${c.count})`, () => {
      q.value = `category:${c.name}`;
      filter();
      window.scrollTo({top: resultsTitle.offsetTop-12, behavior:'smooth'});
    }));
  }
}

function renderAZ(){
  const az = document.querySelector('.az');
  az.innerHTML = '';
  az.appendChild(chip('A–Z', ()=>{ q.value=''; filter(); }));
  for (let i=65;i<=90;i++){
    const letter = String.fromCharCode(i);
    az.appendChild(chip(letter, ()=>{
      q.value = `^${letter}`; // special prefix "starts with"
      filter();
    }));
  }
}

function chip(text, onclick){
  const b = document.createElement('button');
  b.className = 'chip';
  b.textContent = text;
  b.onclick = onclick;
  return b;
}

// Search parser with AND/OR and exact quotes
function parseQuery(input){
  const tokens = [];
  const re = /"([^"]+)"|(\S+)/g;
  let m;
  while ((m = re.exec(input))){
    const v = m[1] || m[2];
    tokens.push(v);
  }
  return tokens;
}

function filter() {
  const text = (q.value||'').trim();
  let data = TERMS;
  if (!text) { render(data.slice(0, 60)); return; }

  // Starts-with shortcut: ^A
  if (/^\^[A-Z]$/.test(text)){
    const letter = text.slice(1).toLowerCase();
    data = TERMS.filter(t => (t.term||'').toLowerCase().startsWith(letter));
    render(data.slice(0, 200));
    return;
  }

  const parts = parseQuery(text);
  // Evaluate OR by splitting on explicit OR
  let orBlocks = [];
  let current = [];
  for (const p of parts){
    if (p === 'OR') { if (current.length){ orBlocks.push(current); current=[]; } }
    else current.push(p);
  }
  if (current.length) orBlocks.push(current);

  const matches = (t, token) => {
    let k=null,v=token;
    const m = token.match(/^(category|tag|source|in):(.*)$/i);
    if (m){ k=m[1].toLowerCase(); v=m[2]; }
    const val = v.toLowerCase();

    if (k === 'category') return (t.category||'').toLowerCase().includes(val);
    if (k === 'tag') return (t.tags||[]).some(x => (x||'').toLowerCase().includes(val));
    if (k === 'source') return (t.source||'').toLowerCase().includes(val);

    // exact phrase if quotes were used (already preserved by parser)
    const hay = [
      t.term, t.definition, ...(t.synonyms||[]), ...(t.tags||[]), t.notes||'', t.source||'', t.category||''
    ].join(' | ').toLowerCase();
    return hay.includes(val);
  };

  data = TERMS.filter(t => {
    // OR blocks: at least one block must match; each block is AND of tokens
    return orBlocks.some(block => block.every(tok => matches(t, tok)));
  });

  render(data.slice(0, 300));
}

function render(items) {
  results.innerHTML = '';
  if (!items.length) {
    results.innerHTML = `<p class="muted">Sin resultados. Prueba otras palabras clave.</p>`;
    return;
  }
  for (const t of items) {
    const card = document.createElement('article');
    card.className = 'card';
    const h = document.createElement('h3');
    h.textContent = t.term;
    h.style.cursor='pointer';
    h.onclick = () => openDetail(t);
    card.appendChild(h);

    const kicker = document.createElement('div');
    kicker.className = 'kicker';
    kicker.textContent = t.category && t.category.trim() ? t.category : 'Sin categoría';
    card.appendChild(kicker);

    if (t.definition && t.definition.trim()) {
      const p = document.createElement('p');
      p.textContent = t.definition;
      card.appendChild(p);
    }

    const meta = document.createElement('div');
    meta.className = 'meta';
    if (t.synonyms && t.synonyms.length) {
      meta.appendChild(badge(`Sinónimos: ${t.synonyms.join(', ')}`));
    }
    if (t.tags && t.tags.length) {
      meta.appendChild(badge(`Etiquetas: ${t.tags.join(', ')}`));
    }
    if (t.source && t.source.trim()) {
      meta.appendChild(badge(`Fuente: ${t.source}`));
    }
    if (t.notes && t.notes.trim()) {
      meta.appendChild(badge(`Notas: ${t.notes}`));
    }
    card.appendChild(meta);
    results.appendChild(card);
  }
}

function badge(text, href){
  const s = document.createElement(href ? 'a' : 'span');
  s.className = 'badge';
  if (href){ s.href = href; s.target = "_blank"; }
  s.textContent = text;
  return s;
}

function openDetail(t){
  el('#d_term').textContent = t.term;
  el('#d_cat').textContent = t.category && t.category.trim() ? t.category : 'Sin categoría';
  el('#d_def').textContent = t.definition || '';
  const meta = el('#d_meta');
  meta.innerHTML = '';
  if (t.synonyms && t.synonyms.length) meta.appendChild(badge(`Sinónimos: ${t.synonyms.join(', ')}`));
  if (t.tags && t.tags.length) meta.appendChild(badge(`Etiquetas: ${t.tags.join(', ')}`));
  if (t.source && t.source.trim()) {
    // try to detect url
    const urlMatch = (t.source||'').match(/https?:\/\/\S+/);
    if (urlMatch) meta.appendChild(badge(`Fuente`, urlMatch[0]));
    else meta.appendChild(badge(`Fuente: ${t.source}`));
  }
  if (t.notes && t.notes.trim()) meta.appendChild(badge(`Notas: ${t.notes}`));
  const url = `${location.origin}${location.pathname}?q="${encodeURIComponent(t.term)}"`;
  el('#d_link').innerHTML = `<a href="${url}">Enlace directo a este término</a>`;
  detail.showModal();
}

q.addEventListener('input', filter);
clearBtn.addEventListener('click', ()=>{ q.value=''; filter(); });
closeDetail.addEventListener('click', ()=> detail.close());

load();
