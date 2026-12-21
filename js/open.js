// logic for the opening hours pages (the hours themselves are in js/hours.js)

// dutch pages have <html lang="nl">
var NL = document.documentElement.lang === "nl";
function t(en, nl) { return NL ? nl : en; }
var DAYS = NL ? ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"]
              : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
var MONTHS = NL ? ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"]
                : ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function nameOf(b) { return (NL && b.nameNl) || b.name; }
function buildingOf(b) { return (NL && b.buildingNl) || b.building || ""; }
function noteOf(b) { return (NL && b.noteNl) || b.note || ""; }
function labelOf(sp) { return sp ? ((NL && sp.labelNl) || sp.label) : ""; }
var SHORT = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
var SOON = 30; // minutes

// always use dutch time, also for visitors abroad
function amsterdamNow() {
  var parts = {};
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Amsterdam", weekday: "short", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
  return {
    date: parts.year + "-" + parts.month + "-" + parts.day,
    day: SHORT[parts.weekday],
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    time: parts.hour + ":" + parts.minute
  };
}

function addDays(dateStr, n) {
  var d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function shortDay(dateStr) {
  var d = new Date(dateStr + "T12:00:00Z");
  return DAYS[d.getUTCDay()].slice(0, NL ? 2 : 3) + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()].slice(0, 3);
}
function prettyDate(dateStr) {
  var d = new Date(dateStr + "T12:00:00Z");
  return DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()];
}
function toMinutes(hhmm) { var p = hhmm.split(":"); return Number(p[0]) * 60 + Number(p[1]); }
function parseRange(r) {
  if (!r || r === "?") return null;
  var p = r.split("-");
  var open = toMinutes(p[0]), close = toMinutes(p[1]);
  if (close <= open) close += 24 * 60; // closes after midnight
  return { open: open, close: close };
}
function fmt(min) {
  min = ((min % 1440) + 1440) % 1440;
  var h = Math.floor(min / 60), m = min % 60;
  return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
}
// the overlap of two opening hours, e.g. "07:30-22:00" and "08:30-20:00" -> "08:30-20:00"
function joinRange(r1, r2) {
  if (r1 === "?" || r2 === "?") return "?";
  var a = parseRange(r1), b = parseRange(r2);
  if (!a || !b) return null;
  var open = Math.max(a.open, b.open), close = Math.min(a.close, b.close);
  return close > open ? fmt(open) + "-" + fmt(close) : null;
}
function dash(r) { return r ? r.replace("-", "–") : t("Closed", "Gesloten"); }

function hoursOn(b, dateStr, day) {
  // a walkway is open when the buildings on both ends are open
  if (b.parts) {
    var hs = b.parts.map(function (p) { return hoursOn(p, dateStr, day); });
    return { range: hs.map(function (h) { return h.range; }).reduce(joinRange), label: hs.map(function (h) { return h.label; }).filter(Boolean)[0] || "" };
  }
  var normal = (day === 6 && b.saturday !== undefined) ? b.saturday
             : (day === 0 && b.sunday !== undefined) ? b.sunday
             : (day === 0 || day === 6) ? b.weekend : b.weekdays;
  var special = window.SPECIAL_DAYS && window.SPECIAL_DAYS[dateStr];
  if (special) {
    var range = normal;
    if (special.buildings && b.name in special.buildings) range = special.buildings[b.name];
    else if ("all" in special) range = special.all;
    else if (special.closeAt) range = capRange(normal, special.closeAt);
    if (range !== normal) return { range: range, label: labelOf(special) };
  }
  return { range: normal, label: "" };
}
// used for days like christmas eve when everything closes early
function capRange(r, closeAt) {
  var p = parseRange(r), c = toMinutes(closeAt);
  if (!p) return r;
  if (p.open >= c) return null;
  return p.close > c ? r.split("-")[0] + "-" + closeAt : r;
}
function checkedText() {
  var c = window.HOURS_CHECKED;
  if (!c) return t("unknown", "onbekend");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c)) return c;
  var d = new Date(c + "T12:00:00Z");
  return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear();
}

function weekendText(b) {
  if (b.saturday !== undefined || b.sunday !== undefined) {
    var sat = b.saturday !== undefined ? b.saturday : b.weekend;
    var sun = b.sunday !== undefined ? b.sunday : b.weekend;
    return t("Sat ", "za ") + dash(sat) + t(", Sun ", ", zo ") + dash(sun);
  }
  return dash(b.weekend);
}

