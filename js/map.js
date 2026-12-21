// campus map: openstreetmap tiles (leaflet), building outlines from data/buildings.json (made by a github action,
// overpass as a fallback), walking routes from routing.openstreetmap.de
(function () {
  var me = document.currentScript && document.currentScript.src;
  var mapEl = document.getElementById("map"), routeBox = document.getElementById("routebox"), missingEl = document.getElementById("missing");
  if (!mapEl) return;
  if (!window.L) {
    mapEl.replaceChildren(el("p", t("The map couldn't load. Check your internet connection and try again.",
                                    "De kaart kon niet laden. Check je internetverbinding en probeer het opnieuw.")));
    mapEl.className = "failed";
    return;
  }

  var BBOX = "51.4425,5.4790,51.4545,5.5010"; // south,west,north,east around the campus
  var MAIN = [[51.4457, 5.4837], [51.4495, 5.4964]]; // the main part of the campus, for the first view
  var CACHE_KEY = "istueopen-osm-v1", WEEK = 7 * 24 * 3600 * 1000;
  var COLORS = { open: "#16a34a", soon: "#f59e0b", closed: "#94a3b8", unknown: "#94a3b8" };

  var map = L.map(mapEl, { zoomControl: true, scrollWheelZoom: false }).setView([51.4482, 5.4900], 16);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);

  // places we can show: all buildings, plus services that say which building they are (osm)
  var places = (window.BUILDINGS || []).concat((window.SERVICES || []).filter(function (s) { return s.osm; }));
  function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function matchPlace(osmName) {
    var n = norm(osmName);
    for (var i = 0; i < places.length; i++) {
      var p = places[i];
      if (n === norm(p.osm || p.name) || n === norm(p.name)) return p;
    }
    for (var j = 0; j < places.length; j++) {
      var q = norm(places[j].osm || places[j].name);
      if (q.length >= 4 && n.indexOf(q) !== -1) return places[j];
    }
    return null;
  }

  var walkLayers = []; // [{ w, layer }]
  var shapes = {};   // place name -> [L.polygon]
  var centers = {};  // place name -> [lat, lon]
  var sel = [], routeLine = null, routeReq = 0;

  function styleFor(p, now) {
    var cls = statusClass(status(p, now)), chosen = sel.indexOf(p.name) !== -1;
    return { color: chosen ? "#1d1d1b" : COLORS[cls], weight: chosen ? 4 : 2, fillColor: COLORS[cls], fillOpacity: chosen ? 0.75 : 0.5 };
  }
  function restyle() {
    var now = amsterdamNow();
    places.forEach(function (p) { (shapes[p.name] || []).forEach(function (s) { s.setStyle(styleFor(p, now)); }); });
    walkLayers.forEach(function (x) { x.layer.setStyle(walkStyle(x.w, now)); x.layer.setTooltipContent(walkText(x.w, now)); });
    var c = document.getElementById("clock");
    if (c) c.textContent = t("It is " + DAYS[now.day] + " " + now.time + ". Colours update live.", "Het is " + DAYS[now.day] + " " + now.time + ". De kleuren worden live bijgewerkt.");
    if (sel.length === 2 && lastRoute && lastRoute.walkways.some(function (w) { return !status(w, now).open; })) route();
    else if (sel.length === 2) describeRoute(lastRoute);
  }

  // walkways: drawn on top of the buildings, coloured like them
  function walkStyle(w, now) { return { color: COLORS[statusClass(status(w, now))], weight: 6, opacity: 1, lineCap: "butt" }; }
  // openstreetmap draws a walkway as a thin rectangle; use the line through the middle of its short sides
  function middleLine(pts) {
    function d(a, b) { return Math.pow(a[0] - b[0], 2) + Math.pow((a[1] - b[1]) * 0.62, 2); }
    function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
    var ring = pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
    if (!ring) return pts;
    if (pts.length === 5) {
      var e = [0, 1, 2, 3].map(function (i) { return { i: i, len: d(pts[i], pts[i + 1]) }; }).sort(function (x, y) { return x.len - y.len; });
      return [mid(pts[e[0].i], pts[e[0].i + 1]), mid(pts[e[1].i], pts[e[1].i + 1])];
    }
    var best = [pts[0], pts[1]], far = 0;
    pts.forEach(function (a) { pts.forEach(function (b) { if (d(a, b) > far) { far = d(a, b); best = [a, b]; } }); });
    return best;
  }
  function walkText(w, now) { return nameOf(w) + ": " + status(w, now).text.replace(/^\S+\s/, ""); }
  function drawWalkways() {
    var now = amsterdamNow();
    window.WALKWAY_LIST.forEach(function (w) {
      if (!w.line || w.line.length < 2) return;
      var line = middleLine(w.line);
      L.polyline(line, { color: "#ffffff", weight: 10, opacity: 1, lineCap: "butt", interactive: false }).addTo(map);
      var layer = L.polyline(line, walkStyle(w, now)).addTo(map);
      layer.bindTooltip(walkText(w, now), { sticky: true });
      walkLayers.push({ w: w, layer: layer });
    });
    if (sel.length === 2) route(); // a route picked before the walkways loaded can use them now
  }

  function addPlace(p, rings) {
    rings.forEach(function (ring) {
      var poly = L.polygon(ring, styleFor(p, amsterdamNow())).addTo(map);
      poly.bindTooltip(nameOf(p), { permanent: true, direction: "center", className: "blabel" });
      poly.on("click", function () { choose(p.name); });
      (shapes[p.name] = shapes[p.name] || []).push(poly);
    });
    var lat = 0, lon = 0, n = 0;
    rings[0].forEach(function (pt) { lat += pt[0]; lon += pt[1]; n++; });
    if (!centers[p.name]) centers[p.name] = [lat / n, lon / n];
  }

  // turn overpass elements into the same shape as data/buildings.json: [{ name, rings: [[[lat, lon], ...]] }]
  function fromOverpass(elements) {
    return elements.map(function (e) {
      var rings = [];
      if (e.type === "way" && e.geometry) rings.push(e.geometry.map(function (g) { return [g.lat, g.lon]; }));
      if (e.type === "relation" && e.members) e.members.forEach(function (m) {
        if (m.role === "outer" && m.geometry) rings.push(m.geometry.map(function (g) { return [g.lat, g.lon]; }));
      });
      return { name: e.tags && e.tags.name, rings: rings };
    });
  }

  function useData(list) {
    list.forEach(function (b) {
      var p = matchPlace(b.name);
      if (p && b.rings && b.rings.length) addPlace(p, b.rings);
    });
    if (!walkLayers.length && window.loadWalkways) loadWalkways(drawWalkways);
    var missing = places.filter(function (p) { return !shapes[p.name] && (p.weekdays || p.weekend); }).map(function (p) { return nameOf(p); });
    if (missing.length && missingEl) missingEl.textContent = t("Not on the map (yet): ", "(Nog) niet op de kaart: ") + missing.join(", ") + ".";
    // start on the main part of the campus; the sports centre and vector are a short scroll north
    if (Object.keys(shapes).length) map.fitBounds(MAIN, { padding: [10, 10] });
    restyle();
    preselect();
  }

  function loadBuildings() {
    // the saved file on this site is quick; only ask overpass when it's missing
    if (!me || !window.fetch) return loadOverpass();
    fetch(new URL("../data/buildings.json", me).href)
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (list) { if (!list || !list.length) throw new Error("empty"); useData(list); })
      .catch(loadOverpass);
  }

  function loadOverpass() {
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(CACHE_KEY)); } catch (e) {}
    if (cached && cached.time && Date.now() - cached.time < WEEK && cached.elements) { useData(fromOverpass(cached.elements)); return; }
    var q = '[out:json][timeout:25];(way["building"]["name"](' + BBOX + ');relation["building"]["name"](' + BBOX + '););out geom;';
    fetch("https://overpass-api.de/api/interpreter", {
      method: "POST", body: "data=" + encodeURIComponent(q),
      headers: { "Content-Type": "application/x-www-form-urlencoded" }
    }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (data) {
        var els = (data.elements || []).filter(function (e) { return matchPlace(e.tags && e.tags.name); });
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ time: Date.now(), elements: els })); } catch (e) {}
        useData(fromOverpass(els));
      })
      .catch(function () {
        if (cached && cached.elements) { useData(fromOverpass(cached.elements)); return; }
        if (missingEl) missingEl.textContent = t("The buildings couldn't be loaded right now. Try again in a minute.",
                                                 "De gebouwen konden nu niet geladen worden. Probeer het over een minuut opnieuw.");
      });
  }

  // ---- choosing buildings and routes
  function choose(name) {
    sel = sel.length >= 2 ? [name] : sel.concat([name]).filter(function (v, i, a) { return a.indexOf(v) === i; });
    try {
      var q = sel.length ? "?from=" + encodeURIComponent(sel[0]) + (sel[1] ? "&to=" + encodeURIComponent(sel[1]) : "") : "";
      history.replaceState(null, "", location.pathname + q);
    } catch (e) {}
    if (sel.length === 2) route(); else { clearRoute(); hint(); }
    restyle();
  }
  function preselect() {
    var u; try { u = new URLSearchParams(location.search); } catch (e) { hint(); return; }
    var a = u.get("from"), b = u.get("to");
    function find(n) { return places.filter(function (p) { return n && p.name.toLowerCase() === n.toLowerCase(); })[0]; }
    var pa = find(a), pb = find(b);
    if (pa && centers[pa.name]) { sel = [pa.name]; if (pb && centers[pb.name] && pb !== pa) { sel.push(pb.name); route(); } else hint(); restyle(); }
    else hint();
  }
  function shown(n) { var p = places.filter(function (x) { return x.name === n; })[0]; return p ? nameOf(p) : n; }
  function hint() {
    var p = el("p", sel.length === 1
      ? t(shown(sel[0]) + " selected. Now tap where you want to go, or pick it in the search.", shown(sel[0]) + " gekozen. Tik nu op waar je heen wilt, of kies het bij zoeken.")
      : t("Tap a building to start, then tap where you want to go.", "Tik op een gebouw om te beginnen, en daarna op waar je heen wilt."));
    p.className = "rb-hint";
    routeBox.replaceChildren(p);
    if (sel.length === 1) {
      var clear = el("button", t("Clear", "Wissen")); clear.type = "button"; clear.className = "btn"; clear.style.marginTop = "12px";
      clear.addEventListener("click", clearAll);
      routeBox.append(clear);
    }
  }
  function clearAll() { sel = []; clearRoute(); hint(); restyle(); try { history.replaceState(null, "", location.pathname); } catch (e) {} }
  function clearRoute() { (routeLine || []).forEach(function (l) { map.removeLayer(l); }); routeLine = null; lastRoute = null; }

  function haversine(a, b) {
    var R = 6371000, toR = Math.PI / 180, dLat = (b[0] - a[0]) * toR, dLon = (b[1] - a[1]) * toR;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  var lastRoute = null;
  // plan a route over the buildings: open walkways (indoors, clearly preferred) and outdoor walks between buildings
  function plan(now) {
    var nodes = Object.keys(centers), edges = {};
    walkLayers.forEach(function (x) {
      var A = x.w.parts[0].name, B = x.w.parts[1].name;
      if (!centers[A] || !centers[B] || !status(x.w, now).open) return;
      var ml = middleLine(x.w.line), e0 = ml[0], e1 = ml[ml.length - 1];
      if (haversine(centers[A], e0) > haversine(centers[A], e1)) { var tmp = e0; e0 = e1; e1 = tmp; }
      var pts = [centers[A], e0, e1, centers[B]];
      var m = haversine(pts[0], pts[1]) + haversine(pts[1], pts[2]) + haversine(pts[2], pts[3]);
      (edges[A] = edges[A] || []).push({ to: B, cost: m * 0.6, meters: m, indoor: true, pts: pts, w: x.w });
      (edges[B] = edges[B] || []).push({ to: A, cost: m * 0.6, meters: m, indoor: true, pts: pts.slice().reverse(), w: x.w });
    });
    var dist = {}, prev = {}, done = {};
    nodes.forEach(function (n) { dist[n] = Infinity; });
    dist[sel[0]] = 0;
    while (true) {
      var u = null;
      nodes.forEach(function (n) { if (!done[n] && dist[n] < Infinity && (u === null || dist[n] < dist[u])) u = n; });
      if (u === null || u === sel[1]) break;
      done[u] = true;
      var out = (edges[u] || []).slice();
      nodes.forEach(function (n) { if (n !== u) out.push({ to: n, cost: haversine(centers[u], centers[n]) * 1.3, indoor: false, pts: [centers[u], centers[n]] }); });
      out.forEach(function (e) { if (dist[u] + e.cost < dist[e.to]) { dist[e.to] = dist[u] + e.cost; prev[e.to] = { from: u, e: e }; } });
    }
    var legs = [], n = sel[1];
    while (prev[n]) { legs.unshift(prev[n].e); n = prev[n].from; }
    return legs;
  }

  function osrm(a, b) {
    var url = "https://routing.openstreetmap.de/routed-foot/route/v1/foot/" + a[1] + "," + a[0] + ";" + b[1] + "," + b[0] + "?overview=full&geometries=geojson";
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (data) {
        var r = data.routes && data.routes[0];
        if (!r) throw new Error("no route");
        return { pts: r.geometry.coordinates.map(function (c) { return [c[1], c[0]]; }), meters: r.distance, rough: false };
      })
      .catch(function () { return { pts: [a, b], meters: haversine(a, b) * 1.3, rough: true }; }); // rough guess when the routing service is down
  }

  function route() {
    clearRoute();
    var id = ++routeReq, now = amsterdamNow();
    routeBox.replaceChildren(t("Finding a route…", "Route zoeken…"));
    var legs = plan(now);
    if (!legs.length) legs = [{ indoor: false, pts: [centers[sel[0]], centers[sel[1]]] }];
    Promise.all(legs.map(function (l) {
      return l.indoor ? Promise.resolve({ pts: l.pts, meters: l.meters * 1.1, rough: false, indoor: true, w: l.w })
                      : osrm(l.pts[0], l.pts[1]);
    })).then(function (parts) {
      if (id !== routeReq) return;
      draw(parts);
    });
  }
  function draw(parts) {
    var all = [];
    routeLine = parts.map(function (p) {
      p.pts.forEach(function (x) { all.push(x); });
      return L.polyline(p.pts, { color: "#2f5bd3", weight: 6, opacity: 0.9, dashArray: p.indoor ? null : p.rough ? "4 10" : "10 8", className: "route" }).addTo(map);
    });
    var lats = all.map(function (x) { return x[0]; }), lons = all.map(function (x) { return x[1]; });
    map.fitBounds([[Math.min.apply(null, lats), Math.min.apply(null, lons)], [Math.max.apply(null, lats), Math.max.apply(null, lons)]], { padding: [40, 40] });
    var via = parts.filter(function (p) { return p.indoor; });
    lastRoute = {
      meters: parts.reduce(function (sum, p) { return sum + p.meters; }, 0),
      rough: parts.some(function (p) { return p.rough; }),
      walkways: via.map(function (p) { return p.w; }),
      indoorOnly: via.length === parts.length
    };
    describeRoute(lastRoute);
  }
  function describeRoute(r) {
    if (!r || sel.length !== 2) return;
    var now = amsterdamNow(), dest = places.filter(function (p) { return p.name === sel[1]; })[0];
    var meters = Math.round(r.meters / 10) * 10, mins = Math.max(1, Math.round(r.meters / 80)), st = status(dest, now);
    routeBox.replaceChildren();
    var ends = el("div"); ends.className = "rb-ends";
    var line = el("div"); line.className = "rb-line"; line.setAttribute("aria-hidden", "true"); line.append(el("i"), el("i"), el("i"));
    var names = el("div"); names.className = "rb-names"; names.append(el("span", shown(sel[0])), el("span", shown(sel[1])));
    var swap = el("button"); swap.type = "button"; swap.className = "x"; swap.append(icon("swap"));
    swap.setAttribute("aria-label", t("Swap start and destination", "Begin en bestemming omdraaien")); swap.title = swap.getAttribute("aria-label");
    swap.addEventListener("click", function () {
      sel = [sel[1], sel[0]];
      try { history.replaceState(null, "", location.pathname + "?from=" + encodeURIComponent(sel[0]) + "&to=" + encodeURIComponent(sel[1])); } catch (e) {}
      route(); restyle();
    });
    ends.append(line, names, swap);
    var big = el("div"); big.className = "rb-big";
    big.append(el("b", mins + " min"), el("span", (r.rough ? t("roughly ", "ongeveer ") : t("about ", "ongeveer ")) + meters + " m " + t("walking", "lopen")));
    big.lastChild.className = "muted";
    routeBox.append(ends, big);
    if (r.walkways && r.walkways.length) {
      var chain = [sel[0]];
      r.walkways.forEach(function (w) { var a = w.parts[0].name, b = w.parts[1].name; chain.push(chain[chain.length - 1] === a ? b : a); });
      var ind = el("div"); ind.className = "rb-indoor";
      ind.append(icon("home"), r.indoorOnly ? t("Indoors the whole way: ", "Helemaal binnendoor: ") + chain.map(shown).join(" → ")
                                            : t("Partly indoors, through ", "Deels binnendoor, via ") + r.walkways.map(nameOf).join(", "));
      routeBox.append(ind);
    }
    var row = el("div"); row.className = "rb-status";
    var sp = el("span", shortStatus(st)); sp.className = statusClass(st);
    row.append(el("span", shown(sel[1]) + t(" right now", " nu")), sp);
    routeBox.append(row);
    if (st.open && st.until - (now.minutes + mins) < 15) { var w1 = el("p", t("You'd arrive just before it closes.", "Je komt pas aan vlak voordat het sluit.")); w1.className = "rb-warn"; routeBox.append(w1); }
    if (!st.open && !st.unknown) { var w2 = el("p", t("It's closed right now.", "Het is nu dicht.")); w2.className = "rb-warn"; routeBox.append(w2); }
    if (r.rough) { var sm = el("p", t("The route service didn't answer, so this is a straight-line estimate.", "De routeservice reageerde niet, dus dit is een schatting in een rechte lijn.")); sm.className = "small"; sm.style.marginTop = "8px"; routeBox.append(sm); }
    var btns = el("div"); btns.className = "rb-btns";
    var share = el("button", t("Share route", "Route delen")); share.type = "button"; share.className = "btn";
    share.addEventListener("click", function () {
      var link = location.origin + location.pathname + "?from=" + encodeURIComponent(sel[0]) + "&to=" + encodeURIComponent(sel[1]);
      if (navigator.share) navigator.share({ title: shown(sel[0]) + " → " + shown(sel[1]), url: link }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(link).then(function () { share.textContent = t("Link copied", "Link gekopieerd"); });
    });
    var clear = el("button", t("Clear", "Wissen")); clear.type = "button"; clear.className = "btn primary";
    clear.addEventListener("click", clearAll);
    btns.append(share, clear);
    routeBox.append(btns);
  }

  // search: pick a building by name
  var search = document.getElementById("where"), list = document.getElementById("places");
  if (search && list) {
    places.slice().sort(function (a, b) { return nameOf(a) < nameOf(b) ? -1 : 1; }).forEach(function (p) { var o = el("option"); o.value = nameOf(p); list.append(o); });
    function pick() {
      var v = search.value.trim().toLowerCase();
      var p = places.filter(function (x) { return nameOf(x).toLowerCase() === v || x.name.toLowerCase() === v; })[0];
      if (!p) return;
      if (!centers[p.name]) { routeBox.replaceChildren(el("p", t(nameOf(p) + " isn't on the map (yet).", nameOf(p) + " staat (nog) niet op de kaart."))); return; }
      search.value = ""; search.blur();
      if (sel.length === 1 && sel[0] === p.name) return;
      choose(p.name);
      if (sel.length === 1) map.setView(centers[p.name], Math.max(map.getZoom ? map.getZoom() : 17, 17));
    }
    search.addEventListener("change", pick);
    search.addEventListener("keydown", function (e) { if (e.key === "Enter") pick(); });
  }

  hint();
  loadBuildings();
  setInterval(restyle, 30000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) restyle(); });
})();
