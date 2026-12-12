let DATA = null;

const PROBLEMI = [
  { id:'sottosterzo_curva', label:'Sottosterzo in curva', needsFase:true, sintomo:'sottosterzo' },
  { id:'sovrasterzo_curva', label:'Sovrasterzo in curva', needsFase:true, sintomo:'sovrasterzo' },
  { id:'instabilita_frenata', label:'Instabilità in frenata', needsFase:false, sottocasi:'instabilita_frenata', domandaSottocaso:'Quando si manifesta?' },
  { id:'instabile_sui_cordoli', label:'Instabile sui cordoli', needsFase:false, sottocasi:'instabile_sui_cordoli', domandaSottocaso:'Come reagisce la vettura sul cordolo o sulla sconnessione?' },
  { id:'fatica_cambio_direzione', label:'Cambio direzione', needsFase:false, sottocasi:'cambio_direzione', domandaSottocaso:'Come si comporta la vettura?' },
  { id:'temperatura_gomme', label:'Temperatura gomme', needsFase:false, temperatura:true }
];
const FASI = [
  { id:'ingresso', label:'Ingresso' },
  { id:'apex', label:'Apex' },
  { id:'uscita', label:'Uscita' }
];
// Ordine dei passi (prova di Vale, da tenere o togliere): true = prima la fase della guida (Frenata, Ingresso, Apex, Uscita, Altro) e poi il
// problema; false = com'era, prima il problema e poi la fase. I dati non cambiano: state.problema e state.fase sono gli stessi in entrambi i casi.
const ORDINE_FASE_PRIMA = true;
const GRUPPI_FASE = [
  { id:'frenata', label:'Frenata' },
  { id:'ingresso', label:'Ingresso' },
  { id:'apex', label:'Apex' },
  { id:'uscita', label:'Uscita' },
  { id:'altro', label:'Altro' }
];
// problemi che si offrono per ogni gruppo; Frenata ha un solo problema e si imposta da sola
const PROBLEMI_PER_GRUPPO = {
  frenata: ['instabilita_frenata'],
  ingresso: ['sottosterzo_curva', 'sovrasterzo_curva'],
  apex: ['sottosterzo_curva', 'sovrasterzo_curva'],
  uscita: ['sottosterzo_curva', 'sovrasterzo_curva'],
  altro: ['instabile_sui_cordoli', 'fatica_cambio_direzione', 'temperatura_gomme']
};
// Stile di guida: slider a 5 posizioni. `verso` = di quanti livelli (lieve/media/decisa) si sposta la quantità dei consigli di sotto e sovrasterzo
// (negativo = auto più stabile, positivo = auto che ruota); `colore` = colore della posizione (tacca, cursore, alone): azzurro e rosso/arancione
// sono quelli dei simboli di priorità (--prio4, --prio1, --prio2). Gli id 'sicuro', 'neutro' e 'aggressivo' sono quelli salvati dalla vecchia versione a 3 bottoni.
const PREFERENZE = [
  { id:'sicuro',     label:'Sicuro',     verso:-2, colore:'var(--prio4)',  desc:'Auto molto stabile e prevedibile, anche a costo di un po\' di sottosterzo.' },
  { id:'prudente',   label:'Prudente',   verso:-1, colore:'var(--ok)',     desc:'Auto stabile, con un leggero margine di sicurezza.' },
  { id:'neutro',     label:'Neutro',     verso:0,  colore:'#ffffff',       desc:'Nessuna preferenza: i consigli restano quelli standard.' },
  { id:'grintoso',   label:'Grintoso',   verso:1,  colore:'var(--prio2)',  desc:'Auto che ruota volentieri, con un po\' di margine.' },
  { id:'aggressivo', label:'Aggressivo', verso:2,  colore:'var(--prio1)',  desc:'Auto molto reattiva che ruota subito, anche a costo di meno stabilità.' }
];
const VELOCITA_CURVA = [
  // `sub` = seconda riga del bottone (la fascia di velocità), senza parentesi
  { id:'bassa', label:'Lenta', sub:'<110 km/h' },
  { id:'media', label:'Media', sub:'110-170 km/h' },
  { id:'alta', label:'Veloce', sub:'>170 km/h' }
];
// nome della fascia di velocità nei testi (riepilogo, chip, report): lenta < 110 km/h, media 110-170, veloce > 170
const NOME_VELOCITA = { bassa:'lenta', media:'media', alta:'veloce' };
const CATEGORIE = [
  { id:'GT2', label:'GT2' },
  { id:'GT3', label:'GT3' },
  { id:'GT4', label:'GT4' }
];
const LIVELLI = ['lieve','media','decisa'];

let state = { problema:null, gruppo:'', fase:null, velocita_curva:'', curva:'', sottocaso:null, pista:'', auto:'', preferenza:'neutro', categoria:'GT3',
  setups:{},
  carburante:{ durata:{ h:'', m:'' }, giri:{ n:'' }, giro:{ m:'', s:'', d:'' }, consumo:'' },
  gomme:{ ant_sx:'', ant_dx:'', post_sx:'', post_dx:'' },
  gommeModalita:'base', gommeTipo:'slick',
  gommeAvanzate:{ ant_sx:{o:'',m:'',i:''}, ant_dx:{o:'',m:'',i:''}, post_sx:{o:'',m:'',i:''}, post_dx:{o:'',m:'',i:''} } };
let showResults = false;
// consigli già applicati con il bottone dei click (si azzerano quando cambia la selezione o con "Il problema si ripresenta")
let seguiti = new Set();
let seguitiSig = '';
let limiteAperto = false;        // il gruppo "Già al limite" sta chiuso finché l'utente non lo apre
let facoltativiAperto = false;   // il gruppo "Facoltativi" (priorità 4) sta chiuso finché l'utente non lo apre; si richiude al cambio di selezione
let pannelloSetupAperto = false;
let reportAperto = false;        // il report delle modifiche sta chiuso finché l'utente non lo apre

function loadState(){
  try{
    const saved = JSON.parse(localStorage.getItem('acc-setup-state') || '{}');
    state = Object.assign(state, saved);
  }catch(e){ /* niente di salvato, si riparte dai default */ }
}
function saveState(){
  try{ localStorage.setItem('acc-setup-state', JSON.stringify(state)); }catch(e){ /* storage non disponibile, va bene lo stesso */ }
}

function el(tag, cls, text){
  const e = document.createElement(tag);
  if(cls) e.className = cls;
  if(text !== undefined) e.textContent = text;
  return e;
}

// Il bagliore del bottone attivo è un elemento unico per gruppo: resta nel contenitore tra un render e l'altro
// e scivola da un bottone all'altro (i bottoni invece vengono ricreati a ogni render).
function getGlow(container){
  if(!container._glow){
    container._glow = el('div','choice-glow');
    container._glow.setAttribute('aria-hidden','true');
  }
  return container._glow;
}
function placeGlow(container, animate){
  const glow = container._glow;
  const active = container.querySelector('.choice-btn.active');
  if(!glow) return;
  if(!active){ glow.classList.remove('on'); return; }
  const wasOn = glow.classList.contains('on');
  // la prima volta (o dopo un ridimensionamento) niente scivolamento: il bagliore parte direttamente dal bottone
  const instant = !animate || !wasOn;
  if(instant) glow.classList.add('no-anim');
  glow.style.left = active.offsetLeft + 'px';
  glow.style.top = active.offsetTop + 'px';
  glow.style.width = active.offsetWidth + 'px';
  glow.style.height = active.offsetHeight + 'px';
  glow.style.setProperty('--i', active.style.getPropertyValue('--i') || 0);
  // colore proprio del bottone (Slick giallo, Wet azzurro); senza, vale --luce
  if(active.dataset.glow) glow.style.setProperty('--glow-c', active.dataset.glow);
  else glow.style.removeProperty('--glow-c');
  glow.classList.toggle('colore-chat', !active.dataset.glow);   // senza colore proprio: la sfumatura viola della chat
  if(instant){ void glow.offsetWidth; glow.classList.remove('no-anim'); }
  glow.classList.add('on');
}
function renderChoices(container, items, selectedId, onPick){
  const glow = getGlow(container);
  Array.from(container.children).forEach(c=>{ if(c !== glow) c.remove(); });
  if(glow.parentNode !== container) container.appendChild(glow);
  items.forEach((item, i)=>{
    const b = el('button','choice-btn'+(item.cls?' '+item.cls:'')+(item.id===selectedId?' active':''), item.label);
    b.type = 'button';
    if(item.sub){
      b.textContent = '';
      b.appendChild(el('span','choice-main', item.label));
      b.appendChild(el('span','choice-sub', item.sub));
    }
    if(item.glow) b.dataset.glow = item.glow;
    b.style.setProperty('--i', i);
    b.addEventListener('click', ()=> onPick(item.id));
    if(item.info){
      // iconcina «i» dentro al bottone: apre le informazioni di quella scelta (non è un secondo bottone annidato per il layout, ma si comporta come tale)
      const ic = el('span', 'info-i', 'i');
      ic.setAttribute('role', 'button'); ic.tabIndex = 0;
      ic.setAttribute('aria-label', item.info.etichetta);
      ic.setAttribute('aria-expanded', item.info.aperta ? 'true' : 'false');
      if(item.info.aperta) ic.classList.add('aperta');
      const apri = e=>{ e.stopPropagation(); item.info.onClick(item.id); };
      ic.addEventListener('click', apri);
      ic.addEventListener('keydown', e=>{ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); apri(e); } });
      b.appendChild(ic);
    }
    container.appendChild(b);
  });
  placeGlow(container, true);
}
function repositionGlows(){
  document.querySelectorAll('.choices').forEach(c=> placeGlow(c, false));
  document.querySelectorAll('.wheel-buttons').forEach(placeWheelGlow);
}
window.addEventListener('resize', repositionGlows);
if(document.fonts && document.fonts.ready) document.fonts.ready.then(repositionGlows);

// Gruppo (fase della guida) attivo: se c'è già un problema si ricava da quello (curva: dalla fase; frenata; altro), altrimenti è quello toccato per primo
function gruppoAttivo(){
  const def = PROBLEMI.find(p=>p.id===state.problema);
  if(def){
    if(def.needsFase) return state.fase || '';
    return def.id === 'instabilita_frenata' ? 'frenata' : 'altro';
  }
  return state.gruppo || '';
}
function scegliGruppo(id){
  if(gruppoAttivo() === id) return;
  const def = PROBLEMI.find(p=>p.id===state.problema);
  if(['ingresso','apex','uscita'].includes(id) && def && def.needsFase){
    state.fase = id;   // stesso problema (sotto o sovrasterzo), un'altra fase: resta tutto il resto
  } else {
    state.gruppo = id; state.problema = null; state.fase = null; state.sottocaso = null; state.velocita_curva = ''; state.curva = '';
    if(PROBLEMI_PER_GRUPPO[id].length === 1) state.problema = PROBLEMI_PER_GRUPPO[id][0];   // Frenata: un solo problema
    if(esitoTesto) esitoTesto = { tipo:'ok' };
  }
  saveState(); render();
}
function renderProblemaChoices(){
  if(ORDINE_FASE_PRIMA){
    const g = gruppoAttivo();
    const items = PROBLEMI.filter(p => (PROBLEMI_PER_GRUPPO[g] || []).includes(p.id));
    renderChoices(document.getElementById('problema-choices'), items, state.problema, id=>{
      const def = PROBLEMI.find(p=>p.id===id);
      state.fase = def.needsFase ? g : (def.fase || null);
      state.problema = id; state.gruppo = '';
      state.sottocaso = null; state.velocita_curva = ''; state.curva = '';
      if(esitoTesto) esitoTesto = { tipo:'ok' };
      saveState(); render();
    });
    return;
  }
  renderChoices(document.getElementById('problema-choices'), PROBLEMI, state.problema, id=>{
    state.problema = id;
    const def = PROBLEMI.find(p=>p.id===id);
    if(!def.needsFase) state.fase = def.fase || null;
    else state.fase = null;
    state.sottocaso = null;
    state.velocita_curva = '';
    state.curva = '';
    if(esitoTesto) esitoTesto = { tipo:'ok' };   // scelto a mano dopo che il testo non era chiaro: da qui si prosegue dallo stato
    saveState(); render();
  });
}
function renderSottocasoChoices(){
  const def = PROBLEMI.find(p=>p.id===state.problema);
  if(!def || !def.sottocasi) return;
  document.getElementById('sottocaso-domanda').textContent = def.domandaSottocaso || 'Quando si manifesta?';
  const casi = DATA.sottocasi[def.sottocasi];
  const items = Object.keys(casi).map(k=>({ id:k, label:casi[k].label }));
  renderChoices(document.getElementById('sottocaso-choices'), items, state.sottocaso, id=>{
    state.sottocaso = id; saveState(); render();
  });
}
function renderFaseChoices(){
  if(ORDINE_FASE_PRIMA){
    document.getElementById('fase-choices').classList.add('fase-gruppi');
    renderChoices(document.getElementById('fase-choices'), GRUPPI_FASE, gruppoAttivo(), scegliGruppo);
    return;
  }
  renderChoices(document.getElementById('fase-choices'), FASI, state.fase, id=>{
    state.fase = id; saveState(); render();
  });
}
function renderVelocitaChoices(){
  renderChoices(document.getElementById('velocita-choices'), VELOCITA_CURVA, state.velocita_curva, id=>{
    state.velocita_curva = (state.velocita_curva===id) ? '' : id; state.curva = ''; saveState(); render();
  });
}
const WHEEL_LABELS = { ant_sx:'Ant. SX', ant_dx:'Ant. DX', post_sx:'Post. SX', post_dx:'Post. DX' };
const WHEEL_LABELS_LUNGHI = { ant_sx:'Anteriore sinistra', ant_dx:'Anteriore destra', post_sx:'Posteriore sinistra', post_dx:'Posteriore destra' };

function buildOmiInputs(key){
  const wrap = el('div','omi-inputs');
  // le ruote di destra hanno l'interno verso l'auto, cioè a sinistra: si leggono I-M-O (le sinistre O-M-I)
  const ordine = /_dx$/.test(key) ? ['i','m','o'] : ['o','m','i'];
  ordine.forEach(zona=>{
    const box = el('div','omi-box');
    box.appendChild(el('div','omi-letter', zona.toUpperCase()));
    const input = document.createElement('input');
    input.type = 'number'; input.className = 'omi-input'; input.placeholder = '—';
    input.value = state.gommeAvanzate[key][zona];
    input.addEventListener('input', ()=>{
      state.gommeAvanzate[key][zona] = input.value;
      saveState(); renderResults();
    });
    box.appendChild(input);
    wrap.appendChild(box);
  });
  return wrap;
}

function renderGommeModalitaChoices(){
  const items = [{id:'base', label:'Modifiche base'}, {id:'avanzate', label:'Modifiche avanzate'}];
  renderChoices(document.getElementById('gomme-modalita-choices'), items, state.gommeModalita, id=>{
    state.gommeModalita = id; saveState(); render();
  });
}
// Condizioni della pista (Asciutto / Bagnato): prima scelta dell'utente, vale per tutti i problemi.
// Lo stato resta in state.gommeTipo ('slick' | 'wet'). Sotto ai bottoni, una breve descrizione della finestra ideale delle gomme.
const CONDIZIONI = [
  { id:'slick', label:'Asciutto', cls:'tipo-btn tipo-slick', glow:'#FFC83D' },
  { id:'wet',   label:'Bagnato',  cls:'tipo-btn tipo-wet',   glow:'#4FB4F2' }
];
const SFONDI_CONDIZIONI = { slick:'assets/sfondi gomme/Asciutto.jpg', wet:'assets/sfondi gomme/Bagnato.jpg' };
// La descrizione sotto ai bottoni sta chiusa: si apre a tendina (dal bottone scelto) solo con l'iconcina «i» di Asciutto/Bagnato.
// Quando si sceglie una condizione l'iconcina fa un piccolo ingrandimento per far capire che c'è altro da leggere.
let condizioniInfoAperta = false;
let pulsaIconaCondizione = null;
function renderCondizioniChoices(){
  const items = CONDIZIONI.map(c => Object.assign({}, c, { info:{
    etichetta:'Informazioni su ' + c.label.toLowerCase(),
    aperta: condizioniInfoAperta && state.gommeTipo === c.id,
    onClick: id=>{
      if(id !== state.gommeTipo){ state.gommeTipo = id; condizioniInfoAperta = true; saveState(); render(); }
      else { condizioniInfoAperta = !condizioniInfoAperta; renderCondizioniChoices(); }
    }
  }}));
  renderChoices(document.getElementById('condizioni-choices'), items, state.gommeTipo, id=>{
    if(id !== state.gommeTipo) condizioniInfoAperta = false;   // cambiando condizione la descrizione si richiude: va riaperta con la «i»
    pulsaIconaCondizione = id;
    state.gommeTipo = id; saveState(); render();
  });
  if(pulsaIconaCondizione){
    const attivo = document.querySelector('#condizioni-choices .choice-btn.active .info-i');
    if(attivo) attivo.classList.add('pulsa');
    pulsaIconaCondizione = null;
  }
  renderCondizioniInfo();
}
function renderCondizioniInfo(){
  const box = document.getElementById('condizioni-info');
  const wrap = document.getElementById('condizioni-wrap');
  const c = DATA.condizioni && DATA.condizioni[state.gommeTipo];
  if(!c){ box.classList.remove('visible'); box.innerHTML = ''; wrap.classList.remove('open'); return; }
  // la tendina nasce sotto il bottone della condizione scelta (origine orizzontale dell'animazione)
  const idx = Math.max(0, CONDIZIONI.findIndex(x => x.id === state.gommeTipo));
  wrap.style.setProperty('--cond-ox', ((idx + 0.5) / CONDIZIONI.length * 100) + '%');
  const costruisci = ()=>{
    box.classList.remove('dv-out'); box.style.removeProperty('--i');
    const c = DATA.condizioni[state.gommeTipo];
    box.style.setProperty('--cond-sfondo', "url('" + encodeURI(SFONDI_CONDIZIONI[state.gommeTipo]) + "')");
    // la pressione è la leva principale (prima e in evidenza); la temperatura è la finestra di lavoro, con l'ideale quando c'è
    // due righe una sotto l'altra: la pressione, poi la temperatura generale con l'ideale tra parentesi
    box.innerHTML = '<div class="cond-valori"><span class="cond-dato cond-dato-pressione"><b>Pressione:</b> ' + escapeHtml(c.pressione) + '</span>'
                  + '<span class="cond-dato"><b>Temperatura:</b> ' + escapeHtml(c.temperatura) + (c.temperatura_ideale ? ' (ideale ' + escapeHtml(c.temperatura_ideale) + ')' : '') + '</span></div>'
                  + (Array.isArray(c.perche)
                      ? '<ul class="cond-perche cond-lista">' + c.perche.map(t => '<li>' + escapeHtml(t) + '</li>').join('') + '</ul>'   // più punti: elenco puntato
                      : '<p class="cond-perche">' + escapeHtml(c.perche) + '</p>');
    box.classList.add('visible');
    if(wrap.classList.contains('open')) cascadeIn([box].concat(Array.from(box.querySelectorAll('.cond-dato, .cond-perche'))));   // stessa cascata con rimbalzo delle altre schede
  };
  const eraAperta = wrap.classList.contains('open');
  if(box.dataset.cond !== state.gommeTipo){
    box.dataset.cond = state.gommeTipo;
    if(eraAperta && condizioniInfoAperta) uscitaInfo(['condizioni-info'], costruisci);   // prima esce la condizione precedente
    else if(eraAperta) setTimeout(costruisci, 260 * SLOW);                                // si sta richiudendo: il testo cambia a tendina chiusa
    else costruisci();
  }
  if(condizioniInfoAperta === eraAperta) return;
  wrap.classList.toggle('open', condizioniInfoAperta);
  if(condizioniInfoAperta){
    box.classList.add('tendina');
    setTimeout(()=> box.classList.remove('tendina'), 700 * SLOW);
    cascadeIn(Array.from(box.querySelectorAll('.cond-dato, .cond-perche')));
  }
}

// Bottoni Alta/Bassa delle gomme: la griglia viene ricreata a ogni render, quindi lo scivolamento
// del bagliore si fa con le Web Animations, partendo dalla posizione memorizzata al render precedente.
let wheelGlowPrev = {};
function wheelGlowGeom(active){
  return { left:active.offsetLeft, top:active.offsetTop, width:active.offsetWidth, height:active.offsetHeight };
}
function placeWheelGlow(container){
  const glow = container.querySelector('.wheel-glow');
  const active = container.querySelector('.wheel-btn[class*="active-"]');
  if(!glow || !active) return;
  const g = wheelGlowGeom(active);
  glow.style.left = g.left+'px'; glow.style.top = g.top+'px';
  glow.style.width = g.width+'px'; glow.style.height = g.height+'px';
}
function renderWheelGlows(){
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const next = {};
  if(state.gommeModalita !== 'avanzate'){
    ['ant_sx','ant_dx','post_sx','post_dx'].forEach(key=>{
      const container = document.querySelector('#wheel-grid .wheel-card[data-wheel="'+key+'"] .wheel-buttons');
      const active = container && container.querySelector('.wheel-btn[class*="active-"]');
      if(!active) return;
      const tone = active.classList.contains('active-alta') ? 'alta' : 'bassa';
      const glow = el('div','wheel-glow '+tone);
      glow.setAttribute('aria-hidden','true');
      const idx = Array.prototype.indexOf.call(container.querySelectorAll('.wheel-btn'), active);
      glow.style.setProperty('--i', idx);
      container.insertBefore(glow, container.firstChild);
      placeWheelGlow(container);
      const g = wheelGlowGeom(active);
      const cs = getComputedStyle(glow);
      const cur = Object.assign({}, g, { color:cs.backgroundColor, shadow:cs.boxShadow });
      const prev = wheelGlowPrev[key];
      if(!reduce && glow.animate){
        const px = o => ({ left:o.left+'px', top:o.top+'px', width:o.width+'px', height:o.height+'px',
                            backgroundColor:o.color, boxShadow:o.shadow });
        if(prev){
          glow.animate([px(prev), px(cur)], { duration:500 * SLOW, easing:'cubic-bezier(.34,1.3,.5,1)' });
        } else if(!container.closest('.entering')){
          glow.animate([{ opacity:0, transform:'scale(.85)' }, { opacity:1, transform:'none' }],
                       { duration:300 * SLOW, easing:'ease-out' });
        }
      }
      next[key] = cur;
    });
  }
  wheelGlowPrev = next;
}

function renderWheelGrid(){
  document.getElementById('gomme-step-label').textContent =
    state.gommeModalita==='avanzate' ? 'Inserisci le temperature rilevate (O, M, I)' : 'Quali gomme? (tocca per selezionare)';
  const grid = document.getElementById('wheel-grid');
  grid.innerHTML = '';
  const order = [['ant_sx','lf',true],['ant_dx','rf',true],['post_sx','lr',false],['post_dx','rr',false]];
  order.forEach(([key,cls,isFront])=>{
    const card = el('div','wheel-card '+cls);
    card.dataset.wheel = key;
    if(state.gommeModalita==='avanzate'){
      if(isFront) card.appendChild(buildOmiInputs(key));
      card.appendChild(el('div','wheel-label', WHEEL_LABELS[key]));
      if(!isFront) card.appendChild(buildOmiInputs(key));
    } else {
      card.appendChild(el('div','wheel-label', WHEEL_LABELS[key]));
      const btns = el('div','wheel-buttons');
      ['alta','bassa'].forEach(v=>{
        const b = el('button','wheel-btn'+(state.gomme[key]===v?' active-'+v:''), v==='alta'?'Alta':'Bassa');
        b.type = 'button';
        b.addEventListener('click', ()=>{
          state.gomme[key] = (state.gomme[key]===v) ? '' : v;
          saveState(); render();
        });
        btns.appendChild(b);
      });
      card.appendChild(btns);
    }
    grid.appendChild(card);
  });
  const carIcon = el('div','wheel-car');
  carIcon.innerHTML = '<svg viewBox="0 0 80 120" xmlns="http://www.w3.org/2000/svg">'
    + '<rect class="car-rail" x="10" y="10" width="60" height="8" rx="4"/>'
    + '<rect class="car-rail" x="10" y="102" width="60" height="8" rx="4"/>'
    + '<rect class="car-rail" x="36" y="14" width="8" height="92" rx="4"/>'
    + '<circle class="car-hub" cx="40" cy="60" r="5"/>'
    + '<rect class="car-wheel" x="2" y="2" width="16" height="30" rx="5"/>'
    + '<rect class="car-wheel" x="62" y="2" width="16" height="30" rx="5"/>'
    + '<rect class="car-wheel" x="2" y="88" width="16" height="30" rx="5"/>'
    + '<rect class="car-wheel" x="62" y="88" width="16" height="30" rx="5"/>'
    + '</svg>';
  grid.appendChild(carIcon);
  renderWheelGlows();
}
// Slider dello stile di guida (5 posizioni fisse, ma il binario è liscio). Il pallino è un elemento nostro (non il cursore nativo) mosso da una molla:
// segue il dito in modo morbido e al rilascio si assesta sulla posizione più vicina con un piccolo rimbalzo; il colore passa da una posizione all'altra
// in modo continuo (`--v` = posizione 0-4 con decimali, `--ca`/`--cb`/`--t` = colori delle due posizioni vicine e quanto mescolarli).
// Dietro la pillola c'è un bagliore di luce del colore della posizione, fisso: più forte più ci si allontana dal centro (`--k`, solo CSS).
// Un'animazione del bagliore al rilascio (e prima il «fumo» di particelle) è stata provata e scartata da Vale: «brutta».
const STILE_W = 42, STILE_H = 26, STILE_R = STILE_W / 2;   // pallino a pillola (come il cursore degli slider del setup, ma più piatto); il binario lascia mezza pillola ai lati
const stile = { v:2, vel:0, target:2, drag:false, raf:0, ultimo:0, idx:2, iAB:-1 };
const stileRidotto = ()=> window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function disegnaStile(){
  const box = document.getElementById('stile-slider'); if(!box) return;
  const v = Math.min(4, Math.max(0, stile.v)), i = Math.min(3, Math.floor(v));
  if(i !== stile.iAB){
    stile.iAB = i;
    box.style.setProperty('--ca', PREFERENZE[i].colore);
    box.style.setProperty('--cb', PREFERENZE[i+1].colore);
  }
  box.style.setProperty('--t', ((v - i) * 100).toFixed(1) + '%');
  box.style.setProperty('--v', v.toFixed(4));
  box.style.setProperty('--k', Math.min(1, Math.abs(v - 2) / 2).toFixed(3));
}
function passoStile(t){
  const dt = Math.min(.032, ((t - stile.ultimo) / 1000) || .016); stile.ultimo = t;
  // trascinando la molla è rigida (il pallino segue il dito con un po' di ritardo); al rilascio è più morbida e rimbalza appena
  const k = stile.drag ? 420 : 200, c = stile.drag ? 40 : 19;
  const a = -k * (stile.v - stile.target) - c * stile.vel;
  stile.vel += a * dt; stile.v += stile.vel * dt;
  if(Math.abs(stile.v - stile.target) < .002 && Math.abs(stile.vel) < .02){ stile.v = stile.target; stile.vel = 0; stile.raf = 0; disegnaStile(); return; }
  disegnaStile();
  stile.raf = requestAnimationFrame(passoStile);
}
function muoviStile(target, subito){
  stile.target = target;
  if(subito || stileRidotto()){ stile.v = target; stile.vel = 0; disegnaStile(); return; }
  if(!stile.raf){ stile.ultimo = performance.now(); stile.raf = requestAnimationFrame(passoStile); }
}
// nome e frase sotto il binario: cambiano con una piccola dissolvenza
function testoStile(i, animato){
  const box = document.getElementById('stile-slider'); if(!box) return;
  const p = PREFERENZE[i], nome = box.querySelector('.stile-nome'), desc = box.querySelector('.stile-desc');
  box.querySelector('.stile-lato-sx').classList.toggle('nascosto', i === 0);   // agli estremi il nome è già al centro: la scritta del lato non si ripete
  box.querySelector('.stile-lato-dx').classList.toggle('nascosto', i === 4);
  const sl = document.getElementById('stile-pista');
  sl.setAttribute('aria-valuenow', i); sl.setAttribute('aria-valuetext', p.label);
  if(stile.idx === i && nome.textContent === p.label) return;
  stile.idx = i;
  nome.textContent = p.label; desc.textContent = p.desc;
  if(animato && !stileRidotto() && nome.animate){
    nome.animate([{ opacity:0, transform:'translateY(4px)' }, { opacity:1, transform:'none' }], { duration:260 * SLOW, easing:'ease-out' });
    desc.animate([{ opacity:0 }, { opacity:1 }], { duration:320 * SLOW, easing:'ease-out' });
  }
}
function sceltaStile(i){
  if(PREFERENZE[i].id === state.preferenza) return;
  state.preferenza = PREFERENZE[i].id; saveState();
  render();
}
function renderPreferenzaChoices(){
  const box = document.getElementById('stile-slider'); if(!box) return;
  let i = PREFERENZE.findIndex(p=>p.id===state.preferenza); if(i < 0) i = 2;
  const pista = document.getElementById('stile-pista');
  if(!box.dataset.pronto){
    box.dataset.pronto = '1';
    const valoreDa = (e)=>{
      const r = pista.getBoundingClientRect(), R = STILE_R;
      return Math.min(4, Math.max(0, (e.clientX - r.left - R) / Math.max(1, r.width - 2 * R) * 4));
    };
    pista.addEventListener('pointerdown', e=>{
      if(e.button > 0) return;
      stile.drag = true; box.classList.add('premuto');
      try{ pista.setPointerCapture(e.pointerId); }catch(_){}
      muoviStile(valoreDa(e)); testoStile(Math.round(stile.target), true);
      e.preventDefault();   // niente focus programmatico: farebbe comparire il segno di focus anche con il mouse o il dito
    });
    pista.addEventListener('pointermove', e=>{
      if(!stile.drag) return;
      muoviStile(valoreDa(e)); testoStile(Math.round(stile.target), true);
    });
    const fine = ()=>{
      if(!stile.drag) return;
      stile.drag = false; box.classList.remove('premuto');
      const k = Math.round(stile.target);
      muoviStile(k); testoStile(k, true); sceltaStile(k);
    };
    pista.addEventListener('pointerup', fine);
    pista.addEventListener('pointercancel', fine);
    pista.addEventListener('keydown', e=>{
      const k = { ArrowLeft:-1, ArrowDown:-1, ArrowRight:1, ArrowUp:1 }[e.key];
      let n = stile.idx;
      if(k) n += k; else if(e.key === 'Home') n = 0; else if(e.key === 'End') n = 4; else return;
      e.preventDefault();
      n = Math.min(4, Math.max(0, n));
      muoviStile(n); testoStile(n, true); sceltaStile(n);
    });
    muoviStile(i, true); stile.idx = -1; testoStile(i, false);   // primo disegno: nessuna animazione
    return;
  }
  if(!stile.drag && stile.idx !== i){ muoviStile(i); testoStile(i, true); }
}
// Ordine alfabetico italiano per le tendine (gli accenti non contano, i numeri si confrontano come numeri: "718" prima di "911")
const COLLATORE = new Intl.Collator('it', { numeric:true, sensitivity:'base' });
function ordinaPerNome(lista, chiave){
  return lista.slice().sort((a, b)=> COLLATORE.compare(a[chiave], b[chiave]));
}