function status(b, now) {
  if (b.unknown) return { open: false, unknown: true, text: t("❔ Hours unknown", "❔ Tijden onbekend") };
  function openUntil(close) {
    var left = close - now.minutes;
    return left <= SOON
      ? { open: true, soon: true, until: close, text: t("⚠️ Closes in ", "⚠️ Sluit over ") + left + " min (" + fmt(close) + ")" }
      : { open: true, soon: false, until: close, text: t("✅ Open until ", "✅ Open tot ") + fmt(close) };
  }
  // still open from yesterday? (luna, hubble)
  var y = parseRange(hoursOn(b, addDays(now.date, -1), (now.day + 6) % 7).range);
  if (y && y.close > 1440 && now.minutes < y.close - 1440) return openUntil(y.close - 1440);

  var todayHours = hoursOn(b, now.date, now.day).range;
  if (todayHours === "?") return { open: false, unknown: true, text: t("❔ Unknown today, check the official site", "❔ Vandaag onbekend, check de officiële site") };
  var td = parseRange(todayHours);
  if (td && now.minutes >= td.open && now.minutes < td.close) return openUntil(td.close);
  if (td && now.minutes < td.open) return { open: false, opensAt: td.open, text: t("❌ Closed, opens today at ", "❌ Gesloten, opent vandaag om ") + fmt(td.open) };
  for (var i = 1; i <= 14; i++) {
    var wd = (now.day + i) % 7;
    var r = parseRange(hoursOn(b, addDays(now.date, i), wd).range);
    if (r) return { open: false, text: t("❌ Closed, opens ", "❌ Gesloten, opent ") + (i === 1 ? t("tomorrow", "morgen") : i < 7 ? DAYS[wd] : prettyDate(addDays(now.date, i))) + t(" at ", " om ") + fmt(r.open) };
  }
  return { open: false, text: t("❌ Closed", "❌ Gesloten") };
}

function statusClass(s) { return s.open ? (s.soon ? "soon" : "open") : (s.unknown ? "unknown" : "closed"); }

// the answer at the top also shows as an emoji at the end of the tab title
function setAnswer(kind) {
  if (!setAnswer.title) setAnswer.title = document.title;
  document.title = setAnswer.title + " " + (kind === "yes" ? "✅" : kind === "no" ? "❌" : "🟠");
  document.documentElement.setAttribute("data-answer", kind);
}

function el(tag, text) { var e = document.createElement(tag); if (text != null) e.textContent = text; return e; }

// icons, drawn in the current text colour
var ICON = {
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  share: '<path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  cup: '<path d="M5 8h11v5a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5V8zM16 10h2a2 2 0 0 1 0 4h-2M8 3v2M12 3v2"/>',
  meal: '<path d="M7 3v8a2 2 0 0 0 2 2v8M11 3v8M17 3c-2 2-2 6 0 8v10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  rain: '<path d="M7 15a4 4 0 0 1 .9-7.9A6 6 0 0 1 19 9a3.5 3.5 0 0 1-.5 7H7zM8 19l-1 2M12 19l-1 2M16 19l-1 2"/>',
  home: '<path d="M3 21h18M5 21V8l7-5 7 5v13M10 21v-6h4v6"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/>',
  swap: '<path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/>',
  out: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'
};
function icon(name) {
  var ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2"); svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = ICON[name];
  return svg;
}

// texts for the lists, without the emoji
function shortStatus(s) {
  var x = s.text.replace(/^\S+\s/, "").replace(/ \(\d\d:\d\d\)$/, "");
  if (!s.open) x = x.replace(/^(Closed|Gesloten), (\w)/, function (m, a, c) { return c.toUpperCase(); });
  return x;
}
function minutesText(m) {
  if (m < 60) return m + " min";
  var h = Math.floor(m / 60), r = m % 60;
  return h + t("h", "u") + (r ? " " + r + "m" : "");
}
function timeLeft(s, now) {
  if (!s.open) return "";
  return t(minutesText(s.until - now.minutes) + " left", "nog " + minutesText(s.until - now.minutes));
}
function joinNames(list) {
  if (list.length < 2) return list.join("");
  return list.slice(0, -1).join(", ") + t(" and ", " en ") + list[list.length - 1];
}
function isFood(b) { return (window.FOOD || []).indexOf(b) !== -1; }
function isService(b) { return (window.SERVICES || []).indexOf(b) !== -1; }
function onMap(b) { return (window.BUILDINGS || []).indexOf(b) !== -1 || (isService(b) && !!b.osm); }
function foodType(f) { return f.type || (/caf[eé]|coffee|brownies/i.test(f.name) ? "cup" : "meal"); }
function closedAllWeek(b) { return !b.weekdays && !b.weekend && b.saturday === undefined && b.sunday === undefined; }

// the day on the bars runs from 06:00 to 02:00
var T0 = 360, SPAN = 1200;
function dayOf(now) {
  return now.minutes < T0 ? { date: addDays(now.date, -1), day: (now.day + 6) % 7, m: now.minutes + 1440 } : { date: now.date, day: now.day, m: now.minutes };
}
function timeBar(b, date, day, nowM) {
  var bar = el("div"); bar.className = "bar"; bar.setAttribute("aria-hidden", "true");
  var r = parseRange(hoursOn(b, date, day).range);
  if (r) {
    var a = Math.max(r.open, T0), z = Math.min(r.close, T0 + SPAN);
    if (z > a) { var i = el("i"); i.style.left = ((a - T0) / SPAN * 100).toFixed(2) + "%"; i.style.width = ((z - a) / SPAN * 100).toFixed(2) + "%"; bar.append(i); }
  }
  if (nowM != null && nowM >= T0 && nowM <= T0 + SPAN) {
    var n = el("span"); n.className = "now"; n.style.left = ((nowM - T0) / SPAN * 100).toFixed(2) + "%"; bar.append(n);
  }
  return bar;
}
function scaleRow(extra) {
  var s = el("div"); s.className = "scale" + (extra ? " " + extra : ""); s.setAttribute("aria-hidden", "true");
  ["06", "10", "14", "18", "22", "02"].forEach(function (x) { s.append(el("span", x)); });
  return s;
}

