// plan ahead: what's different on the next days, coming up, and a calendar file
(function () {
  var state = { pick: 0 };

  // a short summary of one day for the buildings
  function daySummary(date) {
    var day = new Date(date + "T12:00:00Z").getUTCDay();
    var withHours = window.BUILDINGS.filter(function (b) { return b.weekdays || b.weekend; });
    var sp = (window.SPECIAL_DAYS || {})[date], label = sp ? labelOf(sp) : holidayOn(date);
    var groups = {}, openCount = 0;
    withHours.forEach(function (b) {
      var r = hoursOn(b, date, day).range;
      if (!r || r === "?") return;
      openCount++;
      (groups[r] = groups[r] || []).push(nameOf(b));
    });
    var keys = Object.keys(groups).sort(function (a, b) { return groups[b].length - groups[a].length; });
    var head, body = "";
    if (!openCount) {
      head = t("Campus closed", "Campus dicht");
      var other = window.SERVICES.concat(window.FOOD).filter(function (b) { var r = hoursOn(b, date, day).range; return r && r !== "?"; });
      body = other.length ? t("Still open: ", "Wel open: ") + other.map(function (b) { return nameOf(b) + " " + dash(hoursOn(b, date, day).range); }).join(", ") + "."
                          : t("All buildings are closed.", "Alle gebouwen zijn dicht.");
    } else if (groups[keys[0]].length * 2 > openCount) {
      head = (keys.length === 1 ? t("Open ", "Open ") : t("Most buildings ", "De meeste gebouwen ")) + dash(keys[0]);
      body = keys.slice(1).map(function (k) { return joinNames(groups[k]) + " " + dash(k); }).join(", ");
      body = body ? body + "." : "";
    } else {
      head = openCount === 1 ? t("Only 1 building is open", "Maar 1 gebouw is open") : t("Only " + openCount + " buildings are open", "Maar " + openCount + " gebouwen zijn open");
      body = keys.map(function (k) { return joinNames(groups[k]) + " " + dash(k); }).join(", ") + ".";
    }
    if (label && !sp) body = (body ? body + " " : "") + t("These are the normal hours; they may be different because it's " + label + ".",
                                                          "Dit zijn de normale tijden; die kunnen anders zijn, want het is " + label + ".");
    var dot = !openCount ? "shut" : (label || groups[keys[0]].length * 2 <= openCount) ? "warn" : "";
    return { label: label, head: head, body: body, dot: dot, open: openCount };
  }

  // what is different from a normal day, e.g. "Buildings 07:30–18:00. Student Sports Centre closed"
  function normalRange(b, day) {
    return (day === 6 && b.saturday !== undefined) ? b.saturday : (day === 0 && b.sunday !== undefined) ? b.sunday
         : (day === 0 || day === 6) ? b.weekend : b.weekdays;
  }
  function changes(date, s) {
    var day = new Date(date + "T12:00:00Z").getUTCDay();
    var withHours = window.BUILDINGS.filter(function (b) { return b.weekdays || b.weekend; });
    var changedB = withHours.filter(function (b) { return hoursOn(b, date, day).range !== normalRange(b, day); });
    var parts = [];
    if (changedB.length * 2 >= withHours.length) parts.push(s.head + (s.body && !s.open ? ". " + s.body.replace(/\.$/, "") : ""));
    else changedB.forEach(function (b) { parts.push(nameOf(b) + " " + dash(hoursOn(b, date, day).range).toLowerCase()); });
    if (changedB.length * 2 < withHours.length || s.open) window.SERVICES.concat(window.FOOD).forEach(function (b) {
      var r = hoursOn(b, date, day).range;
      if (r !== normalRange(b, day) && r !== "?") parts.push(nameOf(b) + " " + (r ? dash(r) : t("closed", "dicht")));
    });
    return parts.length ? parts.join(", ") + "." : t("Hours may be different.", "De tijden kunnen anders zijn.");
  }

  // special days, holidays and exams in the coming months, as runs of days
  function comingUp(now) {
    var out = [], run = null, days = window.SPECIAL_DAYS || {};
    for (var i = 0; i <= 200; i++) {
      var d = addDays(now.date, i), sp = days[d], label = sp ? labelOf(sp) : holidayOn(d);
      if (run && label === run.label && daysBetween(run.end, d) === 1) { run.end = d; continue; }
      if (run) out.push(run);
      run = label ? { label: label, start: d, end: d, special: !!sp } : null;
    }
    if (run) out.push(run);
    out.forEach(function (r) {
      var s = daySummary(r.start);
      r.kind = s.open ? "" : "shut";
      r.text = r.special ? changes(r.start, s) : t("Hours may be different.", "De tijden kunnen anders zijn.");
    });
    (window.EXAM_PERIODS || []).forEach(function (p) {
      if (daysBetween(now.date, p.end) < 0 || daysBetween(now.date, p.start) > 200) return;
      out.push({ label: t("Exam period", "Tentamenperiode"), start: p.start, end: p.end, kind: "exam",
                 text: t("Flux and Neuron are usually also open at weekends, 10:00–21:00.", "Flux en Neuron zijn meestal ook in het weekend open, van 10:00 tot 21:00.") });
    });
    return out.sort(function (a, b) { return a.start < b.start ? -1 : 1; });
  }
  function shortDate(d) { var x = new Date(d + "T12:00:00Z"); return x.getUTCDate() + " " + MONTHS[x.getUTCMonth()].slice(0, 3); }
  function rangeText(r) { return r.start === r.end ? shortDate(r.start) : shortDate(r.start) + " – " + shortDate(r.end); }

  function render() {
    var now = amsterdamNow();
    var strip = document.getElementById("days");
    if (!strip.children.length) for (var i = 0; i < 7; i++) (function (i) {
      var b = el("button"); b.type = "button";
      b.addEventListener("click", function () { state.pick = i; window.rerender(); });
      strip.append(b);
    })(i);
    [].forEach.call(strip.children, function (b, i) {
      var date = addDays(now.date, i), day = (now.day + i) % 7, s = daySummary(date);
      var dot = el("i"); if (s.dot) dot.className = s.dot;
      b.replaceChildren(el("span", i === 0 ? t("Today", "Vand.") : DAYS[day].slice(0, 2)), el("b", String(Number(date.slice(8)))), dot);
      b.setAttribute("aria-pressed", i === state.pick ? "true" : "false");
      b.setAttribute("aria-label", prettyDate(date) + (s.label ? ", " + s.label : ""));
    });
    var date = addDays(now.date, state.pick), s = daySummary(date);
    var card = document.getElementById("day");
    card.replaceChildren(el("small", (state.pick === 0 ? t("Today, ", "Vandaag, ") : "") + prettyDate(date) + (s.label ? " · " + s.label : "")), el("h3", s.head));
    if (s.body) card.append(el("p", s.body));

    var list = comingUp(now), ul = document.getElementById("coming");
    ul.replaceChildren();
    list.slice(0, 8).forEach(function (r) {
      var li = el("li"), w = el("span", rangeText(r)); w.className = "when " + (r.kind || "");
      var txt = el("span"); txt.append(el("b", r.label.charAt(0).toUpperCase() + r.label.slice(1)), " · " + r.text);
      li.append(w, txt); ul.append(li);
    });
    document.getElementById("coming-wrap").hidden = !list.length;
    window.COMING = list;
  }

  // a calendar file with the coming days, made in the browser
  function ics() {
    function d(x) { return x.replace(/-/g, ""); }
    function esc(x) { return String(x).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n"); }
    var stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//istueopen.nl//plan ahead//EN", "CALSCALE:GREGORIAN",
                 "X-WR-CALNAME:" + t("TU/e special days", "Bijzondere dagen TU/e")];
    (window.COMING || []).forEach(function (r, i) {
      lines.push("BEGIN:VEVENT", "UID:" + d(r.start) + "-" + i + "@istueopen.nl", "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + d(r.start), "DTEND;VALUE=DATE:" + d(addDays(r.end, 1)),
        "SUMMARY:" + esc("TU/e: " + r.label.charAt(0).toUpperCase() + r.label.slice(1)), "DESCRIPTION:" + esc(r.text + " " + t("Check the latest hours on", "Kijk voor de actuele tijden op") + " https://istueopen.nl"),
        "TRANSP:TRANSPARENT", "END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    var blob = new Blob([lines.join("\r\n") + "\r\n"], { type: "text/calendar" });
    var a = el("a"); a.href = URL.createObjectURL(blob); a.download = "tue-special-days.ics";
    document.body.append(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }
  document.getElementById("ics").addEventListener("click", ics);

  // theme: automatic, light or dark
  var seg = document.getElementById("theme-seg");
  function current() { try { return localStorage.getItem("istueopen-theme") || "auto"; } catch (e) { return "auto"; } }
  function mark() { [].forEach.call(seg.children, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-v") === current() ? "true" : "false"); }); }
  [].forEach.call(seg.children, function (b) {
    b.addEventListener("click", function () {
      var v = b.getAttribute("data-v");
      try { if (v === "auto") localStorage.removeItem("istueopen-theme"); else localStorage.setItem("istueopen-theme", v); } catch (e) {}
      if (v === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", v);
      mark();
      document.dispatchEvent(new Event("themechange"));
    });
  });
  mark();
  document.addEventListener("themechange", mark);

  document.getElementById("checked").textContent = checkedText();
  keepFresh(render);
})();