function renderPistaSelect(){
  const sel = document.getElementById('pista-select');
  sel.innerHTML = '';
  sel.appendChild(new Option('Altra pista (generica)',''));
  ordinaPerNome(DATA.piste, 'nome').forEach(p=> sel.appendChild(new Option(p.nome, p.nome)));
  sel.value = state.pista || '';
  sel.addEventListener('change', ()=>{
    state.pista = sel.value; saveState();
    uscitaInfo(['pista-info','pista-hint'], ()=>{ renderPistaInfo(); renderPistaHint(); render(); revealInfo(['pista-info','pista-hint']); });
  });
  renderPistaInfo();
  renderPistaHint();
}
function renderCategoriaChoices(){
  renderChoices(document.getElementById('categoria-choices'), CATEGORIE, state.categoria, id=>{
    if(state.categoria===id) return;
    state.categoria = id; state.auto = ''; saveState();
    renderCategoriaChoices(); renderAutoSelect(true);
    uscitaInfo(['car-info'], ()=>{ renderCarInfo(); render(); });
  });
}

function renderAutoSelect(senzaInfo){
  const sel = document.getElementById('auto-select');
  sel.innerHTML = '';
  sel.appendChild(new Option('Non specificata',''));
  const og1 = document.createElement('optgroup'); og1.label = 'Auto specifiche ' + state.categoria;
  const disponibili = ordinaPerNome(DATA.auto.note_specifiche.filter(a=> a.categoria===state.categoria), 'auto');
  if(disponibili.length){
    disponibili.forEach(a=> og1.appendChild(new Option(a.auto, a.auto)));
  } else {
    const opt = new Option('Nessuna auto ' + state.categoria + ' disponibile ancora', '');
    opt.disabled = true;
    og1.appendChild(opt);
  }
  sel.appendChild(og1);
  const og2 = document.createElement('optgroup'); og2.label = 'Solo layout (generico)';
  og2.appendChild(new Option('Motore anteriore (generico)', '__layout_anteriore__'));
  og2.appendChild(new Option('Motore centrale (generico)', '__layout_centrale__'));
  og2.appendChild(new Option('Motore posteriore (generico)', '__layout_posteriore__'));
  sel.appendChild(og2);
  sel.value = state.auto || '';
  // onchange e non addEventListener: renderAutoSelect gira a ogni cambio di categoria e i gestori si sommerebbero (ognuno farebbe
  // partire l'uscita sulla scheda appena comparsa)
  sel.onchange = ()=>{
    state.auto = sel.value; saveState();
    uscitaInfo(['car-info'], ()=>{ renderCarInfo(); render(); revealInfo(['car-info']); });
  };
  if(!senzaInfo) renderCarInfo();
}

// Logo di ogni marca (cartella assets/), mostrato come filigrana in alto a destra nella scheda dell'auto.
// Terzo valore (facoltativo): { scala, top } per correggere un singolo logo. scala = fattore sulla grandezza standard
// (88x72 px; <1 rimpicciolisce ancorando il bordo alto, >1 ingrandisce), top = distanza dal bordo alto della scheda in px (standard 8).
// I file in assets/maschere/ sono sagome ricavate dai loghi originali (sfondo pieno o colori che come maschera non funzionano).
const LOGHI_MARCHE = [
  [/^Porsche/i, 'porsche.svg'],
  [/^BMW/i, 'maschere/bmw.png', { scala:0.8 }],
  [/^Mercedes/i, 'mercedes-benz.svg', { scala:0.8 }],
  [/^Ferrari/i, 'maschere/ferrari.png', { scala:0.8 }],
  [/^Lamborghini/i, 'maschere/lamborghini.png'],
  [/^McLaren/i, 'mclaren.svg'],
  [/^Ford/i, 'mustang.png', { scala:1.2, top:1 }],
  [/^Aston Martin/i, 'maschere/aston-martin.png'],
  [/^Audi/i, 'audi.svg'],
  [/^Honda/i, 'honda.svg', { scala:0.8 }],
  [/^Nissan/i, 'Nissan_2020_logo.svg', { scala:0.8 }],
  [/^Bentley/i, 'maschere/bentley.png'],
  [/^KTM/i, 'maschere/ktm.png'],
  [/^Maserati/i, 'maserati.svg', { scala:0.8 }],
  [/^Alpine/i, 'alpine.png'],
  [/^Chevrolet/i, 'chevrolet.svg', { scala:1.3, top:-3 }],
  [/^Ginetta/i, 'maschere/ginetta.png', { scala:0.8 }],
  [/^Lexus/i, 'maschere/lexus.png', { scala:0.8 }]
];
function mostraLogoMarca(box, nomeAuto){
  const voce = LOGHI_MARCHE.find(([re])=> re.test(nomeAuto));
  if(!voce){
    box.classList.remove('con-logo'); box.style.removeProperty('--logo-marca'); delete box.dataset.logo;
    return;
  }
  const file = voce[1], regola = voce[2] || {};
  if(box.dataset.logo === file) return;       // stessa marca di prima: niente da rifare
  // si toglie e rimette la classe per far ripartire l'animazione di comparsa
  box.classList.remove('con-logo'); void box.offsetWidth;
  box.style.setProperty('--logo-marca', 'url("assets/' + file + '")');
  box.style.setProperty('--logo-scala', regola.scala || 1);
  box.style.setProperty('--logo-top', (regola.top !== undefined ? regola.top : 8) + 'px');
  box.dataset.logo = file;
  box.classList.add('con-logo');
}

// Auto con una vista personalizzata (stessa scheda delle piste): [regex sul nome dell'auto, { sfondo, bandiera, scuro? }].
// Il logo è quello di LOGHI_MARCHE, mostrato in bianco al posto del tracciato.
const INTERFACCE_AUTO = [
  [/^Audi R8 LMS GT2/i, { sfondo:'assets/macchine/audi/audi r8 gt2.webp', scuro:0.15, bandiera:'assets/bandiere/germania.svg' }],   // prima del caso generale: la GT2 ha la sua foto
  [/^Audi R8 LMS GT4/i, { sfondo:'assets/macchine/audi/audi r8 gt4.jpg', scuro:0.15, posizione:'60% center', bandiera:'assets/bandiere/germania.svg' }],
  [/^Audi/i, { sfondo:'assets/macchine/audi/sfondo.jpg', scuro:0.25, bandiera:'assets/bandiere/germania.svg' }],
  [/^KTM X-Bow GT2/i, { sfondo:'assets/macchine/KTM/ktm x bow gt2.webp', scuro:0.15,zoom:160, posizione:'25% center', bandiera:'assets/bandiere/austria.webp' }],
  [/^Maserati GT2/i, { sfondo:'assets/macchine/maserati/maserati gt2.jpg', scuro:0.15, zoom:160, posizione:'75% center', bandiera:['#009246', '#ffffff', '#ce2b37'] }],
  [/^Alpine/i, { sfondo:'assets/macchine/alpine/alpine gt4.jpg', scuro:0.1, posizione:'25% center', zoom:160, bandiera:'assets/bandiere/francia.webp' }],
  [/^Chevrolet/i, { sfondo:'assets/macchine/chevrolet/chevrolet camaro gt4.jpg', scuro:0, bandiera:'assets/bandiere/usa.webp' }],
  [/^Ginetta/i, { sfondo:'assets/macchine/Ginetta/ginetta g55 gt4.jpg', scuro:0.1, zoom:220, posizione:'35% 70%', bandiera:'assets/bandiere/regno-unito.svg' }],
  [/^KTM X-Bow GT4/i, { sfondo:'assets/macchine/KTM/ktm x bow gt4.jpg', scuro:0.1, zoom:190, posizione:'58% 37%', bandiera:'assets/bandiere/austria.webp' }],
  [/^Maserati GranTurismo/i, { sfondo:'assets/macchine/maserati/maserati gt4.webp', scuro:0.2, posizione:'center 67%', bandiera:['#009246', '#ffffff', '#ce2b37'] }],
  [/^McLaren 570S/i, { sfondo:'assets/macchine/mclaren/mclaren gt4.jpg', scuro:0.1, zoom:235, posizione:'49% 58%', bandiera:'assets/bandiere/regno-unito.svg' }],
  [/^Mercedes-AMG GT4/i, { sfondo:'assets/macchine/mercedes/mercedes gt4.jpg', scuro:0.1,  zoom:175, posizione:'36% 55%', bandiera:'assets/bandiere/germania.svg' }],
  [/^Porsche 718/i, { sfondo:'assets/macchine/porsche/porsche cayman gt4.jpg', scuro:0.1, zoom:180, posizione:'25% 0%', bandiera:'assets/bandiere/germania.svg' }],
  [/^Aston Martin.*GT4/i, { sfondo:'assets/macchine/aston-martin/aston martin gt4.webp', scuro:0.1, posizione:'8% center', bandiera:'assets/bandiere/regno-unito.svg' }],
  [/^Aston Martin/i, { sfondo:'assets/macchine/aston-martin/sfondo.jpg', scuro:0.1, zoom:220, posizione:'64% center', bandiera:'assets/bandiere/regno-unito.svg' }],
  [/^Bentley/i, { sfondo:'assets/macchine/bentley/sfondo.jpg', scuro:0.1, bandiera:'assets/bandiere/regno-unito.svg' }],
  [/^BMW M4 GT4/i, { sfondo:'assets/macchine/bmw/bmw gt4.jpg', scuro:0.15, zoom:225, posizione:'30% 62%', bandiera:'assets/bandiere/germania.svg' }],   // l'auto è piccola nella foto: zoom e inquadratura sull'auto
  [/^BMW/i, { sfondo:'assets/macchine/bmw/sfondo.jpg', scuro:0.25, bandiera:'assets/bandiere/germania.svg' }],               // la M4 GT3 ha la sua foto (la GT4 ha la regola sopra)
  [/^Ferrari 488/i, { sfondo:'assets/macchine/ferrari/sfondo-488.jpg', scuro:0.15, posizione:'45% center',bandiera:['#009246', '#ffffff', '#ce2b37'] }],
  [/^Ferrari 296/i, { sfondo:'assets/macchine/ferrari/sfondo-296.jpg', posizione:'50% center', bandiera:['#009246', '#ffffff', '#ce2b37'] }],
  [/^Lexus/i, { sfondo:'assets/macchine/Lexus/lexus gt3.jpg', scuro:0.12, posizione:'30% center', zoom:200, bandiera:'assets/bandiere/giappone.svg' }],   // auto bianca su fondo scuro: velo leggero
  [/^Honda/i, { sfondo:'assets/macchine/honda/sfondo.jpg', scuro:0.15, bandiera:'assets/bandiere/giappone.svg' }],
  [/^Lamborghini Hurac[aá]n GT3/i, { sfondo:'assets/macchine/lamborghini/sfondo.jpg', posizione:'55% center', bandiera:['#009246', '#ffffff', '#ce2b37'] }],   // la Super Trofeo EVO2 (GT2) resta con la scheda semplice
  [/^McLaren 650S/i, { sfondo:'assets/macchine/mclaren/sfondo-650s.jpg', scuro:0.15, bandiera:'assets/bandiere/regno-unito.svg' }],
  [/^McLaren 720S/i, { sfondo:'assets/macchine/mclaren/mclaren 720s gt3.jpg', scuro:0.15, posizione:'10% center', bandiera:'assets/bandiere/regno-unito.svg' }],
  [/^Ford Mustang/i, { sfondo:'assets/macchine/mustang/sfondo.jpg', scuro:0.05, bandiera:'assets/bandiere/usa.webp' }],
  [/^Porsche 911/i, { sfondo:'assets/macchine/porsche/sfondo.jpg', scuro:0.1, bandiera:'assets/bandiere/germania.svg' }],         
  [/^Porsche 935/i, { sfondo:'assets/macchine/porsche/porsche 935 gt2.webp', scuro:0.05, zoom:180, posizione:'5% center',bandiera:'assets/bandiere/germania.svg' }],     // foto chiara e piccola (710×400): velo alto
  [/^Porsche 991/i, { sfondo:'assets/macchine/porsche/porsche 991 gt2.jpg', scuro:0, posizione:'20% center',bandiera:'assets/bandiere/germania.svg' }],
  [/^Nissan/i, { sfondo:'assets/macchine/nissan/sfondo.jpg', scuro:0.25, posizione:'27% 80%',bandiera:'assets/bandiere/giappone.svg' }],                 // foto molto chiara: velo alto
  [/^Mercedes-AMG GT3/i, { sfondo:'assets/macchine/mercedes/mercedes gt3.jpg', scuro:0.1, zoom:150, posizione:'62% 70%', bandiera:'assets/bandiere/germania.svg' }],
  [/^Mercedes-AMG GT2/i, { sfondo:'assets/macchine/mercedes/mercedes gt2.jpg', scuro:0.15, zoom:165, posizione:'25% center', bandiera:'assets/bandiere/germania.svg' }]
];

// Simbolo del motore (colore = quello del testo) al posto della scritta "aspirazione" nella scheda dell'auto.
const ICONA_MOTORE = '<svg viewBox="0 0 32 24" width="22" height="20" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<path d="M8 9h4V7h7v2h5l2 2v7H11l-3-3z"/><path d="M13 4.5h5M8 12H5v4h3M3.5 11v6M26 12.5h2.5M30 11.5v4"/></svg>';

// Pillola della tendina di pista/auto (.cambia-label, accanto alla <select>): con la scheda sotto dice "Cambia" ed è stretta; senza scheda è larga
// quanto il campo e mostra "Scegli la pista/l'auto" oppure il nome scelto. Al passaggio tra i due stati la larghezza si anima (Web Animations).
// Ritorna true se si passa dalla scelta generica a una scheda (con animazione possibile): serve a aprirla dalla pillola (apriSchedaDaPillola).
function aggiornaPillola(sel, inScheda){
  const lab = sel.nextElementSibling;
  if(!lab || !lab.classList.contains('cambia-label')) return false;
  const txt = lab.querySelector('.cambia-testo');
  const opt = sel.selectedOptions && sel.selectedOptions[0];
  const vuoto = sel.id === 'pista-select' ? 'Scegli la pista' : "Scegli l'auto";
  const cambia = sel.classList.contains('in-scheda') !== inScheda;
  const forma = () => { const c = getComputedStyle(lab); return { width:c.width, height:c.height, marginTop:c.marginTop, marginBottom:c.marginBottom, borderRadius:c.borderTopLeftRadius }; };
  const prima = cambia && lab.dataset.pronto ? forma() : null;
  sel.classList.toggle('in-scheda', inScheda);
  txt.textContent = inScheda ? 'Cambia' : (sel.value && opt ? opt.textContent : vuoto);
  lab.dataset.pronto = '1';
  if(!prima || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  lab.animate([prima, forma()], { duration:DURATA_MORPH * SLOW, easing:'cubic-bezier(.45,0,.2,1)' });   // larghezza, altezza, margini e raggio insieme
  return cambia && inScheda;
}

// Scelta 2 (morph): la scheda si apre dal campo, cioè dalla pillola larga che si restringe: clip-path dalla fascia alta (altezza del campo, 40px)
// a tutta la scheda. Per tornare alla scelta 3 (solo la pillola che si restringe) mettere MORPH_SCHEDA = false.
const MORPH_SCHEDA = true;
const DURATA_MORPH = 700;   // ms, prima di SLOW: pillola e scheda hanno la stessa durata
function apriSchedaDaPillola(box){
  const card = box.querySelector('.pista-card');
  if(!MORPH_SCHEDA || !card || !card.animate) return;
  card.dataset.morph = '1';   // revealInfo non le dà la comparsa (rvIn): resterebbe invisibile mentre si apre
  card.animate([
    { clipPath:'inset(0 0 calc(100% - 40px) 0 round 12px)' },
    { clipPath:'inset(0 0 0 0 round 20px)' }
  ], { duration:DURATA_MORPH * SLOW, easing:'cubic-bezier(.45,0,.2,1)' });
}

// Posizione del motore. La pillola "aspirazione" (simbolo del motore + testo) si clicca: si apre una pillola più grande con la sagoma dell'auto
// (assets/maschere/sagoma-auto.png, muso a sinistra) e il simbolo del motore vola dalla pillola piccola fino alla zona in cui sta il motore.
// Centro del simbolo sulla sagoma, in frazione di larghezza e altezza (stime a occhio: si regolano qui).
const POSIZIONE_MOTORE = { anteriore:[0.2, 0.55], centrale:[0.69, 0.5], posteriore:[0.88, 0.5] };
const SCALA_MOTORE_SAGOMA = 1.3;   // il simbolo del motore si ingrandisce di questo fattore quando arriva sulla sagoma (e torna a 1 nella pillola piccola)
const SVG_FRECCIA_MOTORE = '<svg class="pc-freccia" viewBox="0 0 12 8" width="10" height="7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5 6 6l4.5-4.5"/></svg>';
function htmlPannelloMotore(layout, etichetta){
  const p = POSIZIONE_MOTORE[layout] || POSIZIONE_MOTORE.anteriore;
  return '<div class="pc-motore-pan" aria-hidden="true"><div class="pc-motore-pan-in"><div class="pc-motore-box">'
    + '<div class="pc-motore-car"><span class="pc-sagoma"></span><span class="pc-motore-target" style="left:' + (p[0] * 100) + '%; top:' + (p[1] * 100) + '%"></span></div>'
    + '<span class="pc-motore-txt">' + escapeHtml(etichetta) + '</span></div></div></div>'
    + '<span class="pc-motore-vola" aria-hidden="true">' + ICONA_MOTORE + '</span>';
}
// Collega il clic della pillola del motore (dopo aver messo l'HTML della scheda nel DOM). Il simbolo "vola" è un clone sopra la scheda (non sta
// dentro il pannello, che ha overflow nascosto): parte dalla posizione del simbolo nella pillola piccola e arriva sul punto della sagoma (e al contrario).
function initPannelloMotore(box){
  const wrap = box.querySelector('.pc-attr-wrap');
  if(!wrap) return;
  const btn = wrap.querySelector('.pc-motore-btn'), pan = wrap.querySelector('.pc-motore-pan');
  const vola = wrap.querySelector('.pc-motore-vola'), target = wrap.querySelector('.pc-motore-target');
  const ico = btn && btn.querySelector('.pc-ico-motore');
  if(!btn || !pan || !vola || !ico || !target) return;
  let anim = null;
  vola.style.transform = 'scale(' + SCALA_MOTORE_SAGOMA + ')';   // posizione di riposo: sulla sagoma, ingrandito
  const centro = el => { const r = el.getBoundingClientRect(); return { x:r.left + r.width / 2, y:r.top + r.height / 2 }; };
  const alterna = () => {
    const apri = !btn.classList.contains('aperto');
    btn.classList.toggle('aperto', apri); pan.classList.toggle('aperto', apri);
    btn.setAttribute('aria-expanded', apri ? 'true' : 'false'); pan.setAttribute('aria-hidden', apri ? 'false' : 'true');
    if(anim){ anim.cancel(); anim = null; }
    const w = wrap.getBoundingClientRect(), t = centro(target), p = centro(ico);
    vola.style.left = (t.x - w.left - 11) + 'px'; vola.style.top = (t.y - w.top - 10) + 'px';
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches || !vola.animate){
      vola.classList.toggle('visibile', apri); ico.classList.toggle('volato', apri); return;
    }
    vola.classList.add('visibile'); ico.classList.add('volato');
    const da = 'translate(' + (p.x - t.x) + 'px,' + (p.y - t.y) + 'px) scale(1)', a = 'translate(0px,0px) scale(' + SCALA_MOTORE_SAGOMA + ')';
    anim = vola.animate(apri ? [{ transform:da }, { transform:a }] : [{ transform:a }, { transform:da }],
      { duration:(apri ? 800 : 600) * SLOW, easing:'cubic-bezier(.45,0,.2,1)' });
    anim.onfinish = () => { if(!btn.classList.contains('aperto')){ vola.classList.remove('visibile'); ico.classList.remove('volato'); } };
  };
  btn.addEventListener('click', alterna);
  btn.addEventListener('keydown', e=>{ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); alterna(); } });
}