// one line with the normal week, e.g. "Mon–Fri 07:30–20:00 · Sat–Sun closed"
function weekText(b) {
  if (b.unknown) return t("Hours unknown", "Tijden onbekend");
  if (closedAllWeek(b)) return t("Closed all week", "De hele week gesloten");
  var we = (b.saturday !== undefined || b.sunday !== undefined) ? weekendText(b) : t("Sat–Sun ", "za–zo ") + dash(b.weekend);
  return t("Mon–Fri ", "ma–vr ") + dash(b.weekdays) + " · " + we.replace(t("Closed", "Gesloten"), t("closed", "gesloten")).replace(t("Closed", "Gesloten"), t("closed", "gesloten"));
}
function metaBits(b, withBuilding) {
  var bits = [];
  if (b.study) bits.push(t("Study spot", "Studeerplek"));
  if (withBuilding && b.building) bits.push(buildingOf(b));
  bits.push(weekText(b));
  return bits;
}
function metaLine(b, withBuilding) {
  var m = el("div"); m.className = "meta";
  var tags = metaBits(b, withBuilding).slice(0, -1);
  if (tags.length) m.append(tags.join(" · "), el("br"));
  m.append(weekText(b));
  if (noteOf(b)) { m.append(el("br"), noteOf(b)); }
  return m;
}

// a place in a list: name (opens the details), status, the day as a bar, the week, a star
function itemCard(b, now, o) {
  o = o || {};
  var s = status(b, now), li = el("li");
  li.className = "item " + statusClass(s) + (linkedName() === b.name ? " linked" : "");
  if (o.icon) { var ic = el("div"); ic.className = "icon"; ic.append(icon(o.icon)); li.append(ic); }
  var body = el("div"); body.className = "body";
  var row = el("div"); row.className = "row";
  var nm = el("button", nameOf(b)); nm.type = "button"; nm.className = "nm";
  nm.setAttribute("aria-haspopup", "dialog");
  nm.addEventListener("click", function () { openSheet(b); });
  row.append(nm);
  if (!o.right) { var st = el("span", shortStatus(s)); st.className = "st"; row.append(st); }
  body.append(row);
  if (o.bar) { var d = dayOf(now); body.append(timeBar(b, d.date, d.day, d.m)); }
  if (o.meta !== false) body.append(metaLine(b, o.withBuilding));
  if (o.next) { var nt = nextText(b, o.next, now); if (nt) { var nx = el("div", nt.replace(/^ → /, "→ ")); nx.className = "next"; body.append(nx); } }
  li.append(body);
  if (o.right) {
    var r = el("div"); r.className = "right";
    r.append(el("b", s.open ? t("until ", "tot ") + fmt(s.until) : shortStatus(s)));
    if (s.open) r.append(el("small", timeLeft(s, now)));
    li.append(r);
  }
  if (o.star !== false) li.append(starButton(b));
  return li;
}

// pinned places as tiles
function renderPins(boxId, items, now) {
  var wrap = document.getElementById(boxId);
  if (!wrap) return;
  var tiles = wrap.querySelector(".tiles");
  tiles.replaceChildren();
  var names = favs().slice(), linked = linkedName();
  var mine = names.map(function (n) { return items.filter(function (x) { return x.name === n; })[0]; }).filter(Boolean);
  wrap.hidden = !mine.length;
  mine.forEach(function (b) {
    var s = status(b, now), btn = el("button"); btn.type = "button"; btn.className = "tile";
    btn.setAttribute("aria-haspopup", "dialog");
    var p = el("span", s.open ? (s.soon ? t("Closes soon", "Sluit bijna") : t("Open", "Open")) : s.unknown ? t("Unknown", "Onbekend") : t("Closed", "Gesloten"));
    p.className = "pill " + statusClass(s);
    // long names may break after "&" or "/", not halfway through a word
    var nm = el("span", nameOf(b).replace(/([&\/])/g, "$1\u200b")); nm.className = "name";
    var left = el("span"); left.className = "left";
    if (s.open) { left.append(el("span", t("until ", "tot ") + fmt(s.until)), " · ", el("span", timeLeft(s, now))); }
    else left.textContent = shortStatus(s);
    btn.append(p, nm, left);
    btn.addEventListener("click", function () { openSheet(b); });
    tiles.append(btn);
  });
  if (linked && !openSheet.done) { openSheet.done = true; var lb = items.filter(function (x) { return x.name === linked; })[0]; if (lb) setTimeout(function () { openSheet(lb); }, 50); }
}

