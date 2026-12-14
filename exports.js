(() => {
  "use strict";

  const M = window.BridgeModel;
  const {Scene} = window.BridgeScene;
  const scripts = new Map();
  const colors = {ink: "#23382e", muted: "#51695c", line: "#dce7dc", tint: "#edf4e8", paper: "#ffffff", accent: "#d9ef9e"};
  const margin = 14;
  const right = 196;
  const usable = right - margin;

  function loadScript(path) {
    if (scripts.has(path)) return scripts.get(path);
    const loaded = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL(path, document.baseURI).href;
      script.onload = resolve;
      script.onerror = () => {
        scripts.delete(path);
        script.remove();
        reject(new Error(`Could not load ${path}`));
      };
      document.head.append(script);
    });
    scripts.set(path, loaded);
    return loaded;
  }

  function buildScene(trial, width, height) {
    const canvas = document.createElement("canvas");
    const data = {workshop: trial.workshop, pieces: trial.pieces, nails: trial.nails, loads: [], result: null, selected: null, cutDistance: null};
    const scene = new Scene(canvas, () => data, {manual: true});
    scene.fitExport(trial.pieces, width, height);
    return {scene, canvas, data, frame: {width, height}};
  }

  function testHeadline(result) {
    if (result.acceleration) return result.passed ? "Withstood shaking" : "Failed during shaking";
    if (result.total) return result.passed ? `Held ${result.total} kg` : `Failed at ${result.total} kg`;
    return result.passed ? "Held under its own weight" : "Failed under its own weight";
  }

  function videoOverlay(ctx, width, height, elapsed, result) {
    const outcome = elapsed >= (result.acceleration ? M.quakeEnd + 400 : 2020);
    const label = elapsed < 0 ? "Test setup" : outcome ? testHeadline(result)
      : result.acceleration ? `Shaking · ${result.acceleration} g peak` : "Gravity and load applied";
    ctx.save();
    ctx.fillStyle = "#112a25ee";
    ctx.fillRect(0, 0, width, 64);
    ctx.fillRect(0, height - 48, width, 48);
    ctx.fillStyle = colors.accent;
    ctx.font = "bold 13px Arial, sans-serif";
    ctx.fillText(result.workshop === "table" ? "TABLE WORKSHOP" : "BRIDGE WORKSHOP", 24, 25);
    ctx.fillStyle = "#f4f8ef";
    ctx.font = "bold 23px Arial, sans-serif";
    ctx.fillText(label, 24, 52);
    ctx.textAlign = "right";
    ctx.font = "bold 15px Arial, sans-serif";
    ctx.fillText(result.total ? result.acceleration
      ? `${result.total} kg applied · ${Math.round(result.total * M.gravity * result.acceleration)} N peak sideways`
      : `${result.total} kg applied · ${Math.round(result.total * M.gravity)} N down` : "Pine self-weight only", width - 24, 40);
    ctx.textAlign = "left";
    ctx.fillStyle = "#dcebdd";
    ctx.font = "bold 14px Arial, sans-serif";
    const description = outcome && !result.passed ? result.cause : "MGP10 radiata pine · Classroom simulation · Motion magnified";
    ctx.fillText(description, 24, height - 18);
    ctx.restore();
  }

  async function video(trial, onProgress) {
    await loadScript("./vendor/h264-mp4-encoder.js");
    const encoder = await window.HME.createH264MP4Encoder();
    const width = 960;
    const height = 544;
    const fps = 24;
    const frames = trial.result.acceleration ? 132 : 108;
    const {scene, data, frame} = buildScene(trial, width, height);
    data.loads = trial.loads;
    try {
      encoder.width = width;
      encoder.height = height;
      encoder.frameRate = fps;
      encoder.groupOfPictures = fps;
      encoder.kbps = 2800;
      encoder.speed = 7;
      encoder.initialize();
      for (let index = 0; index < frames; index++) {
        const elapsed = index * 1000 / fps - 620;
        data.result = elapsed >= 0 ? trial.result : null;
        scene.draw(index, {...frame, elapsed: Math.max(0, elapsed)});
        videoOverlay(scene.ctx, width, height, elapsed, trial.result);
        const pixels = scene.ctx.getImageData(0, 0, width, height).data;
        encoder.addFrameRgba(new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength));
        if (index % 6 === 0) {
          onProgress(Math.floor((index + 1) * 100 / frames));
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      encoder.finalize();
      const bytes = encoder.FS.readFile(encoder.outputFilename);
      if (bytes.length < 100 || String.fromCharCode(...bytes.subarray(4, 8)) !== "ftyp") throw new Error("The encoder did not produce an MP4 file.");
      return new Blob([bytes], {type: "video/mp4"});
    } finally {
      encoder.delete();
    }
  }

  function font(doc, size, color = colors.ink, style = "normal") {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(color);
  }

  function heading(doc, title, detail) {
    doc.setFillColor(colors.accent);
    doc.rect(margin, 13, 12, 2, "F");
    font(doc, 9, colors.muted, "bold");
    doc.text(doc.workshop === "table" ? "TABLE WORKSHOP" : "BRIDGE WORKSHOP", margin, 22);
    font(doc, 25, colors.ink, "bold");
    doc.text(title, margin, 35);
    font(doc, 10, colors.muted);
    const lines = doc.splitTextToSize(detail, usable);
    doc.text(lines, margin, 44);
    return 43 + lines.length * 4.5;
  }

  function table(doc, y, columns, rows) {
    const rowHeight = 6.25;
    const printRow = (row, index) => {
      const header = index === 0;
      if (header || index % 2) {
        doc.setFillColor(header ? "#dce9d9" : "#f4f7f2");
        doc.rect(margin, y, usable, rowHeight, "F");
      }
      font(doc, header ? 9 : 8.8, colors.ink, header ? "bold" : "normal");
      let x = margin;
      columns.forEach(([label, width, numeric], i) => {
        const value = header ? label : row[i];
        doc.text(String(value), numeric ? x + width - 2.5 : x + 2.5, y + 4.23, {align: numeric ? "right" : "left"});
        x += width;
      });
      y += rowHeight;
    };
    printRow(null, 0);
    rows.forEach((row, index) => printRow(row, index + 1));
  }

  function tablePages(doc, title, detail, columns, rows) {
    if (!rows.length) return;
    for (let offset = 0; offset < rows.length;) {
      doc.addPage();
      const header = offset ? `${title} (continued)` : title;
      const y = heading(doc, header, detail) + 4;
      const available = Math.floor((279 - y) / 6.25) - 1;
      table(doc, y, columns, rows.slice(offset, offset + available));
      offset += available;
    }
  }

  function printedDimensions(scale) {
    return value => Math.abs(M.toMillimetres(value / scale)) < .05 ? "0" : M.millimetres(value / scale);
  }

  function uniqueProfiles(pieces) {
    const profiles = new Map();
    const pieceIds = new Map();
    for (const piece of pieces) {
      if (piece.stl || piece.shape === "square") continue;
      const vertices = M.timberProfile(piece).map(([x, y]) => [x + piece.l / 2, y + piece.h / 2]);
      const key = JSON.stringify(vertices.map(point => point.map(value => +value.toFixed(7))));
      if (!profiles.has(key)) profiles.set(key, {id: `P${profiles.size + 1}`, vertices, length: piece.l, height: piece.h});
      pieceIds.set(piece.id, profiles.get(key).id);
    }
    return {profiles: [...profiles.values()], pieceIds};
  }

  function profilePages(doc, profiles, mm, scale) {
    for (let offset = 0; offset < profiles.length; offset += 6) {
      doc.addPage();
      const y = heading(doc, offset ? "Cut profiles (continued)" : "Cut profiles", `Dimensions in mm at 1:${scale}. Mark the points from the lower-left corner and cut this outline across the width listed in the cut list. Diagrams are schematic.`) + 5;
      profiles.slice(offset, offset + 6).forEach((profile, index) => {
        const x = margin + (index % 2) * 94;
        const top = y + Math.floor(index / 2) * 68;
        doc.setFillColor(colors.tint);
        doc.roundedRect(x, top, 88, 62, 2, 2, "F");
        font(doc, 12, colors.ink, "bold");
        doc.text(profile.id, x + 5, top + 8);
        const drawn = Math.min(73 / profile.length, 18 / profile.height);
        const vertices = profile.vertices.map(([a, b]) => [a * drawn, -b * drawn]);
        const lines = vertices.map((v, i) => M.sub(vertices[(i + 1) % vertices.length], v));
        doc.setDrawColor("#9b673c");
        doc.setFillColor("#ddbb86");
        doc.lines(lines, x + 6 + vertices[0][0], top + 30 + vertices[0][1], [1, 1], "FD", true);
        font(doc, 8.5, colors.ink);
        profile.vertices.forEach(([length, height], i) => {
          doc.text(`${i + 1}. (${mm(length)}, ${mm(height)})`, x + 5 + (i % 2) * 43, top + 38 + Math.floor(i / 2) * 4.4);
        });
      });
    }
  }

  function finishPages(doc) {
    const count = doc.getNumberOfPages();
    for (let page = 1; page <= count; page++) {
      doc.setPage(page);
      doc.setDrawColor(colors.line);
      doc.line(margin, 285, right, 285);
      font(doc, 8, colors.muted);
      doc.text(doc.workshop === "table" ? "Table Workshop / Pine table test" : "Bridge Workshop / Pine bridge load test", margin, 290);
      doc.text(`${page} / ${count}`, right, 290, {align: "right"});
    }
  }

  function labelParts(scene, pieces) {
    const ctx = scene.ctx;
    const occupied = scene.dimensionBadge ? [scene.dimensionBadge] : [];
    ctx.save();
    ctx.font = "bold 15px Arial, sans-serif";
    for (const piece of pieces) {
      const [x, y] = scene.project(piece.center);
      const id = String(piece.id);
      const half = Math.max(19, ctx.measureText(id).width / 2 + 8);
      let label;
      for (const offset of [26, 55, 84, 113, 142, 171]) {
        const candidates = [[x, y - offset], [x, y + offset], [x - offset, y - 20], [x + offset, y + 20]];
        label = candidates.find(([a, b]) => a > half + 6 && a < scene.width - half - 6 && b > 23 && b < scene.height - 23
          && occupied.every(([u, v, width]) => Math.abs(a - u) > half + width + 6 || Math.abs(b - v) > 26));
        if (label) break;
      }
      if (!label) continue;
      const [a, b] = label;
      occupied.push([a, b, half]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(a, b);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "#dae8ccbd";
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(a - half, b - 11, 2 * half, 22, 4);
      ctx.fillStyle = "#142f29";
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#eff9df";
      ctx.textAlign = "center";
      ctx.fillText(id, a, b + 5);
    }
    ctx.restore();
  }

  function assemblyViews(doc, trial, scale, partsByModel) {
    doc.addPage();
    heading(doc, "Assembly views", partsByModel.size
      ? "Piece numbers match the cut list. Labels such as 3.1 refer to individual parts of STL model 3."
      : trial.workshop === "table" ? "Piece numbers correspond to the cut list. The table rests on the test platform."
        : "Piece numbers correspond to the cut list. The base supports are at the ends of the span.");
    const {scene, canvas, data, frame} = buildScene(trial, 1320, 620);
    data.spanLabel = `${printedDimensions(scale)(M.gapSpan)} mm clear gap`;
    for (const [view, title, y] of [["top", "Top view", 61], ["side", "Side view", 168]]) {
      scene.view(view);
      scene.fitExport(trial.pieces, frame.width, frame.height);
      scene.draw(0, frame);
      const references = view === "top"
        ? trial.pieces.flatMap(piece => partsByModel.get(piece.id) ?? [{id: piece.id, center: [piece.x, piece.y, piece.z]}])
        : [...partsByModel.values()].flat();
      if (references.length) labelParts(scene, references);
      font(doc, 10, colors.ink, "bold");
      doc.text(title, margin, y - 3);
      doc.addImage(canvas.toDataURL("image/jpeg", .93), "JPEG", margin, y, usable, usable * frame.height / frame.width);
    }
  }

  function stlProjection(doc, part, axis, left, top) {
    const width = 74;
    const height = 10;
    const drawn = Math.min(width / part.dimensions[0], height / part.dimensions[1]);
    const x = left + (width - part.dimensions[0] * drawn) / 2;
    const y = top + (height + part.dimensions[axis] * drawn) / 2;
    doc.setFillColor("#70978b");
    for (const face of part.profiles) {
      const [a, b, c] = face.map(point => [x + point[0] * drawn, y - point[axis] * drawn]);
      if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 1e-6) continue;
      doc.triangle(...a, ...b, ...c, "F");
    }
  }

  function stlPartViews(doc, parts, mm) {
    for (let offset = 0; offset < parts.length; offset += 8) {
      doc.addPage();
      const y = heading(doc, offset ? "STL part views (continued)" : "STL part views",
        "Match these profiles to the part numbers on the assembly views. The profiles are schematic. Check the source CAD for hole depths and detailed cuts.") + 5;
      parts.slice(offset, offset + 8).forEach((part, index) => {
        const left = margin + (index % 2) * 94;
        const top = y + Math.floor(index / 2) * 55;
        doc.setFillColor(colors.tint);
        doc.roundedRect(left, top, 88, 50, 2, 2, "F");
        font(doc, 11, colors.ink, "bold");
        doc.text(`Part ${part.id}`, left + 5, top + 8);
        font(doc, 8.5, colors.muted);
        doc.text(`${part.dimensions.map(mm).join(" x ")} mm`, left + 83, top + 8, {align: "right"});
        doc.text("Length x width", left + 5, top + 16);
        stlProjection(doc, part, 1, left + 7, top + 18);
        doc.text("Length x thickness", left + 5, top + 34);
        stlProjection(doc, part, 2, left + 7, top + 36);
      });
    }
  }

  async function report(trial, scale) {
    const table = trial.workshop === "table";
    const pieces = trial.pieces.slice().sort((a, b) => a.id - b.id);
    const imports = pieces.filter(piece => piece.stl);
    await Promise.all([loadScript("./vendor/jspdf.js"), ...(imports.length ? [loadScript("./stl-parts.js")] : [])]);
    const measured = new Map(imports.map(piece => [piece.id, window.BridgeStlParts.measure(piece)]));
    const partsByModel = new Map();
    for (const [id, {parts, incomplete}] of measured) {
      if (parts.length > 1 || (parts.length && incomplete)) partsByModel.set(id, parts);
    }
    const stlParts = [...partsByModel.values()].flat();
    const doc = new window.jspdf.jsPDF({unit: "mm", format: "a4", compress: true, putOnlyUsedFonts: true});
    doc.workshop = trial.workshop;
    doc.setProperties({title: table ? "Table Workshop - Test report" : "Bridge Workshop - Load test report",
      subject: "Pine simulation and build measurements"});
    const {scene, canvas, frame} = buildScene(trial, 1320, 760);
    scene.draw(0, frame);
    const result = trial.result;
    const mm = printedDimensions(scale);
    const date = new Date(trial.testedAt).toLocaleDateString("en-AU", {day: "numeric", month: "short", year: "numeric"});
    heading(doc, result.acceleration ? "Earthquake test report" : "Load test report", `${date}  /  Seasoned radiata pine (MGP10)  /  Build scale 1:${scale}`);
    doc.addImage(canvas.toDataURL("image/jpeg", .93), "JPEG", margin, 52, usable, usable * frame.height / frame.width);
    font(doc, 8.5, colors.muted);
    doc.text(`${table ? "Table" : "Bridge"} as designed, before the test was run`, margin, 161);
    doc.setFillColor(result.passed ? colors.tint : "#fff1e6");
    doc.roundedRect(margin, 168, usable, 29, 2, 2, "F");
    font(doc, 15, colors.ink, "bold");
    doc.text(testHeadline(result), margin + 4, 177);
    font(doc, 9.5);
    const force = (result.total * M.gravity).toLocaleString("en-AU", {maximumFractionDigits: 1});
    doc.text(result.acceleration ? `${result.acceleration} g peak horizontal acceleration / ${result.total} kg applied / ${Math.round(result.total * M.gravity * result.acceleration)} N peak sideways from weights`
      : `${result.total} kg applied / ${force} N downward`, margin + 4, 183);
    const importedBridge = !table && trial.pieces.some(M.isStlBridge);
    const outcome = result.passed
      ? result.acceleration ? "The table withstood the simulated shaking with the applied weights."
        : `Estimated sag ${(result.sag * 1000).toFixed(importedBridge ? 2 : 1)} mm${table ? "." : ` / twist ${(result.maxTwist * 180 / Math.PI).toFixed(2)} degrees.`}`
      : result.cause;
    doc.text(doc.splitTextToSize(outcome, usable - 8), margin + 4, 190);
    font(doc, 10, colors.ink, "bold");
    doc.text("Classroom build dimensions", margin, 207);
    font(doc, 9.5, colors.muted);
    const summary = table ? result.acceleration
      ? `Build scale 1:${scale}. This classroom test estimates pine strength under gravity and sideways inertia. Weights move with the tabletop during shaking.`
      : `The cut list and assembly use build scale 1:${scale}. The tabletop, legs and bracing are tested at their as-designed size. Nail performance is simplified.`
      : `At 1:${scale}, allow a ${mm(M.gapSpan)} mm clear gap and at least ${mm(M.minimumBearing)} mm of bearing at each end. The cut list and assembly use this scale. Load results refer to the simulated bridge. ${importedBridge ? "Imported bridges are modeled as connected pine." : "Nail performance is simplified."}`;
    doc.text(doc.splitTextToSize(summary, usable), margin, 213);
    font(doc, 9.5, colors.ink, "bold");
    const jointCount = trial.nails.reduce((count, joint) => count + joint.count, 0);
    doc.text(`${pieces.length} workshop ${pieces.length === 1 ? "piece" : "pieces"} / ${jointCount} nails across ${trial.nails.length} joints / ${result.tipped} tipped / ${result.fallen} fell`, margin, 235);

    assemblyViews(doc, trial, scale, partsByModel);
    const byId = new Map(pieces.map(piece => [piece.id, piece]));
    const {profiles, pieceIds} = uniqueProfiles(pieces);
    tablePages(doc, "Cut list",
      `Finished length, width and height in mm at 1:${scale}. Piece numbers match the assembly and joint lists. P references point to the cut profiles.${imports.length ? " STL rows give overall model size. See the STL section for individual parts." : ""}`,
      [["Piece", 56], ["Profile", 38], ["Length", 30, true], ["Width", 29, true], ["Height", 29, true]],
      pieces.map(piece => [`#${piece.id} ${piece.name}`, piece.stl ? "STL overall" : pieceIds.get(piece.id) || "Rectangular", mm(piece.l), mm(piece.w), mm(piece.h)]));
    tablePages(doc, "Imported models",
      "The report measures separately identifiable solids. If original boundaries are missing or some geometry is unresolved, export the original CAD pieces as separate STL files.",
      [["Piece", 23], ["Source STL file", 96], ["Breakdown", 63]], imports.map(piece => {
        const name = piece.stl.fileName.replace(/[^\x20-\x7e]/g, "?");
        const {parts, incomplete} = measured.get(piece.id);
        const status = incomplete ? (parts.length ? `${parts.length} found / partial mesh` : "Unresolved mesh")
          : parts.length > 1 ? `${parts.length} parts measured` : "One connected solid";
        return [`#${piece.id}`, name.length > 43 ? `${name.slice(0, 31)}...${name.slice(-9)}` : name, status];
      }));
    tablePages(doc, "STL part measurements",
      `Dimensions and assembly centre coordinates in mm at 1:${scale}. Length, width and thickness are measured along each part's own axes. Use the part views to identify shaped pieces.`,
      [["Part", 24], ["Length", 27, true], ["Width", 26, true], ["Thickness", 30, true], ["X centre", 25, true], ["Y centre", 25, true], ["Z centre", 25, true]],
      stlParts.map(part => [part.id, ...part.dimensions.map(mm), ...part.center.map(mm)]));
    stlPartViews(doc, stlParts, mm);
    tablePages(doc, "Assembly positions",
      `Piece centres in mm at 1:${scale}. ${table ? "The origin is the centre of the test platform at floor level. Y is height."
        : "The origin is midway between the supports at their top surface. X spans the gap, Y is height, and Z crosses the deck."} Apply roll, turn, then tilt.`,
      [["Piece", 24], ["X (mm)", 27, true], ["Y (mm)", 27, true], ["Z (mm)", 27, true], ["Roll (deg)", 25, true], ["Turn (deg)", 26, true], ["Tilt (deg)", 26, true]],
      pieces.map(p => [`#${p.id}`, mm(p.x), mm(p.y), mm(p.z), +p.rx.toFixed(1), +p.ry.toFixed(1), +p.rz.toFixed(1)]));
    if (trial.nails.length) tablePages(doc, "Nailed joints",
      `Match the piece numbers. Joint centres are approximate positions in mm at 1:${scale}, using the same origin as the assembly list.`,
      [["Piece A", 28], ["Piece B", 28], ["Nails", 24, true], ["X (mm)", 34, true], ["Y (mm)", 34, true], ["Z (mm)", 34, true]],
      trial.nails.map(joint => [`#${joint.a}`, `#${joint.b}`, joint.count, ...M.jointPoint(byId.get(joint.a), byId.get(joint.b)).point.map(mm)]));
    profilePages(doc, profiles, mm, scale);
    if (trial.loads.length) tablePages(doc, "Test weights",
      "Load positions are in millimetres. Full-width weights distribute their load across their contact surfaces.",
      [["Weight", 22], ["Mass (kg)", 30, true], ["Force (N)", 31, true], ["X (mm)", 29, true], ["Z (mm)", 29, true], ["Width (mm)", 41, true]],
      trial.loads.map((load, index) => {
        const target = result.loadTargets[load.id];
        return [index + 1, load.mass, (load.mass * M.gravity).toFixed(1), M.millimetres(load.x),
          M.millimetres(target?.z ?? load.z), target?.width ? M.millimetres(target.width) : load.footprint === "compact" ? "Compact" : "-"];
      }));
    finishPages(doc);
    return doc.output("blob");
  }

  window.BridgeExports = {video, report};
})();
