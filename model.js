(() => {
  "use strict";

  const add = (a, b) => a.map((n, i) => n + b[i]);
  const sub = (a, b) => a.map((n, i) => n - b[i]);
  const mul = (a, k) => a.map(n => n * k);
  const dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const length = a => Math.hypot(...a);
  const unit = a => mul(a, 1 / (length(a) || 1));
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const presets = {
    beam: {name: "Timber beam", description: "Main supports", shape: "square", l: 4, h: .34, w: .28, rz: 0, ry: 0, rx: 0, color: "#ba7d49"},
    deck: {name: "Deck board", description: "Bridge surface", shape: "square", l: 3.2, h: .18, w: .64, rz: 0, ry: 90, rx: 0, color: "#d19a61"},
    brace: {name: "Diagonal brace", description: "Add reinforcement", shape: "tapered", l: 3.4, h: .24, w: .22, rz: 35, ry: 0, rx: 0, color: "#bd8655"},
    gusset: {name: "Gusset plate", description: "Strengthen joints", shape: "triangle", l: 1.1, h: .75, w: .14, rz: 0, ry: 0, rx: 0, color: "#b97347"}
  };
  const tablePresets = {
    beam: {...presets.beam, name: "Table leg", description: "Floor supports", l: 6, h: .6, w: .6, rz: 90},
    deck: {...presets.deck, name: "Tabletop", description: "Work surface", l: 8, h: .32, w: 5.4, ry: 0},
    brace: {...presets.brace, name: "Brace", description: "Resist sideways motion", l: 3.6},
    gusset: presets.gusset
  };
  const shapes = {square: "Rectangular", tapered: "Bevelled ends", triangle: "Triangular"};
  // Keep saved dimensions independent of the distance between the supports.
  const millimetresPerUnit = 72;
  const metresPerUnit = millimetresPerUnit / 1000;
  const toMillimetres = units => units * millimetresPerUnit;
  const fromMillimetres = mm => mm / millimetresPerUnit;
  const gapSpan = fromMillimetres(700);
  const halfGap = gapSpan / 2;
  const minimumBearing = fromMillimetres(10);
  const stlFitLength = gapSpan + 2 * minimumBearing;
  const bearingRequirement = "The bridge needs at least 10 mm on each support.";
  const banks = [
    {id: "west", x: -halfGap - 1.18, y: -.91, z: 0, l: 2.36, h: 1.82, w: 4.8, shape: "square"},
    {id: "east", x: halfGap + 1.18, y: -.91, z: 0, l: 2.36, h: 1.82, w: 4.8, shape: "square"}
  ];
  const tableFloor = {id: "table-floor", x: 0, y: -.12, z: 0, l: 20, h: .24, w: 14, shape: "square"};
  const waterLevel = -1.64;
  const gravity = 9.80665;
  const pine = {density: 545, elasticity: 10e9, shearModulus: 670e6, bending: 17e6, tension: 7.7e6, compression: 18e6, shear: 2.6e6};
  // Representative virtual nail in pine. Real connection capacity depends on its detail.
  const nail = {stiffness: 220000, capacity: 800};
  const sawKerf = fromMillimetres(3);
  const minLength = fromMillimetres(5);
  const ruler = new Intl.NumberFormat("en-AU", {maximumFractionDigits: 1});
  const millimetres = units => ruler.format(toMillimetres(units));

  function basis(piece) {
    const [x, y, z] = [piece.rx, piece.ry, piece.rz].map(n => (n || 0) * Math.PI / 180);
    const [cx, cy, cz] = [Math.cos(x), Math.cos(y), Math.cos(z)];
    const [sx, sy, sz] = [Math.sin(x), Math.sin(y), Math.sin(z)];
    return [
      [cz * cy, sz * cy, -sy],
      [cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx],
      [cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx]
    ];
  }

  function timberProfile(piece) {
    const {l, h} = piece;
    if (piece.shape === "cut") return piece.profile.map(([x, y]) => [x * l, y * h]);
    return piece.shape === "triangle"
      ? [[-l / 2, -h / 2], [l / 2, -h / 2], [-l / 2, h / 2]]
      : piece.shape === "tapered"
        ? [[-l / 2, -h / 2], [l / 2, -h / 2], [l / 2 - Math.min(l * .18, h * .52), h / 2], [-l / 2 + Math.min(l * .18, h * .52), h / 2]]
        : [[-l / 2, -h / 2], [l / 2, -h / 2], [l / 2, h / 2], [-l / 2, h / 2]];
  }

  function timberFraction(piece) {
    const profile = timberProfile(piece);
    const area = profile.reduce((sum, [x, y], i) => {
      const [nx, ny] = profile[(i + 1) % profile.length];
      return sum + x * ny - nx * y;
    }, 0) / 2;
    return Math.abs(area / (piece.l * piece.h));
  }

  function pineMass(piece) {
    if (isStlBridge(piece)) {
      const geometry = stlGeometry(piece);
      if (geometry.mass === undefined) {
        const [lo, hi] = geometry.bounds;
        const step = (hi - lo) / 16;
        let volume = 0;
        for (let i = 0; i < 16; i++) volume += step * (stlSection(piece, lo - piece.x + (i + .5) * step)?.area ?? 0);
        geometry.mass = pine.density * volume * metresPerUnit ** 3;
      }
      return geometry.mass || .001;
    }
    return pine.density * piece.l * piece.w * piece.h * timberFraction(piece) * metresPerUnit ** 3;
  }

  function worldPoint(piece, local) {
    return basis(piece).reduce((position, axis, i) => add(position, mul(axis, local[i])), [piece.x, piece.y, piece.z]);
  }

  function clipProfile(profile, cut, direction) {
    const clipped = [];
    profile.forEach((point, i) => {
      const next = profile[(i + 1) % profile.length];
      const a = (point[0] - cut) * direction;
      const b = (next[0] - cut) * direction;
      if (a >= 0) clipped.push(point);
      if (a * b < 0) clipped.push([cut, point[1] + (next[1] - point[1]) * a / (a - b)]);
    });
    return clipped;
  }

  function splitPiece(piece, distance, secondId) {
    if (piece.stl || !Number.isFinite(distance) || distance < minLength || distance > piece.l - sawKerf - minLength + 1e-8) return null;
    const cut = distance - piece.l / 2;
    const shape = timberProfile(piece);
    return [clipProfile(shape, cut, -1), clipProfile(shape, cut + sawKerf, 1)].map((outline, index) => {
      const [x0, x1] = extent(outline, [1, 0]);
      const [y0, y1] = extent(outline, [0, 1]);
      const middle = [(x0 + x1) / 2, (y0 + y1) / 2, 0];
      const [x, y, z] = worldPoint(piece, middle);
      const l = x1 - x0;
      const h = y1 - y0;
      const result = {...piece, x, y, z, l, h, id: index ? secondId : piece.id};
      if (piece.shape === "square") return result;
      return {...result, shape: "cut", profile: outline.map(([px, py]) => [(px - middle[0]) / l, (py - middle[1]) / h])};
    });
  }

  function cutSection(piece, distance) {
    const x = distance + sawKerf / 2 - piece.l / 2;
    const shape = clipProfile(timberProfile(piece), x, -1);
    const heights = shape.filter(point => Math.abs(point[0] - x) < 1e-7).map(point => point[1]);
    if (heights.length < 2) return [];
    const y0 = Math.min(...heights);
    const y1 = Math.max(...heights);
    return [[x, y0, -piece.w / 2], [x, y0, piece.w / 2], [x, y1, piece.w / 2], [x, y1, -piece.w / 2]].map(point => worldPoint(piece, point));
  }

  function mesh(piece) {
    const {w} = piece;
    const profile = timberProfile(piece);
    const count = profile.length;
    const axes = basis(piece);
    const center = [piece.x, piece.y, piece.z];
    const local = [-w / 2, w / 2].flatMap(z => profile.map(([x, y]) => [x, y, z]));
    const vertices = local.map(point => point.reduce((position, n, i) => add(position, mul(axes[i], n)), center));
    const faces = [profile.map((_, i) => count - i - 1), profile.map((_, i) => count + i)];
    const edges = [axes[2]];
    profile.forEach(([x, y], i) => {
      const next = (i + 1) % count;
      faces.push([i, next, next + count, i + count]);
      edges.push(unit(add(mul(axes[0], profile[next][0] - x), mul(axes[1], profile[next][1] - y))));
    });
    const normals = faces.map(([a, b, c]) => unit(cross(sub(vertices[b], vertices[a]), sub(vertices[c], vertices[b]))));
    return {vertices, local, faces, normals, edges, axes, center};
  }

  const visualMeshes = new WeakMap();

  function stlGeometry(piece) {
    const key = [piece.l, piece.h, piece.w, piece.x, piece.y, piece.z, piece.rx, piece.ry, piece.rz].join(",");
    const cached = visualMeshes.get(piece);
    if (cached?.key === key) return cached;
    const values = window.BridgeSTL.coordinates(piece.stl);
    const axes = basis(piece);
    const vertices = [];
    const local = [];
    const bounds = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < values.length; i += 3) {
      const x = values[i] * piece.l;
      const y = values[i + 1] * piece.h;
      const z = values[i + 2] * piece.w;
      local.push([x, y, z]);
      const point = [
        piece.x + x * axes[0][0] + y * axes[1][0] + z * axes[2][0],
        piece.y + x * axes[0][1] + y * axes[1][1] + z * axes[2][1],
        piece.z + x * axes[0][2] + y * axes[1][2] + z * axes[2][2]
      ];
      vertices.push(point);
      bounds[0] = Math.min(bounds[0], point[0]);
      bounds[1] = Math.max(bounds[1], point[0]);
      bounds[2] = Math.min(bounds[2], point[2]);
      bounds[3] = Math.max(bounds[3], point[2]);
    }
    const geometry = {key, vertices, local, bounds};
    visualMeshes.set(piece, geometry);
    return geometry;
  }

  function stlSurfaceAt(piece, x, z) {
    const {vertices, bounds} = stlGeometry(piece);
    if (x < bounds[0] || x > bounds[1] || z < bounds[2] || z > bounds[3]) return null;
    let highest = null;
    for (let i = 0; i < vertices.length; i += 3) {
      const [ax, ay, az] = vertices[i];
      const [bx, by, bz] = vertices[i + 1];
      const [cx, cy, cz] = vertices[i + 2];
      const denominator = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(denominator) < 1e-12) continue;
      const a = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / denominator;
      const b = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / denominator;
      if (a < -1e-7 || b < -1e-7 || a + b > 1 + 1e-7) continue;
      const y = a * ay + b * by + (1 - a - b) * cy;
      if (highest === null || y > highest) highest = y;
    }
    return highest;
  }

  function isStlBridge(piece) {
    if (!piece?.stl) return false;
    if (piece.stlBridge) return true;
    const [lo, hi] = stlGeometry(piece).bounds;
    return lo < -halfGap && hi > halfGap;
  }

  function stlBearing(piece, bank) {
    const {vertices, bounds} = stlGeometry(piece);
    const edges = [bank.x - bank.l / 2, bank.x + bank.l / 2, -bank.w / 2, bank.w / 2];
    if (Math.min(bounds[1], edges[1]) - Math.max(bounds[0], edges[0]) < .003 ||
        Math.min(bounds[3], edges[3]) - Math.max(bounds[2], edges[2]) < .003) return null;
    const planes = [[0, edges[0], 1], [0, edges[1], -1], [2, edges[2], 1], [2, edges[3], -1]];
    let bottom = Infinity;
    let lowX = Infinity;
    let highX = -Infinity;
    let overlapStart = Infinity;
    let overlapEnd = -Infinity;
    const levelTolerance = 1e-6;
    for (let i = 0; i < vertices.length; i += 3) {
      const triangle = vertices.slice(i, i + 3);
      let clipped = triangle;
      for (const [axis, edge, side] of planes) {
        const next = [];
        for (let j = 0; j < clipped.length; j++) {
          const a = clipped[j];
          const b = clipped[(j + 1) % clipped.length];
          const d = side * (a[axis] - edge);
          const e = side * (b[axis] - edge);
          if (d >= 0) next.push(a);
          if (d * e < 0) next.push(add(a, mul(sub(b, a), d / (d - e))));
        }
        clipped = next;
        if (!clipped.length) break;
      }
      for (const [x, y] of clipped) {
        overlapStart = Math.min(overlapStart, x);
        overlapEnd = Math.max(overlapEnd, x);
        if (y < bottom - levelTolerance) {
          lowX = highX = x;
        }
        if (y <= bottom + levelTolerance) {
          bottom = Math.min(y, bottom);
          lowX = Math.min(x, lowX);
          highX = Math.max(x, highX);
        }
      }
    }
    return Number.isFinite(bottom) ? {bottom, x: (lowX + highX) / 2, overlap: overlapEnd - overlapStart} : null;
  }

  function fitStlBridge(piece) {
    const turn = piece.w > piece.l;
    const scale = stlFitLength / (turn ? piece.w : piece.l);
    const fitted = {...piece, stlBridge: true, l: piece.l * scale, h: piece.h * scale, w: piece.w * scale,
      x: 0, y: 0, z: 0, rx: 0, ry: turn ? 90 : 0, rz: 0};
    // Use the underside over each bank, even if part of an arch hangs below its ends.
    for (let step = 0; step < 3; step++) {
      const [west, east] = banks.map(bank => stlBearing(fitted, bank));
      if (!west || !east || Math.abs(west.bottom - east.bottom) < .006 || east.x - west.x < 1) break;
      fitted.rz = clamp(fitted.rz - Math.atan2(east.bottom - west.bottom, east.x - west.x) * 180 / Math.PI, -20, 20);
    }
    const [lo, hi] = stlGeometry(fitted).bounds;
    const fitScale = Math.max(1, stlFitLength / (hi - lo));
    fitted.l *= fitScale;
    fitted.w *= fitScale;
    fitted.h *= fitScale;
    fitted.x = -(lo + hi) * fitScale / 2;
    const bearingLevels = banks.map(bank => stlBearing(fitted, bank)?.bottom).filter(Number.isFinite);
    fitted.y = bearingLevels.length ? -Math.min(...bearingLevels) : -Math.min(...stlGeometry(fitted).vertices.map(v => v[1]));
    return fitted;
  }

  function stlSection(piece, station) {
    const {vertices} = stlGeometry(piece);
    const x = piece.x + station;
    let area2 = 0;
    let firstY = 0;
    let secondY = 0;
    let low = Infinity;
    let high = -Infinity;
    let near = Infinity;
    let far = -Infinity;
    for (let i = 0; i < vertices.length; i += 3) {
      const [a, b, c] = [vertices[i], vertices[i + 1], vertices[i + 2]];
      if ((a[0] <= x && b[0] <= x && c[0] <= x) || (a[0] > x && b[0] > x && c[0] > x)) continue;
      const points = [];
      for (const [p, q] of [[a, b], [b, c], [c, a]]) {
        if ((p[0] <= x) === (q[0] <= x)) continue;
        const t = (x - p[0]) / (q[0] - p[0]);
        points.push([p[1] - piece.y + (q[1] - p[1]) * t, p[2] - piece.z + (q[2] - p[2]) * t]);
      }
      if (points.length !== 2) continue;
      const n = cross(sub(b, a), sub(c, a));
      let [[y1, z1], [y2, z2]] = points;
      if (-n[2] * (y2 - y1) + n[1] * (z2 - z1) < 0) [y1, z1, y2, z2] = [y2, z2, y1, z1];
      low = Math.min(low, y1, y2);
      high = Math.max(high, y1, y2);
      near = Math.min(near, z1, z2);
      far = Math.max(far, z1, z2);
      const term = y1 * z2 - z1 * y2;
      area2 += term;
      firstY += (y1 + y2) * term;
      secondY += (y1 * y1 + y1 * y2 + y2 * y2) * term;
    }
    if (!(high > low && far > near)) return null;
    const boxArea = (high - low) * (far - near);
    const area = Math.abs(area2 / 2);
    const center = firstY / (3 * area2);
    const inertia = Math.sign(area2) * secondY / 12 - area * center ** 2;
    if (area > boxArea * .0001 && area <= boxArea * 1.02 && center >= low && center <= high && inertia > 0) {
      return {area, inertia, size: 2 * Math.max(center - low, high - center)};
    }
    // Open or inconsistently wound meshes still get a conservative section estimate.
    return {area: boxArea * .12, inertia: boxArea * (high - low) ** 2 * .01, size: high - low};
  }

  function separatingAxes(a, b) {
    return [...a.normals, ...b.normals, ...a.edges.flatMap(ea => b.edges.map(eb => cross(ea, eb)))];
  }

  function extent(vertices, axis) {
    const values = vertices.map(v => dot(v, axis));
    return [Math.min(...values), Math.max(...values)];
  }

  function touching(a, b, gap = .045) {
    const ma = mesh(a);
    const mb = mesh(b);
    for (const axis of separatingAxes(ma, mb)) {
      if (length(axis) < 1e-7) continue;
      const normal = unit(axis);
      const [minA, maxA] = extent(ma.vertices, normal);
      const [minB, maxB] = extent(mb.vertices, normal);
      if (minA > maxB + gap || minB > maxA + gap) return false;
    }
    return true;
  }

  function bottom(piece) {
    return Math.min(...mesh(piece).vertices.map(point => point[1]));
  }

  function gravityBody(piece) {
    const geometry = mesh(piece);
    const [x, y, z] = [0, 1, 2].map(axis => {
      const points = geometry.vertices.map(v => v[axis]);
      return [Math.min(...points), Math.max(...points)];
    });
    return {piece, geometry, x, y, z};
  }

  function verticalContact(a, b) {
    // There must be a footprint to land on. Side-to-side contact carries no vertical load.
    for (const axis of ["x", "z"]) {
      if (Math.min(a[axis][1], b[axis][1]) - Math.max(a[axis][0], b[axis][0]) < .003) return -Infinity;
    }
    let enters = -Infinity;
    let exits = Infinity;
    for (const axis of separatingAxes(a.geometry, b.geometry)) {
      if (length(axis) < 1e-7) continue;
      const normal = unit(axis);
      const [minA, maxA] = extent(a.geometry.vertices, normal);
      const [minB, maxB] = extent(b.geometry.vertices, normal);
      if (Math.abs(normal[1]) < 1e-7) {
        if (Math.min(maxA, maxB) - Math.max(minA, minB) < .002) return -Infinity;
        continue;
      }
      const first = (minB - maxA) / normal[1];
      const last = (maxB - minA) / normal[1];
      enters = Math.max(enters, Math.min(first, last));
      exits = Math.min(exits, Math.max(first, last));
      if (enters > exits + 1e-7) return -Infinity;
    }
    return exits;
  }

  function settleGravity(pieces, nails, table) {
    const links = new Map(pieces.map(piece => [piece.id, []]));
    for (const {a, b} of nails) {
      if (!links.has(a) || !links.has(b)) continue;
      links.get(a).push(b);
      links.get(b).push(a);
    }
    const bodies = new Map(pieces.map(piece => [piece.id, gravityBody(piece)]));
    const supports = (table ? [tableFloor] : banks).map(gravityBody);
    const ground = table ? 0 : waterLevel;
    const waiting = [];
    const seen = new Set();
    for (const {id} of pieces) {
      if (seen.has(id)) continue;
      const ids = [id];
      seen.add(id);
      for (const current of ids) {
        for (const neighbor of links.get(current)) {
          if (seen.has(neighbor)) continue;
          ids.push(neighbor);
          seen.add(neighbor);
        }
      }
      const members = ids.map(member => bodies.get(member));
      const low = Math.min(...members.map(body => body.y[0]));
      const high = Math.max(...members.map(body => body.y[1]));
      const group = {members, lowestDrop: ground - low, sink: Math.min(-.15, ground - high - .18), offset: -Infinity, contacts: []};
      members.forEach(member => { member.group = group; });
      waiting.push(group);
    }

    function addSupports(group, obstacles, offset) {
      for (const body of group.members) {
        for (const obstacle of obstacles) {
          const onBank = banks.includes(obstacle.piece);
          const imported = onBank && isStlBridge(body.piece);
          const bearing = imported ? stlBearing(body.piece, obstacle.piece) : null;
          const verticalOffset = imported ? bearing ? -bearing.bottom : -Infinity : verticalContact(body, obstacle);
          const contact = verticalOffset + offset;
          if (Number.isFinite(contact) && verticalOffset <= .065 && (contact >= group.lowestDrop - 1e-7 || imported)) {
            const landing = contact > -.004 ? 0 : contact;
            group.offset = Math.max(group.offset, landing);
            group.contacts.push({body, obstacle, landing, y: obstacle.y[1] + offset});
          }
        }
      }
    }

    waiting.forEach(group => addSupports(group, supports, 0));
    const settled = [];
    // The first group to land can then catch any groups that are falling above it.
    while (waiting.length) {
      const index = waiting.reduce((best, group, i) => group.offset > waiting[best].offset ? i : best, 0);
      const group = waiting[index];
      if (group.offset === -Infinity) break;
      waiting.splice(index, 1);
      group.contacts = group.contacts.filter(contact => contact.landing >= group.offset - .045);
      settled.push(group);
      waiting.forEach(next => addSupports(next, group.members, group.offset));
    }
    return {settled, falling: waiting, bodies};
  }

  function footprint(contacts) {
    const points = [];
    for (const {body, obstacle} of contacts) {
      const bounds = ["x", "z"].map(axis => [Math.max(body[axis][0], obstacle[axis][0]), Math.min(body[axis][1], obstacle[axis][1])]);
      for (const x of bounds[0]) for (const z of bounds[1]) points.push([x, z]);
    }
    const ordered = points.sort(([ax, az], [bx, bz]) => ax - bx || az - bz);
    const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    function chain(vertices) {
      const hull = [];
      for (const vertex of vertices) {
        while (hull.length > 1 && turn(hull.at(-2), hull.at(-1), vertex) <= 1e-8) hull.pop();
        hull.push(vertex);
      }
      return hull.slice(0, -1);
    }
    return [...chain(ordered), ...chain(ordered.slice().reverse())];
  }

  function tippingPose(group, contacts, center) {
    const hull = footprint(contacts);
    let edge;
    let nearest = Infinity;
    let outside = false;
    hull.forEach((start, index) => {
      const end = hull[(index + 1) % hull.length];
      const vector = sub(end, start);
      const lengthSquared = dot(vector, vector);
      if (!lengthSquared) return;
      const offset = sub(center, start);
      if ((vector[0] * offset[1] - vector[1] * offset[0]) / Math.sqrt(lengthSquared) < -.006) outside = true;
      const contact = add(start, mul(vector, clamp(dot(offset, vector) / lengthSquared, 0, 1)));
      const distance = length(sub(center, contact));
      if (distance < nearest) {
        nearest = distance;
        edge = contact;
      }
    });
    if (!outside || !edge) return null;
    const direction = unit(sub(center, edge));
    return {drop: group.offset, pivot: [edge[0], Math.max(...contacts.map(contact => contact.y)), edge[1]],
      axis: [direction[1], 0, -direction[0]], angle: clamp(.62 + nearest * .85, .62, 1.52), lost: true};
  }

  function sampleWoodMass(body) {
    const p = body.piece;
    const profile = timberProfile(p);
    let twiceArea = 0;
    const moment = [0, 0];
    profile.forEach(([x, y], index) => {
      const [nx, ny] = profile[(index + 1) % profile.length];
      const cross = x * ny - nx * y;
      twiceArea += cross;
      moment[0] += (x + nx) * cross;
      moment[1] += (y + ny) * cross;
    });
    const [x, y, z] = worldPoint(p, [...moment.map(n => n / (3 * twiceArea)), 0]);
    return {mass: pineMass(p), x, y, z};
  }

  function simulate(state) {
    const table = state.workshop === "table";
    const acceleration = table ? state.acceleration ?? 0 : 0;
    const existing = new Map(state.pieces.map(p => [p.id, p]));
    const nails = state.nails.filter(j => existing.has(j.a) && existing.has(j.b) && touching(existing.get(j.a), existing.get(j.b)));
    const {settled, falling, bodies} = settleGravity(state.pieces, nails, table);
    const loads = state.loads.map(load => ({...load, placement: weightPlacement(state.pieces, load)}));
    const contactLoads = loads.flatMap(load => (load.placement?.contacts ?? []).map(contact => ({
      x: contact.x, y: contact.y, z: contact.z, mass: load.mass * contact.share,
      target: {piece: contact.piece, y: contact.y}, wide: !!load.placement.width
    })));
    const massByGroup = new Map(settled.map(group => [group, group.members.map(sampleWoodMass)]));
    for (const load of contactLoads) {
      const target = bodies.get(load.target.piece.id);
      massByGroup.get(target?.group)?.push(load);
    }
    const massCenters = new Map();
    for (const group of settled.slice().reverse()) {
      const masses = massByGroup.get(group);
      const mass = masses.reduce((sum, item) => sum + item.mass, 0);
      const center = [masses.reduce((sum, item) => sum + item.mass * item.x, 0) / mass,
        masses.reduce((sum, item) => sum + item.mass * item.z, 0) / mass];
      const y = masses.reduce((sum, item) => sum + item.mass * item.y, 0) / mass;
      massCenters.set(group, {center, y});
      const parents = new Set(group.contacts.map(contact => contact.obstacle.group));
      for (const parent of parents) {
        massByGroup.get(parent)?.push({mass: mass / parents.size, x: center[0], y: y + group.offset - parent.offset, z: center[1]});
      }
    }

    const poses = {};
    const stable = [];
    const floorContacts = new Map();
    const tippedGroups = new Map();
    let tipped = 0;
    for (const group of settled) {
      const support = group.contacts.filter(contact => !tippedGroups.has(contact.obstacle.group));
      const lostSupport = group.contacts.find(contact => tippedGroups.has(contact.obstacle.group));
      let tip;
      if (support.length) {
        const {center, y} = massCenters.get(group);
        tip = tippingPose(group, support, center);
        if (!tip && acceleration) {
          const floor = Math.max(...support.map(contact => contact.y));
          const height = Math.max(0, y + group.offset - floor);
          // At the peak, horizontal ground acceleration moves the effective load line.
          const shift = height * acceleration;
          const direction = unit([1, .38]);
          tip = tippingPose(group, support, add(center, mul(direction, shift))) ??
            tippingPose(group, support, sub(center, mul(direction, shift)));
        }
      } else if (lostSupport) {
        tip = {...tippedGroups.get(lostSupport.obstacle.group), drop: group.offset};
      }
      if (tip) {
        tippedGroups.set(group, tip);
        tipped += group.members.length;
      }
      for (const {piece} of group.members) {
        const [centerX, centerZ] = massCenters.get(group).center;
        poses[piece.id] = tip || {drop: group.offset, ...(acceleration ? {rockPivot: [centerX, Math.max(...support.map(contact => contact.y), 0), centerZ]} : {})};
        if (tip) continue;
        const landed = {...piece, y: piece.y + group.offset};
        stable.push(landed);
        if (table) {
          const onFloor = support.some(contact => contact.body.piece.id === piece.id && contact.obstacle.piece === tableFloor);
          floorContacts.set(piece.id, onFloor ? floorBearings(landed) : []);
        }
      }
    }
    for (const group of falling) {
      for (const {piece} of group.members) poses[piece.id] = {drop: group.sink, lost: true};
    }

    const total = Math.round(loads.reduce((sum, load) => sum + load.mass, 0) * 100) / 100;
    const stableLoads = contactLoads.filter(load => !poses[load.target.piece.id].lost).map(load => ({
      ...load, target: {...load.target, y: load.target.y + poses[load.target.piece.id].drop}
    }));
    const contacts = table ? floorContacts : new Map(stable.map(piece => [piece.id, supportContacts(piece)]));
    const connections = nails.filter(j => contacts.has(j.a) && contacts.has(j.b));
    const components = connectedComponents(stable, connections, contacts);
    const supported = [...components.values()].some(component => component.banks.size >= (table ? 1 : 2));
    const imported = !table && state.pieces.some(isStlBridge);
    const result = stableLoads.length || supported
      ? analyze({pieces: stable, nails: connections, loads: stableLoads}, contacts, table)
      : {passed: false, movement: {}, peak: 0, sag: 0, limit: null, cause: table ? "The design lost its support on the floor." : imported
        ? `${bearingRequirement} In Build, select the STL and choose Fit across supports.`
        : `No connected timber spans both supports. ${bearingRequirement}`};
    const lostContact = contactLoads.find(load => poses[load.target.piece.id].lost);
    const fallenCount = state.pieces.length - stable.length;
    if (lostContact || loads.some(load => !load.placement)) {
      result.passed = false;
      result.critical = lostContact?.target.piece.id;
      result.cause = poses[result.critical]?.angle
        ? !table && lostContact?.target.piece.stl
          ? "The imported bridge tipped. Check that both ends rest on the supports and try centring the weights."
          : "A loaded piece tipped past its support."
        : !table && lostContact?.target.piece.stl
          ? `The imported bridge could not support the weight. ${bearingRequirement}`
          : "A weight fell when its support gave way.";
      result.limit = null;
    }
    if (table && fallenCount) {
      result.passed = false;
      result.cause = tipped
        ? acceleration ? "The design tipped during the shaking." : "Part of the design tipped under gravity and load."
        : "Part of the design lost its support.";
    }
    const {twist, maxTwist} = table ? {twist: {}, maxTwist: 0} : bridgeTwist(stable, stableLoads, connections, contacts, components);
    const loadTargets = Object.fromEntries(loads.map(({id, placement}) => {
      if (!placement) return [id, null];
      const supports = placement.contacts.map(({piece, x, y, z, share}) => ({id: piece.id, x, y, z, share}));
      const main = supports.reduce((best, support) => support.share > best.share ? support : best);
      return [id, {id: main.id, y: placement.y, z: placement.z, width: placement.width, supports}];
    }));
    return {...result, total, poses, twist, maxTwist, loadTargets, tipped, fallen: fallenCount, acceleration, workshop: table ? "table" : "bridge"};
  }

  function bridgeTwist(pieces, loads, nails, contacts, components) {
    const modeled = new Map();
    const twist = {};
    let maxTwist = 0;
    for (const piece of pieces) {
      const component = components.get(piece.id);
      if (component.banks.size !== 2) continue;
      if (!modeled.has(component)) modeled.set(component, []);
      modeled.get(component).push(piece);
    }
    for (const members of modeled.values()) {
      const ids = new Set(members.map(piece => piece.id));
      const groupLoads = loads.filter(load => ids.has(load.target.piece.id));
      if (!groupLoads.length) continue;
      const bearings = members.filter(piece => contacts.get(piece.id).length);
      const centerZ = bearings.reduce((sum, piece) => sum + piece.z, 0) / bearings.length;
      const reinforcement = nails.reduce((sum, joint) => sum + (ids.has(joint.a) ? joint.count : 0), 0);
      const torsion = members.reduce((sum, p) => {
        if (isStlBridge(p)) return sum + (stlSection(p, 0)?.inertia ?? 0) * .5;
        const a = Math.max(p.w, p.h);
        const b = Math.min(p.w, p.h);
        const j = a * b ** 3 * (1 / 3 - .21 * (b / a) * (1 - (b / a) ** 4 / 12));
        return sum + j * timberFraction(p) * basis(p)[0][0] ** 2 * Math.min(1, p.l / gapSpan);
      }, 0);
      const stiffness = Math.max(850 * metresPerUnit ** 3,
        pine.shearModulus * torsion * metresPerUnit ** 3 / gapSpan + 45 * reinforcement * metresPerUnit ** 2);
      const moments = groupLoads.map(load => ({x: load.x, value: load.mass * gravity * (load.z - centerZ) * metresPerUnit / stiffness}));
      const profile = {centerZ, moments};
      for (const piece of members) twist[piece.id] = profile;
      for (let x = -halfGap; x <= halfGap; x += gapSpan / 40) maxTwist = Math.max(maxTwist, Math.abs(twistAngle(profile, x)));
    }
    return {twist, maxTwist};
  }

  function twistAngle(profile, x) {
    if (!profile) return 0;
    const effect = profile.moments.reduce((sum, load) => sum + load.value * Math.max(0, 1 - Math.abs(x - load.x) / 8), 0);
    const envelope = Math.max(0, 1 - (x / halfGap) ** 2);
    return clamp(effect * envelope, -.34, .34);
  }

  function jointPoint(a, b) {
    const am = mesh(a);
    const bm = mesh(b);
    let sa = 0;
    let sb = 0;
    // Alternating closest-point projections locate the overlap along both members.
    for (let i = 0; i < 12; i++) {
      sa = clamp(dot(sub(add(bm.center, mul(bm.axes[0], sb)), am.center), am.axes[0]), -a.l / 2, a.l / 2);
      sb = clamp(dot(sub(add(am.center, mul(am.axes[0], sa)), bm.center), bm.axes[0]), -b.l / 2, b.l / 2);
    }
    const pa = add(am.center, mul(am.axes[0], sa));
    const pb = add(bm.center, mul(bm.axes[0], sb));
    return {sa, sb, point: mul(add(pa, pb), .5)};
  }

  function surfaceAt(piece, x, z) {
    if (piece.stl) return stlSurfaceAt(piece, x, z);
    const {vertices, faces, normals} = mesh(piece);
    let highest = null;
    faces.forEach((face, index) => {
      const n = normals[index];
      if (n[1] < .18) return;
      const ref = vertices[face[0]];
      const y = ref[1] - (n[0] * (x - ref[0]) + n[2] * (z - ref[2])) / n[1];
      const point = [x, y, z];
      const inside = face.every((v, i) => {
        const start = vertices[v];
        const end = vertices[face[(i + 1) % face.length]];
        return dot(cross(sub(end, start), sub(point, start)), n) >= -1e-6;
      });
      if (inside && (highest === null || y > highest)) highest = y;
    });
    return highest;
  }

  function topAt(pieces, x, z) {
    let result = null;
    for (const piece of pieces) {
      let y = surfaceAt(piece, x, z);
      if (y === null && isStlBridge(piece)) {
        // A weight's base can overlap a slat even when its centre is in the gap.
        for (const [dx, dz] of [[.16, 0], [-.16, 0], [0, .16], [0, -.16]]) {
          const surface = surfaceAt(piece, x + dx, z + dz);
          if (surface !== null && (y === null || surface > y)) y = surface;
        }
      }
      if (y !== null && (!result || result.y < y)) result = {y, piece};
    }
    return result;
  }

  function weightBands(pieces, x) {
    const bands = [];
    function addBand(piece, first, second) {
      const [a, b] = first[2] <= second[2] ? [first, second] : [second, first];
      if (b[2] - a[2] > 1e-8) bands.push({piece, left: a[2], right: b[2], a: a[1], b: b[1]});
    }
    function cut(piece, points) {
      if (!points.some(v => v[0] >= x) || !points.some(v => v[0] <= x)) return;
      const hits = [];
      points.forEach((a, i) => {
        const b = points[(i + 1) % points.length];
        if (a[0] === x) {
          hits.push(a);
          if (b[0] === x) addBand(piece, a, b);
        } else if ((a[0] < x && b[0] > x) || (a[0] > x && b[0] < x)) {
          hits.push(add(a, mul(sub(b, a), (x - a[0]) / (b[0] - a[0]))));
        }
      });
      if (hits.length === 2) addBand(piece, ...hits);
    }
    for (const piece of pieces) {
      if (piece.stl) {
        const {vertices, bounds} = stlGeometry(piece);
        if (x < bounds[0] || x > bounds[1]) continue;
        for (let i = 0; i < vertices.length; i += 3) {
          const a = vertices[i];
          const b = vertices[i + 1];
          const c = vertices[i + 2];
          if (x < Math.min(a[0], b[0], c[0]) || x > Math.max(a[0], b[0], c[0])) continue;
          cut(piece, [a, b, c]);
        }
      } else {
        const {vertices, faces} = mesh(piece);
        const [lo, hi] = extent(vertices, [1, 0, 0]);
        if (x < lo || x > hi) continue;
        faces.forEach(face => cut(piece, face.map(i => vertices[i])));
      }
    }
    return bands;
  }

  function weightPlacement(pieces, load) {
    if (load.footprint === "compact") {
      const top = topAt(pieces, load.x, load.z);
      return top && {y: top.y, z: load.z, contacts: [{...top, x: load.x, z: load.z, share: 1}]};
    }
    let x = load.x;
    let bands = weightBands(pieces, x);
    // The plate can reach a nearby board when its centre falls in a narrow deck gap.
    for (const offset of [-.16, .16]) {
      if (bands.length) break;
      x = load.x + offset;
      bands = weightBands(pieces, x);
    }
    if (!bands.length) return null;
    let left = Infinity;
    let right = -Infinity;
    let y = -Infinity;
    for (const band of bands) {
      left = Math.min(left, band.left);
      right = Math.max(right, band.right);
      y = Math.max(y, band.a, band.b);
    }
    const level = y - fromMillimetres(.5);
    const events = new Map();
    function event(position) {
      if (!events.has(position)) events.set(position, {start: [], end: []});
      return events.get(position);
    }
    for (const band of bands) {
      if (Math.max(band.a, band.b) < level) continue;
      const z = band.a === band.b ? band.left : band.left + (band.right - band.left) * (level - band.a) / (band.b - band.a);
      const start = band.a < level ? z : band.left;
      const end = band.b < level ? z : band.right;
      if (end - start <= 1e-8) continue;
      event(start).start.push(band);
      event(end).end.push(band);
    }
    const divisions = 8;
    for (let i = 1; i < divisions; i++) event(left + (right - left) * i / divisions);
    const active = new Set();
    const contributions = new Map();
    const edges = [...events.keys()].sort((a, b) => a - b);
    let widthInContact = 0;
    for (let i = 0; i < edges.length - 1; i++) {
      const boundary = edges[i];
      events.get(boundary).end.forEach(band => active.delete(band));
      events.get(boundary).start.forEach(band => active.add(band));
      const width = edges[i + 1] - boundary;
      const z = boundary + width / 2;
      let winner;
      let top = -Infinity;
      for (const band of active) {
        const height = band.a + (band.b - band.a) * (z - band.left) / (band.right - band.left);
        if (height > top) {
          winner = band;
          top = height;
        }
      }
      if (!winner) continue;
      const column = Math.floor(divisions * (z - left) / (right - left));
      const key = `${winner.piece.id}:${column}`;
      const contribution = contributions.get(key) ?? {piece: winner.piece, width: 0, height: 0, moment: 0};
      contribution.width += width;
      contribution.height += top * width;
      contribution.moment += z * width;
      contributions.set(key, contribution);
      widthInContact += width;
    }
    if (!widthInContact) return null;
    const contacts = [...contributions.values()].map(contact => ({
      piece: contact.piece, x, y: contact.height / contact.width,
      z: contact.moment / contact.width, share: contact.width / widthInContact
    }));
    return {y, z: (left + right) / 2, width: right - left, contacts};
  }

  function example() {
    const pieces = [];
    const nails = [];
    let next = 1;
    function piece(kind, options) {
      const p = {id: next++, kind, ...presets[kind], ...options};
      pieces.push(p);
      return p;
    }
    function nail(a, b, count = 8) {
      if (touching(a, b)) nails.push({a: a.id, b: b.id, count});
    }
    const exampleLengthScale = stlFitLength / 11.6;
    const runners = [-1.10, 1.10].map(z => piece("beam", {x: 0, y: .14, z, l: stlFitLength, h: .36, w: .31}));
    for (let i = 0; i < 18; i++) {
      const board = piece("deck", {x: (i - 8.5) * .63 * exampleLengthScale, y: .35, z: 0, w: .63 * exampleLengthScale, h: .10, l: 3.05});
      runners.forEach(runner => nail(runner, board, 4));
    }
    for (const runner of runners) {
      const x = [-5.68, -2.82, 0, 2.82, 5.68].map(value => value * exampleLengthScale);
      const y = [.27, 1.94, .27, 1.94, .27];
      const z = runner.z;
      const top = piece("beam", {x: 0, y: 1.94, z, l: 5.84 * exampleLengthScale, h: .26, w: .25});
      const braces = x.slice(1).map((end, i) => {
        const dx = end - x[i];
        const dy = y[i + 1] - y[i];
        const brace = piece("brace", {x: (x[i] + end) / 2, y: (y[i] + y[i + 1]) / 2, z, l: Math.hypot(dx, dy) + .14, rz: Math.atan2(dy, dx) * 180 / Math.PI});
        nail(runner, brace);
        nail(top, brace);
        return brace;
      });
      for (let i = 1; i < braces.length; i++) nail(braces[i - 1], braces[i]);
    }
    return {pieces, nails, loads: [], next, selected: null};
  }

  function exampleTable() {
    const design = blank();
    const legX = 3.5;
    const legZ = 2.2;
    const leg = tablePresets.beam;
    const apron = {...leg, name: "Apron rail", h: .55, w: .44, y: leg.l - .55 / 2, rz: 0, color: "#ae7547"};
    function addPiece(kind, settings) {
      const piece = {...tablePresets[kind], ...settings, kind, id: design.next++};
      design.pieces.push(piece);
      return piece;
    }
    function nailTo(piece, candidates) {
      for (const other of candidates) {
        if (touching(other, piece)) design.nails.push({a: other.id, b: piece.id, count: 4});
      }
    }
    const legs = [-legX, legX].flatMap(x => [-legZ, legZ]
      .map(z => addPiece("beam", {x, y: leg.l / 2, z})));
    const rails = [
      ...[-legZ, legZ].map(z => addPiece("beam", {...apron, x: 0, z, l: 2 * legX - leg.h})),
      ...[-legX, legX].map(x => addPiece("beam", {...apron, x, z: 0, l: 2 * legZ - leg.w, ry: 90}))
    ];
    rails.forEach(rail => nailTo(rail, legs));
    for (const [i, color] of ["#d69e65", "#dfad76", "#dba36a", "#d39b62"].entries()) {
      const board = addPiece("deck", {name: "Tabletop board", x: (i - 1.5) * 2, y: leg.l + .18, z: 0,
        l: tablePresets.deck.w, w: 2, h: .36, ry: 90, color});
      nailTo(board, rails);
    }
    return design;
  }

  function blank() {
    return {pieces: [], nails: [], loads: [], next: 1, selected: null};
  }

  function structureBounds(pieces) {
    if (!pieces.length) return null;
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (const piece of pieces) {
      const {vertices} = piece.stl ? stlGeometry(piece) : mesh(piece);
      for (const point of vertices) for (let i = 0; i < 3; i++) {
        low[i] = Math.min(low[i], point[i]);
        high[i] = Math.max(high[i], point[i]);
      }
    }
    return {low, high, pivot: [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2]};
  }

  function scaleStructure(state, pivot, factor) {
    const scale = (value, axis) => pivot[axis] + (value - pivot[axis]) * factor;
    const position = body => ({x: scale(body.x, 0), z: scale(body.z, 2),
      ...(Number.isFinite(body.y) ? {y: scale(body.y, 1)} : {})});
    return {
      ...state,
      pieces: state.pieces.map(piece => ({...piece, ...position(piece), l: piece.l * factor, w: piece.w * factor, h: piece.h * factor})),
      loads: state.loads.map(load => ({
        ...load, ...position(load), ...(Number.isFinite(load.width) ? {width: load.width * factor} : {})
      }))
    };
  }

  function connectedComponents(pieces, joints, contacts) {
    const graph = new Map(pieces.map(p => [p.id, []]));
    joints.forEach(j => {
      graph.get(j.a).push(j.b);
      graph.get(j.b).push(j.a);
    });
    const components = new Map();
    for (const piece of pieces) {
      if (components.has(piece.id)) continue;
      const component = {banks: new Set()};
      const queue = [piece.id];
      components.set(piece.id, component);
      for (const id of queue) {
        contacts.get(id).forEach(c => component.banks.add(c.bank));
        graph.get(id).forEach(neighbor => {
          if (components.has(neighbor)) return;
          queue.push(neighbor);
          components.set(neighbor, component);
        });
      }
    }
    return components;
  }

  function supportContacts(piece) {
    if (isStlBridge(piece)) return banks.flatMap(bank => {
      const hit = stlBearing(piece, bank);
      return hit && hit.overlap >= minimumBearing - 1e-7 && Math.abs(hit.bottom) <= .065 ? [{bank: bank.id, s: hit.x - piece.x}] : [];
    });
    const {vertices, axes, center} = mesh(piece);
    const [left, right] = extent(vertices, [1, 0, 0]);
    return banks.flatMap(bank => {
      // Supports react at their top. A beam below the support cannot hang from its side.
      if (Math.max(...vertices.map(v => v[1])) < -.02 || !touching(piece, bank, .065)) return [];
      const start = Math.max(left, bank.x - bank.l / 2);
      const end = Math.min(right, bank.x + bank.l / 2);
      if (end - start < minimumBearing - 1e-7) return [];
      const target = [(start + end) / 2, 0, clamp(piece.z, -2.28, 2.28)];
      const s = clamp(dot(sub(target, center), axes[0]), -piece.l / 2, piece.l / 2);
      return [{bank: bank.id, s}];
    });
  }

  function floorBearings(piece) {
    const vertices = piece.stl ? stlGeometry(piece).vertices : mesh(piece).vertices;
    const lowest = vertices.reduce((min, point) => Math.min(min, point[1]), Infinity);
    const axis = basis(piece)[0];
    const center = [piece.x, piece.y, piece.z];
    const local = vertices.filter(point => point[1] <= lowest + .02).map(point => dot(sub(point, center), axis));
    return [...new Set([Math.min(...local), Math.max(...local)])]
      .map(s => ({bank: tableFloor.id, s: clamp(s, -piece.l / 2, piece.l / 2)}));
  }

  function solve(edges, fixed, force) {
    const count = force.length;
    const stiffness = new Float64Array(count).fill(.015);
    fixed.forEach(i => { stiffness[i] = 1e11; });
    const diagonal = stiffness.slice();
    edges.forEach(({a, b, axial, flex, axis}) => {
      for (let i = 0; i < 3; i++) {
        const value = flex + (axial - flex) * axis[i] ** 2;
        diagonal[a + i] += value;
        diagonal[b + i] += value;
      }
    });
    const output = new Float64Array(count);
    const residual = Float64Array.from(force);
    const direction = residual.map((v, i) => v / diagonal[i]);
    const applied = new Float64Array(count);
    let error = residual.reduce((sum, r, i) => sum + r * direction[i], 0);
    const tolerance = Math.max(1e-14, error * 1e-11);
    for (let iter = 0; iter < Math.min(1800, count * 7) && error > tolerance; iter++) {
      for (let i = 0; i < count; i++) applied[i] = stiffness[i] * direction[i];
      edges.forEach(({a, b, axial, flex, axis}) => {
        const dx = direction[b] - direction[a];
        const dy = direction[b + 1] - direction[a + 1];
        const dz = direction[b + 2] - direction[a + 2];
        const onAxis = (axial - flex) * (dx * axis[0] + dy * axis[1] + dz * axis[2]);
        const rx = flex * dx + onAxis * axis[0];
        const ry = flex * dy + onAxis * axis[1];
        const rz = flex * dz + onAxis * axis[2];
        applied[a] -= rx; applied[b] += rx;
        applied[a + 1] -= ry; applied[b + 1] += ry;
        applied[a + 2] -= rz; applied[b + 2] += rz;
      });
      const step = error / direction.reduce((sum, d, i) => sum + d * applied[i], 0);
      let nextError = 0;
      for (let i = 0; i < count; i++) {
        output[i] += step * direction[i];
        residual[i] -= step * applied[i];
        nextError += residual[i] ** 2 / diagonal[i];
      }
      const ratio = nextError / error;
      for (let i = 0; i < count; i++) direction[i] = residual[i] / diagonal[i] + ratio * direction[i];
      error = nextError;
    }
    return output;
  }

  function analyze(state, contacts, table) {
    const byId = new Map(state.pieces.map(p => [p.id, p]));
    const joints = state.nails.filter(j => byId.has(j.a) && byId.has(j.b) && touching(byId.get(j.a), byId.get(j.b)));
    const components = connectedComponents(state.pieces, joints, contacts);
    const loadNodes = state.loads.map(load => ({...load, target: load.wide
      ? {...load.target, piece: byId.get(load.target.piece.id)}
      : topAt(state.pieces, load.x, load.z)}));
    const total = state.loads.reduce((sum, load) => sum + load.mass, 0);
    const supported = piece => components.get(piece.id).banks.size >= (table ? 1 : 2);
    const unsupported = loadNodes.find(load => !load.target || !supported(load.target.piece));
    if (unsupported) {
      const cause = table ? "A loaded piece has no nailed path to the floor." : unsupported.target?.piece.stl
        ? `${bearingRequirement} In Build, select the STL and choose Fit across supports.`
        : unsupported.target ? `A loaded piece has no nailed path to both supports. ${bearingRequirement}` : "A weight is hanging over an empty part of the span.";
      return {passed: false, cause,
        total, limit: 0, peak: 0, sag: 0, movement: {}, critical: unsupported.target?.piece.id};
    }

    const participating = state.pieces.filter(supported);
    const worldSpans = {};
    const points = new Map(participating.map(p => {
      if (table || !isStlBridge(p)) return [p.id, [-p.l / 2, p.l / 2]];
      const [lo, hi] = stlGeometry(p).bounds;
      const span = {start: lo - p.x, end: hi - p.x, length: hi - lo};
      worldSpans[p.id] = span;
      return [p.id, Array.from({length: 17}, (_, i) => span.start + span.length * i / 16)];
    }));
    const marks = joints.filter(j => points.has(j.a)).map(j => ({...j, ...jointPoint(byId.get(j.a), byId.get(j.b))}));
    marks.forEach(j => {
      for (const end of ["a", "b"]) {
        const id = j[end];
        const span = worldSpans[id];
        if (span) j["s" + end] = clamp(j.point[0] - byId.get(id).x, span.start, span.end);
        points.get(id).push(j["s" + end]);
      }
    });
    participating.forEach(p => contacts.get(p.id).forEach(c => points.get(p.id).push(c.s)));
    loadNodes.forEach(load => {
      const p = load.target.piece;
      const span = worldSpans[p.id];
      load.s = span ? clamp(load.x - p.x, span.start, span.end)
        : clamp(dot(sub([load.x, load.target.y, load.z], [p.x, p.y, p.z]), basis(p)[0]), -p.l / 2, p.l / 2);
      points.get(p.id).push(load.s);
    });
    const nodes = new Map();
    const edges = [];
    const fixed = [];
    let count = 0;
    let gap;
    const nodeAt = (id, s) => nodes.get(id).reduce((closest, node) => Math.abs(node.s - s) < Math.abs(closest.s - s) ? node : closest).index;
    participating.forEach(p => {
      const positions = points.get(p.id).sort((a, b) => a - b);
      const span = worldSpans[p.id];
      // Merge nearby marks while always retaining a representative node.
      const merged = [positions[0]];
      const minSpacing = Math.min(.018, (span?.length ?? p.l) / 4);
      for (const s of positions) if (s - merged.at(-1) >= minSpacing) merged.push(s);
      const members = merged.map(s => {
        const node = {s, index: count};
        count += 3;
        return node;
      });
      nodes.set(p.id, members);
      const [axis, vertical, lateral] = basis(p);
      const proportion = timberFraction(p);
      const area = p.w * p.h * proportion;
      const hInertia = p.w * p.h ** 3 / 12 * proportion;
      const wInertia = p.h * p.w ** 3 / 12 * proportion;
      const projection = vertical[1] ** 2 + lateral[1] ** 2;
      const inertia = projection > 1e-6 ? (hInertia * vertical[1] ** 2 + wInertia * lateral[1] ** 2) / projection : Math.min(hInertia, wInertia);
      const size = Math.max(.002, Math.abs(vertical[1]) * p.h + Math.abs(lateral[1]) * p.w);
      for (let i = 1; i < members.length; i++) {
        const a = members[i - 1];
        const b = members[i];
        const distance = b.s - a.s;
        const middle = (a.s + b.s) / 2;
        const section = span ? stlSection(p, middle) : {area, inertia, size};
        if (!section && Math.abs(middle + p.x) < halfGap) gap = p.id;
        const properties = section || {area: 1e-7, inertia: 1e-11, size: .002};
        const spanLength = span?.length ?? p.l;
        const start = span?.start ?? -p.l / 2;
        const end = span?.end ?? p.l / 2;
        edges.push({a: a.index, b: b.index, axis: span ? [1, 0, 0] : axis, id: p.id,
          // The solver uses workplane displacement and physical force in newtons.
          axial: pine.elasticity * properties.area * metresPerUnit ** 2 / distance,
          flex: pine.elasticity * 12 * properties.inertia * metresPerUnit ** 2 / (spanLength ** 2 * distance),
          area: properties.area * metresPerUnit ** 2, inertia: properties.inertia * metresPerUnit ** 4,
          size: properties.size * metresPerUnit, span: spanLength * metresPerUnit,
          arm: Math.max(.15, Math.min(middle - start, end - middle)) * metresPerUnit,
          selfWeight: span ? (section?.area ?? 0) * distance * pine.density * metresPerUnit ** 3 * gravity : 0});
      }
      contacts.get(p.id).forEach(c => {
        const index = nodeAt(p.id, c.s);
        fixed.push(index, index + 1, index + 2);
      });
    });
    marks.forEach(j => {
      const stiffness = nail.stiffness * j.count * metresPerUnit;
      edges.push({a: nodeAt(j.a, j.sa), b: nodeAt(j.b, j.sb), axial: stiffness, flex: stiffness, axis: [1, 0, 0], joint: j});
    });
    const force = new Float64Array(count);
    for (const edge of edges) {
      if (!edge.selfWeight) continue;
      force[edge.a + 1] -= edge.selfWeight / 2;
      force[edge.b + 1] -= edge.selfWeight / 2;
    }
    participating.forEach(p => {
      if (worldSpans[p.id]) return;
      const samples = nodes.get(p.id);
      const loadPerMetre = pineMass(p) * gravity / p.l;
      for (let i = 1; i < samples.length; i++) {
        const halfSegment = loadPerMetre * (samples[i].s - samples[i - 1].s) / 2;
        force[samples[i - 1].index + 1] -= halfSegment;
        force[samples[i].index + 1] -= halfSegment;
      }
    });
    loadNodes.forEach(load => { force[nodeAt(load.target.piece.id, load.s) + 1] -= load.mass * gravity; });
    const movement = {};
    const displacement = solve(edges, fixed, force);
    nodes.forEach((list, id) => { movement[id] = list.map(({s, index}) => ({s, y: displacement[index + 1]})); });
    const sag = Math.max(0, ...Object.values(movement).flatMap(samples => samples.map(sample => -sample.y)));
    let peak = sag / .32;
    let cause = table ? "The table bends too far under this load." : "The bridge bends too far under this load.";
    let critical = loadNodes[0]?.target.piece.id;
    let failedJoint;
    for (const edge of edges) {
      const delta = [0, 1, 2].map(i => displacement[edge.b + i] - displacement[edge.a + i]);
      const along = dot(delta, edge.axis);
      const transverse = length(sub(delta, mul(edge.axis, along))) * edge.flex;
      const score = edge.joint
        ? length(delta) * edge.flex / (nail.capacity * edge.joint.count)
        : Math.max(1.5 * transverse / (pine.shear * edge.area),
          Math.abs(along * edge.axial) / ((along < 0 ? pine.compression : pine.tension) * edge.area)
          + transverse * Math.min(edge.span / 3, edge.arm) * (edge.size / 2) / (pine.bending * edge.inertia));
      if (score <= peak) continue;
      peak = score;
      critical = edge.id ?? edge.joint.a;
      failedJoint = edge.joint;
      cause = edge.joint ? "A nailed joint gives way." : worldSpans[edge.id]
        ? "The imported bridge is overstressed."
        : `A ${byId.get(edge.id).name.toLowerCase()} is overstressed.`;
    }
    if (gap !== undefined) {
      peak = Math.max(peak, 1.01);
      cause = "The imported bridge has a gap in its shape between the supports.";
      critical = gap;
    }
    return {passed: peak <= 1, total, peak, movement, worldSpans, critical, failedJoint, cause, sag: sag * metresPerUnit};
  }

  window.BridgeModel = {add, sub, mul, dot, cross, length, unit, clamp, presets, tablePresets, shapes, banks, tableFloor, waterLevel, gravity, pine, pineMass, metresPerUnit, toMillimetres, fromMillimetres, millimetres, gapSpan, minimumBearing, sawKerf, minLength, splitPiece, cutSection, timberProfile, worldPoint, basis, mesh, stlGeometry, isStlBridge, fitStlBridge, stlFitLength, touching, bottom, twistAngle, jointPoint, topAt, surfaceAt, weightPlacement, structureBounds, scaleStructure, example, exampleTable, blank, simulate};
})();