// the details of one place, in a panel that slides up
function openSheet(b) {
  var d = document.getElementById("sheet");
  if (!d) {
    d = el("dialog"); d.id = "sheet"; d.className = "sheet"; d.setAttribute("aria-labelledby", "sheet-title");
    d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
    document.body.append(d);
  }
  openSheet.current = b;
  fillSheet(d, b);
  if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", "");
}
function fillSheet(d, b) {
  var now = amsterdamNow(), s = status(b, now);
  var box = el("div"); box.className = "sheet-in";
  var grab = el("div"); grab.className = "grab"; grab.setAttribute("aria-hidden", "true");
  var head = el("div"); head.className = "sheet-head";
  var kind = isFood(b) ? t("Food & drinks", "Eten & drinken") + (b.building ? " · " + buildingOf(b) : "")
           : isService(b) ? (b.building ? buildingOf(b) : t("Service", "Voorziening"))
           : t("Building", "Gebouw");
  if (b.study) kind += " · " + t("study spot", "studeerplek");
  var hd = el("div"); hd.append(el("small", kind));
  var h = el("h2", nameOf(b)); h.id = "sheet-title"; hd.append(h);
  var x = el("button"); x.type = "button"; x.className = "x"; x.setAttribute("aria-label", t("Close", "Sluiten")); x.append(icon("close"));
  x.addEventListener("click", function () { d.close ? d.close() : d.removeAttribute("open"); });
  head.append(hd, x);
  var nb = el("div"); nb.className = "now-box " + statusClass(s);
  nb.append(el("span", shortStatus(s)));
  if (s.open) nb.append(el("small", timeLeft(s, now)));
  box.append(grab, head, nb);

  // route, pin, share
  var acts = el("div"); acts.className = "actions";
  var route = el("a"); route.className = "act primary";
  if (onMap(b)) { route.href = t("map", "kaart") + "?from=" + encodeURIComponent(b.name); route.append(icon("pin"), t("Route", "Route")); }
  else { route.href = googleMaps(b); route.target = "_blank"; route.rel = "noopener"; route.append(icon("pin"), t("Directions", "Route")); }
  var pin = el("button"); pin.type = "button"; pin.className = "act";
  function pinLabel() { var on = isFav(b.name); pin.replaceChildren(icon("star"), on ? t("Pinned", "Vastgezet") : t("Pin", "Vastzetten")); pin.setAttribute("aria-pressed", on ? "true" : "false"); }
  pinLabel();
  pin.addEventListener("click", function () { toggleFav(b.name); pinLabel(); });
  var share = el("button"); share.type = "button"; share.className = "act"; share.append(icon("share"), t("Share", "Delen"));
  share.addEventListener("click", function () { sharePlace(b, share); });
  acts.append(route, pin, share);
  box.append(acts);

  // the next 7 days
  box.append(el("h3", t("Next 7 days", "Komende 7 dagen")));
  var ul = el("ul"); ul.className = "week"; var labels = [];
  for (var i = 0; i < 7; i++) {
    var date = addDays(now.date, i), day = (now.day + i) % 7, hr = hoursOn(b, date, day);
    var li = el("li"); if (!i) li.className = "today";
    var dname = i === 0 ? t("Today", "Vand.") : DAYS[day].slice(0, 3);
    li.append(el("span", dname), timeBar(b, date, day, null), el("span", b.unknown ? "?" : hr.range === "?" ? t("Unknown", "Onbekend") : dash(hr.range)));
    li.firstChild.className = "d"; li.lastChild.className = "h";
    var lab = hr.label || (!(window.SPECIAL_DAYS || {})[date] && holidayOn(date));
    if (lab) labels.push(DAYS[day] + " " + Number(date.slice(8)) + ": " + lab + (hr.label ? "" : t(" (hours may differ)", " (tijden kunnen afwijken)")));
    ul.append(li);
  }
  box.append(ul);
  if (labels.length || noteOf(b)) {
    var notes = el("p"); notes.className = "small"; notes.style.marginTop = "10px";
    notes.textContent = labels.concat(noteOf(b) ? [noteOf(b)] : []).join(" · ");
    box.append(notes);
  }

  // walkways from this building
  var ws = (window.WALKWAY_LIST || []).filter(function (w) { return w.parts.indexOf(b) !== -1; });
  if (ws.length) {
    box.append(el("h3", t("Walkways from ", "Loopbruggen vanuit ") + nameOf(b)));
    var rows = el("div"); rows.className = "rows";
    ws.forEach(function (w) {
      var other = w.parts[0] === b ? w.parts[1] : w.parts[0], ws_ = status(w, now), r = el("div");
      var a = el("span", t("to ", "naar ") + nameOf(other));
      var st = el("span", ws_.open ? (ws_.soon ? t("closes ", "sluit ") + fmt(ws_.until) : t("open until ", "open tot ") + fmt(ws_.until)) : closedAllWeek(other) ? noteOf(other).toLowerCase() || t("closed", "gesloten") : t("closed now", "nu dicht"));
      st.className = statusClass(ws_);
      r.append(a, st); rows.append(r);
    });
    box.append(rows);
  }

  var foot = el("p"); foot.className = "small"; foot.style.marginTop = "18px";
  var gm = el("a", t("Open in Google Maps", "Open in Google Maps")); gm.href = googleMaps(b); gm.target = "_blank"; gm.rel = "noopener";
  var rep = el("a", t("Report a mistake", "Fout melden")); rep.href = t("report", "melden") + "?place=" + encodeURIComponent(b.name);
  foot.append(gm, " · ", rep);
  box.append(foot);
  d.replaceChildren(box);
}
function googleMaps(b) {
  var q = b.mapQuery || ((b.building && b.building !== b.name ? b.name + " " + b.building : b.name) + " TU Eindhoven");
  return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);
}
function sharePlace(b, btn) {
  var url = location.origin + location.pathname + "?b=" + encodeURIComponent(b.name);
  var text = t("Is " + b.name + " open right now?", "Is " + nameOf(b) + " nu open?");
  var label = btn.lastChild;
  function done(msg) { var old = label.textContent; label.textContent = msg; setTimeout(function () { label.textContent = old; }, 2500); }
  if (navigator.share) navigator.share({ title: text, text: text, url: url }).catch(function () {});
  else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { done(t("Link copied", "Link gekopieerd")); }, function () { done(url); });
  else done(url);
}

