(() => {
  "use strict";

  const maxFaces = 10000;
  const maxSceneFaces = 24000;
  const maxBytes = 5 * 1024 * 1024;
  const units = {mm: .001, cm: .01, m: 1, in: .0254};
  const decoded = new WeakMap();
  const number = "[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?";
  const coordinate = `(${number})\\s+(${number})\\s+(${number})`;
  const vertex = `vertex\\s+${coordinate}`;
  const facet = new RegExp(`\\s*facet(?:\\s+normal\\s+${number}\\s+${number}\\s+${number})?\\s+outer\\s+loop\\s+${vertex}\\s+${vertex}\\s+${vertex}\\s+endloop\\s+endfacet`, "igy");

  function checkCount(count) {
    if (count > maxFaces) throw new Error(`This STL has more than ${maxFaces.toLocaleString("en-AU")} triangles. Simplify it in your CAD app and try again.`);
  }

  function readSolids(buffer) {
    const view = new DataView(buffer);
    if (buffer.byteLength >= 84) {
      const count = view.getUint32(80, true);
      if (84 + count * 50 === buffer.byteLength) {
        checkCount(count);
        return [Array.from({length: count}, (_, i) => Array.from({length: 9}, (_, j) => view.getFloat32(96 + i * 50 + j * 4, true)))];
      }
    }

    const input = new TextDecoder().decode(buffer).trim();
    const solids = [];
    let end = 0;
    let count = 0;
    const blocks = /^[\t ]*solid\b[^\r\n]*\r?\n([\s\S]*?)^[\t ]*endsolid\b[^\r\n]*$/gim;
    for (const block of input.matchAll(blocks)) {
      if (input.slice(end, block.index).trim()) break;
      end = block.index + block[0].length;
      const body = block[1].trim();
      const faces = [];
      facet.lastIndex = 0;
      while (facet.lastIndex < body.length) {
        const match = facet.exec(body);
        if (!match) throw new Error("An STL triangle is incomplete. Re-export the file from your CAD app.");
        faces.push(match.slice(1).map(Number));
        checkCount(++count);
      }
      if (faces.length) solids.push(faces);
    }
    if (!end || input.slice(end).trim()) throw new Error("This file is not a complete binary or ASCII STL.");
    return solids;
  }

  function parse(buffer) {
    if (buffer.byteLength > maxBytes) throw new Error("Choose an STL file no larger than 5 MB.");
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    const solids = readSolids(buffer).map(faces => faces.filter(face => {
      if (!face.every(Number.isFinite)) throw new Error("The STL contains an invalid vertex coordinate.");
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = face;
      const [u, v, w] = [bx - ax, by - ay, bz - az];
      const [x, y, z] = [cx - ax, cy - ay, cz - az];
      if (!Math.hypot(v * z - w * y, w * x - u * z, u * y - v * x)) return false;
      face.forEach((value, i) => {
        min[i % 3] = Math.min(min[i % 3], value);
        max[i % 3] = Math.max(max[i % 3], value);
      });
      return true;
    })).filter(faces => faces.length);
    const solidEnds = [];
    const faces = [];
    for (const solid of solids) {
      faces.push(...solid);
      solidEnds.push(faces.length);
    }
    if (!faces.length) throw new Error("This STL does not contain any usable triangles.");
    const sizes = max.map((value, i) => value - min[i]);
    if (sizes.some(size => size <= 0 || !Number.isFinite(size))) throw new Error("The model needs length, width, and height. Give any flat surfaces thickness before exporting.");
    const normalised = new Float32Array(faces.length * 9);
    faces.forEach((face, i) => face.forEach((value, j) => {
      normalised[i * 9 + j] = (value - min[j % 3]) / sizes[j % 3] - .5;
    }));
    return {sizes, normalised, count: faces.length, solidEnds};
  }

  function dimensions(asset, unit, up) {
    const [x, y, z] = asset.sizes.map(value => value * units[unit]);
    return up === "z" ? {l: x, h: z, w: y} : {l: x, h: y, w: z};
  }

  function encode(asset, up, fileName) {
    const oriented = asset.normalised.slice();
    if (up === "z") {
      for (let i = 0; i < oriented.length; i += 3) {
        const y = oriented[i + 1];
        oriented[i + 1] = oriented[i + 2];
        oriented[i + 2] = -y;
      }
    }
    const bytes = new Uint8Array(oriented.buffer);
    let data = "";
    for (let i = 0; i < bytes.length; i += 24576) data += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)));
    const assetRecord = {data, count: asset.count, fileName: fileName.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 100)};
    if (asset.solidEnds?.length > 1) assetRecord.solidEnds = asset.solidEnds;
    decoded.set(assetRecord, oriented);
    return assetRecord;
  }

  function coordinates(asset) {
    if (!decoded.has(asset)) {
      const bytes = Uint8Array.from(atob(asset.data), char => char.charCodeAt(0));
      decoded.set(asset, new Float32Array(bytes.buffer));
    }
    return decoded.get(asset);
  }

  window.BridgeSTL = {parse, dimensions, encode, coordinates, maxBytes, maxSceneFaces};
})();
