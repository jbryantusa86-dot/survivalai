/* BunkerBot Season Wheel: <div data-bb-tool="season-wheel"></div>. US seasonal readiness reminders; not legal seasons or a planting calendar. Offline. */
(function () {
  'use strict';
  var CATS = [["home","Household","#3fae5a"],["weather","Weather","#4a9fd8"],["garden","Garden","#b6c94a"],["outdoor","Outdoor readiness","#c0763a"]];
  var D = [["home","Review winter supplies",10,2.99,"Check safe heating, carbon monoxide alarms, batteries and blankets."],["home","Water and pantry rotation",1,12.99,"Inspect storage, rotate suitable supplies and replenish used items."],["home","Review family plan",3,4.99,"Update contacts, school reunification and meeting locations."],["home","Test backup power",9,11.99,"Follow manufacturer instructions; operate generators outdoors away from openings."],["weather","Severe storm planning",3,5.99,"Prepare for tornadoes and thunderstorms; hazards can occur in any month."],["weather","Summer heat readiness",6,9.99,"Plan cooling, safe drinking water and check on vulnerable people."],["weather","Cold and ice readiness",11,2.99,"Monitor official forecasts and prepare for outages and hazardous roads."],["weather","Tropical weather readiness",6,11.99,"Check local hurricane and inland flood risk, evacuation plans and alerts."],["garden","Spring garden planning",2,5.99,"Consult local extension planting guidance and frost dates."],["garden","Summer garden checks",6,8.99,"Monitor heat, irrigation and plant health; local conditions vary."],["garden","Fall garden planning",8,10.99,"Use local extension guidance for fall crops and first frost."],["outdoor","Check local rules",1,12.99,"Verify current state and waterbody rules before fishing, hunting or collecting plants."],["outdoor","Tick and mosquito precautions",3,10.99,"Use appropriate protection; exposure may occur outside these months."],["outdoor","Check fire and trail restrictions",1,12.99,"Follow local closures, weather alerts and burn restrictions."]];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function inMonth(it, m) { var s = it[2], e = it[3], a = m, b = m + 0.999; return s <= e ? (b >= s && a <= e) : (b >= s || a <= e); }
  function polar(cx, cy, r, mon) { var a = (mon - 1) / 12 * 2 * Math.PI - Math.PI / 2; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
  function arc(cx, cy, r, s, e) { // s,e in month units (1..13)
    var p0 = polar(cx, cy, r, s), p1 = polar(cx, cy, r, e), large = (e - s) > 6 ? 1 : 0;
    return 'M' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) + ' A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1);
  }
  function mount(root) {
    if (root.__bb) return; root.__bb = 1; root.classList.add('bb-tool', 'bb-wheel');
    var now = new Date().getMonth() + 1, sel = now, on = {}; CATS.forEach(function (c) { on[c[0]] = true; });
    root.innerHTML = '<h3>US Seasonal Readiness Wheel</h3><p class="bb-sub">General seasonal preparedness reminders. Tap a month. Conditions and timing vary by location.</p>' +
      '<div class="bb-tabs bb-wh-f">' + CATS.map(function (c) { return '<button class="on" data-c="' + c[0] + '"><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + c[2] + ';margin-right:6px"></i>' + c[1] + '</button>'; }).join('') + '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start"><div class="bb-wh-svg" style="flex:1 1 320px;max-width:520px"></div><div class="bb-wh-list" style="flex:1 1 260px" aria-live="polite"></div></div>' +
      '<p class="bb-note">These are broad planning reminders, not legal seasons, live alerts or planting dates. Consult local extension guidance, official forecasts and current state wildlife regulations.</p>';
    root.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { var c = b.getAttribute('data-c'); on[c] = !on[c]; b.classList.toggle('on', on[c]); draw(); }; });
    function draw() {
      var cx = 200, cy = 200, cats = CATS.filter(function (c) { return on[c[0]]; }), ringW = Math.min(26, 120 / Math.max(1, cats.length));
      var svg = '<svg viewBox="0 0 400 400" role="img" aria-label="Season wheel; month list follows" style="width:100%;height:auto;display:block">';
      for (var m = 1; m <= 12; m++) {
        var p0 = polar(cx, cy, 195, m), p1 = polar(cx, cy, 195, m + 1), lp = polar(cx, cy, 182, m + 0.5);
        svg += '<path d="M' + cx + ' ' + cy + ' L' + p0[0] + ' ' + p0[1] + ' A195 195 0 0 1 ' + p1[0] + ' ' + p1[1] + ' Z" fill="' + (m === sel ? 'rgba(245,158,11,.18)' : (m % 2 ? 'rgba(255,255,255,.03)' : 'rgba(255,255,255,.06)')) + '" stroke="rgba(255,255,255,.08)" data-m="' + m + '" style="cursor:pointer"><title>' + MON[m - 1] + '</title></path>';
        svg += '<text x="' + lp[0] + '" y="' + lp[1] + '" fill="' + (m === now ? '#f59e0b' : '#a9b0a8') + '" font-size="12" font-weight="' + (m === sel ? 700 : 400) + '" text-anchor="middle" dominant-baseline="middle" style="pointer-events:none">' + MON[m - 1] + '</text>';
      }
      cats.forEach(function (c, ci) {
        var items = D.filter(function (d) { return d[0] === c[0]; }), r0 = 165 - ci * (ringW + 4), lanes = Math.min(4, items.length), lw = ringW / lanes;
        items.forEach(function (it, k) {
          var r = r0 - (k % lanes) * lw - lw / 2, s = it[2], e = it[3] + 0.01, segs = s <= e ? [[s, e]] : [[s, 13], [1, e]];
          segs.forEach(function (sg) { svg += '<path d="' + arc(cx, cy, r, sg[0], Math.min(sg[1], 12.999 + 1)) + '" stroke="' + c[2] + '" stroke-width="' + Math.max(2, lw - 1.5) + '" fill="none" stroke-linecap="butt" opacity="' + (inMonth(it, sel) ? 1 : 0.35) + '" style="pointer-events:none"/>'; });
        });
      });
      var ni = polar(cx, cy, 60, sel + 0.5);
      svg += '<circle cx="' + cx + '" cy="' + cy + '" r="40" fill="#121816" stroke="rgba(255,255,255,.12)"/><text x="' + cx + '" y="' + (cy - 4) + '" fill="#ece8dc" font-size="18" font-weight="700" text-anchor="middle">' + MON[sel - 1] + '</text><text x="' + cx + '" y="' + (cy + 14) + '" fill="#a9b0a8" font-size="10" text-anchor="middle">' + (sel === now ? 'this month' : 'selected') + '</text></svg>';
      root.querySelector('.bb-wh-svg').innerHTML = svg;
      root.querySelectorAll('.bb-wh-svg [data-m]').forEach(function (p) { p.addEventListener('click', function () { sel = +p.getAttribute('data-m'); draw(); }); });
      var list = '<div class="bb-card"><div class="bb-row" style="margin:0 0 6px;justify-content:space-between"><b style="font-size:17px">' + MON[sel - 1] + '</b><span><button class="w-prev" aria-label="Previous month">◀</button> <button class="w-next" aria-label="Next month">▶</button></span></div>';
      cats.forEach(function (c) { var its = D.filter(function (d) { return d[0] === c[0] && inMonth(d, sel); }); if (!its.length) return;
        list += '<div style="margin:8px 0 2px;color:' + c[2] + ';font-weight:600;font-size:13px">' + c[1] + '</div><ul style="margin:0;padding-left:18px">' + its.map(function (i) { return '<li><b>' + i[1] + '</b><br><small style="color:var(--bb-mute)">' + i[4] + '</small></li>'; }).join('') + '</ul>'; });
      list += '</div>';
      root.querySelector('.bb-wh-list').innerHTML = list;
      root.querySelector('.w-prev').onclick = function () { sel = sel === 1 ? 12 : sel - 1; draw(); };
      root.querySelector('.w-next').onclick = function () { sel = sel === 12 ? 1 : sel + 1; draw(); };
    }
    draw();
  }
  function init() { document.querySelectorAll('[data-bb-tool="season-wheel"]').forEach(mount); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.BBSeasonWheel = { mount: mount };
})();

/* a11y: link each .bb-field <label> to its control so screen readers announce it (shared, idempotent) */
(function () {
  if (window.bbLabelFix) return;
  var n = 0;
  window.bbLabelFix = function (root) {
    (root || document).querySelectorAll('.bb-tool .bb-field').forEach(function (f) {
      var l = f.querySelector('label'), c = f.querySelector('input,select,textarea');
      if (!l || !c || l.htmlFor || l.contains(c)) return;
      if (!c.id) c.id = 'bbf-' + (++n);
      l.htmlFor = c.id;
    });
  };
  function go() {
    window.bbLabelFix();
    if (window.MutationObserver) new MutationObserver(function () { window.bbLabelFix(); }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