// a small notice under the answer
function setNote(id, kind, iconName, parts) {
  var box = document.getElementById(id);
  if (!box) return;
  box.replaceChildren();
  if (!parts) { box.hidden = true; return; }
  box.className = "note " + kind;
  var txt = el("div"); parts.forEach(function (p) { txt.append(p); });
  box.append(icon(iconName), txt);
  box.hidden = false;
}

// when a group of places closes, e.g. "Most buildings close at 20:00. Flux and Neuron stay open until 22:00, Luna until 02:00."
function closingText(open, now) {
  var groups = {};
  open.forEach(function (b) { var u = status(b, now).until; (groups[u] = groups[u] || []).push(nameOf(b)); });
  var keys = Object.keys(groups).map(Number).sort(function (a, b) { return a - b; });
  if (keys.length === 1) return t("Open until " + fmt(keys[0]) + ".", "Open tot " + fmt(keys[0]) + ".");
  var most = keys.reduce(function (a, k) { return groups[k].length > groups[a].length ? k : a; }, keys[0]);
  var later = keys.filter(function (k) { return k > most; });
  var text = t("Most close at " + fmt(most) + ".", "De meeste sluiten om " + fmt(most) + ".");
  if (groups[most].length * 2 <= open.length) text = "";
  var bits = later.map(function (k, i) {
    var names = joinNames(groups[k]);
    return i === 0 ? names + (groups[k].length > 1 ? t(" stay open until ", " blijven open tot ") : t(" stays open until ", " blijft open tot ")) + fmt(k)
                   : names + t(" until ", " tot ") + fmt(k);
  });
  if (!text) {
    bits = keys.map(function (k, i) { return joinNames(groups[k]) + t(" until ", " tot ") + fmt(k); });
    return t("Open: ", "Open: ") + bits.join(", ") + ".";
  }
  return text + (bits.length ? " " + bits.join(", ") + "." : "");
}

// when places open again: the earliest day, and the most common time on that day
function nextOpening(b, now) {
  for (var i = 0; i <= 14; i++) {
    var date = addDays(now.date, i), wd = (now.day + i) % 7, r = parseRange(hoursOn(b, date, wd).range);
    if (r && (i > 0 || r.open > now.minutes)) return { days: i, at: r.open, inMin: i * 1440 + r.open - now.minutes, date: date, wd: wd };
  }
  return null;
}
function whenText(n) {
  return n.days === 0 ? t("today", "vandaag") : n.days === 1 ? t("tomorrow", "morgen") : n.days < 7 ? t("on ", "op ") + DAYS[n.wd] : t("on ", "op ") + prettyDate(n.date);
}
function inText(min) {
  if (min < 60) return t("in " + min + " min", "over " + min + " min");
  var h = Math.round(min / 60);
  if (h < 48) return t("in " + h + (h === 1 ? " hour" : " hours"), "over " + h + " uur");
  return t("in " + Math.round(h / 24) + " days", "over " + Math.round(h / 24) + " dagen");
}
function openingText(list, now, whatEn, whatNl) {
  var ns = list.map(function (b) { return nextOpening(b, now); }).filter(Boolean);
  if (!ns.length) return "";
  var first = Math.min.apply(null, ns.map(function (n) { return n.days; }));
  var day = ns.filter(function (n) { return n.days === first; }), count = {};
  day.forEach(function (n) { count[n.at] = (count[n.at] || 0) + 1; });
  var at = Number(Object.keys(count).sort(function (a, b) { return count[b] - count[a] || a - b; })[0]);
  var n = day.filter(function (x) { return x.at === at; })[0];
  return t((day.length > 1 ? "Most " + whatEn + " open again " : "Opens again ") + whenText(n) + " at " + fmt(at) + ", " + inText(n.inMin) + ".",
           (day.length > 1 ? "De meeste " + whatNl + " gaan weer open " : "Gaat weer open ") + whenText(n) + " om " + fmt(at) + ", " + inText(n.inMin) + ".");
}

function liveLine(id, now) {
  var box = document.getElementById(id);
  if (!box) return;
  box.replaceChildren();
  var dot = el("span"); dot.className = "dot " + (document.documentElement.getAttribute("data-answer") || "");
  box.append(dot, t("Live · ", "Live · ") + DAYS[now.day].charAt(0).toUpperCase() + DAYS[now.day].slice(1) + " " + now.time);
  var c = window.HOURS_CHECKED;
  if (/^\d{4}-\d{2}-\d{2}$/.test(c || "")) {
    var d = new Date(c + "T12:00:00Z"), age = daysBetween(c, now.date);
    var sp = el("span", age > 14 ? t("hours checked " + Math.floor(age / 7) + " weeks ago", "tijden " + Math.floor(age / 7) + " weken geleden gecontroleerd")
                                 : t("hours checked ", "tijden gecontroleerd op ") + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()].slice(0, 3) + (c.slice(0, 4) !== now.date.slice(0, 4) ? " " + c.slice(0, 4) : ""));
    if (age > 14) sp.className = "old";
    sp.title = t("Last checked against the official TU/e pages", "Laatst vergeleken met de officiële TU/e-pagina's");
    box.append(" · ", sp);
  }
}

