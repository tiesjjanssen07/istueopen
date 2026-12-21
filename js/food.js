// the food page: what's open now, later today and closed
(function () {
  var state = { filter: "all" };

  function render() {
    var now = amsterdamNow();
    var known = window.FOOD.filter(function (f) { return !f.unknown; });
    var open = known.filter(function (f) { return status(f, now).open; });
    var kind, title, sub;
    if (open.length) {
      kind = "yes";
      title = t("Hungry? " + open.length + (open.length === 1 ? " place is open" : " places are open"),
                "Honger? Er " + (open.length === 1 ? "is 1 plek" : "zijn " + open.length + " plekken") + " open");
      sub = open.length > 4 ? busyText(open, now) : closingText(open, now);
    } else {
      kind = "no";
      title = t("Nothing is open right now", "Er is nu niets open");
      sub = openingText(known, now, "places", "plekken");
    }
    // with many places open, a full list is too long: say when most close and which stay open late
    function busyText(list, now) {
      var u = list.map(function (b) { return { b: b, until: status(b, now).until }; }).sort(function (a, b) { return a.until - b.until; });
      var mid = u[Math.floor((u.length - 1) / 2)].until;
      var late = u.filter(function (x) { return x.until >= 18 * 60 && x.until > mid; });
      var text = t("Most places close by " + fmt(mid) + ".", "De meeste plekken sluiten uiterlijk om " + fmt(mid) + ".");
      if (late.length) text += " " + t("Later: ", "Langer open: ") + late.reverse().map(function (x) { return nameOf(x.b) + t(" until ", " tot ") + fmt(x.until); }).join(", ") + ".";
      return text;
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
    renderBanner("banner", now);
    renderPins("pins", window.FOOD, now);

    chipGroup("chips", [["all", t("All", "Alles")], ["open", t("Open now", "Nu open")], ["cup", t("Coffee & drinks", "Koffie & drinken")],
                        ["meal", t("Meals", "Maaltijden")], ["evening", t("Evening", "Avond")]], state, "filter");
    var d = dayOf(now);
    function keep(f) {
      if (state.filter === "open") return status(f, now).open;
      if (state.filter === "cup" || state.filter === "meal") return foodType(f) === state.filter;
      if (state.filter === "evening") { var r = parseRange(hoursOn(f, d.date, d.day).range); return !!r && r.close > 18 * 60; }
      return true;
    }
    var list = window.FOOD.filter(keep);
    var groups = { open: [], later: [], closed: [] };
    list.forEach(function (f) {
      var s = status(f, now);
      if (s.open) groups.open.push(f);
      else if (!s.unknown && /^(❌ Closed, opens today|❌ Gesloten, opent vandaag)/.test(s.text)) groups.later.push(f);
      else groups.closed.push(f);
    });
    groups.open.sort(function (a, b) { return status(b, now).until - status(a, now).until; });
    ["open", "later", "closed"].forEach(function (g) {
      document.getElementById("g-" + g).hidden = !groups[g].length;
      var ul = document.getElementById(g); ul.replaceChildren();
      groups[g].forEach(function (f) { ul.append(itemCard(f, now, { right: true, icon: foodType(f), withBuilding: true })); });
    });
    document.getElementById("none").hidden = !!list.length;
  }

  document.getElementById("checked").textContent = checkedText();
  keepFresh(render);
})();