function htmlSchedaAuto(autoInfo, cfg){
  const url = f => escapeHtml(encodeURI(f));
  const layoutLabel = { anteriore:'motore anteriore', centrale:'motore centrale', posteriore:'motore posteriore' }[autoInfo.layout] || autoInfo.layout;
  const voceLogo = LOGHI_MARCHE.find(([re])=> re.test(autoInfo.nome));
  const parolaMax = Math.max(...autoInfo.nome.split(/[\s-]+/).map(w => w.length));
  let h = '<div class="pista-card auto-card" style="--pista-sfondo:url(\'' + url(cfg.sfondo) + '\'); --n:' + parolaMax + '; --scuro:' + (cfg.scuro || 0) + (cfg.zoom ? '; --pista-zoom:' + Number(cfg.zoom) + '%' : '') + (cfg.posizione ? '; --pista-pos:' + escapeHtml(cfg.posizione) : '') + '">';
  h += '<div class="pc-bandiera pc-el" style="background:' + escapeHtml(cssBandiera(cfg.bandiera)).replace(/&#39;/g, "'") + '"></div>';
  if(voceLogo){
    const scala = (voceLogo[2] && voceLogo[2].scala) || 1;
    h += '<div class="pc-logo pc-el" style="--logo-marca:url(\'assets/' + escapeHtml(encodeURI(voceLogo[1])) + '\'); --logo-scala:' + scala + '"></div>';
  }
  h += '<h4 class="pc-titolo pc-el">' + escapeHtml(autoInfo.nome) + '</h4>';
  // categoria e motore (aspirazione): la seconda si clicca e mostra dove sta il motore (htmlPannelloMotore)
  const etichettaMotore = autoInfo.aspirazione || layoutLabel;
  const testoMotore = layoutLabel.charAt(0).toUpperCase() + layoutLabel.slice(1);
  h += '<div class="pc-attr-wrap"><ul class="pc-attributi">';
  if(autoInfo.categoria) h += '<li class="pc-el"><span class="pc-k">categoria</span> : <span class="pc-v">' + escapeHtml(autoInfo.categoria) + '</span></li>';
  h += '<li class="pc-el pc-con-icona pc-motore-btn" role="button" tabindex="0" aria-expanded="false" title="Mostra dove sta il motore"><span class="pc-k pc-k-icona pc-ico-motore" aria-hidden="true">' + ICONA_MOTORE + '</span><span class="pc-v">' + escapeHtml(etichettaMotore) + '</span>' + SVG_FRECCIA_MOTORE + '</li>';
  h += '</ul>' + htmlPannelloMotore(autoInfo.layout, testoMotore) + '</div>';
  h += '<p class="pc-testo pc-nota pc-el">' + escapeHtml(autoInfo.nota) + '</p>';
  return h + '</div>';
}

function renderCarInfo(){
  const box = document.getElementById('car-info');
  const autoInfo = getAutoInfo(state.auto);
  const sel = document.getElementById('auto-select');
  if(!autoInfo || !autoInfo.nome){ box.classList.remove('visible', 'con-logo', 'pista-foto'); delete box.dataset.logo; box.innerHTML=''; aggiornaPillola(sel, false); return; }
  const vista = INTERFACCE_AUTO.find(([re])=> re.test(autoInfo.nome));
  const apri = aggiornaPillola(sel, !!vista);
  if(vista){
    box.classList.remove('con-logo'); delete box.dataset.logo;
    box.classList.add('pista-foto', 'visible');
    box.innerHTML = htmlSchedaAuto(autoInfo, vista[1]);
    initPannelloMotore(box);
    if(apri) apriSchedaDaPillola(box);
    return;
  }
  box.classList.remove('pista-foto');
  const layoutLabel = { anteriore:'Motore anteriore', centrale:'Motore centrale', posteriore:'Motore posteriore' }[autoInfo.layout] || autoInfo.layout;
  let html = '<div class="info-box-tags"><span class="chip">'+escapeHtml(layoutLabel)+'</span><span class="chip">'+escapeHtml(autoInfo.aspirazione)+'</span></div>';
  html += '<div class="info-note">'+escapeHtml(autoInfo.nota)+'</div>';
  box.innerHTML = html;
  box.classList.add('visible');
  mostraLogoMarca(box, autoInfo.nome);
}

// Piste con una vista personalizzata: al posto di descrizione, attributi e "Per questa pista" compare una scheda
// con foto di sfondo, bandiera, tracciato e testi (tutti i valori arrivano dai dati della pista).
// Opzioni di ogni voce: sfondo, tracciato, bandiera, scuro (velo), posizione (foto), pallino (true = il tracciato.svg contiene un pallino animato che gira nel senso di marcia:
// a ogni scheda il file viene chiesto con ?giro=<ora>, così il browser non riusa l'immagine in cache e l'animazione riparte da capo).
const INTERFACCE_PISTA = {
  'Monza': {
    sfondo: 'assets/piste/monza/sfondo.jpg',          // scuro: velo extra sulla foto (0-0.5) per foto chiare, così il testo bianco si legge; se manca vale 0
    tracciato: 'assets/piste/monza/tracciato.svg',
    pallino: true,
    bandiera: ['#009246', '#ffffff', '#ce2b37']      // tre colori in strisce verticali (da sinistra a destra), oppure il percorso di un file in assets/bandiere/
  },
  'Spa-Francorchamps': {
    sfondo: 'assets/piste/spa-francorchamps/sfondo.jpg',
    scuro: 0.08,
    tracciato: 'assets/piste/spa-francorchamps/tracciato.svg',
    pallino: true,
    bandiera: ['#000000', '#fdda25', '#ef3340']      // Belgio
  },
  'Barcelona-Catalunya': {
    sfondo: 'assets/piste/barcelona-catalunya/sfondo.jpg',
    scuro: 0.2,
    tracciato: 'assets/piste/barcelona-catalunya/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/spagna.png'                
  },
  'Silverstone': {
    sfondo: 'assets/piste/silverstone/sfondo.jpg',        
    scuro: 0.22,
    tracciato: 'assets/piste/silverstone/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/regno-unito.svg'              // contiene la Union Jack
  },
  'Brands Hatch': {
    sfondo: 'assets/piste/brands-hatch/sfondo.jpg',
    scuro: 0.22,
    posizione: '38% center',                                // la torre sta a sinistra della foto
    tracciato: 'assets/piste/brands-hatch/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/regno-unito.svg'
  },
  'Donington Park': {
    sfondo: 'assets/piste/donington-park/sfondo.jpg',
    scuro: 0.2,
    tracciato: 'assets/piste/donington-park/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/regno-unito.svg'
  },
  'Hungaroring': {
    sfondo: 'assets/piste/hungaroring/sfondo.jpg',
    scuro: 0.1,
    tracciato: 'assets/piste/hungaroring/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/ungheria.svg'
  },
  'Circuit of the Americas': {
    sfondo: 'assets/piste/circuit-of-the-americas/sfondo.jpg',
    scuro: 0.1,
    tracciato: 'assets/piste/circuit-of-the-americas/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/usa.webp'
  },
  'Imola': {
    sfondo: 'assets/piste/imola/sfondo.jpg',
    scuro: 0.2,
    tracciato: 'assets/piste/imola/tracciato.svg',
    pallino: true,
    bandiera: ['#009246', '#ffffff', '#ce2b37']
  },
  'Kyalami': {
    sfondo: 'assets/piste/kyalami/sfondo.jpg',
    scuro: 0.1,
    tracciato: 'assets/piste/kyalami/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/sudafrica.svg'
  },
  'Laguna Seca': {
    sfondo: 'assets/piste/laguna-seca/sfondo.jpg',
    scuro: 0.25,
    tracciato: 'assets/piste/laguna-seca/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/usa.webp'
  },
  'Indianapolis (road course)': {
    sfondo: 'assets/piste/indianapolis-road-course/sfondo.jpg',
    scuro: 0.2,
    tracciato: 'assets/piste/indianapolis-road-course/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/usa.webp'
  },
  'Misano': {
    sfondo: 'assets/piste/misano/sfondo.jpg',
    scuro: 0.15,
    tracciato: 'assets/piste/misano/tracciato.svg',
    pallino: true,
    bandiera: ['#009246', '#ffffff', '#ce2b37']
  },
  'Mount Panorama': {
    sfondo: 'assets/piste/mount-panorama/sfondo.jpg',
    scuro: 0.15,
    tracciato: 'assets/piste/mount-panorama/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/australia.webp'
  },
  'Nürburgring 24h': {
    sfondo: 'assets/piste/nurburgring-24h/sfondo.jpg',
    tracciato: 'assets/piste/nurburgring-24h/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/germania.svg'
  },
  'Nürburgring GP': {
    sfondo: 'assets/piste/nurburgring-gp/sfondo.jpg',
    scuro: 0.15,
    tracciato: 'assets/piste/nurburgring-gp/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/germania.svg'
  },
  'Paul Ricard': {
    sfondo: 'assets/piste/paul-ricard/sfondo.jpg',
    scuro: 0.1,
    tracciato: 'assets/piste/paul-ricard/tracciato.svg',
    pallino: true,                                     // il tracciato contiene un pallino animato: ?giro=<ora> a ogni scheda fa ripartire l'animazione (altrimenti il browser riusa l'immagine in cache e non riparte)
    bandiera: 'assets/bandiere/francia.webp'
  },
  'Red Bull Ring': {
    sfondo: 'assets/piste/red-bull-ring/sfondo.jpg',    // foto verticale ritagliata in 3:2 attorno al toro
    posizione: 'right center',                         // posizione della foto nella scheda (default: center)
    tracciato: 'assets/piste/red-bull-ring/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/austria.webp'
  },
  'Oulton Park': {
    sfondo: 'assets/piste/oulton-park/sfondo.jpg',
    scuro: 0.2,
    tracciato: 'assets/piste/oulton-park/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/regno-unito.svg'
  },
  'Snetterton': {
    sfondo: 'assets/piste/snetterton/sfondo.jpg',
    scuro: 0.15,
    tracciato: 'assets/piste/snetterton/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/regno-unito.svg'
  },
  'Suzuka': {
    sfondo: 'assets/piste/suzuka/sfondo.jpg',
    scuro: 0.1,
    tracciato: 'assets/piste/suzuka/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/giappone.svg'
  },
  'Valencia': {
    sfondo: 'assets/piste/valencia/sfondo.jpg',
    scuro: 0.15,
    tracciato: 'assets/piste/valencia/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/spagna.png'
  },
  'Watkins Glen': {
    sfondo: 'assets/piste/watkins-glen/sfondo.jpg',
    posizione: 'left center',                          // tiene in vista la rete a sinistra
    scuro: 0.12,
    tracciato: 'assets/piste/watkins-glen/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/usa.webp'
  },
  'Zandvoort': {
    sfondo: 'assets/piste/zandvoort/sfondo.jpg',
    scuro: 0.1,
    tracciato: 'assets/piste/zandvoort/tracciato.svg',
    pallino: true,
    bandiera: 'assets/bandiere/olanda.svg'
  },
  'Zolder': {
    sfondo: 'assets/piste/zolder/sfondo.jpg',
    scuro: 0.1,
    tracciato: 'assets/piste/zolder/tracciato.svg',
    pallino: true,
    bandiera: ['#000000', '#fdda25', '#ef3340']      // Belgio
  }
};

// Sfondo CSS di una bandiera: array di 3 colori (strisce verticali) oppure percorso di un file immagine
function cssBandiera(b){
  if(Array.isArray(b)){
    const [c1, c2, c3] = b;
    return 'linear-gradient(90deg,' + c1 + ' 0 33.34%,' + c2 + ' 33.34% 66.67%,' + c3 + ' 66.67%)';
  }
  return 'url(\'' + encodeURI(b) + '\') center/cover';    // bandiere non a strisce verticali: file immagine
}

// Livello di carico aerodinamico (1-5): cinque barrette orizzontali, riempite fino al livello. Se l'auto ha un minimo effettivo
// (dati: aero_minimo_effettivo, oggi la Mercedes-AMG GT3 EVO, che vive di ala carica) le barrette fino a quel minimo oltre il livello
// della pista sono verdi e animate (boost dovuto all'auto).
// Livello d'ala mostrato nella scheda pista: per le GT4 è `aero_livello_gt4` (0-5, ala più scarica delle GT3), per le altre `aero_livello`.
// Serve solo alla scheda (barrette): le regole sulle priorità continuano a leggere `aero_livello`.
function livelloAeroMostrato(pista){
  if(!pista) return null;
  if(state.categoria === 'GT4' && pista.aero_livello_gt4 != null) return pista.aero_livello_gt4;
  return pista.aero_livello || null;
}
function getBoostAero(pista){
  const ai = getAutoInfo(state.auto);
  const e = ai && ai.nome ? DATA.auto.note_specifiche.find(x => x.auto === ai.nome) : null;
  // `aero_minimo_per_pista` = eccezioni per pista (es. { Monza: 3 }) al minimo generale
  const min = e && ((e.aero_minimo_per_pista && pista && e.aero_minimo_per_pista[pista.nome]) || e.aero_minimo_effettivo);
  return min && pista && pista.aero_livello && min > pista.aero_livello ? { fino:Math.min(5, min), nota:e.aero_minimo_nota || '' } : null;
}
function htmlBarreAero(livello, boost){
  const gt4 = state.categoria === 'GT4';
  const n = Math.max(0, Math.min(5, Math.round(livello)));
  const fino = boost ? boost.fino : n;
  const titolo = boost ? 'Ala posteriore indicativa: ' + n + ' su 5, ' + fino + ' su 5 con quest\'auto. ' + boost.nota
    : (gt4 ? 'Ala posteriore indicativa per le GT4: ' + n + ' su 5 (0 = quasi tutta scarica; le GT4 si tengono più scariche delle GT3)' : 'Ala posteriore indicativa: ' + n + ' su 5 (1 = molto scarica, 5 = al massimo)');
  let b = '<span class="pc-barre" data-sig="' + n + '-' + fino + '" role="img" aria-label="' + (boost ? n + ' su 5, ' + fino + ' con il boost dell\'auto' : n + ' su 5') + '" title="' + escapeHtml(titolo) + '">';
  for(let i = 1; i <= 5; i++){
    if(i <= n) b += '<i class="on" style="--b:' + i + '"></i>';
    else if(i <= fino) b += '<i class="on boost" style="--b:' + i + '"></i>';
    else b += '<i></i>';
  }
  return b + '</span>';
}
// ridisegna solo le barrette quando cambiano auto o pista (senza rifare la scheda, che farebbe ripartire le altre animazioni)
function aggiornaBarreAero(){
  const span = document.querySelector('#pista-info .pc-barre');
  const pista = state.pista ? DATA.piste.find(p => p.nome === state.pista) : null;
  const livello = livelloAeroMostrato(pista);
  if(!span || !pista || livello == null) return;
  const boost = state.categoria === 'GT4' ? null : getBoostAero(pista);
  const sig = Math.round(livello) + '-' + (boost ? boost.fino : Math.round(livello));
  if(span.dataset.sig === sig) return;
  span.outerHTML = htmlBarreAero(livello, boost);
}

function htmlSchedaPista(pista, cfg){
  const url = f => escapeHtml(encodeURI(f));
  const aeroValore = getProfiloAero(pista);
  const curveValore = { veloci:'veloci', lente_medie:'lente/medie', miste:'miste' }[pista.mix_curve_dominante] || pista.mix_curve_dominante;
  const attributi = [['aero', aeroValore], ['curve', curveValore]];
  if(livelloAeroMostrato(pista) != null) attributi[0] = ['aero', htmlBarreAero(livelloAeroMostrato(pista), state.categoria === 'GT4' ? null : getBoostAero(pista)), true];    // true = valore già in HTML (barrette)
  if(pista.curve_sinistra !== undefined && pista.curve_destra !== undefined) attributi.splice(2, 0, ['sinistra/destra', pista.curve_sinistra + ' / ' + pista.curve_destra]);
  if(pista.superficie === 'cordoli_aggressivi') attributi.push(['cordoli', 'aggressivi']);
  else attributi.push(['superficie', { liscia:'liscia', media:'media' }[pista.superficie] || pista.superficie]);
  if(pista.usura_gomme === 'elevata') attributi.push(['usura gomme', 'elevata']);
  const sfondoBandiera = cssBandiera(cfg.bandiera);
  // il titolo sta su una riga a tutta larghezza e i caratteri si adattano alla parola più lunga (--n)
  const parolaMax = Math.max(...pista.nome.split(/[\s-]+/).map(w => w.length));
  let h = '<div class="pista-card" style="--pista-sfondo:url(\'' + url(cfg.sfondo) + '\'); --n:' + parolaMax + '; --scuro:' + (cfg.scuro || 0) + (cfg.posizione ? '; --pista-pos:' + cfg.posizione : '') + '">';
  h += '<div class="pc-bandiera pc-el" style="background:' + escapeHtml(sfondoBandiera).replace(/&#39;/g, "'") + '"></div>';
  h += '<img class="pc-tracciato pc-el" src="' + url(cfg.pallino ? cfg.tracciato + '?giro=' + Date.now() : cfg.tracciato) + '" alt="Tracciato di ' + escapeHtml(pista.nome) + '">';
  h += '<h4 class="pc-titolo pc-el">' + escapeHtml(pista.nome) + '</h4>';
  h += '<ul class="pc-attributi">' + attributi.map(([k, v, html]) =>
         '<li class="pc-el"><span class="pc-k">' + escapeHtml(k) + '</span> : <span class="pc-v">' + (html ? v : escapeHtml(v)) + '</span></li>').join('') + '</ul>';
  h += '<p class="pc-testo pc-nota pc-el">' + escapeHtml(pista.note) + '</p>';
  // riquadro "Per questa pista": il chip è l'intestazione (verdetto), sotto la frase di dettaglio
  const hint = htmlHintPistaInterno(pista);
  h += '<div class="pc-hint pc-el" data-cat="' + escapeHtml(state.categoria) + '"' + (hint ? '' : ' style="display:none"') + '>' + hint + '</div>';
  return h + '</div>';
}

function renderPistaInfo(){
  const box = document.getElementById('pista-info');
  const pista = state.pista ? DATA.piste.find(p=>p.nome===state.pista) : null;
  const sel = document.getElementById('pista-select');
  if(!pista){ box.classList.remove('visible', 'pista-foto'); box.innerHTML=''; aggiornaPillola(sel, false); return; }
  const apri = aggiornaPillola(sel, !!INTERFACCE_PISTA[pista.nome]);
  if(INTERFACCE_PISTA[pista.nome]){
    box.classList.add('pista-foto');
    box.innerHTML = htmlSchedaPista(pista, INTERFACCE_PISTA[pista.nome]);
    box.classList.add('visible');
    if(apri) apriSchedaDaPillola(box);
    return;
  }
  box.classList.remove('pista-foto');
  const aeroLabel = { basso:'Aero: basso', medio:'Aero: medio', alto:'Aero: alto' }[getProfiloAero(pista)];
  const superficieLabel = { liscia:'Superficie liscia', media:'Superficie media', cordoli_aggressivi:'Cordoli aggressivi' }[pista.superficie] || pista.superficie;
  const mixLabel = { veloci:'Curve veloci', lente_medie:'Curve lente/medie', miste:'Curve miste' }[pista.mix_curve_dominante] || pista.mix_curve_dominante;
  const usuraLabel = pista.usura_gomme==='elevata' ? 'Usura gomme elevata' : null;
  let html = '<div class="info-box-tags"><span class="chip">'+escapeHtml(aeroLabel)+'</span><span class="chip">'+escapeHtml(superficieLabel)+'</span><span class="chip">'+escapeHtml(mixLabel)+'</span>';
  if(usuraLabel) html += '<span class="chip">'+escapeHtml(usuraLabel)+'</span>';
  html += '</div>';
  html += '<div class="info-note">'+escapeHtml(pista.note)+'</div>';
  box.innerHTML = html;
  box.classList.add('visible');
}

// Superficie usata dalle regole di assetto: le GT4 non seguono la logica «cordoli aggressivi = più morbido / pista liscia = più rigido»
// (partono già alte e il loro assetto efficace è estremo), quindi per loro vale sempre «media». La scheda continua a mostrare quella vera.
function superficieEffettiva(pista){
  return state.categoria === 'GT4' ? 'media' : pista.superficie;
}
function getPistaSetupBase(pista){
  if(superficieEffettiva(pista)==='cordoli_aggressivi'){
    return { altezza:'più alta del solito', molle:'più morbide', arb:'più morbide' };
  }
  if(superficieEffettiva(pista)==='liscia'){
    return { altezza:'più bassa del solito', molle:'medio rigide', arb:'più rigide' };
  }
  return { altezza:'nella media', molle:'nella media', arb:'nella media' };
}

// Contenuto del riquadro "Per questa pista" della scheda (vuoto se non c'è niente da dire: GT4 su una pista senza note di curve o usura)
function htmlHintPistaInterno(pista){
  const voci = vociSuggerimentoPista(pista);
  const pillole = state.categoria !== 'GT4' && pista.consigli_base && pista.consigli_base.length;
  if(!voci.length && !pillole) return '';
  let h = '<div class="pc-hint-titolo pc-el">Per questa pista</div>';
  if(pillole){
    h += '<div class="pc-verdetti">' + pista.consigli_base.map(c =>
           '<span class="pc-tag pc-el">Consigliato: ' + escapeHtml(c.parametro) + ' ' + escapeHtml(c.valore) + '</span>').join('') + '</div>';
  }
  return h + htmlElencoPista(pista, 'pc-hint-testo pc-hint-lista pc-el');
}
// al cambio di categoria il riquadro cambia (GT4: senza altezza/molle/ARB) senza rifare la scheda
function aggiornaHintPista(){
  const box = document.querySelector('#pista-info .pc-hint');
  const pista = state.pista ? DATA.piste.find(p => p.nome === state.pista) : null;
  if(!box || !pista || box.dataset.cat === state.categoria) return;
  const hint = htmlHintPistaInterno(pista);
  box.innerHTML = hint;
  box.style.display = hint ? '' : 'none';
  box.dataset.cat = state.categoria;
}

// Parte "direzione delle curve + usura gomme" del suggerimento per la pista
// Voci dell'elenco "Per questa pista": punto di partenza di altezza/molle/ARB, prevalenza di curve (non se equilibrate: lo dice già la
// pillola sinistra/destra) e effetto sull'usura delle gomme
function vociSuggerimentoPista(pista){
  const base = getPistaSetupBase(pista);
  const rigiditaTxt = (base.molle===base.arb) ? ('molle/ARB ' + base.molle) : ('molle ' + base.molle + ', ARB ' + base.arb);
  const voci = state.categoria === 'GT4' ? [] : ['Altezza da terra ' + base.altezza, rigiditaTxt + ' come punto di partenza'];   // GT4: niente suggerimento su altezza, molle e ARB
  const direzioneLabel = {
    prevalenza_destra: 'Prevalenza di curve a destra',
    prevalenza_sinistra: 'Prevalenza di curve a sinistra'
  }[pista.curve_direzione];
  if(direzioneLabel) voci.push(direzioneLabel);
  if(pista.usura_gomme==='elevata'){
    if(pista.curve_direzione==='prevalenza_destra') voci.push('Le gomme sinistre scaldano prima; le destre faticano di più a entrare in temperatura');
    else if(pista.curve_direzione==='prevalenza_sinistra') voci.push('Le gomme destre scaldano prima; le sinistre faticano di più a entrare in temperatura');
  }
  return voci;
}
function htmlElencoPista(pista, cls){
  return '<ul class="' + cls + '">' + vociSuggerimentoPista(pista).map(v => '<li>' + escapeHtml(v) + '</li>').join('') + '</ul>';
}

function renderPistaHint(){
  const box = document.getElementById('pista-hint');
  const pista = state.pista ? DATA.piste.find(p=>p.nome===state.pista) : null;
  if(!pista || INTERFACCE_PISTA[pista.nome]){ box.classList.remove('visible'); box.innerHTML=''; return; }  // con la vista personalizzata il suggerimento sta nella scheda
  box.innerHTML = vociSuggerimentoPista(pista).length ? '<div class="hint-text"><b>Per questa pista:</b>' + htmlElencoPista(pista, 'hint-lista') + '</div>' : '';
  if(state.categoria !== 'GT4' && pista.consigli_base && pista.consigli_base.length){
    const badge = pista.consigli_base.map(c=>
      '<span class="chip chip-consigliato">Consigliato: '+escapeHtml(c.parametro)+' '+escapeHtml(c.valore)+'</span>'
    ).join('');
    box.innerHTML += '<div class="context-chips" style="margin:8px 0 0;">'+badge+'</div>';
  }
  box.classList.add('visible');
}

function getAutoInfo(value){
  if(!value) return null;
  if(value.indexOf('__layout_')===0){
    const layout = value.replace('__layout_','').replace(/__$/,'');
    return { layout, nome:null };
  }
  const entry = DATA.auto.note_specifiche.find(a=>a.auto===value);
  if(entry) return { layout:entry.layout, nome:entry.auto, nota:entry.nota, aspirazione:entry.aspirazione, categoria:entry.categoria };
  return null;
}

function isNaturalTendency(fase, sintomo, layout){
  if(layout==='anteriore'){
    return (sintomo==='sottosterzo') || (fase==='uscita' && sintomo==='sovrasterzo');
  }
  if(layout==='posteriore'){
    return (fase==='ingresso' && sintomo==='sovrasterzo') || (fase==='uscita' && sintomo==='sottosterzo');
  }
  return false;
}

// Carico aerodinamico indicato per la pista (= a quanto tenere l'ala), da aero_livello (1-5): 1-2 basso, 3 medio, 4-5 alto
function getProfiloAero(pista){
  const n = pista && pista.aero_livello;
  if(!n) return 'medio';
  return n <= 2 ? 'basso' : (n >= 4 ? 'alto' : 'medio');
}

function getParametriNonDisponibili(){
  const result = new Set();
  const catDefaults = DATA.auto.non_disponibili_categoria && DATA.auto.non_disponibili_categoria[state.categoria];
  if(catDefaults) catDefaults.forEach(p=>result.add(p));
  const autoInfo = getAutoInfo(state.auto);
  if(autoInfo && autoInfo.nome){
    const entry = DATA.auto.note_specifiche.find(a=>a.auto===autoInfo.nome);
    if(entry && entry.parametri_non_disponibili) entry.parametri_non_disponibili.forEach(p=>result.add(p));
  }
  return result;
}

function getBaseAzioni(){
  const def = PROBLEMI.find(p=>p.id===state.problema);
  if(!def) return { azioni:[], sintomo:null };
  const nonDisponibili = getParametriNonDisponibili();
  const filtra = list => nonDisponibili.size ? list.filter(a=> !nonDisponibili.has(a.parametro)) : list;
  if(def.sottocasi){
    if(!state.sottocaso) return { azioni:[], sintomo:null };
    const caso = DATA.sottocasi[def.sottocasi][state.sottocaso];
    if(caso.redirect) return { azioni:[], sintomo:null, redirect: caso.redirect };
    return { azioni: filtra(caso.azioni), sintomo:null, prioritaParametri: caso.priorita_parametri || null,
             tecnicaGuida: caso.tecnica_guida || null, spiegazione: caso.spiegazione || null };
  }
  if(def.curveLente){
    const cl = DATA.curve_lente[def.curveLente];
    return { azioni: filtra(cl.azioni), sintomo:null, prioritaParametri: cl.priorita_parametri || null };
  }
  const faseObj = DATA.fasi_curva.find(f=>f.fase===state.fase);
  if(!faseObj) return { azioni:[], sintomo:def.sintomo };
  const probObj = faseObj.problemi.find(p=>p.sintomo===def.sintomo);
  if(!probObj) return { azioni:[], sintomo: def.sintomo, prioritaParametri: null };
  let elenco = probObj.azioni;
  const extra = probObj.azioni_extra_velocita && probObj.azioni_extra_velocita[state.velocita_curva];
  if(extra) elenco = elenco.concat(extra);
  return { azioni: filtra(elenco), sintomo: def.sintomo, prioritaParametri: probObj.priorita_parametri || null };
}

function getMeccanicoSubPriority(parametro){
  // dentro al bilanciamento meccanico, sospensione (molle/corsa/bump stop) e ARB sono le leve
  // di base (steady-state), i cambiamenti più percepibili; gli ammortizzatori (bump/rebound)
  // agiscono più sul transitorio e sono notoriamente più difficili da sentire: a parità di
  // punteggio, vanno mostrati dopo. Il rake resta neutro, non è oggetto di questa richiesta.
  if(/^(arb|molle|bump_stop)/.test(parametro)) return -0.05; // bump_stop copre durezza e range
  if(/^(bump_lento|bump_veloce|rebound)/.test(parametro)) return 0.05;
  return 0;
}

function getLayoutRule(azione, sintomo){
  // regole specifiche per layout motore (dati: auto.layout_motore.<layout>.priorita_azioni):
  // fissano la quantità consigliata di un parametro e, se indicata, la posizione in elenco
  // Una regola può essere legata a fase/sintomo/velocità (`quando`) oppure alla sola direzione dell'azione (`direzione`):
  // quest'ultima vale in qualsiasi problema, anche nei sottocasi, dove non ci sono fase né sintomo.
  const autoInfo = getAutoInfo(state.auto);
  if(!autoInfo) return null;
  const layoutData = DATA.auto.layout_motore[autoInfo.layout];
  if(!layoutData || !layoutData.priorita_azioni) return null;
  return layoutData.priorita_azioni.find(r =>
    r.parametro===azione.parametro &&
    (r.direzione ? r.direzione===azione.direzione
                 : !!sintomo && r.quando.some(q => q.fase===state.fase && q.sintomo===sintomo && (!q.velocita || q.velocita===state.velocita_curva)))
  ) || null;
}

function getScalaVelocita(sintomo){
  if(!sintomo || !state.velocita_curva) return null;
  const perSintomo = DATA.meta.priorita_velocita_curva && DATA.meta.priorita_velocita_curva[sintomo];
  const perFase = perSintomo && perSintomo[state.fase];
  return (perFase && perFase[state.velocita_curva]) || null;
}

function getVelocitaOverride(azione, sintomo){
  const livelli = getScalaVelocita(sintomo);
  if(!livelli) return null;
  for(const g of livelli){
    const m = g.parametri.find(p=>p.parametro===azione.parametro && p.percentuale);
    if(m) return m.percentuale;
  }
  return null;
}

function computeAdjusted(azione, sintomo){
  const pista = state.pista ? DATA.piste.find(p=>p.nome===state.pista) : null;
  const autoInfo = getAutoInfo(state.auto);
  const layoutRule = getLayoutRule(azione, sintomo);
  const velocitaOverride = getVelocitaOverride(azione, sintomo);
  let livelloBase = layoutRule ? layoutRule.percentuale : (velocitaOverride || azione.percentuale_regolazione);
  // dati: quantita_range.base_media: con range abbastanza ampio (>= 8 click) il livello base 'lieve' parte da 'media'
  const bm = DATA.quantita_range && DATA.quantita_range.base_media;
  if(bm && !layoutRule && livelloBase === 'lieve' && bm.parametri.includes(azione.parametro)){
    const r = rangeClickParametro(azione.parametro);
    if(r != null && r >= bm.range_minimo_click) livelloBase = 'media';
  }
  let score = azione.priorita;
  if(azione.regime==='meccanico'){ score += getMeccanicoSubPriority(azione.parametro); }
  let levelShift = 0;
  const notes = [];

  if(state.velocita_curva){
    // la velocità della curva, quando indicata, è più specifica del profilo aerodinamico generale
    // della pista: sostituisce quel calcolo invece di sommarsi, per non generare messaggi contraddittori
    if(state.velocita_curva==='alta' && azione.regime==='aero'){
      score -= 0.4;   // il messaggio "curva veloce" non sta più sulle singole azioni: compare in cima, vicino alla Priorità 1
    }
    if(state.velocita_curva==='bassa'){
      if(azione.regime==='meccanico'){ score -= 0.3; }
      if(azione.regime==='aero'){ score += 0.5; notes.push({text:'curva lenta: leva aerodinamica secondaria qui', tipo:'pista-secondaria'}); }
    }
  } else if(pista){
    if(azione.regime==='aero'){
      if(getProfiloAero(pista)==='alto'){ score -= 0.4; notes.push({text:'pista ad alto carico aerodinamico: leva prioritaria qui', tipo:'pista'}); }
      if(getProfiloAero(pista)==='basso'){ score += 0.6; notes.push({text:'carico aerodinamico basso: leva secondaria su questa pista', tipo:'pista-secondaria'}); }
    }
    if(azione.regime==='meccanico'){
      if(getProfiloAero(pista)==='basso'){ score -= 0.2; }
    }
  }
  if(pista && azione.regime==='meccanico' && superficieEffettiva(pista)==='cordoli_aggressivi' && /bump/.test(azione.parametro)){
    score -= 0.4; notes.push({text:'pista con cordoli aggressivi: sospensione prioritaria', tipo:'pista'});
  }
  if(pista && azione.regime==='meccanico' && /arb/.test(azione.parametro)){
    // la nota compare solo se dice la stessa cosa del consiglio (morbide con "riduci", rigide con "aumenta")
    if(superficieEffettiva(pista)==='cordoli_aggressivi'){
      score -= 0.3;
      if(azione.direzione==='riduci') notes.push({text:'pista con cordoli aggressivi: barre più morbide aiutano la compliance', tipo:'pista'});
    } else if(superficieEffettiva(pista)==='liscia'){
      score -= 0.2;
      if(azione.direzione==='aumenta') notes.push({text:'pista liscia: barre più rigide aiutano la stabilità', tipo:'pista'});
    }
  }
  if(pista && /ride_height/.test(azione.parametro)){
    if(superficieEffettiva(pista)==='cordoli_aggressivi' && azione.direzione==='aumenta'){
      notes.push({text:'pista sconnessa: ride height aumentata', tipo:'pista', sostituibile:true});   // sparisce se compare la nota personalizzata (noteValoriPista)
    } else if(superficieEffettiva(pista)==='liscia' && azione.direzione==='riduci'){
      notes.push({text:'pista piatta: ride height bassa', tipo:'pista'});
    }
  }

  if(autoInfo && sintomo && (sintomo==='sottosterzo' || sintomo==='sovrasterzo')){
    if(isNaturalTendency(state.fase, sintomo, autoInfo.layout)){
      // se c'è una regola specifica per il layout, la quantità è già quella giusta per quel layout
      if(!layoutRule && !velocitaOverride && !azione.quantita_fissa){ levelShift -= 1; }
    }
  }

  const prefStile = PREFERENZE.find(p=>p.id===state.preferenza);
  if(prefStile && prefStile.verso !== 0 && sintomo && (sintomo==='sottosterzo' || sintomo==='sovrasterzo')){
    // sicuro/prudente = auto stabile (più sottosterzo), grintoso/aggressivo = auto che ruota (più sovrasterzo); le posizioni estreme spostano di 2 livelli, le intermedie di 1
    const vuoleSovrasterzo = prefStile.verso > 0, n = Math.abs(prefStile.verso);
    if(sintomo==='sottosterzo'){
      if(vuoleSovrasterzo){ levelShift += n; notes.push({text:'spinge verso la tua preferenza di guida', tipo:'preferenza'}); }
      else { levelShift -= n; notes.push({text:'in linea con la tua preferenza di guida', tipo:'preferenza'}); }
    } else {
      if(vuoleSovrasterzo){ levelShift -= n; notes.push({text:'in linea con la tua preferenza di guida', tipo:'preferenza'}); }
      else { levelShift += n; notes.push({text:'spinge verso la tua preferenza di guida', tipo:'preferenza'}); }
    }
  }

  const baseIdx = LIVELLI.indexOf(livelloBase);
  const rawIdx = baseIdx + levelShift;
  const newIdx = Math.min(2, Math.max(0, rawIdx));
  const facoltativa = rawIdx < 0;

  return {
    score,
    percentuale: LIVELLI[newIdx],
    percentualeOriginale: LIVELLI[baseIdx],
    cambiata: newIdx !== baseIdx,
    facoltativa,
    notes,
    layoutRule
  };
}

function getAvvertenze(sintomo){
  const autoInfo = getAutoInfo(state.auto);
  const result = { evita:{}, verificaPrima:[], enfatizza:{}, facoltativa:{} };
  if(!autoInfo || !autoInfo.nome) return result;
  const entry = DATA.auto.note_specifiche.find(a=>a.auto===autoInfo.nome);
  if(!entry || !entry.avvertenze) return result;
  entry.avvertenze.forEach(av=>{
    const match = av.quando.some(q => {
      if(q.problema && q.problema !== state.problema) return false;
      if(q.fase && q.fase !== state.fase) return false;
      if(q.sintomo && q.sintomo !== sintomo) return false;
      if(q.velocita && q.velocita !== state.velocita_curva) return false;
      return !!(q.problema || q.fase || q.sintomo || q.velocita);
    });
    if(!match) return;
    if(av.tipo==='evita'){
      av.parametri.forEach(p=> result.evita[p] = av.testo);
    } else if(av.tipo==='verifica_prima'){
      result.verificaPrima.push(av.testo);
    } else if(av.tipo==='enfatizza'){
      av.parametri.forEach(p=> result.enfatizza[p] = av.testo);
    } else if(av.tipo==='facoltativa'){
      av.parametri.forEach(p=> result.facoltativa[p] = { percentuale: av.percentuale, testo: av.testo });
    }
  });
  return result;
}

let TIER_INFO = null;

function iconaPriorita(livello){
  return '<span class="prio prio-'+livello+'" role="img" aria-label="Priorità '+livello+'" title="Priorità '+livello+'">' +
         '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 2.5 23 21.5H1Z M11 9h2v6h-2Z M11 16.5h2v2h-2Z"/></svg></span>';
}

// Pista a basso/alto carico (dati: regola_aero_pista): l'azione sull'ala che aggiunge carico scende di livello sulle piste
// a basso carico, quella che ne toglie scende sulle piste ad alto carico. Un'azione già in priorità 4 resta lì.
function applicaRegolaAeroPista(a){
  const r = DATA.regola_aero_pista;
  const pista = state.pista ? DATA.piste.find(p=>p.nome===state.pista) : null;
  if(!r || !pista || !pista.aero_livello || !r.parametri.includes(a.parametro)) return;
  const n = pista.aero_livello;
  let nota = null;
  if(a.direzione==='aumenta' && n <= r.livello_basso_max) nota = r.nota_basso;
  else if(a.direzione==='riduci' && n >= r.livello_alto_min) nota = r.nota_alto;
  if(!nota) return;
  a.livello = Math.min(4, a.livello + r.spostamento);
  a.notes.push({ text:nota, tipo:'pista' });
}

// Toe (dati: regola_toe_velocita_punta): solo sulle piste elencate (Monza) il toe-out anteriore scende di un livello, perché
// fa strisciare le gomme e costa velocità di punta. Un'azione già in priorità 4 resta lì.
function applicaRegolaToePista(a){
  const r = DATA.regola_toe_velocita_punta;
  if(!r || !r.piste.includes(state.pista) || a.livello >= 4) return;
  if(!r.azioni.some(x => x.parametro === a.parametro && x.direzione === a.direzione)) return;
  a.livello = Math.min(4, a.livello + r.spostamento);
  a.notes.push({ text:r.nota, tipo:'pista' });
}

// Pista a basso carico (dati: regola_bumpstop_range_post_aero): con l'ala scarica il bumpstop range posteriore serve alla
// stabilità. Sovrasterzo: l'azione che lo aumenta sale di una priorità (minimo 1). Sottosterzo: l'azione che lo riduce non
// può stare sopra la priorità 2. Solo per i layout abilitati nei dati; senza auto scelta non si applica. Cambia solo la priorità.
function applicaRegolaBumpstopAero(a, sintomo){
  const r = DATA.regola_bumpstop_range_post_aero;
  const pista = state.pista ? DATA.piste.find(p=>p.nome===state.pista) : null;
  if(!r || !pista || !pista.aero_livello || pista.aero_livello > r.livello_pista_max) return;
  if(a.parametro !== r.parametro || !r.fasi.includes(state.fase)) return;
  const autoInfo = getAutoInfo(state.auto);
  if(!autoInfo || !r.layout[autoInfo.layout]) return;
  const regola = r[sintomo];
  if(!regola || a.direzione !== regola.direzione) return;
  if(regola.spostamento) a.livello = Math.max(1, a.livello - regola.spostamento);
  if(regola.livello_minimo) a.livello = Math.max(a.livello, regola.livello_minimo);
  a.notes.push({ text:regola.nota, tipo:'pista' });
}

// Quantità fissa in unità reali, uguale per tutte le auto (dati: quantita_fisse; oggi solo ride_height_post: 2/4/6 mm per
// lieve/media/decisa, il livello lo sceglie il motore come per qualsiasi azione). Ha la precedenza sulla quantità in click.
function quantitaFissa(a){
  const q = DATA.quantita_fisse && DATA.quantita_fisse[a.parametro];
  if(!q || a.senza_percentuale || q[a.percentuale] == null) return null;
  const sg = a.direzione === 'aumenta' ? 1 : (a.direzione === 'riduci' ? -1 : 0);
  const segno = sg > 0 ? '+' : (sg < 0 ? '−' : '');
  const fmt = lv => segno + q[lv] + (q.unita === '%' ? '%' : ' ' + q.unita);
  // per le auto con range compilato, se l'unità coincide con quella del parametro, sotto compaiono anche i click (arrotondati)
  const auto = getValoriAuto();
  const pv = auto && auto.parametri[a.parametro];
  let click = null, mov = null;
  if(pv && pv.compilato && !pv.incongruenza && pv.passo && pv.unita === q.unita){
    const n = Math.max(1, Math.round(q[a.percentuale] / pv.passo + 1e-9));
    click = segno + n + ' click';
    mov = movimento(pv, a.parametro, sg, n);
  }
  return {
    click, mov,
    testo: fmt(a.percentuale),
    vecchio: (a.cambiata && q[a.percentualeOriginale] != null && q[a.percentualeOriginale] !== q[a.percentuale]) ? fmt(a.percentualeOriginale) : null
  };
}

// Parametri senza suffisso asse (molle, ride_height, camber, bump_stop, bump_stop_range, bump_veloce, brake_duct...): i dati dicono
// "sull'asse coinvolto". Per le auto con range compilato si danno due righe, anteriore e posteriore, così l'utente vede quanto
// cambiare sull'asse che gli interessa. Definita dopo quantitaReale.
function quantitaAssi(a){
  if(/_(ant|post)$/.test(a.parametro) || !getValoriAuto()) return null;
  const res = [];
  [['ant','Anteriore'], ['post','Posteriore']].forEach(([ax, label])=>{
    const q = quantitaReale(Object.assign({}, a, { parametro: a.parametro + '_' + ax }));
    if(q) res.push(Object.assign({ label }, q));
  });
  return res.length === 2 ? res : null;
}

// Ampiezza del range in click di un parametro sull'auto scelta (solo auto compilate); per i parametri senza suffisso asse
// il più ampio dei due assi. null se non nota.
function rangeClickParametro(par){
  const auto = getValoriAuto();
  if(!auto) return null;
  const get = n => {
    const p = auto.parametri[n];
    return p && p.compilato && !p.non_disponibile && p.indice_max != null ? p.indice_max - p.indice_min : null;
  };
  const diretto = get(par);
  if(diretto != null) return diretto;
  const assi = [get(par + '_ant'), get(par + '_post')].filter(x => x != null);
  return assi.length ? Math.max(...assi) : null;
}

// Quantità reale per le auto con range compilato in data/acc-auto-valori.json (compilata:true): al posto di lieve/media/decisa si
// mostrano i click e, sotto in piccolo, di quanto cambia il valore (con segno: + più alto, − più basso). Il livello calcolato dal
// motore diventa una percentuale del range del parametro (dati: quantita_range, oggi 10%/20%/28%), arrotondata al click intero più
// vicino (da .5 in su per eccesso), con minimo `click_minimo` del parametro (default 1; precarico 2 = 20 Nm). Parametri senza
// suffisso asse, non compilati o con incongruenza segnalata restano con la parola (lieve/media/decisa).
let VALORI_AUTO = null;
let CURVE_PISTE = null;   // data/acc-curve-piste.json (facoltativo)
function getValoriAuto(){
  if(!VALORI_AUTO) return null;
  const info = getAutoInfo(state.auto);
  if(!info || !info.nome) return null;
  const id = Object.keys(VALORI_AUTO.auto).find(k => VALORI_AUTO.auto[k].compilata && VALORI_AUTO.auto[k].auto_app === info.nome);
  return id ? VALORI_AUTO.auto[id] : null;
}
function numIt(x){
  const r = Math.abs(x) < 10 ? Math.round(x*100)/100 : Math.round(x);
  return r.toLocaleString('it-IT', { maximumFractionDigits:2 });
}
function quantitaReale(a){
  const scala = DATA.quantita_range;
  if(a.senza_percentuale || !scala || !scala[a.percentuale]) return null;
  const auto = getValoriAuto();
  const p = auto && auto.parametri[a.parametro];
  if(!p || !p.compilato || p.non_disponibile || p.incongruenza || p.indice_max == null || !p.passo) return null;
  const range = p.range_utile ? p.range_utile.click : p.indice_max - p.indice_min;   // range_utile: uso reale (toe), le percentuali valgono su quello
  const fisso = scala.click_fissi && scala.click_fissi[a.parametro];
  // click_minimo_sintomo (dati): con range ampio, il sintomo indicato e il valore impostato dall'utente in una certa zona del range,
  // il parametro si muove di almeno N click (es. barre in sottosterzo: posteriore nel primo 15%, anteriore oltre il 50%)
  const cm = scala.click_minimo_sintomo;
  const defP = PROBLEMI.find(x => x.id === state.problema);
  let minSintomo = 0;
  if(cm && defP && defP.sintomo === cm.sintomo && range > cm.range_minimo_click && cm.parametri[a.parametro]){
    const cur = setupAttuale(a.parametro);
    if(cur !== null){
      const pos = (cur - p.indice_min) / (range + 1);          // posizione nel range (le posizioni sono range+1)
      const z = cm.parametri[a.parametro];
      if((z.posizione_max != null && pos < z.posizione_max) || (z.posizione_min != null && pos >= z.posizione_min)) minSintomo = cm.click;
    }
  }
  const clickDi = lv => fisso || Math.max(p.click_minimo || 1, minSintomo, Math.round(scala[lv] * range + 1e-9));
  const click = clickDi(a.percentuale);
  // segno sul valore fisico: 'aumenta' = valore più alto, tranne il camber (aumenta = più negativo)
  let segno = a.direzione === 'aumenta' ? 1 : (a.direzione === 'riduci' ? -1 : 0);
  if(/^camber/.test(a.parametro)) segno = -segno;
  let valore = null;
  if(p.unita && segno){
    valore = (segno > 0 ? '+' : '−') + numIt(click * p.passo) + (p.unita === '%' ? '%' : (p.unita === 'gradi' ? '°' : ' ' + p.unita));
  }
  // stesso segno per click e valore (+ = valore più alto, − = più basso; camber: aumenta = più negativo = −)
  const mov = movimento(p, a.parametro, segno, click);
  return { click, mov, clickOriginale: clickDi(a.percentualeOriginale), segno: segno > 0 ? '+' : (segno < 0 ? '−' : ''), valore };
}

// ---- Setup attuale dell'utente (slider nel pannello sotto i consigli) ----
// state.setups["<auto>|<pista>"] = { "<parametro>": indice di click } salvato nel browser. Con il valore noto il consiglio diventa
// "da X a Y" e se il parametro è al limite del range lo dice. Solo per le auto con range compilato.
function chiaveSetup(){
  const info = getAutoInfo(state.auto);
  return (info && info.nome ? info.nome : '') + '|' + (state.pista || '');
}
function setupAttuale(par){
  const set = state.setups && state.setups[chiaveSetup()];
  const v = set ? set[par] : undefined;
  return (v === undefined || v === null || isNaN(Number(v))) ? null : Number(v);
}
function salvaSetupValore(par, idx){
  const k = chiaveSetup();
  if(!state.setups) state.setups = {};
  if(!state.setups[k]) state.setups[k] = {};
  state.setups[k][par] = idx;
  saveState();
}
function valoreAIndice(p, idx){
  const n = p.indice_max - p.indice_min;
  return p.valore_a_indice_min + (idx - p.indice_min) * (p.valore_a_indice_max - p.valore_a_indice_min) / n;
}
function fmtNum(v, dec){
  return v.toLocaleString('it-IT', { minimumFractionDigits:0, maximumFractionDigits:dec });
}
function testoValore(p, idx){
  const v = valoreAIndice(p, idx);
  switch(p.unita){
    case 'N/m': return fmtNum(Math.round(v / 100) * 100, 0) + ' N/m';
    case 'gradi': return fmtNum(v, 2) + '°';
    case '%': return fmtNum(v, 1) + '%';
    case 'psi': return fmtNum(v, 1) + ' psi';
    case null: case undefined: return fmtNum(v, 0);
    default: return fmtNum(v, 0) + ' ' + p.unita;
  }
}
// valore calcolato in modo approssimato: passi irregolari (caster) o arrotondati (molle)
function valoreApprossimato(p){ return !!p.passo_variabile || p.unita === 'N/m'; }
// Movimento del consiglio a partire dal valore attuale dell'utente (null se non impostato)
function movimento(p, par, segno, richiesto){
  const cur = setupAttuale(par);
  if(cur === null || !segno) return null;
  // limite_pratico_min (dati): sotto questo valore l'auto non è guidabile, il consiglio di ridurre non lo supera
  const minimo = p.limite_pratico_min != null ? Math.max(p.indice_min, Math.min(p.limite_pratico_min, cur)) : p.indice_min;
  const nuovo = Math.min(p.indice_max, Math.max(minimo, cur + segno * richiesto));
  const applicato = Math.abs(nuovo - cur);
  return {
    par, cur, nuovo, richiesto, applicato, pratico: segno < 0 && p.limite_pratico_min != null && nuovo === minimo && minimo > p.indice_min ? p.limite_pratico_min : null,
    bloccato: applicato === 0, parziale: applicato > 0 && applicato < richiesto,
    verso: segno > 0 ? 'massimo' : 'minimo',
    da: testoValore(p, cur), a: testoValore(p, nuovo), approx: valoreApprossimato(p)
  };
}
// Note "valore troppo alto/basso per questa pista" (dati: valori_attesi_pista): servono i valori impostati dall'utente
function noteValoriPista(a){
  const cfg = DATA.valori_attesi_pista;
  const pista = state.pista ? DATA.piste.find(x => x.nome === state.pista) : null;
  const auto = getValoriAuto();
  if(!cfg || !pista || !auto || a.senza_percentuale) return [];
  if(cfg.escludi_categorie && cfg.escludi_categorie.includes(state.categoria)) return [];   // GT4: nessuna regola su altezza, molle e ARB per tipo di pista
  const m = a.parametro.match(/^(.*?)(?:_(ant|post))?$/);
  const base = m[1], assoProprio = m[2] || null;
  const note = [];
  cfg.regole.forEach(r=>{
    if(r.parametro_base !== base || (r.superficie && pista.superficie !== r.superficie)) return;
    if(r.escludi_auto && r.escludi_auto.includes(auto.auto_app)) return;
    const assi = (r.assi === 'entrambi' || !assoProprio) ? ['ant', 'post'] : [assoProprio];
    const valori = [], obiettivi = [], daApplicare = [];
    assi.forEach(ax=>{
      const par = base + '_' + ax;
      const q = auto.parametri[par];
      const cur = setupAttuale(par);
      if(!q || !q.compilato || q.non_disponibile || q.incongruenza || q.indice_max == null || cur === null) return;
      const range = q.indice_max - q.indice_min;
      const pos = (cur - q.indice_min) / range;
      let target = null;
      if(r.verso === 'basso' && pos <= r.soglia + 1e-9) target = Math.min(q.indice_max, q.indice_min + Math.floor(r.soglia * range + 1e-9) + 1);
      if(r.verso === 'alto' && pos >= 1 - r.soglia - 1e-9) target = Math.max(q.indice_min, q.indice_min + Math.ceil((1 - r.soglia) * range - 1e-9) - 1);
      if(target === null) return;
      const nomeAsse = ax === 'ant' ? 'anteriore' : 'posteriore';
      valori.push(nomeAsse + ' ' + testoValore(q, cur));
      obiettivi.push(testoValore(q, target) + (ax === 'ant' ? ' davanti' : ' dietro'));
      daApplicare.push({ par, q, cur, target });
    });
    if(!valori.length) return;
    // bottone: porta i valori a quello consigliato; per le altezze (mantieni_rake) la stessa variazione va anche all'altro asse,
    // così il rake (altezza posteriore - anteriore) resta invariato e poi si può applicare il consiglio sul rake
    let cambi = daApplicare.map(d => ({ par: d.par, nuovo: d.target, q: d.q }));
    if(r.mantieni_rake){
      const delta = Math.max(...daApplicare.map(d => Math.abs(d.target - d.cur)));
      const dir = r.verso === 'basso' ? 1 : -1;
      cambi = ['ant', 'post'].map(ax=>{
        const par = base + '_' + ax, q = auto.parametri[par], cur = setupAttuale(par);
        if(!q || cur === null) return null;
        return { par, q, nuovo: Math.min(q.indice_max, Math.max(q.indice_min, cur + dir * delta)) };
      }).filter(Boolean);
    }
    const testoBtn = (r.verso === 'basso' ? 'Alza a ' : 'Porta a ') + cambi.map(c => testoValore(c.q, c.nuovo) + (/_ant$/.test(c.par) ? ' davanti' : ' dietro')).join(' e ') + (r.mantieni_rake ? ' (rake invariato)' : '');
    note.push({
      testo: r.nota.replace('{valori}', valori.join(', ')).replace('{obiettivi}', obiettivi.join(' e ')),
      bottone: { testo: testoBtn, cambi: cambi.map(c => c.par + ':' + c.nuovo).join(';') }
    });
  });
  return note;
}
// Click del consiglio: con il valore attuale noto diventa un bottone che porta lo slider a quel valore
function htmlQuantita(cls, testo, m){
  if(m && !m.bloccato){
    return '<button type="button" class="perc-btn '+cls+'" data-par="'+m.par+'" data-nuovo="'+m.nuovo+'" title="Applica al tuo setup">'+testo+'</button>';
  }
  return '<span class="'+cls+'">'+testo+'</span>';
}
function chiaveAzione(a){ return a.parametro + '|' + a.direzione; }
function testoDaA(m){ return (m.approx ? 'circa: ' : '') + 'da ' + m.da + ' a ' + m.a; }

const NOMI_PARAMETRI = {
  arb:'Barra antirollio', molle:'Molle', bump_stop:'Bumpstop (durezza)', bump_stop_range:'Bumpstop range',
  bump_lento:'Compressione lenta', bump_veloce:'Compressione veloce', rebound_lento:'Estensione lenta', rebound_veloce:'Estensione veloce',
  ride_height:'Altezza da terra', camber:'Camber', toe:'Toe', caster:'Caster', ala:'Ala posteriore', brake_bias:'Brake bias',
  precarico_differenziale:'Precarico differenziale', abs:'ABS', tc1:'Controllo trazione', tc2:'Controllo trazione 2',
  splitter:'Splitter', brake_duct:'Brake duct'
};
function nomeParametro(par){
  const m = par.match(/^(.*)_(ant|post)$/);
  const base = m ? m[1] : par;
  const nome = NOMI_PARAMETRI[base] || base.replace(/_/g, ' ');
  if(!m || base === 'ala') return nome;
  return nome + (m[2] === 'ant' ? ' anteriore' : ' posteriore');
}
// Parametri mostrati nel pannello: quelli dei consigli visibili, solo se il range dell'auto è compilato e coerente
function parametriPannello(azioni){
  const auto = getValoriAuto();
  if(!auto) return [];
  const out = [];
  const aggiungi = n => {
    const q = auto.parametri[n];
    if(q && q.compilato && !q.non_disponibile && !q.incongruenza && q.indice_max != null && q.passo && !out.includes(n)) out.push(n);
  };
  azioni.forEach(a=>{
    if(a.senza_percentuale) return;
    if(a.parametro === 'abs') return;   // situazionale: non si imposta
    if(/_(ant|post)$/.test(a.parametro) || auto.parametri[a.parametro]) aggiungi(a.parametro);   // anche parametri unici (brake bias, precarico...)
    else { aggiungi(a.parametro + '_ant'); aggiungi(a.parametro + '_post'); }
    if(a.parametro === 'ride_height_post') aggiungi('ride_height_ant');   // rake = altezza posteriore - anteriore
  });
  return out;
}
function etichettaSlider(q, idx){
  const t = testoValore(q, idx);
  return q.unita ? (valoreApprossimato(q) ? 'circa ' : '') + t + ' · click ' + idx : t;
}
// Il pannello (dietro al bottone "Imposta il tuo setup") si ricrea solo quando cambiano auto, pista o elenco dei parametri:
// così uno slider non si rompe mentre lo si trascina.
function contaSetupImpostati(){
  const set = state.setups && state.setups[chiaveSetup()];
  return set ? Object.keys(set).length : 0;
}
function testoToggleSetup(){
  const n = contaSetupImpostati();
  return 'Imposta il tuo setup' + (n ? ' · ' + n + (n === 1 ? ' valore' : ' valori') : '');
}
function aggiornaToggleSetup(){
  const t = document.querySelector('#setup-panel .setup-toggle');
  if(t) t.textContent = testoToggleSetup();
}
// porta lo slider (e la sua etichetta) al valore salvato: serve quando il valore cambia dal bottone di un consiglio
function aggiornaSliderSetup(par){
  const sl = document.getElementById('setup-' + par);
  const v = setupAttuale(par);
  if(!sl || v === null) return;
  sl.value = v;
  const riga = sl.closest('.setup-riga');
  if(riga){ riga.classList.remove('vuoto'); if(riga._aggiorna) riga._aggiorna(); }
  aggiornaToggleSetup();
}
// Dopo "Conferma i valori" le righe che prima non c'erano (note, bottoni, consigli) si aprono con un'animazione a discesa.
// La chiave di una riga ignora i numeri del testo: una nota che cambia solo valore non conta come nuova.
const SELETTORE_RIGHE = '.azione, .azione-note li, .azione-note-pista li, .nota-btn, .tier-note, .tier-note-pista, .avviso-auto';
function chiaveRiga(e){
  if(e.classList.contains('azione')) return 'A|' + e.dataset.chiave;
  const az = e.closest('.azione');
  return (az ? az.dataset.chiave : 'T') + '|' + e.className + '|' + e.textContent.trim().replace(/[\d.,−+-]+/g, '#');
}
function firmeRisultati(root){
  const out = new Set();
  root.querySelectorAll(SELETTORE_RIGHE).forEach(e => out.add(chiaveRiga(e)));
  return out;
}
function animaNuoveRighe(root, prima){
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const nuove = Array.from(root.querySelectorAll(SELETTORE_RIGHE)).filter(e => !prima.has(chiaveRiga(e)));
  nuove.forEach(e=>{
    if(nuove.some(p => p !== e && p.contains(e))) return;   // le righe dentro a un consiglio nuovo si aprono con lui
    const h = e.getBoundingClientRect().height;
    e.style.overflow = 'hidden';
    const anim = e.animate([
      { maxHeight:'0px', opacity:0, paddingTop:'0px', paddingBottom:'0px', marginTop:'0px', marginBottom:'0px' },
      { maxHeight:h + 'px', opacity:1 }
    ], { duration:DURATA_NUOVE_RIGHE * SLOW, easing:'ease', fill:'backwards' });
    anim.onfinish = ()=>{ e.style.overflow = ''; };
  });
}
const DURATA_NUOVE_RIGHE = 450;   // ms (poi moltiplicata per SLOW)

// Gli slider salvano il valore ma non ricalcolano i consigli (la pagina scattava mentre si trascinava): li ricalcola il bottone
// "Conferma i valori" in fondo al pannello, che si evidenzia quando ci sono modifiche non ancora applicate.
function segnaModificheSetup(daConfermare){
  const b = document.getElementById('setup-conferma');
  if(!b) return;
  b.classList.toggle('da-confermare', !!daConfermare);
  b.textContent = daConfermare ? 'Conferma i valori' : 'Consigli aggiornati con i tuoi valori';
  b.disabled = !daConfermare;
}
function renderPannelloSetup(azioni){
  const box = document.getElementById('setup-panel');
  if(!box) return;
  const lista = parametriPannello(azioni);
  if(!lista.length){
    // auto vera senza valori compilati: lo si dice, altrimenti sembra che il pannello sia sparito per errore
    const info = VALORI_AUTO ? getAutoInfo(state.auto) : null;
    const conParametri = azioni.some(a => !a.senza_percentuale && a.parametro !== 'abs');
    if(info && info.nome && !getValoriAuto() && conParametri){
      box.dataset.sig = '';
      box.innerHTML = '';
      box.appendChild(el('p', 'setup-avviso', 'Per questa auto i valori del setup non sono ancora disponibili: i consigli restano in lieve/media/decisa.'));
      box.style.display = '';
    } else box.style.display = 'none';
    return;
  }
  box.style.display = '';
  const chiave = chiaveSetup();
  const sig = chiave + '#' + lista.join(',');
  if(box.dataset.sig === sig){ aggiornaToggleSetup(); segnaModificheSetup(false); aggiornaScarico(); return; }
  box.dataset.sig = sig;
  box.innerHTML = '';
  const auto = getValoriAuto();
  const toggle = el('button', 'setup-toggle', testoToggleSetup());
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', pannelloSetupAperto ? 'true' : 'false');
  const corpo = el('div', 'setup-corpo' + (pannelloSetupAperto ? ' aperto' : ''));
  toggle.addEventListener('click', ()=>{
    pannelloSetupAperto = !pannelloSetupAperto;
    corpo.classList.toggle('aperto', pannelloSetupAperto);
    toggle.setAttribute('aria-expanded', pannelloSetupAperto ? 'true' : 'false');
  });
  const inner = el('div', 'tier');
  inner.appendChild(el('h3', 'tier-title', 'Il tuo setup attuale'));
  inner.appendChild(el('p', 'tier-desc', 'Imposta i valori che hai ora in gioco. Si salva per questa auto e questa pista.'));
  lista.forEach(par=>{
    const q = auto.parametri[par];
    const salvato = setupAttuale(par);
    const riga = el('div', 'setup-riga' + (salvato === null ? ' vuoto' : ''));
    const nome = el('label', 'setup-nome', nomeParametro(par));
    const slider = document.createElement('input');
    slider.type = 'range'; slider.id = 'setup-' + par;
    slider.min = q.indice_min; slider.max = q.indice_max; slider.step = 1;
    slider.value = salvato !== null ? salvato : Math.round((q.indice_min + q.indice_max) / 2);
    nome.htmlFor = slider.id;
    const val = el('span', 'setup-valore');
    const aggiorna = ()=>{ val.textContent = riga.classList.contains('vuoto') ? 'non impostato' : etichettaSlider(q, Number(slider.value)); };
    riga._aggiorna = aggiorna;
    slider.addEventListener('input', ()=>{
      riga.classList.remove('vuoto');
      salvaSetupValore(par, Number(slider.value));
      aggiorna();
      aggiornaToggleSetup();
      aggiornaScarico();
      segnaModificheSetup(true);   // i consigli non si ricalcolano mentre si trascina: serve il bottone di conferma
    });
    aggiorna();
    riga.appendChild(nome); riga.appendChild(slider); riga.appendChild(val);
    inner.appendChild(riga);
  });
  const conferma = el('button', 'setup-conferma', 'Consigli aggiornati con i tuoi valori');
  conferma.type = 'button'; conferma.id = 'setup-conferma'; conferma.disabled = true;
  conferma.addEventListener('click', ()=>{
    const content = document.getElementById('results-content');
    const prima = firmeRisultati(content);
    renderResults();
    animaNuoveRighe(content, prima);
    segnaModificheSetup(false);
    // porta in vista l'inizio dei consigli (il pannello degli slider sta sotto la lista, su telefono sarebbe fuori schermo)
    const risultati = document.getElementById('results');
    if(risultati) risultati.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block:'start' });
  });
  inner.appendChild(conferma);
  const reset = el('button', 'setup-azzera', 'Azzera i valori');
  reset.type = 'button';
  reset.addEventListener('click', ()=>{
    if(state.setups) delete state.setups[chiave];
    if(state.registro) delete state.registro[chiave];
    saveState();
    box.dataset.sig = '';
    renderResults();
  });
  inner.appendChild(reset);
  const scarica = el('button', 'setup-scarica', 'Scarica il setup modificato');
  scarica.type = 'button'; scarica.id = 'setup-scarica'; scarica.hidden = true;
  scarica.addEventListener('click', scaricaSetupModificato);
  inner.appendChild(scarica);
  const notaScarico = el('p', 'setup-scarica-nota', 'Il file si crea nel tuo browser, non viene inviato da nessuna parte. Salvalo nella stessa cartella del file originale (Documenti\\Assetto Corsa Competizione\\Setups\\…) e in gioco ricarica la lista dei setup.');
  notaScarico.id = 'setup-scarica-nota'; notaScarico.hidden = true;
  inner.appendChild(notaScarico);
  corpo.appendChild(inner);
  box.appendChild(toggle);
  box.appendChild(corpo);
  aggiornaScarico();
}