// favourites (only stored in the browser)
var FAV_KEY = "istueopen-favourites";
function favs() {
  try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch (e) { return []; }
}
function isFav(name) { return favs().indexOf(name) !== -1; }
function toggleFav(name, btn) {
  // keep the clicked star where it was, so the page doesn't jump when the pinned tiles change
  var box = btn && btn.closest("[id]"), boxId = box ? box.id : null, before = btn ? btn.getBoundingClientRect().top : null;
  var f = favs(), i = f.indexOf(name);
  if (i === -1) f.push(name); else f.splice(i, 1);
  try { localStorage.setItem(FAV_KEY, JSON.stringify(f)); } catch (e) {}
  if (window.rerender) window.rerender();
  if (!btn) return;
  var same = [].slice.call(document.querySelectorAll("button.star")).filter(function (s) {
    var c = s.closest("[id]"); return s.getAttribute("data-star") === name && c && c.id === boxId;
  })[0];
  if (!same) return;
  var html = document.documentElement, old = html.style.scrollBehavior;
  html.style.scrollBehavior = "auto";
  window.scrollBy(0, same.getBoundingClientRect().top - before);
  html.style.scrollBehavior = old;
  try { same.focus({ preventScroll: true }); } catch (e) { same.focus(); }
}
function starButton(b) {
  var on = isFav(b.name), btn = el("button");
  btn.type = "button"; btn.className = "star";
  btn.title = on ? t("Unpin", "Losmaken") : t("Pin to the top", "Bovenaan vastzetten");
  btn.setAttribute("aria-label", btn.title + ": " + nameOf(b));
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  btn.setAttribute("data-star", b.name);
  var svg = icon("star"); if (on) svg.setAttribute("fill", "currentColor");
  btn.append(svg);
  btn.addEventListener("click", function () { toggleFav(b.name, btn); });
  return btn;
}

// links like ?b=Flux
function linkedName() {
  var wanted;
  try { wanted = new URLSearchParams(location.search).get("b"); } catch (e) { return null; }
  if (!wanted) return null;
  var all = [].concat(window.BUILDINGS || [], window.SERVICES || [], window.FOOD || []);
  for (var i = 0; i < all.length; i++) if (all[i].name.toLowerCase() === wanted.toLowerCase()) return all[i].name;
  return null;
}

function keepFresh(draw) {
  function render() {
    draw();
    var d = document.getElementById("sheet");
    if (d && d.open && openSheet.current) fillSheet(d, openSheet.current);
  }
  window.rerender = render;
  render();
  setInterval(render, 30000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) render(); });
}

// filter buttons: [["all", "All"], ...]
function chipGroup(boxId, opts, state, key) {
  var box = document.getElementById(boxId);
  if (!box || box.children.length) { if (box) [].forEach.call(box.children, function (b, i) { b.setAttribute("aria-pressed", state[key] === opts[i][0] ? "true" : "false"); }); return; }
  opts.forEach(function (o) {
    var b = el("button", o[1]); b.type = "button"; b.className = "chip";
    b.setAttribute("aria-pressed", state[key] === o[0] ? "true" : "false");
    b.addEventListener("click", function () { state[key] = o[0]; window.rerender(); });
    box.append(b);
  });
}
function matches(b, q) {
  if (!q) return true;
  q = q.toLowerCase();
  return [b.name, nameOf(b), b.building, buildingOf(b), b.note, b.noteNl].some(function (x) { return x && x.toLowerCase().indexOf(q) !== -1; });
}

// match a name from openstreetmap to one of our places ("De Zwarte Doos" -> "Zwarte Doos")
function placeForOsm(osmName, places) {
  function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
  var n = norm(osmName), i;
  for (i = 0; i < places.length; i++) if (n === norm(places[i].osm || places[i].name) || n === norm(places[i].name)) return places[i];
  for (i = 0; i < places.length; i++) {
    var q = norm(places[i].osm || places[i].name);
    if (q.length >= 4 && n.indexOf(q) !== -1) return places[i];
  }
  return null;
}

