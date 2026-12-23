/*
 * Gym demo: shared sample data and storage helpers.
 * Used by the gym website (site/) and the owner tools (app/).
 * Plain JavaScript, no build step, no network. Works from file://.
 *
 * Everything lives in one state object, saved in this browser only
 * (localStorage key "gymDemo.v2"). If storage is blocked, the state
 * is kept in memory until the tab closes.
 *
 * Shape of the state: see README.md ("Data contract").
 * All names, phone numbers and emails here are made up.
 */
(function () {
  'use strict';

  var KEY = 'gymDemo.v2';
  var VERSION = 2; /* 2: belts by martial art. An older saved demo starts fresh. */

  /* ---------- Fixed lists (not saved; same for every visitor) ---------- */

  var groups = [
    { id: 'kids', label: 'Kids', icon: '●', note: 'Ages 6 to 12' },
    { id: 'teens', label: 'Teens', icon: '▲', note: 'Ages 13 to 17' },
    { id: 'adults', label: 'Adults', icon: '■', note: '18 and up' }
  ];

  var disciplines = [
    { id: 'judo', label: 'Judo', photo: 'judo-1',
      blurb: 'Throws, balance and safe falling. Judo teaches you to stay calm when things move fast.' },
    { id: 'bjj', label: 'Jiu-jitsu', photo: 'bjj-1',
      blurb: 'Brazilian jiu-jitsu is ground grappling. Leverage and timing matter more than size.' },
    { id: 'kickboxing', label: 'Kickboxing', photo: 'kickboxing-2',
      blurb: 'Punches and kicks on pads and bags. A strong workout that builds real skill.' },
    { id: 'muay-thai', label: 'Muay Thai', photo: 'muay-thai-1',
      blurb: 'The art of eight limbs: punches, kicks, knees and elbows, taught with control.' },
    { id: 'boxing', label: 'Boxing', photo: 'boxing-2',
      blurb: 'Footwork, defence and clean punching. Great for fitness and focus.' }
  ];

  /* Every belt colour the demo knows, lowest to highest. Which ones a member
     can wear depends on the martial art: see beltPath().
     Each belt always carries its name as text (never colour alone). */
  var belts = [
    { id: 'white', label: 'White', bg: '#F2EFE7', fg: '#1A1410' },
    { id: 'yellow', label: 'Yellow', bg: '#E8C547', fg: '#1A1410' },
    { id: 'orange', label: 'Orange', bg: '#D9822B', fg: '#1A1410' },
    { id: 'green', label: 'Green', bg: '#2E6B3B', fg: '#FFFFFF' },
    { id: 'blue', label: 'Blue', bg: '#2F5FA8', fg: '#FFFFFF' },
    { id: 'purple', label: 'Purple', bg: '#6A3FA0', fg: '#FFFFFF' },
    { id: 'brown', label: 'Brown', bg: '#6B4428', fg: '#FFFFFF' },
    { id: 'black', label: 'Black', bg: '#141210', fg: '#FFFFFF' }
  ];
  /* Only jiu-jitsu has stripes: 4 on each coloured belt. Its black belt earns degrees, up to 10. */
  var MAX_STRIPES = 4;
  var MAX_DEGREES = 10;
  var JUDO_PATH = ['white', 'yellow', 'orange', 'green', 'blue', 'brown', 'black'];
  var BJJ_PATH = ['white', 'blue', 'purple', 'brown', 'black'];
  function beltPath(discipline) {
    return (discipline === 'bjj' ? BJJ_PATH : JUDO_PATH).map(function (id) { return find(belts, id); });
  }
  function hasDegrees(m) { return m.discipline === 'bjj' && m.belt === 'black'; }
  function maxStripes(m) { return m.discipline !== 'bjj' ? 0 : (hasDegrees(m) ? MAX_DEGREES : MAX_STRIPES); }

  var leadStages = ['New', 'Contacted', 'Trial booked', 'Joined', 'Lost'];

  /* Payment status. No dollar amounts anywhere in the demo. */
  var paymentStatuses = [
    { id: 'paid', label: 'Paid', icon: '✓' },
    { id: 'due', label: 'Due', icon: '◷' },
    { id: 'failed', label: 'Failed', icon: '✕' }
  ];

  var days = [
    { id: 'mon', label: 'Monday', short: 'Mon', index: 1 },
    { id: 'tue', label: 'Tuesday', short: 'Tue', index: 2 },
    { id: 'wed', label: 'Wednesday', short: 'Wed', index: 3 },
    { id: 'thu', label: 'Thursday', short: 'Thu', index: 4 },
    { id: 'fri', label: 'Friday', short: 'Fri', index: 5 },
    { id: 'sat', label: 'Saturday', short: 'Sat', index: 6 },
    { id: 'sun', label: 'Sunday', short: 'Sun', index: 0 }
  ];

  var coaches = [
    { id: 'mara', name: 'Coach Mara Vell', disciplines: ['judo', 'bjj'],
      bio: 'Teaches judo and jiu-jitsu. Loves a clean throw and a patient guard.' },
    { id: 'theo', name: 'Coach Theo Brandt', disciplines: ['kickboxing', 'muay-thai'],
      bio: 'Teaches kickboxing and Muay Thai. Big on good form before power.' },
    { id: 'lena', name: 'Coach Lena Ward', disciplines: ['boxing'],
      bio: 'Teaches boxing for every age. Footwork first, always.' }
  ];

  /* Photo catalogue. Files are in assets/img/<id>-800.jpg and -1600.jpg.
     w and h are the size of the large file. Credits: site/credits.html. */
  var photos = [
    { id: 'judo-1', by: 'Kampus Production', source: 'Pexels', url: 'https://www.pexels.com/photo/men-grabbing-each-others-gi-6765016/', discipline: 'judo', w: 1600, h: 1068, alt: 'Two adult judoka in white uniforms and black belts grip each other\'s jackets on a yellow mat.' },
    { id: 'judo-2', by: 'Kampus Production', source: 'Pexels', url: 'https://www.pexels.com/photo/men-looking-at-each-other-while-kneeling-on-the-floor-6765107/', discipline: 'judo', w: 1600, h: 1068, alt: 'Two judo students kneel and face each other on the mat before practice.' },
    { id: 'bjj-1', by: 'RDNE Stock project', source: 'Pexels', url: 'https://www.pexels.com/photo/men-practising-martial-arts-at-the-gym-8611381/', discipline: 'bjj', w: 1600, h: 1066, alt: 'Two jiu-jitsu students in gis grapple on a black mat in a bright room.' },
    { id: 'bjj-2', by: 'RDNE Stock project', source: 'Pexels', url: 'https://www.pexels.com/photo/men-doing-martial-arts-8611251/', discipline: 'bjj', w: 1600, h: 1066, alt: 'A jiu-jitsu student works from guard while his partner keeps his posture.' },
    { id: 'bjj-3', by: 'RDNE Stock project', source: 'Pexels', url: 'https://www.pexels.com/photo/men-doing-combat-sport-on-the-black-mat-8611373/', discipline: 'bjj', w: 1600, h: 1066, alt: 'Two jiu-jitsu students in gis grip each other on the mat.' },
    { id: 'kickboxing-1', by: 'Pavel Danilyuk', source: 'Pexels', url: 'https://www.pexels.com/photo/men-sparring-in-kick-boxing-sport-6295992/', discipline: 'kickboxing', w: 1600, h: 1068, alt: 'Two kickboxers spar in a dim gym while one throws a high kick.' },
    { id: 'kickboxing-2', by: 'Annushka Ahuja', source: 'Pexels', url: 'https://www.pexels.com/photo/a-man-with-boxing-gloves-pads-training-a-woman-in-kickboxing-7991865/', discipline: 'kickboxing', w: 1600, h: 2400, alt: 'A woman throws a knee into pads held by her trainer.' },
    { id: 'muay-thai-1', by: 'Andreas Suwardy', source: 'Pexels', url: 'https://www.pexels.com/photo/39963266/', discipline: 'muay-thai', w: 1600, h: 1878, alt: 'A woman in Muay Thai shorts throws a knee at a standing bag.' },
    { id: 'muay-thai-2', by: 'Tima Miroshnichenko', source: 'Pexels', url: 'https://www.pexels.com/photo/men-training-in-a-gym-5750838/', discipline: 'muay-thai', w: 1200, h: 1333, alt: 'A man in Muay Thai shorts drives a knee into a heavy bag.' },
    { id: 'boxing-1', by: 'Antoni Shkraba', source: 'Pexels', url: 'https://www.pexels.com/photo/a-man-doing-boxing-training-4398389/', discipline: 'boxing', w: 1600, h: 1066, alt: 'A boxer trains on his own in a dim gym.' },
    { id: 'boxing-2', by: 'Ron Lach', source: 'Pexels', url: 'https://www.pexels.com/photo/silhouette-of-person-in-boxing-gym-8736743/', discipline: 'boxing', w: 1600, h: 1066, alt: 'Silhouette of a boxer working a heavy bag by tall windows.' },
    { id: 'boxing-3', by: 'Los Muertos Crew', source: 'Pexels', url: 'https://www.pexels.com/photo/man-shadow-boxing-on-a-boxing-gym-8810062/', discipline: 'boxing', w: 1600, h: 1066, alt: 'A man in hand wraps shadow boxes beside heavy bags.' },
    { id: 'boxing-4', by: 'Mikhail Nilov', source: 'Pexels', url: 'https://www.pexels.com/photo/woman-training-in-boxing-6740336/', discipline: 'boxing', w: 1600, h: 1068, alt: 'A coach steadies a heavy bag while a boxer in brown gloves trains.' },
    { id: 'training-1', by: 'Hera Permata S', source: 'Pexels', url: 'https://www.pexels.com/photo/martial-artist-kicking-a-heavy-bag-in-the-gym-40608836/', discipline: 'general', w: 1600, h: 1281, alt: 'A martial artist lands a round kick on a red standing bag.' }
  ];

  /* ---------- Small helpers ---------- */

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function isoDateTime(d) { return isoDate(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':00'; }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function startOfToday() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function todayISO() { return isoDate(new Date()); }

  /* "2026-12-17" or a full ISO string -> local Date (no time-zone shift for plain dates). */
  function parseDate(iso) {
    if (!iso) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      var p = iso.split('-');
      return new Date(+p[0], +p[1] - 1, +p[2]);
    }
    var d = new Date(iso);
    return isNaN(d) ? null : d;
  }

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  /* fmtDate('2026-12-17') -> "Dec 17, 2026"; {long:true} -> "Thursday, December 17, 2026" */
  function fmtDate(iso, opts) {
    var d = parseDate(iso);
    if (!d) return '';
    if (opts && opts.long) return WEEKDAYS[d.getDay()] + ', ' + MONTHS_LONG[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
    if (opts && opts.short) return MONTHS[d.getMonth()] + ' ' + d.getDate();
    return MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
  }

  /* fmtTime('17:30') -> "5:30 PM" */
  function fmtTime(hhmm) {
    if (!hhmm) return '';
    var p = String(hhmm).split(':'), h = +p[0], m = p[1] || '00';
    var ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12; if (h === 0) h = 12;
    return h + ':' + m + ' ' + ap;
  }

  /* "3 days ago" style text for check-ins and leads. */
  function timeAgo(iso) {
    var d = parseDate(iso);
    if (!d) return '';
    var days0 = Math.round((startOfToday() - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    if (days0 <= 0) return 'Today';
    if (days0 === 1) return 'Yesterday';
    if (days0 < 7) return days0 + ' days ago';
    if (days0 < 14) return '1 week ago';
    return Math.floor(days0 / 7) + ' weeks ago';
  }

  /* Escape text before putting it into HTML. Use it for anything a visitor typed. */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var counter = 0;
  function uid(prefix) {
    counter += 1;
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + counter.toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  function find(list, id) {
    for (var i = 0; i < (list || []).length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* Seeded random, so the sample data looks the same after every reset. */
  function seeded(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* ---------- Sample data (dates are worked out from today) ---------- */

  function buildDefaults() {
    var today = startOfToday();
    var rnd = seeded(20261217);

    var classes = [
      ['mon', '17:00', 60, 'Kids Judo', 'kids', 'judo', 'Coach Mara Vell'],
      ['mon', '18:15', 60, 'Teens Boxing', 'teens', 'boxing', 'Coach Lena Ward'],
      ['mon', '19:30', 75, 'Jiu-Jitsu Fundamentals', 'adults', 'bjj', 'Coach Mara Vell'],
      ['tue', '17:00', 45, 'Kids Kickboxing', 'kids', 'kickboxing', 'Coach Theo Brandt'],
      ['tue', '18:15', 60, 'Muay Thai', 'adults', 'muay-thai', 'Coach Theo Brandt'],
      ['tue', '19:30', 60, 'Boxing Technique', 'adults', 'boxing', 'Coach Lena Ward'],
      ['wed', '17:00', 45, 'Kids Jiu-Jitsu', 'kids', 'bjj', 'Coach Mara Vell'],
      ['wed', '18:15', 60, 'Teens Judo', 'teens', 'judo', 'Coach Mara Vell'],
      ['wed', '19:30', 60, 'Kickboxing', 'adults', 'kickboxing', 'Coach Theo Brandt'],
      ['thu', '17:30', 60, 'Teens Muay Thai', 'teens', 'muay-thai', 'Coach Theo Brandt'],
      ['thu', '19:00', 75, 'Judo', 'adults', 'judo', 'Coach Mara Vell'],
      ['fri', '18:00', 90, 'Jiu-Jitsu Open Mat', 'adults', 'bjj', 'Coach Mara Vell'],
      ['sat', '10:00', 45, 'Kids Boxing Basics', 'kids', 'boxing', 'Coach Lena Ward'],
      ['sat', '11:00', 60, 'Teens Kickboxing', 'teens', 'kickboxing', 'Coach Theo Brandt']
    ].map(function (r, i) {
      return { id: 'class-' + (i + 1), day: r[0], time: r[1], duration: r[2], name: r[3], group: r[4], discipline: r[5], coach: r[6] };
    });

    function daysAgo(n) { return isoDate(addDays(today, -n)); }

    var news = [
      { id: 'news-1', title: 'New kids jiu-jitsu class on Wednesdays', date: daysAgo(3), photo: 'bjj-2',
        body: 'We added a Wednesday jiu-jitsu class for kids. It runs at 5:00 PM and lasts 45 minutes. Kids learn safe ways to move on the mat, play grappling games and build confidence. Book a free trial to try it.' },
      { id: 'news-2', title: 'Grading day is coming up', date: daysAgo(9), photo: 'judo-2',
        body: 'Our next grading day is on the calendar. Coaches will let students know when they are ready. Families are welcome to watch. See the Grading and events page for the date.' },
      { id: 'news-3', title: 'Muay Thai pad work this month', date: daysAgo(16), photo: 'muay-thai-2',
        body: 'This month our Muay Thai classes focus on pad work: clean knees, sharp teeps and good balance. New to it? The first class is free and we have loaner gear.' },
      { id: 'news-4', title: 'Holiday hours', date: daysAgo(24), photo: 'boxing-2',
        body: 'The gym keeps its normal timetable through the holidays, apart from the statutory holidays. Check this page or call us before you come in on a holiday.' }
    ];

    /* Next Saturday (or the one after, if today is Saturday). */
    var toSat = (6 - today.getDay() + 7) % 7 || 7;
    var sat1 = addDays(today, toSat + 14);
    var sat2 = addDays(today, toSat + 21);
    var sun3 = addDays(today, toSat + 36);

    var events = [
      { id: 'event-1', type: 'grading', title: 'Kids and teens grading day', date: isoDate(sat1), start: '10:00', end: '13:00',
        groups: ['kids', 'teens'], disciplines: ['judo', 'bjj', 'kickboxing'], action: 'book',
        description: 'Students show what they have learned and earn their next belt. Coaches invite students who are ready.' },
      { id: 'event-2', type: 'grading', title: 'Adult grading day', date: isoDate(sat2), start: '11:00', end: '14:00',
        groups: ['adults'], disciplines: ['judo', 'bjj', 'kickboxing', 'muay-thai'], action: 'book',
        description: 'Adult students test for their next belt. Bring water and a clean uniform.' },
      { id: 'event-3', type: 'event', title: 'Community open mat', date: isoDate(sun3), start: '13:00', end: '15:00',
        groups: ['kids', 'teens', 'adults'], disciplines: ['judo', 'bjj', 'kickboxing', 'muay-thai', 'boxing'], action: 'donate',
        description: 'A friendly afternoon for members, families and friends. Try a few drills, meet the coaches and support a local cause.' }
    ];

    var memberRows = [
      ['Milo Hart', 'kids', 'judo', 'yellow', 0, false],
      ['Ava Linden', 'kids', 'bjj', 'white', 4, true],
      ['Noah Quill', 'kids', 'kickboxing', 'orange', 0, false],
      ['Zoe Marsh', 'kids', 'judo', 'white', 0, false],
      ['Leo Penn', 'kids', 'boxing', 'white', 0, false],
      ['Ivy Calder', 'kids', 'bjj', 'white', 4, true],
      ['Finn Ashby', 'kids', 'kickboxing', 'yellow', 0, false],
      ['Nora Vale', 'kids', 'boxing', 'orange', 0, false],
      ['Ethan Rowe', 'teens', 'judo', 'green', 0, false],
      ['Maya Sterling', 'teens', 'muay-thai', 'orange', 0, true],
      ['Liam Fairfax', 'teens', 'boxing', 'yellow', 0, false],
      ['Chloe Dunmore', 'teens', 'kickboxing', 'green', 0, false],
      ['Owen Pryce', 'teens', 'judo', 'blue', 0, false],
      ['Ella Thorne', 'teens', 'muay-thai', 'yellow', 0, false],
      ['Caleb Wynn', 'teens', 'kickboxing', 'white', 0, false],
      ['Jordan Reyes', 'adults', 'bjj', 'blue', 2, false],
      ['Priya Nandakumar', 'adults', 'muay-thai', 'green', 0, true],
      ['Sam Okoro', 'adults', 'boxing', 'orange', 0, false],
      ['Dana Kowal', 'adults', 'judo', 'brown', 0, false],
      ['Marcus Lindqvist', 'adults', 'kickboxing', 'blue', 0, true],
      ['Hana Sato', 'adults', 'bjj', 'purple', 2, false],
      ['Chris Adebayo', 'adults', 'muay-thai', 'yellow', 0, false],
      ['Lucia Ferreira', 'adults', 'bjj', 'black', 1, false],
      ['Tom Whitlock', 'adults', 'boxing', 'green', 0, false]
    ];

    var members = memberRows.map(function (r, i) {
      return { id: 'member-' + (i + 1), name: r[0], group: r[1], discipline: r[2], belt: r[3], stripes: r[4],
        readyToPromote: r[5], lastCheckIn: null, joined: daysAgo(40 + Math.floor(rnd() * 600)) };
    });

    /* Check-ins over the last 14 days, into classes that match each member. */
    var attendance = [];
    var dayIds = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    for (var back = 13; back >= 0; back--) {
      var d = addDays(today, -back);
      var dayId = dayIds[d.getDay()];
      classes.forEach(function (c) {
        if (c.day !== dayId) return;
        members.forEach(function (m) {
          if (m.group !== c.group || m.discipline !== c.discipline) return;
          if (back === 0) return; /* nothing checked in yet today */
          if (rnd() < 0.72) {
            var t = c.time.split(':');
            var at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), +t[0], +t[1] - 5 - Math.floor(rnd() * 10));
            attendance.push({ id: 'checkin-' + (attendance.length + 1), memberId: m.id, member: m.name, classId: c.id, at: isoDateTime(at) });
            m.lastCheckIn = isoDateTime(at);
          }
        });
      });
    }
    /* A few members have not been in for a while (useful for "who to check on"). */
    ['member-5', 'member-15', 'member-22'].forEach(function (id, k) {
      var m = find(members, id);
      attendance = attendance.filter(function (a) { return a.memberId !== id; });
      var at = addDays(today, -(18 + k * 6));
      at.setHours(18, 10, 0, 0);
      m.lastCheckIn = isoDateTime(at);
    });
    members.forEach(function (m) {
      if (!m.lastCheckIn) { var at = addDays(today, -15); at.setHours(17, 50, 0, 0); m.lastCheckIn = isoDateTime(at); }
    });

    /* Payment rows: last month and this month for every member. No amounts. */
    var payments = [];
    var thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    var lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    var failedIds = ['member-7', 'member-14', 'member-21'];
    var dueIds = ['member-3', 'member-11', 'member-18', 'member-24'];
    members.forEach(function (m) {
      payments.push({ id: 'pay-' + (payments.length + 1), memberId: m.id, member: m.name, status: 'paid', date: isoDate(lastMonth), period: isoDate(lastMonth).slice(0, 7) });
      var status = failedIds.indexOf(m.id) > -1 ? 'failed' : (dueIds.indexOf(m.id) > -1 ? 'due' : 'paid');
      payments.push({ id: 'pay-' + (payments.length + 1), memberId: m.id, member: m.name, status: status, date: isoDate(thisMonth), period: isoDate(thisMonth).slice(0, 7) });
    });

    function leadAt(n, h) { var x = addDays(today, -n); x.setHours(h, 20, 0, 0); return isoDateTime(x); }
    var leads = [
      ['Rosa Delgado', 'rosa.d@example.com', '905-555-0141', 'adults', 'muay-thai', 'Never trained before. Is that OK?', 'New', 0],
      ['Ben Carver', 'ben.c@example.com', '', 'kids', 'judo', 'For my son, age 8.', 'New', 1],
      ['Aisha Rahman', '', '905-555-0162', 'adults', 'boxing', 'Looking for an evening class.', 'Contacted', 2],
      ['Kyle Brennan', 'kyle.b@example.com', '905-555-0177', 'teens', 'kickboxing', '', 'Contacted', 4],
      ['Mei Tanaka', 'mei.t@example.com', '', 'adults', 'bjj', 'I trained judo years ago.', 'Trial booked', 5],
      ['Victor Hale', 'victor.h@example.com', '905-555-0188', 'kids', 'boxing', 'Twins, both age 10.', 'Trial booked', 7],
      ['Grace Oduya', 'grace.o@example.com', '905-555-0193', 'adults', 'kickboxing', '', 'Joined', 12],
      ['Peter Novak', 'peter.n@example.com', '', 'adults', 'judo', 'Saturday mornings only.', 'Lost', 20]
    ].map(function (r, i) {
      return { id: 'lead-' + (i + 1), name: r[0], email: r[1], phone: r[2], contact: r[1] || r[2],
        group: r[3], discipline: r[4], classId: '', message: r[5], stage: r[6],
        createdAt: leadAt(r[7], 9 + i), source: 'Website: free trial form' };
    });

    return {
      version: VERSION,
      createdAt: isoDateTime(new Date()),
      classes: classes,
      news: news,
      events: events,
      leads: leads,
      members: members,
      payments: payments,
      attendance: attendance,
      /* Added in stage 2 (owner tools): ids of the photos that show in the
         website's gallery, in catalogue order. Optional: if it is missing
         (an older saved state), every photo shows. */
      gallery: photos.map(function (p) { return p.id; })
    };
  }

  /* ---------- Storage ---------- */

  var memory = null;
  var storageOk = (function () {
    try {
      var t = '__gymDemoTest';
      window.localStorage.setItem(t, '1');
      window.localStorage.removeItem(t);
      return true;
    } catch (e) { return false; }
  })();

  function valid(s) {
    return s && typeof s === 'object' && s.version === VERSION &&
      ['classes', 'news', 'events', 'leads', 'members', 'payments', 'attendance'].every(function (k) { return Array.isArray(s[k]); });
  }

  function read() {
    if (storageOk) {
      try {
        var raw = window.localStorage.getItem(KEY);
        if (raw) { var s = JSON.parse(raw); if (valid(s)) return s; }
      } catch (e) { /* fall through to a fresh copy */ }
      return null;
    }
    return memory ? clone(memory) : null;
  }

  function write(state) {
    if (storageOk) {
      try { window.localStorage.setItem(KEY, JSON.stringify(state)); return; }
      catch (e) { storageOk = false; }
    }
    memory = clone(state);
  }

  var listeners = [];
  function emit(reason) {
    var ev;
    try { ev = new CustomEvent('gymdemo:change', { detail: { reason: reason } }); }
    catch (e) { ev = document.createEvent('CustomEvent'); ev.initCustomEvent('gymdemo:change', false, false, { reason: reason }); }
    window.dispatchEvent(ev);
  }
  window.addEventListener('gymdemo:change', function (e) {
    listeners.slice().forEach(function (fn) { try { fn(e.detail || {}); } catch (err) { /* keep going */ } });
  });
  /* Another tab changed the data (for example the owner tools): tell this page. */
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) emit('other-tab'); });

  /* Returns the saved state, or seeds it from the sample data the first time. */
  function load() {
    var s = read();
    if (!s) { s = buildDefaults(); write(s); }
    return s;
  }

  function save(state, reason) {
    if (!valid(state)) throw new Error('GymDemo.save: state is missing a collection');
    state.updatedAt = isoDateTime(new Date());
    write(state);
    emit(reason || 'save');
    return state;
  }

  function reset() {
    var s = buildDefaults();
    write(s);
    emit('reset');
    return s;
  }

  /* Load, change, save in one step. fn(state) may change state in place or return a new one. */
  function update(fn, reason) {
    var s = load();
    var out = fn(s);
    return save(out && typeof out === 'object' ? out : s, reason || 'update');
  }

  function onChange(fn) {
    listeners.push(fn);
    return function () { listeners = listeners.filter(function (x) { return x !== fn; }); };
  }

  /* The website's trial form calls this. The lead lands in the owner's lead inbox (stage "New"). */
  function addLead(input) {
    var lead = {
      id: uid('lead'),
      name: String(input.name || '').trim(),
      email: String(input.email || '').trim(),
      phone: String(input.phone || '').trim(),
      contact: '',
      group: input.group || '',
      discipline: input.discipline || '',
      classId: input.classId || '',
      message: String(input.message || '').trim(),
      stage: 'New',
      createdAt: isoDateTime(new Date()),
      source: 'Website: free trial form'
    };
    lead.contact = lead.email || lead.phone;
    update(function (s) { s.leads.unshift(lead); }, 'lead-added');
    return lead;
  }

  /* ---------- Read helpers for pages ---------- */

  function dayInfo(id) { return find(days, id); }

  /* Classes sorted Monday to Sunday, then by time. */
  function classesSorted(state) {
    var order = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 };
    return (state.classes || []).slice().sort(function (a, b) {
      return (order[a.day] - order[b.day]) || (a.time < b.time ? -1 : a.time > b.time ? 1 : 0);
    });
  }

  /* Classes from today onward through the week (wraps round), for "this week" lists. */
  function classesFromToday(state) {
    var order = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
    var t = new Date().getDay();
    return classesSorted(state).slice().sort(function (a, b) {
      var da = (order[a.day] - t + 7) % 7, db = (order[b.day] - t + 7) % 7;
      return (da - db) || (a.time < b.time ? -1 : a.time > b.time ? 1 : 0);
    });
  }

  function eventsUpcoming(state) {
    var t = todayISO();
    return (state.events || []).filter(function (e) { return e.date >= t; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  }

  function newsSorted(state) {
    return (state.news || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  }

  /* Image helpers. base is the path to assets/img/ from the page ("../assets/img/" by default). */
  function photo(id) { return find(photos, id); }
  function photoSrc(id, size, base) { return (base || '../assets/img/') + id + '-' + (size || 800) + '.jpg'; }
  function photoSrcset(id, base) {
    var p = photo(id); if (!p) return '';
    return photoSrc(id, 800, base) + ' 800w, ' + photoSrc(id, 1600, base) + ' ' + p.w + 'w';
  }

  window.GymDemo = {
    KEY: KEY,
    version: VERSION,
    get defaults() { return buildDefaults(); },
    get storageMode() { return storageOk ? 'local' : 'memory'; },
    load: load,
    save: save,
    reset: reset,
    update: update,
    onChange: onChange,
    addLead: addLead,

    groups: groups,
    disciplines: disciplines,
    belts: belts,
    MAX_STRIPES: MAX_STRIPES,
    MAX_DEGREES: MAX_DEGREES,
    beltPath: beltPath,
    hasDegrees: hasDegrees,
    maxStripes: maxStripes,
    leadStages: leadStages,
    paymentStatuses: paymentStatuses,
    days: days,
    coaches: coaches,
    photos: photos,

    find: find,
    group: function (id) { return find(groups, id); },
    discipline: function (id) { return find(disciplines, id); },
    belt: function (id) { return find(belts, id); },
    paymentStatus: function (id) { return find(paymentStatuses, id); },
    day: dayInfo,
    photo: photo,
    photoSrc: photoSrc,
    photoSrcset: photoSrcset,
    classesSorted: classesSorted,
    classesFromToday: classesFromToday,
    eventsUpcoming: eventsUpcoming,
    newsSorted: newsSorted,

    uid: uid,
    esc: esc,
    clone: clone,
    todayISO: todayISO,
    parseDate: parseDate,
    fmtDate: fmtDate,
    fmtTime: fmtTime,
    timeAgo: timeAgo
  };
})();
