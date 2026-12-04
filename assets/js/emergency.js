/* The Last Light Survival Guide — Emergency mode
   ---------------------------------------------------------------
   One tap from any page: pick what's happening, get big numbered steps.
   Steps are condensed from the guide's own sections (linked at the end of
   each card) so they never disagree with the full text. Keep them short:
   people read these with shaking hands.

   NOTE FOR REVIEWERS: the CPR, Poisoning and Head injury cards come from
   medical sections 27–29, added Nov 2026 from standard lay-rescuer
   guidance and still awaiting clinician review.

   Opened by window.LastLight.openEmergency(id?) (header button, sidebar
   tile, search) or a URL hash like #sos or #sos-bleeding. */
(function () {
  'use strict';

  var CARDS = [
    {
      id: 'bleeding', title: 'Heavy bleeding', tile: 'Blood pouring or spurting', icon: 'drop', tone: 'red', fig: 'tourniquet',
      more: 'sections/medical.html#wound-care', moreLabel: 'Wound care & bleeding control',
      steps: [["Call 911 and press firmly on the wound.","Use gauze or clean cloth. Maintain pressure; do not wait a fixed time for life-threatening bleeding."],["Life-threatening limb bleeding? Use a commercial tourniquet.","Apply 2–3 inches above the wound, not over a joint. Tighten until bleeding stops, note time and leave it in place."],["If trained, pack appropriate deep wounds.","Do not pack chest or abdominal wounds. Maintain direct pressure and follow dispatcher guidance."],["Monitor breathing and keep the person warm.","Do not remove embedded objects or tourniquets."]],
      dont: ["Do not delay emergency help or loosen a tourniquet."],
      watch: "Severe bleeding or signs of shock require emergency care."
    },
    {
      id: 'cpr', title: 'Not breathing', tile: 'Unresponsive — start CPR', icon: 'heart', tone: 'red', fig: 'cpr', beat: true,
      more: 'sections/medical.html#cpr', moreLabel: 'CPR & resuscitation',
      steps: [["Check safety, response and normal breathing.","Unresponsive and not breathing normally, including gasping: call 911 on speaker and send for an AED."],["Start chest compressions.","Adult: center of chest, 100–120/minute, about 2 inches deep, avoid exceeding 2.4 inches. Allow full recoil."],["If trained and able, give two breaths after 30 compressions.","Each breath about one second to visible chest rise. Otherwise continue compressions."],["Use an AED as soon as available.","Follow prompts. Resume CPR promptly; follow dispatcher guidance."]],
      dont: ["Do not delay CPR for a pulse check."],
      watch: "Children and infants need breaths when possible; depth about one-third of chest. Infant CPR uses one hand or two-thumb encircling technique, not two fingers. Drowning: breaths with compressions are important. See full guide."
    },
    {
      id: 'choking', title: 'Choking', tile: 'Can’t breathe, cough or speak', icon: 'alert', tone: 'red', fig: 'choking',
      more: 'sections/medical.html#choking', moreLabel: 'Choking & airway obstruction',
      steps: [["Effective cough? Encourage coughing.","For inability to breathe, speak or cough effectively, call 911."],["Adult or child: five back blows.","Alternate with five abdominal thrusts; use chest thrusts in late pregnancy or if unable to encircle abdomen."],["Infant: five back blows, five chest thrusts.","Support head and neck; use heel of one hand for chest thrusts. No abdominal thrusts."],["If unresponsive, start CPR with compressions.","Remove an object only if visible when opening the airway."]],
      dont: ["No blind finger sweep; no abdominal thrusts on infants."],
      watch: "Seek assessment after thrusts."
    },
    {
      id: 'allergy', title: 'Severe allergy', tile: 'Swelling, can’t breathe after a sting or food', icon: 'alert', tone: 'red', fig: 'epipen',
      more: 'sections/medical.html#anaphylaxis', moreLabel: 'Anaphylaxis & severe allergy',
      steps: [["Call 911 and assist with prescribed epinephrine.","Follow the specific auto-injector instructions. Do not delay for antihistamines."],["Keep the person still in a position that supports breathing.","Do not make them stand or walk."],["If symptoms persist, follow their emergency plan.","A repeat dose may be appropriate after 5–10 minutes if EMS is delayed; follow device and dispatcher instructions."],["Monitor breathing until help arrives.","Emergency evaluation is needed even if symptoms improve."]],
      dont: ["Do not substitute antihistamines for epinephrine."],
      watch: "Breathing difficulty, throat swelling or collapse can indicate anaphylaxis."
    },
    {
      id: 'burn', title: 'Burn', tile: 'Fire, hot liquid, chemical', icon: 'fire', tone: 'orange', fig: 'burn',
      more: 'sections/medical.html#burns', moreLabel: 'Burns',
      steps: [["Stop the burning process safely.","For serious burns or breathing difficulty, call 911."],["Cool thermal burns with clean cool running water.","5–20 minutes; prevent whole-body chilling."],["Remove loose jewelry or clothing.","Leave anything stuck to the skin."],["Cover loosely with a clean nonstick dressing.","For chemicals, protect yourself and follow Poison Control or EMS advice."]],
      dont: ["No ice, greasy remedies or breaking blisters."],
      watch: "Deep, extensive, electrical, chemical or airway burns need urgent care."
    },
    {
      id: 'cold', title: 'Too cold', tile: 'Hypothermia — shivering, confused', icon: 'snow', tone: 'blue', fig: 'cold',
      more: 'sections/medical.html#temperature', moreLabel: 'Hypothermia & heat emergencies',
      steps: [["Move out of cold, wind and wet conditions.","Call 911 for suspected severe hypothermia or impaired alertness."],["Remove wet clothing gently and insulate.","Warm the trunk with wrapped warm packs; protect skin from burns."],["Monitor breathing and handle gently.","Warm drinks only if fully alert and able to swallow."]],
      dont: ["No alcohol, rubbing or vigorous movement."],
      watch: "If unresponsive and not breathing normally, start CPR and follow 911 guidance."
    },
    {
      id: 'heat', title: 'Too hot', tile: 'Heat stroke — hot, confused', icon: 'solar', tone: 'orange', fig: 'heat',
      more: 'sections/medical.html#temperature', moreLabel: 'Hypothermia & heat emergencies',
      steps: [["Confusion or collapse during heat exposure? Call 911.","Move to a cooler location and remove excess clothing."],["Begin active cooling immediately.","Safe supervised neck-down cool-to-cold water immersion, or cold wet towels and fanning."],["Monitor breathing and follow dispatcher instructions.","No oral fluids unless fully alert and able to swallow."]],
      dont: ["Do not delay cooling or give fever medicines for heat stroke."],
      watch: "Heat stroke can occur even with sweating."
    },
    {
      id: 'seizure', title: 'Seizure', tile: 'Fitting, shaking, jerking', icon: 'brain', tone: 'amber', fig: 'recovery',
      more: 'sections/medical.html#seizures', moreLabel: 'Seizures',
      steps: [["Time the seizure and clear hazards.","Protect the head; do not restrain."],["Turn gently onto the side when possible.","Stay with them and monitor breathing."],["Call 911 when indicated.","First seizure, over 5 minutes, repeated without recovery, injury, water, pregnancy, breathing difficulty or abnormal recovery."]],
      dont: ["Nothing in the mouth. No food or drink until fully alert."],
      watch: "Follow their prescribed seizure action plan if trained."
    },
    {
      id: 'stroke', title: 'Stroke', tile: 'Face drooping, weak arm, slurred speech', icon: 'brain', tone: 'amber', fig: 'stroke',
      more: 'sections/medical.html#stroke', moreLabel: 'Stroke recognition',
      steps: [["Call 911 for any sudden stroke sign.","Facial droop, arm weakness, speech changes, sudden vision or balance problems."],["Record onset or last known well.","Do not wait even if symptoms resolve."],["Keep safe and monitor breathing.","No food, drink or aspirin. Follow dispatcher advice."]],
      dont: ["Do not delay emergency care."],
      watch: "Sudden neurologic symptoms need immediate evaluation."
    },
    {
      id: 'sugar', title: 'Low blood sugar', tile: 'Diabetic — shaky, sweaty, confused', icon: 'food', tone: 'amber', fig: 'sugar',
      more: 'sections/medical.html#diabetic', moreLabel: 'Diabetic emergencies',
      steps: [["Fully awake and able to swallow? Follow the diabetes plan.","A typical adult low-blood-sugar approach is 15 g fast carbohydrate; recheck after 15 minutes and repeat if low."],["Unable to swallow or unconscious? Call 911.","Nothing by mouth, including gel or honey. Use prescribed glucagon as directed if available."],["Monitor breathing.","Follow dispatcher instructions. Once recovered follow the prescribed meal or snack plan."]],
      dont: ["No oral food or drink if unable to swallow. Do not improvise insulin doses."],
      watch: "Children may need different amounts; use their plan."
    },
    {
      id: 'fracture', title: 'Broken bone', tile: 'Deformed, very painful limb', icon: 'firstaid', tone: 'amber', fig: 'fracture',
      more: 'sections/medical.html#fractures', moreLabel: 'Fractures & splinting',
      steps: [["Call 911 for severe injury or open fracture.","Control severe bleeding and cover open wounds."],["Keep the limb still in the position found.","Do not straighten or push exposed bone back."],["If trained and needed, pad and support the limb.","Check circulation and sensation before and after. Do not delay help."]],
      dont: ["Do not attempt reduction or traction."],
      watch: "Loss of feeling or circulation, shock or severe deformity requires urgent care."
    },
    {
      id: 'snake', title: 'Snakebite', tile: 'Bitten by a snake', icon: 'alert', tone: 'amber', fig: 'snake',
      more: 'sections/medical.html#snakebite', moreLabel: 'Snakebite & envenomation',
      steps: [
        ['Move away from the snake.', 'Don’t try to catch or kill it.'],
        ['Keep them still and calm. Keep the bitten limb still, at about heart level.', 'Movement spreads venom.'],
        ['Take off rings, watches and tight clothing on that limb', 'before it swells.'],
        ['Mark the edge of the swelling with a pen and write the time.', 'Repeat every 15–30 minutes to see how fast it spreads.'],
        ['Get them to antivenom (hospital) as fast as possible.', 'It is the only real treatment.']
      ],
      dont: ['No cutting, sucking, tourniquet, ice or alcohol.'],
      watch: 'Do not use a pressure bandage or tourniquet for a suspected US venomous snakebite. Call 911; do not drive yourself.'
    },
    {
      id: 'poison', title: 'Poisoning', tile: 'Swallowed, breathed in, overdose', icon: 'flask', tone: 'red', fig: 'poison',
      more: 'sections/medical.html#poisoning', moreLabel: 'Poisoning & overdose',
      steps: [
        ['Keep yourself safe first.', 'Leave a contaminated area; never enter an unsafe atmosphere. Move the person to fresh air only if safe.'],
        ['Not breathing? Start CPR.', 'Call 911 and follow dispatcher instructions. Avoid exposing yourself to chemicals or contaminated body fluids.'],
        ['Find out what, how much and when.', 'Keep the bottle, packet, plant or mushroom — and any vomit.'],
        ['On skin or in eyes: rinse with running water for 15–20 minutes.', 'Take off contaminated clothing first.'],
        ['Swallowed: rinse the mouth and keep them still and watched.', 'Call US Poison Control at 1-800-222-1222 for exposure-specific advice. Call 911 for collapse, seizures, breathing problems or inability to wake. Do not give remedies unless instructed.']
      ],
      dont: ['Don’t make them vomit — it burns twice and fuels get into the lungs.', 'No salt water, no milk “cures”, no fingers down the throat.'],
      watch: 'Headache, dizziness or sickness in several people at once = carbon monoxide: everyone into fresh air, generators and stoves outside. Acetaminophen overdose can look fine for a day and still kill — get treatment.'
    },
    {
      id: 'head', title: 'Head injury', tile: 'Knocked out, fall, blow to the head', icon: 'brain', tone: 'amber', fig: 'head',
      more: 'sections/medical.html#head-injury', moreLabel: 'Head injury & concussion',
      steps: [
        ['Knocked out, fell from height, or neck pain? Keep the head and neck still.', 'Don’t move them unless you must to keep them breathing.'],
        ['Unresponsive? Airway first.', 'Not breathing → CPR. Breathing → keep the airway open; if you must roll them, move head, neck and body together.'],
        ['Stop scalp bleeding with firm pressure.', 'If the skull feels soft or dented, press around the edges, not on it.'],
        ['Cold pack on a bump for 10–20 minutes.', 'Wrapped in cloth.'],
        ['Someone stays with them for 24 hours.', 'Monitor for worsening symptoms and seek medical assessment for suspected concussion. Ask a clinician about pain relief. Do not give alcohol or sedatives.']
      ],
      dont: ['Don’t leave them alone tonight.', 'Don’t give alcohol or sedatives — they hide the warning signs.'],
      watch: 'Danger signs: was knocked out, getting drowsier, worse headache, repeated vomiting, a seizure, unequal pupils, weakness or slurred speech, clear fluid from nose or ears. Call 911 for emergency danger signs.'
    },
    {
      id: 'dehydration', title: 'Diarrhoea & dehydration', tile: 'Can’t keep fluids in', icon: 'water', tone: 'blue', fig: 'ors',
      more: 'quick-reference.html', moreLabel: 'Emergency Card (rehydration recipe)',
      steps: [
        ['Make rehydration solution.', '1 litre of clean (boiled) water + 6 level teaspoons sugar + ½ level teaspoon salt. Stir until dissolved.'],
        ['Give small sips, often — even if they vomit.', 'Adults about 200–400 ml an hour. Keep breastfeeding babies.'],
        ['Keep going until they pass pale urine regularly.', 'Keep eating simple food once they can.'],
        ['Make sure drinking water is safe.', 'Rolling boil for 1 minute (3 at altitude), or 8 drops of 6% bleach per gallon (2 per litre), wait 30 minutes.']
      ],
      dont: ['Don’t add extra salt — too much is dangerous, especially for children.'],
      watch: 'Danger signs: no urine for 8+ hours, very sleepy or confused, sunken eyes, blood in stools, or a baby that won’t feed.'
    },
    /* US home, weather and travel guidance; sources in docs/US-LOCALIZATION.md */
    {id: "powercut","title":"Power outage","tile":"Lights out, heating or cooling off","icon":"energy","tone":"amber","steps":[["Check the outage safely.","Use flashlights. Report the outage to your electric utility; stay away from downed lines."],["Protect equipment.","Turn off heat-producing appliances and unplug sensitive electronics."],["Check medical needs.","Arrange backup power or a safe location for powered medical devices. Call 911 if someone is in immediate danger."],["Stay informed.","Use a battery-powered radio and local emergency alerts; conserve phone power."],["Keep food cold.","An unopened refrigerator keeps food safe for about 4 hours. A full freezer lasts about 48 hours, or 24 hours if half full. Discard unsafe perishables; never taste to test."],["Use generators safely.","Operate portable generators outdoors at least 20 feet from doors, windows and vents, with exhaust away from the home. Never use grills or camp stoves indoors."],["Maintain safe temperatures.","Seek a heating or cooling shelter if the home becomes unsafe."],["When power returns.","Check food safety, restore appliances gradually and recharge your emergency supplies."]],"dont":["Never run a generator in a garage, even with the door open.","Never connect a generator to household wiring without appropriate transfer equipment."],"watch":"Heat illness, hypothermia, carbon monoxide symptoms and loss of medical-device power.","group":"home","more":"sections/prep-24h.html#powercut","moreLabel":"First 24 hours: Power outage"},
    {id: "flood","title":"Flood warning","tile":"Water rising or on its way","icon":"water","tone":"blue","steps":[["Check official warnings.","A flood watch means prepare; a flood or flash flood warning means act. Move promptly to higher ground when threatened."],["Move people to safety.","Take medicines, documents and pets if safe; do not delay evacuation to protect belongings."],["Follow evacuation instructions.","Use designated routes and stay clear of streams and low crossings."],["Avoid electrical hazards.","Never touch equipment or switches while standing in water."],["Never enter floodwater.","Do not walk or drive through it or bypass barriers."],["If trapped, call 911.","Move to the highest safe level; avoid a closed attic without an exit. Signal for rescue."],["Return only when safe.","Follow official instructions, avoid contaminated water and have damaged electrical systems inspected."]],"dont":["Never cross a flooded road.","Do not let children play in floodwater."],"watch":"Rapidly rising water, damaged electrical equipment, contaminated drinking water.","group":"home","more":"sections/prep-24h.html#flood","moreLabel":"First 24 hours: Flood warning"},
    {id: "gas","title":"Gas leak or CO alarm","tile":"Smell gas or hear a CO alarm","icon":"fire","tone":"red","steps":[["Leave immediately.","Get everyone, including pets, outside and away from the building."],["Avoid ignition sources.","Do not use switches, phones, appliances, flames or doorbells in the suspected leak area."],["Call 911 from a safe location.","Then notify the gas utility if a gas leak is suspected."],["Get medical help.","Tell responders about possible carbon monoxide exposure, particularly headache, dizziness, nausea, confusion or collapse."],["Stay out.","Do not reenter until emergency responders say it is safe. Have affected equipment professionally checked."]],"dont":["Do not delay evacuation to open windows or operate a gas valve.","Do not return for belongings."],"watch":"Carbon monoxide is odorless. A CO alarm or suspected exposure requires immediate fresh air and emergency help.","group":"home","more":"sections/prep-24h.html#gas","moreLabel":"First 24 hours: Gas leak or CO alarm"},
    {id: "water","title":"Water outage or unsafe water","tile":"No water or drinking-water advisory","icon":"tap","tone":"blue","steps":[["Check the water utility's instructions.","Find out whether the outage is local or widespread."],["Use stored safe water.","Plan at least 1 US gallon per person per day for drinking and sanitation; allow more for heat, illness and pets."],["Conserve safe water.","Use separate nonpotable water for flushing only when the sewer system can accept it."],["Follow the advisory exactly.","Boil-water advisories require properly boiled water for drinking, food preparation and brushing teeth. For a do-not-drink notice, use an approved alternative supply; boiling may not remove chemicals."],["Find safe supplies.","Follow local emergency management instructions for distribution points."],["After restoration.","Follow utility instructions for flushing pipes and refilling stored water."]],"dont":["Do not drink water from heating systems.","Do not assume clear water is safe."],"watch":"Vomiting, diarrhea or signs of dehydration after unsafe water exposure.","group":"home","more":"sections/prep-24h.html#water","moreLabel":"First 24 hours: Water outage or unsafe water"},
    {id: "evacuate","title":"Evacuation order","tile":"Officials say leave","icon":"bag","tone":"orange","steps":[["Leave promptly.","Take emergency bags, medication, documents, phones, pets and mobility aids if readily available."],["Follow official directions.","Do not delay to shut off utilities unless instructed and safe."],["Contact family.","Text your out-of-area contact and destination."],["Use designated evacuation routes.","Avoid closed roads and shortcuts through hazardous areas."],["Find safe shelter.","Follow local emergency management or Red Cross shelter information."],["Wait for clearance.","Return only when officials permit it."]],"dont":["Do not delay evacuation for belongings.","Do not go back before the all-clear."],"watch":"Tell responders if anyone needs evacuation assistance.","group":"home","more":"sections/prep-24h.html#evacuate","moreLabel":"First 24 hours: Evacuation order"},
    {id: "snow","title":"Stranded in snow","tile":"Vehicle stranded in snow or ice","icon":"snow","tone":"blue","steps":[["Stay with the vehicle if safe.","It provides shelter and is easier to locate."],["Call for help.","Call 911 in immediate danger, or roadside assistance. Give GPS coordinates, road name, direction and mile marker."],["Keep the exhaust clear.","Check before running the engine to reduce carbon monoxide risk."],["Conserve fuel.","If needed, run the engine about 10 minutes per hour for heat with a window slightly open and a clear exhaust."],["Stay warm.","Use blankets, dry layers and water; monitor passengers."],["Make yourself visible.","Use hazard lights when appropriate and a bright marker."],["Wait for rescue.","Avoid walking into a storm."]],"dont":["Never run the engine with a blocked exhaust.","Do not leave a safe vehicle in a blizzard."],"watch":"Shivering, confusion, slurred speech and drowsiness may indicate hypothermia.","group":"home","more":"sections/prep-24h.html#snow","moreLabel":"First 24 hours: Stranded in snow"},
    {id: "tornado","title":"Tornado warning","tile":"Tornado warning or approaching tornado","icon":"tornado","tone":"red","steps":[["Shelter immediately.","Use a basement or a small interior room on the lowest floor of a sturdy building, away from windows."],["Protect your head and neck.","Use your arms, a helmet or thick blankets if immediately available."],["Leave mobile homes for sturdy shelter.","Identify and reach a safe shelter before severe weather arrives."],["Stay alert.","Use a battery NOAA Weather Radio or official alerts; remain sheltered until the threat passes."],["After the storm.","Avoid downed power lines, damaged structures and gas leaks. Call 911 for life-threatening emergencies."]],"dont":["Do not shelter under highway overpasses.","Do not stand at windows to watch the storm."],"watch":"Flying debris, structural damage and additional warnings.","group":"home","more":"sections/prep-24h.html#tornado","moreLabel":"First 24 hours: Tornado warning"}
    /* ── end of generated cards ── */
  ];

  var ICON = function (n) { return (window.ICONS && window.ICONS[n]) || ''; };
  var esc = function (t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var base = /\/(sections|pdfs)\//.test(location.pathname) ? '../' : '';

  var root, lastFocus;
  function build() {
    if (root) return;
    root = document.createElement('div');
    root.className = 'sos no-print';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'sos-h');
    root.innerHTML =
      '<div class="sos-bar">' +
        '<button type="button" class="sos-back" hidden aria-label="All emergencies">' + ICON('back') + '<span>All emergencies</span></button>' +
        '<h2 class="sos-h" id="sos-h">' + ICON('alert') + '<span>Emergency</span></h2>' +
        '<button type="button" class="sos-close" aria-label="Close emergency mode">' + ICON('x') + '</button>' +
      '</div>' +
      '<div class="sos-body" tabindex="-1"></div>';
    document.body.appendChild(root);
    root.querySelector('.sos-close').addEventListener('click', close);
    root.querySelector('.sos-back').addEventListener('click', function () { show(null); });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!root.querySelector('.sos-back').hidden) show(null); else close(); }
    });
    window.addEventListener('hashchange', fromHash);
  }
  function picker() {
    return '<p class="sos-call"><strong>Call for help if you can</strong> — 911 (United States) · Poison Control: 1-800-222-1222. Then pick what’s happening:</p>' +
      [['', 'First aid'], ['home', 'Home, weather &amp; travel']].map(function (g) {
        return '<h3 class="sos-gh">' + g[1] + '</h3><div class="sos-grid">' + CARDS.filter(function (c) { return (c.group || '') === g[0]; }).map(function (c) {
          return '<button type="button" class="sos-tile sos-' + c.tone + '" data-sos="' + c.id + '">' +
            '<span class="sos-ti">' + ICON(c.icon === 'drop' ? 'water' : c.icon) + '</span>' +
            '<span class="sos-tt">' + esc(c.title) + '</span><span class="sos-ts">' + esc(c.tile) + '</span></button>';
        }).join('') + '</div>';
      }).join('') +
      '<p class="sos-foot"><a href="' + base + 'print-essentials.html">Print all of these</a> · <a href="' + base + 'quick-reference.html">Printable Emergency Card</a> · These steps are a summary — not a substitute for training.</p>';
  }
  function figure(c) {
    var F = (window.LastLight && window.LastLight.emergencyFigs) || {};
    var f = c.fig && F[c.fig];
    return f ? '<figure class="ef">' + f.svg + '<figcaption>' + esc(f.caption) + '</figcaption></figure>' : '';
  }
  function card(c) {
    return '<article class="sos-card sos-' + c.tone + '">' +
      '<h3 class="sos-title">' + esc(c.title) + '</h3>' +
      (c.beat ? '<div class="cpr-beat-host"></div>' : '') +
      '<ol class="sos-steps">' + c.steps.map(function (s) {
        return '<li><strong>' + esc(s[0]) + '</strong>' + (s[1] ? ' <span>' + esc(s[1]) + '</span>' : '') + '</li>';
      }).join('') + '</ol>' +
      figure(c) +
      (c.dont && c.dont.length ? '<div class="sos-dont"><h4>' + ICON('stop') + 'Do not</h4><ul>' + c.dont.map(function (d) { return '<li>' + esc(d) + '</li>'; }).join('') + '</ul></div>' : '') +
      (c.watch ? '<div class="sos-watch"><h4>' + ICON('info') + 'Watch for</h4><p>' + esc(c.watch) + '</p></div>' : '') +
      '<a class="sos-more" href="' + base + c.more + '">Full detail: ' + esc(c.moreLabel) + ' →</a>' +
      '</article>';
  }
  /* ── CPR beat guide ─────────────────────────────────────────────────
     Pulses at 110 a minute and counts 30 compressions, then "2 breaths",
     then repeats. Optional click sound. Keeps the screen awake while it
     runs (Wake Lock), so the phone doesn't sleep mid-CPR. */
  var beat = null;
  function stopBeat() {
    if (!beat) return;
    clearInterval(beat.timer); clearTimeout(beat.pause);
    if (beat.lock) { try { beat.lock.release(); } catch (e) {} }
    if (beat.host) {
      beat.host.classList.remove('running');
      var b = beat.host.querySelector('.cpr-start'); if (b) b.textContent = 'Start beat guide';
      beat.host.querySelector('.cpr-count').textContent = '30';
      beat.host.querySelector('.cpr-phase').textContent = 'pushes, then 2 breaths';
    }
    beat = null;
  }
  function tick(freq, ms) {
    if (!beat || !beat.sound) return;
    try {
      var ac = beat.ac || (beat.ac = new (window.AudioContext || window.webkitAudioContext)());
      var o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = freq; o.type = 'square';
      g.gain.setValueAtTime(0.12, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + ms / 1000);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + ms / 1000);
    } catch (e) {}
  }
  function mountBeat(host) {
    host.innerHTML =
      '<div class="cpr-beat">' +
        '<div class="cpr-dial" aria-hidden="true"><span class="cpr-ring"></span><span class="cpr-count">30</span></div>' +
        '<div class="cpr-side">' +
          '<p class="cpr-phase" aria-live="polite">pushes, then 2 breaths</p>' +
          '<button type="button" class="cpr-start">Start beat guide</button>' +
          '<label class="cpr-sound"><input type="checkbox"> Click sound</label>' +
        '</div>' +
      '</div>';
    var btn = host.querySelector('.cpr-start'), count = host.querySelector('.cpr-count'),
        phase = host.querySelector('.cpr-phase'), dial = host.querySelector('.cpr-dial'),
        snd = host.querySelector('.cpr-sound input');
    snd.addEventListener('change', function () { if (beat) beat.sound = snd.checked; });
    btn.addEventListener('click', function () {
      if (beat) { stopBeat(); return; }
      beat = { host: host, n: 0, sound: snd.checked };
      host.classList.add('running');
      btn.textContent = 'Stop';
      if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { if (beat) beat.lock = l; else l.release(); }).catch(function () {});
      function pushes() {
        beat.n = 0; phase.textContent = 'Push hard and fast';
        beat.timer = setInterval(function () {
          if (!beat) return;
          beat.n++;
          count.textContent = beat.n;
          dial.classList.remove('hit'); void dial.offsetWidth; dial.classList.add('hit');
          tick(beat.n === 30 ? 1320 : 880, 45);
          if (beat.n >= 30) {
            clearInterval(beat.timer);
            phase.textContent = 'Give 2 breaths';
            count.textContent = '2';
            host.classList.add('breaths');
            beat.pause = setTimeout(function () { if (!beat) return; host.classList.remove('breaths'); pushes(); }, 5000);
          }
        }, 545);                                   // 110 per minute
      }
      pushes();
    });
  }

  function show(id) {
    var c = null;
    for (var i = 0; i < CARDS.length; i++) if (CARDS[i].id === id) c = CARDS[i];
    var body = root.querySelector('.sos-body');
    stopBeat();
    body.innerHTML = c ? card(c) : picker();
    var bh = body.querySelector('.cpr-beat-host'); if (bh) mountBeat(bh);
    root.querySelector('.sos-back').hidden = !c;
    root.classList.toggle('is-card', !!c);
    root.querySelector('.sos-h span').textContent = c ? c.title : 'Emergency';
    body.scrollTop = 0;
    [].forEach.call(body.querySelectorAll('[data-sos]'), function (b) { b.addEventListener('click', function () { show(b.dataset.sos); }); });
    [].forEach.call(body.querySelectorAll('.sos-more, .sos-foot a'), function (a) { a.addEventListener('click', function () { close(true); }); });
    try { history.replaceState(null, '', '#sos' + (c ? '-' + c.id : '')); } catch (e) {}
    (c ? root.querySelector('.sos-back') : body.querySelector('.sos-tile')).focus({ preventScroll: true });
  }
  function open(id) {
    build();
    if (root.hidden) lastFocus = document.activeElement;
    root.hidden = false;
    document.documentElement.classList.add('sos-open');
    var sb = document.getElementById('sidebar');
    if (sb && sb.classList.contains('open')) { var ov = document.getElementById('overlay'); if (ov) ov.click(); }
    show(id || null);
  }
  function close(keepHash) {
    if (!root || root.hidden) return;
    stopBeat();
    root.hidden = true;
    document.documentElement.classList.remove('sos-open');
    if (keepHash !== true) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  function fromHash() {
    var m = /^#sos(?:-([a-z]+))?$/.exec(location.hash);
    if (m) open(m[1]);
  }

  window.LastLight = window.LastLight || {};
  window.LastLight.openEmergency = open;
  window.LastLight.emergencyData = CARDS;          // full cards, for print-essentials.html
  window.LastLight.emergencyCards = CARDS.map(function (c) { return { id: c.id, title: c.title, tile: c.tile }; });
  fromHash();
})();