// walkways between buildings, from data/walkways.json (openstreetmap). no official hours:
// a walkway counts as open when both buildings are open
window.WALKWAY_LIST = [];
function makeWalkway(a, b, line) {
  if (nameOf(b) < nameOf(a)) { var x = a; a = b; b = x; }
  var w = { name: a.name + " ↔ " + b.name, nameNl: nameOf(a) + " ↔ " + nameOf(b), walkway: true, parts: [a, b], line: line,
            href: t("map", "kaart") + "?from=" + encodeURIComponent(a.name) + "&to=" + encodeURIComponent(b.name),
            weekdays: joinRange(a.weekdays, b.weekdays), weekend: joinRange(a.weekend, b.weekend) };
  function day(p, k) { return p[k] !== undefined ? p[k] : p.weekend; }
  if ([a, b].some(function (p) { return p.saturday !== undefined || p.sunday !== undefined; })) {
    w.saturday = joinRange(day(a, "saturday"), day(b, "saturday"));
    w.sunday = joinRange(day(a, "sunday"), day(b, "sunday"));
  }
  var shut = [a, b].filter(function (p) { return !p.weekdays && !p.weekend && p.saturday === undefined && p.sunday === undefined; })[0];
  if (shut) { w.note = shut.name + ": " + (shut.note || "closed"); w.noteNl = nameOf(shut) + ": " + (shut.noteNl || "gesloten"); }
  return w;
}
function loadWalkways(done) {
  var me = document.querySelector('script[src$="js/open.js"]');
  if (!window.fetch || !me) return;
  fetch(new URL("../data/walkways.json", me.src).href)
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (list) {
      var places = window.BUILDINGS || [], seen = {};
      window.WALKWAY_LIST = [];
      list.forEach(function (x) {
        var a = placeForOsm(x.a, places), b = placeForOsm(x.b, places);
        if (!a || !b || a === b) return;
        var w = makeWalkway(a, b, x.line);
        if (seen[w.name]) return;
        seen[w.name] = true;
        window.WALKWAY_LIST.push(w);
      });
      window.WALKWAY_LIST.sort(function (p, q) { return nameOf(p) < nameOf(q) ? -1 : 1; });
      if (done) done();
    })
    .catch(function () {});
}

// dutch public holidays
function easterSunday(year) {
  var a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  var i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  var month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return year + "-" + (month < 10 ? "0" : "") + month + "-" + (day < 10 ? "0" : "") + day;
}
function holidayOn(dateStr) {
  var year = Number(dateStr.slice(0, 4)), md = dateStr.slice(5), easter = easterSunday(year);
  // king's day moves to the 26th if the 27th is a sunday
  var kings = new Date(year + "-04-27T12:00:00Z").getUTCDay() === 0 ? "04-26" : "04-27";
  var list = {};
  list[year + "-01-01"] = ["New Year's Day", "nieuwjaarsdag"];
  list[addDays(easter, -2)] = ["Good Friday", "Goede Vrijdag"];
  list[easter] = ["Easter Sunday", "eerste paasdag"];
  list[addDays(easter, 1)] = ["Easter Monday", "tweede paasdag"];
  list[year + "-" + kings] = ["King's Day", "Koningsdag"];
  list[year + "-05-05"] = ["Liberation Day", "Bevrijdingsdag"];
  list[addDays(easter, 39)] = ["Ascension Day", "Hemelvaartsdag"];
  list[addDays(easter, 49)] = ["Whit Sunday", "eerste pinksterdag"];
  list[addDays(easter, 50)] = ["Whit Monday", "tweede pinksterdag"];
  list[year + "-12-25"] = ["Christmas Day", "eerste kerstdag"];
  list[year + "-12-26"] = ["Boxing Day", "tweede kerstdag"];
  if (list[dateStr]) return list[dateStr][NL ? 1 : 0];
  var extra = window.WARNING_DAYS && (window.WARNING_DAYS[dateStr] || window.WARNING_DAYS[md]);
  return extra ? ((NL && extra.nameNl) || extra.name) : null;
}
function holidayWarning(now) {
  if (window.SPECIAL_DAYS && window.SPECIAL_DAYS[now.date]) return null;
  return holidayOn(now.date);
}


// special days today and coming up, as a notice under the answer
function renderBanner(id, now) {
  var days = window.SPECIAL_DAYS || {};
  var today = days[now.date], holiday = holidayWarning(now);
  var upcoming = [], run = null;
  for (var i = 1; i <= 15; i++) {
    var d = addDays(now.date, i), label = i > 14 ? null : days[d] ? labelOf(days[d]) : holidayOn(d);
    if (run && label === run.label) { run.end = d; continue; }
    if (run) upcoming.push(run);
    run = label ? { label: label, start: d, end: d } : null;
  }
  // a run that just carries on from today is said on today's line instead
  var until = "";
  if (today && upcoming.length && upcoming[0].label === labelOf(today) && upcoming[0].start === addDays(now.date, 1)) {
    until = t(" (until " + shortDay(upcoming[0].end) + ")", " (tot en met " + shortDay(upcoming[0].end) + ")");
    upcoming.shift();
  }
  upcoming = upcoming.map(function (r) { return (r.end === r.start ? shortDay(r.start) : shortDay(r.start) + " – " + shortDay(r.end)) + ": " + r.label; });
  if (!today && !holiday && upcoming.length === 0) return setNote(id, "", "", null);
  var parts = [];
  if (today) parts.push(el("b", t("Special hours today: ", "Aangepaste tijden vandaag: ") + labelOf(today) + until + "."),
    t(" The times on this page already take this into account.", " De tijden op deze pagina houden hier al rekening mee."));
  else if (holiday) parts.push(el("b", t("Hours may be different today because it's " + holiday + ".", "Vandaag kunnen de tijden anders zijn, want het is " + holiday + ".")),
    t(" The times on this page are the normal hours, so check the official page to be sure.", " Op deze pagina staan de normale tijden, dus check voor de zekerheid de officiële pagina."));
  if (upcoming.length) {
    if (parts.length) parts.push(el("br"));
    var more = el("a", t("Plan ahead", "Vooruit plannen")); more.href = t("more", "meer");
    parts.push(el("b", t("Coming up: ", "Binnenkort: ")), upcoming.slice(0, 2).join(" · ") + (upcoming.length > 2 ? t(" · and more", " · en meer") : "") + ". ", more);
  }
  setNote(id, "warn", "calendar", parts);
}


