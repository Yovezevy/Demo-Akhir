/**
 * ============================================================================
 * algorithms.js — Mesin Pencarian Rute Tercepat (Graf & Algoritma)
 * ============================================================================
 * File ini berisi:
 *   1. RouteGraph        : Struktur data graf (adjacency list) untuk lokasi & jalan
 *   2. Aturan Bobot      : Penyesuaian waktu kendaraan (Mobil/Motor/Bus), blokir, & tol
 *   3. dijkstra()        : Pencarian jalur tercepat pasti (bobok non-negatif)
 *   4. aStar()           : Pencarian terarah menggunakan perkiraan jarak GPS (Haversine)
 *   5. bellmanFord()     : Evaluasi seluruh ruas secara berulang untuk pembanding
 *   6. kShortestPaths()  : Mencari hingga 3 rute alternatif terbaik (Algoritma Yen)
 *   7. runMultiStop()    : Rute melewati 1 titik singgah (Asal -> Singgah -> Tujuan)
 *   8. compareAlgorithms(): Menjalankan 3 algoritma sekaligus untuk perbandingan performa
 */

window.SurabayaAlgorithms = (() => {
  const COMPLEXITY = {
    "Dijkstra": "O((V + E) log V) — optimal untuk bobot non-negatif",
    "A*": "O((V + E) log V) — terarah menuju tujuan lewat heuristic GPS",
    "Bellman-Ford": "O(V × E) — mengevaluasi seluruh ruas berulang kali"
  };

  /** Membuat kunci unik yang konsisten untuk jalan dua arah (mis. "A||B") */
  function makeEdgeKey(a, b) {
    return [a.trim(), b.trim()].sort().join("||");
  }

  // --------------------------------------------------------------------------
  // 1. STRUKTUR DATA GRAF (RouteGraph)
  // --------------------------------------------------------------------------
  class RouteGraph {
    constructor() {
      this.adj = new Map();   // Menyimpan daftar tetangga tiap lokasi
      this.nodes = new Map(); // Menyimpan info koordinat, wilayah, & deskripsi lokasi
    }

    /** Menambah atau memperbarui data lokasi (simpul) */
    addNode(name, metadata = {}) {
      const clean = name.trim();
      if (!clean) return;
      if (!this.adj.has(clean)) this.adj.set(clean, []);
      const prev = this.nodes.get(clean) || {};
      this.nodes.set(clean, {
        lat: metadata.lat ?? prev.lat ?? -7.27,
        lon: metadata.lon ?? prev.lon ?? 112.74,
        region: metadata.region ?? prev.region ?? "Surabaya",
        category: metadata.category ?? prev.category ?? "Simpul Kustom",
        desc: metadata.desc ?? prev.desc ?? "Lokasi tambahan pengguna"
      });
    }

    /** Menambah atau memperbarui ruas jalan dua arah (edge) */
    addEdge(source, destination, props) {
      const src = source.trim();
      const dst = destination.trim();
      if (!src || !dst || src === dst) return;

      this.addNode(src);
      this.addNode(dst);

      const isToll = Boolean(props.isToll);
      const edgeData = {
        distance: Number(props.distance),
        normalTime: Number(props.normalTime),
        rushTime: Number(props.rushTime),
        roadName: props.roadName || `${src} – ${dst}`,
        isToll,
        tollFee: isToll ? Number(props.tollFee ?? 7000) : 0,
        waypoints: Array.isArray(props.waypoints) ? props.waypoints : null
      };

      this._upsertNeighbor(src, dst, edgeData);
      // Balik urutan titik kurva jalan untuk arah sebaliknya
      this._upsertNeighbor(dst, src, {
        ...edgeData,
        waypoints: edgeData.waypoints ? [...edgeData.waypoints].reverse() : null
      });
    }

    _upsertNeighbor(from, to, edgeData) {
      const list = this.adj.get(from);
      const idx = list.findIndex((e) => e.to === to);
      const entry = { to, ...edgeData };
      if (idx >= 0) list[idx] = entry;
      else list.push(entry);
    }

    /** Menghapus ruas jalan antara dua lokasi */
    removeEdge(source, destination) {
      const src = source.trim();
      const dst = destination.trim();
      if (this.adj.has(src)) this.adj.set(src, this.adj.get(src).filter((e) => e.to !== dst));
      if (this.adj.has(dst)) this.adj.set(dst, this.adj.get(dst).filter((e) => e.to !== src));
    }

    /** Menghapus lokasi beserta seluruh jalan yang terhubung ke lokasi tersebut */
    removeNode(name) {
      const target = name.trim();
      if (!this.adj.has(target)) return false;
      for (const [node, edges] of this.adj.entries()) {
        if (node !== target) this.adj.set(node, edges.filter((e) => e.to !== target));
      }
      this.adj.delete(target);
      this.nodes.delete(target);
      return true;
    }

    hasNode(name) {
      return this.adj.has(name.trim());
    }

    getNodeNames() {
      return Array.from(this.adj.keys()).sort((a, b) => a.localeCompare(b, "id"));
    }

    getNeighbors(name) {
      return this.adj.get(name.trim()) || [];
    }

    /** Mengambil seluruh ruas jalan unik (tanpa duplikat bolak-balik) */
    getUniqueEdges() {
      const seen = new Set();
      const result = [];
      for (const [from, edges] of this.adj.entries()) {
        for (const edge of edges) {
          const key = makeEdgeKey(from, edge.to);
          if (!seen.has(key)) {
            seen.add(key);
            result.push({ from, key, ...edge });
          }
        }
      }
      return result;
    }

    clone() {
      const copy = new RouteGraph();
      for (const [name, meta] of this.nodes.entries()) copy.addNode(name, { ...meta });
      for (const edge of this.getUniqueEdges()) copy.addEdge(edge.from, edge.to, edge);
      return copy;
    }

    toJSON() {
      return {
        nodes: Object.fromEntries(this.nodes.entries()),
        edges: this.getUniqueEdges()
      };
    }

    static fromJSON(raw) {
      const graph = new RouteGraph();
      if (raw?.nodes) {
        for (const [name, meta] of Object.entries(raw.nodes)) graph.addNode(name, meta);
      }
      if (Array.isArray(raw?.edges)) {
        for (const e of raw.edges) graph.addEdge(e.from, e.to, e);
      }
      return graph;
    }
  }

  // --------------------------------------------------------------------------
  // 2. PEMBOBOTAN JALAN & ATURAN KENDARAAN
  // --------------------------------------------------------------------------
  function normalizeOptions(optionsOrMode) {
    if (typeof optionsOrMode === "string") {
      return { mode: optionsOrMode, vehicle: "car", avoidToll: false, blockedEdges: new Set() };
    }
    const opts = optionsOrMode || {};
    return {
      mode: opts.mode || "normalTime",
      vehicle: opts.vehicle || "car", // car | motorcycle | bus
      avoidToll: Boolean(opts.avoidToll),
      blockedEdges: opts.blockedEdges instanceof Set ? opts.blockedEdges : new Set(opts.blockedEdges || [])
    };
  }

  /** Mengecek apakah jalan boleh dilewati (tidak diblokir dan sesuai aturan tol) */
  function isEdgeAllowed(edge, from, opts) {
    if (opts.blockedEdges?.has(makeEdgeKey(from, edge.to))) return false;
    // Motor dan Suroboyo Bus tidak diizinkan masuk tol dalam kota
    if (edge.isToll && (opts.avoidToll || opts.vehicle === "motorcycle" || opts.vehicle === "bus")) {
      return false;
    }
    return true;
  }

  /** Menyesuaikan estimasi menit tempuh berdasarkan jenis kendaraan */
  function getAdjustedEdgeTimes(edge, vehicle) {
    if (vehicle === "motorcycle") {
      return {
        normalTime: Math.max(1, Math.round(edge.normalTime * 0.9)),
        rushTime: Math.max(1, Math.round(edge.rushTime * 0.78))
      };
    }
    if (vehicle === "bus") {
      return {
        normalTime: Math.max(1, Math.round(edge.normalTime * 1.28)),
        rushTime: Math.max(1, Math.round(edge.rushTime * 1.25))
      };
    }
    return { normalTime: edge.normalTime, rushTime: edge.rushTime };
  }

  /** Mengambil angka bobot (cost) ruas jalan sesuai prioritas pencarian */
  function getEdgeCost(edge, opts) {
    if (opts.mode === "distance") return edge.distance;
    const times = getAdjustedEdgeTimes(edge, opts.vehicle);
    return opts.mode === "rushTime" ? times.rushTime : times.normalTime;
  }

  /** Menghitung jarak garis lurus antar 2 koordinat GPS (Formula Haversine) untuk A* */
  function haversineKm(a, b) {
    if (!a || !b || a.lat == null || b.lat == null) return 0;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLon = toRad(b.lon - a.lon);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  /** Menyusun ulang daftar kota dari peta parent (tujuan kembali ke asal) */
  function reconstructPath(parent, source, destination) {
    if (source !== destination && !parent.has(destination)) return [];
    const path = [];
    let cur = destination;
    while (cur !== undefined && cur !== null) {
      path.push(cur);
      if (cur === source) break;
      cur = parent.get(cur);
    }
    path.reverse();
    return path[0] === source ? path : [];
  }

  /** Menghitung estimasi biaya BBM, tarif tol, atau tiket bus */
  function estimateTripCost(steps, totalDistance, vehicle) {
    if (!steps.length) return { fuelCost: 0, tollCost: 0, transitFare: 0, totalTripCost: 0 };
    if (vehicle === "bus") return { fuelCost: 0, tollCost: 0, transitFare: 5000, totalTripCost: 5000 };
    if (vehicle === "motorcycle") {
      const fuelCost = Math.round((totalDistance * 280) / 100) * 100;
      return { fuelCost, tollCost: 0, transitFare: 0, totalTripCost: fuelCost };
    }
    const fuelCost = Math.round((totalDistance * 1150) / 100) * 100;
    const tollCost = steps.reduce((sum, s) => sum + (s.isToll ? (s.tollFee || 0) : 0), 0);
    return { fuelCost, tollCost, transitFare: 0, totalTripCost: fuelCost + tollCost };
  }

  /** Merangkum detail jarak, waktu, segmen jalan, dan biaya dari rute hasil pencarian */
  function summarizePath(graph, path, opts) {
    const steps = [];
    let totalDistance = 0;
    let totalNormalTime = 0;
    let totalRushTime = 0;
    let primaryCost = 0;

    for (let i = 0; i < path.length - 1; i++) {
      const from = path[i];
      const to = path[i + 1];
      const edge = graph.getNeighbors(from).find((e) => e.to === to);
      if (!edge) continue;
      const adj = getAdjustedEdgeTimes(edge, opts.vehicle);
      totalDistance += edge.distance;
      totalNormalTime += adj.normalTime;
      totalRushTime += adj.rushTime;
      primaryCost += getEdgeCost(edge, opts);
      steps.push({
        from,
        to,
        roadName: edge.roadName,
        distance: edge.distance,
        normalTime: adj.normalTime,
        rushTime: adj.rushTime,
        isToll: edge.isToll,
        tollFee: edge.tollFee || 0,
        waypoints: edge.waypoints || null
      });
    }

    const roundedDist = Number(totalDistance.toFixed(1));
    return {
      steps,
      totalDistance: roundedDist,
      totalNormalTime: Math.round(totalNormalTime),
      totalRushTime: Math.round(totalRushTime),
      primaryCost: Number(primaryCost.toFixed(1)),
      ...estimateTripCost(steps, roundedDist, opts.vehicle)
    };
  }

  function buildResult(algorithm, graph, path, opts, nodesVisited, iterations, execTimeMs, trace = []) {
    const empty = {
      steps: [], totalDistance: 0, totalNormalTime: 0, totalRushTime: 0,
      primaryCost: 0, fuelCost: 0, tollCost: 0, transitFare: 0, totalTripCost: 0
    };
    const summary = path.length > 0 ? summarizePath(graph, path, opts) : empty;
    return {
      algorithm,
      mode: opts.mode,
      vehicle: opts.vehicle,
      found: path.length > 0,
      path,
      ...summary,
      nodesVisited,
      iterations,
      execTimeMs: Number(execTimeMs.toFixed(3)),
      complexity: COMPLEXITY[algorithm] || "",
      trace
    };
  }

  // --------------------------------------------------------------------------
  // 3. ALGORITMA DIJKSTRA
  // --------------------------------------------------------------------------
  function dijkstra(graph, source, destination, optionsOrMode = "normalTime") {
    const opts = normalizeOptions(optionsOrMode);
    if (!graph.hasNode(source) || !graph.hasNode(destination)) {
      return buildResult("Dijkstra", graph, [], opts, 0, 0, 0, []);
    }

    const t0 = performance.now();
    const dist = new Map();
    const parent = new Map();
    const visited = new Set();
    const trace = [];

    for (const node of graph.adj.keys()) dist.set(node, Infinity);
    dist.set(source, 0);

    const queue = [{ node: source, cost: 0 }];
    let iterations = 0;

    while (queue.length > 0) {
      iterations++;
      queue.sort((a, b) => a.cost - b.cost);
      const { node: current, cost: currentCost } = queue.shift();
      if (visited.has(current)) continue;
      visited.add(current);

      const updatedNeighbors = [];
      if (current !== destination) {
        for (const edge of graph.getNeighbors(current)) {
          if (visited.has(edge.to) || !isEdgeAllowed(edge, current, opts)) continue;
          const nextCost = currentCost + getEdgeCost(edge, opts);
          if (nextCost < dist.get(edge.to)) {
            dist.set(edge.to, nextCost);
            parent.set(edge.to, current);
            queue.push({ node: edge.to, cost: nextCost });
            updatedNeighbors.push(edge.to);
          }
        }
      }

      const frontier = Array.from(new Set(queue.map((q) => q.node))).filter((n) => !visited.has(n));
      const unit = opts.mode === "distance" ? "km" : "mnt";
      trace.push({
        stepNo: trace.length + 1,
        current,
        visited: Array.from(visited),
        frontier,
        relaxedTo: updatedNeighbors,
        message: current === destination
          ? `Tujuan "${destination}" tercapai (${Number(currentCost.toFixed(1))} ${unit}).`
          : `Mengunjungi "${current}" (${Number(currentCost.toFixed(1))} ${unit})${updatedNeighbors.length ? ` -> perbarui: ${updatedNeighbors.join(", ")}` : ""}.`
      });

      if (current === destination) break;
    }

    const path = visited.has(destination) ? reconstructPath(parent, source, destination) : [];
    return buildResult("Dijkstra", graph, path, opts, visited.size, iterations, performance.now() - t0, trace);
  }

  // --------------------------------------------------------------------------
  // 4. ALGORITMA A* (A-STAR DENGAN HEURISTIC GPS)
  // --------------------------------------------------------------------------
  function aStar(graph, source, destination, optionsOrMode = "normalTime") {
    const opts = normalizeOptions(optionsOrMode);
    if (!graph.hasNode(source) || !graph.hasNode(destination)) {
      return buildResult("A*", graph, [], opts, 0, 0, 0, []);
    }

    const t0 = performance.now();
    const dstMeta = graph.nodes.get(destination);
    const heuristic = (nodeName) => {
      const km = haversineKm(graph.nodes.get(nodeName), dstMeta);
      return opts.mode === "distance" ? km : (km / 80) * 60;
    };

    const gScore = new Map();
    const parent = new Map();
    const visited = new Set();
    const trace = [];

    for (const node of graph.adj.keys()) gScore.set(node, Infinity);
    gScore.set(source, 0);

    const open = [{ node: source, f: heuristic(source) }];
    let iterations = 0;

    while (open.length > 0) {
      iterations++;
      open.sort((a, b) => a.f - b.f);
      const { node: current, f: currentF } = open.shift();
      if (visited.has(current)) continue;
      visited.add(current);

      const updatedNeighbors = [];
      if (current !== destination) {
        for (const edge of graph.getNeighbors(current)) {
          if (visited.has(edge.to) || !isEdgeAllowed(edge, current, opts)) continue;
          const tentativeG = gScore.get(current) + getEdgeCost(edge, opts);
          if (tentativeG < gScore.get(edge.to)) {
            gScore.set(edge.to, tentativeG);
            parent.set(edge.to, current);
            open.push({ node: edge.to, f: tentativeG + heuristic(edge.to) });
            updatedNeighbors.push(edge.to);
          }
        }
      }

      const frontier = Array.from(new Set(open.map((o) => o.node))).filter((n) => !visited.has(n));
      const gVal = Number(gScore.get(current).toFixed(1));
      const hVal = Number(heuristic(current).toFixed(1));
      trace.push({
        stepNo: trace.length + 1,
        current,
        visited: Array.from(visited),
        frontier,
        relaxedTo: updatedNeighbors,
        message: current === destination
          ? `A* mencapai tujuan "${destination}" (g=${gVal}).`
          : `A* memeriksa "${current}" (g=${gVal}, h~${hVal}, f=${Number(currentF.toFixed(1))})${updatedNeighbors.length ? ` -> ${updatedNeighbors.join(", ")}` : ""}.`
      });

      if (current === destination) break;
    }

    const path = visited.has(destination) ? reconstructPath(parent, source, destination) : [];
    return buildResult("A*", graph, path, opts, visited.size, iterations, performance.now() - t0, trace);
  }

  // --------------------------------------------------------------------------
  // 5. ALGORITMA BELLMAN-FORD
  // --------------------------------------------------------------------------
  function bellmanFord(graph, source, destination, optionsOrMode = "normalTime") {
    const opts = normalizeOptions(optionsOrMode);
    if (!graph.hasNode(source) || !graph.hasNode(destination)) {
      return buildResult("Bellman-Ford", graph, [], opts, 0, 0, 0, []);
    }

    const t0 = performance.now();
    const nodeList = Array.from(graph.adj.keys());
    const dist = new Map();
    const parent = new Map();
    const touched = new Set([source]);
    const trace = [];

    for (const n of nodeList) dist.set(n, Infinity);
    dist.set(source, 0);

    const directedEdges = [];
    for (const u of nodeList) {
      for (const edge of graph.getNeighbors(u)) {
        if (isEdgeAllowed(edge, u, opts)) {
          directedEdges.push({ u, v: edge.to, w: getEdgeCost(edge, opts) });
        }
      }
    }

    let iterations = 0;
    for (let pass = 1; pass < nodeList.length; pass++) {
      const updated = [];
      for (const { u, v, w } of directedEdges) {
        iterations++;
        if (dist.get(u) !== Infinity && dist.get(u) + w < dist.get(v)) {
          dist.set(v, dist.get(u) + w);
          parent.set(v, u);
          touched.add(v);
          updated.push(`${u}->${v}`);
        }
      }

      if (updated.length > 0) {
        trace.push({
          stepNo: trace.length + 1,
          current: updated[updated.length - 1].split("->")[1],
          visited: Array.from(touched),
          frontier: [],
          relaxedTo: [],
          message: `Pass #${pass}: relaksasi ${updated.length} ruas (${updated.slice(0, 3).join(", ")}${updated.length > 3 ? ", ..." : ""}).`
        });
      } else {
        trace.push({
          stepNo: trace.length + 1,
          current: destination,
          visited: Array.from(touched),
          frontier: [],
          relaxedTo: [],
          message: `Pass #${pass}: tidak ada pembaruan jarak — konvergen.`
        });
        break;
      }
    }

    const path = dist.get(destination) !== Infinity ? reconstructPath(parent, source, destination) : [];
    return buildResult("Bellman-Ford", graph, path, opts, touched.size, iterations, performance.now() - t0, trace);
  }

  // --------------------------------------------------------------------------
  // 6. RUTE MULTI-TUJUAN (SESUAI URUTAN & OTOMATIS GREEDY), PIN KUSTOM & K-SHORTEST
  // --------------------------------------------------------------------------

  /** Menambahkan titik koordinat bebas dari peta dan menyambungkannya ke 2 simpul terdekat */
  function connectCustomPoint(graph, name, lat, lon) {
    const clean = name.trim();
    const existing = graph.getNodeNames().filter((n) => n !== clean);
    const point = { lat: Number(lat), lon: Number(lon) };

    const nearest = existing
      .map((nodeName) => ({
        name: nodeName,
        km: haversineKm(point, graph.nodes.get(nodeName))
      }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 2);

    graph.addNode(clean, {
      lat: point.lat,
      lon: point.lon,
      region: "Titik Peta",
      category: "Pin Kustom",
      desc: "Titik pilihan langsung di peta"
    });

    for (const neighbor of nearest) {
      const dist = Math.max(0.3, Number((neighbor.km * 1.25).toFixed(1)));
      graph.addEdge(clean, neighbor.name, {
        distance: dist,
        normalTime: Math.max(1, Math.round(dist * 2.2)),
        rushTime: Math.max(2, Math.round(dist * 3.2)),
        roadName: `Akses Lokal -> ${neighbor.name}`,
        isToll: false,
        tollFee: 0,
        waypoints: null
      });
    }
    return nearest;
  }

  /** Menggabungkan hasil beberapa etape (Asal -> Tujuan 1 -> Tujuan 2 -> ...) */
  function assembleMultiStopResult(orderMode, algoName, origin, visitOrder, legs, greedyDecisions, opts, stats) {
    const fullPath = [];
    const allSteps = [];
    const combinedTrace = [];
    let totalDistance = 0;
    let totalNormalTime = 0;
    let totalRushTime = 0;

    legs.forEach((leg, idx) => {
      totalDistance += leg.distance;
      totalNormalTime += leg.normalTime;
      totalRushTime += leg.rushTime;

      leg.path.forEach((node) => {
        if (fullPath[fullPath.length - 1] !== node) fullPath.push(node);
      });
      leg.steps.forEach((s) => allSteps.push({ ...s, legNo: leg.legNo }));
      (leg.trace || []).forEach((t) => {
        combinedTrace.push({
          ...t,
          stepNo: combinedTrace.length + 1,
          message: `[Etape ${idx + 1}: ${leg.from} -> ${leg.to}] ${t.message}`
        });
      });
    });

    const roundedDist = Number(totalDistance.toFixed(1));
    const costInfo = estimateTripCost(allSteps, roundedDist, opts.vehicle);

    return {
      orderMode,
      algorithm: algoName,
      mode: opts.mode,
      vehicle: opts.vehicle,
      found: true,
      origin,
      visitOrder,
      stopSequence: [origin, ...visitOrder],
      path: fullPath,
      fullPath,
      legs,
      steps: allSteps,
      allSteps,
      greedyDecisions,
      totalDistance: roundedDist,
      totalNormalTime: Math.round(totalNormalTime),
      totalRushTime: Math.round(totalRushTime),
      ...costInfo,
      nodesVisited: stats.nodesVisited,
      iterations: stats.iterations,
      execTimeMs: Number(stats.execTimeMs.toFixed(3)),
      trace: combinedTrace
    };
  }

  /** Cara 1: Menjalankan rute SESUAI URUTAN tujuan yang dimasukkan pengguna */
  function solveSequentialMultiStop(graph, origin, destinations, optionsOrMode = "distance", algoFn = dijkstra) {
    const opts = normalizeOptions(optionsOrMode);
    const validDests = (destinations || []).filter((d) => d && graph.hasNode(d));
    const empty = {
      orderMode: "sequential", algorithm: "Sesuai Urutan", found: false,
      origin, visitOrder: [], stopSequence: [origin], path: [], fullPath: [],
      legs: [], steps: [], allSteps: [], greedyDecisions: [],
      totalDistance: 0, totalNormalTime: 0, totalRushTime: 0,
      fuelCost: 0, tollCost: 0, transitFare: 0, totalTripCost: 0,
      nodesVisited: 0, iterations: 0, execTimeMs: 0, trace: []
    };

    if (!graph.hasNode(origin) || !validDests.length) return empty;

    let current = origin;
    let baseAlgoName = "Dijkstra";
    const legs = [];
    const stats = { nodesVisited: 0, iterations: 0, execTimeMs: 0 };

    for (let i = 0; i < validDests.length; i++) {
      const target = validDests[i];
      const res = algoFn(graph, current, target, opts);
      baseAlgoName = res.algorithm;
      stats.nodesVisited += res.nodesVisited;
      stats.iterations += res.iterations;
      stats.execTimeMs += res.execTimeMs;
      if (!res.found) return { ...empty, algorithm: baseAlgoName };

      legs.push({
        legNo: i + 1,
        from: current,
        to: target,
        inputIndex: i + 1,
        distance: res.totalDistance,
        normalTime: res.totalNormalTime,
        rushTime: res.totalRushTime,
        steps: res.steps,
        path: res.path,
        trace: res.trace
      });
      current = target;
    }

    return assembleMultiStopResult("sequential", baseAlgoName, origin, [...validDests], legs, [], opts, stats);
  }

  /** Cara 2: OTOMATIS (Greedy Nearest Neighbor) — selalu pilih tujuan terdekat dari posisi saat ini */
  function solveGreedyMultiStop(graph, origin, destinations, optionsOrMode = "distance", algoFn = dijkstra) {
    const opts = normalizeOptions(optionsOrMode);
    const remaining = (destinations || [])
      .filter((d) => d && graph.hasNode(d))
      .map((name, idx) => ({ name, inputOrder: idx + 1 }));

    const empty = {
      orderMode: "greedy", algorithm: "Otomatis (Greedy)", found: false,
      origin, visitOrder: [], stopSequence: [origin], path: [], fullPath: [],
      legs: [], steps: [], allSteps: [], greedyDecisions: [],
      totalDistance: 0, totalNormalTime: 0, totalRushTime: 0,
      fuelCost: 0, tollCost: 0, transitFare: 0, totalTripCost: 0,
      nodesVisited: 0, iterations: 0, execTimeMs: 0, trace: []
    };

    if (!graph.hasNode(origin) || !remaining.length) return empty;

    let current = origin;
    let baseAlgoName = "Dijkstra";
    const legs = [];
    const visitOrder = [];
    const greedyDecisions = [];
    const stats = { nodesVisited: 0, iterations: 0, execTimeMs: 0 };

    while (remaining.length > 0) {
      const evaluated = [];
      for (const cand of remaining) {
        const res = algoFn(graph, current, cand.name, opts);
        baseAlgoName = res.algorithm;
        stats.nodesVisited += res.nodesVisited;
        stats.iterations += res.iterations;
        stats.execTimeMs += res.execTimeMs;
        if (res.found) evaluated.push({ cand, res });
      }

      if (!evaluated.length) return { ...empty, algorithm: baseAlgoName };

      // Urutkan kandidat berdasarkan jarak terpendek dari posisi saat ini (Greedy)
      evaluated.sort((a, b) =>
        (a.res.totalDistance - b.res.totalDistance) || (a.res.primaryCost - b.res.primaryCost)
      );

      const best = evaluated[0];
      greedyDecisions.push({
        stepNo: legs.length + 1,
        from: current,
        chosen: best.cand.name,
        originalInputOrder: best.cand.inputOrder,
        chosenDistance: best.res.totalDistance,
        candidates: evaluated.map((e) => ({
          name: e.cand.name,
          inputOrder: e.cand.inputOrder,
          distance: e.res.totalDistance
        }))
      });

      visitOrder.push(best.cand.name);
      legs.push({
        legNo: legs.length + 1,
        from: current,
        to: best.cand.name,
        inputIndex: best.cand.inputOrder,
        distance: best.res.totalDistance,
        normalTime: best.res.totalNormalTime,
        rushTime: best.res.totalRushTime,
        steps: best.res.steps,
        path: best.res.path,
        trace: best.res.trace
      });

      current = best.cand.name;
      const removeIdx = remaining.findIndex((r) => r === best.cand);
      remaining.splice(removeIdx, 1);
    }

    return assembleMultiStopResult("greedy", baseAlgoName, origin, visitOrder, legs, greedyDecisions, opts, stats);
  }

  function kShortestPaths(graph, source, destination, k = 3, optionsOrMode = "normalTime") {
    const opts = normalizeOptions(optionsOrMode);
    const first = dijkstra(graph, source, destination, opts);
    if (!first.found) return [];

    const results = [first];
    const candidates = [];

    for (let kIdx = 1; kIdx < k; kIdx++) {
      const prevPath = results[results.length - 1].path;

      for (let i = 0; i < prevPath.length - 1; i++) {
        const spurNode = prevPath[i];
        const rootPath = prevPath.slice(0, i + 1);
        const workingGraph = graph.clone();

        for (const r of results) {
          const p = r.path;
          if (p.length > i && p.slice(0, i + 1).every((val, idx) => val === rootPath[idx])) {
            workingGraph.removeEdge(p[i], p[i + 1]);
          }
        }
        for (const rootNode of rootPath.slice(0, -1)) workingGraph.removeNode(rootNode);

        const spurRes = dijkstra(workingGraph, spurNode, destination, opts);
        if (spurRes.found) {
          const totalPath = rootPath.slice(0, -1).concat(spurRes.path);
          const key = totalPath.join("->");
          const exists =
            results.some((r) => r.path.join("->") === key) ||
            candidates.some((c) => c.path.join("->") === key);

          if (!exists) {
            candidates.push({ path: totalPath, cost: summarizePath(graph, totalPath, opts).primaryCost });
          }
        }
      }

      if (!candidates.length) break;
      candidates.sort((a, b) => a.cost - b.cost);
      const best = candidates.shift();
      results.push(buildResult(`Rute Alternatif #${kIdx}`, graph, best.path, opts, 0, 0, 0, []));
    }

    return results;
  }

  function compareAlgorithms(graph, source, destination, optionsOrMode = "normalTime") {
    const opts = normalizeOptions(optionsOrMode);
    return [
      dijkstra(graph, source, destination, opts),
      aStar(graph, source, destination, opts),
      bellmanFord(graph, source, destination, opts)
    ];
  }

  return {
    RouteGraph,
    makeEdgeKey,
    haversineKm,
    connectCustomPoint,
    dijkstra,
    aStar,
    bellmanFord,
    kShortestPaths,
    solveSequentialMultiStop,
    solveGreedyMultiStop,
    compareAlgorithms
  };
})();
