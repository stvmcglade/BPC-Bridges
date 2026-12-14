(() => {
  "use strict";

  const M = window.BridgeModel;
  const {sub, cross, dot, unit, length} = M;
  const maxFrames = 72;

  function triangles(piece) {
    const coordinates = window.BridgeSTL.coordinates(piece.stl);
    const local = M.stlGeometry(piece).local;
    const vertexIds = new Map();
    const faces = [];
    for (let i = 0; i < local.length; i += 3) {
      const points = local.slice(i, i + 3);
      const ids = points.map((_, j) => {
        const start = 3 * (i + j);
        const key = coordinates.slice(start, start + 3).map(value => Math.round(value * 1e7)).join(",");
        if (!vertexIds.has(key)) vertexIds.set(key, vertexIds.size);
        return vertexIds.get(key);
      });
      const edges = ids.map((a, j) => {
        const b = ids[(j + 1) % 3];
        return a < b ? `${a}:${b}` : `${b}:${a}`;
      });
      faces.push({points, edges});
    }
    return faces;
  }

  function connectedShells(faces) {
    const parent = faces.map((_, i) => i);
    const edges = new Map();
    function root(i) {
      while (parent[i] !== i) {
        parent[i] = parent[parent[i]];
        i = parent[i];
      }
      return i;
    }
    faces.forEach((face, i) => {
      for (const edge of face.edges) {
        if (!edges.has(edge)) edges.set(edge, []);
        edges.get(edge).push(i);
      }
    });
    // At a shared seam, closure is checked for each shell independently.
    for (const neighbours of edges.values()) {
      if (neighbours.length === 2) parent[root(neighbours[0])] = root(neighbours[1]);
    }
    const shells = new Map();
    faces.forEach((face, i) => {
      const id = root(i);
      if (!shells.has(id)) shells.set(id, []);
      shells.get(id).push(face);
    });
    return [...shells.values()];
  }

  function closedRuns(faces) {
    // Many binary exporters write a whole closed body before writing the next one.
    const edges = new Map();
    const runs = [];
    let open = 0;
    let start = 0;
    for (let i = 0; i < faces.length; i++) {
      for (const edge of faces[i].edges) {
        const count = (edges.get(edge) ?? 0) + 1;
        if (count > 2) return null;
        edges.set(edge, count);
        open += count === 1 ? 1 : -1;
      }
      if (open === 0) {
        if (i - start < 3) return null;
        runs.push(faces.slice(start, i + 1));
        start = i + 1;
        edges.clear();
      }
    }
    return start === faces.length ? runs : null;
  }

  function closedShell(faces) {
    if (faces.length < 4 || closedRuns(faces)?.length !== 1) return null;
    const lower = [Infinity, Infinity, Infinity];
    const upper = [-Infinity, -Infinity, -Infinity];
    let signedVolume = 0;
    for (const {points: [a, b, c]} of faces) {
      signedVolume += dot(a, cross(b, c));
      for (const point of [a, b, c]) point.forEach((value, i) => {
        lower[i] = Math.min(lower[i], value);
        upper[i] = Math.max(upper[i], value);
      });
    }
    return {faces, lower, upper, signedVolume};
  }

  function insideShell(point, shell) {
    const direction = [1, .267, .419];
    const hits = [];
    for (const {points: [a, b, c]} of shell.faces) {
      const ab = sub(b, a);
      const ac = sub(c, a);
      const p = cross(direction, ac);
      const divisor = dot(ab, p);
      if (Math.abs(divisor) < 1e-10) continue;
      const origin = sub(point, a);
      const u = dot(origin, p) / divisor;
      const q = cross(origin, ab);
      const v = dot(direction, q) / divisor;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const distance = dot(ac, q) / divisor;
      if (distance > 1e-8) hits.push(distance);
    }
    hits.sort((a, b) => a - b);
    return hits.filter((distance, i) => !i || distance - hits[i - 1] > 1e-8).length % 2 === 1;
  }

  function outsideSolids(shells) {
    // An oppositely wound surface enclosed inside a solid can be the wall of a cavity.
    return shells.filter(shell => !shells.some(other => shell.signedVolume * other.signedVolume < 0 &&
      shell.lower.every((value, i) => value > other.lower[i] && shell.upper[i] < other.upper[i]) &&
      insideShell(shell.faces[0].points[0], other)));
  }

  function splitSolid(faces) {
    let groups = connectedShells(faces);
    let shells = groups.map(closedShell);
    if (shells.includes(null)) {
      const runs = closedRuns(faces);
      if (runs?.length > 1) {
        groups = runs.flatMap(connectedShells);
        shells = groups.map(closedShell);
      }
    }
    return {shells: outsideSolids(shells.filter(Boolean)), incomplete: shells.includes(null)};
  }

  function partFrames(faces) {
    const frames = new Map();
    function add(axes) {
      const key = axes.map(axis => {
        const first = axis.find(value => Math.abs(value) > .0001);
        return axis.map(value => Math.round(value * 1000 * Math.sign(first))).join(",");
      }).sort().join(";");
      if (!frames.has(key)) frames.set(key, axes);
    }
    add([[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    const trianglesByArea = faces.map(({points: [a, b, c]}) => {
      const edges = [sub(b, a), sub(c, b), sub(a, c)];
      const normal = cross(edges[0], edges[1]);
      return {edges, normal, area: length(normal)};
    }).sort((a, b) => b.area - a.area);
    for (const {edges, normal, area} of trianglesByArea) {
      if (!area) continue;
      const n = unit(normal);
      for (const edge of edges) {
        const axis = unit(edge);
        add([axis, cross(n, axis), n]);
        if (frames.size >= maxFrames) return frames.values();
      }
    }
    return frames.values();
  }

  function measureShell(piece, {faces}) {
    const points = faces.flatMap(face => face.points);
    let best;
    for (const frame of partFrames(faces)) {
      const axes = frame.map(axis => {
        let low = Infinity;
        let high = -Infinity;
        for (const point of points) {
          const projection = point[0] * axis[0] + point[1] * axis[1] + point[2] * axis[2];
          low = Math.min(low, projection);
          high = Math.max(high, projection);
        }
        return {axis, low, high, size: high - low};
      });
      const volume = axes.reduce((product, axis) => product * axis.size, 1);
      if (!best || volume < best.volume * (1 - 1e-8)) best = {axes, volume};
    }
    if (!(best?.volume > 1e-12)) return null;
    const axes = best.axes.sort((a, b) => b.size - a.size);
    const localCenter = axes.reduce((point, {axis, low, high}) => M.add(point, M.mul(axis, (low + high) / 2)), [0, 0, 0]);
    return {
      dimensions: axes.map(axis => axis.size),
      center: M.worldPoint(piece, localCenter),
      profiles: faces.map(face => face.points.map(point => axes.map(({axis, low}) => dot(point, axis) - low)))
    };
  }

  function measure(piece) {
    const mesh = triangles(piece);
    const ends = piece.stl.solidEnds ?? [mesh.length];
    let start = 0;
    let incomplete = false;
    const parts = [];
    for (const end of ends) {
      const split = splitSolid(mesh.slice(start, end));
      incomplete ||= split.incomplete;
      start = end;
      for (const shell of split.shells) {
        const part = measureShell(piece, shell);
        if (part) parts.push(part);
        else incomplete = true;
      }
    }
    parts.sort((a, b) => a.center[0] - b.center[0] || a.center[2] - b.center[2] || a.center[1] - b.center[1]);
    return {parts: parts.map((part, index) => ({...part, id: `${piece.id}.${index + 1}`})), incomplete};
  }

  window.BridgeStlParts = {measure};
})();