// Caricamento del setup di ACC (Documents\Assetto Corsa Competizione\Setups\<auto>\<pista>\*.json): si legge nel browser, non viene
// inviato da nessuna parte. Il file contiene carName ma non la pista (resta quella scelta nell'app). I valori vanno in state.setups
// come indici di click, gli stessi degli slider; dove stanno nel file lo dice meta.campi_setup_acc nel file dei valori.
function leggiCampoSetup(d, def){
  let o = d;
  for(let i = 0; i < 3; i++){ if(o == null) return null; o = o[def[i]]; }
  if(Array.isArray(o)) o = def[3] === null ? o[0] : o[def[3]];
  return typeof o === 'number' && isFinite(o) ? o : null;
}
// Scrive nello stato i valori letti dal file per l'auto e la pista correnti (indici di click, come gli slider)
function scriviSetupAcc(d, voce){
  if(state.registro) delete state.registro[chiaveSetup()];   // nuovi valori di partenza: il report ricomincia
  const campi = VALORI_AUTO.meta.campi_setup_acc;
  let n = 0, fuori = 0;
  Object.keys(campi).forEach(par=>{
    if(par === 'descrizione') return;
    const q = voce.parametri[par];
    if(!q || !q.compilato || q.non_disponibile || q.incongruenza || q.indice_max == null) return;
    const v = leggiCampoSetup(d, campi[par]);
    if(v === null) return;
    if(v < q.indice_min || v > q.indice_max){ fuori++; return; }
    salvaSetupValore(par, v); aggiornaSliderSetup(par); n++;
  });
  setupOriginale = { d, chiave:chiaveSetup(), auto:voce.auto_app, nome:nomeFileSetup };
  return { n, fuori };
}

