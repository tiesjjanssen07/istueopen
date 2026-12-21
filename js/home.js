// the home page: is the campus open, your pins, study planner, all buildings
(function () {
  var state = { filter: "all", q: "", hours: 2 };
  var input = document.getElementById("q");
  if (input) input.addEventListener("input", function () { state.q = input.value.trim(); window.rerender(); });

  function render() {
    var now = amsterdamNow();
    var withHours = window.BUILDINGS.filter(function (b) { return b.weekdays || b.weekend; });
    var open = withHours.filter(function (b) { return status(b, now).open; });
    var kind, title, sub;
    if (open.length === 0) {
      kind = "no"; title = t("No, the campus is closed", "Nee, de campus is dicht");
      sub = openingText(withHours, now, "buildings", "gebouwen");
    } else if (open.length >= withHours.length - 1) {
      kind = "yes"; title = t("Yes, the campus is open", "Ja, de campus is open");
      sub = closingText(open, now).replace(t("Most close", "De meeste sluiten"), t("Most buildings close", "De meeste gebouwen sluiten"));
    } else {
      kind = "warn"; title = t("Partly, some buildings are open", "Deels, een paar gebouwen zijn open");
      sub = closingText(open, now);
    }
    var hol = holidayWarning(now);
    if (hol) {
      kind = "warn"; title = t("Not sure, it's " + hol, "Niet zeker, het is " + hol);
      sub = t("Hours may be different today. The times below are the normal hours.", "Vandaag kunnen de tijden anders zijn. Hieronder staan de normale tijden.");
    }
    setAnswer(kind);
    document.getElementById("answer").textContent = title;
    document.getElementById("summary").textContent = sub;
    liveLine("live", now);

    // counters
    var food = window.FOOD.filter(function (f) { return !f.unknown; });
    var foodOpen = food.filter(function (f) { return status(f, now).open; }).length;
    var ws = window.WALKWAY_LIST || [], wOpen = ws.filter(function (w) { return status(w, now).open; }).length;
    function stat(id, n, of) { var b = document.querySelector("#" + id + " b"); b.replaceChildren(String(n), el("span", "/" + of)); }
    stat("s-build", open.length, withHours.length);
    stat("s-food", foodOpen, food.length);
    document.getElementById("s-walk").hidden = !ws.length;
    if (ws.length) stat("s-walk", wOpen, ws.length);

    renderBanner("banner", now);
    renderExam("exam", now);
    renderWeather("weather", now);
    renderPins("pins", window.BUILDINGS.concat(window.SERVICES), now);

    // still open tonight, and what opens first, when the campus isn't (fully) open
    var tonight = document.getElementById("tonight");
    var late = window.BUILDINGS.concat(window.SERVICES, window.FOOD).filter(function (b) { return status(b, now).open; });
    tonight.hidden = kind === "yes" || !late.length || open.length > 6;
    var evening = now.minutes >= 17 * 60 || now.minutes < 6 * 60;
    tonight.querySelector("h2").textContent = evening ? t("Still open tonight", "Vanavond nog open") : t("Open right now", "Nu open");
    var tl = document.getElementById("tonight-list"); tl.replaceChildren();
    late.sort(function (a, b) { return status(b, now).until - status(a, now).until; })
      .forEach(function (b) { tl.append(itemCard(b, now, { right: true, meta: false, withBuilding: true })); });
    var first = document.getElementById("first");
    var soon = withHours.map(function (b) { return { b: b, n: status(b, now).open ? null : nextOpening(b, now) }; })
      .filter(function (x) { return x.n; }).sort(function (a, b) { return a.n.inMin - b.n.inMin; });
    first.hidden = kind !== "no" || !soon.length;
    if (soon.length) {
      document.getElementById("first-title").textContent = soon[0].n.days === 1 ? t("First to open tomorrow", "Morgen als eerste open")
        : soon[0].n.days === 0 ? t("First to open", "Als eerste open") : t("First to open, ", "Als eerste open, ") + whenText(soon[0].n);
      var fl = document.getElementById("first-list"); fl.replaceChildren();
      soon.filter(function (x) { return x.n.days === soon[0].n.days; }).slice(0, 8).forEach(function (x) {
        var li = el("li"); li.append(nameOf(x.b) + " ", el("span", fmt(x.n.at))); fl.append(li);
      });
    }

    renderStudy(now);

    // all buildings, with search and filters
    chipGroup("chips", [["all", t("All", "Alles")], ["open", t("Open now", "Nu open")], ["study", t("Study spots", "Studeerplekken")], ["late", t("Open late", "Laat open")]], state, "filter");
    function keep(b) {
      var s = status(b, now);
      if (!matches(b, state.q)) return false;
      if (state.filter === "open") return s.open;
      if (state.filter === "study") return !!b.study;
      if (state.filter === "late") return s.open && s.until >= 21 * 60;
      return true;
    }
    fill("buildings", window.BUILDINGS.filter(keep), now, false);
    var sv = window.SERVICES.filter(keep);
    document.getElementById("services-wrap").hidden = !sv.length;
    fill("services", sv, now, true);
    var none = document.getElementById("none");
    none.hidden = !!(window.BUILDINGS.filter(keep).length + sv.length);
  }

  function fill(id, items, now, withBuilding) {
    var ul = document.getElementById(id); ul.replaceChildren();
    items.forEach(function (b) { ul.append(itemCard(b, now, { bar: true, withBuilding: withBuilding })); });
  }

  // where can I study: which study spots stay open long enough
  function renderStudy(now) {
    var seg = document.getElementById("hours");
    if (!seg.children.length) [1, 2, 3, 4].forEach(function (h) {
      var b = el("button", h === 4 ? t("4h+", "4u+") : h + t("h", "u")); b.type = "button";
      b.setAttribute("aria-label", h === 4 ? t("4 hours or more", "4 uur of langer") : h + t(h === 1 ? " hour" : " hours", " uur"));
      b.addEventListener("click", function () { state.hours = h; window.rerender(); });
      seg.append(b);
    });
    [].forEach.call(seg.children, function (b, i) { b.setAttribute("aria-pressed", i + 1 === state.hours ? "true" : "false"); });
    var spots = window.BUILDINGS.concat(window.SERVICES).filter(function (b) { return b.study; });
    var need = state.hours * 60;
    var good = spots.filter(function (b) { var s = status(b, now); return s.open && s.until - now.minutes >= need; })
      .sort(function (a, b) { return status(b, now).until - status(a, now).until; });
    var short = spots.filter(function (b) { return good.indexOf(b) === -1; });
    var head = document.getElementById("study-count");
    head.textContent = good.length ? (good.length === 1 ? t("1 place stays open long enough", "1 plek blijft lang genoeg open")
                                                        : t(good.length + " places stay open long enough", good.length + " plekken blijven lang genoeg open"))
                                   : t("No study spot stays open that long right now.", "Geen studeerplek blijft nu zo lang open.");
    head.className = "group" + (good.length ? " open" : "");
    var ul = document.getElementById("study"); ul.replaceChildren();
    good.forEach(function (b) { ul.append(itemCard(b, now, { right: true, meta: false })); });
    var sh = document.getElementById("study-short");
    sh.textContent = short.length ? t("Not long enough: ", "Niet lang genoeg: ") + short.map(function (b) {
      var s = status(b, now); return nameOf(b) + " (" + (s.open ? t("until ", "tot ") + fmt(s.until) : shortStatus(s).toLowerCase()) + ")";
    }).join(" · ") : "";
  }

  document.getElementById("checked").textContent = checkedText();
  keepFresh(render);
  loadWalkways(function () { window.rerender(); });
})();
