#!/usr/bin/env node
/* The Last Light Survival Guide — site checks
   ---------------------------------------------------------------
   Catches the kinds of breakage that have slipped in before:
     files    — broken internal links/anchors, service-worker precache entries
                that don't exist (one missing file stops offline install),
                section pages not using the standard page layout, emergency
                cards / urgent search entries pointing at missing sections,
                missing book covers, and site-wide counts ("29 sections",
                "33 bundled books") that disagree with the real files.
     browser  — every page fits a 390px phone screen with no script errors,
                Prev/Next walks the guide in menu order, emergency mode and
                search work.

   Run locally:   python3 -m http.server 8765 &   node tests/site-check.js
   Files only:    node tests/site-check.js --static
   CI:            .github/workflows/site-check.yml                        */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const BASE_URL = process.env.SITE_URL || 'http://localhost:8765/';
const STATIC_ONLY = process.argv.includes('--static');
require('node:child_process').execFileSync(process.execPath, [path.join(ROOT, 'tools/guide-index.js'), '--check']);
const failures = [];
const fail = (check, msg) => failures.push(`[${check}] ${msg}`);
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const exists = f => fs.existsSync(path.join(ROOT, f));

const htmlPages = [
  ...fs.readdirSync(ROOT).filter(f => f.endsWith('.html')),
  ...fs.readdirSync(path.join(ROOT, 'sections')).filter(f => f.endsWith('.html')).map(f => 'sections/' + f),
  'pdfs/index.html',
];
const sectionPages = htmlPages.filter(f => f.startsWith('sections/'));

/* Load a browser script into a sandbox and return its window. */
function loadScript(file, extra = {}) {
  const win = { location: { pathname: '/' }, ...extra };
  const ctx = { window: win, document: { readyState: 'complete', getElementById: () => null, addEventListener() {}, querySelector: () => null },
    sessionStorage: { getItem() {}, setItem() {} }, history: { replaceState() {} }, console };
  ctx.location = win.location;
  vm.createContext(ctx);
  vm.runInContext(read(file), ctx);
  return win;
}
const idsIn = html => new Set([...html.matchAll(/\sid=["']([^"']+)["']/g)].map(m => m[1]));
function resolveTarget(fromFile, href) {
  const [path_, anchor] = href.split('#');
  const file = path_.split('?')[0];          // gear.html?for=van → gear.html
  const target = file ? path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), file)) : fromFile;
  return { target, anchor };
}
function checkTarget(check, from, href) {
  const { target, anchor } = resolveTarget(from, href);
  if (!exists(target)) return fail(check, `${from} → ${href}: file ${target} does not exist`);
  if (anchor && target.endsWith('.html') && !idsIn(read(target)).has(anchor)) fail(check, `${from} → ${href}: no id="${anchor}" in ${target}`);
}

/* Personal edition version labels must come from the APK manifest, not stale HTML. */
try {
  const home=read('index.html'), about=read('about.html');
  for(const [html,marker,label] of [[home,'home','Personal US Edition'],[home,'footer','Last Light · Personal US Edition'],[about,'about','Personal US Offline Edition']]){
    const expected='data-personal-text="'+label+'" data-personal-build="'+marker+'"';
    if(html.split(expected).length!==2)throw Error('Missing unique version marker: '+marker);
  }
  const manifest=read('android/AndroidManifest.xml');
  const ver=manifest.match(/android:versionName="([^"]+)"/)?.[1];
  if(!ver||read('android/release-candidate.txt').trim()!==ver)throw Error('Candidate and manifest disagree');
  if(!read('android/build-preview.sh').includes('python3 android/stamp-release.py android/AndroidManifest.xml android-build/assets/site'))throw Error('Missing APK version stamping');
} catch(e){fail('personal-version',e.message);}

/* Parse the shared calculator script before launching browser tests. */
try { new vm.Script(read('assets/js/calc.js'), { filename: 'assets/js/calc.js' }); }
catch (e) { fail('calc-syntax', e.message); }

/* Parse and evaluate practical skill data before browser checks. */
try {
  const data = vm.runInNewContext(read('assets/js/skills-data.js')+'\nSKILLS;', {}, { filename:'assets/js/skills-data.js' });
  if(!Array.isArray(data)||!data.length||data.some(s=>!Array.isArray(s.steps)||!s.steps.length))throw Error('Missing practical skill data');
  new vm.Script(read('assets/js/skills.js'), { filename:'assets/js/skills.js' });
} catch(e) { fail('skills-syntax',e.message); }

/* Offline evidence ranking and deterministic water storage regressions. */
try {
  const bot=read('assets/js/bunker-bot.js');
  const prompt=bot.slice(bot.indexOf('const SYSTEM_PROMPT'),bot.indexOf('Using the bundled library'));
  if(!prompt.includes('US customary units') || !prompt.includes('911') || /written for UK households first|Use UK terms/.test(prompt)) throw Error('US default system prompt regressed');
  const start=bot.indexOf('  function waterStorageAnswer(q)');
  const end=bot.indexOf('  function showSelectedOriginal(hits)');
  if(start<0||end<=start)throw Error('Offline evidence helpers not found');
  const h=vm.runInNewContext(bot.slice(start,end)+'\n({waterStorageAnswer,evidenceScore,rankAndroidEvidence,selectAndroidEvidence,heatEmergencyAnswer,radioServiceTopics})');
  if(!h.waterStorageAnswer('What does my reference library recommend for storing drinking water for a family of six for 30 days?')?.includes('180 US gallons'))throw Error('Incorrect family water total');
  if(h.waterStorageAnswer('How do I disinfect stored water for an emergency?')!==null)throw Error('Storage route intercepted disinfection');
  if(h.evidenceScore('According to my reference library, how much water should one person store per day for an emergency? Quote the relevant passage and identify the document and page number.','Water supply and sanitation in El Salvador','Water supply and sanitation in El Salvador')!==0)throw Error('Unrelated article accepted');
  if(h.rankAndroidEvidence('What is heat exhaustion?',[],[{title:'Heat exhaustion',text:'Heat exhaustion is caused by heat.'}],[{s:'Food storage',t:'Food storage'}])[0]?.type!=='zim')throw Error('Relevant Kiwix article rejected');
  if(h.rankAndroidEvidence('How do I use a compass to find north?',[{book:'Navigation manual',text:'Use a compass to find north.'}],[{title:'Food storage',text:'Food storage'}],[])[0]?.type!=='pdf')throw Error('Relevant PDF rejected');
  if(h.evidenceScore('battery storage', 'Batteries and storage', 'Battery storage guidance')<=0)throw Error('Plural battery match failed');
  const candidates=[{type:'pdf',score:20,h:{id:'a',book:'One'}},{type:'pdf',score:19,h:{id:'a',book:'One'}},{type:'zim',score:15,h:{book:'Two'}},{type:'original',score:5,h:{s:'Three'}}];
  if(h.selectAndroidEvidence(candidates,true,false,false).length!==1)throw Error('Concise evidence budget changed');
  if(h.selectAndroidEvidence(candidates,true,false,true)[1]?.type!=='zim')throw Error('Detailed answer did not select a distinct relevant source');
  if(h.selectAndroidEvidence([candidates[0],candidates[3]],true,false,true).length!==1)throw Error('Weak second source accepted');
  if(h.selectAndroidEvidence(candidates,true,true,false).length!==4)throw Error('Reference-only coverage regressed');
  const duplicateEvidence=[{type:'pdf',score:20,h:{id:'a',text:'A matching passage'}},{type:'zim',score:19,h:{id:'z',text:'A  matching passage'}},{type:'original',score:17,h:{s:'Other',t:'Different relevant evidence'}}];
  if(h.selectAndroidEvidence(duplicateEvidence,true,false,true)[1]?.type!=='original')throw Error('Repeated passage displaced independent evidence');
  const heat=h.heatEmergencyAnswer('What are the differences between heat exhaustion and heat stroke, and how should I respond to each? Use my offline reference library.');
  if(!heat?.includes('Call 911 immediately')||!heat.includes('begin active cooling')||!heat.includes('sweating does not rule out')||!heat.includes('HEAT EXHAUSTION: Heavy sweating'))throw Error('Heat emergency safety guidance missing');
  if(h.heatEmergencyAnswer('Quote the exact passage about heat stroke from my PDF')!==null||h.heatEmergencyAnswer('How do I use a compass?')!==null)throw Error('Heat route intercepted unrelated or quotation question');
  const radios=h.radioServiceTopics('Explain the differences between GMRS, FRS and amateur radio in the United States. Include licensing requirements and their usefulness for family emergency communications.');
  if(radios.join(',')!=='gmrs,frs,amateur')throw Error('Radio service comparison route missing');
  if(h.radioServiceTopics('How do I program a GMRS repeater on my Wouxun?').length||h.radioServiceTopics('Quote the exact passage about FRS from my PDF').length||h.radioServiceTopics('GMRS license in Canada').length)throw Error('Radio service route intercepted a device or foreign rules question');
} catch(e) { fail('offline-evidence',e.message); }

