/**
 * ============================================================================
 * algorithms.js — Mesin Graf & Algoritma Rute Multi-Tujuan
 * ============================================================================
 * Berisi 4 bagian ringkas agar mudah dijelaskan saat demo:
 *   1. RouteGraph                : Struktur graf jalan (simpul & ruas dua arah)
 *   2. connectCustomPoint()      : Menyambung titik klik bebas di peta ke 2 jalan terdekat
 *   3. dijkstra()                : Pencarian jalur terpendek antar 2 titik
 *   4. solveSequentialMultiStop() & solveGreedyMultiStop()
 *      - Cara 1: Sesuai Urutan   (kunjungi daftar sesuai input pengguna)
 *      - Cara 2: Otomatis Greedy (selalu pilih tujuan terdekat dari posisi saat ini)
 */

window.SurabayaAlgorithms = (() => {
  // --------------------------------------------------------------------------
  // 1. STRUKTUR DATA GRAF (RouteGraph)
  // --------------------------------------------------------------------------
  class RouteGraph {
    constructor() {
      this.adj = new Map();
      this.nodes = new Map();
    }

    addNode(name, meta = {}) {
      const clean = name.trim();
      if (!this.adj.has(clean)) this.adj.set(clean, []);
      this.nodes.set(clean, { ...(this.nodes.get(clean) || {}), ...meta });
    }

    addEdge(from, to, distance, roadName, waypoints = null) {
      const a = from.trim(), b = to.trim();
      if (!a || !b || a === b) return;
      this.addNode(a);
      this.addNode(b);
      const wp = Array.isArray(waypoints) ? waypoints : null;
      this.adj.get(a).push({ to: b, distance: Number(distance), roadName, waypoints: wp });
      this.adj.get(b).push({
        to: a,
        distance: Number(distance),
        roadName,
        waypoints: wp ? [...wp].reverse() : null
      });
    }

    hasNode(name) { return this.adj.has(name.trim()); }
    getNodeNames() { return Array.from(this.adj.keys()).sort((a, b) => a.localeCompare(b, "id")); }
    getNeighbors(name) { return this.adj.get(name.trim()) || []; }

    getUniqueEdges() {
      const seen = new Set();
      const list = [];
      for (const [from, edges] of this.adj.entries()) {
        for (const e of edges) {
          const key = [from, e.to].sort().join("||");
          if (!seen.has(key)) { seen.add(key); list.push({ from, ...e }); }
        }
      }
      return list;
    }
  }

  // --------------------------------------------------------------------------
  // 2. HITUNG JARAK GPS (HAVERSINE) & PIN PETA BEBAS
  // --------------------------------------------------------------------------
  function haversineKm(a, b) {
    const rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  /** Menyambungkan titik baru (dari pencarian atau klik peta) ke 3 simpul terdekat */
  function connectCustomPoint(graph, name, lat, lon, desc = "Hasil pencarian lokasi") {
    const clean = name.trim();
    if (!clean || graph.hasNode(clean)) return [];

    const point = { lat: Number(lat), lon: Number(lon) };
    const nearest = graph.getNodeNames()
      .filter((n) => n !== clean)
      .map((n) => ({ name: n, km: haversineKm(point, graph.nodes.get(n)) }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 3);

    graph.addNode(clean, { lat: point.lat, lon: point.lon, region: "Surabaya", desc });
    for (const n of nearest) {
      const dist = Math.max(0.3, Number((n.km * 1.25).toFixed(1)));
      graph.addEdge(clean, n.name, dist, `Akses Jl. Lokal -> ${n.name}`);
    }
    return nearest;
  }

  // --------------------------------------------------------------------------
  // 3. ALGORITMA DIJKSTRA (JALUR TERPENDEK ANTAR 2 TITIK)
  // --------------------------------------------------------------------------
  function dijkstra(graph, start, end) {
    if (!graph.hasNode(start) || !graph.hasNode(end)) return { found: false, path: [], steps: [], totalDistance: 0 };
    if (start === end) return { found: true, path: [start], steps: [], totalDistance: 0 };

    const dist = new Map();
    const parent = new Map();
    const visited = new Set();
    for (const node of graph.adj.keys()) dist.set(node, Infinity);
    dist.set(start, 0);

    const queue = [{ node: start, cost: 0 }];
    while (queue.length > 0) {
      queue.sort((a, b) => a.cost - b.cost);
      const { node: cur, cost } = queue.shift();
      if (visited.has(cur)) continue;
      visited.add(cur);
      if (cur === end) break;

      for (const edge of graph.getNeighbors(cur)) {
        if (visited.has(edge.to)) continue;
        const nextCost = cost + edge.distance;
        if (nextCost < dist.get(edge.to)) {
          dist.set(edge.to, nextCost);
          parent.set(edge.to, cur);
          queue.push({ node: edge.to, cost: nextCost });
        }
      }
    }

    if (!parent.has(end)) return { found: false, path: [], steps: [], totalDistance: 0 };

    const path = [];
    for (let cur = end; cur; cur = cur === start ? null : parent.get(cur)) path.push(cur);
    path.reverse();

    const steps = [];
    let totalDistance = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const edge = graph.getNeighbors(path[i]).find((e) => e.to === path[i + 1]);
      totalDistance += edge.distance;
      steps.push({ from: path[i], to: path[i + 1], roadName: edge.roadName, distance: edge.distance, waypoints: edge.waypoints });
    }
    return { found: true, path, steps, totalDistance: Number(totalDistance.toFixed(1)) };
  }

  // --------------------------------------------------------------------------
  // 4. RUTE MULTI-TUJUAN: SESUAI URUTAN vs OTOMATIS (GREEDY ALGORITHM)
  // --------------------------------------------------------------------------
  function assembleResult(graph, orderMode, origin, visitOrder, legs, greedyDecisions = []) {
    const path = [];
    const steps = [];
    const routeCoords = [];
    let totalDistance = 0;

    legs.forEach((leg) => {
      totalDistance += leg.distance;
      leg.path.forEach((n) => { if (path[path.length - 1] !== n) path.push(n); });
      leg.steps.forEach((s) => {
        steps.push(s);
        const a = graph.nodes.get(s.from), b = graph.nodes.get(s.to);
        if (!routeCoords.length) routeCoords.push([a.lon, a.lat]);
        if (s.waypoints) s.waypoints.forEach((wp) => routeCoords.push([wp[1], wp[0]]));
        routeCoords.push([b.lon, b.lat]);
      });
    });

    return {
      orderMode,
      found: true,
      origin,
      visitOrder,
      stopSequence: [origin, ...visitOrder],
      path,
      routeCoords,
      legs,
      steps,
      greedyDecisions,
      totalDistance: Number(totalDistance.toFixed(1))
    };
  }

  /** Cara 1: Sesuai Urutan — kunjungi tujuan persis seperti urutan input */
  function solveSequentialMultiStop(graph, origin, destinations) {
    const valid = (destinations || []).filter((d) => graph.hasNode(d));
    if (!graph.hasNode(origin) || !valid.length) return { found: false };

    let current = origin;
    const legs = [];
    for (let i = 0; i < valid.length; i++) {
      const res = dijkstra(graph, current, valid[i]);
      if (!res.found) return { found: false };
      legs.push({ legNo: i + 1, from: current, to: valid[i], distance: res.totalDistance, path: res.path, steps: res.steps });
      current = valid[i];
    }
    return assembleResult(graph, "sequential", origin, [...valid], legs);
  }

  /** Cara 2: Otomatis (Greedy Algorithm) — selalu pilih tujuan terdekat dari posisi saat ini */
  function solveGreedyMultiStop(graph, origin, destinations) {
    const remaining = (destinations || []).filter((d) => graph.hasNode(d));
    if (!graph.hasNode(origin) || !remaining.length) return { found: false };

    let current = origin;
    const legs = [];
    const visitOrder = [];
    const greedyDecisions = [];

    while (remaining.length > 0) {
      const candidates = remaining
        .map((name, idx) => ({ name, idx, res: dijkstra(graph, current, name) }))
        .filter((c) => c.res.found)
        .sort((a, b) => a.res.totalDistance - b.res.totalDistance);

      if (!candidates.length) return { found: false };

      const best = candidates[0];
      greedyDecisions.push({
        from: current,
        chosen: best.name,
        chosenDistance: best.res.totalDistance,
        candidates: candidates.map((c) => ({ name: c.name, distance: c.res.totalDistance }))
      });

      visitOrder.push(best.name);
      legs.push({ legNo: legs.length + 1, from: current, to: best.name, distance: best.res.totalDistance, path: best.res.path, steps: best.res.steps });
      current = best.name;
      remaining.splice(best.idx, 1);
    }

    return assembleResult(graph, "greedy", origin, visitOrder, legs, greedyDecisions);
  }

  return {
    RouteGraph,
    haversineKm,
    connectCustomPoint,
    dijkstra,
    solveSequentialMultiStop,
    solveGreedyMultiStop
  };
})();
