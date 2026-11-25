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
    const data = {pieces: trial.pieces, nails: trial.nails, loads: [], result: null, selected: null, cutDistance: null};
    const scene = new Scene(canvas, () => data, {manual: true});
    scene.fitExport(trial.pieces, width, height);
    return {scene, canvas, data, frame: {width, height}};
  }

  function testHeadline(result) {
    if (result.total) return result.passed ? `Held ${result.total} kg` : `Failed at ${result.total} kg`;
    return result.passed ? "Held under its own weight" : "Failed under its own weight";
  }

  function videoOverlay(ctx, width, height, elapsed, result) {
    const outcome = elapsed >= 2020;
    const label = elapsed < 0 ? "Test setup" : outcome ? testHeadline(result) : "Gravity and load applied";
    ctx.save();
    ctx.fillStyle = "#112a25ee";
    ctx.fillRect(0, 0, width, 64);
    ctx.fillRect(0, height - 48, width, 48);
    ctx.fillStyle = colors.accent;
    ctx.font = "bold 13px Arial, sans-serif";
    ctx.fillText("BRIDGE WORKSHOP", 24, 25);
    ctx.fillStyle = "#f4f8ef";
    ctx.font = "bold 23px Arial, sans-serif";
    ctx.fillText(label, 24, 52);
    ctx.textAlign = "right";
    ctx.font = "bold 15px Arial, sans-serif";
    ctx.fillText(result.total ? `${result.total} kg applied · ${Math.round(result.total * M.gravity)} N` : "Pine self-weight only", width - 24, 40);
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
    const frames = 108;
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
    doc.text("BRIDGE WORKSHOP", margin, 22);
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
    return value => M.millimetres(value / scale);
  }

  function uniqueProfiles(pieces) {
    const profiles = new Map();
    const pieceIds = new Map();
    for (const piece of pieces) {
      if (piece.shape === "square") continue;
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
      doc.text("Bridge Workshop / Pine bridge load test", margin, 290);
      doc.text(`${page} / ${count}`, right, 290, {align: "right"});
    }
  }

  function labelParts(scene, pieces) {
    const ctx = scene.ctx;
    const occupied = [];
    ctx.save();
    for (const piece of pieces) {
      const [x, y] = scene.project([piece.x, piece.y, piece.z]);
      let label;
      for (const offset of [26, 55, 84, 113, 142]) {
        const candidates = [[x, y - offset], [x, y + offset], [x - offset, y - 20], [x + offset, y + 20]];
        label = candidates.find(([a, b]) => a > 30 && a < scene.width - 30 && b > 23 && b < scene.height - 23
          && occupied.every(([u, v]) => Math.abs(a - u) > 45 || Math.abs(b - v) > 26));
        if (label) break;
      }
      if (!label) continue;
      occupied.push(label);
      const [a, b] = label;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(a, b);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "#dae8ccbd";
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(a - 19, b - 11, 38, 22, 4);
      ctx.fillStyle = "#142f29";
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#eff9df";
      ctx.font = "bold 15px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(piece.id), a, b + 5);
    }
    ctx.restore();
  }

  function assemblyViews(doc, trial, scale) {
    doc.addPage();
    heading(doc, "Assembly views", "Piece numbers correspond to the cut list. The base supports are at the ends of the span.");
    const {scene, canvas, data, frame} = buildScene(trial, 1320, 620);
    data.spanLabel = `${printedDimensions(scale)(10)} mm build span`;
    for (const [view, title, y] of [["top", "Top view", 61], ["side", "Side view", 168]]) {
      scene.view(view);
      scene.fitExport(trial.pieces, frame.width, frame.height);
      scene.draw(0, frame);
      if (view === "top") labelParts(scene, trial.pieces);
      font(doc, 10, colors.ink, "bold");
      doc.text(title, margin, y - 3);
      doc.addImage(canvas.toDataURL("image/jpeg", .93), "JPEG", margin, y, usable, usable * frame.height / frame.width);
    }
  }

  async function report(trial, scale) {
    await loadScript("./vendor/jspdf.js");
    const doc = new window.jspdf.jsPDF({unit: "mm", format: "a4", compress: true, putOnlyUsedFonts: true});
    doc.setProperties({title: "Bridge Workshop - Load test report", subject: "Pine bridge simulation and build measurements"});
    const {scene, canvas, frame} = buildScene(trial, 1320, 760);
    scene.draw(0, frame);
    const result = trial.result;
    const mm = printedDimensions(scale);
    const date = new Date(trial.testedAt).toLocaleDateString("en-AU", {day: "numeric", month: "short", year: "numeric"});
    heading(doc, "Load test report", `${date}  /  Seasoned radiata pine (MGP10)  /  Build scale 1:${scale}`);
    doc.addImage(canvas.toDataURL("image/jpeg", .93), "JPEG", margin, 52, usable, usable * frame.height / frame.width);
    font(doc, 8.5, colors.muted);
    doc.text("Bridge as designed, before the test was run", margin, 161);
    doc.setFillColor(result.passed ? colors.tint : "#fff1e6");
    doc.roundedRect(margin, 168, usable, 29, 2, 2, "F");
    font(doc, 15, colors.ink, "bold");
    doc.text(testHeadline(result), margin + 4, 177);
    font(doc, 9.5);
    doc.text(`${result.total} kg applied / ${Math.round(result.total * M.gravity).toLocaleString("en-AU")} N downward`, margin + 4, 183);
    const outcome = result.passed
      ? `Estimated sag ${(result.sag * 1000).toFixed(1)} mm; twist ${(result.maxTwist * 180 / Math.PI).toFixed(2)} degrees.`
      : result.cause;
    doc.text(outcome, margin + 4, 190);
    font(doc, 10, colors.ink, "bold");
    doc.text("Classroom build dimensions", margin, 207);
    font(doc, 9.5, colors.muted);
    const summary = `Scale 1:${scale} gives a ${mm(10)} mm gap between the supports. The following pages use this scale for the cut list and assembly. Test results and applied masses refer to the original simulated bridge; nail performance is simplified.`;
    doc.text(doc.splitTextToSize(summary, usable), margin, 213);
    font(doc, 9.5, colors.ink, "bold");
    const jointCount = trial.nails.reduce((count, joint) => count + joint.count, 0);
    doc.text(`${trial.pieces.length} timber pieces / ${jointCount} nails across ${trial.nails.length} joints / ${result.tipped} tipped / ${result.fallen} fell`, margin, 235);

    assemblyViews(doc, trial, scale);
    const pieces = trial.pieces.slice().sort((a, b) => a.id - b.id);
    const byId = new Map(pieces.map(piece => [piece.id, piece]));
    const {profiles, pieceIds} = uniqueProfiles(pieces);
    tablePages(doc, "Cut list",
      `Finished length, width and height in mm at 1:${scale}. Piece numbers match the assembly and joint lists. P references point to the cut profiles.`,
      [["Piece", 56], ["Profile", 38], ["Length", 30, true], ["Width", 29, true], ["Height", 29, true]],
      pieces.map(piece => [`#${piece.id} ${piece.name}`, pieceIds.get(piece.id) || "Rectangular", mm(piece.l), mm(piece.w), mm(piece.h)]));
    tablePages(doc, "Assembly positions",
      `Piece centres in mm at 1:${scale}. The origin is midway between the supports at their top surface. X spans the gap, Y is height, and Z crosses the deck. Apply roll, turn, then tilt.`,
      [["Piece", 24], ["X (mm)", 27, true], ["Y (mm)", 27, true], ["Z (mm)", 27, true], ["Roll (deg)", 25, true], ["Turn (deg)", 26, true], ["Tilt (deg)", 26, true]],
      pieces.map(p => [`#${p.id}`, mm(p.x), mm(p.y), mm(p.z), +p.rx.toFixed(1), +p.ry.toFixed(1), +p.rz.toFixed(1)]));
    if (trial.nails.length) tablePages(doc, "Nailed joints",
      `Match the piece numbers. Joint centres are approximate positions in mm at 1:${scale}, using the same origin as the assembly list.`,
      [["Piece A", 28], ["Piece B", 28], ["Nails", 24, true], ["X (mm)", 34, true], ["Y (mm)", 34, true], ["Z (mm)", 34, true]],
      trial.nails.map(joint => [`#${joint.a}`, `#${joint.b}`, joint.count, ...M.jointPoint(byId.get(joint.a), byId.get(joint.b)).point.map(mm)]));
    profilePages(doc, profiles, mm, scale);
    if (trial.loads.length) tablePages(doc, "Test weights",
      "Load positions are in metres on the original simulated bridge. X spans the gap and Z crosses the deck.",
      [["Weight", 30], ["Mass (kg)", 40, true], ["Force (N)", 41, true], ["X (m)", 35, true], ["Z (m)", 36, true]],
      trial.loads.map((load, index) => [index + 1, load.mass, (load.mass * M.gravity).toFixed(1), load.x, load.z]));
    finishPages(doc);
    return doc.output("blob");
  }

  window.BridgeExports = {video, report};
})();