/* ── 1. Internal links and anchors ───────────────────────────────── */
for (const page of htmlPages) {
  const html = read(page).replace(/<script[\s\S]*?<\/script>/g, '');      // static markup only
  for (const m of html.matchAll(/\shref="([^"]+)"/g)) {
    const href = m[1];
    if (/^(https?:|mailto:|tel:|data:|javascript:|\/\/)/.test(href) || href === '#' || href.startsWith('/')) continue;
    // PDFs, map data and release zips are built/shipped separately (gitignored)
    if (/\.pdf(#|$)/.test(href) || /\.pmtiles$/.test(href) || href.startsWith('downloads/')) continue;
    // #sos and #sos-<card> open Emergency mode (emergency.js), so they must name a real card.
    const sos = /^#sos(?:-([a-z]+))?$/.exec(href);
    if (sos) { if (sos[1] && !new RegExp("id: ['\"]" + sos[1] + "['\"]").test(read('assets/js/emergency.js'))) fail('links', `${page} → ${href}: no emergency card "${sos[1]}"`); continue; }
    checkTarget('links', page, href);
  }
}

/* ── 2. Service-worker precache: every entry must exist ─────────── */
{
  const sw = read('sw.js');
  const list = sw.slice(sw.indexOf('const PRECACHE = ['), sw.indexOf('];', sw.indexOf('const PRECACHE = [')));
  for (const m of list.matchAll(/'([^']+)'/g)) {
    const u = m[1];
    if (u === '/') continue;
    if (!exists(u.replace(/^\//, ''))) fail('precache', `sw.js lists ${u} but the file does not exist — the offline install would fail`);
  }
}

/* ── 3. Section pages use the standard page layout ──────────────── */
for (const page of sectionPages) {
  const html = read(page);
  if (!/<nav id="sidebar" class="sidebar"/.test(html)) fail('layout', `${page}: sidebar missing class="sidebar" (renders full-screen)`);
  if (!/class="(site-header|top-bar)"/.test(html)) fail('layout', `${page}: no page header (no menu button on phones)`);
  if (!/id="main-content"/.test(html)) fail('layout', `${page}: no #main-content`);
  if (!/assets\/js\/app\.js/.test(html)) fail('layout', `${page}: doesn't load app.js`);
}

/* ── 3b. Search metadata (tools/seo.py) on every public page ────── */
for (const page of htmlPages.filter(p => p !== 'pdfs/index.html')) {
  const head = read(page).split('</head>')[0];
  if (!/<meta name="description" content="[^"]{50,}">/.test(head)) fail('seo', `${page}: no meta description (50+ characters)`);
  if ((head.match(/rel="canonical"/g) || []).length !== 1 || !head.includes('<!-- seo:start'))
    fail('seo', `${page}: search metadata missing or duplicated — run python3 tools/seo.py`);
}
for (const f of ['sitemap.xml', 'llms.txt']) if (!exists(f)) fail('seo', `${f} missing — run python3 tools/seo.py`);

/* ── 4. Emergency cards and urgent search entries point at real sections ── */
{
  const em = loadScript('assets/js/emergency.js', { LastLight: {} });
  const cards = em.LastLight.emergencyData || [];
  if (cards.length < 10) fail('emergency', `only ${cards.length} emergency cards loaded`);
  for (const c of cards) {
    if (!c.steps || !c.steps.length) fail('emergency', `card ${c.id} has no steps`);
    checkTarget('emergency', 'index.html', c.more);
  }
  const src = read('assets/js/search.js');
  for (const m of src.matchAll(/\{ id:'(sos-[^']+)'[^}]*?file:'([^']*)', anchor:'([^']*)'/g)) {
    checkTarget('search', 'index.html', m[2] + m[3]);
  }
  const ids = new Set(cards.map(c => c.id));
  for (const m of src.matchAll(/sos:'([a-z]+)'/g)) if (!ids.has(m[1])) fail('search', `search entry links to emergency card "${m[1]}" which doesn't exist`);
}

for (const personal of [false, true]) {
  const hostname = personal ? 'last-light.reference.local' : 'localhost';
  const { guideSearch } = loadScript('assets/js/search.js', { location: { hostname, pathname: '/' } });
  const recovery = guideSearch('library recovery', 100).find(entry => entry.id === 'library-recovery');
  if (Boolean(recovery) !== personal) fail('search', 'Recovery visibility on ' + hostname);
  if (recovery) checkTarget('search', 'index.html', recovery.file + recovery.anchor);
  const prompt = guideSearch('system prompt', 100).some(entry => entry.id === 'aria-prompt');
  if (prompt === personal) fail('search', 'Desktop prompt visibility on ' + hostname);
}

/* ── 5. Book catalogue: covers exist ────────────────────────────── */
const books = loadScript('assets/js/library-data.js').LIBRARY_PDFS || [];
for (const b of books) if (!exists('assets/covers/' + b.file.replace(/\.pdf$/, '.jpg'))) fail('covers', `no cover for ${b.file} (run make-covers.sh)`);

/* ── 6. Counts on the site match reality ────────────────────────── */
{
  const truth = { sections: sectionPages.length, books: books.length };
  const files = [...htmlPages, 'llms.txt', 'README.md', 'manifest.json', 'build-packages.sh', 'assets/js/bunker-bot.js']
    .filter(f => !/changelog|RELEASE-NOTES/i.test(f));                     // history describes past releases
  const rules = [
    { re: /\b(\d+) (?:main |core |guide )?sections\b/g, want: truth.sections, what: 'sections' },
    { re: /\b(\d+) (?:bundled |reference |bundled reference )?(?:reference books|bundled books|bundled PDFs|PDF books|PDFs)\b/gi, want: truth.books, what: 'bundled books' },
  ];
  for (const f of files) {
    const text = read(f).replace(/<script[\s\S]*?<\/script>/g, '');
    for (const r of rules) for (const m of text.matchAll(r.re)) {
      if (+m[1] !== r.want) fail('counts', `${f}: says "${m[0]}" but there are ${r.want} ${r.what}`);
    }
  }
}

/* ── Browser checks ─────────────────────────────────────────────── */
async function browserChecks() {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { fail('browser', 'playwright not installed — npm i playwright'); return; }
  const browser = await chromium.launch();
  // Exercise the exact script injected into native Kiwix, including custom
  // archive styles, dynamically inserted catalogue cards and mode reversal.
  const contrastPage=await browser.newPage();
  try{
    await contrastPage.setContent('<body style="background:#14191c;color:#e7e8e9"><style>.custom-book{background:white!important}.custom-book h3,.custom-book p{color:#e7e8e9!important}</style><div class="custom-book"><h3>Three Days Emergency Preparedness</h3><p>Various</p></div>');
    await contrastPage.addScriptTag({content:read('assets/js/kiwix-reader-theme.js')});
    await contrastPage.evaluate(()=>window.llKiwixTheme(true,false));
    const colors=()=>contrastPage.locator('.custom-book').first().evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.querySelector('h3')).color}));
    let color=await colors();
    if(color.bg!=='rgb(36, 43, 48)'||color.fg!=='rgb(231, 232, 233)')fail('kiwix-contrast','Custom archive card colors incorrect '+JSON.stringify(color));
    await contrastPage.evaluate(()=>{const e=document.querySelector('.custom-book').cloneNode(true);e.removeAttribute('style');document.body.append(e);});
    await contrastPage.waitForFunction(()=>getComputedStyle(document.querySelectorAll('.custom-book')[1]).backgroundColor==='rgb(36, 43, 48)');
    await contrastPage.evaluate(()=>window.llKiwixTheme(false,false));
    color=await colors();if(color.bg!=='rgb(255, 255, 255)')fail('kiwix-contrast','Original background not restored');
    await contrastPage.evaluate(()=>window.llKiwixTheme(true,true));
    if(await contrastPage.locator('#ll-reader-night').count()!==1)fail('kiwix-contrast','Night filter missing');
  }finally{await contrastPage.close();}
  // Structural checks must not depend on live UK map providers. Simulate
  // their documented offline failure, without substituting local assets or
  // relaxing any page/diagram assertions. The separate native PMTiles tests
  // below still render the real Memphis archive and test offline tile data.
  // Disable SW interception in these contexts so the route cannot be bypassed
  // by the service worker's cache-first handling of remote tile requests.
  async function structuralContext(options){
    const ctx=await browser.newContext({...options,serviceWorkers:'block'});
    await ctx.route(url=>/^(?:[abc]\.tile\.opentopomap\.org|tile\.openstreetmap\.org|server\.arcgisonline\.com|api\.rainviewer\.com|environment\.data\.gov\.uk|(?:marine-)?api\.open-meteo\.com)$/.test(url.hostname),route=>route.abort('internetdisconnected'));
    return ctx;
  }
  const phone = await structuralContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await phone.newPage();
  let errors = [];
  page.on('pageerror', e => errors.push(e.message));

  for (const p of htmlPages) {
    errors = [];
    const res = await page.goto(BASE_URL + p, { waitUntil: 'load' }).catch(e => ({ status: () => 0, err: e }));
    if (!res || res.err || !res.ok?.()) { fail('browser', `${p}: ${res?.err?.message || 'HTTP '+res?.status()}`); continue; }
    await page.waitForTimeout(250);
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    if (w > 392) fail('phone-width', `${p}: ${w}px wide on a 390px phone (content sticks out sideways)`);
    if (p.includes('sections/')) {
      // "If this is happening now" / "Start here" strip: present, and every card leads somewhere.
      const strip = await page.evaluate(() => {
        const n = document.querySelector('.now-strip'); if (!n) return 'missing';
        const bad = [...n.querySelectorAll('a.now-card')].filter(a => !document.getElementById(a.getAttribute('href').slice(1))).map(a => a.getAttribute('href'));
        return bad.length ? 'broken links ' + bad.join(' ') : n.querySelectorAll('.now-card').length >= 2 ? '' : 'too few cards';
      });
      if (strip) fail('now-strip', `${p}: ${strip}`);
      // Wide tables stack into cards on a phone and no stacked table pokes out sideways.
      const tw = await page.evaluate(() => [...document.querySelectorAll('table.tbl-stack')].filter(t => t.getBoundingClientRect().right > innerWidth + 2).length);
      if (tw) fail('tables', `${p}: ${tw} stacked table(s) wider than the phone`);
    }
    for (const e of errors) fail('js-error', `${p}: ${e}`);
  }

  // Emergency print control remains visible on mobile and invokes the browser print fallback.
  await page.goto(BASE_URL + "quick-reference.html");
  const printCard=page.locator("#print-emergency-card");
  if(!await printCard.isVisible())fail("emergency-print","Mobile print control hidden");
  await page.evaluate(()=>{window.print=()=>{window.__cardPrinted=true;};});
  await printCard.click();
  if(!await page.evaluate(()=>window.__cardPrinted===true))fail("emergency-print","Browser print fallback not invoked");
  await page.emulateMedia({media:"print"});
  if(await printCard.isVisible())fail("emergency-print","Print controls visible on printed card");
  await page.emulateMedia({media:"screen"});

  // Keep the two links to the quick reference sheet distinct from emergency step cards.
  await page.goto(BASE_URL + "print-essentials.html");
  if(await page.locator('.pe-actions a[href="quick-reference.html"]').innerText()!=="Quick Reference Sheet"||await page.locator('.pe-kit a[href="quick-reference.html"] strong').innerText()!=="2 · Quick Reference Sheet")fail("print-kit-labels","Quick Reference Sheet labels inconsistent");

  for(const [path,selector] of [["print-essentials.html","#print-emergency-steps"],["cards.html","#print-wallet-cards"]]){
    await page.goto(BASE_URL + path);
    const action=page.locator(selector);
    if(!await action.isVisible()||await action.getAttribute("href")!=="/native/print-emergency-card")fail("print-kit",path+": missing print action");
    await page.evaluate(()=>{window.print=()=>{window.__kitPrinted=true;};});
    await action.click();
    if(!await page.evaluate(()=>window.__kitPrinted===true))fail("print-kit",path+": browser fallback failed");
  }
  if(!await page.locator("#sidebar").evaluate(el=>el.classList.contains("sidebar"))||!await page.locator(".site-header").isVisible())fail("wallet-layout","Missing standard navigation shell");
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2))fail("wallet-layout","Wallet page wider than mobile screen");

  await page.goto(BASE_URL + "skills.html");
  await page.evaluate(()=>{window.skillsOpen("2.1");window.skillsStepNav(1);window.print=()=>{window.__skillPrinted=true;};});
  await page.locator(".sm-print-btn").click();
  if(!await page.evaluate(()=>window.__skillPrinted&&document.querySelectorAll("#skill-print-sheet .print-step").length>=5&&document.querySelector("#sm-body .sm-step-title")))fail("skills-print","Print snapshot did not preserve live step");
  await page.emulateMedia({media:"print"});
  if(!await page.locator("#skill-print-sheet").isVisible())fail("skills-print","Print-only sheet missing");
  await page.emulateMedia({media:"screen"});
  if(await page.locator("#skill-print-sheet").isVisible())fail("skills-print","Print sheet visible in reading mode");

  // Traverse practical-skill steps and ensure each displayed diagram belongs to the active step.
  await page.goto(BASE_URL + "skills.html");
  await page.locator('#skills-query').fill('compass');
  if(await page.locator('#skills-grid .skill-card').count()===0||await page.locator('#skills-grid .skill-card').count()>=36)fail('skills-search','Compass filter did not narrow skills');
  await page.locator('#skills-query').fill('unmatchable-skill-123');
  if(await page.locator('#skills-grid .skill-card').count()!==0)fail('skills-search','No-match filter returned skills');
  await page.locator('#skills-query').fill('');
  const skillArtIssues = await page.evaluate(() => {
    const issues = [];
    let reused = 0;
    for (const skill of SKILLS) {
      window.skillsOpen(skill.id);
      const seen = new Set();
      for (let i=0;i<skill.steps.length;i++) {
        window.skillsStepNav(1);
        const step=skill.steps[i];
        const body=document.getElementById("sm-body");
        const actual=body.querySelector(".sm-svg-wrap");
        const expected=step.svg && skill.steps.filter(x=>x.svg===step.svg).length===1;
        const key=skill.id+"-"+(i+1);
        if(body.querySelector(".sm-step-title")?.textContent!==step.title)issues.push(key+": wrong step title");
        if(!!actual!==!!expected)issues.push(key+": incorrect diagram presence");
        if(!!body.querySelector('.sm-text-only')===!!expected)issues.push(key+": incorrect text-only label");
        if(actual){
          if(actual.dataset.stepDiagram!==String(i+1))issues.push(key+": incorrect diagram step");
          const svg=actual.querySelector("svg");
          if(!svg||seen.has(svg.outerHTML))issues.push(key+": missing or repeated diagram");
          if(svg){seen.add(svg.outerHTML);if(svg.dataset.artworkSource){
            reused++;
            if(svg.querySelector("[data-s]"))issues.push(key+": unselected animation frames remain");
            for(const el of svg.querySelectorAll("[href]")){
              const target=el.getAttribute("href");
              if(target?.startsWith("#")&&!Array.from(svg.querySelectorAll("[id]")).some(x=>x.id===target.slice(1)))issues.push(key+": missing SVG reference");
            }
          }}
        }
      }
      if(skill.steps.length>1){
        window.skillsStepNav(-1);
        if(document.getElementById("sm-body").querySelector(".sm-step-title")?.textContent!==skill.steps[skill.steps.length-2].title)issues.push(skill.id+": previous step incorrect");
      }
      document.getElementById("sm-close").click();
    }
    if(reused<50)issues.push("Expected at least 50 reused step-specific diagrams, found "+reused);
    for(const skill of SKILLS.filter(s=>s.category==="knots")){
      if(skill.steps.some(st=>!st.svg||skill.steps.filter(x=>x.svg===st.svg).length!==1))issues.push("Missing unique ropework illustration: "+skill.id);
    }
    const transition=SKILLS.find(s=>s.id==="4.4").steps[4].svg;
    if(!transition?.includes('data-artwork-frame="3-4"')||!transition.includes('Before the roll')||!transition.includes('After rolling toward you'))issues.push("Recovery transition artwork missing");
    const original=SKILLS.flatMap(s=>s.steps).filter(step=>step.svg?.includes("data-original-schematic")).length;
    if(original!==137)issues.push("Expected 137 new schematic illustrations, found "+original);
    const bleed=SKILLS.find(s=>s.id==="4.1");
    if(bleed.steps.some(s=>s.timer)||!bleed.steps[0].body.includes("911"))issues.push("Bleeding care must not depend on a fixed timer");
    const infant=SKILLS.find(s=>s.id==="4.3").steps.find(s=>s.title==="Infant Choking");
    if(!infant.body.includes("heel of the hand")||!infant.body.includes("911"))issues.push("Infant choking correction regressed");
    return issues;
  });
  for(const issue of skillArtIssues)fail("skills-artwork",issue);
  const inventory=await page.evaluate(()=>({skills:SKILLS.length,steps:SKILLS.reduce((n,s)=>n+s.steps.length,0),illustrated:SKILLS.reduce((n,s)=>n+s.steps.filter(st=>st.svg&&s.steps.filter(x=>x.svg===st.svg).length===1).length,0),header:document.getElementById("skills-count").textContent,rabbit:SKILLS.find(s=>s.id==="5.3").steps[5].body,fire:SKILLS.find(s=>s.id==="1.3").instructorNotes.mistake}));
  if(inventory.skills!==36||inventory.steps!==204||inventory.illustrated!==196||!inventory.header.includes("196/204"))fail("skills-inventory","Incorrect practical skill totals");
  if(!inventory.rabbit.includes("40°F")||!inventory.fire.includes("Never teach"))fail("skills-consistency","Safety revisions regressed");
  // Verify schematic style definitions and the display/print modes on a representative wound-care illustration.
  await page.evaluate(()=>{window.skillsOpen("4.6");window.skillsStepNav(1);});
  const artStyleIssues=await page.evaluate(()=>{
    const problems=[];
    const selectors=new Set();
    for(const sheet of document.styleSheets){try{for(const rule of sheet.cssRules){for(const match of (rule.selectorText||"").matchAll(/\.([a-zA-Z][\w-]*)/g))selectors.add(match[1]);}}catch(e){}}
    const classes=new Set();
    for(const skill of SKILLS)for(const step of skill.steps)if(step.svg?.includes("data-original-schematic")){
      const root=new DOMParser().parseFromString(step.svg,"image/svg+xml");
      if(root.querySelector("parsererror"))problems.push(skill.id+": invalid SVG");
      for(const el of root.querySelectorAll("[class]"))for(const name of el.getAttribute("class").split(/\s+/))classes.add(name);
    }
    for(const name of classes)if(!selectors.has(name))problems.push("Undefined schematic CSS class: "+name);
    const svg=document.querySelector("#sm-body svg[data-original-schematic]");
    const label=svg?.querySelector(".dg-tb");
    if(!svg||!label||svg.getBoundingClientRect().width<=0||getComputedStyle(label).fill==="none")problems.push("Missing visible artwork/label");
    const before=document.body.className;
    for(const mode of ["mode-night","mode-day"]){
      document.body.classList.remove("mode-night","mode-day","mode-hc","mode-nv");
      document.body.classList.add(mode);
      if(!svg||svg.getBoundingClientRect().height<=0||getComputedStyle(label).visibility==="hidden")problems.push(mode+": artwork not visible");
    }
    document.body.className=before;
    return problems;
  });
  for(const issue of artStyleIssues)fail("skills-art-style",issue);
  await page.emulateMedia({media:"print"});
  if(await page.locator("#sm-body svg[data-original-schematic]").evaluate(el=>getComputedStyle(el).filter)!=="none")fail("skills-art-print","Modern schematic still inverted in print");
  await page.emulateMedia({media:"screen"});
  await page.locator("#sm-close").click();
  // Mobile viewer works without network, retains the exact SVG, and preserves step navigation.
  await page.evaluate(()=>window.skillsOpen("2.1"));
  if(!(await page.locator(".sm-art-coverage").innerText()).includes("5 of 5"))fail("skills-coverage","Incorrect illustrated count");
  await page.locator("#sm-next").click();
  const originalSvg=await page.locator("#sm-body .sm-svg-wrap svg").evaluate(el=>el.outerHTML);
  await page.context().setOffline(true);
  try {
    await page.locator(".sm-art-open").click();
    if(!await page.locator("#sm-art-dialog").isVisible())fail("skills-zoom","Viewer not open");
    if(await page.locator("#sm-body .sm-svg-wrap svg").count()!==0)fail("skills-zoom","Duplicate SVG while enlarged");
    const fitWidth=await page.locator("#sm-art-stage svg").evaluate(el=>el.getBoundingClientRect().width);
    await page.locator("#sm-art-plus").click();
    if(await page.locator("#sm-art-scale").innerText()!=="150%"||await page.locator("#sm-art-stage svg").evaluate(el=>el.getBoundingClientRect().width)<=fitWidth)fail("skills-zoom","Zoom did not enlarge art");
    await page.locator("#sm-art-fit").click();
    if(await page.locator("#sm-art-scale").innerText()!=="100%")fail("skills-zoom","Fit failed");
    await page.locator("#sm-art-close").click();
    if(await page.locator("#sm-art-dialog").isVisible()||await page.locator("#sm-body .sm-svg-wrap svg").evaluate(el=>el.outerHTML)!==originalSvg)fail("skills-zoom","Original artwork not restored");
    await page.locator("#sm-next").click();
    if(await page.locator("#sm-counter").innerText()!=="Step 2 of 5")fail("skills-zoom","Step navigation changed");
    await page.locator("#sm-close").click();
  } finally { await page.context().setOffline(false); }

  // Prev/Next walks the guide in menu order and never repeats a page.
  const deskContext = await structuralContext({ viewport: { width: 1280, height: 900 } });
  const desk = await deskContext.newPage();
  await desk.goto(BASE_URL + 'sections/food.html');
  const seen = [];
  for (let i = 0; i < 60; i++) {
    const here = new URL(desk.url()).pathname;
    if (seen.includes(here)) { fail('prev-next', `Next loops back to ${here}`); break; }
    seen.push(here);
    // Navigation links are built at DOMContentLoaded. Wait for the generated
    // pagination, not for every optional image/video to finish downloading.
    const nav = desk.locator('nav.section-pagination[aria-label="Previous and next page"]');
    await nav.waitFor({state:'attached',timeout:30000});
    const next = nav.locator('.pagination-next');
    if (!(await next.count())) break;
    const target = await next.evaluate(a => a.href);
    const [response] = await Promise.all([
      desk.waitForNavigation({waitUntil:'domcontentloaded',timeout:30000}),
      next.click()
    ]);
    if (!response || !response.ok() || desk.url() !== target) {
      fail('prev-next', `Navigation from ${here} to ${target} did not load the intended page (HTTP ${response?.status()}, URL ${desk.url()})`);
      break;
    }
    await desk.locator('h1').first().waitFor({state:'attached',timeout:10000});
  }
  if (seen.filter(s => s.includes('/sections/')).length !== sectionPages.length) {
    fail('prev-next', `following Next from the first section visits ${seen.filter(s => s.includes('/sections/')).length} of ${sectionPages.length} sections`);
  }

  // Emergency mode opens and renders every card; search ranks emergencies first.
  await desk.goto(BASE_URL + 'index.html#sos-bleeding');
  await desk.waitForSelector('.sos:not([hidden]) .sos-title', { timeout: 5000 }).catch(() => fail('emergency', '#sos-bleeding did not open emergency mode'));
  await desk.goto(BASE_URL + 'index.html');
  await desk.waitForFunction(() => window.guideSearch, null, { timeout: 8000 }).catch(() => fail('search', 'search.js never loaded'));
  const top = await desk.evaluate(() => window.guideSearch ? (window.guideSearch('bleeding')[0] || {}).id : null);
  if (top !== 'sos-bleeding') fail('search', `"bleeding" top result is ${top}, expected the urgent bleeding entry`);

  // Diagrams: Enlarge opens a full-screen copy, Esc closes it; tapping a
  // tagged feature highlights its matching part; draw-in cleans up after itself.
  await desk.goto(BASE_URL + 'sections/climate.html');
  await desk.waitForTimeout(300);
  if (!(await desk.$('#fig-look-garlic .dg-enlarge'))) fail('diagrams', 'climate.html: no Enlarge button on the lookalike diagram');
  else {
    await desk.click('#fig-look-garlic .dg-enlarge');
    const open = await desk.$eval('.dg-lb', l => l.classList.contains('open') && !!l.querySelector('svg')).catch(() => false);
    if (!open) fail('diagrams', 'Enlarge did not open the full-screen view');
    await desk.keyboard.press('Escape');
    if (await desk.$eval('.dg-lb', l => l.classList.contains('open')).catch(() => false)) fail('diagrams', 'Esc did not close the full-screen view');
    await desk.$eval('#fig-look-garlic', f => f.scrollIntoView({ block: 'center' }));
    await desk.waitForTimeout(3200);
    if (await desk.$('#fig-look-garlic svg.dg-anim, #fig-look-garlic [data-dg-pl]')) fail('diagrams', 'draw-in animation never finished / cleaned up');
    await desk.click('#fig-look-garlic text[data-hl="c1-spots"]');
    const n = await desk.$$eval('#fig-look-garlic .hl', a => a.length);
    if (n < 2) fail('diagrams', `tapping "Often dark spots" highlighted ${n} element(s), expected label + spots`);
  }

  // Diagram quality on every section: no label may stick out of its drawing area.
  for (const pg of sectionPages) {
    const response=await desk.goto(BASE_URL + pg);
    if(!response?.ok()||new URL(desk.url()).pathname!==new URL(BASE_URL+pg).pathname){fail('diagram-labels', `${pg}: intended document did not load`);continue;}
    await desk.waitForTimeout(120);
    const clipped = await desk.evaluate(() => {
      document.querySelectorAll('details').forEach(d => d.open = true);
      const bad = [];
      document.querySelectorAll('svg.dg-legacy, figure.dg svg').forEach(svg => {
        const r = svg.getBoundingClientRect(); if (r.width < 20) return;
        const vb = svg.getAttribute('viewBox').split(/[\s,]+/).map(Number);
        const sc = Math.min(r.width / vb[2], r.height / vb[3]);
        const ox = r.left + (r.width - vb[2] * sc) / 2, oy = r.top + (r.height - vb[3] * sc) / 2;
        svg.querySelectorAll('text').forEach(t => {
          const tr = t.getBoundingClientRect(); if (tr.width < 1 || !t.textContent.trim() || getComputedStyle(t).opacity === '0') return;
          const over = Math.max(ox - tr.left, tr.right - (ox + vb[2] * sc), oy - tr.top, tr.bottom - (oy + vb[3] * sc)) / sc;
          if (over > 2) bad.push(t.textContent.trim().slice(0, 30));
        });
      });
      return bad;
    });
    if (clipped.length) fail('diagram-labels', `${pg}: ${clipped.length} label(s) cut off at the edge of a diagram, e.g. "${clipped[0]}"`);
  }

  // Daylight mode: every top-level block is flipped, and true-colour art is flipped back.
  const dayCtx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await dayCtx.addInitScript(() => { try { localStorage.setItem('display-mode', 'mode-day'); } catch (e) {} });
  const day = await dayCtx.newPage();
  await day.goto(BASE_URL + 'sections/climate.html');
  await day.waitForTimeout(300);
  const dayState = await day.evaluate(() => {
    const f = el => el ? getComputedStyle(el).filter : '';
    return { on: document.body.classList.contains('mode-day'), main: f(document.querySelector('.main-content')), side: f(document.getElementById('sidebar')),
             plant: f(document.querySelector('.plant-card svg')), theme: (document.querySelector('meta[name="theme-color"]') || {}).content };
  });
  if (!dayState.on) fail('daylight', 'saved Daylight mode was not applied on load');
  if (!/invert/.test(dayState.main) || !/invert/.test(dayState.side)) fail('daylight', 'content or sidebar is not flipped to light');
  if (!/invert/.test(dayState.plant)) fail('daylight', 'plant identification art is not kept in its true colours');
  if (dayState.theme !== '#f5f8f7') fail('daylight', `browser toolbar colour is ${dayState.theme}, expected the light page colour`);
  await dayCtx.close();

  // Split figures: panels side by side on a wide screen, stacked on a phone.
  await desk.goto(BASE_URL + 'sections/climate.html');
  await desk.waitForTimeout(200);
  const wideCols = await desk.$eval('#fig-look-umbel .dg-cols', e => getComputedStyle(e).gridTemplateColumns.split(' ').length).catch(() => 0);
  if (wideCols !== 3) fail('panels', `lookalike comparison shows ${wideCols} column(s) on a wide screen, expected 3`);
  await page.goto(BASE_URL + 'sections/climate.html');
  await page.waitForTimeout(200);
  const phoneCols = await page.$eval('#fig-look-umbel .dg-cols', e => getComputedStyle(e).gridTemplateColumns.split(' ').length).catch(() => 0);
  if (phoneCols !== 1) fail('panels', `lookalike comparison shows ${phoneCols} column(s) on a phone, expected 1 (stacked)`);

  // Full-screen step player: enlarging a step-by-step diagram gives controls; arrow keys step; closing hands the step back.
  await desk.goto(BASE_URL + 'sections/knots.html');
  await desk.waitForTimeout(300);
  await desk.click('#fig-bowline .dg-steps-list li:nth-child(1)');
  await desk.evaluate(() => document.querySelector('#fig-bowline svg').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await desk.waitForTimeout(200);
  const lbp = await desk.evaluate(() => { const l = document.querySelector('.dg-lb'); return l && l.classList.contains('open') && l.classList.contains('is-player') && !l.querySelector('.dg-lb-steps').hidden; });
  if (!lbp) fail('fullscreen-player', 'enlarging a step-by-step diagram did not open the full-screen player');
  else {
    await desk.keyboard.press('ArrowRight'); await desk.keyboard.press('ArrowRight');
    const pos = await desk.$eval('.dg-lb-pos', e => e.textContent);
    if (pos !== 'Step 3 of 5') fail('fullscreen-player', `after two right-arrows the player says "${pos}"`);
    await desk.keyboard.press('Escape'); await desk.waitForTimeout(150);
    const back = await desk.$eval('#fig-bowline .dg-ctl-pos', e => e.textContent);
    if (back !== 'Step 3 of 5') fail('fullscreen-player', `the page did not pick up the step on close (shows "${back}")`);
  }

  // Knots: each of the six has a working step player, and the drawings are the generated ones.
  await desk.goto(BASE_URL + 'sections/knots.html');
  await desk.waitForTimeout(300);
  for (const id of ['fig-bowline', 'fig-clove', 'fig-tautline', 'fig-sheetbend', 'fig-trucker', 'fig-reef']) {
    const st = await desk.evaluate(i => { const f = document.getElementById(i); if (!f) return null;
      return { steps: +f.dataset.steps, items: f.querySelectorAll('.dg-steps-list li').length, ctl: !!f.querySelector('.dg-ctl'), full: !!document.getElementById(i + '-full'), rope: f.querySelectorAll('use.kn-a, use.kn-b').length }; }, id);
    if (!st) { fail('knots', `${id} is missing from knots.html`); continue; }
    if (st.steps !== st.items) fail('knots', `${id}: ${st.steps} frames but ${st.items} written steps`);
    if (!st.ctl || !st.full || st.rope < 3) fail('knots', `${id}: step player or rope drawing did not render`);
  }
  if ((await desk.$$('.knot-card')).length !== 6) fail('knots', 'the "Which knot?" chooser should have six cards');

  // Display modes: Night mode must put the red gel over everything and convert the
  // content to red; print must flip the older light-on-dark diagrams.
  const night = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await night.addInitScript(() => { try { localStorage.setItem('display-mode', 'mode-nv'); } catch (e) {} });
  const nv = await night.newPage();
  await nv.goto(BASE_URL + 'sections/metallurgy.html');
  await nv.waitForTimeout(300);
  const nvState = await nv.evaluate(() => {
    const gel = getComputedStyle(document.body, '::after');
    return { on: document.body.classList.contains('mode-nv'), gel: gel.mixBlendMode === 'multiply' && gel.position === 'fixed' && gel.backgroundColor === 'rgb(255, 0, 0)',
             filter: !!document.getElementById('ll-nv') && getComputedStyle(document.querySelector('.main-content')).filter.includes('ll-nv'),
             note: [...document.querySelectorAll('.nv-note')].every(n => getComputedStyle(n).display !== 'none') };
  });
  if (!nvState.on) fail('night-mode', 'saved Night mode was not applied on load');
  if (!nvState.gel) fail('night-mode', 'the red gel overlay (body::after, multiply) is missing — colours will leak');
  if (!nvState.filter) fail('night-mode', 'content is not passed through the #ll-nv red filter');
  if (!nvState.note) fail('night-mode', 'colour charts do not show their "cannot be read in Night mode" note');
  await nv.emulateMedia({ media: 'print' });
  const pr = await nv.evaluate(() => ({ legacy: [...document.querySelectorAll('svg.dg-legacy:not(.dg-truecolor)')].every(s => getComputedStyle(s).filter.includes('invert')),
                                        gel: getComputedStyle(document.body, '::after').display }));
  if (!pr.legacy) fail('print', 'older light-on-dark diagrams are not flipped for print');
  if (pr.gel !== 'none') fail('print', 'the Night-mode red gel would print');
  await night.close();

  // Step-by-step diagrams: Next advances the step and swaps what is shown.
  await desk.goto(BASE_URL + 'sections/navigation.html');
  await desk.waitForTimeout(300);
  if (!(await desk.$('#fig-polaris .dg-ctl'))) fail('players', 'navigation.html: Polaris step diagram has no controls');
  else {
    await desk.click('#fig-polaris .dg-ctl-btn[data-a="play"]');   // pause any auto-play
    await desk.click('#fig-polaris .dg-steps-list li:nth-child(1)');
    await desk.click('#fig-polaris .dg-ctl-btn[data-a="next"]');
    const pos = await desk.$eval('#fig-polaris .dg-ctl-pos', e => e.textContent);
    if (pos !== 'Step 2 of 4') fail('players', `after Next the Polaris diagram says "${pos}"`);
    const hiddenNow = await desk.$$eval('#fig-polaris [data-s="4-4"]', a => a.every(e => e.classList.contains('dg-off')));
    if (!hiddenNow) fail('players', 'step 4 parts are visible on step 2');
  }

  // Calculators: each one renders and reacts to its inputs.
  for (const [pg, kind, sel, val] of [['nbc', 'fallout', 'input[type=range]', '500'], ['food', 'bleach', 'input[type=number]', '40'], ['food', 'rain', 'input[type=number]', '1000'], ['energy', 'solar', 'input[type=number]', '1100']]) {
    await desk.goto(BASE_URL + 'sections/' + pg + '.html');
    const ok = await desk.waitForSelector(`.calc[data-calc=${kind}] .calc-ov`, { timeout: 5000 }).catch(() => null);
    if (!ok) { fail('calc', `${pg}.html: ${kind} calculator did not render`); continue; }
    const before = await desk.$eval(`.calc[data-calc=${kind}] .calc-ov`, e => e.textContent);
    await desk.$eval(`.calc[data-calc=${kind}] ${sel}`, (e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }, val);
    const after = await desk.$eval(`.calc[data-calc=${kind}] .calc-ov`, e => e.textContent);
    if (before === after || /NaN|—/.test(after)) fail('calc', `${pg}.html: ${kind} calculator did not update (${before} → ${after})`);
  }
  // Fixed numbers from the page text: 20 L clear water, 5–6% bleach = 43 drops; 550 Wh/day = 275 Ah at 12 V.
  await desk.goto(BASE_URL + 'sections/food.html'); await desk.waitForSelector('.calc[data-calc=bleach] .calc-ov');
  if (await desk.$eval('.calc[data-calc=bleach] [data-o=drops]', e => e.textContent) !== '43 drops') fail('calc', 'bleach dose for 20 L is not 43 drops');
  await desk.goto(BASE_URL + 'sections/energy.html'); await desk.waitForSelector('.calc[data-calc=solar] .calc-ov');
  if (await desk.$eval('.calc[data-calc=solar] [data-o=bat]', e => e.textContent) !== '275 Ah at 12 V') fail('calc', 'solar battery for 550 Wh/day is not 275 Ah (the page’s worked example)');

  const solarCalc='.calc[data-calc=solar]';
  await desk.locator(solarCalc+' input[id$=h]').fill('0');
  if(await desk.locator(solarCalc+' [data-o=pv]').textContent()!=='Enter valid values')fail('calc','Zero sunlight must not produce a sizing estimate');
  await desk.locator(solarCalc+' input[id$=h]').fill('4');
  if(await desk.locator(solarCalc+' [data-o=bat]').textContent()!=='275 Ah at 12 V')fail('calc','Valid solar input failed to recover');
  // Emergency water decision aid: reject suspected chemical contamination even when boiling is available.
  const wt = '.calc[data-calc=watertreat]';
  await desk.goto(BASE_URL + 'sections/food.html');
  await desk.waitForSelector(wt + ' [data-o=decision]');
  await desk.locator(wt + ' select[id$=src]').selectOption('chem');
  if (await desk.$eval(wt + ' [data-o=decision]', e => e.textContent) !== 'Do not drink') fail('calc', 'chemical contamination must be rejected');
  await desk.locator(wt + ' select[id$=src]').selectOption('unknown');
  await desk.locator(wt + ' select[id$=method]').selectOption('6');
  if (await desk.$eval(wt + ' [data-o=decision]', e => e.textContent) !== '8 drops') fail('calc', 'EPA 6% one gallon dose must be 8 drops');
  await desk.locator(wt + ' select[id$=look]').selectOption('2');
  if (await desk.$eval(wt + ' [data-o=decision]', e => e.textContent) !== '16 drops') fail('calc', 'EPA double dose must be 16 drops');

  // US printable household plan: check generated labels and preserved entries.
  await desk.goto(BASE_URL + 'sections/prepping.html');
  const prepPlan='.calc[data-calc=prepplan]';
  await desk.waitForSelector(prepPlan+' .pp-foot');
  const planFooter=await desk.locator(prepPlan+' .pp-foot').textContent();
  const planForm=await desk.locator(prepPlan+' .pp-form').innerText();
  if(!planFooter.includes('911')||!planFooter.includes('1-800-222-1222')||/999 for emergencies|NHS 111|105 power cut|BBC local radio/i.test(planFooter+' '+planForm))fail('personal-prep-plan','Legacy UK emergency contact guidance');
  await desk.locator(prepPlan+' [name=oc]').fill('Test out-of-area contact');
  await desk.reload();
  await desk.waitForSelector(prepPlan+' [name=oc]');
  if(await desk.locator(prepPlan+' [name=oc]').inputValue()!=='Test out-of-area contact')fail('personal-prep-plan','Saved contact not retained');
  await desk.locator(prepPlan+' [name=oc]').fill('');
  // US stockpile regression: six people for 90 days, one gallon and 2,000 kcal each daily.
  await desk.goto(BASE_URL + 'sections/prep-stockpile.html');
  const sp = '.calc[data-calc=stockpile]';
  await desk.waitForSelector(sp + ' [data-o=water]');
  await desk.locator(sp + ' input[id$=p]').fill('6');
  await desk.locator(sp + ' select[id$=d]').selectOption('90');
  const water = await desk.$eval(sp + ' [data-o=water]', e => Number(e.textContent.replace(/[^0-9.]/g, '')));
  const energy = await desk.$eval(sp + ' [data-o=energy]', e => Number(e.textContent.replace(/[^0-9.]/g, '')));
  if (water !== 540 || energy !== 1080000) fail('calc', 'US stockpile 6 x 90: ' + water + ' gal, ' + energy + ' kcal');
  await desk.goto(BASE_URL + 'sections/prep-buy.html');
  await desk.waitForSelector('.calc[data-calc=buylist] [data-price]');
  const spend = await desk.$eval('.calc[data-calc=buylist] [data-o=spend]', e => e.textContent);
  if (!/^\$\d+\.\d{2}$/.test(spend)) fail('calc', 'US shopping total formatting: ' + spend);

  // US vehicle payload and water storage weight estimators: known numerical cases.
  const amount = async (selector) => Number((await desk.$eval(selector, e => e.textContent)).replace(/[^0-9.-]/g, ''));
  const setCalc = async (selector, value) => desk.$eval(selector, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', {bubbles:true})); }, String(value));
  const close = (a,b) => Number.isFinite(a) && Math.abs(a-b)<0.15;
  await desk.goto(BASE_URL + 'sections/prep-urban.html');
  const fl = '.calc[data-calc=floorload]';
  await desk.waitForSelector(fl+' [data-o=kg]', {state:'attached'});
  for(const [k,v] of [['g',5],['t',2],['n',8],['a',4]]) await setCalc(fl+' input[id$='+k+']',v);
  if(!close(await amount(fl+' [data-o=kg]'),349.6) || !close(await amount(fl+' [data-o=kn]'),87.4)) fail('calc-us','water storage: expected 349.6 lb and 87.4 lb/sq ft');
  await setCalc(fl+' input[id$=a]',0);
  if(await desk.$eval(fl+' [data-o=kn]',e=>e.textContent)!=='Enter footprint') fail('calc-us','zero footprint not rejected');
  await desk.goto(BASE_URL + 'sections/prep-van.html');
  const vl = '.calc[data-calc=vanload]';
  await desk.waitForSelector(vl+' [data-o=tot]', {state:'attached'});
  for(const [k,v] of [['m',9000],['r',7000],['p',500],['w',20],['g',40],['a',100]]) await setCalc(vl+' input[id$='+k+']',v);
  if(!close(await amount(vl+' [data-o=tot]'),7806.8) || !close(await amount(vl+' [data-o=left]'),1193.2)) fail('calc-us','vehicle payload estimate is incorrect');
  await setCalc(vl+' input[id$=p]',2000);
  if(!(await desk.$eval(vl+' .vl-bar',e=>e.classList.contains('over')))) fail('calc-us','vehicle overload warning not activated');
  const vr = '.calc[data-calc=vanrange]';
  await desk.waitForSelector(vr+' [data-o=mi]', {state:'attached'});
  for(const [k,v] of [['t',10],['j',0],['e',20],['n',0],['h',0]]) await setCalc(vr+' input[id$='+k+']',v);
  await setCalc(vr+' select[id$=u]','mpg');
  if(await amount(vr+' [data-o=mi]')!==200) fail('calc-us','10 US gallons at 20 mpg should give 200 miles');
  await setCalc(vr+' input[id$=e]',0);
  if(await desk.locator(vr+' [data-o=mi]').textContent()!=='Enter valid values')fail('calc-us','Zero economy returned a range estimate');
  await setCalc(vr+' input[id$=e]',20);
  if(await amount(vr+' [data-o=mi]')!==200)fail('calc-us','Range did not recover after invalid input');
  const vp='.calc[data-calc=vanpower]';
  for(const [k,v] of [['f',20],['g',16],['p',2],['w',2]]) await setCalc(vp+' input[id$='+k+']',v);
  if(await desk.$eval(vp+' [data-o=h2o]',e=>e.textContent)!=='5 days')fail('calc-us','RV 20 gal / 2 people / 2 gal should last 5 days');

  // Sun clock: London midsummer noon sun stands about 62° high; the overhang shades the window then.
  await desk.goto(BASE_URL + 'sections/shelter.html'); await desk.waitForSelector('.calc[data-calc=sun] .calc-ov', { timeout: 5000 }).catch(() => fail('calc', 'shelter.html: sun clock did not render'));
  if (await desk.$('.calc[data-calc=sun]')) {
    await desk.$eval('.calc[data-calc=sun] input[id$=d]', e => { e.value = 172; e.dispatchEvent(new Event('input')); });
    await desk.$eval('.calc[data-calc=sun] input[id$=t]', e => { e.value = 12; e.dispatchEvent(new Event('input')); });
    const alt = await desk.$eval('.calc[data-calc=sun] [data-o=alt]', e => e.textContent), win = await desk.$eval('.calc[data-calc=sun] [data-o=win]', e => e.textContent);
    if (!alt.startsWith('62°') || win !== '0%') fail('calc', `sun clock: London midsummer noon gives "${alt}", window ${win}`);
  }
  // Morse trainer renders the code for SOS.
  await desk.goto(BASE_URL + 'sections/communications.html');
  const mo = await desk.waitForSelector('.calc[data-calc=morse] .mo-code .mo-ch', { timeout: 5000 }).catch(() => null);
  if (!mo) fail('calc', 'communications.html: Morse trainer did not render');
  else if (await desk.$$eval('.calc[data-calc=morse] .mo-code i', a => a.map(i => i.className).join(' ')) !== 'mo-dot mo-dot mo-dot mo-dash mo-dash mo-dash mo-dot mo-dot mo-dot') fail('calc', 'Morse trainer does not show SOS as ··· ––– ···');

  // Knots tie themselves: switching to "Watch it tie" shows the drawing; at the end every rope piece is fully laid.
  await desk.goto(BASE_URL + 'sections/knots.html'); await desk.waitForTimeout(300);
  for (const id of ['fig-bowline', 'fig-clove', 'fig-tautline', 'fig-sheetbend', 'fig-reef']) {
    if (!(await desk.$('#' + id + ' .kn-mode'))) { fail('knots', `${id}: no "Watch it tie" switch`); continue; }
    await desk.click('#' + id + ' .kn-mode [data-m=tie]');
    await desk.$eval('#' + id + ' .kn-bar input', e => { e.value = 1000; e.dispatchEvent(new Event('input')); });
    const r = await desk.$eval('#' + id, f => ({ shown: !f.querySelector('.kn-tie').hidden, notLaid: [...f.querySelectorAll('.kn-front .ks-r')].filter(p => parseFloat(p.style.strokeDashoffset) > 0.5).length }));
    if (!r.shown || r.notLaid) fail('knots', `${id}: tie view ${r.shown ? '' : 'not shown, '}${r.notLaid} rope pieces not laid at the end`);
  }

  // Plant or lookalike?: nine cards; answering turns the card and scores it.
  await desk.goto(BASE_URL + 'sections/climate.html');
  if (!(await desk.waitForSelector('.calc[data-calc=lookalike] .lk-choice', { timeout: 5000 }).catch(() => null))) fail('game', 'climate.html: lookalike game did not deal a card');
  else {
    const n = await desk.$eval('#lk-cards', t => t.content.querySelectorAll('svg').length);
    if (n !== 9) fail('game', `lookalike game has ${n} cards, expected 9`);
    const hidden = await desk.$eval('.lk-front svg', s => [...s.querySelectorAll('text')].some(t => +t.getAttribute('y') < 62));
    if (hidden) fail('game', 'the front of a lookalike card still shows its name or verdict');
    await desk.click('.lk-choice >> nth=0');
    if (!(await desk.$('.lk-card.turned'))) fail('game', 'answering did not turn the card');
  }
  // Moon dial: a known date. 15 Nov 2026 is six days after new moon: waxing crescent, about a third lit.
  { const mp = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await mp.clock.install({ time: new Date('2026-11-15T20:00:00') });
    await mp.goto(BASE_URL + 'sections/navigation.html');
    const ok = await mp.waitForSelector('.calc[data-calc=moon] .mn-name', { timeout: 5000 }).catch(() => null);
    const name = ok ? await mp.$eval('.calc[data-calc=moon] .mn-name', e => e.textContent) : '';
    const pct = ok ? await mp.$eval('.calc[data-calc=moon] .mn-pct', e => e.textContent) : '';
    if (name !== 'Waxing crescent' || !/^3\d% lit/.test(pct)) fail('calc', `moon dial for 15 Nov 2026 says "${name}", "${pct}"`);
    await mp.close(); }
  // US planning wheel opens on this month and advances correctly; constellation finder retains its independent London fixture.
  { const mp = await browser.newPage({ viewport: { width: 1280, height: 900 }, timezoneId: 'Europe/London' });
    await mp.clock.install({ time: new Date('2026-11-15T22:00:00Z') });
    await mp.goto(BASE_URL + 'sections/climate.html');
    const sw = await mp.waitForSelector('.calc[data-calc=seasons] .sw-month', { timeout: 5000 }).catch(() => null);
    const mo = sw ? await sw.textContent() : '', chips = sw ? await mp.$$eval('.calc[data-calc=seasons] .sw-chips span', a => a.map(x => x.textContent)) : [];
    if (mo !== 'November' || !chips.includes('Winter preparation')) fail('calc', `US planning wheel opens on "${mo}" with ${chips.join(', ')}`);
    if (sw) {
      const wheel = '.calc[data-calc=seasons]';
      await mp.click(wheel + ' [data-a=next]');
      const dec = await mp.$eval(wheel + ' .sw-month', e => e.textContent);
      const task = await mp.$eval(wheel + ' [data-o=g]', e => e.textContent);
      if (dec !== 'December' || !/order seeds/.test(task)) fail('calc', `US garden wheel next month: ${dec}, ${task}`);
      await mp.click(wheel + ' [data-a=now]');
      if (await mp.$eval(wheel + ' .sw-month', e => e.textContent) !== 'November') fail('calc', 'US garden wheel This month did not restore November');
    }
    await mp.goto(BASE_URL + 'sections/navigation.html');
    const sk = await mp.waitForSelector('.calc[data-calc=stars] .sk-up-now b', { timeout: 5000 }).catch(() => null);
    const up = sk ? await mp.$eval('.calc[data-calc=stars] .sk-up-now', e => e.textContent) : '';
    if (!/Capella ENE, 5\d° up/.test(up)) fail('calc', `constellation finder from London: "${up}"`);
    await mp.click('.calc[data-calc=stars] .sk-up'); await mp.clock.runFor(200);
    if (!/straight up/.test(await mp.$eval('.calc[data-calc=stars] .sk-read', e => e.textContent))) fail('calc', 'constellation finder: Overhead did not look up');
    await mp.close(); }
  // Exploded views come apart and explain the part tapped.
  for (const [pg, v] of [['energy', 'stove'], ['build-water', 'well'], ['build-water', 'biosand'], ['energy', 'pma']]) {
    await desk.goto(BASE_URL + 'sections/' + pg + '.html');
    const sel = `.calc[data-calc=explode][data-view=${v}]`;
    if (!(await desk.waitForSelector(sel + ' .ex-ly', { timeout: 5000, state: 'attached' }).catch(() => null))) { fail('calc', `${pg}.html: ${v} exploded view did not draw`); continue; }
    await desk.click(sel + ' .ex-go');
    await desk.$eval(sel + ' .ex-ly', e => e.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    const r = await desk.$eval(sel, b => [b.classList.contains('ex-open-v'), b.querySelector('.ex-info').textContent]);
    if (!r[0] || !/\. \S/.test(r[1])) fail('calc', `${v} exploded view: open ${r[0]}, info "${r[1]}"`);
  }
  // Generator matcher: pedal + treadmill motor gives ~50 W at ~700 RPM; a hand-cranked car alternator gives nothing (its field eats it).
  await desk.goto(BASE_URL + 'sections/energy.html');
  if (await desk.waitForSelector('.calc[data-calc=genmatch] .calc-ov', { timeout: 5000 }).catch(() => null)) {
    const g = sel => desk.$$eval('.calc[data-calc=genmatch] .calc-ov', a => a.map(x => x.textContent));
    let v = await g();
    if (!/^7\d\d RPM/.test(v[0]) || !/≈ (4\d|5\d|6\d) W/.test(v[2])) fail('calc', `generator matcher, pedal + treadmill: ${v.join(' | ')}`);
    await desk.selectOption('.calc[data-calc=genmatch] select >> nth=0', 'hand'); await desk.selectOption('.calc[data-calc=genmatch] select >> nth=1', 'alternator');
    v = await g();
    if (!/nothing/.test(v[2])) fail('calc', `generator matcher, hand crank + alternator should give nothing: ${v[2]}`);
  } else fail('calc', 'energy.html: generator matcher did not render');
  await desk.goto(BASE_URL + 'sections/build-power.html');
  if (!(await desk.waitForSelector('.calc[data-calc=genwave] .gw-svg path', { timeout: 5000, state: 'attached' }).catch(() => null))) fail('calc', 'build-power.html: generator animation did not draw');
  // Water chooser: river water with a stove says boil; sea water without fire says do not drink.
  await desk.goto(BASE_URL + 'sections/food.html');
  const chooser = '.calc[data-calc=watertreat]';
  if (await desk.waitForSelector(chooser + ' [data-o=decision]', { timeout: 5000 }).catch(() => null)) {
    const decision = () => desk.$eval(chooser + ' [data-o=decision]', e => e.textContent);
    if (await decision() !== 'Rolling boil: 1 minute(s)') fail('calc', 'water chooser default boil: ' + await decision());
    await desk.locator(chooser + ' select[id$=alt]').selectOption('3');
    if (await decision() !== 'Rolling boil: 3 minute(s)') fail('calc', 'water chooser high elevation: ' + await decision());
    await desk.locator(chooser + ' select[id$=src]').selectOption('sea');
    if (await decision() !== 'Do not drink') fail('calc', 'water chooser saltwater with heat: ' + await decision());
    await desk.locator(chooser + ' select[id$=method]').selectOption('none');
    if (await decision() !== 'Do not drink') fail('calc', 'water chooser saltwater without heat: ' + await decision());
  } else fail('calc', 'food.html: water chooser did not render');
  // Biodiesel calculator: 20 L at titration 2 with NaOH → (3.5 + 2) × 20 ÷ 0.99 ≈ 111 g, methanol 4 L.
  await desk.goto(BASE_URL + 'sections/fuel.html');
  if (await desk.waitForSelector('.calc[data-calc=biodiesel] .calc-ov', { timeout: 5000 }).catch(() => null)) {
    const v = await desk.$$eval('.calc[data-calc=biodiesel] .calc-ov', a => a.map(x => x.textContent));
    if (!/^111 g NaOH/.test(v[0]) || !/^4 L/.test(v[1])) fail('calc', `biodiesel calculator for 20 L, titration 2: ${v.join(' | ')}`);
  } else fail('calc', 'fuel.html: biodiesel calculator did not render');
  // Water flow: follows the page's head table (3 m on 25 mm MDPE ≈ 8 L/min, 0.29 bar).
  await desk.goto(BASE_URL + 'sections/build-water.html');
  if (await desk.waitForSelector('.calc[data-calc=waterflow] .calc-ov', { timeout: 5000 }).catch(() => null)) {
    const v = await desk.$$eval('.calc[data-calc=waterflow] .calc-ov', a => a.map(x => x.textContent));
    if (!v[0].startsWith('4.3 psi') || !/≈ 2\.4 gal\/min/.test(v[1])) fail('calc', `water flow at 10 ft: ${v.join(' | ')}`);
  } else fail('calc', 'build-water.html: water-flow calculator did not render');

  // Machines run and step through their stages.
  for (const [pg, kind] of [['vehicles', 'engine'], ['metallurgy', 'forge'], ['build-water', 'handpump'], ['projects', 'ram'], ['climate', 'fronts'], ['climate', 'firelay']]) {
    await desk.goto(BASE_URL + 'sections/' + pg + '.html');
    if (!(await desk.waitForSelector(`.calc[data-calc=${kind}] .mc-svg *`, { timeout: 5000, state: "attached" }).catch(() => null))) { fail('machines', `${pg}.html: ${kind} did not draw`); continue; }
    const a = await desk.$eval(`.calc[data-calc=${kind}] .mc-phases .on`, e => e.textContent);
    await desk.click(`.calc[data-calc=${kind}] .mc-step`);
    const b = await desk.$eval(`.calc[data-calc=${kind}] .mc-phases .on`, e => e.textContent);
    if (a === b) fail('machines', `${kind}: "Next stage" did not move on`);
  }
  // Living sky (Navigation): draws, says the moon phase, and is not treated as an enlargeable diagram.
  await desk.goto(BASE_URL + 'sections/navigation.html'); await desk.waitForTimeout(300);
  const sky = await desk.evaluate(() => ({ svg: !!document.querySelector('.sky-panel .home-sky svg'), note: (document.querySelector('.sky-panel .sky-note') || {}).textContent || '', zoom: !!document.querySelector('.home-sky .dg-zoomable, .sky-panel > .dg-enlarge') }));
  if (!sky.svg || !/moon|lit/.test(sky.note) || sky.zoom) fail('home-sky', `navigation sky: drawn ${sky.svg}, note "${sky.note}", enlarge ${sky.zoom}`);

  // Home bunker scene: animating, and not treated as an enlargeable diagram.
  await desk.goto(BASE_URL + 'index.html'); await desk.waitForTimeout(300);
  const hero = await desk.evaluate(() => ({ svg: !!document.querySelector('.hero-scene svg.scene'), running: document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.hero-scene')).length, zoom: !!document.querySelector('.hero-scene .dg-zoomable, .hero-scene .dg-enlarge') }));
  if (!hero.svg || !hero.running || hero.zoom) fail('home-scene', `home scene: drawn ${hero.svg}, ${hero.running} animations, enlarge ${hero.zoom}`);

  // New step players exist and have controls.
  await desk.goto(BASE_URL + 'sections/medical.html'); await desk.waitForTimeout(300);
  for (const id of ['fig-cpr-steps', 'fig-choking-steps', 'fig-splint-steps', 'fig-tourniquet-steps', 'fig-recovery-steps'])
    if (!(await desk.$('#' + id + ' .dg-ctl'))) fail('players', `medical.html: ${id} has no controls`);

  // Exercise the Android-only home without requiring native bridges.
  const personal = await browser.newContext({ viewport: {width:390,height:844}, isMobile:true, hasTouch:true, serviceWorkers:'block' });
  // Small valid PMTiles v3 PNG fixture: one zoom-zero raster tile.
  const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6GQAAAAASUVORK5CYII=','base64');
  const root=Buffer.from([1,0,1,pixel.length,1]),meta=Buffer.from('{}'),hdr=Buffer.alloc(127);
  hdr.write('PMTiles');hdr[7]=3;
  const tileOffset=127+root.length+meta.length;
  for(const [pos,value] of [[8,127],[16,root.length],[24,127+root.length],[32,meta.length],[40,tileOffset],[48,0],[56,tileOffset],[64,pixel.length],[72,1],[80,1],[88,1]])hdr.writeBigUInt64LE(BigInt(value),pos);
  hdr[96]=1;hdr[97]=1;hdr[98]=1;hdr[99]=2;hdr[100]=0;hdr[101]=0;
  for(const [pos,value] of [[102,-1800000000],[106,-850000000],[110,1800000000],[114,850000000]])hdr.writeInt32LE(value,pos);
  const fixture=Buffer.concat([hdr,root,meta,pixel]);
  const varint=n=>{const a=[];while(n>127){a.push((n&127)|128);n>>>=7;}a.push(n);return Buffer.from(a);};
  const bytesField=(id,b)=>Buffer.concat([varint(id*8+2),varint(b.length),b]);
  const numField=(id,n)=>Buffer.concat([varint(id*8),varint(n)]);
  const geometry=Buffer.concat([9,0,4096,10,8192,0].map(varint));
  const feature=Buffer.concat([numField(3,2),bytesField(4,geometry)]);
  const vectorTile=bytesField(3,Buffer.concat([bytesField(1,Buffer.from('roads')),bytesField(2,feature),numField(5,4096),numField(15,2)]));
  const vh=Buffer.from(hdr);vh[99]=1;vh.writeBigUInt64LE(BigInt(vectorTile.length),64);
  const vroot=Buffer.concat([Buffer.from([1,0,1]),varint(vectorTile.length),Buffer.from([1])]);
  if(vroot.length!==root.length)throw Error('Unexpected vector fixture root length');
  const vectorFixture=Buffer.concat([vh,vroot,meta,vectorTile]);
  const gzip=require('node:zlib').gzipSync;
  const compressedTile=gzip(vectorTile),compressedRoot=gzip(Buffer.concat([Buffer.from([1,0,1]),varint(compressedTile.length),Buffer.from([1])])),compressedMeta=gzip(meta);
  const gh=Buffer.from(vh),go=127+compressedRoot.length+compressedMeta.length;
  gh[97]=gh[98]=2;
  for(const [pos,value] of [[16,compressedRoot.length],[24,127+compressedRoot.length],[32,compressedMeta.length],[40,go],[56,go],[64,compressedTile.length]])gh.writeBigUInt64LE(BigInt(value),pos);
  const gzipFixture=Buffer.concat([gh,compressedRoot,compressedMeta,compressedTile]);
  const realFile=process.env.LL_REAL_MAP;
  const realMap=realFile?require('node:fs').readFileSync(realFile):null;
  const realHeader=realMap?{west:realMap.readInt32LE(102)/1e7,south:realMap.readInt32LE(106)/1e7,east:realMap.readInt32LE(110)/1e7,north:realMap.readInt32LE(114)/1e7}:null;
  const archiveForMode=mode=>mode==='real'?realMap:mode==='gzip'?gzipFixture:mode==='vector'?vectorFixture:fixture;
  const mapId='33333333-3333-3333-3333-333333333333',missingId='44444444-4444-4444-4444-444444444444';
  let mapMode='empty',rangeReads=0;
  await personal.route('http://last-light.reference.local/**', async route => {
    const u = new URL(route.request().url());
    if(u.pathname==='/native/resources.json'){await route.fulfill({json:[{id:'11111111-1111-1111-1111-111111111111',name:'Wouxun KG-935G User Manual.pdf',size:12345,available:true}]});return;}
    if(u.pathname==='/native/maps.json'){await route.fulfill({json:mapMode==='empty'?[]:[{id:missingId,name:'Disconnected map',size:fixture.length,available:false},{id:mapId,name:mapMode==='real'?'Real Memphis map':mapMode==='gzip'?'Gzip fixture':mapMode==='vector'?'Vector fixture':'Raster fixture',size:archiveForMode(mapMode).length,tileType:['vector','gzip','real'].includes(mapMode)?1:2,...(mapMode==='real'?realHeader:{west:-180,south:-85,east:180,north:85}),available:true}]});return;}
    if(u.pathname==='/native/map-bytes/'+mapId){
      if(mapMode==='broken'){await route.fulfill({status:409,body:'changed'});return;}
      const m=/^bytes=(\d+)-(\d+)$/.exec('bytes='+u.searchParams.get('start')+'-'+u.searchParams.get('end'));
      if(!m){await route.fulfill({status:416,body:'range required'});return;}
      const archive=archiveForMode(mapMode);
      const start=Number(m[1]),end=Math.min(Number(m[2]),archive.length-1);rangeReads++;
      await route.fulfill({status:206,headers:{'Content-Range':'bytes '+start+'-'+end+'/'+archive.length,'Content-Type':'application/octet-stream'},body:archive.subarray(start,end+1)});return;
    }
    if(u.pathname==='/native/ai-zim-search.json'&&u.searchParams.get('q')?.includes('cistern')){await route.fulfill({json:{hits:[{id:'22222222-2222-2222-2222-222222222222',path:'Cistern_water_purification',title:'Cistern water purification',book:'Test archive',text:'Cistern water purification — synthetic library fixture, not real-world treatment guidance.'}],searched:1,total:1,failed:0,partial:false}});return;}
    if(u.pathname==='/native/ai-zim-search.json'){await route.fulfill({json:{hits:[...['Food storage','Radio antennas','Map symbols'].map((title,i)=>({id:'22222222-2222-2222-2222-222222222222',path:'irrelevant_'+i,title,book:'Test archive',text:'Unrelated reference text.'})),{id:'22222222-2222-2222-2222-222222222222',path:'Heat_exhaustion_epidemiology',title:'Heat exhaustion epidemiology',book:'WikiMed',text:'Heat exhaustion epidemiology: this is a synthetic test excerpt. This is a test excerpt.'}],searched:1,total:1,failed:0,partial:false,diagnostics:[{book:'WikiMed',status:'Matching article found'}]}});return;}
    if(u.pathname==='/native/zims.json'){await route.fulfill({json:[{id:'22222222-2222-2222-2222-222222222222',name:'wikipedia_en_medicine_mini_2026-10.zim',title:'WikiMed',size:12345,available:true}]});return;}
    const response = await route.fetch({url:new URL(u.pathname.slice(1)+u.search, BASE_URL).href});
    await route.fulfill({response});
  });
  await personal.addInitScript(()=>{window.LastLightAI={status:()=>JSON.stringify({available:true,model:'',state:'idle'}),start:()=>false,cancel:()=>{}};});
  const pHome = await personal.newPage();
  await pHome.goto("http://last-light.reference.local/quick-reference.html");
  const nativePrint=pHome.locator("#print-emergency-card");
  if(!await nativePrint.isVisible()||await nativePrint.getAttribute("href")!=="/native/print-emergency-card")fail("emergency-print","Native print action missing");
  await pHome.goto('http://last-light.reference.local/sections/bug-out-bag.html');
  const bagText=await pHome.locator('.content-wrapper').innerText();
  if(!bagText.includes('At least 1 US gallon/person/day')||!bagText.includes('At least 3 US gallons of stored water')||bagText.includes('3 L/person/day')||bagText.includes('local/BBC'))fail('bag-us-consistency','Inconsistent water or broadcast guidance');
  if(!await pHome.locator('body').evaluate(e=>e.classList.contains('ll-personal-static-art')))fail('personal-art','Static decoration mode missing');
  if(await pHome.locator('.sec-art .sa-ring').count()&&await pHome.locator('.sec-art .sa-ring').first().evaluate(e=>getComputedStyle(e).animationName)!=='none')fail('personal-art','Decorative animations still running');
  await pHome.goto('http://last-light.reference.local/about.html');
  if(!await pHome.locator('#personal-about').isVisible()||!await pHome.locator('#personal-about').innerText().then(v=>v.includes('What we built')&&v.includes('Bunker Bot')))fail('personal-about','Personal About missing');
  const drill=pHome.locator('#ll-offline-drill');
  if(await drill.count()!==1||await drill.evaluate(e=>e.open))fail('offline-drill','Missing collapsed readiness drill');
  await drill.locator('summary').click();
  if(!await drill.locator('ol').isVisible()||await drill.locator('li').count()!==6)fail('offline-drill','Incomplete manual check');
  for(const href of ['quick-reference.html','skills.html','literature.html','maps.html']){
    if(await drill.locator('a[href="'+href+'"]').count()!==1)fail('offline-drill','Missing local link '+href);
  }
  if(!await drill.innerText().then(t=>t.includes('An unavailable resource is not a pass')&&t.includes('Do not uninstall')))fail('offline-drill','Missing acceptance safeguards');
  if(await pHome.locator('#sidebar a[href="changelog.html"]').count())fail('personal-about','Changelog still in sidebar');
  if(await pHome.locator('#personal-about a[href="https://github.com/hamtechautomation/survivalai"]').count()!==1)fail('personal-about','Original attribution missing');
  await pHome.goto('http://last-light.reference.local/changelog.html');await pHome.waitForURL('**/about.html');
  await pHome.waitForFunction(()=>typeof window.guideSearch==='function');
  if(await pHome.evaluate(()=>window.guideSearch('changelog version history',100).some(e=>e.section==='changelog')))fail('personal-about','Changelog appears in search');
  // Cross-section combustion guidance must not contradict the US home safety guidance.
  for(const [page,required,forbidden] of [['bug-out-bag','An open window or CO alarm does not make indoor use safe','used outdoors or in a well-ventilated space'],['fire-warmth','without obstructing exits, required ventilation','HETAS-installed'],['field-shelter','A smoke hole does not establish safety','a stone hearth with a smoke hole'],['shelter','Do not substitute improvised ductwork','two cardboard tubes']]){
    await pHome.goto('http://last-light.reference.local/sections/'+page+'.html');
    const body=await pHome.locator('.content-wrapper').innerText();
    if(!body.includes(required)||body.includes(forbidden))fail('combustion-safety','Inconsistent active guidance: '+page);
  }
  // Verify the actual offline engineering pages and printable water card agree with US safety guidance.
  for(const [page,selector,required,forbidden] of [
    ['build-water','#wells','Never enter a well','A lowered candle'],
    ['build-water','#quick-ref','at least 1 US gallon/person/day','OR: SODIS'],
    ['energy','#electronics-repair','Never bypass a fuse','Never bypass with foil permanently'],
    ['build-structures','#timber','engineered temporary bracing','Raise each bent with pike poles']
  ]){
    await pHome.goto('http://last-light.reference.local/sections/'+page+'.html');
    const body=await pHome.locator(selector).innerText();
    if(!body.includes(required)||body.includes(forbidden))fail('engineering-safety','Inconsistent safety text: '+page+selector);
  }

  await pHome.goto('http://last-light.reference.local/index.html');
  if (!(await pHome.locator('#personal-home').isVisible())) fail('personal-home','Android shortcuts are hidden');
  if (await pHome.locator('#personal-home .personal-shortcut').count() !== 8) fail('personal-home','expected eight shortcuts');
  if (await pHome.locator('details.personal-fold[open]').count() !== 1) fail('personal-home','only artwork should start open');
  if (!(await pHome.locator('details.personal-fold').first().getAttribute('open')!==null)) fail('personal-home','artwork should be first and open');
  await pHome.getByText('Browse All Sections',{exact:true}).click();
  if (!(await pHome.locator('.sections-grid-layout').isVisible())) fail('personal-home','guide sections did not expand');
  await pHome.locator('#personal-search').click();
  if (!(await pHome.locator('.palette').isVisible())) fail('personal-home','search shortcut did not open search');
  if (await pHome.evaluate(() => document.documentElement.scrollWidth) > 392) fail('personal-home','horizontal overflow');
  await pHome.waitForFunction(()=>typeof window.guideSearch==='function');
  const usSearch=await pHome.evaluate(()=>{
    const check=(q,id)=>window.guideSearch(q,100).find(e=>e.id===id);
    return {
      bunker:check('FEMA safe room building permits','prep-bunkers-7')?.title,
      livestock:check('livestock poultry state agriculture','prep-rural-4')?.title,
      water:check('water systems rainwater harvesting head pressure','build-water-overview')?.file,
      structures:check('rafter span timber framing','build-structures-overview')?.file,
      legacy:window.guideSearch('Yorkshire Cumbria Wales Scottish Highlands',100).some(e=>/^region-/.test(e.section)),
      hiddenBotany:!!check('Botanical Illustrations and Lookalike Practice','climate-uk-edibles'),
      readiness:check('medical readiness medication allergies emergency contacts','medical-readiness-quick')?.anchor,
      utility:check('older disabled relatives utility medical needs','family-prepping-5')?.content
    };
  });
  if(usSearch.bunker!=='US Safe Room Permits and Building Rules'||usSearch.livestock!=='US Livestock Care and Local Rules'||usSearch.water!=='sections/build-water.html'||usSearch.structures!=='sections/build-structures.html'||usSearch.legacy||usSearch.hiddenBotany)fail('personal-us-search','US metadata or legacy filtering incorrect: '+JSON.stringify(usSearch));
  if(usSearch.readiness!=='#quick-ref'||!usSearch.utility?.includes('no guaranteed priority restoration')||usSearch.utility.includes('priority services register'))fail('personal-us-search','Medical readiness or utility search metadata incorrect');
  // Exercise the three dynamically rendered gear destinations through real search taps.
  for (const [query, anchor] of [['Water & Purification Gear','cat-water'],['Medical Gear & First Aid Supplies','cat-medical'],['Bug-Out Bag Contents','cat-bob']]) {
    await pHome.goto('http://last-light.reference.local/index.html');
    await pHome.locator('#personal-search').click();
    await pHome.waitForFunction(()=>typeof window.guideSearch==='function');
    await pHome.locator('.palette-input').fill(query);
    const link = pHome.locator('.palette-item[href="gear.html#'+anchor+'"]').first();
    await link.click({timeout:10000});
    await pHome.locator('#'+anchor).waitFor({state:'attached',timeout:10000});
    if (new URL(pHome.url()).hash !== '#'+anchor) fail('search-gear','Wrong destination for '+query);
  }
  await pHome.goto('http://last-light.reference.local/index.html');
  await pHome.locator('#aria-toggle').click();
  await pHome.waitForFunction(()=>document.querySelector('.aria-status-label')?.textContent.includes('Offline reference search'));
  const modelOptions=pHome.locator('#ll-ai-model-options');
  await modelOptions.waitFor({state:'attached',timeout:30000});
  await pHome.locator('#aria-settings-toggle').click();
  if(!(await modelOptions.isVisible()))fail('offline-bunker','Model options not visible in settings');
  if(await pHome.locator('.aria-system-prompt').isVisible())fail('offline-bunker','Legacy web system prompt visible on Android');
  if(!(await pHome.locator('#ll-ai-settings-done').isVisible()))fail('offline-bunker','Settings Done button missing');
  if(await pHome.locator('#ll-ai-download-4b').getAttribute('href')!=="https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/892322e1c0d25bf63f43c26df479b666d74e7a1b/Qwen3-4B-Instruct-2507-Q4_K_M.gguf"||await pHome.locator('#ll-ai-download-3b').getAttribute('href')!=="https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/main/qwen2.5-3b-instruct-q4_k_m.gguf")fail('offline-bunker','Model download links differ from benchmark models');
  if(await modelOptions.getAttribute('open')!==null)fail('offline-bunker','Model options should remain collapsed');
  const performanceOptions=pHome.locator('#ll-ai-performance-options');
  if(!(await performanceOptions.isVisible())||await performanceOptions.getAttribute('open')!==null)fail('offline-bunker','CPU settings missing or expanded');
  await performanceOptions.locator(':scope > summary').click();
  const profileChoice=pHome.locator('#ll-ai-performance');
  if(await profileChoice.locator('select').count()||await profileChoice.locator('button[data-profile]').count()!==4)fail('offline-bunker','CPU controls must use direct buttons');
  if(await profileChoice.getAttribute('data-value')!=='fast-prompt')fail('offline-bunker','New settings must default to Faster prompt');
  const advanced=profileChoice.locator('#ll-ai-advanced-performance');
  if(await advanced.getAttribute('open')!==null||await profileChoice.locator('[data-profile="fast-answer"]').isVisible()||await pHome.locator('#ll-ai-run-benchmark').isVisible()||!(await profileChoice.locator('[data-profile="fast-prompt"]').isVisible())||!(await profileChoice.locator('[data-profile="low-power"]').isVisible()))fail('offline-bunker','Basic and advanced CPU settings not separated');
  await advanced.locator(':scope > summary').click();
  for(const mode of ['fast-prompt','low-power','balanced','fast-answer','fast-prompt']){
    const choice=profileChoice.locator('button[data-profile="'+mode+'"]');
    await choice.click();
    if(await profileChoice.getAttribute('data-value')!==mode||await choice.getAttribute('aria-pressed')!=='true'||await profileChoice.locator('button[aria-pressed="true"]').count()!==1||!(await choice.textContent()).includes('Selected'))fail('offline-bunker','CPU selection incorrect: '+mode);
    if(await pHome.evaluate(()=>localStorage.getItem('ll-ai-performance'))!==mode)fail('offline-bunker','CPU profile not saved: '+mode);
  }
  await performanceOptions.locator(':scope > summary').click();
  const awakeChoice=pHome.locator('#ll-ai-keep-awake');
  if(!(await awakeChoice.isChecked()))fail('offline-bunker','Keep-awake should default on');
  await awakeChoice.uncheck();
  if(await pHome.evaluate(()=>localStorage.getItem('ll-ai-keep-awake'))!=='off')fail('offline-bunker','Keep-awake disabled preference not saved');
  await awakeChoice.check();
  if(await pHome.evaluate(()=>localStorage.getItem('ll-ai-keep-awake'))!=='on')fail('offline-bunker','Keep-awake enabled preference not saved');
  if(await pHome.locator('.aria-toolbar a[href="/native/select-ai-model"]').count()!==1)fail('offline-bunker','Existing model picker missing');
  await modelOptions.locator('summary').click();
  if(!(await pHome.locator('#ll-ai-download-4b').isVisible())||!(await pHome.locator('#ll-ai-download-3b').isVisible()))fail('offline-bunker','Model links not visible when expanded');
  await modelOptions.locator('summary').click();
  await pHome.locator('#ll-ai-memory-options > summary').click();
  await pHome.evaluate(()=>{window.LastLightAI.memoryStatus=()=>JSON.stringify({availableMiB:3200,totalMiB:12000,lowMemory:false,loaded:true});window.LastLightAI.releaseModel=()=>{window.modelReleased=true;return true;};});
  await pHome.locator('#ll-ai-memory-check').click();
  if(!(await pHome.locator('#ll-ai-memory-status').textContent()).includes('3200 MiB'))fail('offline-bunker','RAM diagnostic missing');
  await pHome.locator('#ll-ai-release-model').click();
  if(!await pHome.evaluate(()=>window.modelReleased))fail('offline-bunker','Model release bridge not called');
  await pHome.locator('#ll-ai-settings-done').click();

  await pHome.locator('#aria-input').fill('purify drinking water');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-messages')?.textContent.includes('Reference excerpts'),{},{timeout:60000});
  if(await pHome.locator('#aria-messages .aria-citation-badge').count()<1)fail('offline-bunker','original citations missing');
  if((await pHome.locator('#aria-messages .aria-citation-badge').innerText()).includes('Auxiliary Generators'))fail('offline-bunker','unrelated generator source in drinking water search');
  if(await pHome.locator('#aria-messages a[href="/sections/food.html#water-purification"]').count()!==1)fail('offline-bunker','updated US water guide link missing');
  // Mock only the native bridge to exercise compact prompts and staged UI.
  await pHome.evaluate(()=>{
    let active=false,checks=0;
    window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:active?(++checks>3?'ready':'processing'):'idle',promptDone:128,promptTotal:512,text:checks>3?'Test offline answer. **Backup plan** <img src=x onerror=alert(1)>':''}),start:(sys,q,limit)=>{window.testPrompt={sys,q,limit};active=true;return true;},setPerformanceProfile:mode=>{window.testCPUProfile=mode;return true;},setKeepScreenAwake:enabled=>{window.testKeepAwake=enabled;return true;},cancel:()=>{}};
  });
  await pHome.locator('#aria-input').fill('How much water should a family of six store for 30 days?');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-messages')?.textContent.includes('180 US gallons'),{},{timeout:10000});
  if(await pHome.evaluate(()=>!!window.testPrompt||window.testKeepAwake!==undefined))fail('offline-bunker','water calculation unnecessarily called model or keep-awake bridge');
  if(await pHome.locator('a[href="/sections/prep-home.html#water"]').count()!==1)fail('offline-bunker','water storage reference link missing');
  await pHome.locator('#aria-input').fill('prepare for a power outage');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-messages')?.textContent.includes('Test offline answer.'),{},{timeout:60000});
  if(await pHome.evaluate(()=>window.testCPUProfile)!=='fast-prompt')fail('offline-bunker','Selected CPU profile was not forwarded to the native bridge');
  if(await pHome.evaluate(()=>window.testKeepAwake)!==true)fail('offline-bunker','Enabled keep-awake not forwarded before inference');
  if(await pHome.evaluate(()=>window.testPrompt.sys.length>1800||!window.testPrompt.sys.includes('Home Preparedness (US)')))fail('offline-bunker','compact household guide missing');
  if(await pHome.locator('#aria-messages .aria-message-content strong').filter({hasText:'Backup plan'}).count()!==1)fail('offline-bunker','bold answer not rendered');
  if(await pHome.locator('#aria-messages .aria-message-content img').count())fail('offline-bunker','model output interpreted as HTML');
  if(await pHome.locator('#aria-messages a[href="/sections/prep-home.html#light"]').count()!==1)fail('offline-bunker','home guide citation missing');
  if(await pHome.locator('.aria-answer-timing').count()!==1)fail('offline-bunker','answer timing missing');
  if(await pHome.evaluate(()=>window.testPrompt.limit!==192||!window.testPrompt.sys.includes('80–100 words')))fail('offline-bunker','concise answer budget missing');
  await pHome.evaluate(()=>{
    window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:window.detailStarted?'ready':'idle',lengthLimited:true,text:window.detailStarted?'Test detailed answer.':''}),start:(sys,q,limit)=>{window.detailStarted=true;window.detailLimit=limit;window.detailPrompt=sys;return true;},cancel:()=>{}};
  });
  await pHome.locator('#aria-input').fill('Explain in detail how to prepare for a power outage');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-messages')?.textContent.includes('Answer reached its length limit'),{},{timeout:60000});
  if(await pHome.evaluate(()=>window.detailLimit!==384))fail('offline-bunker','detailed answer budget missing');
  if(await pHome.evaluate(()=>{const marker='For immediate danger, advise appropriate emergency help.';const a=window.testPrompt.sys,b=window.detailPrompt;const end=a.indexOf(marker)+marker.length;return !a.includes(marker)||!b.includes(marker)||a.slice(0,end)!==b.slice(0,end)||!b.includes('Give a focused answer with no repetition.');}))fail('offline-bunker','Stable safety prompt prefix or detailed instructions changed');
  await pHome.evaluate(()=>{
    window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:window.kiwixStarted?'ready':'idle',text:window.kiwixStarted?'Test Kiwix answer.':'',warmStart:true,loadMs:50,promptMs:1200,generationMs:3400,promptCached:128,promptTotal:512,generationThreads:4,promptThreads:6,generatedTokens:34,thermalStart:0,thermalEnd:1,thermalPeak:2}),start:(sys,q,limit)=>{window.kiwixStarted=true;window.kiwixPrompt=sys;return true;},cancel:()=>{}};
  });
  await pHome.locator('#aria-input').fill('What are the differences between heat exhaustion and heat stroke, and how should I respond to each? Use my offline reference library.');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-messages')?.textContent.includes('Call 911 immediately and begin active cooling'),{},{timeout:10000});
  if(await pHome.evaluate(()=>!!window.kiwixStarted))fail('offline-bunker','heat emergency unnecessarily called model');
  if(await pHome.locator('a[href="/sections/medical.html#temperature"]').count()!==1)fail('offline-bunker','heat emergency source link missing');
  await pHome.locator('#aria-input').fill('Explain the differences between GMRS, FRS and amateur radio in the United States. Include licensing requirements and their usefulness for family emergency communications.');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-messages')?.textContent.includes('Communications — US radio services (built-in regulatory reference; not AI-generated)'),{},{timeout:10000});
  const radioAnswer=await pHome.locator('#aria-messages .aria-message-content').last().textContent();
  if(!radioAnswer.includes('Individual FCC license required')||!radioAnswer.includes('No individual license is required')||!radioAnswer.includes('50 W')||!radioAnswer.includes('Amateur radio (ham)'))fail('offline-bunker','Radio rules summary incomplete');
  if(await pHome.evaluate(()=>!!window.kiwixStarted))fail('offline-bunker','Radio regulatory comparison unnecessarily called model');
  if(await pHome.locator('a[href="/sections/communications.html#us-radio-services"]').count()!==1)fail('offline-bunker','Radio regulatory source link missing');
  await pHome.locator('#aria-input').fill('Explain heat exhaustion epidemiology.');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-messages')?.textContent.includes('Test Kiwix answer.'),{},{timeout:60000});
  if(await pHome.evaluate(()=>!window.kiwixPrompt.includes('WikiMed — Heat exhaustion epidemiology')||!window.kiwixPrompt.includes('This is a test excerpt.')))fail('offline-bunker','linked Kiwix excerpt missing from AI prompt');
  if(await pHome.locator('a[href="/native/kiwix-open/22222222-2222-2222-2222-222222222222?article=Heat_exhaustion_epidemiology"]').count()!==1)fail('offline-bunker','linked article citation missing');
  if(await pHome.locator('.aria-kiwix-sources details summary').filter({hasText:'Book search details'}).count()!==1)fail('offline-bunker','per-book diagnostics missing');
  if(await pHome.evaluate(()=>window.kiwixPrompt.length>1700))fail('offline-bunker','linked-article prompt too long');
  const timings=await pHome.locator('.aria-answer-timing').last().textContent();
  if(!timings.includes('Search ')||!timings.includes('Load 0.1s (warm)')||!timings.includes('Prompt 1.2s')||!timings.includes('Generate 3.4s')||!timings.includes('Cache 128/512 prompt tokens')||!timings.includes('CPU 6 prompt / 4 gen threads')||!timings.includes('Prefill 320.0 tok/s')||!timings.includes('Output 34 tokens · Decode 10.0 tok/s')||!timings.includes('Thermal None → Light (sampled peak Moderate)'))fail('offline-bunker','native stage timings missing: '+timings);
  // General family communications questions should use the matched local guide
  // before scanning personal books, while retaining the actual question.
  await pHome.evaluate(()=>{
    window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:window.familyPlanPrompt?'ready':'idle',text:window.familyPlanPrompt?'Family plan test answer.':''}),start:(sys,q,limit)=>{window.familyPlanPrompt={sys,q,limit};return true;},cancel:()=>{}};
  });
  const familyQuestion='What should a household emergency contact plan include if cellular service and electricity are unavailable?';
  const beforeLibraryNotes=await pHome.locator('#aria-messages .aria-pdf-sources, #aria-messages .aria-kiwix-sources').count();
  await pHome.locator('#aria-input').fill(familyQuestion);
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-messages')?.textContent.includes('Family plan test answer.')&&document.querySelector('#aria-send')?.textContent.trim()==='Send',{},{timeout:60000});
  if(await pHome.evaluate(q=>window.familyPlanPrompt.q!==q||!window.familyPlanPrompt.sys.includes('out-of-area contact')||!window.familyPlanPrompt.sys.includes('scheduled check-ins')||!window.familyPlanPrompt.sys.includes('landlines may fail')||!window.familyPlanPrompt.sys.includes('two-way radios')||!window.familyPlanPrompt.sys.includes('only receive alerts'),familyQuestion))fail('offline-bunker','Family guide-first prompt incorrect');
  if(await pHome.locator('#aria-messages a[href="/sections/communications.html#family-comms"]').count()!==1||await pHome.locator('#aria-messages .aria-guide-first-note').count()!==1)fail('offline-bunker','Family guide-first source or disclosure missing');
  if(await pHome.locator('#aria-messages .aria-pdf-sources, #aria-messages .aria-kiwix-sources').count()!==beforeLibraryNotes)fail('offline-bunker','Unexpected personal source search display on guide-first route');
  // Exercise actual bundled HTML retrieval, not a fabricated index excerpt.
  await pHome.evaluate(()=>{
    window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:window.guidePrompt?'ready':'idle',text:window.guidePrompt?'Guide test answer.':''}),start:(sys,q,limit)=>{window.guidePrompt=sys;return true;},cancel:()=>{}};
  });
  await pHome.locator('#aria-input').fill('What do contour lines on a topographic map tell me?');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-messages')?.textContent.includes('Guide test answer.')&&document.querySelector('#aria-send')?.textContent.trim()==='Send',{},{timeout:60000});
  if(await pHome.evaluate(()=>!window.guidePrompt.includes('Last Light built-in guide')||!/steep slope/i.test(window.guidePrompt)||!window.guidePrompt.includes('water flows downhill away')||window.guidePrompt.length>1800))fail('offline-bunker','Relevant compact bundled map passage missing');
  if(await pHome.locator('#aria-messages .aria-citation-badge a[href="/sections/navigation.html#topo-maps"], #aria-messages .aria-citation-badge a[href="/sections/navigation-no-gps.html#os-map"]').count()!==1)fail('offline-bunker','Bundled guide anchor link missing');
  await pHome.evaluate(()=>{
    window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:window.waterSafetyPrompt?'ready':'idle',text:window.waterSafetyPrompt?'Water safety test answer.':''}),start:(sys,q,limit)=>{window.waterSafetyPrompt=sys;return true;},cancel:()=>{}};
  });
  await pHome.locator('#aria-input').fill('Explain in detail why water collected from a roof is not automatically safe to drink.');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-messages')?.textContent.includes('Water safety test answer.')&&document.querySelector('#aria-send')?.textContent.trim()==='Send',{},{timeout:60000});
  if(await pHome.evaluate(()=>!window.waterSafetyPrompt.includes('Roof runoff can contain germs and chemicals')||!window.waterSafetyPrompt.includes('do not assume boiling or filtering makes it safe')||window.waterSafetyPrompt.split('Reference material:')[1]?.trim()!==''))fail('offline-bunker','Updated drinking-water guidance mixed with unrelated evidence');
  if(await pHome.locator('#aria-messages .aria-citation-badge a[href="/sections/field-water.html#rain"]').count()!==1)fail('offline-bunker','Rainwater guide link missing');
  const waterNote=pHome.locator('#aria-messages .aria-displayed-reference').last();
  if(await waterNote.getAttribute('open')===null||!(await waterNote.textContent()).includes('Boiling does not remove fuel, toxic chemicals'))fail('offline-bunker','Water safety reference was not independently visible');
  await pHome.evaluate(()=>{
    window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:window.urgentGuidePrompt?'ready':'idle',text:window.urgentGuidePrompt?'Urgent guide test answer.':''}),start:(sys,q,limit)=>{window.urgentGuidePrompt=sys;return true;},cancel:()=>{}};
  });
  await pHome.locator('#aria-input').fill('In practical terms, What is the difference between a tornado watch and a tornado warning?');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-messages')?.textContent.includes('Urgent guide test answer.')&&document.querySelector('#aria-send')?.textContent.trim()==='Send',{},{timeout:60000});
  if(await pHome.evaluate(()=>!window.urgentGuidePrompt.split('Reference material:')[1]?.includes('Shelter immediately')||!window.urgentGuidePrompt.includes('basement')||!window.urgentGuidePrompt.includes('include what to do now')||!window.urgentGuidePrompt.includes('before severe weather')))fail('offline-bunker','Urgent guide lost its immediate protective action');
  if(await pHome.locator('#aria-messages .aria-citation-badge a[href="/sections/prep-24h.html#tornado"]').count()!==1)fail('offline-bunker','Tornado guide link missing');
  const urgentNote=pHome.locator('#aria-messages .aria-displayed-reference').last();
  if(await urgentNote.getAttribute('open')===null||!(await urgentNote.textContent()).includes('Shelter immediately'))fail('offline-bunker','Urgent shelter reference was not independently visible');
  // Additional guide-first routes must read actual HTML, preserve the question,
  // provide the correct local citation, and avoid unnecessary library scans.
  for(const [q,href,...terms] of [["How does partial shade affect solar panels?","/sections/solar-power.html#panel-shade","photovoltaic cells","bypass diodes"],["What should I mark on a paper map before a prolonged outage?","/sections/navigation-no-gps.html#collapse","alternate routes","known flood hazards"]]){
    await pHome.evaluate(()=>{
      window.expandedGuidePrompt=null;
      window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:window.expandedGuidePrompt?'ready':'idle',text:window.expandedGuidePrompt?'Expanded guide test answer.':''}),start:(sys,q,limit)=>{window.expandedGuidePrompt={sys,q,limit};return true;},cancel:()=>{}};
    });
    const prior=await pHome.locator('#aria-messages .aria-guide-first-note').count();
    const libraries=await pHome.locator('#aria-messages .aria-pdf-sources, #aria-messages .aria-kiwix-sources').count();
    await pHome.locator('#aria-input').fill(q);
    await pHome.locator('#aria-send').click();
    await pHome.waitForFunction(()=>!!window.expandedGuidePrompt&&document.querySelector('#aria-send')?.textContent.trim()==='Send',{},{timeout:60000});
    if(await pHome.evaluate(({q,terms})=>window.expandedGuidePrompt.q!==q||!terms.every(t=>window.expandedGuidePrompt.sys.includes(t)),{q,terms}))fail('offline-bunker','Incorrect expanded guide context: '+q);
    if(await pHome.locator('#aria-messages .aria-guide-first-note').count()!==prior+1||await pHome.locator('#aria-messages .aria-citation-badge a[href="'+href+'"]').count()!==1)fail('offline-bunker','Expanded guide link or disclosure missing: '+q);
    if(await pHome.locator('#aria-messages .aria-pdf-sources, #aria-messages .aria-kiwix-sources').count()!==libraries)fail('offline-bunker','Expanded guide unexpectedly scanned personal library: '+q);
  }
  await pHome.evaluate(()=>{window.reviewedStarts=0;window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:'idle'}),start:()=>{window.reviewedStarts++;return false;},cancel:()=>{}};});
  for(const [q,href,terms] of [
    ['How should I organize my shelf-stable food inventory?','/sections/prep-stockpile.html#rotation',['oldest suitable food','quantity','quality, not safety','Infant formula']],
    ['Can ordinary filtering alone make roof runoff safe to drink?','/sections/field-water.html#rain',['harmful chemicals','known-safe','cannot establish potable']],
    ['When contour lines form a V across a stream, which way does the water flow?','/sections/navigation.html#topo-maps',['upstream','downhill','away from the V tip']],
    ['How do I read contour line spacing on a topo map?','/sections/navigation.html#topo-maps',['uniform slope','not necessarily flat']],
    ['Can a normal Meshtastic LoRa node replace a voice radio for spoken calls?','/sections/communications.html#mesh',['not live voice calls','not universally required']],
    ['What is the difference between watts and watt-hours when choosing a portable power station?','/sections/solar-power.html#portable',['ideal','continuous output','startup surge']],
    ['What is the difference between simplex radio communication and a radio repeater?','/sections/communications.html#simplex-repeater',['direct radio-to-radio','receives and retransmits','not a universal requirement']],
    ['How can Meshtastic and GMRS radios complement each other during a prolonged power outage?','/sections/communications.html#mesh-voice-backup',['text check-ins','licensed GMRS voice','battery power','Practice routinely','never assume emergency responders']],
    ['How should a family in a mobile home prepare when a tornado watch is issued and a warning might follow?','/sections/prep-24h.html#tornado',['Shelter immediately','Mobile homes are unsafe','before severe weather']]
  ]){
    await pHome.locator('#aria-input').fill(q);
    await pHome.locator('#aria-send').click();
    await pHome.waitForFunction(()=>document.querySelector('#aria-messages .aria-message:last-child')?.textContent.includes('built-in reference (not AI-generated)')&&document.querySelector('#aria-send')?.textContent.trim()==='Send',{},{timeout:10000});
    const reply=pHome.locator('#aria-messages .from-aria:not(.aria-thinking)').last();
    const body=await reply.textContent();
    if(!terms.every(t=>body.includes(t))||await reply.locator('a[href="'+href+'"]').count()!==1||await pHome.evaluate(()=>window.reviewedStarts)!==0)fail('offline-bunker','Reviewed direct reference failed: '+q);
  }
  await pHome.locator('#aria-input').fill('What is the weight of 2.5 US gallons of water?');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-messages')?.textContent.includes('20.85 lb')&&document.querySelector('#aria-send')?.textContent.trim()==='Send',{},{timeout:10000});
  if(await pHome.locator('#aria-messages a[href="/sections/field-water.html#need"]').count()!==1)fail('offline-bunker','Calculated water weight source link missing');
  await pHome.locator('#aria-input').fill('In practical terms, What should a basic household emergency kit contain?');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-messages')?.textContent.includes('Basic household emergency kit (built-in checklist')&&document.querySelector('#aria-send')?.textContent.trim()==='Send',{},{timeout:10000});
  const kitReply=pHome.locator('#aria-messages .from-aria .aria-message-content').last();
  if(!(await kitReply.textContent()).includes('one US gallon per person per day')||!(await kitReply.textContent()).includes('at least three days')||!(await kitReply.textContent()).includes('First aid kit')||await kitReply.locator('a[href="/sections/prep-home.html#household-kit"]').count()!==1)fail('offline-bunker','Household checklist incorrect or incomplete');

  // One-button benchmark uses fixed native inputs and does not alter the draft/chat or saved CPU choice.
  await pHome.evaluate(()=>{
    window.benchCalls=[];let mode='fast-prompt',done=false;
    window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:done?'ready':'idle',text:done?'Synthetic benchmark text.':'',generatedTokens:64,generationMs:3200,promptCached:50,promptTotal:51,thermalStart:0,thermalEnd:1,thermalPeak:1}),setPerformanceProfile:m=>{mode=m;return true;},start:(sys,q,limit)=>{window.benchCalls.push({mode,sys,q,limit});done=true;return true;},cancel:()=>{}};
  });
  await pHome.locator('#aria-input').fill('Keep this unsent draft');
  const chatBefore=await pHome.locator('#aria-messages').innerText();
  await pHome.locator('#aria-settings-toggle').click();
  if(await pHome.locator('#ll-ai-performance-options').getAttribute('open')===null)await pHome.locator('#ll-ai-performance-options > summary').click();
  if(await pHome.locator('#ll-ai-advanced-performance').getAttribute('open')===null)await pHome.locator('#ll-ai-advanced-performance > summary').click();
  await pHome.locator('#ll-ai-run-benchmark').click();
  await pHome.waitForFunction(()=>document.querySelector('#ll-ai-benchmark-report')?.textContent.includes('Complete.'),{},{timeout:10000});
  if(await pHome.evaluate(()=>{
    const t=document.querySelector('.aria-toolbar'),r=document.querySelector('#ll-ai-benchmark-report'),b=document.querySelector('#ll-ai-benchmark-box');
    const tr=t.getBoundingClientRect(),rr=r.getBoundingClientRect();
    return getComputedStyle(t).overflowY!=='auto'||t.scrollHeight<=t.clientHeight||tr.bottom>innerHeight+1||rr.top<tr.top-1||rr.top>=tr.bottom||!b.textContent.includes('Four threads:')||!b.textContent.includes('Six threads:');
  }))fail('offline-bunker','Benchmark results clipped or settings not scrollable');
  await pHome.locator('#ll-ai-keep-awake').scrollIntoViewIfNeeded();
  if(await pHome.evaluate(()=>{const t=document.querySelector('.aria-toolbar').getBoundingClientRect(),r=document.querySelector('#ll-ai-keep-awake').getBoundingClientRect();return r.top<t.top-1||r.bottom>t.bottom+1||r.bottom>innerHeight;}))fail('offline-bunker','Lower Android settings not reachable');
  if(await pHome.evaluate(()=>window.benchCalls.length!==3||window.benchCalls.map(x=>x.mode).join(',')!=='fast-prompt,fast-prompt,fast-answer'||window.benchCalls.some(x=>x.limit!==64||x.q!==window.benchCalls[0].q||x.sys!==window.benchCalls[0].sys)||localStorage.getItem('ll-ai-performance')!=='fast-prompt'||!JSON.parse(localStorage.getItem('ll-ai-last-benchmark')||'{}').report?.includes('Six threads:')))fail('offline-bunker','Benchmark profile sequence, persistence or input changed');
  if(await pHome.locator('#aria-input').inputValue()!=='Keep this unsent draft'||await pHome.locator('#aria-messages').innerText()!==chatBefore)fail('offline-bunker','Benchmark modified chat or draft');
  await pHome.locator('#aria-settings-toggle').click();
  // Verify that reference access and failure handling survive a native error,
  // a rejected start and subsequent recovery using a synthetic native bridge.
  await pHome.evaluate(()=>{
    window.failureStarted=false;window.failureMode='generating';
    window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:window.failureStarted?window.failureMode:'idle',text:window.failureStarted?'UNFINISHED MODEL FRAGMENT':'',promptDone:200,promptTotal:200,error:window.failureMode==='error'?'Synthetic decode error':''}),start:()=>{window.failureStarted=true;return true;},cancel:()=>{}};
  });
  await pHome.locator('#aria-input').fill('How does partial shade affect solar panels?');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>!!window.failureStarted&&document.querySelector('#aria-messages .aria-message:last-child .aria-displayed-reference[open]')&&document.querySelector('#aria-send')?.textContent.trim()==='Stop',{},{timeout:10000});
  const pending=pHome.locator('#aria-messages .from-aria:not(.aria-thinking)').last();
  if(!(await pending.locator('.aria-displayed-reference').textContent()).includes('photovoltaic cells'))fail('offline-bunker','Reference not visible during inference');
  await pHome.evaluate(()=>{window.failureMode='error';});
  await pHome.waitForFunction(()=>document.querySelector('#aria-send')?.textContent.trim()==='Send'&&!!document.querySelector('.aria-ai-diagnostic'),{},{timeout:10000});
  if(!(await pending.textContent()).includes('Synthetic decode error')||!(await pending.textContent()).includes('Built-in guide excerpt')||(await pending.textContent()).includes('UNFINISHED MODEL FRAGMENT'))fail('offline-bunker','Failed inference did not safely preserve reference');
  await pHome.evaluate(()=>{window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:'generating',text:'OLD OUTPUT'}),start:()=>false,cancel:()=>{}};});
  await pHome.locator('#aria-input').fill('How does partial shade affect solar panels?');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-send')?.textContent.trim()==='Send'&&document.querySelector('#aria-messages .aria-message:last-child')?.textContent.includes('Offline model could not start'),{},{timeout:10000});
  const rejected=pHome.locator('#aria-messages .from-aria:not(.aria-thinking)').last();
  if(!(await rejected.textContent()).includes('photovoltaic cells')||(await rejected.textContent()).includes('OLD OUTPUT'))fail('offline-bunker','Busy runtime rejection lost the reference');
  await pHome.evaluate(()=>{window.recoveryStarted=false;window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:window.recoveryStarted?'ready':'idle',text:window.recoveryStarted?'Recovered model answer.':''}),start:()=>{window.recoveryStarted=true;return true;},cancel:()=>{}};});
  await pHome.locator('#aria-input').fill('What should I mark on a paper map before a prolonged outage?');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-send')?.textContent.trim()==='Send'&&document.querySelector('#aria-messages .aria-message:last-child')?.textContent.includes('Recovered model answer.'),{},{timeout:10000});
  if(await pHome.locator('#aria-messages .aria-displayed-reference').last().getAttribute('open')!==null)fail('offline-bunker','Recovered ordinary reference did not collapse');
  // Explicit source requests must reach linked books even for drinking-water topics.
  await pHome.evaluate(()=>{window.LastLightAI={status:()=>JSON.stringify({available:true,model:'test.gguf',state:'idle'}),start:()=>{window.quoteUnexpectedGeneration=true;return false;},cancel:()=>{}};});
  await pHome.locator('#aria-input').fill('Quote my library on cistern water purification.');
  await pHome.locator('#aria-send').click();
  await pHome.waitForFunction(()=>document.querySelector('#aria-send')?.textContent.trim()==='Send'&&document.querySelector('#aria-messages .aria-message:last-child')?.textContent.includes('synthetic library fixture'),{},{timeout:30000});
  if(await pHome.evaluate(()=>window.quoteUnexpectedGeneration===true))fail('offline-bunker','Explicit quotation started AI generation');
  if(await pHome.locator('#aria-messages a[href="/native/kiwix-open/22222222-2222-2222-2222-222222222222?article=Cistern_water_purification"]').count()!==1)fail('offline-bunker','Explicit water-library citation missing');



  // Active apartment guidance must not suggest indoor use of outdoor-only stoves.
  await pHome.goto('http://last-light.reference.local/sections/prep-urban.html');
  const urbanText=await pHome.locator('.content-wrapper').innerText();
  if(!urbanText.includes('Never use outdoor-only camping stoves')||urbanText.includes('Cook on a camping stove by an open window'))fail('personal-urban','Unsafe indoor cooking guidance');
  await pHome.goto('http://last-light.reference.local/sections/climate.html');
  if(await pHome.locator('.otp-list a[href="#uk-edibles"]').count()||await pHome.locator('.toc a[href="#uk-edibles-table"]').isVisible())fail('personal-us-archive','Hidden botanical navigation leaked');
  // All interactive climate profiles must use the revised US-facing guidance.
  const climateIds=await pHome.locator('#zone-picker .zone-btn').evaluateAll(nodes=>nodes.map(n=>n.dataset.zoneId));
  if(climateIds.length!==7||climateIds[0]!=='humid-subtropical')fail('personal-climate','Missing Mid-South climate profile');
  for(const id of climateIds){
    await pHome.locator('#zone-picker [data-zone-id="'+id+'"]').click();
    await pHome.waitForFunction(id=>{const panel=document.querySelector('#zone-info-rendered');return panel?.dataset.renderedZone===id&&panel.classList.contains('visible');},id);
    const climate=await pHome.locator('#zone-info-rendered').innerText();
    if(!/Food Readiness/i.test(climate)||/Key Edibles|UK.s best dry tinder|Rivers run south|single candle provides meaningful heat|Solar still \(2L\/day/i.test(climate))fail('personal-climate','Legacy climate advice visible: '+id);
    if(id==='humid-subtropical'&&(!climate.includes('Mississippi')||!climate.includes('Tornadoes')))fail('personal-climate','Missing regional hazards');
  }
  // Original British archives are retained in HTML but not displayed in the personal US edition.
  for(const [page,count,anchor] of [['prep-van',2,'weight'],['prep-rural',1,'fig-petrol-law-archive'],['prep-urban',1,'official-guidance'],['prep-bunkers',2,'law'],['field-shelter',1,'law']]){
    await pHome.goto('http://last-light.reference.local/sections/'+page+'.html');
    await pHome.waitForFunction(()=>document.querySelector('[data-legacy-reference]')?.hidden===true);
    const archives=pHome.locator('details[data-legacy-reference]');
    if(await archives.count()!==count)fail('personal-us-archive','Expected archived material retained: '+page);
    for(const a of await archives.all())if(await a.isVisible())fail('personal-us-archive','British archive visible: '+page);
    if(page!=='prep-rural'&&!(await pHome.locator('#'+anchor).isVisible()))fail('personal-us-archive','US section missing: '+page);
  }
  // Previously saved bookmarks must not bypass the US regional navigation.
  for(const region of ['yorkshire','cumbria','peak-district','wales','scottish-highlands']){
    await pHome.goto('http://last-light.reference.local/sections/region-'+region+'.html');
    await pHome.waitForURL('**/sections/regions.html');
  }
  await pHome.goto('http://last-light.reference.local/ai-setup.html');
  await pHome.waitForFunction(()=>document.querySelector('#android-ai-setup')?.hidden===false);
  if(await pHome.locator('#desktop-ai-setup').isVisible()||!(await pHome.locator('#android-ai-setup').isVisible()))fail('personal-ai-setup','Desktop instructions visible or Android instructions missing');
  await pHome.goto('http://last-light.reference.local/print-essentials.html');
  for(const selector of ["#print-essentials-header","#print-emergency-steps"]){
    if(await pHome.locator(selector).getAttribute("href")!=="/native/print-emergency-card")fail("emergency-print","Missing native emergency step cards route");
  }
  await pHome.goto('http://last-light.reference.local/cards.html');
  if(await pHome.locator("#print-wallet-cards").getAttribute("href")!=="/native/print-emergency-card")fail("emergency-print","Missing native wallet print route");
  await pHome.waitForFunction(()=>document.querySelector('#card-android-ai')?.hidden===false);
  if(await pHome.locator('.wallet-card[data-personal-hide]').isVisible()||!(await pHome.locator('#card-android-ai').isVisible()))fail('personal-cards','Wrong AI setup card visible');
  if(!(await pHome.locator('#card-bleach-us').textContent()).includes('6 drops')||!(await pHome.locator('#card-foraging-us').textContent()).includes('cannot prove edibility')||!(await pHome.locator('#card-dental-us').textContent()).includes('Do not self-prescribe antibiotics'))fail('personal-cards','Revised safety cards missing');
  // Test the print stylesheet, not physical printer output. Allow cards to
  // grow vertically; never crop important instructions to force wallet height.
  await pHome.emulateMedia({media:'print'});
  const printCards=await pHome.evaluate(()=>[...document.querySelectorAll('.wallet-card')].filter(c=>getComputedStyle(c).display!=='none').map(c=>({title:c.querySelector('h3')?.textContent,width:c.getBoundingClientRect().width,clipped:c.scrollHeight>c.clientHeight+2||c.scrollWidth>c.clientWidth+2})));
  if(!printCards.length||printCards.some(c=>Math.abs(c.width-336)>1||c.clipped))fail('personal-cards','Print card width or clipping: '+JSON.stringify(printCards));
  if(await pHome.locator('.section-hero').isVisible()||await pHome.locator('.site-header').isVisible())fail('personal-cards','Screen header visible in printed wallet cards');
  if(await pHome.locator('.wallet-card[data-personal-hide]').isVisible()||!(await pHome.locator('#card-android-ai').isVisible()))fail('personal-cards','Incorrect print AI setup card');
  await pHome.emulateMedia({media:'screen'});
  await pHome.goto('http://last-light.reference.local/literature.html');
  await pHome.waitForFunction(()=>[...document.querySelectorAll('.book-card')].some(c=>c.textContent.includes('Wouxun KG-935G User Manual')&&c.querySelector('.book-link')?.getAttribute('href')?.includes('native=11111111')));
  // Android shelf categories must describe the replacement titles, not the original IDs.
  const categoryCheck=await pHome.evaluate(()=>Object.fromEntries(['4','12','30','41','45','46','47','48','57','58','59','60'].map(id=>[id,document.querySelector('.book-card[data-id="'+id+'"]')?.dataset.cat])));
  const expectedCategories={'4':'survival','12':'survival','30':'agriculture','41':'survival','45':'survival','46':'survival','47':'comms','48':'comms','57':'comms','58':'survival','59':'survival','60':'comms'};
  for(const [id,cat] of Object.entries(expectedCategories))if(categoryCheck[id]!==cat)fail('library-subjects','Wrong category for '+id);
  if(await pHome.locator('#native-collection-grid .pdf-card').count()!==34)fail('library-subjects','32 active original titles plus two priority extras expected');
  if(await pHome.locator('#library-settings').evaluate(e=>e.open))fail('library-settings','Settings must start collapsed');
  if(await pHome.locator('#native-collection-grid .pdf-card[data-priority="1"]').count()!==5)fail('library-settings','Five priority books must appear once in essential collection');
  if(await pHome.locator('#essential-priority').count())fail('library-settings','Separate priority list must be removed');
  const libraryOrder=await pHome.evaluate(()=>{const a=document.getElementById('native-original-panel'),b=document.getElementById('library-settings'),c=document.getElementById('native-collection-count'),g=document.getElementById('native-collection-grid');const essential=[...g.querySelectorAll('.pdf-card-title')].map(e=>e.textContent);const refs=[...document.querySelectorAll('#book-grid .book-card[data-essential="1"]')];return {settingsLast:b===b.parentElement.lastElementChild,booksFirst:!!(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING),countAfter:!!(g.compareDocumentPosition(c)&Node.DOCUMENT_POSITION_FOLLOWING),unique:new Set(essential).size===essential.length,subjects:refs.length,files:new Set(refs.map(x=>x.dataset.essentialFile).filter(Boolean)).size,priority:refs.filter(x=>x.dataset.priority==='1').length};});
  if(!libraryOrder.settingsLast||!libraryOrder.booksFirst||!libraryOrder.countAfter||!libraryOrder.unique||libraryOrder.subjects!==34||libraryOrder.files!==32||libraryOrder.priority!==5)fail('library-settings','Essential catalogue or settings order incorrect: '+JSON.stringify(libraryOrder));
  await pHome.locator('#library-settings > summary').click();
  await pHome.locator('#native-original-search').fill('Bowditch');
  if(await pHome.locator('#native-collection-grid .pdf-card').count()!==1)fail('library-search','Original title search failed');
  await pHome.locator('#native-original-search').fill('');
  await pHome.locator('#native-original-ready').check();
  if(await pHome.locator('#native-collection-grid .pdf-card').count()!==0)fail('library-search','Unlinked originals shown in available-only filter');
  await pHome.locator('#native-original-ready').uncheck();
  if(await pHome.locator('#personal-ready-only').count()!==1)fail('library-search','Personal available-only control missing');

  await pHome.locator('#native-original-category').selectOption('sanitation');
  if(await pHome.locator('#native-collection-grid .pdf-card').count()!==2)fail('library-subjects','Sanitation category should contain two original references');
  await pHome.locator('#native-original-category').selectOption('security');
  if(await pHome.locator('#native-collection-grid .pdf-card').count()!==1)fail('library-subjects','Security category should contain one original reference');
  await pHome.locator('#native-original-category').selectOption('legacy');
  if(await pHome.locator('#native-collection-grid .pdf-card').count()!==1||!(await pHome.locator('#native-collection-grid').textContent()).includes('not US guidance'))fail('library-subjects','Legacy reference isolation failed');
  await pHome.locator('#native-original-category').selectOption('all');
  // Verify personal library layout at representative phone and tablet widths.
  for(const width of [390,600,800,1280]){
    await pHome.setViewportSize({width,height:900});
    const layout=await pHome.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('main *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>document.documentElement.clientWidth+2&&!e.closest('.shelf-row,.table-scroll');}).slice(0,8).map(e=>({tag:e.tagName,id:e.id,cls:typeof e.className==='string'?e.className:'svg',right:Math.round(e.getBoundingClientRect().right)}))}));
    if(layout.scroll>width+2)fail('personal-library-layout','Horizontal overflow at '+width+'px: '+JSON.stringify(layout));
  }
  await pHome.setViewportSize({width:390,height:844});

  await pHome.goto('http://last-light.reference.local/expansion.html');
  await pHome.waitForFunction(()=>!!document.querySelector('#tier1 a[href="/native/kiwix-open/22222222-2222-2222-2222-222222222222"]'));
  await pHome.goto('http://last-light.reference.local/maps.html');
  await pHome.waitForFunction(()=>document.querySelector('#map-status').textContent==='No linked map files');
  if(!(await pHome.locator('#native-map-panel').isVisible()))fail('native-maps','map picker missing');
  if(!(await pHome.locator('#btn-locate').isVisible()))fail('native-maps','GPS control missing');
  if(!(await pHome.locator('#native-navigation').isVisible()))fail('native-maps','navigation panel missing');
  await pHome.evaluate(()=>window.dispatchEvent(new CustomEvent('ll-gps',{detail:{lat:34.96,lon:-89.83,accuracy:5,time:Date.now()}})));
  if(!(await pHome.locator('#gps-result').textContent()).includes('34.960000, -89.830000'))fail('native-gps','coordinates not displayed');
  if(await pHome.locator('#copy-coordinates').isDisabled())fail('native-gps','copy not enabled');
  await pHome.evaluate(()=>window.dispatchEvent(new CustomEvent('ll-compass',{detail:{heading:92,accuracy:3}})));
  if(!(await pHome.locator('#compass-result').textContent()).includes('92° E'))fail('native-compass','heading not displayed');
  if(await pHome.locator('#btn-add-region').isVisible())fail('native-maps','live world control should remain disabled');
  await pHome.locator('#native-waypoints > summary').click();
  await pHome.locator('#wp-name').fill('Family test meeting point');
  await pHome.locator('#wp-category').selectOption('Family');
  await pHome.locator('#wp-use-fix').click();
  await pHome.locator('#wp-save').click();
  if(!(await pHome.locator('#wp-count').textContent()).includes('1 saved waypoint'))fail('waypoints','GPS waypoint not saved');
  await pHome.locator('#wp-name').fill('Second test point');
  await pHome.locator('#wp-lat').fill('34.97');
  await pHome.locator('#wp-lon').fill('-89.83');
  await pHome.locator('#wp-save').click();
  const ids=await pHome.locator('#wp-list .wp-card').evaluateAll(cards=>cards.map(c=>c.dataset.wpId));
  if(ids.length!==2)fail('waypoints','second point not saved');
  else{
    await pHome.locator('#wp-from').selectOption(ids[0]);
    await pHome.locator('#wp-to').selectOption(ids[1]);
    await pHome.locator('#wp-measure').click();
    if(!(await pHome.locator('#wp-distance').textContent()).includes('0° true'))fail('waypoints','north bearing incorrect');
    if(!(await pHome.locator('#wp-distance').textContent()).includes('straight line'))fail('waypoints','distance missing');
    await pHome.reload();
    await pHome.locator('#native-waypoints > summary').click();
    if(await pHome.locator('#wp-list .wp-card').count()!==2)fail('waypoints','saved points missing after reload');
    const card=pHome.locator('#wp-list .wp-card').first();
    await card.getByRole('button',{name:'Edit',exact:true}).click();
    await pHome.locator('#wp-name').fill('Updated family point');
    await pHome.locator('#wp-save').click();
    if(!(await pHome.locator('#wp-list').textContent()).includes('Updated family point'))fail('waypoints','edit failed');
    pHome.once('dialog',d=>d.accept());
    await pHome.locator('#wp-list .wp-card').first().getByRole('button',{name:'Delete',exact:true}).click();
    if(await pHome.locator('#wp-list .wp-card').count()!==1)fail('waypoints','delete failed');
  }
  await pHome.locator('#native-grid summary').click();
  await pHome.locator('#grid-lat').fill('34.96');
  await pHome.locator('#grid-lon').fill('-89.83');
  await pHome.locator('#grid-form button[type=submit]').click();
  if(!(await pHome.locator('#grid-result').textContent()).includes('16N 241596 E 3872266 N'))fail('grid','UTM incorrect');
  if(!(await pHome.locator('#grid-result').textContent()).includes('16S BD 41595 72265'))fail('grid','MGRS incorrect');
  await pHome.locator('#wp-backup-panel summary').click();
  const backup=await pHome.evaluate(()=>window.llWaypointBackup());
  if(backup.format!=='last-light-waypoints'||backup.version!==1||backup.waypoints.length!==1)fail('waypoint-backup','invalid export snapshot');
  const extra={id:'wp-restore-test',name:'Restored point',category:'Family',lat:34.98,lon:-89.84,notes:'Offline restore'};
  const conflict={...backup.waypoints[0],name:'Conflicting name'};
  const restore={...backup,waypoints:[conflict,extra]};
  pHome.once('dialog',d=>d.accept());
  await pHome.locator('#wp-backup-file').setInputFiles({name:'restore.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(restore))});
  await pHome.waitForFunction(()=>document.querySelector('#wp-backup-status').textContent.includes('Restored 1 waypoint'));
  if((await pHome.locator('#wp-list .wp-card').count())!==2)fail('waypoint-backup','restore count incorrect');
  if((await pHome.locator('#wp-list').textContent()).includes('Conflicting name'))fail('waypoint-backup','existing point overwritten');
  await pHome.locator('#wp-backup-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"version":99}')});
  await pHome.waitForFunction(()=>document.querySelector('#wp-backup-status').textContent.includes('Restore rejected'));
  if((await pHome.locator('#wp-list .wp-card').count())!==2)fail('waypoint-backup','invalid restore modified data');
  await pHome.locator('#wp-backup-file').setInputFiles({name:'duplicate.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(restore))});
  await pHome.waitForFunction(()=>document.querySelector('#wp-backup-status').textContent.includes('No new waypoints'));
  mapMode='valid';
  await pHome.evaluate(id=>localStorage.setItem('ll-selected-map',id),missingId);
  await pHome.reload();
  await pHome.waitForFunction(()=>document.querySelector('#map-status').textContent.includes('Raster fixture · raster map · linked'));
  if(await pHome.locator('#region-select').inputValue()!==mapId)fail('map-reliability','did not select available fallback');
  if(!(await pHome.locator('#map-flavor').isDisabled()))fail('map-reliability','raster style not disabled');
  await pHome.waitForFunction(()=>[...document.querySelectorAll('#map img.leaflet-tile')].some(img=>img.complete&&img.naturalWidth>0));
  if(rangeReads<2)fail('map-reliability','archive range reads not exercised');
  await pHome.reload();
  await pHome.waitForFunction(()=>document.querySelector('#map-status').textContent.includes('Raster fixture · raster map · linked'));
  if(await pHome.locator('#region-select').inputValue()!==mapId)fail('map-reliability','map selection not retained');
  mapMode='broken';
  await pHome.locator('#native-map-refresh').click();
  await pHome.waitForFunction(()=>document.querySelector('#map-status').textContent.includes('Unable to read map'));
  if(!(await pHome.locator('#map-missing').isVisible()))fail('map-reliability','missing map recovery not visible');
  mapMode='valid';
  await pHome.locator('#native-map-refresh').click();
  await pHome.waitForFunction(()=>document.querySelector('#map-status').textContent.includes('Raster fixture · raster map · linked'));
  mapMode='vector';
  await pHome.locator('#native-map-refresh').click();
  await pHome.waitForFunction(()=>document.querySelector('#map-status').textContent.includes('Vector fixture · street map · linked'));
  await pHome.waitForFunction(()=>[...document.querySelectorAll('#map canvas[data-vector-features]')].some(c=>Number(c.dataset.vectorFeatures)>0&&c.classList.contains('leaflet-tile-loaded')));
  mapMode='gzip';
  await pHome.evaluate(()=>{Object.defineProperty(globalThis,'DecompressionStream',{value:undefined,configurable:true});});
  await pHome.locator('#native-map-refresh').click();
  await pHome.waitForFunction(()=>document.querySelector('#map-status').textContent.includes('Gzip fixture · street map · linked'));
  await pHome.waitForFunction(()=>[...document.querySelectorAll('#map canvas[data-vector-features]')].some(c=>Number(c.dataset.vectorFeatures)>0&&c.classList.contains('leaflet-tile-loaded')));
  if(realMap){
    mapMode='real';await pHome.reload();
    await pHome.waitForFunction(()=>document.querySelector('#map-status').textContent.includes('Real Memphis map · street map · linked'));
    await pHome.waitForFunction(()=>[...document.querySelectorAll('#map canvas[data-vector-features]')].some(c=>Number(c.dataset.vectorFeatures)>0&&c.classList.contains('leaflet-tile-loaded')),{},{timeout:30000});
    for(let i=0;i<3;i++)await pHome.locator('#map .leaflet-control-zoom-in').click();
    await pHome.waitForFunction(()=>[...document.querySelectorAll('#map canvas[data-vector-features]')].some(c=>Number(c.dataset.vectorFeatures)>0&&c.classList.contains('leaflet-tile-loaded')),{},{timeout:30000});
    // Check full label extents, not only text anchors, against each tile.
    await pHome.waitForFunction(()=>[...document.querySelectorAll('#map canvas[data-label-bounds].leaflet-tile-loaded')].some(c=>JSON.parse(c.dataset.labelBounds).length>0),{},{timeout:30000});
    const labels=await pHome.evaluate(()=>[...document.querySelectorAll('#map canvas[data-label-bounds].leaflet-tile-loaded')].flatMap(c=>JSON.parse(c.dataset.labelBounds)));
    if(!labels.length||labels.some(b=>b.left<2||b.top<2||b.right>254||b.bottom>254))fail('map-labels','label crosses tile boundary');
    // Exercise the display-only improvements using the actual regional archive.
    if(!(await pHome.locator('#map .leaflet-control-scale').isVisible()))fail('map-polish','imperial scale missing');
    await pHome.locator('#btn-map-full').click();
    if(!(await pHome.locator('.map-wrap.map-full').isVisible()))fail('map-polish','full screen did not open');
    await pHome.locator('#btn-map-full').click();
    if(await pHome.locator('.map-wrap.map-full').count())fail('map-polish','full screen did not close');
    await pHome.locator('#btn-home').click();
    const reset=await pHome.evaluate(()=>JSON.parse(document.querySelector('#map').dataset.view));
    await pHome.locator('#map .leaflet-control-zoom-in').click();
    await pHome.waitForFunction(({id,zoom})=>{const v=JSON.parse(localStorage.getItem('ll-map-view-v1:'+id)||'null');const a=JSON.parse(document.querySelector('#map').dataset.view||'null');return v&&a&&a.zoom===zoom&&v.zoom===zoom&&v.lat===a.lat&&v.lon===a.lon;},{id:mapId,zoom:reset.zoom+1});
    const saved=await pHome.evaluate(id=>JSON.parse(localStorage.getItem('ll-map-view-v1:'+id)),mapId);
    await pHome.reload();
    await pHome.waitForFunction(()=>document.querySelector('#map-status').textContent.includes('Real Memphis map · street map · linked'));
    const restored=await pHome.evaluate(()=>JSON.parse(document.querySelector('#map').dataset.view));
    if(restored.zoom!==saved.zoom||Math.abs(restored.lat-saved.lat)>0.0001||Math.abs(restored.lon-saved.lon)>0.0001)fail('map-polish','saved view not restored: '+JSON.stringify({saved,restored}));
    await pHome.locator('#forget-map-view').click();
    if(await pHome.evaluate(id=>localStorage.getItem('ll-map-view-v1:'+id),mapId))fail('map-polish','clear saved view failed');
    console.log('Real Memphis regional archive decoded and rendered');
  }else console.log('Real Memphis archive not supplied: only synthetic map fixtures exercised.');
  await pHome.goto('http://last-light.reference.local/literature.html');
  if(await pHome.locator('#native-pdf-toolbar a[href="/native/scan-pdf-folder"]').count()!==1)fail('library-scan','PDF scan missing or duplicated');
  if(await pHome.locator('#native-pdf-toolbar a[href="/native/change-pdf-folder"]').count()!==1)fail('library-scan','change PDF folder missing');
  if(await pHome.locator('a[href="/native/scan-reference-folder"],a[href="/native/scan-zim-folder"]').count())fail('library-scan','unrelated scan controls remain on PDF library');
  await pHome.goto('http://last-light.reference.local/expansion.html');
  await pHome.waitForFunction(()=>!!document.querySelector('#personal-expansion a[href="/native/scan-zim-folder"]'));
  if(await pHome.locator('#external-map-resources').isVisible()||await pHome.locator('#desktop-download-instructions').isVisible())fail('expansion-localization','Desktop-only references visible in Android');
  if(!(await pHome.locator('#personal-map-formats').isVisible())||await pHome.locator('#expansion-map-intro a[href="maps.html"]').count()!==1)fail('expansion-localization','Missing native map entry point');
  if(await pHome.locator('h2 .view-toggle').count())fail('expansion-layout','Shelf/List controls contaminate headings');
  if(await pHome.evaluate(()=>/whole.?uk|great britain|northern england|yorkshire/i.test(document.querySelector('main').innerText)))fail('expansion-localization','UK map guidance still visible');

  if(await pHome.locator('#personal-expansion .btn-primary').first().getAttribute('href')!=='/native/kiwix-library')fail('library-folders','Kiwix not primary');
  if(await pHome.locator('#personal-expansion a[href="/native/change-zim-folder"]').count()!==1)fail('library-folders','change Kiwix folder missing');
  if(await pHome.locator('a[href="/native/scan-reference-folder"],a[href="/native/change-reference-folder"]').count())fail('library-folders','combined reference scan still visible');
  await pHome.goto('http://last-light.reference.local/maps.html');
  await pHome.waitForFunction(()=>!!document.querySelector('#native-map-panel a[href="/native/scan-map-folder"]'));
  await pHome.goto('http://last-light.reference.local/sections/regions.html');
  if(await pHome.locator('#us-offline-map-note a[href="../maps.html"]').count()!==1||await pHome.getByText('US regional map tiles are not yet included in this build.',{exact:false}).count())fail('us-regions','Outdated map notice or missing offline map link');
  await pHome.goto('http://last-light.reference.local/literature.html');
  if(!await pHome.locator('#library-settings').evaluate(e=>e.open))await pHome.locator('#library-settings > summary').click();
  await pHome.locator('#ll-recovery-panel > summary').click();
  await pHome.waitForFunction(()=>document.querySelector('#ll-recovery-status')?.textContent.includes('Inventory checked.'));
  const recovery=await pHome.evaluate(()=>{localStorage.setItem('aria-claude-key','private-test-only');localStorage.setItem('ll-ai-performance','fast-prompt');return window.llRecoveryBackup();});
  if(recovery?.format!=='last-light-recovery'||recovery.inventory.pdfs[0]?.name!=='Wouxun KG-935G User Manual.pdf'||recovery.settings['ll-ai-performance']!=='fast-prompt'||JSON.stringify(recovery).includes('private-test-only')||JSON.stringify(recovery).includes('"uri"'))fail('recovery','Backup inventory or privacy failure');
  await pHome.evaluate(()=>localStorage.setItem('ll-library-notes','private recovery note'));
  if(await pHome.evaluate(()=>Object.hasOwn(window.llRecoveryBackup(),'notes')))fail('recovery','Notes exported without opt-in');
  await pHome.locator('#ll-recovery-notes').check();
  if(await pHome.evaluate(()=>window.llRecoveryBackup().notes)!=='private recovery note')fail('recovery','Opt-in notes missing');
  await pHome.locator('#ll-recovery-notes').uncheck();
  const payload={...recovery,settings:{'ll-ai-performance':'low-power'},inventory:{...recovery.inventory,pdfs:[...recovery.inventory.pdfs,{name:'Missing example.pdf',size:42,available:true}]}};
  pHome.once('dialog',d=>d.dismiss());
  await pHome.locator('#ll-recovery-file').setInputFiles({name:'compare-only.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
  await pHome.waitForFunction(()=>document.querySelector('#ll-recovery-inventory')?.textContent.includes('Missing example.pdf')&&document.querySelector('#ll-recovery-result')?.textContent.includes('Preferences unchanged'));
  if(await pHome.evaluate(()=>localStorage.getItem('ll-ai-performance')!=='fast-prompt'||localStorage.getItem('ll-library-notes')!=='private recovery note'))fail('recovery','Compare-only restore changed preferences or notes');
  pHome.once('dialog',d=>d.accept());
  await pHome.locator('#ll-recovery-file').setInputFiles({name:'recovery.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
  await pHome.waitForFunction(()=>document.querySelector('#ll-recovery-inventory')?.textContent.includes('Missing example.pdf')&&localStorage.getItem('ll-ai-performance')==='low-power');
  await pHome.locator('#ll-recovery-refresh').click();
  await pHome.waitForFunction(()=>document.querySelector('#ll-recovery-inventory')?.textContent.includes('Missing example.pdf')&&document.querySelector('#ll-recovery-status')?.textContent.includes('Inventory checked.'));
  pHome.once('dialog',d=>d.accept());
  await pHome.locator('#ll-recovery-file').setInputFiles({name:'notes.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...payload,settings:{},notes:'restored test note'}))});
  await pHome.waitForFunction(()=>localStorage.getItem('ll-library-notes')==='restored test note'&&document.querySelector('#kb-notes').value==='restored test note'&&document.querySelector('#ll-recovery-status')?.textContent.includes('Inventory checked.'));
  await pHome.locator('#ll-recovery-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...payload,settings:{'aria-claude-key':'forbidden'}}))});
  await pHome.waitForFunction(()=>document.querySelector('#ll-recovery-result')?.textContent.includes('Backup rejected'));
  if(await pHome.evaluate(()=>localStorage.getItem('aria-claude-key')!=='private-test-only'))fail('recovery','Invalid backup changed credentials');
  await pHome.evaluate(()=>{localStorage.setItem('display-mode','invalid mode with spaces');localStorage.setItem('font-size','invalid font');});
  await pHome.goto('http://last-light.reference.local/index.html');
  await pHome.waitForFunction(()=>document.querySelector('#personal-home')?.hidden===false);
  // The home panel can be visible before its asynchronous search script has loaded.
  // Exercise search initialization and finish active mock routes before disposal.
  await pHome.waitForFunction(()=>typeof window.guideSearch==='function');
  await pHome.waitForLoadState('networkidle');
  await personal.unrouteAll({behavior:'wait'});
  await personal.close();
  await browser.close();
}

(async () => {
  if (!STATIC_ONLY) await browserChecks();
  if (failures.length) {
    console.error(`\n✗ ${failures.length} problem(s):\n` + failures.map(f => '  ' + f).join('\n'));
    process.exit(1);
  }
  console.log(`✓ All site checks passed (${htmlPages.length} pages${STATIC_ONLY ? ', files only' : ''}).`);
})();
