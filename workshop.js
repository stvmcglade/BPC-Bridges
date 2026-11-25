(() => {
  "use strict";

  const M = window.BridgeModel;
  const {Scene, thumbnail} = window.BridgeScene;
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const icons = {
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.9.4c0 2-3 2.4-3 4.1m0 3.5h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    hammer: '<path d="m14 6 4 4 2-2-4-4a3.3 3.3 0 0 0-4.7 0L9 6.3m0 0 5 5M9 6.3 6.5 8.8l2.2 2.3-5.5 5.6a1.6 1.6 0 0 0 2.2 2.2l5.6-5.5 2.3 2.2 2.5-2.5-1.8-1.8M14 6l-2 2"/>',
    weight: '<path d="M9 7a3 3 0 1 1 6 0m-8 0h10l3 13H4z"/><path d="M12 11v5m-2-2h4"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
    nail: '<path d="m14 6 4 4m-2-2L6 18l-2 2 .5-2.5L15 7m0 0 1.5-1.5a1.3 1.3 0 0 1 1.8 1.8L17 9"/>',
    refresh: '<path d="M20 7v5h-5M19.6 12A8 8 0 1 0 17 18"/>',
    cursor: '<path d="m6 3 13 10-6 1-2 6z"/>',
    lift: '<path d="M12 3v18M8 7l4-4 4 4m-8 10 4 4 4-4"/>',
    rotate: '<path d="M20 11a8 8 0 1 1-3-6m3-2v6h-6"/>',
    download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
    saw: '<path d="m4 16 8-8 4 4-8 8H4v-4Zm8-8 2-2 4-1 2 2-1 4-3 1m-4 4 1.5 1.5m-4 .5 1.5 1.5"/>',
    ruler: '<path d="M3 9h18v7H3zM7 9v3m5-3v4m5-4v3"/>',
    paste: '<path d="M8 5H5v16h14V5h-3M8 3h8v5H8z"/>',
    orbit: '<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-32 12 12)"/>',
    undo: '<path d="M8 6 4 10l4 4m-4-4h10a5 5 0 0 1 0 10"/>',
    redo: '<path d="m16 6 4 4-4 4m4-4H10a5 5 0 0 0 0 10"/>',
    focus: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/><circle cx="12" cy="12" r="2"/>',
    mouse: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v4"/>',
    sliders: '<path d="M4 7h5m4 0h7M4 17h8m4 0h4"/><circle cx="11" cy="7" r="2"/><circle cx="14" cy="17" r="2"/>',
    flag: '<path d="M5 21V4m0 1c4-4 8 4 14 0v10c-6 4-10-4-14 0"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
    play: '<path d="m8 5 11 7-11 7z"/>',
    link: '<path d="m10 14 4-4m-6 6-1 1a3 3 0 1 1-4-4l4-4a3 3 0 0 1 4 0m2 0 4-4a3 3 0 0 1 4 4l-4 4a3 3 0 0 1-4 0"/>'
  };
  const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
  $$("[data-icon]").forEach(node => { node.innerHTML = icon(node.dataset.icon); });

  const storageKey = "bridge-workshop-design-v1";
  const canvas = $("#scene");
  const viewport = $("#viewport");
  const dragHelper = $("#drag-helper");
  const inspector = $("#inspector-body");
  const fieldLimits = {
    l: [M.minLength, 15], h: [.002, 2.5], w: [.002, 4.8],
    x: [-10, 10], y: [-.1, 6], z: [-5, 5],
    rz: [-180, 180], ry: [-180, 180], rx: [-180, 180]
  };
  const maxPieces = 75;
  const maxLoads = 40;
  const history = [];
  const future = [];
  let state = restore();
  let mode = "build";
  let tool = "select";
  let anchor = null;
  let selectedLoad = null;
  let weight = 5;
  let loadX = 0;
  let loadZ = 0;
  let result = null;
  let testedAt = null;
  let reportScale = 20;
  let exportBusy = false;
  let exportMessage = "";
  const preparedFiles = {};
  let dragging = null;
  let suppressClick = null;
  let messageTimer;
  let pendingDesign;
  let listOpen = false;
  let copiedPiece = null;
  let cutDistance = null;
  let snap = .05;
  let rotationAxis = "ry";
  const weightLimits = [1, 2500];

  const scene = new Scene(canvas, () => ({
    pieces: state.pieces.filter(piece => piece.id !== (dragging?.far ? dragging.moving?.id : null)),
    nails: state.nails,
    loads: mode === "test" ? state.loads.filter(load => load.id !== (dragging?.far ? dragging.movingLoad?.id : null)) : [],
    selected: mode === "build" ? state.selected : null, pin: anchor, selectedLoad, result,
    held: dragging?.preview, cutDistance: tool === "saw" ? cutDistance : null,
    showHandles: mode === "build" && (tool === "select" || tool === "rotate"), rotating: tool === "rotate"
  }));

  function restore() {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey));
      if (data?.pieces && Array.isArray(data.pieces) && Array.isArray(data.nails) && Array.isArray(data.loads) && Number.isInteger(data.next)) return data;
    } catch {
      // The workshop can run with storage disabled.
    }
    return M.example();
  }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      $("#save-label").textContent = "Saved on this device";
    } catch {
      $("#save-label").textContent = "Device storage unavailable";
    }
  }

  function announce(message) {
    const toast = $("#toast");
    clearTimeout(messageTimer);
    toast.textContent = message;
    toast.hidden = false;
    messageTimer = setTimeout(() => { toast.hidden = true; }, 4000);
  }

  function edit(change, before = structuredClone(state), keepInspector) {
    change();
    history.push(before);
    if (history.length > 70) history.shift();
    future.length = 0;
    result = null;
    clearPreparedFiles();
    save();
    render(keepInspector?.());
  }

  function undo(isRedo = false) {
    const from = isRedo ? future : history;
    const to = isRedo ? history : future;
    if (!from.length) return;
    to.push(structuredClone(state));
    state = from.pop();
    result = null;
    clearPreparedFiles();
    anchor = null;
    selectedLoad = null;
    save();
    render();
  }

  function pieceName(piece) {
    return `${piece.name} #${piece.id}`;
  }

  function buildPalette() {
    $("#materials").innerHTML = Object.entries(M.presets).map(([kind, p]) => `
      <button class="material" type="button" data-kind="${kind}">
        <span class="material-art"><canvas width="94" height="82" data-art="${kind}" aria-hidden="true"></canvas></span>
        <span><strong>${p.name}</strong><small>${p.description}</small></span>
        <span class="material-plus">${icon("plus")}</span>
      </button>`).join("");
    $("#weights").innerHTML = [5, 10, 25, 100].map((mass, index) => `
      <button class="material" type="button" data-weight="${mass}" aria-pressed="false">
        <span class="material-art"><canvas width="94" height="82" data-art="${mass}" aria-hidden="true"></canvas></span>
        <span><strong>${mass} kg weight</strong><small>${["Light load", "Medium load", "Heavy load", "High load"][index]}</small></span>
        <span class="material-plus">${icon("plus")}</span>
      </button>`).join("");
    $$("[data-art]").forEach(el => thumbnail(el, el.dataset.art));
  }

  function setMode(next) {
    mode = next;
    tool = next === "test" ? "weight" : "select";
    anchor = null;
    selectedLoad = null;
    result = null;
    clearPreparedFiles();
    cutDistance = null;
    render();
  }

  function setTool(next) {
    tool = next;
    cutDistance = null;
    anchor = null;
    selectedLoad = null;
    render();
  }

  function updateViews() {
    $$("[data-view]").forEach(button => button.setAttribute("aria-pressed", button.dataset.view === scene.camera.mode));
  }

  function render(keepInspector = false) {
    const testing = mode === "test";
    $("#build-mode").setAttribute("aria-pressed", !testing);
    $("#test-mode").setAttribute("aria-pressed", testing);
    $("#build-supplies").hidden = testing;
    $("#test-supplies").hidden = !testing;
    $("#material-title").textContent = testing ? "Test weights" : "Materials";
    $("#material-subtitle").textContent = testing ? "Drag weights onto the bridge" : "Radiata pine · Drag to build";
    $("#inspect-title").textContent = testing ? "Load test" : "Piece settings";
    $("#inspect-subtitle").textContent = testing ? "Measure what your design holds" : "Edit the selected piece";
    $("#inspect-icon").innerHTML = icon(testing ? "weight" : "sliders");
    $("#nail-tool").setAttribute("aria-pressed", tool === "nail");
    const select = $("#select-tool");
    select.setAttribute("aria-label", testing ? "Place or move weights" : "Select and move");
    select.title = testing ? "Place or move weights (V)" : "Select and move (V)";
    select.setAttribute("aria-pressed", tool === "select" || tool === "weight");
    $("#lift-tool").hidden = testing;
    $("#lift-tool").setAttribute("aria-pressed", tool === "lift");
    $("#cut-tool").hidden = testing;
    $("#cut-tool").setAttribute("aria-pressed", tool === "saw");
    $("#snap-control").hidden = testing;
    $("#orbit-tool").setAttribute("aria-pressed", tool === "orbit");
    $("#undo").disabled = !history.length;
    $("#redo").disabled = !future.length;
    $$("[data-weight]").forEach(button => button.setAttribute("aria-pressed", testing && tool === "weight" && +button.dataset.weight === weight));
    const pairCount = state.nails.reduce((sum, j) => sum + j.count, 0);
    $("#counts").textContent = `${state.pieces.length} ${state.pieces.length === 1 ? "piece" : "pieces"} · ${pairCount} ${pairCount === 1 ? "nail" : "nails"}`;
    const hint = tool === "nail"
      ? anchor ? "Click a touching piece to add a nail" : "Click the first piece to nail"
      : tool === "weight" ? "Drag weights onto the deck or click to place"
      : tool === "saw" ? "Click a piece to mark a crosscut"
      : tool === "rotate" ? "Drag left or right to rotate · Shift snaps to 45°"
      : tool === "lift" ? "Drag a piece up or down"
      : tool === "orbit" ? "Drag to orbit · Scroll to zoom" : "Drag to move · Right-drag to orbit";
    $("#view-hint").innerHTML = icon(tool === "nail" ? "link" : tool === "weight" ? "weight" : "mouse") + hint;
    canvas.dataset.tool = tool;
    if (!keepInspector) {
      inspector.innerHTML = testing ? testInspector() : buildInspector();
      inspector.querySelectorAll("[data-art]").forEach(el => thumbnail(el, el.dataset.art));
    }
    updateViews();
    scene.request();
  }

  function numberField(key, title, value, unit = "m", limits = fieldLimits[key], step = .001) {
    return `<label><span class="field-label">${title}</span><span class="number-wrap"><input type="number" data-field="${key}" value="${Number(value.toFixed(4))}" min="${limits[0]}" max="${limits[1]}" step="${step}"><span aria-hidden="true">${unit}</span></span></label>`;
  }

  function openMeasurements() {
    const body = $("#measurements-body");
    body.innerHTML = state.pieces.length ? `<table><thead><tr><th scope="col">Piece</th><th scope="col">Length (mm)</th><th scope="col">Width (mm)</th><th scope="col">Height (mm)</th><th scope="col">Mass (kg)</th></tr></thead><tbody>
      ${state.pieces.map(p => `<tr><th scope="row"><button type="button" data-measure-piece="${p.id}">${pieceName(p)}</button></th><td>${M.millimetres(p.l)}</td><td>${M.millimetres(p.w)}</td><td>${M.millimetres(p.h)}</td><td>${M.pineMass(p).toFixed(2)}</td></tr>`).join("")}</tbody></table>`
      : '<p class="empty">Add a piece of timber to see its measurements here.</p>';
    $("#measurements-dialog").showModal();
  }

  function sawLimits(piece) {
    return [M.minLength, Math.round((piece.l - M.sawKerf - M.minLength) * 1e8) / 1e8];
  }

  function markCut(piece, point) {
    state.selected = piece?.id ?? null;
    if (!piece) {
      cutDistance = null;
    } else {
      const bounds = sawLimits(piece);
      cutDistance = bounds[1] < bounds[0] ? null : M.clamp(Math.round((point
        ? M.dot(M.sub(point, [piece.x, piece.y, piece.z]), M.basis(piece)[0]) + piece.l / 2
        : (piece.l - M.sawKerf) / 2) * 1000) / 1000, ...bounds);
    }
    render();
  }

  function sawPiece() {
    const piece = state.pieces.find(p => p.id === state.selected);
    if (!piece || cutDistance === null || state.pieces.length >= maxPieces) {
      if (state.pieces.length >= maxPieces) announce(`This design already has ${maxPieces} pieces.`);
      return;
    }
    const halves = M.splitPiece(piece, cutDistance, state.next);
    if (!halves) return;
    const cut = cutDistance - piece.l / 2;
    const byId = new Map(state.pieces.map(p => [p.id, p]));
    edit(() => {
      state.pieces.splice(state.pieces.indexOf(piece), 1, ...halves);
      state.next++;
      state.nails = state.nails.flatMap(joint => {
        if (joint.a !== piece.id && joint.b !== piece.id) return [joint];
        const other = byId.get(joint.a === piece.id ? joint.b : joint.a);
        const {sa} = M.jointPoint(piece, other);
        if (sa >= cut && sa <= cut + M.sawKerf) return [];
        const side = halves[sa < cut ? 0 : 1];
        if (!M.touching(side, other)) return [];
        const [a, b] = [side.id, other.id].sort((x, y) => x - y);
        return [{...joint, a, b}];
      });
      tool = "select";
      cutDistance = null;
    });
    announce(`Cut to ${M.millimetres(halves[0].l)} mm and ${M.millimetres(halves[1].l)} mm.`);
  }

  function buildInspector() {
    const p = state.pieces.find(p => p.id === state.selected);
    const selectList = state.pieces.length ? `
      <details class="piece-list" ${listOpen || !p ? "open" : ""}>
        <summary>Find a piece</summary>
        <select id="piece-list" aria-label="Find a piece"><option value="">Choose a piece</option>${state.pieces.map(piece => `<option value="${piece.id}" ${piece.id === state.selected ? "selected" : ""}>${pieceName(piece)}</option>`).join("")}</select>
      </details>` : "";
    const measurements = `<button class="text-button measurements-link" type="button" data-action="measure">${icon("ruler")} Measurements</button>`;
    const paste = `<button class="button outline" type="button" data-action="paste" ${copiedPiece ? "" : "disabled"}>${icon("paste")} Paste</button>`;
    if (!p) return `<p class="empty">${state.pieces.length ? "Select a wood piece in the 3D view to change its shape, size, and position." : "Add a timber beam or board to start your bridge."}</p><div class="inspector-actions">
      ${paste}
    </div>${measurements}${selectList}`;
    const cut = tool === "saw" ? `<div class="cut-controls">
        ${cutDistance === null ? '<p class="simulation-note">This piece is too short for another crosscut.</p>'
          : `${numberField("cut", "Length from marked end", cutDistance, "m", sawLimits(p))}
          <p class="simulation-note">The saw removes 3 mm between the two pieces.</p>
          <button type="button" class="button primary" data-action="saw">${icon("saw")} Cut piece</button>`}
      </div>` : "";
    const rotate = tool === "rotate" ? `<div class="rotate-controls">
      <label><span class="field-label">Rotation axis</span><select data-field="rotation-axis">
        <option value="ry" ${rotationAxis === "ry" ? "selected" : ""}>Turn (Y)</option>
        <option value="rz" ${rotationAxis === "rz" ? "selected" : ""}>Tilt (Z)</option>
        <option value="rx" ${rotationAxis === "rx" ? "selected" : ""}>Roll (X)</option>
      </select></label>
      <div class="inspector-actions">
        <button class="button outline" type="button" data-rotate="-90">Rotate −90°</button>
        <button class="button outline" type="button" data-rotate="90">Rotate +90°</button>
      </div>
    </div>` : "";
    const joints = state.nails.filter(j => j.a === p.id || j.b === p.id).map(j => {
      const other = state.pieces.find(piece => piece.id === (j.a === p.id ? j.b : j.a));
      return `<li><span>${pieceName(other)} · ${j.count}</span><button data-joint="${other.id}" type="button" aria-label="Remove one nail from joint with ${pieceName(other)}" title="Remove one nail">${icon("minus")}</button></li>`;
    }).join("");
    return `
      <div class="selected-item"><span class="material-art"><canvas width="94" height="82" data-art="${p.kind}" aria-hidden="true"></canvas></span><span><strong>${p.name}</strong><small id="selected-mass">#${p.id} · ${M.pineMass(p).toFixed(2)} kg pine</small></span></div>
      ${cut}
      ${rotate}
      <label><span class="field-label">Shape</span><select data-field="shape">${p.shape === "cut" ? '<option value="cut" selected>Cut profile</option>' : ""}${Object.entries(M.shapes).map(([id, name]) => `<option value="${id}" ${p.shape === id ? "selected" : ""}>${name}</option>`).join("")}</select></label>
      <span class="field-heading">DIMENSIONS</span>
      <div class="field-row">
        ${numberField("l", "Length", p.l)}
        ${numberField("w", "Width", p.w)}
        ${numberField("h", "Height", p.h)}
      </div>
      <span class="field-heading">POSITION</span>
      <div class="field-row">
        ${numberField("x", "X", p.x)}
        ${numberField("y", "Y", p.y)}
        ${numberField("z", "Z", p.z)}
      </div>
      <span class="field-heading">ROTATION</span>
      <div class="field-row">
        ${numberField("rz", "Tilt", p.rz, "°", fieldLimits.rz, 1)}
        ${numberField("ry", "Turn", p.ry, "°", fieldLimits.ry, 1)}
        ${numberField("rx", "Roll", p.rx, "°", fieldLimits.rx, 1)}
      </div>
      <div class="inspector-actions">
        <button type="button" class="button outline" data-action="mark-cut">${icon("saw")} Saw</button>
        <button type="button" class="button outline" data-action="copy">${icon("copy")} Copy</button>
        ${paste}
      </div>
      <div class="inspector-actions">
        <button type="button" class="button outline" data-action="rotate" aria-pressed="${tool === "rotate"}">${icon("rotate")} Rotate</button>
        <button type="button" class="button outline" data-action="duplicate">${icon("copy")} Duplicate</button>
        <button type="button" class="button outline danger" data-action="delete">${icon("trash")} Remove</button>
      </div>
      ${measurements}
      ${joints ? `<details class="piece-list"><summary>Nailed joints</summary><ul class="joint-list">${joints}</ul></details>` : ""}
      ${selectList}`;
  }

  function testInspector() {
    const total = state.loads.reduce((sum, load) => sum + load.mass, 0);
    const current = state.loads.find(load => load.id === selectedLoad);
    const resultPanel = result
      ? `<div class="test-result ${result.passed ? "" : "fail"}" role="status">
          <strong>${result.total ? (result.passed ? `Held ${result.total} kg` : `Failed at ${result.total} kg`) : (result.passed ? "Held under its own weight" : "Failed under its own weight")}</strong>
          ${!result.passed ? `<p>${result.cause}</p>` : result.sag > 0 ? `<p>Estimated sag ${(result.sag * 1000).toFixed(1)} mm.</p>` : ""}
          ${result.maxTwist >= .0001 ? `<p>Estimated twist ${(result.maxTwist * 180 / Math.PI).toFixed(2)}°.</p>` : ""}
          ${result.tipped ? `<p>${result.tipped} ${result.tipped === 1 ? "piece tipped" : "pieces tipped"}.</p>` : ""}
          ${result.fallen ? `<p>${result.fallen} ${result.fallen === 1 ? "piece fell" : "pieces fell"}.</p>` : ""}
          ${result.peak > 0 ? `<p>Peak demand ${Math.round(result.peak * 100)}% of limit</p><progress max="100" value="${Math.min(100, Math.round(result.peak * 100))}" aria-label="Structural stress"></progress>` : ""}
        </div>` : "";
    return `
      <div class="test-total"><span>Total applied mass</span><strong>${total} kg</strong><span>${Math.round(total * M.gravity).toLocaleString("en-AU")} N downward</span></div>
      <div class="test-controls">
        <span class="field-heading">${current ? "MOVE SELECTED WEIGHT" : "PLACE BY POSITION"}</span>
        ${current ? "" : numberField("weight-mass", "Weight mass", weight, "kg", weightLimits, 1)}
        <div class="field-row">
          ${numberField("load-x", "X", current?.x ?? loadX, "m", [-10, 10], .1)}
          ${numberField("load-z", "Z", current?.z ?? loadZ, "m", [-5, 5], .1)}
        </div>
        <button type="button" class="button outline" data-action="place">${icon(current ? "check" : "plus")} ${current ? "Move weight" : `Place ${weight} kg`}</button>
        <button type="button" class="button primary" data-action="run" ${state.pieces.length || total ? "" : "disabled"}>${icon("play")} Run load test</button>
      </div>
      ${resultPanel}
      ${result ? `<div class="export-controls" aria-label="Test exports">
        <h3>Export load test</h3>
        ${preparedFiles.mp4
          ? `<video controls preload="metadata" aria-label="Load test replay" src="${preparedFiles.mp4}"></video>
            <a class="button outline" href="${preparedFiles.mp4}" download="bridge-load-test.mp4">${icon("download")} Download MP4 video</a>`
          : `<button class="button outline" type="button" data-action="mp4" ${exportBusy ? "disabled" : ""}>${icon("play")} Render MP4 video</button>`}
        <label><span class="field-label">PDF build scale</span><select id="report-scale">
          ${[[1, "As designed (1:1)"], [10, "1:10 · 1,000 mm span"], [20, "1:20 · 500 mm span"], [25, "1:25 · 400 mm span"]]
            .map(([value, title]) => `<option value="${value}" ${reportScale === value ? "selected" : ""}>${title}</option>`).join("")}
        </select></label>
        ${preparedFiles.pdf
          ? `<a class="button outline" href="${preparedFiles.pdf}" download="bridge-load-test-report.pdf">${icon("download")} Download PDF report</a>`
          : `<button class="button outline" type="button" data-action="pdf" ${exportBusy ? "disabled" : ""}>${icon("download")} Create PDF report</button>`}
        <p id="export-status" class="export-status" role="status" ${exportMessage ? "" : "hidden"}>${exportMessage}</p>
      </div><button type="button" class="text-button" data-action="reset-test">${icon("refresh")} Reset test view</button>` : ""}
      ${total ? `<ul class="load-list">${state.loads.map(load => `<li><button type="button" data-load-select="${load.id}" aria-pressed="${selectedLoad === load.id}" title="Select weight">${load.mass} kg · X ${load.x}, Z ${load.z}</button><button type="button" data-load-delete="${load.id}" title="Remove weight" aria-label="Remove ${load.mass} kg weight">${icon("close")}</button></li>`).join("")}</ul><button type="button" class="text-button" data-action="clear-loads">${icon("trash")} Clear weights</button>` : ""}
      <p class="simulation-note">Gravity starts when you run the test. Pine self-weight is included and movement is magnified.</p>`;
  }

  function makePiece(kind, source = null, placement = null) {
    if (state.pieces.length >= maxPieces) {
      announce(`This design already has ${maxPieces} pieces.`);
      return;
    }
    const settings = source || M.presets[kind];
    const place = placement ?? (source ? nextTo(source) : {x: M.banks[0].x, y: 0, z: 1.4});
    const p = {...settings, ...place, kind, id: state.next};
    if (!source && !placement) {
      p.y = -M.bottom(p);
      const stagingZ = [1.4, -1.4, .35].find(z => !state.pieces.some(other => M.touching({...p, z}, other, 0)));
      if (stagingZ !== undefined) p.z = stagingZ;
      else {
        const top = M.topAt(state.pieces, p.x, p.z);
        if (top) p.y += top.y;
      }
    }
    tool = "select";
    anchor = null;
    edit(() => {
      state.next++;
      state.pieces.push(p);
      state.selected = p.id;
    });
    if (!placement) announce(`${p.name} added. Drag it or edit its settings.`);
  }

  function nextTo(piece) {
    const {vertices} = M.mesh(piece);
    const bounds = [0, 1, 2].map(axis => {
      const positions = vertices.map(point => point[axis]);
      return Math.max(...positions) - Math.min(...positions) + .12;
    });
    const offsets = [[0, 0, bounds[2]], [0, 0, -bounds[2]], [bounds[0], 0, 0], [-bounds[0], 0, 0], [0, bounds[1], 0]];
    const clear = offsets.map(([x, y, z]) => ({...piece, x: piece.x + x, y: piece.y + y, z: piece.z + z})).find(candidate =>
      ["x", "y", "z"].every(key => candidate[key] >= fieldLimits[key][0] && candidate[key] <= fieldLimits[key][1])
      && state.pieces.every(other => !M.touching(candidate, other, 0)));
    return clear ? {x: clear.x, y: clear.y, z: clear.z} : {x: piece.x, y: M.clamp(piece.y + bounds[1], ...fieldLimits.y), z: piece.z};
  }

  function copyPiece() {
    const piece = state.pieces.find(p => p.id === state.selected);
    if (!piece) return;
    copiedPiece = structuredClone(piece);
    render();
    announce(`${pieceName(piece)} copied.`);
  }

  function pastePiece() {
    if (copiedPiece) makePiece(copiedPiece.kind, copiedPiece);
  }

  function movePiece(piece, position, before) {
    if (Object.entries(position).every(([key, value]) => piece[key] === value)) return;
    edit(() => {
      Object.assign(piece, position);
      detachSeparatedNails(piece);
    }, before);
  }

  function rotated(piece, axis, amount) {
    const angle = ((piece[axis] + amount + 540) % 360 + 360) % 360 - 180;
    const shaped = {...piece, [axis]: angle};
    return {[axis]: angle, y: M.clamp(piece.y + M.bottom(piece) - M.bottom(shaped), ...fieldLimits.y)};
  }

  function setExportStatus(message) {
    exportMessage = message;
    const status = $("#export-status");
    if (status) {
      status.textContent = message;
      status.hidden = !message;
    }
  }

  function clearPreparedFiles(format) {
    for (const key of format ? [format] : Object.keys(preparedFiles)) {
      if (preparedFiles[key]) URL.revokeObjectURL(preparedFiles[key]);
      delete preparedFiles[key];
    }
    exportMessage = "";
  }

  async function exportTest(format) {
    if (!result || exportBusy) return;
    const test = result;
    const trial = structuredClone({pieces: state.pieces, nails: state.nails, loads: state.loads, result, testedAt});
    const scale = reportScale;
    exportBusy = true;
    exportMessage = format === "mp4" ? "Preparing the video renderer…" : "Preparing the report…";
    render();
    try {
      const payload = format === "mp4"
        ? await window.BridgeExports.video(trial, percent => {
          if (result === test) setExportStatus(`Rendering video · ${percent}%`);
        })
        : await window.BridgeExports.report(trial, scale);
      if (result === test && (format === "mp4" || scale === reportScale)) {
        clearPreparedFiles(format);
        preparedFiles[format] = URL.createObjectURL(payload);
        setExportStatus(format === "mp4" ? "MP4 ready to download." : "PDF ready to download.");
      }
    } catch (error) {
      console.error(error);
      if (result === test) setExportStatus(`The ${format.toUpperCase()} could not be created. Try the export again.`);
    } finally {
      exportBusy = false;
      render();
    }
  }

  function removePiece() {
    if (state.selected === null) return;
    edit(() => {
      state.pieces = state.pieces.filter(p => p.id !== state.selected);
      state.nails = state.nails.filter(j => j.a !== state.selected && j.b !== state.selected);
      if (anchor === state.selected) anchor = null;
      state.selected = null;
    });
  }

  function detachSeparatedNails(p) {
    const count = state.nails.length;
    state.nails = state.nails.filter(j => {
      if (j.a !== p.id && j.b !== p.id) return true;
      const other = state.pieces.find(piece => piece.id === (j.a === p.id ? j.b : j.a));
      return M.touching(p, other);
    });
    if (count > state.nails.length) announce("Separated pieces released their nails.");
  }

  function choosePiece(p) {
    state.selected = p?.id ?? null;
    if (tool !== "nail") {
      render();
      return;
    }
    if (!p || !anchor || anchor === p.id) {
      anchor = p?.id ?? null;
      render();
      return;
    }
    const first = state.pieces.find(piece => piece.id === anchor);
    if (!M.touching(first, p)) {
      state.selected = first.id;
      announce("The pieces need to touch before you can nail them.");
      render();
      return;
    }
    const [a, b] = [first.id, p.id].sort((x, y) => x - y);
    const joint = state.nails.find(j => j.a === a && j.b === b);
    anchor = p.id;
    if (joint?.count >= 8) {
      announce("This joint already has eight nails.");
      render();
      return;
    }
    edit(() => {
      if (joint) joint.count++;
      else state.nails.push({a, b, count: 1});
    });
    announce(joint ? `Joint reinforced · ${joint.count} nails` : "Pieces nailed together.");
  }

  function positionWeight(x, z, snap = true, moveSelected = true) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      announce("Enter a valid X and Z position.");
      return;
    }
    const exact = [x, z];
    if (snap) {
      x = Math.round(x * 10) / 10;
      z = Math.round(z * 10) / 10;
      if (!M.topAt(state.pieces, x, z)) [x, z] = exact.map(n => Math.round(n * 1000) / 1000);
    }
    const top = M.topAt(state.pieces, x, z);
    if (!top) {
      announce("Place the weight on a timber surface.");
      return;
    }
    const current = moveSelected ? state.loads.find(load => load.id === selectedLoad) : null;
    if (!current && state.loads.length >= maxLoads) {
      announce(`You can place up to ${maxLoads} weights in one test.`);
      return;
    }
    loadX = x;
    loadZ = z;
    edit(() => {
      if (current) Object.assign(current, {x, z, y: top.y});
      else state.loads.push({id: state.next++, mass: weight, x, z, y: top.y});
    });
  }

  $("#materials").addEventListener("click", event => {
    const button = event.target.closest("[data-kind]");
    if (button && !(event.detail && suppressClick === button)) makePiece(button.dataset.kind);
  });
  $("#weights").addEventListener("click", event => {
    const button = event.target.closest("[data-weight]");
    if (!button || (event.detail && suppressClick === button)) return;
    weight = +button.dataset.weight;
    setTool("weight");
  });
  $("#build-mode").onclick = () => { if (mode !== "build") setMode("build"); };
  $("#test-mode").onclick = () => { if (mode !== "test") setMode("test"); };
  $("#nail-tool").onclick = () => setTool(tool === "nail" ? "select" : "nail");
  $("#select-tool").onclick = () => setTool(mode === "test" ? "weight" : "select");
  $("#lift-tool").onclick = () => setTool("lift");
  $("#cut-tool").onclick = () => {
    if (tool === "saw") setTool("select");
    else {
      tool = "saw";
      anchor = null;
      markCut(state.pieces.find(piece => piece.id === state.selected));
    }
  };
  $("#snap").onchange = event => { snap = +event.target.value; };
  $("#orbit-tool").onclick = () => setTool("orbit");
  $("#undo").onclick = () => undo();
  $("#redo").onclick = () => undo(true);
  $("#zoom-in").onclick = () => scene.zoom(1.2);
  $("#zoom-out").onclick = () => scene.zoom(1 / 1.2);
  $("#fit").onclick = () => { scene.view(scene.camera.mode); scene.fit(); };
  $$("[data-view]").forEach(button => {
    button.onclick = () => { scene.view(button.dataset.view); updateViews(); };
  });
  $("#help").onclick = () => $("#help-dialog").showModal();
  $("#measurements-body").addEventListener("click", event => {
    const row = event.target.closest("[data-measure-piece]");
    if (!row) return;
    $("#measurements-dialog").close();
    setTool("select");
    choosePiece(state.pieces.find(piece => piece.id === +row.dataset.measurePiece));
  });

  function requestDesign(useExample) {
    pendingDesign = useExample ? M.example : M.blank;
    if (!state.pieces.length && !state.loads.length) {
      replaceDesign();
      return;
    }
    const dialog = $("#design-dialog");
    dialog.returnValue = "cancel";
    $("#design-title").textContent = useExample ? "Load the example bridge?" : "Start a new design?";
    $("#design-description").textContent = useExample ? "The example replaces your current bridge and weights. You can undo it." : "This clears your current bridge and weights. You can undo it.";
    $("#design-confirm").textContent = useExample ? "Load example" : "Start building";
    dialog.showModal();
  }

  function replaceDesign() {
    edit(() => {
      state = pendingDesign();
      tool = "select";
      mode = "build";
      anchor = null;
      selectedLoad = null;
    });
  }
  $("#new-design").onclick = () => requestDesign(false);
  $("#load-example").onclick = () => requestDesign(true);
  $("#design-dialog").addEventListener("close", event => {
    if (event.target.returnValue === "replace") replaceDesign();
  });

  inspector.addEventListener("toggle", event => {
    if (event.target.querySelector("#piece-list") && event.target.isConnected) listOpen = event.target.open;
  }, true);
  inspector.addEventListener("change", event => {
    const field = event.target.dataset.field;
    if (event.target.id === "report-scale") {
      reportScale = +event.target.value;
      clearPreparedFiles("pdf");
      render();
    } else if (event.target.id === "piece-list") {
      const piece = state.pieces.find(p => p.id === +event.target.value);
      if (tool === "saw") markCut(piece);
      else choosePiece(piece);
    } else if (field === "rotation-axis") {
      rotationAxis = event.target.value;
    } else if (field === "cut") {
      const piece = state.pieces.find(p => p.id === state.selected);
      if (piece && Number.isFinite(event.target.valueAsNumber)) cutDistance = M.clamp(event.target.valueAsNumber, ...sawLimits(piece));
      event.target.value = cutDistance;
      scene.request();
    } else if (field === "weight-mass") {
      if (Number.isFinite(event.target.valueAsNumber)) weight = M.clamp(Math.round(event.target.valueAsNumber), ...weightLimits);
      event.target.value = weight;
      inspector.querySelector('[data-action="place"]').lastChild.textContent = ` Place ${weight} kg`;
      $$("[data-weight]").forEach(button => button.setAttribute("aria-pressed", +button.dataset.weight === weight));
    } else if (field === "load-x" || field === "load-z") {
      if (!event.target.validity.badInput && event.target.value !== "") {
        if (field === "load-x") loadX = M.clamp(event.target.valueAsNumber, -10, 10);
        else loadZ = M.clamp(event.target.valueAsNumber, -5, 5);
      }
    } else if (field) {
      const p = state.pieces.find(p => p.id === state.selected);
      if (!p) return;
      const value = field === "shape"
        ? event.target.value
        : Number.isFinite(event.target.valueAsNumber) ? M.clamp(event.target.valueAsNumber, ...fieldLimits[field]) : p[field];
      if (value !== p[field]) {
        const joints = state.nails.length;
        edit(() => {
          const keepBase = !["x", "y", "z"].includes(field);
          const beforeBottom = keepBase ? M.bottom(p) : 0;
          p[field] = value;
          if (field === "shape" && value !== "cut") delete p.profile;
          if (keepBase) p.y += beforeBottom - M.bottom(p);
          detachSeparatedNails(p);
          if (tool === "saw") {
            const bounds = sawLimits(p);
            cutDistance = bounds[1] < bounds[0] ? null : M.clamp(cutDistance ?? p.l / 2, ...bounds);
          }
        }, undefined, () => joints === state.nails.length && field !== "shape" && field !== "l" && tool !== "saw");
        if (event.target.isConnected) {
          event.target.value = value;
          inspector.querySelector('[data-field="y"]').value = Number(p.y.toFixed(4));
          $("#selected-mass").textContent = `#${p.id} · ${M.pineMass(p).toFixed(2)} kg pine`;
        }
      } else event.target.value = value;
    }
  });
  inspector.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.target.matches("input")) {
      event.preventDefault();
      event.target.blur();
    }
  });
  inspector.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const {action, joint, loadSelect, loadDelete, rotate: degrees} = button.dataset;
    if (action === "rotate") setTool(tool === "rotate" ? "select" : "rotate");
    if (degrees) {
      const p = state.pieces.find(piece => piece.id === state.selected);
      if (p) movePiece(p, rotated(p, rotationAxis, +degrees));
    }
    if (action === "copy") copyPiece();
    if (action === "paste") pastePiece();
    if (action === "duplicate") {
      const piece = state.pieces.find(p => p.id === state.selected);
      if (piece) makePiece(piece.kind, piece);
    }
    if (action === "measure") openMeasurements();
    if (action === "mark-cut") {
      tool = "saw";
      anchor = null;
      markCut(state.pieces.find(piece => piece.id === state.selected));
    }
    if (action === "saw") sawPiece();
    if (action === "delete") removePiece();
    if (action === "place") {
      const x = inspector.querySelector('[data-field="load-x"]').valueAsNumber;
      const z = inspector.querySelector('[data-field="load-z"]').valueAsNumber;
      positionWeight(M.clamp(x, -10, 10), M.clamp(z, -5, 5), false);
    }
    if (action === "run" && (state.pieces.length || state.loads.length)) {
      result = M.simulate(state);
      testedAt = Date.now();
      clearPreparedFiles();
      render();
    }
    if (action === "reset-test") {
      result = null;
      clearPreparedFiles();
      render();
    }
    if (action === "mp4" || action === "pdf") exportTest(action);
    if (action === "clear-loads") edit(() => { state.loads = []; selectedLoad = null; });
    if (joint) {
      const [a, b] = [state.selected, +joint].sort((x, y) => x - y);
      const indexed = state.nails.findIndex(j => j.a === a && j.b === b);
      if (indexed >= 0) edit(() => {
        if (state.nails[indexed].count === 1) state.nails.splice(indexed, 1);
        else state.nails[indexed].count--;
      });
    }
    if (loadSelect) {
      selectedLoad = selectedLoad === +loadSelect ? null : +loadSelect;
      render();
    }
    if (loadDelete) edit(() => {
      state.loads = state.loads.filter(load => load.id !== +loadDelete);
      if (selectedLoad === +loadDelete) selectedLoad = null;
    });
  });

  function pointer(event) {
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  function insideCanvas([x, y]) {
    return x >= 0 && y >= 0 && x <= canvas.clientWidth && y <= canvas.clientHeight;
  }

  function surfaceUnder(position, options) {
    return scene.pick(...position, {...options, topOnly: true, skipWeights: true});
  }

  function snapped(key, n) {
    return M.clamp(Number((Math.round(n / snap) * snap).toFixed(4)), ...fieldLimits[key]);
  }

  function woodPreview(drag, position) {
    const piece = drag.moving || {...M.presets[drag.kind], kind: drag.kind};
    if (drag.turning) {
      const step = drag.coarse ? 45 : 5;
      const delta = Math.round((position[0] - drag.start[0]) * 1.6 / step) * step;
      return {piece: {...piece, ...rotated(piece, drag.turning, delta)}};
    }
    if (drag.lifting) {
      const rise = (drag.start[1] - position[1]) / (scene.scale * Math.max(.45, scene.up[1]));
      return {piece: {...piece, y: snapped("y", piece.y + rise)}};
    }
    if (drag.moving && scene.camera.mode !== "side") {
      const first = scene.onPlane(...drag.start, 1, piece.y);
      const next = scene.onPlane(...position, 1, piece.y);
      if (!first || !next) return null;
      return {piece: {...piece, x: snapped("x", piece.x + next[0] - first[0]), z: snapped("z", piece.z + next[2] - first[2])}};
    }
    if (scene.camera.mode === "side") {
      const point = scene.onPlane(...position, 2, piece.z ?? 0);
      const origin = drag.moving ? scene.onPlane(...drag.start, 2, piece.z) : null;
      const x = origin ? piece.x + point[0] - origin[0] : point[0];
      const y = origin ? piece.y + point[1] - origin[1] : point[1];
      return {piece: {...piece, x: snapped("x", x), y: snapped("y", y), z: piece.z ?? 0}};
    }
    const hit = surfaceUnder(position, {skipPiece: piece.id});
    const bottom = M.bottom({...piece, x: 0, y: 0, z: 0});
    const level = drag.moving ? piece.y + bottom : .22;
    const target = hit?.point || scene.onPlane(...position, 1, level);
    if (!target) return null;
    const x = snapped("x", target[0]);
    const z = snapped("z", target[2]);
    const y = hit ? M.clamp(hit.point[1] - bottom, ...fieldLimits.y) : snapped("y", level - bottom);
    return {piece: {...piece, x, y: y + (hit ? .16 : 0), z}, placementY: y};
  }

  function weightPreview(drag, position) {
    const hit = surfaceUnder(position);
    const side = scene.camera.mode === "side";
    const point = hit?.point || (side
      ? scene.onPlane(...position, 2, drag.movingLoad?.z ?? 0)
      : scene.onPlane(...position, 1, .22));
    if (!point) return null;
    const rounded = [snapped("x", point[0]), snapped("z", point[2])];
    const [x, z] = M.topAt(state.pieces, ...rounded) ? rounded : [point[0], point[2]].map(n => Math.round(n * 1000) / 1000);
    const top = (hit?.piece || side) && M.topAt(state.pieces, x, z);
    return {load: {...drag.movingLoad, mass: drag.movingLoad?.mass ?? drag.mass, x, z}, y: (top ? top.y : point[1]) + .22,
      supported: !!top};
  }

  function showPreview(drag, position) {
    const over = insideCanvas(position);
    drag.preview = !over ? null : (drag.kind || drag.moving) ? woodPreview(drag, position) : weightPreview(drag, position);
    viewport.classList.toggle("drag-over", !!drag.preview);
    dragHelper.hidden = !drag.preview;
    if (drag.preview) {
      dragHelper.textContent = drag.turning ? `${drag.preview.piece[drag.turning]}° · Release to set rotation`
        : drag.preview.piece ? "Release to place timber"
        : drag.preview.supported ? "Release to place weight" : "Aim for the timber deck";
    }
    scene.request();
  }

  function clearDrag() {
    const drag = dragging;
    dragging = null;
    drag?.button?.classList.remove("dragging");
    viewport.classList.remove("drag-over");
    dragHelper.hidden = true;
    scene.request();
    return drag;
  }

  function releaseWeight(drag) {
    const {load, supported} = drag.preview;
    if (supported) {
      weight = load.mass;
      selectedLoad = drag.movingLoad?.id ?? null;
      tool = "weight";
      positionWeight(load.x, load.z, false);
      return;
    }
    announce("Place weights on the timber deck before running the test.");
  }

  for (const palette of [$("#materials"), $("#weights")]) {
    palette.addEventListener("pointerdown", event => {
      const button = event.target.closest("[data-kind],[data-weight]");
      if (!button || event.button !== 0 || !event.isPrimary || dragging || !scene.eye) return;
      suppressClick = null;
      const start = pointer(event);
      dragging = {id: event.pointerId, start, last: start, button, kind: button.dataset.kind, mass: +button.dataset.weight};
      button.setPointerCapture(event.pointerId);
    });
  }

  canvas.addEventListener("pointerdown", event => {
    if (event.button > 2 || !event.isPrimary || !scene.eye || dragging) return;
    const start = pointer(event);
    if (event.button !== 0 || event.ctrlKey || event.metaKey) {
      event.preventDefault();
      dragging = {id: event.pointerId, start, last: start, camera: event.button === 1 || event.shiftKey ? "pan" : "orbit"};
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    const hit = scene.pick(...start);
    const showHandles = mode === "build" && (tool === "select" || tool === "rotate");
    const liftHandle = showHandles && scene.liftHit(...start);
    const rotateHandle = showHandles && scene.rotateHit(...start);
    const moving = showHandles || tool === "lift"
      ? (liftHandle || rotateHandle ? state.pieces.find(piece => piece.id === state.selected) : hit?.piece) : null;
    const movingLoad = tool === "weight" ? hit?.load : null;
    const orbiting = tool === "orbit" || (!hit?.piece && !hit?.load);
    const turning = moving && !liftHandle && (rotateHandle || tool === "rotate") ? rotationAxis : null;
    dragging = {id: event.pointerId, start, last: start, hit, moving, movingLoad, orbiting, rotateHandle, turning,
      lifting: liftHandle || tool === "lift" || event.shiftKey};
    if (moving) {
      dragging.before = structuredClone(state);
      state.selected = moving.id;
      render();
    }
    canvas.setPointerCapture(event.pointerId);
  });

  document.addEventListener("pointermove", event => {
    if (event.pointerId !== dragging?.id) return;
    const position = pointer(event);
    const drag = dragging;
    drag.coarse = event.shiftKey;
    if (M.length(M.sub(position, drag.start)) > 4) drag.far = true;
    if (!drag.far) return;
    if (drag.button || drag.moving || drag.movingLoad) {
      drag.button?.classList.add("dragging");
      showPreview(drag, position);
    } else if (drag.orbiting || drag.camera) {
      const [dx, dy] = M.sub(position, drag.last);
      if (drag.camera === "pan") scene.pan(dx, dy);
      else scene.orbit(dx, dy);
      updateViews();
    }
    drag.last = position;
  });

  document.addEventListener("pointerup", event => {
    if (event.pointerId !== dragging?.id) return;
    if (dragging.far && (dragging.button || dragging.moving || dragging.movingLoad)) showPreview(dragging, pointer(event));
    const drag = clearDrag();
    if (drag.camera) return;
    if (drag.button && drag.far) suppressClick = drag.button;
    if (drag.preview?.placementY !== undefined) drag.preview.piece.y = drag.preview.placementY;
    if (drag.preview?.piece && drag.moving) {
      const {piece} = drag.preview;
      if (drag.turning) movePiece(drag.moving, {[drag.turning]: piece[drag.turning], y: piece.y}, drag.before);
      else movePiece(drag.moving, {x: piece.x, y: piece.y, z: piece.z}, drag.before);
    } else if (drag.preview?.piece && drag.kind) {
      makePiece(drag.kind, null, drag.preview.piece);
    } else if (drag.preview?.load) {
      releaseWeight(drag);
    } else if (!drag.far && !drag.button && tool === "weight") {
      if (drag.hit?.load) {
        selectedLoad = drag.hit.load.id;
        render();
      } else if (drag.hit?.piece && drag.hit.top) {
        selectedLoad = null;
        positionWeight(drag.hit.point[0], drag.hit.point[2], true, false);
      } else announce("Click an upward-facing timber surface or use the position controls.");
    } else if (!drag.far && !drag.button && mode === "build" && tool !== "orbit") {
      if (tool === "saw") markCut(drag.hit?.piece, drag.hit?.point);
      else if (drag.rotateHandle) setTool("rotate");
      else choosePiece(drag.moving || drag.hit?.piece);
    }
  });
  function cancelDrag(event) {
    if (event.pointerId !== dragging?.id) return;
    const drag = clearDrag();
    if (drag.button && drag.far) suppressClick = drag.button;
    render();
  }
  document.addEventListener("pointercancel", cancelDrag);
  document.addEventListener("lostpointercapture", cancelDrag);
  canvas.addEventListener("contextmenu", event => event.preventDefault());
  canvas.addEventListener("auxclick", event => event.preventDefault());
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    scene.zoom(Math.exp(-event.deltaY * .0014));
  }, {passive: false});
  document.addEventListener("keydown", event => {
    if (event.target.matches("input, select, textarea") || $("dialog[open]") || event.altKey) return;
    const key = event.key.toLowerCase();
    const modifier = event.ctrlKey || event.metaKey;
    const piece = mode === "build" && state.pieces.find(p => p.id === state.selected);
    if (dragging && key !== "escape") return;
    if ((event.ctrlKey || event.metaKey) && (key === "z" || key === "y")) {
      event.preventDefault();
      undo(key === "y" || event.shiftKey);
    }
    if (modifier && mode === "build" && ["c", "v", "d"].includes(key)) {
      if ((key === "v" && copiedPiece) || (key !== "v" && piece)) {
        event.preventDefault();
        if (key === "c") copyPiece();
        if (key === "v") pastePiece();
        if (key === "d") makePiece(piece.kind, piece);
      }
      return;
    }
    const arrows = {arrowleft: ["x", -1], arrowright: ["x", 1], arrowup: [modifier ? "y" : "z", modifier ? 1 : -1], arrowdown: [modifier ? "y" : "z", modifier ? -1 : 1]};
    if (piece && arrows[key] && (!modifier || key === "arrowup" || key === "arrowdown")) {
      event.preventDefault();
      const [axis, direction] = arrows[key];
      const value = piece[axis] + (event.shiftKey ? 10 : 1) * snap * direction;
      movePiece(piece, {[axis]: M.clamp(Number(value.toFixed(4)), ...fieldLimits[axis])});
      return;
    }
    if (modifier) return;
    if (key === "f") scene.fit(piece || null);
    if (key === "+" || key === "=") scene.zoom(1.2);
    if (key === "-") scene.zoom(1 / 1.2);
    if (piece && key === "d") movePiece(piece, {y: M.clamp(piece.y - M.bottom(piece), ...fieldLimits.y)});
    if (key === "r" && mode === "build") openMeasurements();
    if (key === "v") setTool(mode === "test" ? "weight" : "select");
    if (key === "o") setTool("orbit");
    if (key === "n" && mode === "build") setTool("nail");
    if (key === "l" && mode === "build") setTool("lift");
    if (key === "escape") {
      if (dragging) cancelDrag({pointerId: dragging.id});
      setTool(mode === "test" ? "weight" : "select");
    }
    if (key === "delete" && mode === "build") removePiece();
  });

  buildPalette();
  save();
  render();
})();
