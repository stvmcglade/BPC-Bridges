(() => {
  "use strict";
  const M = window.BridgeModel;
  const {add, sub, mul, dot, cross, clamp, mesh} = M;
  const cube = (x, y, z, l, h, w) => ({x, y, z, l, h, w, shape: "square"});
  const iso = {yaw: .48, pitch: .56};
  const views = {iso, side: {yaw: 0, pitch: 0}, top: {yaw: 0, pitch: Math.PI / 2}};
  const average = points => mul(points.reduce(add, [0, 0, 0]), 1 / points.length);
  const progress = (time, start, end) => clamp((time - start) / (end - start), 0, 1);
  const bridgeOrigin = [0, -.22, 0];
  const tableOrigin = [0, 2.45, 0];
  function rotateAround(point, pivot, axis, angle) {
    if (!angle) return point;
    const v = sub(point, pivot);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return add(pivot, add(add(mul(v, cos), mul(cross(axis, v), sin)), mul(axis, dot(axis, v) * (1 - cos))));
  }
  const scaled = (hex, factor) => {
    const num = Number.parseInt(hex.slice(1), 16);
    const rgb = [num >> 16, (num >> 8) & 255, num & 255].map(n => Math.round(clamp(n * factor, 0, 255)));
    return `rgb(${rgb.join(",")})`;
  };

  function polygon(ctx, points) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
    ctx.closePath();
  }

  function clipAlongPiece(vertices, boundary, direction) {
    const output = [];
    vertices.forEach((vertex, index) => {
      const next = vertices[(index + 1) % vertices.length];
      const start = (vertex.local[0] - boundary) * direction;
      const end = (next.local[0] - boundary) * direction;
      if (start >= 0) output.push(vertex);
      if ((start > 0 && end < 0) || (start < 0 && end > 0)) {
        const ratio = start / (start - end);
        output.push({local: add(vertex.local, mul(sub(next.local, vertex.local), ratio)),
          world: add(vertex.world, mul(sub(next.world, vertex.world), ratio))});
      }
    });
    return output;
  }

  const stlStrips = new WeakMap();

  function splitStlAt(face, slice, axis) {
    const before = [];
    const after = [];
    face.forEach((point, i) => {
      const next = face[(i + 1) % face.length];
      const a = point[axis] - slice;
      const b = next[axis] - slice;
      if (a <= 0) before.push(point);
      if (a >= 0) after.push(point);
      if ((a < 0 && b > 0) || (a > 0 && b < 0)) {
        const ratio = a / (a - b);
        const edge = add(point, mul(sub(next, point), ratio));
        edge[axis] = slice;
        before.push(edge);
        after.push(edge);
      }
    });
    return [before, after];
  }

  function stlSpanFaces(model, samples, origin, axis, vertical) {
    const cached = stlStrips.get(model);
    if (cached && cached.samples === samples && cached.vertical === vertical) return cached.faces;
    // Split only the render mesh so broad, flat STL faces can follow the computed profile.
    const cuts = samples?.map(sample => origin + sample.s) ?? [];
    function strips(face, cuts, axis) {
      const result = [];
      let remaining = face;
      const values = face.map(point => point[axis]);
      const start = Math.min(...values);
      const end = Math.max(...values);
      for (const slice of cuts) {
        if (slice <= start + 1e-8) continue;
        if (slice >= end - 1e-8) break;
        const [strip, next] = splitStlAt(remaining, slice, axis);
        result.push(strip);
        remaining = next;
      }
      result.push(remaining);
      return result;
    }
    const faces = [];
    for (let i = 0; i < model.vertices.length; i += 3) {
      for (const face of strips(model.vertices.slice(i, i + 3), cuts, axis)) {
        if (vertical) faces.push(...strips(face, vertical, 1));
        else faces.push(face);
      }
    }
    stlStrips.set(model, {samples, vertical, faces});
    return faces;
  }

  function woodGrain(ctx, face, color, strength) {
    const {screen, local} = face;
    if (screen.length !== 4) return;
    const isLong = Math.abs(local[0][0] - local[1][0]) > Math.abs(local[1][0] - local[2][0]);
    if (Math.max(...local.map(p => p[0])) - Math.min(...local.map(p => p[0])) < .32) return;
    const order = isLong ? screen : [screen[1], screen[2], screen[3], screen[0]];
    ctx.save();
    polygon(ctx, screen);
    ctx.clip();
    for (let i = 0; i < 5; i++) {
      const t = (i + .65) / 5.7;
      const a = add(mul(order[0], 1 - t), mul(order[3], t));
      const b = add(mul(order[1], 1 - t), mul(order[2], t));
      const d = sub(b, a);
      const s = Math.sin(i * 2.55 + (face.piece?.id || 0) * 9.11);
      ctx.strokeStyle = scaled(color, strength * (i % 3 === 0 ? 1.34 : .68));
      ctx.globalAlpha = i % 3 === 0 ? .3 : .21;
      ctx.lineWidth = i % 2 === 0 ? .65 : 1;
      ctx.beginPath();
      ctx.moveTo(a[0] + d[0] * .025, a[1] + d[1] * .025);
      ctx.bezierCurveTo(a[0] + .31 * d[0], a[1] + .31 * d[1] + 2.7 * s,
        a[0] + .68 * d[0], a[1] + .68 * d[1] - 1.6 * s, b[0] - d[0] * .025, b[1] - d[1] * .025);
      ctx.stroke();
    }
    ctx.restore();
  }

  function thumbnail(canvas, kind, presets = M.presets) {
    const ctx = canvas.getContext("2d");
    const info = presets[kind];
    const piece = info
      ? {...cube(0, 0, 0, 2.6, kind === "deck" ? .25 : kind === "gusset" ? 1.35 : .52, kind === "deck" ? 1.24 : .6), shape: info.shape, rz: kind === "brace" ? 22 : 0, ry: 8}
      : cube(0, 0, 0, 1.58, .72, 1.58);
    const geometry = mesh(piece);
    const eye = M.unit([.52, .74, 1]);
    const right = M.unit([1, 0, -.52]);
    const up = cross(eye, right);
    const scale = 26;
    const color = info ? info.color : kind === "5" ? "#658075" : kind === "10" ? "#596c7d" : "#776a86";
    ctx.fillStyle = "#3025141b";
    ctx.beginPath();
    ctx.ellipse(47, 59, 34, 6, -.10, 0, Math.PI * 2);
    ctx.fill();
    geometry.faces.forEach((face, i) => {
      const n = geometry.normals[i];
      if (dot(n, eye) <= 0) return;
      const screen = face.map(id => {
        const v = geometry.vertices[id];
        return [47 + dot(v, right) * scale, 40 - dot(v, up) * scale];
      });
      polygon(ctx, screen);
      const strength = .83 + Math.max(0, n[1]) * .29 + n[0] * .1;
      ctx.fillStyle = scaled(color, strength);
      ctx.fill();
      ctx.strokeStyle = scaled(color, strength * .78);
      ctx.stroke();
      if (info) woodGrain(ctx, {screen, local: face.map(id => geometry.local[id])}, color, strength);
    });
    if (!info) {
      ctx.fillStyle = "#fff";
      ctx.font = "bold 17px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(kind, 47, 45);
    }
  }

  class Scene {
    constructor(canvas, data, {manual = false} = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", manual ? {willReadFrequently: true} : undefined);
      this.data = data;
      this.manual = manual;
      this.camera = {...iso, zoom: 1, mode: "iso", panX: 0, panY: 0};
      this.liftCenter = null;
      this.rotateCenter = null;
      this.faces = [];
      this.pending = false;
      this.previousResult = null;
      this.origin = bridgeOrigin;
      this.start = 0;
      if (!manual) {
        this.reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
        new ResizeObserver(() => this.request()).observe(canvas);
        this.request();
      }
    }

    request() {
      if (this.manual || this.pending) return;
      this.pending = true;
      requestAnimationFrame(time => {
        this.pending = false;
        this.draw(time);
      });
    }

    view(mode) {
      this.camera = {...views[mode], zoom: this.camera.zoom, mode, panX: 0, panY: 0};
      this.request();
    }

    orbit(dx, dy) {
      this.camera.mode = "iso";
      this.camera.yaw -= dx * .009;
      this.camera.pitch = clamp(this.camera.pitch + dy * .009, -.2, 1.51);
      this.request();
    }

    pan(dx, dy) {
      this.camera.panX += dx;
      this.camera.panY += dy;
      this.request();
    }

    zoom(amount) {
      this.camera.zoom = clamp(this.camera.zoom * amount, .68, 2.65);
      this.request();
    }

    fit(piece = null) {
      const currentScale = this.scale / this.camera.zoom;
      this.camera.zoom = piece ? clamp(Math.min(this.width, this.height) * .47 / (Math.max(piece.l, piece.h, piece.w) * currentScale), .68, 2.65) : 1;
      const center = piece ? sub([piece.x, piece.y, piece.z], this.origin) : [0, 0, 0];
      this.camera.panX = -dot(center, this.right) * currentScale * this.camera.zoom;
      this.camera.panY = dot(center, this.up) * currentScale * this.camera.zoom;
      this.request();
    }

    baseScale(width, height) {
      return Math.min((width - (width < 500 ? 43 : 77)) / 15.7, (height - 65) / 9.8);
    }

    fitExport(pieces, width, height) {
      const {yaw, pitch} = this.camera;
      const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
      const eye = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
      const up = cross(eye, right);
      const table = this.data().workshop === "table";
      this.origin = table ? tableOrigin : bridgeOrigin;
      const points = (table ? (pieces.length ? pieces : [M.tableFloor]) : [...M.banks, ...pieces]).flatMap(piece => mesh(piece).vertices);
      const axes = [right, up].map(axis => {
        const values = points.map(point => dot(sub(point, this.origin), axis));
        return [Math.min(...values), Math.max(...values)];
      });
      const scale = Math.min(width * .84 / (axes[0][1] - axes[0][0]), height * .68 / (axes[1][1] - axes[1][0]));
      this.camera.zoom = scale / this.baseScale(width, height);
      this.camera.panX = -(axes[0][0] + axes[0][1]) * scale / 2;
      this.camera.panY = (axes[1][0] + axes[1][1]) * scale / 2;
    }

    project(point) {
      const vector = sub(point, this.origin);
      return [this.width * .5 + this.camera.panX + dot(vector, this.right) * this.scale, this.height * .50 + this.camera.panY - dot(vector, this.up) * this.scale, dot(vector, this.eye)];
    }

    ray(x, y) {
      return add(this.origin, add(mul(this.right, (x - this.width * .5 - this.camera.panX) / this.scale), mul(this.up, (this.height * .5 + this.camera.panY - y) / this.scale)));
    }

    onPlane(x, y, axis, value) {
      if (Math.abs(this.eye[axis]) < .02) return null;
      const origin = this.ray(x, y);
      return add(origin, mul(this.eye, (value - origin[axis]) / this.eye[axis]));
    }

    pick(x, y, {skipPiece, skipWeights = false, topOnly = false} = {}) {
      const origin = this.ray(x, y);
      let hit = null;
      for (const face of this.faces) {
        if (face.ghost || face.sinking || (face.piece && face.piece.id === skipPiece) || (skipWeights && face.load)) continue;
        if (!face.piece && !face.load && !face.bank) continue;
        if (topOnly && face.normal[1] <= .18) continue;
        if (face.bounds && (x < face.bounds[0] || x > face.bounds[1] || y < face.bounds[2] || y > face.bounds[3])) continue;
        const divisor = dot(face.normal, this.eye);
        if (divisor <= .00001) continue;
        const depth = dot(face.normal, sub(face.world[0], origin)) / divisor;
        if (hit && hit.depth >= depth) continue;
        const point = add(origin, mul(this.eye, depth));
        const inside = face.world.every((start, i) => {
          const end = face.world[(i + 1) % face.world.length];
          return dot(cross(sub(end, start), sub(point, start)), face.normal) >= -1e-5;
        });
        if (inside) hit = {point, depth, piece: face.piece, load: face.load, bank: face.bank, top: face.normal[1] > .18};
      }
      return hit;
    }

    line(a, b, color, width = 1) {
      const ctx = this.ctx;
      const [x, y] = this.project(a);
      const [ex, ey] = this.project(b);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }

    floor(table) {
      const ctx = this.ctx;
      const background = ctx.createRadialGradient(this.width * .53, this.height * .44, 0, this.width * .54, this.height * .50, Math.max(this.width, this.height) * .67);
      background.addColorStop(0, "#284b40");
      background.addColorStop(1, "#0e2422");
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, this.width, this.height);
      if (this.camera.mode === "side") {
        for (let x = -16; x <= 16; x++) this.line([x, -9, 0], [x, 9, 0], "#9fbdb021");
        for (let y = -9; y <= 9; y++) this.line([-16, y, 0], [16, y, 0], "#9fbdb021");
        return;
      }
      const level = table ? -.25 : -1.77;
      const floor = [[-39, level, -39], [-39, level, 39], [39, level, 39], [39, level, -39]].map(v => this.project(v));
      polygon(ctx, floor);
      ctx.fillStyle = "#a2c7a309";
      ctx.fill();
      for (let i = -25; i <= 25; i++) {
        const color = i % 5 === 0 ? "#86a7953a" : "#86a79527";
        this.line([i, level, -30], [i, level, 30], color);
        this.line([-30, level, i], [30, level, i], color);
      }
      if (table) return;
      const edge = M.gapSpan / 2;
      const water = [[-edge, M.waterLevel, -2.42], [-edge, M.waterLevel, 2.42], [edge, M.waterLevel, 2.42], [edge, M.waterLevel, -2.42]];
      const projected = water.map(v => this.project(v));
      polygon(ctx, projected);
      const fill = ctx.createLinearGradient(0, Math.min(...projected.map(p => p[1])), 0, Math.max(...projected.map(p => p[1])) + 1);
      fill.addColorStop(0, "#315c56");
      fill.addColorStop(1, "#3b716b");
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = "#7faf9a54";
      ctx.stroke();
      for (let i = 0; i < 47; i++) {
        const x = -edge + .14 + ((i * 4751) % 970) / 970 * (2 * edge - .3);
        const z = -2.29 + ((i * 2999) % 440) / 100;
        this.line([x, -1.635, z], [Math.min(edge - .05, x + .17 + ((i * 79) % 81) / 100), -1.635, z], i % 4 === 0 ? "#a4c9b066" : "#8bb6a93a");
      }
    }

    displacement(values, s, magnification, component = "y") {
      if (!values?.length) return 0;
      const after = values.findIndex(v => v.s >= s);
      let y = values[after === -1 ? values.length - 1 : after][component];
      if (after > 0) {
        const a = values[after - 1];
        const b = values[after];
        y = a[component] + (b[component] - a[component]) * (s - a.s) / (b.s - a.s);
      }
      return clamp(y * magnification, -1.3, .5);
    }

    testMotion(piece, result, elapsed, quake = null) {
      if (!result) return null;
      if (result.acceleration && !quake) quake = M.quakeFrame(result.acceleration, elapsed);
      const shake = quake?.offset ?? [0, 0, 0];
      const pose = result.poses[piece.id];
      const fallTime = pose?.drop ? clamp(Math.sqrt(2 * Math.abs(pose.drop) * M.metresPerUnit / M.gravity) * 1000, 150, 1000) : 0;
      const fallTimeFraction = fallTime ? progress(elapsed, 0, fallTime) : 1;
      const drop = (pose?.drop || 0) * fallTimeFraction ** 2;
      const table = result.workshop === "table";
      const tipStart = Math.max(pose?.time ?? 140, fallTime);
      const tip = pose?.angle ? progress(elapsed, tipStart, tipStart + 820) : 0;
      const tilt = (pose?.angle || 0) * tip ** 2;
      const sinking = pose?.lost || false;
      const opacity = !sinking || (table && pose?.angle) ? 1 : 1 - progress(pose.angle ? tip : fallTimeFraction, .73, 1);
      const flex = 1 - (1 - progress(elapsed, 300, 1050)) ** 3;
      const tabletop = result.tableFlex?.[piece.id];
      const sway = result.tableSway?.[piece.id];
      const seismic = result.seismicMovement?.[piece.id];
      const steered = (quake?.inertia ?? 0) * 8;
      const failure = result.failure;
      const brokenHere = failure?.id === piece.id;
      const breakTime = failure ? clamp(elapsed - failure.time, 0, 2000) : 0;
      const fallingDistance = M.gravity * (breakTime / 1000) ** 2 / (2 * M.metresPerUnit);
      const breakDirection = Math.sign(failure?.inertia || 1);
      const brokenDrop = Math.min(pose?.breakDrop ?? 0, fallingDistance);
      const values = tabletop?.values ?? result.movement[piece.id];
      const profile = result.twist[piece.id];
      const axis = M.basis(piece)[0];
      const center = [piece.x, piece.y, piece.z];
      const spansWater = result.worldSpans?.[piece.id];
      const spanAxis = tabletop?.axis ?? 0;
      const spanOrigin = tabletop?.origin ?? (spansWater ? piece.x : undefined);
      const flexingStl = spanOrigin !== undefined && flex > 0 && values?.length > 1 && !pose?.angle;
      const sag = spanOrigin !== undefined && values ? Math.max(...values.map(value => Math.abs(value.y))) : 0;
      // Scale the entire curve together to make small deflections visible without flattening the peak.
      const magnification = sag ? Math.min(500, 5 / Math.sqrt(sag), 1.25 / sag) : 12;
      const collapse = tabletop?.failed && (!quake || brokenHere && failure.plane === undefined)
        ? quake ? progress(breakTime, 0, 620) ** 2 : progress(elapsed, 950, 1740) ** 2 : 0;
      const fold = brokenHere && breakTime > 0 && failure.station !== undefined;
      const stations = seismic && !piece.stl ? seismic : values;
      return {sinking, opacity, values: stations, spanOrigin, spanAxis, flexingStl, vertical: sway?.slices,
        transform: (point, s = spanOrigin === undefined ? dot(sub(point, center), axis) : point[spanAxis] - spanOrigin) => {
          let moved = [point[0], point[1] + drop, point[2]];
          if (pose?.angle && tilt) {
            moved = rotateAround(moved, pose.pivot, pose.axis, tilt);
            if (!table) moved[1] -= 1.65 * progress(tip, .65, 1) ** 2;
            return add(moved, shake);
          }
          const roll = M.twistAngle(profile, spansWater ? spanOrigin + s : point[0]);
          if (roll) moved = rotateAround(moved, [moved[0], .26, profile.centerZ], [1, 0, 0], clamp(roll * 16, -.34, .34) * flex);
          const bend = this.displacement(values, s, magnification) * flex;
          if (sway) {
            const rise = clamp((point[1] - sway.base) / sway.height, 0, 1);
            moved = add(moved, mul(M.shakeDirection, clamp(sway.drift * steered, -1.6, 1.6) * rise ** 2 * (3 - rise) / 2));
          } else if (seismic) {
            const local = spanOrigin === undefined ? s : dot(sub(point, center), axis);
            moved = add(moved, ["x", "y", "z"].map(component => this.displacement(seismic, local, steered, component)));
          }
          if (tabletop) {
            const height = Math.max(0, point[1] - tabletop.base);
            const rise = clamp(height / tabletop.depth, 0, 1);
            const overloadShape = collapse && sag ? -this.displacement(values, s, 1 / sag) : 0;
            const permanentBend = collapse * overloadShape * tabletop.depth * .62;
            moved[1] += Math.max(-height, (bend - permanentBend) * rise);
          } else moved[1] += bend;
          if (brokenHere && breakTime > 0 && sway && failure.plane !== undefined) {
            const rise = clamp((point[1] - failure.plane) / Math.max(.01, sway.base + sway.height - failure.plane), 0, 1);
            const slide = progress(breakTime, 0, 630) ** 2 * sway.height * .45 * rise;
            moved = add(moved, mul(M.shakeDirection, slide * breakDirection));
            moved[1] -= Math.min(fallingDistance * rise, Math.max(0, moved[1]) * .86 * rise);
          } else if (fold && brokenDrop < .004) {
            const fraction = clamp((s - failure.station) / Math.max(.01, piece.l / 2 - failure.station), 0, 1);
            const fold = progress(breakTime, 0, 540) ** 2 * fraction * Math.min(piece.l * .27, 1.6);
            const across = M.unit(sub(M.shakeDirection, mul(axis, dot(axis, M.shakeDirection))));
            moved = add(moved, mul(across, fold * breakDirection));
            moved[1] -= Math.min(fold * .38, Math.max(0, moved[1]));
          }
          moved[1] -= brokenDrop;
          return add(moved, shake);
        }
      };
    }

    collect(object, options = {}) {
      if (object.stl) {
        this.collectStl(object, options);
        return;
      }
      const geometry = mesh(object);
      geometry.faces.forEach(face => {
        const vertices = face.map(i => ({local: geometry.local[i], world: geometry.vertices[i]}));
        const min = Math.min(...vertices.map(v => v.local[0]));
        const max = Math.max(...vertices.map(v => v.local[0]));
        const cuts = options.values?.map(v => v.s).filter(s => s > min + .02 && s < max - .02) || [];
        const intervals = [min, ...cuts, max];
        for (let i = 1; i < intervals.length; i++) {
          const section = cuts.length ? clipAlongPiece(clipAlongPiece(vertices, intervals[i - 1], 1), intervals[i], -1) : vertices;
          if (section.length < 3) continue;
          const local = section.map(v => v.local);
          const world = section.map(v => options.transform ? options.transform(v.world, v.local[0]) : v.world);
          const normal = M.unit(cross(sub(world[1], world[0]), sub(world[2], world[0])));
          if (dot(normal, this.eye) < .005) continue;
          const screen = world.map(point => this.project(point));
          const depth = this.project(average(world))[2];
          this.faces.push({...options, normal, screen, world, local, depth, segmented: cuts.length > 0});
        }
      });
    }

    collectStl(piece, options) {
      const model = M.stlGeometry(piece);
      if (options.flexingStl || options.vertical) {
        const moved = new Map();
        for (const face of stlSpanFaces(model, options.flexingStl ? options.values : null, options.spanOrigin, options.spanAxis, options.vertical)) {
          const world = face.map(point => {
            if (!moved.has(point)) moved.set(point, options.transform(point));
            return moved.get(point);
          });
          this.collectStlFace(world, options);
        }
        return;
      }
      const vertices = options.transform
        ? model.vertices.map((point, i) => options.transform(point, options.spanOrigin === undefined ? model.local[i][0] : undefined))
        : model.vertices;
      for (let i = 0; i < vertices.length; i += 3) {
        this.collectStlFace(vertices.slice(i, i + 3), options);
      }
    }

    collectStlFace(world, options) {
      let normal = M.unit(cross(sub(world[1], world[0]), sub(world.at(-1), world[0])));
      const facing = dot(normal, this.eye);
      if (Math.abs(facing) < .005) return;
      if (facing < 0) {
        normal = mul(normal, -1);
        world.reverse();
      }
      const screen = world.map(point => this.project(point));
      const xs = screen.map(point => point[0]);
      const ys = screen.map(point => point[1]);
      const bounds = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const depth = screen.reduce((sum, point) => sum + point[2], 0) / screen.length;
      this.faces.push({...options, imported: true, normal, screen, world, bounds, depth});
    }

    paintFace(face, data) {
      const ctx = this.ctx;
      const n = face.normal;
      const shade = .83 + n[1] * .24 - n[0] * .13 - n[2] * .035;
      const selected = data.selected === face.piece?.id;
      const pin = data.pin === face.piece?.id;
      const critical = face.piece && data.result && !data.result.passed && data.result.critical === face.piece.id;
      const highlighted = critical || selected || pin || face.ghost;
      const color = critical ? "#c76c51" : face.color;
      ctx.save();
      if (face.ghost) ctx.globalAlpha = .8;
      if (face.sinking) ctx.globalAlpha = face.opacity;
      polygon(ctx, face.screen);
      ctx.fillStyle = scaled(color, selected && face.imported ? shade * 1.12 : shade);
      ctx.fill();
      if (face.imported) {
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = .56;
        ctx.stroke();
        ctx.restore();
        return;
      }
      if (face.piece) woodGrain(ctx, face, color, shade);
      ctx.strokeStyle = highlighted ? (critical ? "#ffc285" : "#e4f5a6") : scaled(color, face.segmented ? shade : shade * .69);
      ctx.lineWidth = highlighted ? 1.25 : .66;
      ctx.stroke();
      ctx.restore();
    }

    collectWeight(load, y, extra = {}) {
      const {size, height} = M.weightSize(load.mass);
      const color = load.mass <= 5 ? "#8caa96" : load.mass <= 10 ? "#819aa7" : "#aa92b5";
      this.collect(cube(load.x, y + height / 2, load.z, size, height, load.width ?? size), {color, load, ...extra});
      this.collect(cube(load.x, y + height + .057, load.z, size * .47, .114, .16), {color: "#455b57", load, ...extra});
      return height;
    }

    weightMotion(load, placement, motions, quake = false) {
      const main = motions.get(placement?.id);
      if (!main) return null;
      const contactMotion = (motion, point, x, z) => motion.transform(point, motion.spanOrigin === undefined
        ? undefined : (motion.spanAxis === 2 ? z : x) - motion.spanOrigin);
      const supports = placement.width && placement.supports?.filter(contact => motions.has(contact.id) && !motions.get(contact.id).sinking);
      if (supports?.length > 1 && (!quake || supports.some(contact => contact.id !== placement.id))) {
        const left = supports.reduce((a, b) => a.z < b.z ? a : b);
        const right = supports.reduce((a, b) => a.z > b.z ? a : b);
        if (right.z - left.z > .02) {
          const a = [left.x, left.y, left.z];
          const b = [right.x, right.y, right.z];
          const movedA = contactMotion(motions.get(left.id), a, left.x, left.z);
          const movedB = contactMotion(motions.get(right.id), b, right.x, right.z);
          const ratio = clamp((load.z - left.z) / (right.z - left.z), 0, 1);
          const delta = add(mul(sub(movedA, a), 1 - ratio), mul(sub(movedB, b), ratio));
          const angle = Math.atan2(b[1] - a[1], b[2] - a[2]) - Math.atan2(movedB[1] - movedA[1], movedB[2] - movedA[2]);
          return point => add(rotateAround(point, [load.x, placement.y, load.z], [1, 0, 0], angle), delta);
        }
      }
      if (quake) {
        const anchor = [load.x, placement.y, load.z];
        const moved = contactMotion(main, anchor, load.x, load.z);
        const x = M.unit(sub(contactMotion(main, add(anchor, [.075, 0, 0]), load.x + .075, load.z), moved));
        const zGuess = sub(contactMotion(main, add(anchor, [0, 0, .075]), load.x, load.z + .075), moved);
        const y = M.unit(cross(zGuess, x));
        const z = cross(x, y);
        return point => add(moved, point.reduce((delta, value, i) => add(delta, mul([x, y, z][i], value - anchor[i])), [0, 0, 0]));
      }
      return point => contactMotion(main, point, load.x, load.z);
    }

    dimension(label = `${M.millimetres(M.gapSpan)} mm gap`) {
      const ctx = this.ctx;
      const side = this.camera.mode === "side";
      const behind = !side && this.eye[2] < 0;
      const z = side ? 0 : behind ? -3.02 : 3.02;
      const y = side ? -.91 : -1.71;
      const tint = "#a4c0a4";
      const edge = M.gapSpan / 2;
      this.line([-edge, y, z], [edge, y, z], "#a7c2a678");
      [-edge, edge].forEach(x => {
        if (side) this.line([x, y - .12, z], [x, y + .12, z], tint);
        else this.line([x, y, z - .17], [x, y, z + .17], tint);
      });
      const [x, labelY] = this.project([0, y, z]);
      if (x < 0 || x > this.width || labelY < 12 || labelY > this.height - 12) return;
      ctx.font = "bold 11px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#1b3831";
      ctx.beginPath();
      const width = ctx.measureText(label).width + 16;
      ctx.roundRect(x - width / 2, labelY - 10, width, 20, 5);
      ctx.fill();
      ctx.fillStyle = "#d2e2c8";
      ctx.fillText(label, x, labelY + 4);
      return [x, labelY, width / 2];
    }

    liftHit(x, y) {
      return this.liftCenter && Math.hypot(x - this.liftCenter[0], y - this.liftCenter[1]) <= 15;
    }

    rotateHit(x, y) {
      return this.rotateCenter && Math.hypot(x - this.rotateCenter[0], y - this.rotateCenter[1]) <= 14;
    }

    selectionGuide(data) {
      this.liftCenter = null;
      this.rotateCenter = null;
      const p = data.held?.piece ?? data.pieces.find(piece => piece.id === data.selected);
      this.scaleHandle = null;
      if (data.scaling) {
        this.structureScaleGuide(data.pieces);
        return;
      }
      if (!p || (!data.held?.piece && p.id !== data.selected)) return;
      const ctx = this.ctx;
      const geometry = mesh(p);
      const projected = geometry.vertices.map(vertex => this.project(vertex));
      const [cx, cy] = this.project([p.x, p.y, p.z]);
      if (cx < 0 || cx > this.width || cy < 0 || cy > this.height) return;
      const min = Math.min(...projected.map(v => v[1]));
      const max = Math.max(...projected.map(v => v[1]));
      const label = `L ${M.millimetres(p.l)} · W ${M.millimetres(p.w)} · H ${M.millimetres(p.h)} mm`;
      ctx.font = "bold 11px Arial, sans-serif";
      const width = ctx.measureText(label).width + 16;
      const x = clamp(cx, width / 2 + 4, this.width - width / 2 - 4);
      const y = clamp(max + 14, 16, this.height - 43);
      ctx.beginPath();
      ctx.roundRect(x - width / 2, y - 10, width, 20, 6);
      ctx.fillStyle = "#142f29ed";
      ctx.fill();
      ctx.strokeStyle = "#8fba81";
      ctx.lineWidth = .8;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillStyle = "#e7f4d8";
      ctx.fillText(label, x, y + 4);

      if (data.showHandles && !data.held) {
        const handleX = clamp(cx, 65, this.width - 39);
        const handleY = clamp(min - 22, 16, this.height - 28);
        this.liftCenter = [handleX - 15, handleY];
        this.rotateCenter = [handleX + 15, handleY];
        const [hx, hy] = this.liftCenter;
        ctx.beginPath();
        ctx.moveTo(cx, Math.max(min, hy + 9));
        ctx.lineTo(hx, hy);
        ctx.strokeStyle = "#dcf59e";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(hx, hy, 11, 0, 2 * Math.PI);
        ctx.fillStyle = "#d9ef9e";
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(hx, hy + 5);
        ctx.lineTo(hx, hy - 5);
        ctx.moveTo(hx - 3.5, hy - 1.5);
        ctx.lineTo(hx, hy - 5);
        ctx.lineTo(hx + 3.5, hy - 1.5);
        ctx.strokeStyle = "#233a28";
        ctx.stroke();

        const [rx, ry] = this.rotateCenter;
        ctx.beginPath();
        ctx.arc(rx, ry, 11, 0, 2 * Math.PI);
        ctx.fillStyle = data.rotating ? "#d9ef9e" : "#eef6dc";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(rx, ry, 4.7, -.58, 4.95);
        ctx.moveTo(rx + 1.2, ry - 7);
        ctx.lineTo(rx + 1.2, ry - 4.55);
        ctx.lineTo(rx - 1.2, ry - 4);
        ctx.strokeStyle = "#233a28";
        ctx.stroke();
      }

      if (data.cutDistance !== null) {
        const corners = M.cutSection(p, data.cutDistance).map(v => this.project(v));
        if (corners.length) {
          polygon(ctx, corners);
          ctx.fillStyle = "#f0c07155";
          ctx.fill();
          ctx.strokeStyle = "#ffce92";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        const [endX, endY] = this.project(M.worldPoint(p, [-p.l / 2, 0, 0]));
        ctx.beginPath();
        ctx.arc(endX, endY, 3.5, 0, 2 * Math.PI);
        ctx.fillStyle = "#ffe1a9";
        ctx.fill();
        ctx.fillText("0 mm", endX, endY - 7);
      }
    }

    structureScaleGuide(pieces) {
      const bounds = M.structureBounds(pieces);
      if (!bounds) return;
      const [a, b] = [bounds.low, bounds.high];
      const corners = [a[0], b[0]].flatMap(x => [a[1], b[1]].flatMap(y => [a[2], b[2]].map(z => this.project([x, y, z]))));
      const xs = corners.map(point => point[0]);
      const ys = corners.map(point => point[1]);
      const left = clamp(Math.min(...xs) - 9, 6, this.width - 30);
      const right = clamp(Math.max(...xs) + 9, left + 15, this.width - 11);
      const top = clamp(Math.min(...ys) - 9, 11, this.height - 26);
      const bottom = clamp(Math.max(...ys) + 9, top + 15, this.height - 8);
      this.scaleHandle = {x: right, y: top, pivot: bounds.pivot};
      const ctx = this.ctx;
      ctx.save();
      ctx.strokeStyle = "#d9ef9e";
      ctx.lineWidth = 1.3;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(left, top, right - left, bottom - top);
      ctx.setLineDash([]);
      ctx.fillStyle = "#d9ef9e";
      ctx.beginPath();
      ctx.roundRect(right - 10, top - 10, 20, 20, 4);
      ctx.fill();
      ctx.strokeStyle = "#244139";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(right - 4, top + 4);
      ctx.lineTo(right + 4, top - 4);
      ctx.moveTo(right - 4, top);
      ctx.lineTo(right - 4, top + 4);
      ctx.lineTo(right, top + 4);
      ctx.moveTo(right, top - 4);
      ctx.lineTo(right + 4, top - 4);
      ctx.lineTo(right + 4, top);
      ctx.stroke();
      ctx.restore();
    }

    drawJoints(data, motion, elapsed) {
      const ctx = this.ctx;
      const pieces = new Map(data.pieces.map(p => [p.id, p]));
      data.nails.forEach(joint => {
        const a = pieces.get(joint.a);
        const b = pieces.get(joint.b);
        if (!a || !b || (motion.get(a.id)?.opacity ?? 1) < .55) return;
        const {sa, point} = M.jointPoint(a, b);
        const isDeck = a.kind === "deck" || b.kind === "deck";
        const deck = a.kind === "deck" ? a : b;
        if (isDeck) {
          point[1] = M.surfaceAt(deck, point[0], point[2]) ?? point[1];
          point[1] += .018;
        } else {
          point[2] += (this.eye[2] >= 0 ? 1 : -1) * Math.max(a.w, b.w) * .51;
        }
        const [x, y, depth] = this.project(motion.get(a.id)?.transform(point, sa) ?? point);
        const hit = this.pick(x, y);
        if (hit && hit.depth - depth > .16) return;
        const failed = elapsed >= (data.result?.failure?.time ?? 0) ? data.result?.failedJoint : null;
        const critical = failed?.a === joint.a && failed?.b === joint.b && !data.result.passed;
        for (let i = 0; i < Math.min(3, joint.count); i++) {
          ctx.beginPath();
          ctx.ellipse(x + (i - (Math.min(3, joint.count) - 1) / 2) * 3.9, y, critical ? 2.75 : 1.55, critical ? 2.6 : 1.2, -.28, 0, 2 * Math.PI);
          ctx.fillStyle = critical ? "#ffd496" : "#c0c5ad";
          ctx.fill();
          ctx.strokeStyle = critical ? "#672b21" : "#4a5145";
          ctx.lineWidth = .75;
          ctx.stroke();
        }
      });
    }

    draw(time, frame = null) {
      const {canvas, ctx} = this;
      this.width = frame?.width ?? canvas.clientWidth;
      this.height = frame?.height ?? canvas.clientHeight;
      if (!this.width || !this.height) return;
      const ratio = frame ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(this.width * ratio);
      const h = Math.round(this.height * ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const {yaw, pitch, zoom} = this.camera;
      this.eye = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
      this.right = [Math.cos(yaw), 0, -Math.sin(yaw)];
      this.up = cross(this.eye, this.right);
      this.scale = this.baseScale(this.width, this.height) * zoom;
      const data = this.data();
      const table = data.workshop === "table";
      this.origin = table ? tableOrigin : bridgeOrigin;
      if (data.result !== this.previousResult) {
        this.start = time;
        this.previousResult = data.result;
      }
      const elapsed = frame?.elapsed ?? (data.result && !this.reducedMotion?.matches ? time - this.start : Infinity);
      const quake = data.result?.acceleration ? M.quakeFrame(data.result.acceleration, elapsed) : null;
      const shake = quake?.offset ?? [0, 0, 0];
      this.floor(table);
      this.faces = [];
      const labels = [];
      if (table) {
        const floor = M.tableFloor;
        this.collect({...floor, x: shake[0], z: shake[2]}, {color: "#627e72", bank: true});
        this.collect(cube(shake[0], -.30, shake[2], floor.l + .24, .16, floor.w + .24), {color: "#81988a", bank: true});
      } else M.banks.forEach(bank => {
        this.collect(cube(bank.x, -1.61, bank.z, 2.7, .29, 5.02), {color: "#829180", bank: true});
        this.collect(cube(bank.x, -.87, bank.z, 2.16, 1.37, 4.42), {color: "#aeb39b", bank: true});
        this.collect(cube(bank.x, -.14, bank.z, bank.l, .28, bank.w), {color: "#bac1a5", bank: true});
        for (const z of [-1.76, 1.76]) {
          this.collect(cube(bank.x, .012, z, 1.94, .024, .055), {color: "#677860", bank: true});
        }
        labels.push({bank});
      });
      const motion = new Map();
      for (const piece of data.pieces) {
        const movement = this.testMotion(piece, data.result, elapsed, quake);
        if (movement) motion.set(piece.id, movement);
        if (!movement || movement.opacity > 0) this.collect(piece, {piece, color: piece.color, ...movement});
      }
      const stack = new Map();
      data.loads.forEach(load => {
        const top = data.result ? data.result.loadTargets[load.id] : M.weightPlacement(data.pieces, load);
        const shown = {...load, z: top?.z ?? load.z, width: top?.width ?? load.width};
        const movement = motion.get(top?.id);
        const unsupported = data.result && !top;
        const fraction = unsupported ? progress(elapsed, 0, 800) : 0;
        const opacity = movement?.opacity ?? (1 - progress(fraction, .73, 1));
        if (opacity <= 0) return;
        const key = `${load.x},${shown.z}`;
        const offset = stack.get(key) || 0;
        const startY = top?.y ?? load.y ?? .5;
        const y = startY + offset - (unsupported ? Math.max(.25, startY - (table ? 0 : M.waterLevel) + .48) * fraction ** 2 : 0);
        const transform = this.weightMotion(shown, top, motion, !!quake);
        const height = this.collectWeight(shown, y, {transform, opacity, sinking: movement?.sinking || unsupported});
        stack.set(key, offset + height + .12);
        const point = [load.x, y + height + .27, shown.z];
        if (opacity > .65) labels.push({load, point: transform ? transform(point) : point});
      });
      if (data.held?.piece) {
        const {piece} = data.held;
        this.collect(piece, {piece, color: piece.color, ghost: true});
      }
      if (data.held?.load) this.collectWeight(data.held.load, data.held.y, {ghost: true});
      // From above, draw timber resting on the supports over their concrete caps.
      const layer = face => this.eye[1] >= 0 && !face.bank && face.world.every(point => point[1] >= -.07) ? 1 : 0;
      this.faces.forEach(face => { face.layer = layer(face); });
      this.faces.sort((a, b) => a.layer - b.layer || a.depth - b.depth).forEach(face => this.paintFace(face, data));
      this.drawJoints(data, motion, elapsed);
      this.dimensionBadge = table ? null : this.dimension(data.spanLabel);
      ctx.textAlign = "center";
      for (const label of labels) {
        if (label.bank) {
          if (this.camera.mode === "top" || this.width < 500) continue;
          const [x, y] = this.project([label.bank.x, .025, this.eye[2] < 0 ? -2.02 : 2.02]);
          ctx.fillStyle = "#374e40";
          ctx.font = "bold 8px Arial, sans-serif";
          ctx.fillText(label.bank.x < 0 ? "WEST SUPPORT" : "EAST SUPPORT", x, y + 2);
        } else {
          const [x, y] = this.project(label.point);
          ctx.font = "bold 10px Arial, sans-serif";
          ctx.fillStyle = data.selectedLoad === label.load.id ? "#d9ef9e" : "#edf4e8";
          ctx.beginPath();
          const labelWidth = Math.max(36, ctx.measureText(`${label.load.mass} kg`).width + 9);
          ctx.roundRect(x - labelWidth / 2, y - 12, labelWidth, 16, 4);
          ctx.fill();
          ctx.fillStyle = "#263e31";
          ctx.fillText(`${label.load.mass} kg`, x, y);
        }
      }
      if (!frame) this.selectionGuide(data);
      if (elapsed < (data.result?.acceleration ? M.quakeEnd + 1100 : 1820)) this.request();
    }
  }

  window.BridgeScene = {Scene, thumbnail};
})();