// Scarico del setup modificato: si parte dal file caricato (tenuto solo in memoria) e si cambiano soltanto i parametri che
// l'utente ha portato a un valore diverso da quello del file; tutto il resto (carburante, gomme, strategia…) resta com'era.
// Il file originale si legge dalla ruota sinistra: il cambio si applica a ogni ruota dell'asse come differenza, così un'eventuale
// asimmetria sinistra/destra resta. La pista non è nel file: il bottone vale solo finché auto e pista sono quelle del caricamento.
let setupOriginale = null;
let nomeFileSetup = '';
function modificheSetupFile(){
  if(!setupOriginale || setupOriginale.chiave !== chiaveSetup()) return [];
  const voce = getValoriAuto();
  if(!voce || voce.auto_app !== setupOriginale.auto) return [];
  const campi = VALORI_AUTO.meta.campi_setup_acc;
  const out = [];
  Object.keys(campi).forEach(par=>{
    if(par === 'descrizione') return;
    const q = voce.parametri[par];
    if(!q || !q.compilato || q.non_disponibile || q.incongruenza || q.indice_max == null) return;
    const vecchio = leggiCampoSetup(setupOriginale.d, campi[par]);
    const nuovo = setupAttuale(par);
    if(vecchio === null || nuovo === null || nuovo === vecchio) return;
    out.push({ par, def:campi[par], q, vecchio, nuovo });
  });
  return out;
}
function scriviCampoSetup(copia, m){
  const [sez, gruppo, campo, pos] = m.def;
  const g = copia[sez][gruppo];
  const limita = v => Math.max(m.q.indice_min, Math.min(m.q.indice_max, v));
  const delta = m.nuovo - m.vecchio;
  if(pos === null){
    g[campo] = m.nuovo;
    if(campo === 'casterLF' && typeof g.casterRF === 'number') g.casterRF = limita(g.casterRF + delta);   // caster: due campi, uno per lato
    return;
  }
  const ruote = m.par.indexOf('brake_duct') === 0 ? [pos] : [pos, pos + 1];   // asse = due ruote; brake duct = un valore per asse
  ruote.forEach(i=>{ if(typeof g[campo][i] === 'number') g[campo][i] = limita(g[campo][i] + delta); });
}
function aggiornaScarico(){
  const b = document.getElementById('setup-scarica'), nota = document.getElementById('setup-scarica-nota');
  if(!b) return;
  const attivo = !!setupOriginale && setupOriginale.chiave === chiaveSetup();
  b.hidden = !attivo; if(nota) nota.hidden = !attivo;
  if(!attivo) return;
  const n = modificheSetupFile().length;
  b.disabled = n === 0;
  b.textContent = n ? 'Scarica il setup modificato · ' + n + (n === 1 ? ' valore cambiato' : ' valori cambiati') : 'Nessuna modifica rispetto al file caricato';
}
function scaricaSetupModificato(){
  const mod = modificheSetupFile();
  if(!mod.length) return;
  const copia = JSON.parse(JSON.stringify(setupOriginale.d));
  mod.forEach(m => scriviCampoSetup(copia, m));
  const testo = JSON.stringify(copia, null, '\t').replace(/\n/g, '\r\n');   // stesso stile dei file di ACC (tab, a capo Windows)
  const base = (setupOriginale.nome || 'setup').replace(/\.json$/i, '');
  const url = URL.createObjectURL(new Blob([testo], { type:'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = base + ' (modificato).json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=> URL.revokeObjectURL(url), 1000);
}
function cambiaAutoDaFile(nome){
  const info = DATA.auto.note_specifiche.find(a => a.auto === nome);
  if(!info) return;
  state.categoria = info.categoria; state.auto = nome; saveState();
  renderCategoriaChoices(); renderAutoSelect();
}
function cambiaPistaDaFile(nome){
  state.pista = nome; saveState();
  document.getElementById('pista-select').value = nome;
  renderPistaInfo(); renderPistaHint();
}
// Esito dell'ultimo caricamento, mostrato accanto al bottone (e con i bottoni delle piste se il file non basta a riconoscerla)
let esitoSetup = null;
function disegnaEsito(box){
  if(!box) return;
  box.innerHTML = '';
  if(!esitoSetup || (esitoSetup.chiave !== chiaveSetup() && !esitoSetup.scelta)) return;
  box.classList.toggle('errore', !!esitoSetup.errore);
  box.appendChild(document.createTextNode(esitoSetup.testo));
  (esitoSetup.scelta || []).forEach(pista=>{
    const b = el('button', 'setup-pista-btn', pista);
    b.type = 'button';
    b.addEventListener('click', ()=>{
      const file = esitoSetup.file;
      cambiaPistaDaFile(pista);
      render();
      const r = scriviSetupAcc(file, esitoSetup.voce);
      esitoSetup = { testo:'Letti ' + r.n + ' valori da ' + esitoSetup.voce.auto_app + ' su ' + pista + '.', chiave:chiaveSetup() };
      render();
      disegnaEsito(document.getElementById('setup-esito'));
    });
    box.appendChild(b);
  });
}
// Il file dice l'auto (carName) e un numero di gruppo BoP (trackBopType) che indica la pista o poche candidate: l'auto viene
// selezionata, la pista se è una sola, altrimenti si chiede quale (se la pista già scelta è tra le candidate resta quella).
function applicaSetupAcc(d){
  const car = d && d.carName;
  if(!car || !VALORI_AUTO || !d.basicSetup || !d.advancedSetup) return { testo:'Il file non sembra un setup di ACC.', errore:true };
  const voce = VALORI_AUTO.auto[car];
  if(!voce) return { testo:'Auto del file (' + car + ') non presente nel dataset.', errore:true };
  if(!voce.compilata) return { testo:'Per ' + voce.auto_app + ' i range non sono ancora compilati: non posso leggere il setup.', errore:true };
  const corrente = getValoriAuto();
  if(!corrente || corrente.auto_app !== voce.auto_app) cambiaAutoDaFile(voce.auto_app);
  const candidate = (VALORI_AUTO.meta.piste_da_track_bop || {})[String(d.trackBopType)] || [];
  let scelta = null, nota = '';
  if(candidate.length === 1) cambiaPistaDaFile(candidate[0]);
  else if(candidate.length > 1 && !candidate.includes(state.pista)){ scelta = candidate; nota = ' Pista non univoca, quale è?'; }
  else if(!candidate.length) nota = state.pista ? '' : ' Il file non indica la pista: sceglila tu.';
  render();
  if(scelta){
    esitoSetup = { testo:'Setup di ' + voce.auto_app + ' letto. Il file vale per ' + scelta.join(' o ') + ': quale pista?', chiave:chiaveSetup(), scelta, file:d, voce };
    disegnaEsito(document.getElementById('setup-esito'));
    return esitoSetup;
  }
  const r = scriviSetupAcc(d, voce);
  esitoSetup = { testo:'Letti ' + r.n + ' valori da ' + voce.auto_app + (state.pista ? ' su ' + state.pista : '') + (r.fuori ? ' (' + r.fuori + ' fuori dal range, ignorati)' : '') + '.' + nota,
    chiave:chiaveSetup() };
  disegnaEsito(document.getElementById('setup-esito'));
  return esitoSetup;
}
function caricaSetupDaFile(file){
  nomeFileSetup = file.name || '';
  const reader = new FileReader();
  reader.onload = ()=>{
    try{ applicaSetupAcc(JSON.parse(String(reader.result).replace(/^\uFEFF/, ''))); }
    catch(e){ esitoSetup = { testo:'Non riesco a leggere il file: non è un JSON valido.', errore:true, chiave:chiaveSetup() }; }
    disegnaEsito(document.getElementById('setup-esito'));
  };
  reader.onerror = ()=>{ esitoSetup = { testo:'Non riesco a leggere il file.', errore:true, chiave:chiaveSetup() }; disegnaEsito(document.getElementById('setup-esito')); };
  reader.readAsText(file);
}

// Report delle modifiche: ogni cambio fatto con i bottoni dei click (o con quello delle altezze) viene registrato per auto e pista
// ({ par, da, a, perche }) e salvato con lo stato. Il report mostra, per ogni parametro, dal valore di partenza a quello attuale
// (se alla fine è tornato uguale non compare) con i motivi; si copia come testo.
function descrizioneProblema(){
  const def = PROBLEMI.find(p => p.id === state.problema);
  if(!def) return '';
  const parti = [def.label];
  if(state.fase && def.needsFase){ const f = FASI.find(x => x.id === state.fase); if(f) parti.push(f.label); }
  if(state.velocita_curva) parti.push('curva ' + NOME_VELOCITA[state.velocita_curva]);
  if(state.sottocaso && def.sottocasi){ const sc = DATA.sottocasi[def.sottocasi][state.sottocaso]; if(sc) parti.push(sc.label); }
  return parti.join(' · ');
}
function registraModifica(par, da, a){
  if(da === null || da === a) return;
  const k = chiaveSetup();
  if(!state.registro) state.registro = {};
  if(!state.registro[k]) state.registro[k] = [];
  state.registro[k].push({ par, da, a, perche:descrizioneProblema() });
  saveState();
}
function righeReport(){
  const reg = state.registro && state.registro[chiaveSetup()];
  const auto = getValoriAuto();
  if(!reg || !reg.length || !auto) return [];
  const per = {}, ordine = [];
  reg.forEach(e => {
    if(!per[e.par]){ per[e.par] = { par:e.par, da:e.da, motivi:[] }; ordine.push(e.par); }
    if(e.perche && !per[e.par].motivi.includes(e.perche)) per[e.par].motivi.push(e.perche);
  });
  return ordine.map(par => per[par]).filter(r => {
    const q = auto.parametri[r.par], a = setupAttuale(r.par);
    return q && a !== null && a !== r.da;
  }).map(r => {
    const q = auto.parametri[r.par];
    return { nome:nomeParametro(r.par), da:etichettaSlider(q, r.da), a:etichettaSlider(q, setupAttuale(r.par)), motivi:r.motivi };
  });
}
function testoReport(righe){
  const info = getAutoInfo(state.auto);
  const righeTesto = righe.map(r => '• ' + r.nome + ': da ' + r.da + ' a ' + r.a + (r.motivi.length ? ' (' + r.motivi.join('; ') + ')' : ''));
  return ['GripLab · modifiche al setup', (info && info.nome ? info.nome : '') + (state.pista ? ' · ' + state.pista : '')].concat(righeTesto).join('\n');
}
function htmlReport(){
  const righe = righeReport();
  if(!righe.length) return '';
  let h = '<div class="tier tier-facolt tier-report' + (reportAperto ? ' aperto' : '') + '"><button type="button" class="facolt-testa" aria-expanded="' + (reportAperto ? 'true' : 'false') + '">'
        + '<b>Report delle modifiche</b><span class="facolt-n">' + righe.length + '</span><svg viewBox="0 0 12 8" width="11" height="8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5 6 6l4.5-4.5"/></svg></button>'
        + '<div class="facolt-corpo"><div class="facolt-corpo-in"><p class="tier-desc">I valori che hai cambiato con i bottoni dei consigli, per questa auto e questa pista. Si salva nel browser.</p><ul class="report-lista">';
  righe.forEach(r => {
    h += '<li><b>' + escapeHtml(r.nome) + '</b>: da ' + escapeHtml(r.da) + ' a ' + escapeHtml(r.a)
       + (r.motivi.length ? '<small>' + escapeHtml(r.motivi.join(' · ')) + '</small>' : '') + '</li>';
  });
  h += '</ul><div class="report-azioni"><button type="button" class="report-btn report-copia">Copia il report</button><button type="button" class="report-btn report-svuota">Svuota il report</button></div></div></div></div>';
  return h;
}
function copiaTesto(testo){
  if(navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(testo);
  return new Promise((ok, no) => {
    const t = document.createElement('textarea');
    t.value = testo; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try{ document.execCommand('copy') ? ok() : no(); }catch(e){ no(e); }
    t.remove();
  });
}

// Bottone dei click di un consiglio: porta il valore dello slider a quello consigliato e il consiglio esce di scena con
// un'animazione (l'utente l'ha seguito). "Il problema si ripresenta" rimette in lista i consigli già applicati: ripartono dal
// valore nuovo, quindi si ripete la stessa variazione sopra a quella già fatta.
function applicaConsiglio(btn){
  const par = btn.dataset.par, nuovo = Number(btn.dataset.nuovo);
  const card = btn.closest('.azione');
  const chiave = card ? card.dataset.chiave : null;
  btn.disabled = true;
  registraModifica(par, setupAttuale(par), nuovo);
  salvaSetupValore(par, nuovo);
  aggiornaSliderSetup(par);
  let fatto = false;
  const fine = ()=>{ if(fatto) return; fatto = true; if(chiave) seguiti.add(chiave); renderResults(); };
  if(!card || window.matchMedia('(prefers-reduced-motion: reduce)').matches){ fine(); return; }
  const h = card.offsetHeight;
  card.style.overflow = 'hidden';
  const anim = card.animate([
    { opacity:1, transform:'translateX(0)', maxHeight:h + 'px' },
    { opacity:0, transform:'translateX(32px)', maxHeight:'0px', paddingTop:'0px', paddingBottom:'0px' }
  ], { duration:420 * SLOW, easing:'ease', fill:'forwards' });
  anim.onfinish = fine;
  setTimeout(fine, 420 * SLOW + 100);   // rete di sicurezza se l'evento di fine animazione non arriva (scheda in secondo piano)
}
function initConsigliSetup(){
  const content = document.getElementById('results-content');
  if(!content) return;
  content.addEventListener('click', e=>{
    const nb = e.target.closest('.nota-btn');
    if(nb){
      nb.dataset.cambi.split(';').forEach(c=>{ const [par, v] = c.split(':'); registraModifica(par, setupAttuale(par), Number(v)); salvaSetupValore(par, Number(v)); aggiornaSliderSetup(par); });
      renderResults();
      return;
    }
    const btn = e.target.closest('.perc-btn');
    if(btn){ applicaConsiglio(btn); return; }
    const rc = e.target.closest('.report-copia');
    if(rc){
      copiaTesto(testoReport(righeReport())).then(()=>{ rc.textContent = 'Copiato'; }, ()=>{ rc.textContent = 'Non riesco a copiare'; });
      setTimeout(()=>{ rc.textContent = 'Copia il report'; }, 1800);
      return;
    }
    if(e.target.closest('.report-svuota')){
      if(state.registro) delete state.registro[chiaveSetup()];
      saveState(); renderResults();
      return;
    }
    const ft = e.target.closest('.facolt-testa');
    if(ft){
      const tier = ft.closest('.tier-facolt');
      const aperto = !tier.classList.contains('aperto');
      if(tier.classList.contains('tier-report')) reportAperto = aperto;
      else if(tier.classList.contains('tier-limite')) limiteAperto = aperto; else facoltativiAperto = aperto;
      tier.classList.toggle('aperto', aperto);
      ft.setAttribute('aria-expanded', aperto ? 'true' : 'false');
      return;
    }
    if(e.target.closest('.ripresenta-btn')){ seguiti.clear(); renderResults(); }
  });
}

// Note sotto un'azione: una per riga, in elenco puntato (con una sola nota niente puntino)
function htmlElencoNote(cls, note){
  return '<ul class="'+cls+(note.length===1?' solo':'')+'">' + note.map(t=>'<li>'+escapeHtml(t)+'</li>').join('') + '</ul>';
}

// Quantità e movimenti (dal valore impostato dall'utente) di un'azione: fisso, click reali o per asse
function movimentiAzione(a){
  const fisso = a.senza_percentuale ? null : quantitaFissa(a);
  const reale = (a.senza_percentuale || fisso) ? null : quantitaReale(a);
  const assi = (a.senza_percentuale || fisso || reale) ? null : quantitaAssi(a);
  const movs = fisso ? [['', fisso.mov]] : (reale ? [['', reale.mov]] : (assi ? assi.map(q => [q.label + ': ', q.mov]) : []));
  return { fisso, reale, assi, movs };
}

// Ala posteriore consigliata per la pista (riquadro in cima ai consigli): il livello della pista (barrette 1-5, 0-5 per le GT4,
// con il minimo dell'auto se ne ha uno) diventa un valore del range dell'ala di quell'auto, arrotondato per eccesso:
// livello 4 su 5 con ala 0-10 = 8. Solo per le auto con il range compilato; per le altre resta il livello.
function htmlAlaConsigliata(){
  const pista = state.pista ? DATA.piste.find(p => p.nome === state.pista) : null;
  const livello = livelloAeroMostrato(pista);
  if(livello == null) return '';
  const boost = state.categoria === 'GT4' ? null : getBoostAero(pista);
  const livEff = boost ? boost.fino : Math.max(0, Math.min(5, Math.round(livello)));
  const autoV = getValoriAuto();
  const q = autoV && autoV.parametri.ala_post;
  const info = getAutoInfo(state.auto);
  let valore = '', nota = '';
  if(q && q.compilato && !q.non_disponibile && q.indice_max != null){
    const span = q.indice_max - q.indice_min;
    let idx = q.indice_min + Math.ceil(livEff / 5 * span - 1e-9);
    if(q.limite_pratico_min != null) idx = Math.max(idx, q.limite_pratico_min);
    idx = Math.min(q.indice_max, idx);
    valore = '<div class="ala-valore"><b>' + escapeHtml(testoValore(q, idx)) + '</b><span>/ ' + escapeHtml(testoValore(q, q.indice_max)) + '</span></div>';
  } else if(info && info.nome){
    nota = 'Livello ' + livEff + ' su 5: il range dell\'ala di questa auto non è ancora disponibile, quindi niente valore in click.';
  } else {
    nota = 'Livello ' + livEff + ' su 5: scegli l\'auto per vederlo sul range della sua ala.';
  }
  if(boost && boost.nota) nota = (nota ? nota + ' ' : '') + boost.nota;
  return '<div class="ala-consigliata">'
    + '<div class="ala-testa"><span class="ala-titolo">Ala posteriore consigliata · ' + escapeHtml(pista.nome) + '</span>' + htmlBarreAero(livello, boost) + '</div>'
    + valore
    + (nota ? '<p class="ala-nota">' + escapeHtml(nota) + '</p>' : '') + '</div>';
}

function renderResults(){
  const empty = document.getElementById('results-empty');
  const content = document.getElementById('results-content');
  const pannelloSetup = document.getElementById('setup-panel');
  if(pannelloSetup) pannelloSetup.style.display = 'none';
  if(!state.problema){
    empty.style.display='block'; content.style.display='none';
    empty.textContent = 'Scegli almeno il problema da risolvere, poi premi "Mostra i consigli".';
    return;
  }
  if(!showResults){
    empty.style.display='block'; content.style.display='none';
    empty.textContent = 'Premi "Mostra i consigli" qui sotto per vedere i risultati.';
    return;
  }
  if(state.problema==='temperatura_gomme'){
    if(state.gommeModalita==='avanzate') renderResultsGommeAvanzate(empty, content);
    else renderResultsGomme(empty, content);
    return;
  }
  const defCorrenteEarly = PROBLEMI.find(p=>p.id===state.problema);
  if(defCorrenteEarly && defCorrenteEarly.sottocasi && !state.sottocaso){
    empty.style.display='block'; content.style.display='none';
    empty.textContent = 'Rispondi alla domanda qui sopra, poi premi "Mostra i consigli".';
    return;
  }
  if(defCorrenteEarly && defCorrenteEarly.needsFase && !state.fase){
    empty.style.display='block'; content.style.display='none';
    empty.textContent = 'Scegli la fase della curva qui sopra, poi premi "Mostra i consigli".';
    return;
  }
  const { azioni: azioniTutte, sintomo, prioritaParametri: prioritaFase, redirect, tecnicaGuida, spiegazione } = getBaseAzioni();
  // azioni che per questa auto e questa pista non si consigliano mai (dati: azioni_nascoste_pista), con la nota che spiega perché
  const notePerAuto = [];
  const autoNascoste = (()=>{
    const ai = getAutoInfo(state.auto), pi = state.pista ? DATA.piste.find(p=>p.nome===state.pista) : null;
    const e = ai && ai.nome ? DATA.auto.note_specifiche.find(x=>x.auto===ai.nome) : null;
    return e && e.azioni_nascoste_pista && pi ? e.azioni_nascoste_pista.filter(r => (pi.aero_livello || 0) >= (r.aero_livello_min || 0)) : [];
  })();
  const azioni = azioniTutte.filter(a=>{
    const r = autoNascoste.find(x => x.parametro === a.parametro && (!x.direzione || x.direzione === a.direzione));
    if(r && !notePerAuto.includes(r.nota)) notePerAuto.push(r.nota);
    return !r;
  });
  if(redirect){
    empty.style.display='none'; content.style.display='block';
    let html = '<div class="principio">' + escapeHtml(redirect.testo) + '</div>';
    html += '<button type="button" class="cta redirect-btn" id="redirect-btn">' + escapeHtml(redirect.pulsante) + '</button>';
    content.innerHTML = html;
    document.getElementById('redirect-btn').addEventListener('click', ()=>{
      state.problema = redirect.problema; state.fase = redirect.fase; state.sottocaso = null;
      saveState();
      render();
      showResults = true;
      renderResults();
      syncResultsGlow();
    });
    return;
  }
  // la scala legata a curva lenta/veloce (se il sintomo la definisce per la velocità scelta)
  // ha precedenza su quella di fase, perché è un contesto più specifico
  const prioritaVelocita = getScalaVelocita(sintomo);
  const prioritaParametri = prioritaVelocita || prioritaFase;
  if(!azioni.length){
    empty.style.display='block'; content.style.display='none';
    empty.textContent = 'Nessun dato disponibile per questa combinazione. Prova un\'altra fase.';
    return;
  }
  empty.style.display='none'; content.style.display='block';

  const { evita, verificaPrima, enfatizza, facoltativa: facoltativeAuto } = getAvvertenze(sintomo);
  verificaPrima.push(...notePerAuto);

  const computed = azioni.map(a=>{
    const adj = computeAdjusted(a, sintomo);
    if(adj.layoutRule && adj.layoutRule.posizione){
      // regola per layout con posizione: passa davanti a qualsiasi altro segnale di contesto
      adj.score = -100 + adj.layoutRule.posizione;
    }
    if(a.facoltativa_default){
      adj.facoltativa = true;
      adj.facoltativaEccezione = true; // non farla sovrascrivere dal livello di priorità
      if(a.facoltativa_nota) adj.notes.push({ text: a.facoltativa_nota, tipo:'nota' });
    }
    if(a.nota_informativa){
      // nota grigia puramente informativa, non rende l'azione facoltativa
      adj.notes.push({ text: a.nota_informativa, tipo:'nota' });
    }
    const eccezione = facoltativeAuto[a.parametro];
    if(eccezione){
      // eccezione specifica per questa auto: ultimo consiglio del gruppo, mostrato come facoltativo
      adj.score = 100;
      adj.percentuale = eccezione.percentuale;
      adj.percentualeOriginale = eccezione.percentuale;
      adj.cambiata = false;
      adj.facoltativa = true;
      adj.facoltativaEccezione = true;
      if(eccezione.testo) adj.notes.push({ text: eccezione.testo, tipo:'auto' });
    }
    const sconsigliata = Object.prototype.hasOwnProperty.call(evita, a.parametro);
    if(sconsigliata) adj.score += 10;
    if(Object.prototype.hasOwnProperty.call(enfatizza, a.parametro)){
      adj.score -= 0.5;
      adj.notes.push({ text: enfatizza[a.parametro], tipo:'auto' });
    }
    return Object.assign({}, a, adj, { sconsigliata, avvertenzaTesto: sconsigliata ? evita[a.parametro] : null });
  });
  computed.sort((a,b)=> a.score - b.score);

  // Problemi con una scala di priorità propria (dati: priorita_parametri): il livello 1-4 decide il
  // gruppo, indipendentemente da auto, pista e categoria del parametro; dentro al livello vale l'ordine
  // della lista. Sconsigliate e eccezioni per singola auto restano in fondo al loro gruppo.
  const modoPriorita = !!(prioritaParametri && prioritaParametri.length);
  if(modoPriorita){
    const posizioni = {};
    let n = 0;
    prioritaParametri.forEach(g=> g.parametri.forEach(par=>{
      // la scala di fase (generale) usa stringhe semplici, quella di velocità usa oggetti
      // {parametro, percentuale}: qui si leggono entrambi i formati
      const nome = typeof par === 'string' ? par : par.parametro;
      posizioni[nome] = { livello:g.livello, ordine:n++, percentuale: typeof par === 'string' ? null : par.percentuale };
    }));
    computed.forEach(a=>{
      const m = posizioni[a.parametro];
      a.livello = m ? m.livello : 4;
      a.ordineLista = m ? m.ordine : 1000;
      applicaRegolaAeroPista(a);
      applicaRegolaBumpstopAero(a, sintomo);
      applicaRegolaToePista(a);
      // un parametro ad alta priorità non va presentato come "facoltativo" solo per il carattere
      // naturale del layout (resta ridotta la quantità); l'eccezione per singola auto resta
      if(a.livello <= 3 && !a.facoltativaEccezione) a.facoltativa = false;
    });
    computed.sort((x,y)=>{
      const fx = x.score >= 10 ? 1 : 0, fy = y.score >= 10 ? 1 : 0;
      if(fx !== fy) return fx - fy;
      if(x.ordineLista !== y.ordineLista) return x.ordineLista - y.ordineLista;
      return x.score - y.score;
    });
  }

  const tiers = {1:[],2:[],3:[],4:[]};
  const sigContesto = [state.problema, state.fase, state.velocita_curva, state.sottocaso, state.pista, state.auto, state.preferenza].join('|');
  if(sigContesto !== seguitiSig){ seguiti.clear(); seguitiSig = sigContesto; facoltativiAperto = false; limiteAperto = false; }
  computed.forEach(a=>{ if(!seguiti.has(chiaveAzione(a))) tiers[modoPriorita ? a.livello : a.priorita].push(a); });
  const tuttiSeguiti = seguiti.size > 0 && !tiers[1].length && !tiers[2].length && !tiers[3].length && !tiers[4].length;

  // stessa logica di precedenza usata nel punteggio: la velocità della curva,
  // se indicata, decide l'ordine; altrimenti il profilo aerodinamico della pista
  let netAero = 0;
  const pistaObj = state.pista ? DATA.piste.find(p=>p.nome===state.pista) : null;
  if(state.velocita_curva==='alta') netAero = 1;
  else if(state.velocita_curva==='bassa') netAero = -1;
  else if(state.velocita_curva==='media') netAero = 0;   // la media non sposta l'ordine dei gruppi
  else if(pistaObj){
    if(getProfiloAero(pistaObj)==='alto') netAero = 1;
    else if(getProfiloAero(pistaObj)==='basso') netAero = -1;
  }
  const ordineTier = (netAero > 0 && !modoPriorita) ? [2,1,3,4] : [1,2,3,4];

  let html = '';

  const chips = [];
  if(state.gommeTipo === 'wet') chips.push('<span class="chip">Bagnato</span>');
  if(state.velocita_curva){ chips.push('<span class="chip">'+escapeHtml('Curva ' + (v => (v.label + ' (' + v.sub + ')').toLowerCase())(VELOCITA_CURVA.find(v => v.id === state.velocita_curva)))+'</span>'); }
  if(state.pista) chips.push('<span class="chip">'+escapeHtml(state.pista)+'</span>');
  const autoInfo = getAutoInfo(state.auto);
  if(autoInfo) chips.push('<span class="chip">'+escapeHtml(autoInfo.nome || ('Motore ' + autoInfo.layout))+'</span>');
  if(state.preferenza && state.preferenza!=='neutro') chips.push('<span class="chip">Preferenza: '+escapeHtml((PREFERENZE.find(p=>p.id===state.preferenza) || {label:state.preferenza}).label.toLowerCase())+'</span>');
  if(sintomo==='sottosterzo' || sintomo==='sovrasterzo'){
    chips.push('<span class="chip sym-'+sintomo+'">'+sintomo+'</span>');
  }
  if(chips.length){
    html += '<div class="context-chips">' + chips.join('') + '</div>';
  }
  html += htmlAlaConsigliata();

  const defCorrente = PROBLEMI.find(p=>p.id===state.problema);
  if(defCorrente && defCorrente.curveLente){
    const notaGuida = DATA.curve_lente[defCorrente.curveLente].nota;
    if(notaGuida){
      html += '<div class="principio"><b>Consiglio di guida:</b> ' + escapeHtml(notaGuida) + '</div>';
    }
  }

  // nota generale sulla categoria (dati: auto.note_categoria, oggi le GT4)
  const notaCat = DATA.auto.note_categoria && DATA.auto.note_categoria[state.categoria];
  if(notaCat){
    html += '<div class="principio avviso-auto"><b>' + escapeHtml(notaCat.titolo) + ':</b><ul class="avviso-auto-lista">' + notaCat.punti.map(t => '<li>' + escapeHtml(t) + '</li>').join('') + '</ul></div>';
  }

  // un solo riquadro "Per questa auto": con più note diventa un elenco
  if(verificaPrima.length){
    html += '<div class="principio avviso-auto"><b>Per questa auto:</b> ' + (verificaPrima.length === 1
      ? escapeHtml(verificaPrima[0])
      : '<ul class="avviso-auto-lista">' + verificaPrima.map(t => '<li>' + escapeHtml(t) + '</li>').join('') + '</ul>') + '</div>';
  }

  // avviso «controlla le pressioni» (dati: meta.avviso_pressioni): solo per i problemi elencati (sotto e sovrasterzo in curva)
  const avvP = DATA.meta.avviso_pressioni;
  if(avvP && avvP.problemi.includes(state.problema)){
    const cond = DATA.condizioni && DATA.condizioni[state.gommeTipo === 'wet' ? 'wet' : 'slick'];
    html += '<div class="principio avviso-auto"><b>' + escapeHtml(avvP.titolo) + ':</b> '
      + escapeHtml(avvP.testo.replace('{pressione}', cond && cond.pressione ? cond.pressione : 'di riferimento')) + '</div>';
  }

  const curvaSc = curvaScelta();
  if(curvaSc){
    html += '<div class="tecnica-guida"><h3 class="tecnica-guida-title">Tecnica di guida · ' + escapeHtml(curvaSc.nome) + '</h3><ul>';
    curvaSc.tecnica_guida.forEach(t=> html += '<li>'+escapeHtml(t)+'</li>');
    html += '</ul></div>';
  }
  if(tecnicaGuida && tecnicaGuida.length){
    html += '<div class="tecnica-guida"><h3 class="tecnica-guida-title">Tecnica di guida</h3><ul>';
    tecnicaGuida.forEach(t=> html += '<li>'+escapeHtml(t)+'</li>');
    html += '</ul></div>';
  }
  if(spiegazione){
    html += '<div class="principio">' + escapeHtml(spiegazione) + '</div>';
  }

  // Bagnato: prima dei consigli per il sintomo, le regolazioni che valgono con qualsiasi problema quando piove
  const wet = state.gommeTipo === 'wet' && DATA.condizioni && DATA.condizioni.wet;
  if(wet && wet.azioni && wet.azioni.length){
    html += '<div class="tier tier-wet"><h3 class="tier-title">' + escapeHtml(wet.titolo_azioni || 'Per il bagnato') + '</h3>';
    if(wet.descrizione_azioni) html += '<p class="tier-desc">' + escapeHtml(wet.descrizione_azioni) + '</p>';
    const nonDisp = getParametriNonDisponibili();
    wet.azioni.filter(w => !nonDisp.has(w.parametro)).forEach(w=>{
      html += '<div class="azione"><div class="azione-main">';
      html += '<div class="azione-testo">' + escapeHtml(w.testo) + '</div>';
      html += '<div class="azione-meta"><span class="tag">' + escapeHtml(w.parametro) + '</span></div>';
      html += '</div></div>';
    });
    // avvisi che valgono solo in certe condizioni (es. molto bagnato): note, non azioni con quantità
    (wet.avvisi || []).filter(w => !nonDisp.has(w.parametro)).forEach(w=>{
      html += '<div class="principio avviso-auto wet-avviso">' + escapeHtml(w.testo) + '</div>';
    });
    html += '</div>';
  }

  // Consigli inutili qui: il valore impostato dall'utente è già al limite del range nella direzione consigliata
  // (es. sottosterzo con l'ARB anteriore già al minimo). Escono dai gruppi e vanno in "Già al limite" (chiuso).
  const bloccate = [];
  ordineTier.forEach(t=>{
    tiers[t] = tiers[t].filter(a=>{
      const mv = movimentiAzione(a);
      if(mv.movs.length && mv.movs.every(([, m]) => m && m.bloccato)){ bloccate.push({ a, mv }); return false; }
      return true;
    });
  });
  const primoTier = ordineTier.find(t => tiers[t].length);
  // la nota generica sull'altezza lascia il posto a quella personalizzata (con i valori dell'utente), che dice la stessa cosa
  ordineTier.forEach(t=> tiers[t].forEach(a=>{
    a.notePista = noteValoriPista(a);
    if(a.notePista.length) a.notes = a.notes.filter(n => !n.sostituibile);
  }));
  ordineTier.forEach(t=>{
    const group = tiers[t];
    if(!group.length) return;

    const noteCount = {};
    group.forEach(a=>{
      const seen = new Set();
      a.notes.forEach(n=>{
        if((n.tipo==='pista' || n.tipo==='pista-secondaria') && !seen.has(n.text)){
          seen.add(n.text);
          if(!noteCount[n.text]) noteCount[n.text] = { tipo:n.tipo, count:0 };
          noteCount[n.text].count++;
        }
      });
    });
    const hoisted = Object.keys(noteCount).filter(text => noteCount[text].count === group.length);

    // priorità 4 (con la scala di priorità): sono i consigli di contorno, stanno in un gruppo "Facoltativi" chiuso così si leggono bene i primi tre livelli;
    // se non c'è altro (nessun consiglio 1-3) il gruppo è aperto
    const inTendina = modoPriorita && t === 4;
    const apertoTendina = facoltativiAperto || t === primoTier;
    if(inTendina){
      html += '<div class="tier tier-facolt'+(apertoTendina?' aperto':'')+'"><button type="button" class="facolt-testa" aria-expanded="'+(apertoTendina?'true':'false')+'">'
            + '<b>Facoltativi/situazionali</b><span class="facolt-n">'+group.length+'</span><svg viewBox="0 0 12 8" width="11" height="8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5 6 6l4.5-4.5"/></svg></button>'
            + '<div class="facolt-corpo"><div class="facolt-corpo-in">';
    } else if(modoPriorita){
      html += '<div class="tier"><h3 class="tier-title">Priorità '+t+'</h3>';
    } else {
      html += '<div class="tier"><h3 class="tier-title">'+TIER_INFO[t].title+'</h3><p class="tier-desc">'+escapeHtml(TIER_INFO[t].desc)+'</p>';
    }
    if(t === primoTier && state.velocita_curva === 'alta'){
      html += '<div class="tier-note">curva veloce: leva aerodinamica prioritaria qui</div>';
    }
    hoisted.forEach(text=>{
      const cls = noteCount[text].tipo==='pista-secondaria' ? 'tier-note-pista' : 'tier-note';
      html += '<div class="'+cls+'">'+escapeHtml(text)+'</div>';
    });
    group.forEach(a=>{
      // quantità reale (se l'auto ha il range compilato) e movimento dal valore attuale dell'utente, se impostato
      const { fisso, reale, assi, movs } = movimentiAzione(a);
      const noteLimite = [];
      let tuttiBloccati = movs.length > 0;
      movs.forEach(([pre, m])=>{
        if(!m){ tuttiBloccati = false; return; }
        if(m.bloccato){
          noteLimite.push(pre + 'il tuo valore (' + m.da + ') è già al ' + (m.pratico != null ? 'minimo consigliato per questa auto (sotto ' + m.pratico + ' è inguidabile)' : m.verso + ' del range'));
        } else {
          tuttiBloccati = false;
          if(m.parziale) noteLimite.push(pre + 'limitato dal range: ' + m.applicato + ' click invece di ' + m.richiesto + ' (arrivi al ' + (m.pratico != null ? 'minimo consigliato, ' + m.pratico : m.verso) + ').');
        }
      });
      const notePista = a.notePista;
      const pAuto = getValoriAuto(), pLim = pAuto && pAuto.parametri[a.parametro];
      if(pLim && pLim.limite_pratico_min != null && a.direzione === 'riduci' && !movs.some(([, m]) => m)) noteLimite.push('Su questa auto non scendere sotto ' + pLim.limite_pratico_min + ': sotto è inguidabile.');
      noteLimite.push(...notePista.map(n => n.testo));
      html += '<div class="azione'+((a.facoltativa || tuttiBloccati)?' facoltativa':'')+(a.sconsigliata?' sconsigliata':'')+'" data-chiave="'+escapeHtml(chiaveAzione(a))+'">';
      html += '  <div class="azione-main">';
      const conSimbolo = modoPriorita && a.livello >= 1 && a.livello <= 4;   // la priorità 4 ha lo stesso simbolo in azzurro
      html += '    <div class="azione-testo'+(conSimbolo?' con-prio':'')+'">'+(conSimbolo ? iconaPriorita(a.livello) : '')+escapeHtml(a.testo)+'</div>';
      if(!a.senza_percentuale){
        html += '    <div class="azione-meta">';
        html += '      <span class="tag">'+escapeHtml(a.parametro)+'</span>';
        html += '    </div>';
      }
      if(a.notes.length || noteLimite.length){
        const secondarie = a.notes.filter(n=>n.tipo==='pista-secondaria' && !hoisted.includes(n.text)).map(n=>n.text);
        const altre = a.notes.filter(n=> n.tipo!=='pista-secondaria' && !(n.tipo==='pista' && hoisted.includes(n.text)) ).map(n=>n.text).concat(noteLimite);
        if(secondarie.length){
          html += '    '+htmlElencoNote('azione-note-pista', secondarie);
        }
        if(altre.length){
          html += '    '+htmlElencoNote('azione-note', altre);
        }
      }
      notePista.forEach(n=>{
        html += '    <button type="button" class="nota-btn" data-cambi="'+escapeHtml(n.bottone.cambi)+'">'+escapeHtml(n.bottone.testo)+'</button>';
      });
      if(a.sconsigliata){
        html += '    <div class="azione-warn">⚠ '+escapeHtml(a.avvertenzaTesto)+'</div>';
      }
      html += '  </div>';
      if(!a.senza_percentuale){
        html += '  <div class="azione-perc">';
        if(fisso){
          const m = fisso.mov;
          if(m && m.bloccato){
            html += '<span class="perc-limite">al limite</span>';
          } else {
            if(fisso.vecchio){ html += '<span class="perc-old">'+fisso.vecchio+'</span>'; }
            html += htmlQuantita('perc-'+a.percentuale, fisso.testo, m);
            if(m) html += '<small class="perc-reale">'+escapeHtml(testoDaA(m))+'</small>';
            else if(fisso.click) html += '<small class="perc-reale">'+escapeHtml(fisso.click)+'</small>';
          }
        } else if(assi){
          assi.forEach(q=>{
            html += '<div class="perc-asse"><span class="perc-asse-nome">'+q.label+'</span>';
            if(q.mov && q.mov.bloccato){
              html += '<span class="perc-limite">al limite</span>';
            } else {
              html += htmlQuantita('perc-'+a.percentuale, q.segno+(q.mov ? q.mov.applicato : q.click)+' click', q.mov);
              if(q.mov) html += '<small class="perc-reale">'+escapeHtml(testoDaA(q.mov))+'</small>';
              else if(q.valore) html += '<small class="perc-reale">'+escapeHtml(q.valore)+'</small>';
            }
            html += '</div>';
          });
        } else if(reale){
          const m = reale.mov;
          if(m && m.bloccato){
            html += '<span class="perc-limite">al limite</span>';
          } else {
            if(a.cambiata && reale.clickOriginale !== reale.click){ html += '<span class="perc-old">'+reale.segno+reale.clickOriginale+'</span>'; }
            html += htmlQuantita('perc-'+a.percentuale, reale.segno+(m ? m.applicato : reale.click)+' click', m);
            if(m) html += '<small class="perc-reale">'+escapeHtml(testoDaA(m))+'</small>';
            else if(reale.valore) html += '<small class="perc-reale">'+escapeHtml(reale.valore)+'</small>';
          }
        } else {
          if(a.cambiata){ html += '<span class="perc-old">'+a.percentualeOriginale+'</span>'; }
          html += '<span class="perc-'+a.percentuale+'">'+a.percentuale+'</span>';
        }
        html += '  </div>';
      }
      html += '</div>';
    });
    html += inTendina ? '</div></div></div>' : '</div>';
  });

  if(bloccate.length){
    html += '<div class="tier tier-facolt tier-limite'+(limiteAperto?' aperto':'')+'"><button type="button" class="facolt-testa" aria-expanded="'+(limiteAperto?'true':'false')+'">'
          + '<b>Già al limite</b><span class="facolt-n">'+bloccate.length+'</span><svg viewBox="0 0 12 8" width="11" height="8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5 6 6l4.5-4.5"/></svg></button>'
          + '<div class="facolt-corpo"><div class="facolt-corpo-in"><p class="tier-desc">Consigli che qui non servono: il tuo valore è già al limite nella direzione consigliata.</p>';
    bloccate.forEach(({ a, mv })=>{
      const note = mv.movs.map(([pre, m]) => pre + 'il tuo valore (' + m.da + ') è già al ' + (m.pratico != null ? 'minimo consigliato per questa auto (sotto ' + m.pratico + ' è inguidabile)' : m.verso + ' del range'));
      html += '<div class="azione facoltativa"><div class="azione-main"><div class="azione-testo">'+escapeHtml(a.testo)+'</div>'
            + '<div class="azione-meta"><span class="tag">'+escapeHtml(a.parametro)+'</span></div>'
            + htmlElencoNote('azione-note', note) + '</div><div class="azione-perc"><span class="perc-limite">al limite</span></div></div>';
    });
    html += '</div></div></div>';
  }

  if(seguiti.size){
    html += '<div class="ripresenta"><span>' + (tuttiSeguiti ? 'Hai applicato tutti i consigli di questa lista.' : 'Hai applicato ' + seguiti.size + (seguiti.size === 1 ? ' consiglio.' : ' consigli.')) + '</span>'
          + '<button type="button" class="ripresenta-btn">Il problema si ripresenta</button></div>';
  }

  html += htmlReport();
  content.innerHTML = html;
  renderPannelloSetup(computed);
}

function renderResultsGomme(empty, content){
  const selezionate = Object.keys(state.gomme).filter(k => state.gomme[k]);
  if(!selezionate.length){
    empty.style.display='block'; content.style.display='none';
    empty.textContent = 'Seleziona almeno una gomma qui sopra (Alta o Bassa) per vedere i consigli.';
    return;
  }
  empty.style.display='none'; content.style.display='block';

  let html = '<div class="principio"><b>Attenzione:</b> ' + escapeHtml(DATA.temperatura_gomme.nota_bilanciamento) + '</div>';

  selezionate.forEach(key=>{
    const direzione = state.gomme[key];
    const azioni = DATA.temperatura_gomme[direzione==='alta' ? 'troppo_alta' : 'troppo_bassa'].azioni;
    html += '<div class="gomma-risultato">';
    html += '  <div class="gomma-risultato-titolo">' + escapeHtml(WHEEL_LABELS_LUNGHI[key]) + ' — <span class="gomma-dir-' + direzione + '">' + (direzione==='alta' ? 'troppo alta' : 'troppo bassa') + '</span></div>';
    html += '  <ul class="gomma-azioni">';
    azioni.forEach(a=>{ html += '<li>' + escapeHtml(a.testo) + '</li>'; });
    html += '  </ul>';
    html += '</div>';
  });

  content.innerHTML = html;
}

function diagnosiZonaGomma(o, m, i){
  const s = DATA.temperatura_gomme_avanzata.soglie;
  const zone = { interna:i, centro:m, esterna:o };
  const min = Math.min(o,m,i), max = Math.max(o,m,i), media = (o+m+i)/3, gradiente = max-min;
  let livelloDistrib = gradiente > s.gradiente_accettabile ? 'non_uniforme' : (gradiente > s.gradiente_ottima ? 'accettabile' : 'ottima');
  let caso = null;
  let tendenza = null;
  if(livelloDistrib !== 'ottima'){
    // il caso dominante (e i relativi consigli) vale sia per "accettabile" che per "non uniforme":
    // anche dentro al range di sicurezza, una zona nettamente più calda ha comunque una causa precisa
    const ordinate = Object.entries(zone).sort((a,b)=> b[1]-a[1]);
    if(ordinate[0][1] - ordinate[1][1] >= s.zona_dominante){
      caso = ordinate[0][0];
    }
  } else {
    // dentro "ottima" il margine è piccolo, ma una tendenza residua (esterna o centro più calde)
    // vale comunque una nota leggera, non un comando: l'interna più calda non si segnala, è la norma.
    // confronto diretto, non "primo vs secondo" come nei casi grossi: esterna vs interna, centro vs le altre due
    if(o - i >= s.tendenza_ottima){
      tendenza = 'esterna';
    } else if(m - Math.max(o,i) >= s.tendenza_ottima){
      tendenza = 'centro';
    }
  }
  const troppoBassa = o < s.range_min || m < s.range_min || i < s.range_min || media < s.range_min;
  const troppoAlta = o > s.range_max || m > s.range_max || i > s.range_max || media > s.range_max;
  return { o, m, i, min, max, media, gradiente, livelloDistrib, caso, tendenza, troppoBassa, troppoAlta };
}

function renderResultsGommeAvanzate(empty, content){
  if(state.gommeTipo !== 'slick'){
    empty.style.display='block'; content.style.display='none';
    empty.textContent = "L'analisi avanzata è disponibile per ora solo per le gomme Slick.";
    return;
  }
  const dati = state.gommeAvanzate;
  const compilate = Object.keys(dati).filter(k => dati[k].o!=='' && dati[k].m!=='' && dati[k].i!=='');
  if(!compilate.length){
    empty.style.display='block'; content.style.display='none';
    empty.textContent = "Inserisci le tre temperature (O, M, I) di almeno una gomma qui sopra per vedere l'analisi.";
    return;
  }
  empty.style.display='none'; content.style.display='block';

  const AV = DATA.temperatura_gomme_avanzata;
  const diagnosi = {};
  compilate.forEach(k=> diagnosi[k] = diagnosiZonaGomma(parseFloat(dati[k].o), parseFloat(dati[k].m), parseFloat(dati[k].i)));

  let html = '<div class="principio">Rileva le temperature ai box dopo 4-5 giri costanti, quando la gomma ha raggiunto una condizione di lavoro stabile: misurazioni prese prima o dopo non sono affidabili.</div>';
  compilate.forEach(key=>{
    const d = diagnosi[key];
    html += '<div class="gomma-risultato">';
    html += '  <div class="gomma-risultato-titolo">' + escapeHtml(WHEEL_LABELS_LUNGHI[key]) + '</div>';
    html += '  <div class="gomma-av-riepilogo">O ' + d.o + '° · M ' + d.m + '° · I ' + d.i + '°'
          + ' — media ' + d.media.toFixed(1) + '°, gradiente ' + d.gradiente.toFixed(1) + '°</div>';

    // quando una zona domina ED è anche fuori dal range sano, distribuzione e temperatura assoluta
    // interagiscono: l'esterna calda spiega (e precede) la pressione alta; il centro caldo ribalta
    // la direzione della pressione invece di sommarsi ad essa
    const fuoriRange = d.troppoAlta || d.troppoBassa;
    const esternaECalda = d.caso==='esterna' && d.troppoAlta;
    // qui non serve lo stesso margine della segnalazione standalone: basta che il centro sia la zona
    // più calda delle tre perché la stessa causa (sovra-pressione) spieghi sia questo sia il "troppo calda"
    const centroECalda = d.troppoAlta && d.m > d.o && d.m > d.i;

    // 1) distribuzione (sempre mostrata, a tre livelli)
    html += '  <div class="gomma-av-distrib gomma-av-' + d.livelloDistrib + '">' + escapeHtml(AV.distribuzione[d.livelloDistrib]) + '</div>';
    if(d.caso && !esternaECalda){
      const c = AV.distribuzione.casi[d.caso];
      html += '  <div class="gomma-av-problema">' + escapeHtml(c.problema) + '</div>';
      html += '  <ul class="gomma-av-consigli">';
      c.consigli.forEach(testo=> html += '<li>' + escapeHtml(testo) + '</li>');
      html += '  </ul>';
    }
    if(d.tendenza){
      html += '  <div class="gomma-av-tendenza">' + escapeHtml(AV.distribuzione.tendenze[d.tendenza]) + '</div>';
    }

    if(esternaECalda){
      // la causa (camber) precede l'effetto (pressione/toe/duct): un'unica lista 1-4, non due blocchi separati.
      // il brake duct qui dentro compare solo se l'altra gomma dello stesso asse NON è anch'essa calda:
      // altrimenti se ne occupa già, una volta sola, la sezione "Brake duct per asse" più sotto
      const partnerAsse = { ant_sx:'ant_dx', ant_dx:'ant_sx', post_sx:'post_dx', post_dx:'post_sx' }[key];
      const partnerCondivide = diagnosi[partnerAsse] && diagnosi[partnerAsse].troppoAlta;
      html += '  <div class="gomma-av-problema">' + escapeHtml(AV.distribuzione.casi.esterna.problema) + '</div>';
      const unificati = [
        { livello:1, testo:'Aumenta camber negativo', percentuale:'lieve' },
        { livello:2, testo:'Aumenta la pressione', percentuale:'lieve' },
        { livello:3, testo:'Riduci il toe', percentuale:'lieve' }
      ];
      if(!partnerCondivide){
        unificati.push({ livello:4, testo:"Aumenta l'apertura del brake duct dell'asse corrispondente", percentuale:'lieve' });
      }
      unificati.forEach(cc=>{
        html += '  <div class="azione"><div class="azione-main">';
        html += '    <div class="azione-testo con-prio">' + iconaPriorita(cc.livello) + escapeHtml(cc.testo) + '</div>';
        html += '  </div><div class="azione-perc"><span class="perc-' + cc.percentuale + '">' + cc.percentuale + '</span></div></div>';
      });
    } else {
      // 2) temperatura assoluta (pressione/toe per singola ruota; il brake duct si mostra per asse più sotto)
      ['troppo_bassa','troppo_alta'].forEach(tipo=>{
        const flag = tipo==='troppo_bassa' ? d.troppoBassa : d.troppoAlta;
        if(!flag) return;
        const a = AV.assoluta[tipo];
        html += '  <div class="gomma-av-problema">' + escapeHtml(a.problema) + '</div>';
        a.consigli.filter(cc=>!cc.asse).forEach(cc=>{
          // il centro che domina spiega da solo la sovra-pressione: non ripetere "aumenta pressione"
          if(centroECalda && tipo==='troppo_alta' && /pressione/.test(cc.testo)){
            // se il blocco distribuzione non ha già mostrato "riduci la pressione" (perché il centro non
            // superava la propria soglia standalone), lo si aggiunge comunque qui: la pressione va
            // indicata in una sola direzione, mai lasciata assente
            if(d.caso !== 'centro' && d.tendenza !== 'centro'){
              html += '  <div class="azione"><div class="azione-main">';
              html += '    <div class="azione-testo con-prio">' + iconaPriorita(cc.livello) + 'Riduci la pressione della gomma</div>';
              html += '  </div><div class="azione-perc"><span class="perc-lieve">lieve</span></div></div>';
            }
            return;
          }
          html += '  <div class="azione"><div class="azione-main">';
          html += '    <div class="azione-testo con-prio">' + iconaPriorita(cc.livello) + escapeHtml(cc.testo) + '</div>';
          html += '  </div><div class="azione-perc"><span class="perc-' + cc.percentuale + '">' + cc.percentuale + '</span></div></div>';
        });
      });
    }

    html += '</div>';
  });

  // 3) brake duct per asse, solo se entrambe le ruote dello stesso asse condividono la stessa tendenza
  const assi = [['ant_sx','ant_dx','anteriori'], ['post_sx','post_dx','posteriori']];
  const ductHtml = [];
  assi.forEach(([sx,dx,labelAsse])=>{
    const dSx = diagnosi[sx], dDx = diagnosi[dx];
    if(!dSx || !dDx) return;
    ['troppo_bassa','troppo_alta'].forEach(tipo=>{
      const flagSx = tipo==='troppo_bassa' ? dSx.troppoBassa : dSx.troppoAlta;
      const flagDx = tipo==='troppo_bassa' ? dDx.troppoBassa : dDx.troppoAlta;
      if(flagSx && flagDx){
        const testo = AV.assoluta[tipo].asse_testo.replace('{asse}', labelAsse);
        ductHtml.push('<div class="azione"><div class="azione-main"><div class="azione-testo con-prio">' +
          iconaPriorita(1) + escapeHtml(testo) + '</div></div><div class="azione-perc"><span class="perc-lieve">lieve</span></div></div>');
      }
    });
  });
  if(ductHtml.length){
    html += '<div class="gomma-risultato"><div class="gomma-risultato-titolo">Brake duct (per asse)</div>' + ductHtml.join('') + '</div>';
  }

  content.innerHTML = html;
}

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function renderTyres(){
  const grid = document.getElementById('tyre-grid');
  grid.innerHTML = '';
  const labels = { asciutto_caldo:'Asciutto, caldo', asciutto_freddo:'Asciutto, freddo', wet:'Pioggia (wet)', umido:'Pista umida' };
  DATA.pressioni_temperature_gomme.forEach(t=>{
    const card = el('div','tyre-card tyre-'+t.condizione);
    card.appendChild(el('h4', null, labels[t.condizione] || t.condizione));
    const val = el('div','val');
    val.innerHTML = t.pressione_psi.min + (t.pressione_psi.min!==t.pressione_psi.max ? '–'+t.pressione_psi.max : '') + ' PSI<br>' +
                     t.temperatura_c.min + '–' + t.temperatura_c.max + ' °C<br>' + escapeHtml(t.nota);
    card.appendChild(val);
    grid.appendChild(card);
  });
}

function renderPrincipioBanner(){
  const banner = document.getElementById('principio-banner');
  const testoPrincipio = DATA.meta.principio_diagnosi || '';   // il testo continuava dopo "Prima di intervenire:" (minuscolo): ora è sotto il titolo, quindi la prima lettera è maiuscola
  // chiuso di default: si vede solo "Prima di intervenire" con la freccetta, il testo si apre con un clic (altezza animata con grid 0fr→1fr)
  banner.innerHTML = '<div class="inner"><button type="button" class="principio-testa" aria-expanded="false" aria-controls="principio-corpo">'
    + '<b>Prima di intervenire</b><svg viewBox="0 0 12 8" width="11" height="8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5 6 6l4.5-4.5"/></svg></button>'
    + '<div class="principio-corpo" id="principio-corpo"><div class="principio-corpo-in"><p>' + escapeHtml(testoPrincipio.charAt(0).toUpperCase() + testoPrincipio.slice(1)) + '</p></div></div></div>';
  const testa = banner.querySelector('.principio-testa');
  testa.addEventListener('click', ()=>{
    const apri = !banner.classList.contains('aperto');
    banner.classList.toggle('aperto', apri);
    testa.setAttribute('aria-expanded', apri ? 'true' : 'false');
  });
}

function renderCarattereNaturale(){
  const box = document.getElementById('carattere-naturale');
  const def = PROBLEMI.find(p=>p.id===state.problema);
  const autoInfo = getAutoInfo(state.auto);
  const sintomo = def ? def.sintomo : null;
  if(!def || !autoInfo || !state.fase || !sintomo || !(sintomo==='sottosterzo' || sintomo==='sovrasterzo') || !isNaturalTendency(state.fase, sintomo, autoInfo.layout)){
    box.classList.remove('visible'); box.innerHTML=''; return;
  }
  box.innerHTML = "Carattere naturale di un'auto a motore " + autoInfo.layout + ": l'auto tende già in questa direzione anche senza modifiche.";
  box.classList.add('visible');
}

const SLOW = 1.25; // stesso moltiplicatore di --slow in style.css
// Fa partire la cascata d'ingresso dei bottoni di un passo e la toglie a fine animazione
function markEntering(step, delayMs){
  step.style.setProperty('--d', delayMs + 'ms');
  step.classList.add('entering');
  clearTimeout(step._enteringTimer);
  step._enteringTimer = setTimeout(()=> step.classList.remove('entering'), (delayMs + 1300) * SLOW);
}

// Mostra/nasconde un passo con animazione; `entering` serve solo a far entrare i bottoni a cascata alla prima comparsa
function setStepVisible(step, on){
  const was = step.classList.contains('visible');
  if(on === was) return;
  if(on){
    markEntering(step, 0);
  } else {
    step.classList.remove('entering');
  }
  step.classList.toggle('visible', on);
}

// Con la casella «Descrivilo con parole tue» in uso (modalitaTesto) i bottoni spariscono: tornano, con la stessa animazione degli altri
// passi, solo per ciò che il testo non ha detto (problema non capito, fase o domanda mancanti). Il tipo di curva resta nascosto.
// Di base c'è solo la barra della chat: i bottoni compaiono se l'utente preme «Oppure scegli con i bottoni» (bottoniAperti)
// o se riprende una scelta già salvata.
let bottoniAperti = false;
function bottoniVisibili(){
  if(!modalitaTesto) return bottoniAperti ? { problema:true, fase:true, velocita:true, sottocaso:true } : { problema:false, fase:false, velocita:false, sottocaso:false };
  if(!esitoTesto) return { problema:false, fase:false, velocita:false, sottocaso:false };
  if(ORDINE_FASE_PRIMA){
    // prima la fase: se il testo non ha detto il problema tornano i due livelli; se il problema è una curva e manca la fase, solo la fase
    const def = PROBLEMI.find(p=>p.id===state.problema);
    const nonCapito = esitoTesto.tipo === 'nonCapito';
    return { problema:nonCapito, fase: nonCapito || !!(def && def.needsFase && !state.fase), velocita:false, sottocaso: !state.sottocaso };
  }
  return { problema: esitoTesto.tipo === 'nonCapito' || (esitoTesto.tipo !== 'candidati' && !state.problema),
           fase: !state.fase, velocita:false, sottocaso: !state.sottocaso };
}
function updateFaseVisibility(){
  const def = PROBLEMI.find(p=>p.id===state.problema);
  const needsFase = !!(def && def.needsFase);
  const vis = bottoniVisibili();
  if(ORDINE_FASE_PRIMA){
    const g = gruppoAttivo();
    setStepVisible(document.getElementById('fase-step'), vis.fase);
    setStepVisible(document.getElementById('problema-step'), vis.problema && !!g && g !== 'frenata');
  } else {
    setStepVisible(document.getElementById('problema-step'), vis.problema);
    setStepVisible(document.getElementById('fase-step'), needsFase && vis.fase);
  }
  setStepVisible(document.getElementById('velocita-step'), needsFase && !!state.fase && vis.velocita);
  if(!needsFase) state.velocita_curva = '';
  setStepVisible(document.getElementById('gomme-step'), !!(def && def.temperatura));
  setStepVisible(document.getElementById('sottocaso-step'), !!(def && def.sottocasi) && vis.sottocaso);
  const apri = document.getElementById('bottoni-apri');
  if(apri){
    const aperti = bottoniAperti && !modalitaTesto;
    apri.textContent = aperti ? 'Nascondi i bottoni' : 'Oppure scegli con i bottoni';
    apri.classList.toggle('aperto', aperti);
  }
  // il riquadro dei bottoni (blocco a sé sotto la chat) si apre in altezza quando dentro c'è almeno un livello visibile
  const wrap = document.getElementById('bottoni-wrap');
  if(wrap) wrap.classList.toggle('aperto', !!wrap.querySelector('.substep.visible'));
}

// Le schede delle gomme (e l'icona dell'auto) entrano a cascata quando compare la sezione e quando si passa
// da modifiche base ad avanzate; negli aggiornamenti dal vivo (tocco su Alta/Bassa) la griglia non si anima.
let gommeAnimKey = null;
function animaGriglia(){
  const def = PROBLEMI.find(p=>p.id===state.problema);
  const key = (def && def.temperatura) ? state.gommeModalita : null;
  if(key && key !== gommeAnimKey){
    const g = document.getElementById('wheel-grid');
    const q = s => g.querySelector(s);
    cascadeIn([q('.wheel-card.lf'), q('.wheel-card.rf'), q('.wheel-car'), q('.wheel-card.lr'), q('.wheel-card.rr')].filter(Boolean));
  }
  gommeAnimKey = key;
}

function render(){
  showResults = false;
  renderCondizioniChoices();
  renderProblemaChoices();
  updateFaseVisibility();
  renderFaseChoices();
  renderSottocasoChoices();
  renderVelocitaChoices();
  renderGommeModalitaChoices();
  renderWheelGrid();
  animaGriglia();
  renderCategoriaChoices();
  renderPreferenzaChoices();
  renderCarattereNaturale();
  renderResults();
  disegnaEsito(document.getElementById('setup-esito'));
  aggiornaBarreAero();
  aggiornaHintPista();
  aggiornaEsitoTesto();
  syncResultsGlow();
}

// Descrizioni sotto pista e auto: chip e testi scendono a cascata dopo la selezione
function revealInfo(ids){
  const targets = [];
  ids.forEach(id=>{
    const box = document.getElementById(id);
    if(!box || !box.classList.contains('visible')) return;
    box.querySelectorAll('.info-box-tags .chip, .info-note, .hint-text, .context-chips .chip, .pista-card, .pc-el').forEach(t=>{ if(!t.dataset.morph) targets.push(t); });
  });
  cascadeIn(targets);
}
// Cascata con rimbalzo su un elenco di elementi (classe .dv, tolta a fine animazione)
function cascadeIn(targets){
  targets.forEach((t, i)=>{ t.style.setProperty('--i', i); t.classList.add('dv'); });
  setTimeout(()=> targets.forEach(t=>{ t.classList.remove('dv'); t.style.removeProperty('--i'); }),
             (60 + targets.length * 65 + 800) * SLOW);
}

// Uscita: l'animazione opposta a quella di comparsa (rvIn). Quando si sceglie un'altra pista, auto o condizione, ciò che era
// mostrato esce a cascata in ordine inverso (stesso rimbalzo, al contrario) e solo dopo compare il nuovo, con la sua cascata.
// Una richiesta nuova annulla quella ancora in corso (conta l'ultima).
let uscitaToken = 0;
function bersagliUscita(box){
  if(box.id === 'condizioni-info') return [box].concat(Array.from(box.querySelectorAll('.cond-dato, .cond-perche')));
  return Array.from(box.querySelectorAll('.info-box-tags .chip, .info-note, .hint-text, .context-chips .chip, .pista-card, .pc-el'));
}
function uscitaInfo(ids, dopo){
  const mio = ++uscitaToken;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const targets = [];
  ids.forEach(id=>{
    const box = document.getElementById(id);
    if(box && box.classList.contains('visible') && box.innerHTML.trim()) targets.push(...bersagliUscita(box));
  });
  if(reduce || !targets.length){ dopo(); return; }
  targets.reverse().forEach((t, i)=>{ t.classList.remove('dv'); t.style.setProperty('--i', i); t.classList.add('dv-out'); });
  setTimeout(()=>{ if(mio === uscitaToken) dopo(); }, (targets.length * 15 + 200) * SLOW);
}

// La luce del bottone "Mostra i consigli" viaggia fino al pannello dei consigli e ne diventa il bordo luminoso;
// quando i consigli si nascondono (render) torna nel bottone.
let resultsGlow = null, resultsGlowOpen = false;
// Punto di partenza della luce: il bottone «Mostra i consigli» o, se i consigli li ha fatti partire la chat, la scheda della chat
// (con il suo raggio, così sembra che i consigli escano da lì).
function ctaRectInResults(origine){
  const el0 = document.getElementById(origine === 'chat' ? 'blocco-problema' : 'show-btn');   // dalla chat: il riquadro luminoso intero
  const b = el0.getBoundingClientRect();
  const panel = document.getElementById('results');
  const r = panel.getBoundingClientRect();
  const out = { left:b.left - r.left - panel.clientLeft, top:b.top - r.top - panel.clientTop, width:b.width, height:b.height };
  out.raggio = getComputedStyle(el0.querySelector('.testo-box') || el0).borderTopLeftRadius;   // la luce parte con la forma di chi la manda (bottone a pillola, blocco della chat)
  return out;
}
function setGlowRect(g, rect){
  if(!rect){ g.style.left = g.style.top = g.style.width = g.style.height = g.style.borderRadius = ''; return; }
  g.style.borderRadius = rect.raggio || '';
  g.style.left = rect.left+'px'; g.style.top = rect.top+'px';
  g.style.width = rect.width+'px'; g.style.height = rect.height+'px';
}
// consigli che entrano a cascata con rimbalzo: solo alla prima comparsa, non negli aggiornamenti dal vivo
function revealResults(){
  const content = document.getElementById('results-content');
  const empty = document.getElementById('results-empty');
  const targets = [];
  if(empty.style.display !== 'none') targets.push(empty);
  Array.from(content.children).forEach(c=>{
    if(c.classList.contains('tier')) targets.push(...c.children); else targets.push(c);
  });
  targets.forEach((t, i)=>{ t.style.setProperty('--i', Math.min(i, 14)); t.classList.add('rv'); });
  // durata totale della cascata: ritardo dell'ultimo elemento (max 14 passi) + durata della sua animazione
  const total = (320 + Math.min(Math.max(targets.length - 1, 0), 14) * 65 + 800) * SLOW;
  setTimeout(()=> targets.forEach(t=>{ t.classList.remove('rv'); t.style.removeProperty('--i'); }), total);
  return total;
}
function syncResultsGlow(origine){
  if(!resultsGlow || showResults === resultsGlowOpen) return;
  resultsGlowOpen = showResults;
  const g = resultsGlow, btn = document.getElementById('show-btn');
  clearTimeout(g._offTimer); clearTimeout(g._settleTimer);
  if(showResults){
    g.classList.remove('settle');
    g.classList.add('no-anim'); g.classList.remove('expanded'); g.classList.add('on');
    g._origine = origine === 'chat' ? 'chat' : '';
    setGlowRect(g, ctaRectInResults(g._origine));
    void g.offsetWidth;
    g.classList.remove('no-anim'); setGlowRect(g, null); g.classList.add('expanded');
    btn.classList.add('sent');
    const cascataMs = revealResults();
    // il bordo pulsa più forte e si spegne in modo da finire insieme alla cascata dei consigli
    // (ma non prima di essere arrivato sul pannello: 0,75s·SLOW)
    const settleMs = 900 * SLOW;
    g._settleTimer = setTimeout(()=> g.classList.add('settle'), Math.max(750 * SLOW, cascataMs - settleMs));
  } else {
    btn.classList.remove('sent');
    if(g.classList.contains('settle')){
      // già spento: niente viaggio di ritorno, si riporta solo nello stato di partenza
      g.classList.add('no-anim'); g.classList.remove('expanded', 'on', 'settle'); setGlowRect(g, null);
      void g.offsetWidth; g.classList.remove('no-anim');
    } else {
      g.classList.remove('expanded');
      setGlowRect(g, ctaRectInResults(g._origine));
      g._offTimer = setTimeout(()=> g.classList.remove('on'), 450 * SLOW);
    }
  }
}

// ---- Calcolatore carburante ----
// Giri = durata ÷ tempo sul giro, SEMPRE arrotondati per eccesso (anche 12,1 giri vuol dire 13: il giro in corso a fine tempo si finisce).
// Due risultati: "sicuro" con il consumo indicato dal gioco, "rischioso" con il consumo reale più basso (RISPARMIO_RISCHIOSO). I litri si
// impostano interi nel gioco, quindi si arrotondano per eccesso. Il giro di formazione non si conta (è solo l'ultima curva). Niente soste.
// Durata e tempo sul giro si scrivono in riquadri separati (ore | minuti, minuti | secondi . decimali): finito un riquadro si passa al successivo.
const RISPARMIO_RISCHIOSO = 0.05;
const num = t => { const n = parseInt(String(t || '').trim(), 10); return isFinite(n) ? n : 0; };
function leggiNumero(t){
  const n = parseFloat(String(t).trim().replace(',', '.'));
  return isFinite(n) ? n : null;
}
function calcolaCarburante(durataSec, giroSec, consumo){
  const giriEsatti = durataSec / giroSec;
  const giri = Math.ceil(giriEsatti - 1e-9);   // il margine evita che 60 min / 1:00 diano 61 per un errore di virgola mobile
  const sicuro = giri * consumo, rischioso = giri * consumo * (1 - RISPARMIO_RISCHIOSO);
  return { giri, litriSicuro:Math.ceil(sicuro - 1e-9), litriRischioso:Math.ceil(rischioso - 1e-9) };
}
const CAPACITA_SERBATOIO = 120;   // litri, uguale per tutte le auto (indicato da Vale)
function avvisoSerbatoio(r){
  const sopra = [];
  if(r.litriSicuro > CAPACITA_SERBATOIO) sopra.push('sicuro');
  if(r.litriRischioso > CAPACITA_SERBATOIO) sopra.push('rischioso');
  if(!sopra.length) return '';
  const quale = sopra.length === 2 ? 'Entrambi i valori superano' : 'Il valore ' + sopra[0] + ' supera';
  return '<div class="fuel-avviso"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3.2 22 20.5H2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 9.5v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17.4" r="1.2" fill="currentColor"/></svg><span>' + quale + ' la capacità massima del serbatoio (' + CAPACITA_SERBATOIO + ' litri): serve almeno una sosta per rifornire.</span></div>';
}
function renderCarburante(){
  const out = document.getElementById('fuel-out');
  const c = state.carburante;
  const nGiri = num(c.giri.n);
  document.getElementById('fuel-campo-giro').classList.toggle('disattivo', nGiri > 0);   // con i giri scritti il tempo sul giro non serve
  const durata = num(c.durata.h) * 3600 + num(c.durata.m) * 60;
  const decimali = c.giro.d ? Number('0.' + c.giro.d) : 0;
  const giro = num(c.giro.m) * 60 + num(c.giro.s) + decimali;
  const consumo = leggiNumero(c.consumo);
  const vuoto = !c.durata.h && !c.durata.m && !c.giri.n && !c.giro.m && !c.giro.s && !c.giro.d && !c.consumo;
  if(vuoto){ out.innerHTML = '<div class="fuel-msg">Inserisci la durata della gara (con il tempo sul giro) oppure il numero di giri, e il consumo per giro: ti dico quanti litri mettere.</div>'; return; }
  if(nGiri <= 0 && num(c.giro.s) > 59){ out.innerHTML = '<div class="fuel-msg">I secondi del giro devono essere meno di 60.</div>'; return; }
  const mancano = [];
  if(nGiri <= 0){
    if(!(durata > 0)) mancano.push('la durata della gara o il numero di giri');
    if(!(giro > 0)) mancano.push('il tempo sul giro');
  }
  if(!(consumo > 0)) mancano.push('il consumo per giro');
  if(mancano.length){ out.innerHTML = '<div class="fuel-msg">Manca ' + mancano.join(', ') + '.</div>'; return; }
  const r = nGiri > 0
    ? { giri:nGiri, litriSicuro:Math.ceil(nGiri * consumo - 1e-9), litriRischioso:Math.ceil(nGiri * consumo * (1 - RISPARMIO_RISCHIOSO) - 1e-9) }
    : calcolaCarburante(durata, giro, consumo);
  out.innerHTML = '<div class="fuel-giri">Giri da contare: <b>' + r.giri + '</b></div>'
    + '<div class="fuel-cards">'
    + '<div class="fuel-card"><div class="fuel-card-titolo">Sicuro</div><div class="fuel-card-valore">' + r.litriSicuro + '<small>litri</small></div></div>'
    + '<div class="fuel-card"><div class="fuel-card-titolo">Rischioso</div><div class="fuel-card-valore">' + r.litriRischioso + '<small>litri</small></div></div>'
    + '</div>'
    + avvisoSerbatoio(r);
}
// Riquadri in sequenza: si scrivono solo cifre; quando un riquadro è pieno (o la prima cifra non può essere seguita da un'altra: minuti e
// secondi oltre 59) il cursore passa da solo al riquadro a destra; Backspace su un riquadro vuoto torna a quello a sinistra.
function collegaRiquadri(box, chiave){
  const campi = Array.from(box.querySelectorAll('input.fuel-box'));
  campi.forEach((inp, k)=>{
    inp.value = state.carburante[chiave][inp.dataset.k] || '';
    const max = Number(inp.maxLength);
    const vaA = el2 => { if(el2){ el2.focus(); el2.select(); } };
    inp.addEventListener('focus', ()=> inp.select());
    inp.addEventListener('input', ()=>{
      const v = inp.value.replace(/\D/g, '').slice(0, max);
      inp.value = v;
      state.carburante[chiave][inp.dataset.k] = v;
      saveState(); renderCarburante();
      const troppoGrande = max === 2 && v.length === 1 && Number(v) > 5 && chiave === 'giro';   // secondi: 6-9 non possono avere una seconda cifra
      if(v.length >= max || troppoGrande) vaA(campi[k + 1]);
    });
    inp.addEventListener('keydown', e=>{
      if(e.key === 'Backspace' && !inp.value) vaA(campi[k - 1]);
      else if(e.key === 'ArrowLeft' && inp.selectionStart === 0 && !e.shiftKey) vaA(campi[k - 1]);
      else if(e.key === 'ArrowRight' && inp.selectionStart === inp.value.length && !e.shiftKey) vaA(campi[k + 1]);
      else if([':', '.', ',', ' '].includes(e.key)){ e.preventDefault(); vaA(campi[k + 1]); }
    });
  });
}
function initCarburante(){
  const c = state.carburante;
  // stato salvato da una versione precedente (testo unico): si riparte da vuoto
  if(!c || typeof c.durata !== 'object' || typeof c.giro !== 'object') state.carburante = { durata:{ h:'', m:'' }, giri:{ n:'' }, giro:{ m:'', s:'', d:'' }, consumo:'' };
  if(typeof state.carburante.giri !== 'object') state.carburante.giri = { n:'' };   // stato salvato prima dell'aggiunta del numero di giri
  document.querySelectorAll('.fuel-tempo').forEach(box=> collegaRiquadri(box, box.dataset.campo));
  const cons = document.getElementById('fuel-consumo');
  cons.value = state.carburante.consumo || '';
  cons.addEventListener('input', ()=>{ state.carburante.consumo = cons.value; saveState(); renderCarburante(); });
  renderCarburante();
}
// Il calcolatore si apre in sovraimpressione: la finestra "esce" dal bottone con la calcolatrice e ingrandisce fino al centro (come su iOS),
// mentre il fondo si sfoca; alla chiusura torna nel bottone. Si chiude con la X, un clic sul fondo, Esc o il bottone.
// Finestra in sovraimpressione che si apre dal bottone e vi rientra (animazione stile iOS). Usata dal calcolatore e dalla chat.
// cfg: { btn, overlay, modal, fondo, chiudi:[elementi che chiudono], focus:()=>elemento, nonUniforme } (nonUniforme: la finestra parte
// dalla forma del bottone anche se è molto più larga che alta, come la barra della chat). Ritorna { apri, chiudi, aperta }.
function creaFinestra(cfg){
  const { btn, overlay, modal, fondo } = cfg;
  if(!btn || !overlay || !modal || !fondo) return null;
  let aperto = false, anims = [];
  const ridotto = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || !modal.animate;
  const fermaAnim = () => { anims.forEach(a => a.cancel()); anims = []; };
  // trasformazione che fa coincidere la finestra con il bottone (stesso centro; scala dalla larghezza, o dalle due misure se nonUniforme)
  const daBottone = () => {
    const b = btn.getBoundingClientRect(), m = modal.getBoundingClientRect();
    const sx = b.width / m.width, sy = cfg.nonUniforme ? b.height / m.height : sx;
    const r = parseFloat(getComputedStyle(btn).borderTopLeftRadius) || b.width / 2;   // raggio del bottone, scalato in modo che la finestra ne abbia lo stesso aspetto
    return { transform:'translate(' + (b.left + b.width / 2 - m.left - m.width / 2) + 'px,' + (b.top + b.height / 2 - m.top - m.height / 2) + 'px) scale(' + sx + ', ' + sy + ')', raggio:r / sx + 'px' };
  };
  const raggioFinestra = () => getComputedStyle(modal).borderTopLeftRadius;   // il raggio della finestra viene da --radius-scheda in style.css
  const durata = 620 * SLOW, curva = 'cubic-bezier(.32,.72,0,1)';
  if(cfg.sulPosto) overlay.classList.add('sul-posto');
  // sulPosto: la finestra non va al centro dello schermo ma resta dov'è il bottone (bordo alto e sinistro allineati alla scheda),
  // spostata solo quanto basta per non uscire dallo schermo: sembra che il bottone si sollevi e si ingrandisca. Se è più alta dello schermo scorre l'overlay.
  const posizionaSulPosto = () => {
    modal.style.margin = '0';
    const b = btn.getBoundingClientRect(), m = modal.getBoundingClientRect();
    const W = document.documentElement.clientWidth, H = window.innerHeight;
    const left = Math.max(20, Math.min(m.width >= b.width ? b.left : b.left + b.width / 2 - m.width / 2, W - m.width - 20));   // più larga della scheda: stesso bordo sinistro
    const top = Math.max(20, Math.min(b.top, H - m.height - 20));
    modal.style.margin = top + 'px 0 20px ' + left + 'px';
    overlay.scrollTop = 0;
  };
  const apri = () => {
    if(aperto) return;
    aperto = true;
    fermaAnim();
    overlay.hidden = false;
    document.body.style.overflow = 'hidden';
    btn.setAttribute('aria-expanded', 'true');
    btn.classList.add('nascosto');
    if(cfg.sulPosto) posizionaSulPosto();
    if(!ridotto()){
      const da = daBottone();
      const ombra = cfg.sulPosto ? getComputedStyle(modal).boxShadow : null;   // la finestra «si solleva»: l'ombra cresce insieme alla finestra
      anims.push(modal.animate([
        { transform:da.transform, borderRadius:da.raggio, opacity:0, ...(ombra ? { boxShadow:'0 1px 3px rgba(0,0,0,.12)' } : {}) },
        { opacity:1, offset:.28 },
        { transform:'none', borderRadius:raggioFinestra(), opacity:1, ...(ombra ? { boxShadow:ombra } : {}) }
      ], { duration:durata, easing:curva }));
      anims.push(fondo.animate([{ opacity:0 }, { opacity:1 }], { duration:durata * .8, easing:'ease-out' }));
    }
    const primo = cfg.focus && cfg.focus();
    if(primo) setTimeout(()=>{ if(aperto) primo.focus({ preventScroll:true }); }, ridotto() ? 0 : durata * .7);
  };
  const chiudi = () => {
    if(!aperto) return;
    aperto = false;
    fermaAnim();
    btn.setAttribute('aria-expanded', 'false');
    const fine = () => {
      fermaAnim();
      if(aperto) return;
      overlay.hidden = true;
      document.body.style.overflow = '';
      btn.classList.remove('nascosto');
    };
    if(ridotto()){ fine(); btn.focus({ preventScroll:true }); return; }
    const da = daBottone();
    const a = modal.animate([
      { transform:'none', borderRadius:raggioFinestra(), opacity:1 },
      { opacity:1, offset:.6 },
      { transform:da.transform, borderRadius:da.raggio, opacity:0 }
    ], { duration:durata * .85, easing:curva, fill:'forwards' });
    anims.push(a);
    anims.push(fondo.animate([{ opacity:1 }, { opacity:0 }], { duration:durata * .85, easing:'ease-in', fill:'forwards' }));
    a.onfinish = fine;
    btn.classList.remove('nascosto');   // il bottone ricompare mentre la finestra ci rientra
    btn.focus({ preventScroll:true });
  };
  btn.addEventListener('click', ()=> aperto ? chiudi() : apri());
  (cfg.chiudi || []).forEach(e => e && e.addEventListener('click', chiudi));
  fondo.addEventListener('click', chiudi);
  document.addEventListener('keydown', e=>{ if(e.key === 'Escape' && aperto) chiudi(); });
  return { apri, chiudi, aperta: () => aperto };
}
// TEMPORANEO: finestra con gli appunti di lavoro (stessa apertura del calcolatore)
function initNote(){
  const overlay = document.getElementById('note-overlay');
  if(!overlay) return;
  creaFinestra({
    btn:document.getElementById('note-btn'), overlay, modal:document.getElementById('note-modal'), fondo:document.getElementById('note-fondo'),
    chiudi:[document.getElementById('note-chiudi')], focus: () => document.getElementById('note-chiudi')
  });
}
function initCalcolatrice(){
  const overlay = document.getElementById('fuel-overlay');
  creaFinestra({
    btn:document.getElementById('calc-btn'), overlay, modal:document.getElementById('fuel-modal'), fondo:document.getElementById('fuel-fondo'),
    chiudi:[document.getElementById('fuel-chiudi')],
    focus: () => overlay.querySelector('input.fuel-box')
  });
}

// ---- Casella «Descrivi il problema» ----
// Interprete a regole, senza server né AI: cerca nel testo le frasi di DATA.interprete_testo (nel JSON) e riempie gli stessi
// bottoni che l'utente userebbe a mano (problema, fase, tipo di curva, domanda dei sottocasi). I consigli li dà sempre il motore.
// Se due problemi sono quasi alla pari chiede quale; se non trova niente lo dice e restano i bottoni.
function normalizzaTesto(t){
  return String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9*]+/g, ' ').trim();
}
function fraseToken(frase){
  return normalizzaTesto(frase).split(' ').filter(Boolean).map(w => w.endsWith('*') ? { p:w.slice(0, -1), pre:true } : { p:w });
}
function parolaCorrisponde(tok, w){ return tok.pre ? w.startsWith(tok.p) : w === tok.p; }
// le parole della frase devono comparire in ordine, con al massimo 3 parole in mezzo
function fraseTrovata(tok, parole){
  for(let i = 0; i < parole.length; i++){
    if(!parolaCorrisponde(tok[0], parole[i])) continue;
    let j = i, ok = true;
    for(let k = 1; k < tok.length && ok; k++){
      let t = -1;
      for(let x = j + 1; x <= j + 4 && x < parole.length; x++){ if(parolaCorrisponde(tok[k], parole[x])){ t = x; break; } }
      if(t < 0) ok = false; else j = t;
    }
    if(ok) return true;
  }
  return false;
}
function punteggioFrasi(frasi, parole){
  let s = 0;
  (frasi || []).forEach(f => { const tok = fraseToken(f); if(tok.length && fraseTrovata(tok, parole)) s += 1 + tok.length; });
  return s;
}
function classificaTesto(gruppo, parole){
  return Object.keys(gruppo || {}).map(id => ({ id, s:punteggioFrasi(gruppo[id], parole) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
}
// Nomi e sinonimi delle curve (acc-curve-piste.json) come frasi del tipo di curva: «alla Roggia», «in Parabolica» valgono «curva lenta/media/veloce»
const TIPO_CURVA_A_FASCIA = { lenta:'bassa', media:'media', veloce:'alta' };
function frasiNomiCurve(){
  const out = { bassa:[], media:[], alta:[] };
  if(!CURVE_PISTE || !CURVE_PISTE.piste) return out;
  Object.values(CURVE_PISTE.piste).forEach(pista => (pista.curve || []).forEach(c => {
    const fascia = TIPO_CURVA_A_FASCIA[c.tipo];
    if(!fascia || !(c.tecnica_guida && c.tecnica_guida.length)) return;   // solo le piste già compilate: le bozze di Imola e Misano hanno sinonimi ambigui (es. «misano», «prima variante»)
    [c.nome].concat(c.sinonimi || []).forEach(n => { if(n) out[fascia].push(n); });
  }));
  return out;
}
// Curve della pista scelta con la tecnica scritta (acc-curve-piste.json): la chat le propone dopo aver capito il problema
function curveDellaPista(){
  const v = CURVE_PISTE && CURVE_PISTE.piste && CURVE_PISTE.piste[state.pista];
  return v ? (v.curve || []).filter(c => TIPO_CURVA_A_FASCIA[c.tipo] && c.tecnica_guida && c.tecnica_guida.length) : [];
}
// la curva scelta vale solo se il problema è di curva e se il tipo coincide con la velocità impostata
function curvaScelta(){
  const def = PROBLEMI.find(p => p.id === state.problema);
  if(!state.curva || !def || !def.needsFase) return null;
  const c = curveDellaPista().find(x => x.nome === state.curva);
  return c && TIPO_CURVA_A_FASCIA[c.tipo] === state.velocita_curva ? c : null;
}
// proposte: se il tipo è noto solo le curve di quel tipo; senza tipo tutte, ma solo se non sono troppe
const MAX_CURVE_SENZA_TIPO = 8;
function curveProposte(){
  const tutte = curveDellaPista();
  if(state.velocita_curva) return tutte.filter(c => TIPO_CURVA_A_FASCIA[c.tipo] === state.velocita_curva);
  return tutte.length <= MAX_CURVE_SENZA_TIPO ? tutte : [];
}
function curvaDaChiedere(){
  const def = PROBLEMI.find(p => p.id === state.problema);
  return !!(def && def.needsFase && !curvaScelta() && curveProposte().length);
}
// curva nominata nel testo («alla Roggia»): solo tra quelle della pista scelta, e solo se una sola prevale
function curvaNominata(parole){
  const p = curveDellaPista().map(c => ({ c, s:punteggioFrasi([c.nome].concat(c.sinonimi || []), parole) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  return p.length && (p.length === 1 || p[0].s > p[1].s) ? p[0].c : null;
}
// forzato = problema scelto dall'utente tra i candidati
function interpretaTesto(testo, forzato){
  const R = DATA.interprete_testo;
  const out = { problema:null, candidati:[], fase:null, fasiMultiple:false, velocita:'', curva:'', sottocaso:null };
  const parole = normalizzaTesto(testo).split(' ').filter(Boolean);
  if(!R || !parole.length) return out;
  const pt = classificaTesto(R.problemi, parole);
  if(forzato) out.problema = forzato;
  else if(pt.length === 1 || (pt.length > 1 && pt[0].s - pt[1].s >= 2)) out.problema = pt[0].id;
  else if(pt.length > 1) out.candidati = pt.filter(x => x.s >= pt[0].s - 1).slice(0, 3).map(x => x.id);
  if(!out.problema) return out;
  const def = PROBLEMI.find(p => p.id === out.problema);
  if(def.needsFase){
    const f = classificaTesto(R.fasi, parole);
    if(f.length === 1 || (f.length > 1 && f[0].s - f[1].s >= 2)) out.fase = f[0].id;
    else if(f.length > 1) out.fasiMultiple = true;
    // tre fasce: si imposta quella con più punti se le altre non hanno trovato niente o ne hanno almeno 2 in meno
    const nomiCurve = frasiNomiCurve();
    const vp = ['bassa', 'media', 'alta'].map(id => ({ id, s:punteggioFrasi((R.velocita[id] || []).concat(nomiCurve[id] || []), parole) })).filter(x => x.s > 0).sort((x, y) => y.s - x.s);
    if(vp.length === 1 || (vp.length > 1 && vp[0].s - vp[1].s >= 2)) out.velocita = vp[0].id;
    const cn = curvaNominata(parole);
    if(cn){ out.curva = cn.nome; out.velocita = TIPO_CURVA_A_FASCIA[cn.tipo]; }
  }
  if(def.sottocasi){
    const sc = classificaTesto((R.sottocasi || {})[def.sottocasi], parole);
    if(sc.length === 1 || (sc.length > 1 && sc[0].s - sc[1].s >= 1)) out.sottocaso = sc[0].id;
  }
  return out;
}
function applicaInterpretazione(r){
  const def = PROBLEMI.find(p => p.id === r.problema);
  state.problema = r.problema; state.gruppo = '';
  state.fase = def.needsFase ? r.fase : (def.fase || null);
  state.sottocaso = def.sottocasi ? r.sottocaso : null;
  state.velocita_curva = (def.needsFase && (r.fase || r.curva)) ? r.velocita : '';
  state.curva = def.needsFase ? (r.curva || '') : '';
  saveState();
}
// Esito della descrizione: { tipo:'ok' | 'candidati' | 'nonCapito', candidati, testo, fasiMultiple }. Con 'ok' il riepilogo si ricostruisce
// dallo stato a ogni render, così segue anche le scelte fatte con i bottoni ricomparsi per le informazioni mancanti.
// L'esito compare nella finestra della chat (con i bottoni dei candidati) e, solo per 'ok', anche sotto la barra nella pagina.
let modalitaTesto = false;
let esitoTesto = null;
let chat = null, chatTimer = null;
function riempiEsito(box, nelModale){
  if(!box) return;
  box.innerHTML = '';
  const tipo = esitoTesto && esitoTesto.tipo;
  if(!modalitaTesto || !esitoTesto || (tipo === 'ok' && !state.problema) || (!nelModale && tipo !== 'ok')){ box.hidden = true; return; }
  box.hidden = false;
  if(tipo === 'candidati'){
    box.appendChild(document.createTextNode('Non è chiaro quale problema intendi, quale è?'));
    box.appendChild(document.createElement('br'));
    esitoTesto.candidati.forEach(id => {
      const b = el('button', 'setup-pista-btn', PROBLEMI.find(p => p.id === id).label);
      b.type = 'button';
      b.addEventListener('click', () => {
        const r2 = interpretaTesto(esitoTesto.testo, id);
        applicaInterpretazione(r2);
        esitoTesto = { tipo:'ok', fasiMultiple:r2.fasiMultiple };
        render();
        if(curvaDaChiedere()) clearTimeout(chatTimer); else chiudiChatDopoPoco();
      });
      box.appendChild(b);
    });
    return;
  }
  if(tipo === 'nonCapito'){
    const es = ((DATA.interprete_testo || {}).esempi || []).slice(0, 2).map(t => '«' + t + '»').join(' oppure ');
    box.appendChild(document.createTextNode('Non ho capito il problema. Scrivi cosa fa l\'auto e, se puoi, dove' + (es ? ', per esempio ' + es : '') + '. Oppure chiudi e scegli con i bottoni.'));
    return;
  }
  const def = PROBLEMI.find(p => p.id === state.problema);
  const parti = [def.label];
  if(state.fase && def.needsFase) parti.push(FASI.find(f => f.id === state.fase).label);
  if(state.velocita_curva) parti.push('Curva ' + NOME_VELOCITA[state.velocita_curva]);
  if(curvaScelta()) parti.push(curvaScelta().nome);
  if(state.sottocaso && def.sottocasi) parti.push(DATA.sottocasi[def.sottocasi][state.sottocaso].label);
  box.appendChild(el('b', '', 'Ho capito: '));
  box.appendChild(document.createTextNode(parti.join(' · ')));
  let resto;
  if(def.needsFase && !state.fase) resto = esitoTesto.fasiMultiple ? 'Ho trovato più fasi della curva: scegli quale qui sotto.' : 'Scegli la fase della curva qui sotto.';
  else if(def.sottocasi && !state.sottocaso) resto = 'Rispondi alla domanda qui sotto.';
  else if(def.temperatura) resto = 'Scegli le gomme qui sotto.';
  else resto = 'Premi «Mostra i consigli».' + (def.needsFase && !state.velocita_curva ? ' Per consigli più precisi scrivi anche se la curva è lenta, media o veloce.' : '');
  box.appendChild(el('span', 'testo-nota', resto));
  aggiungiProposteCurve(box, def, nelModale);
}
// «In quale curva?»: i nomi delle curve della pista scelta (filtrati per tipo se il testo lo diceva); la scelta porta la tecnica di guida tra i consigli
function scegliCurva(c){
  state.curva = c ? c.nome : '';
  if(c) state.velocita_curva = TIPO_CURVA_A_FASCIA[c.tipo];
  saveState();
  const visibili = showResults;
  render();
  if(visibili){ showResults = true; renderResults(); }
  if(chat && chat.aperta()) chiudiChatDopoPoco();
}
// Chip di una curva: icona della direzione, nome, e sotto la velocità (tre barrette) con la fase in cui si perde più tempo
const ICONE_CURVA = {
  destra:'<path d="M3.5 13V8.5a4.5 4.5 0 0 1 4.5-4.5h4.5M9.5 1.2 12.5 4 9.5 6.8"/>',
  sinistra:'<g transform="translate(16 0) scale(-1 1)"><path d="M3.5 13V8.5a4.5 4.5 0 0 1 4.5-4.5h4.5M9.5 1.2 12.5 4 9.5 6.8"/></g>',
  chicane:'<path d="M4 13v-2.5a3 3 0 0 1 3-3 3 3 0 0 0 3-3V1.5M7.8 3.6 10 1.2l2.2 2.4"/>'
};
const LIVELLO_VELOCITA = { lenta:1, media:2, veloce:3 };
function chipCurva(c, attivo){
  const b = el('button', 'curva-chip' + (attivo ? ' attivo' : ''));
  b.type = 'button';
  b.dataset.nome = c.nome;
  const liv = LIVELLO_VELOCITA[c.tipo] || 0;
  const fase = c.fase_critica && FASI.find(f => f.id === c.fase_critica);
  b.innerHTML = '<span class="cc-ico"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + (ICONE_CURVA[c.direzione] || ICONE_CURVA.chicane) + '</svg></span>'
    + '<span class="cc-testo"><span class="cc-nome">' + escapeHtml(c.nome) + '</span>'
    + '<span class="cc-meta"><span class="cc-vel" aria-hidden="true">' + [1, 2, 3].map(n => '<i' + (n <= liv ? ' class="on"' : '') + '></i>').join('') + '</span>'
    + escapeHtml(c.tipo) + (fase ? ' · si perde tempo in ' + escapeHtml(fase.label.toLowerCase()) : '') + '</span></span>';
  return b;
}
function aggiungiProposteCurve(box, def, nelModale){
  if(!def.needsFase || !state.pista) return;
  const tutte = curveDellaPista();
  if(!tutte.length) return;
  const blocco = el('div', 'testo-curve');
  const prop = curveProposte();
  if(!prop.length){
    blocco.appendChild(el('span', 'testo-nota', 'Su questa pista conosco ' + tutte.length + ' curve: scrivi se è lenta, media o veloce e ti propongo quelle giuste.'));
  } else {
    blocco.appendChild(el('span', 'testo-nota', 'Vuoi la tecnica di guida per una curva? Scegli:'));
    const scelta = curvaScelta();
    const lista = el('div', 'curva-chip-lista');
    prop.forEach(c => {
      const b = chipCurva(c, scelta && scelta.nome === c.nome);
      b.addEventListener('click', () => scegliCurva(scelta && scelta.nome === c.nome ? null : c));
      lista.appendChild(b);
    });
    blocco.appendChild(lista);
    if(nelModale && !scelta){
      const salta = el('button', 'setup-pista-btn', 'Nessuna in particolare');
      salta.type = 'button';
      salta.addEventListener('click', () => chiudiChatDopoPoco());
      lista.appendChild(salta);
    }
  }
  box.appendChild(blocco);
}
function aggiornaEsitoTesto(){
  riempiEsito(document.getElementById('testo-esito'), true);
  riempiEsito(document.getElementById('testo-riepilogo'), false);
}
function esciDaModalitaTesto(){
  modalitaTesto = false; esitoTesto = null; bottoniAperti = true;
  clearTimeout(chatTimer);
  if(chat && chat.aperta()) chat.chiudi();
  updateFaseVisibility(); aggiornaEsitoTesto();
}
// capito qualcosa: la finestra rientra subito nella barra (con la sua animazione); «Ho capito…» resta sotto la barra
function chiudiChatDopoPoco(){
  clearTimeout(chatTimer);
  chatTimer = setTimeout(()=>{
    if(!(chat && chat.aperta())) return;
    chat.chiudi();
    // a finestra rientrata nella barra i consigli partono da soli, come se si premesse «Mostra i consigli»
    const ridotto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    chatTimer = setTimeout(mostraConsigliDaChat, ridotto ? 0 : 620 * 0.85 * SLOW + 80);
  }, 0);
}
// Se il testo ha dato tutto quello che serve (problema, e fase o domanda dei sottocasi se il problema le chiede) mostra i consigli
// e porta la pagina in vista; altrimenti restano i bottoni per ciò che manca. Le gomme chiedono i valori O/M/I: lì non parte da solo.
function mostraConsigliDaChat(){
  if(!modalitaTesto || !state.problema || (chat && chat.aperta())) return;
  const def = PROBLEMI.find(p => p.id === state.problema);
  if(!def || def.temperatura) return;
  if(def.needsFase && !state.fase) return;
  if(def.sottocasi && !state.sottocaso) return;
  showResults = true; renderResults(); syncResultsGlow('chat');
  const risultati = document.getElementById('results');
  if(risultati) risultati.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block:'start' });
}
// Anteprima mentre scrivi (non cambia lo stato): cosa sta capendo l'interprete e, sopra il campo, le curve della pista da completare o scegliere.
// Il testo resta la fonte: un chip scrive il nome della curva nel campo e l'interprete la riconosce come all'invio.
function paroleNormalizzate(t){ return normalizzaTesto(t).split(' ').filter(Boolean); }
function curveDaCompletare(testo, r){
  const tutte = curveDellaPista();
  if(!tutte.length) return { lista:[], completa:false, nota:'' };
  const parole = paroleNormalizzate(testo);
  const ultima = /\s$/.test(testo) ? '' : (parole[parole.length - 1] || '');
  if(ultima.length >= 2){
    const trovate = tutte.filter(c => [c.nome].concat(c.sinonimi || []).some(n => paroleNormalizzate(n).some(w => w.startsWith(ultima) && w !== ultima)));
    if(trovate.length) return { lista:trovate, completa:true, nota:'' };
  }
  if(!r.problema || r.curva) return { lista:[], completa:false, nota:'' };
  const def = PROBLEMI.find(p => p.id === r.problema);
  if(!def || !def.needsFase) return { lista:[], completa:false, nota:'' };
  const fascia = r.velocita;
  const lista = fascia ? tutte.filter(c => TIPO_CURVA_A_FASCIA[c.tipo] === fascia) : (tutte.length <= MAX_CURVE_SENZA_TIPO ? tutte : []);
  return { lista, completa:false, nota: lista.length ? '' : 'Scrivi se la curva è lenta, media o veloce e ti propongo quelle di ' + state.pista + '.' };
}
// L'anteprima non si ricostruisce a ogni tasto: il riquadro si apre e si chiude in altezza, il testo cambia sul posto
// e i chip delle curve entrano o escono uno per uno (solo quelli che compaiono o spariscono), così non lampeggia.
let anteprimaCtx = { testo:'', completa:false };
let anteprimaChiusuraTimer = null;
function parteAnteprima(box, cls){
  let p = box.querySelector('.' + cls);
  if(!p){ p = el('div', cls); box.appendChild(p); }
  return p;
}
function testoSulPosto(nodo, testo){
  if(nodo.dataset.t === testo) return;
  const primo = nodo.dataset.t === undefined;
  nodo.dataset.t = testo;
  nodo.textContent = '';
  if(nodo.classList.contains('testo-live-riga') && testo){ nodo.appendChild(el('span', 'testo-live-k', 'Sto capendo: ')); nodo.appendChild(document.createTextNode(testo)); }
  else nodo.textContent = testo;
  nodo.hidden = !testo;
  if(!primo && testo && nodo.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    nodo.animate([{ opacity:.35, transform:'translateY(3px)' }, { opacity:1, transform:'none' }], { duration:260 * SLOW, easing:'cubic-bezier(.22,1,.36,1)' });
}
function sincronizzaChipCurve(contenitore, lista){
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const voluti = new Set(lista.map(c => c.nome));
  Array.from(contenitore.children).forEach(ch => {
    if(voluti.has(ch.dataset.nome) || ch.classList.contains('esce')) return;
    if(reduce){ ch.remove(); return; }
    ch.classList.add('esce');
    setTimeout(() => ch.remove(), 220 * SLOW);
  });
  const esiste = c => Array.from(contenitore.children).some(x => x.dataset.nome === c.nome && !x.classList.contains('esce'));
  let nuovi = lista.filter(c => !esiste(c)).length;   // ordine della cascata: dal primo all'ultimo dei nuovi
  let prossimo = null;   // si scorre al contrario per inserire i nuovi prima del chip che li segue
  for(let n = lista.length - 1; n >= 0; n--){
    const c = lista[n];
    let ch = Array.from(contenitore.children).find(x => x.dataset.nome === c.nome && !x.classList.contains('esce'));
    if(!ch){
      ch = chipCurva(c, false);
      ch.addEventListener('mousedown', e => e.preventDefault());   // il campo non perde il cursore
      ch.addEventListener('click', () => {
        const input = document.getElementById('testo-input');
        const testo = anteprimaCtx.testo;
        const parole = testo.replace(/\s+$/, '').split(/\s+/);
        // se si sta completando una parola, quella parola viene sostituita dal nome; altrimenti il nome si aggiunge in coda
        const base = anteprimaCtx.completa ? parole.slice(0, -1).join(' ') : testo.replace(/\s+$/, '');
        input.value = (base ? base + ' ' : '') + c.nome + ' ';
        input.dispatchEvent(new Event('input', { bubbles:true }));
        input.focus();
      });
      contenitore.insertBefore(ch, prossimo);
      if(!reduce){
        ch.style.setProperty('--i', --nuovi);
        ch.classList.add('dv');
        setTimeout(() => { ch.classList.remove('dv'); ch.style.removeProperty('--i'); }, (800 + lista.length * 65) * SLOW);
      }
    }
    prossimo = ch;
  }
}
function aggiornaAnteprima(){
  const box = document.getElementById('testo-live'), input = document.getElementById('testo-input');
  if(!box || !input) return;
  let dentro = box.querySelector('.testo-live-in');
  if(!dentro){ dentro = el('div', 'testo-live-in'); box.appendChild(dentro); }
  const riga = parteAnteprima(dentro, 'testo-live-riga'), nota = parteAnteprima(dentro, 'testo-live-nota'), chip = parteAnteprima(dentro, 'curva-chip-lista');
  const testo = input.value;
  const r = testo.trim() ? interpretaTesto(testo) : null;
  const parti = [];
  if(r && r.problema){
    const def = PROBLEMI.find(p => p.id === r.problema);
    parti.push(def.label);
    if(r.fase) parti.push(FASI.find(f => f.id === r.fase).label);
    if(r.velocita) parti.push('Curva ' + NOME_VELOCITA[r.velocita]);
    if(r.curva) parti.push(r.curva);
    if(r.sottocaso && def.sottocasi) parti.push(DATA.sottocasi[def.sottocasi][r.sottocaso].label);
  } else if(r && r.candidati.length){
    parti.push('forse ' + r.candidati.map(id => PROBLEMI.find(p => p.id === id).label).join(' o '));
  }
  const cc = r ? curveDaCompletare(testo, r) : { lista:[], completa:false, nota:'' };
  anteprimaCtx = { testo, completa:cc.completa };
  const aperto = parti.length > 0 || cc.lista.length > 0;
  clearTimeout(anteprimaChiusuraTimer);
  if(aperto){
    testoSulPosto(riga, parti.join(' · '));
    testoSulPosto(nota, cc.nota);
    sincronizzaChipCurve(chip, cc.lista);
  } else {
    // si chiude in altezza e solo dopo si svuota
    sincronizzaChipCurve(chip, []);
    anteprimaChiusuraTimer = setTimeout(() => { delete riga.dataset.t; delete nota.dataset.t; riga.textContent = ''; nota.textContent = ''; chip.textContent = ''; }, 520 * SLOW);
  }
  box.classList.toggle('aperto', aperto);
}
function initTestoProblema(){
  const form = document.getElementById('testo-form');
  const input = document.getElementById('testo-input');
  if(!form || !input) return;
  chat = creaFinestra({
    btn:document.getElementById('testo-apri'), overlay:document.getElementById('chat-overlay'),
    modal:document.getElementById('chat-modal'), fondo:document.getElementById('chat-fondo'),
    chiudi:[document.getElementById('chat-chiudi')], focus:() => input, nonUniforme:true, sulPosto:true
  });
  // «Oppure scegli con i bottoni»: scritta piccola sotto il riquadro della chat; dopo una descrizione esce dalla modalità testo
  document.getElementById('bottoni-apri').addEventListener('click', () => {
    if(modalitaTesto){ esciDaModalitaTesto(); return; }
    bottoniAperti = !bottoniAperti; updateFaseVisibility();
  });
  document.getElementById('testo-apri').addEventListener('click', ()=> clearTimeout(chatTimer));
  // la scheda è un div con role=button: Invio e Spazio la aprono come un bottone
  document.getElementById('testo-apri').addEventListener('keydown', e=>{ if((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget){ e.preventDefault(); e.currentTarget.click(); } });
  input.addEventListener('input', ()=> clearTimeout(chatTimer));   // se ricomincia a scrivere, la finestra non si chiude da sola
  const adatta = ()=>{ input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 220) + 'px'; };
  input.addEventListener('input', adatta);
  let anteprimaTimer = null;
  input.addEventListener('input', ()=>{ clearTimeout(anteprimaTimer); anteprimaTimer = setTimeout(aggiornaAnteprima, 150); });
  input.addEventListener('keydown', e=>{
    if(e.key === 'Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable:true })); }
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const testo = input.value.trim();
    if(!testo) return;
    modalitaTesto = true;
    clearTimeout(anteprimaTimer);
    { const live = document.getElementById('testo-live'); if(live) live.classList.remove('aperto'); }
    const r = interpretaTesto(testo);
    if(r.problema){ applicaInterpretazione(r); esitoTesto = { tipo:'ok', fasiMultiple:r.fasiMultiple }; }
    else esitoTesto = r.candidati.length ? { tipo:'candidati', candidati:r.candidati, testo } : { tipo:'nonCapito' };
    render();
    if(r.problema && !curvaDaChiedere()) chiudiChatDopoPoco(); else clearTimeout(chatTimer);
  });
}

// Liquid glass dei bottoni grigi: distorsione dei bordi come una lente (prova). Per ogni misura di bottone (larghezza, altezza, raggio)
// si disegna una mappa di spostamento (canvas) che vale zero al centro e cresce verso il bordo, e un filtro SVG feDisplacementMap
// che la applica a ciò che sta dietro (backdrop-filter: url()). Funziona solo su Chromium (Chrome, Edge, Android): Safari ignora
// i filtri SVG nel backdrop-filter, quindi lì non si attiva (navigator.userAgentData esiste solo su Chromium) e restano trasparenza e riflessi.
const VETRO_BORDO = 6;      // px dal bordo in cui l'immagine sotto si deforma (fascia sottile: il centro resta piatto)
const VETRO_FORZA = 12;     // spostamento massimo ≈ metà di questo valore, in px
const vetroFiltri = new Map();
function filtroVetro(w, h, r){
  const id = 'lg-' + w + '-' + h + '-' + r;
  if(vetroFiltri.has(id)) return id;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d'), img = ctx.createImageData(w, h);
  const bordo = Math.min(VETRO_BORDO, h / 2, w / 2);
  const rr = Math.min(r, w / 2, h / 2);
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){
    const px = x + .5 - w / 2, py = y + .5 - h / 2, ax = Math.abs(px), ay = Math.abs(py);
    const qx = ax - (w / 2 - rr), qy = ay - (h / 2 - rr);
    let d, nx = 0, ny = 0;
    if(qx > 0 && qy > 0){ const l = Math.hypot(qx, qy) || 1; d = rr - l; nx = qx / l * Math.sign(px); ny = qy / l * Math.sign(py); }
    else if(w / 2 - ax < h / 2 - ay){ d = w / 2 - ax; nx = Math.sign(px); }
    else { d = h / 2 - ay; ny = Math.sign(py); }
    const t = d < bordo ? Math.pow(1 - Math.max(0, d) / bordo, 3) : 0;   // curva ripida: si piega solo vicinissimo al bordo
    const i = (y * w + x) * 4;
    // vicino al bordo si prende il colore da più all'interno: l'immagine sembra piegarsi come in una goccia
    img.data[i] = Math.round(128 - nx * t * 127);
    img.data[i + 1] = Math.round(128 - ny * t * 127);
    img.data[i + 2] = 128; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  let defs = document.getElementById('vetro-defs');
  if(!defs){
    defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    defs.id = 'vetro-defs'; defs.setAttribute('aria-hidden', 'true');
    defs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    document.body.appendChild(defs);
  }
  const ns = 'http://www.w3.org/2000/svg';
  const f = document.createElementNS(ns, 'filter');
  f.id = id;
  [['x', 0], ['y', 0], ['width', w], ['height', h], ['filterUnits', 'userSpaceOnUse'], ['color-interpolation-filters', 'sRGB']].forEach(([k, v]) => f.setAttribute(k, v));
  const fi = document.createElementNS(ns, 'feImage');
  [['href', c.toDataURL()], ['x', 0], ['y', 0], ['width', w], ['height', h], ['preserveAspectRatio', 'none'], ['result', 'mappa']].forEach(([k, v]) => fi.setAttribute(k, v));
  const fd = document.createElementNS(ns, 'feDisplacementMap');
  [['in', 'SourceGraphic'], ['in2', 'mappa'], ['scale', VETRO_FORZA], ['xChannelSelector', 'R'], ['yChannelSelector', 'G']].forEach(([k, v]) => fd.setAttribute(k, v));
  f.appendChild(fi); f.appendChild(fd); defs.appendChild(f);
  vetroFiltri.set(id, true);
  return id;
}
function vetroLiquido(){
  if(!navigator.userAgentData || window.matchMedia('(prefers-reduced-transparency: reduce)').matches) return;
  document.querySelectorAll('.choice-btn, #show-btn').forEach(b => {
    const w = b.offsetWidth, h = b.offsetHeight;
    if(!w || !h) return;
    const r = Math.round(parseFloat(getComputedStyle(b).borderTopLeftRadius) || 0);
    const id = filtroVetro(w, h, r);
    if(b.dataset.vetro !== id){ b.dataset.vetro = id; b.style.setProperty('--lg', 'url(#' + id + ')'); }
  });
}
function initVetroLiquido(){
  if(!navigator.userAgentData) return;
  let pendente = false;
  const programma = () => { if(pendente) return; pendente = true; requestAnimationFrame(() => { pendente = false; vetroLiquido(); }); };
  const sel = document.getElementById('selectors');
  if(sel) new MutationObserver(programma).observe(sel, { childList:true, subtree:true });
  window.addEventListener('resize', programma);
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(programma);
  programma();
}

// Prima la fase: il passo della fase sale sopra quello del problema, prende il numero 2 e le due domande cambiano
function applicaOrdineFasePrima(){
  const fase = document.getElementById('fase-step'), problema = document.getElementById('problema-step');
  if(!fase || !problema) return;
  problema.parentNode.insertBefore(fase, problema);
  const num = problema.querySelector('.step-num'), etichetta = fase.querySelector('.step-label');
  if(num && etichetta && !etichetta.querySelector('.step-num')) etichetta.insertBefore(num, etichetta.firstChild);
  fase.querySelector('.txt').textContent = 'In che fase della guida?';
  problema.querySelector('.txt').textContent = 'Qual è il problema?';
}

function init(){
  if(ORDINE_FASE_PRIMA) applicaOrdineFasePrima();
  TIER_INFO = {
    1: { title:'Bilanciamento meccanico', desc:DATA.meta.priorita["1"] },
    2: { title:'Bilanciamento aerodinamico', desc:DATA.meta.priorita["2"] },
    3: { title:'Frenata, differenziale, elettronica', desc:DATA.meta.priorita["3"] },
    4: { title:'Rifinitura', desc:DATA.meta.priorita["4"] }
  };
  loadState();
  bottoniAperti = !!state.problema;   // una scelta già salvata si vede subito; altrimenti solo la barra della chat
  initConsigliSetup();
  initTestoProblema();
  document.querySelectorAll('.substep').forEach(step=>{
    const inner = el('div','substep-inner');
    while(step.firstChild) inner.appendChild(step.firstChild);
    step.appendChild(inner);
  });
  document.querySelectorAll('.step:not(.substep)').forEach((step, k)=> markEntering(step, k * 140));
  // le immagini delle viste personalizzate si caricano a pagina ferma (dopo l'avvio), così sono già pronte quando si sceglie la pista
  (window.requestIdleCallback || (f => setTimeout(f, 1500)))(()=>{
    Object.values(INTERFACCE_PISTA).forEach(cfg=>{ [cfg.sfondo, cfg.tracciato, cfg.bandiera].forEach(src=>{ if(typeof src === 'string') new Image().src = encodeURI(src); }); });
    INTERFACCE_AUTO.forEach(([, cfg])=>{ [cfg.sfondo, cfg.bandiera].forEach(src=>{ if(typeof src === 'string') new Image().src = encodeURI(src); }); });
  });
  renderPrincipioBanner();
  renderPistaSelect();
  renderCategoriaChoices();
  renderAutoSelect();
  renderTyres();
  initCarburante();
  initCalcolatrice();
  initNote();
  initVetroLiquido();
  render();
  const tyres = document.querySelector('details.tyres');
  if(tyres){
    tyres.addEventListener('toggle', ()=>{
      if(tyres.open) cascadeIn(Array.from(tyres.querySelectorAll('.tyre-card')));
    });
    // alla chiusura <details> nasconde tutto di colpo: si intercetta il click per far uscire prima le schede
    const summary = tyres.querySelector('summary');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    summary.addEventListener('click', e=>{
      if(!tyres.open || (reduce && reduce.matches)) return;
      e.preventDefault();
      if(tyres._closing) return;
      tyres._closing = true;
      const cards = Array.from(tyres.querySelectorAll('.tyre-card'));
      cards.forEach((c, i)=> c.style.setProperty('--i', cards.length - 1 - i));
      tyres.classList.add('closing');
      setTimeout(()=>{
        tyres.open = false;
        tyres.classList.remove('closing');
        cards.forEach(c=> c.style.removeProperty('--i'));
        tyres._closing = false;
      }, (300 + (cards.length - 1) * 40) * SLOW);
    });
  }
  resultsGlow = el('div','results-glow');
  resultsGlow.setAttribute('aria-hidden','true');
  document.getElementById('results').appendChild(resultsGlow);
  const fileIn = document.getElementById('setup-file');
  document.getElementById('setup-file-btn').addEventListener('click', ()=> fileIn.click());
  fileIn.addEventListener('change', ()=>{ if(fileIn.files[0]) caricaSetupDaFile(fileIn.files[0]); fileIn.value = ''; });
  document.getElementById('show-btn').addEventListener('click', ()=>{ showResults = true; renderResults(); syncResultsGlow(); });
}

// cache:'no-cache' = il browser controlla ogni volta se il file è cambiato (una modifica al dizionario o ai dati si vede subito, anche online)
fetch('data/acc-setup-data.json', { cache:'no-cache' })
  .then(r => {
    if(!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  })
  .then(json => {
    DATA = json;
    // range reali per auto (facoltativo: se manca il file l'app funziona come prima)
    return fetch('data/acc-auto-valori.json', { cache:'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
  })
  .then(valori => {
    VALORI_AUTO = valori;
    // curve principali per pista (facoltativo): tecnica di guida nella scheda e nomi delle curve per l'interprete
    return fetch('data/acc-curve-piste.json', { cache:'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
  })
  .then(curve => { CURVE_PISTE = curve; init(); })
  .catch(err => {
    const empty = document.getElementById('results-empty');
    empty.style.display = 'block';
    empty.textContent = 'Errore nel caricamento del dataset (' + err.message + '). Se stai aprendo il file direttamente dal filesystem, avvia un server statico locale invece di aprire index.html col doppio click.';
  });