// where to go when a place closes
function nextPlace(b, items, now) {
  var s = status(b, now);
  if (!s.open) return null;
  var hasStudy = items.some(function (x) { return x.study; });
  var pool = items.filter(function (x) { return x !== b && (!hasStudy || x.study); });
  var best = null, bestUntil = s.until;
  pool.forEach(function (x) {
    var sx = status(x, now);
    if (sx.open && sx.until > bestUntil) { best = x; bestUntil = sx.until; }
  });
  return best ? { place: best, until: bestUntil } : null;
}
function nextText(b, items, now) {
  var s = status(b, now);
  if (!s.open || s.until - now.minutes > 60) return "";
  var n = nextPlace(b, items, now);
  if (n) return t(" → then: ", " → daarna: ") + nameOf(n.place) + t(" (until ", " (tot ") + fmt(n.until) + ")";
  return "";
}

// exam periods
function daysBetween(a, b) { return Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 86400000); }
function renderExam(id, now) {
  var periods = window.EXAM_PERIODS || [];
  for (var i = 0; i < periods.length; i++) {
    var p = periods[i], untilStart = daysBetween(now.date, p.start), untilEnd = daysBetween(now.date, p.end);
    if (untilStart <= 0 && untilEnd >= 0)
      return setNote(id, "info", "info", [el("b", t("It's exam period", "Het is tentamenperiode")),
        t(" (until " + prettyDate(p.end) + "). Flux and Neuron are usually also open at weekends, 10:00–21:00.",
          " (t/m " + prettyDate(p.end) + "). Flux en Neuron zijn dan meestal ook in het weekend open, van 10:00 tot 21:00.")]);
    if (untilStart > 0 && untilStart <= 21)
      return setNote(id, "info", "info", [el("b", t("Exams start in " + untilStart + (untilStart === 1 ? " day" : " days"),
                                                     "De tentamens beginnen over " + untilStart + (untilStart === 1 ? " dag" : " dagen"))),
        " (" + prettyDate(p.start) + " – " + prettyDate(p.end) + ")."]);
  }
  setNote(id, "", "", null);
}

// rain forecast from open-meteo, refreshed every 15 min
var weatherCache = null, weatherFetched = 0;
function renderWeather(id, now) {
  var box = document.getElementById(id);
  if (!window.fetch || !window.CAMPUS) return;
  if (weatherCache) drawWeather(box, weatherCache, now);
  if (Date.now() - weatherFetched < 15 * 60000) return;
  weatherFetched = Date.now();
  var url = "https://api.open-meteo.com/v1/forecast?latitude=" + window.CAMPUS.lat + "&longitude=" + window.CAMPUS.lon +
            "&hourly=precipitation,precipitation_probability&timezone=Europe%2FAmsterdam&forecast_days=2";
  fetch(url).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) { if (data && data.hourly) { weatherCache = data.hourly; drawWeather(box, weatherCache, amsterdamNow()); } })
    .catch(function () {});
}
function drawWeather(box, hourly, now) {
  var hour = now.date + "T" + now.time.slice(0, 2) + ":00";
  var i0 = hourly.time.indexOf(hour);
  if (i0 === -1) { box.hidden = true; return; }
  // open-meteo values are for the hour before the timestamp, so hour k is stored at k + 1
  function wet(k) {
    var mm = hourly.precipitation[k + 1], chance = hourly.precipitation_probability[k + 1];
    return mm >= 0.2 || (chance >= 70 && mm > 0);
  }
  function at(k) { return hourly.time[k].slice(11, 16); }
  var last = hourly.time.length - 2, msg;
  if (i0 > last) { box.hidden = true; return; }
  if (wet(i0)) {
    var dry = -1;
    for (var i = i0 + 1; i <= i0 + 6 && i <= last; i++) if (!wet(i)) { dry = i; break; }
    msg = dry !== -1 ? t("It's raining on campus, probably dry again around " + at(dry) + ".", "Het regent op de campus, rond " + at(dry) + " is het waarschijnlijk weer droog.")
                     : t("Rain on campus for the next few hours, so bring a raincoat.", "De komende uren regen op de campus, dus neem een regenjas mee.");
  } else {
    var rain = -1;
    for (var j = i0 + 1; j <= i0 + 3 && j <= last; j++) if (wet(j)) { rain = j; break; }
    msg = rain !== -1 ? t("Rain expected around " + at(rain) + ", so try to cycle before then.", "Rond " + at(rain) + " wordt regen verwacht, dus fiets als het kan voor die tijd.")
                      : t("Dry on campus for the next 3 hours.", "De komende 3 uur blijft het droog op de campus.");
  }
  var a = el("a", "Open-Meteo.com"); a.href = "https://open-meteo.com/"; a.target = "_blank"; a.rel = "noopener";
  var small = el("small"); small.append(" (" + t("weather data: ", "weerdata: "), a, ")");
  setNote(box.id, "info", "rain", [msg, small]);
}
