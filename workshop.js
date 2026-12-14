(() => {
  "use strict";

  const M = window.BridgeModel;
  const STL = window.BridgeSTL;
  const {Scene, thumbnail} = window.BridgeScene;
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const icons = {
    model: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.9.4c0 2-3 2.4-3 4.1m0 3.5h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    hammer: '<path d="m14 6 4 4 2-2-4-4a3.3 3.3 0 0 0-4.7 0L9 6.3m0 0 5 5M9 6.3 6.5 8.8l2.2 2.3-5.5 5.6a1.6 1.6 0 0 0 2.2 2.2l5.6-5.5 2.3 2.2 2.5-2.5-1.8-1.8M14 6l-2 2"/>',
    weight: '<path d="M9 7a3 3 0 1 1 6 0m-8 0h10l3 13H4z"/><path d="M12 11v5m-2-2h4"/>',
    shake: '<path d="M2 12h4l2-7 4 14 3-14 3 7h4"/>',
    scale: '<path d="M14 4h6v6m0-6-7 7M4 14v6h6m-6 0 7-7"/>',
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

  const table = new URLSearchParams(window.location.search).get("workshop") === "table";
  const workshop = table ? "table" : "bridge";
  const presets = table ? M.tablePresets : M.presets;
  const stagingX = table ? -5.6 : M.banks[0].x;
  const storageKey = `${workshop}-workshop-design-v1`;
  const canvas = $("#scene");
  const viewport = $("#viewport");
  const dragHelper = $("#drag-helper");
  const inspector = $("#inspector-body");
  const fieldLimits = {
    l: [M.minLength, 15], h: [.002, 2.5], w: [.002, table ? 11 : 4.8],
    x: [-10, 10], y: [-.1, table ? 12 : 6], z: table ? [-7, 7] : [-5, 5],
    rz: [-180, 180], ry: [-180, 180], rx: [-180, 180]
  };
  const dimensions = ["l", "w", "h"];
  const gapLabel = `${M.millimetres(M.gapSpan)} mm`;
  const fittedMessage = `STL bridge fitted to the ${gapLabel} gap. Open Load test to place weights.`;
  const maxPieces = 75;
  const maxLoads = 40;
  const history = [];
  const future = [];
  let state = restore();
  let mode = "build";
  let tool = "select";
  let anchor = null;
  let selectedLoad = null;
  let testTarget = null;
  let weight = 5;
  let weightFootprint = "wide";
  let acceleration = .45;
  let resizePercent = 100;
  let loadX = 0;
  let loadZ = 0;
  let result = null;
  let testedAt = null;
  let reportScale = 1;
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
  let snap = M.fromMillimetres(5);
  let rotationAxis = "ry";
  let pendingStl = null;
  let stlRead = 0;
  const weightLimits = [.01, 2500];

  if (table) {
    document.title = "Table Workshop";
    $("#workshop-brand").textContent = document.title;
    $("#bridge-workshop-link").removeAttribute("aria-current");
    $("#table-workshop-link").setAttribute("aria-current", "page");
    $("#page-title").firstChild.textContent = "Build a table";
    $("#workshop-intro").textContent = "Build a timber table and test it under weight and simulated shaking.";
    $("#challenge-title").textContent = "The table challenge";
    $("#challenge-description").textContent = "Build a stable table. Compare how leg spacing and bracing affect its response to shaking.";
    canvas.setAttribute("aria-label", "Interactive 3D table workspace with a shake platform");
    $("#quake-mode").hidden = false;
    $("#earthquake-help").hidden = false;
    $("#load-example").lastChild.textContent = " Load example table";
    $("#stl-fit-option").hidden = true;
  }

  const scene = new Scene(canvas, () => {
    const scope = mode === "build" ? {...(dragging?.resized ?? state), loads: []} : testScope();
    return {
      workshop,
      pieces: scope.pieces.filter(piece => piece.id !== (dragging?.far ? dragging.moving?.id : null)),
      nails: scope.nails,
      loads: scope.loads.filter(load => load.id !== (dragging?.far ? dragging.movingLoad?.id : null)),
      selected: mode === "build" ? state.selected : null, pin: anchor, selectedLoad, result,
      held: dragging?.preview, cutDistance: tool === "saw" ? cutDistance : null,
      showHandles: mode === "build" && (tool === "select" || tool === "rotate"), rotating: tool === "rotate",
      scaling: mode === "build" && tool === "scale"
    };
  });

  function testScope() {
    if (table) return {workshop, pieces: state.pieces, nails: state.nails, loads: state.loads};
    const model = state.pieces.find(piece => piece.id === testTarget && M.isStlBridge(piece));
    const loads = state.loads.filter(load => (load.testTarget ?? null) === (model?.id ?? null) ||
      (model && state.pieces.length === 1 && load.testTarget == null));
    return model ? {workshop, pieces: [model], nails: [], loads} : {workshop, pieces: state.pieces, nails: state.nails, loads};
  }

  function restore() {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey));
      if (data?.pieces && Array.isArray(data.pieces) && Array.isArray(data.nails) && Array.isArray(data.loads) && Number.isInteger(data.next)) return data;
    } catch {
      // The workshop can run with storage disabled.
    }
    return table ? M.blank() : M.example();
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
    $("#materials").innerHTML = Object.entries(presets).map(([kind, p]) => `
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
    $$("[data-art]").forEach(el => thumbnail(el, el.dataset.art, presets));
  }

  function setMode(next) {
    mode = next;
    if (!table && next === "test") {
      const piece = state.pieces.find(piece => piece.id === state.selected);
      if (M.isStlBridge(piece)) testTarget = piece.id;
      else if (piece || !state.pieces.some(piece => piece.id === testTarget && M.isStlBridge(piece))) testTarget = null;
    }
    tool = next === "build" ? "select" : "weight";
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
    resizePercent = 100;
    render();
  }

  function updateViews() {
    $$("[data-view]").forEach(button => button.setAttribute("aria-pressed", button.dataset.view === scene.camera.mode));
  }

  function render(keepInspector = false) {
    const testing = mode !== "build";
    const shaking = mode === "quake";
    $("#build-mode").setAttribute("aria-pressed", !testing);
    $("#test-mode").setAttribute("aria-pressed", mode === "test");
    $("#quake-mode").setAttribute("aria-pressed", shaking);
    $("#build-supplies").hidden = testing;
    $("#test-supplies").hidden = !testing;
    $("#material-title").textContent = testing ? "Test weights" : "Materials";
    $("#material-subtitle").textContent = testing ? `Drag weights onto the ${workshop}` : "Radiata pine · Drag to build";
    $("#inspect-title").textContent = shaking ? "Earthquake test" : testing ? "Load test" : "Piece settings";
    $("#inspect-subtitle").textContent = shaking ? "Test how your table handles shaking" : testing ? "Measure what your design holds" : "Edit the selected piece";
    $("#inspect-icon").innerHTML = icon(shaking ? "shake" : testing ? "weight" : "sliders");
    $("#nail-tool").setAttribute("aria-pressed", tool === "nail");
    const select = $("#select-tool");
    select.setAttribute("aria-label", testing ? "Place or move weights" : "Select and move");
    select.title = testing ? "Place or move weights (V)" : "Select and move (V)";
    select.setAttribute("aria-pressed", tool === "select" || tool === "weight");
    $("#lift-tool").hidden = testing;
    $("#lift-tool").setAttribute("aria-pressed", tool === "lift");
    $("#cut-tool").hidden = testing;
    $("#cut-tool").setAttribute("aria-pressed", tool === "saw");
    $("#scale-tool").hidden = testing;
    $("#scale-tool").disabled = !state.pieces.length;
    $("#scale-tool").setAttribute("aria-pressed", tool === "scale");
    $("#snap-control").hidden = testing;
    $("#orbit-tool").setAttribute("aria-pressed", tool === "orbit");
    $("#undo").disabled = !history.length;
    $("#redo").disabled = !future.length;
    $$("[data-weight]").forEach(button => button.setAttribute("aria-pressed", testing && tool === "weight" && +button.dataset.weight === weight));
    const {pieces, nails} = testing ? testScope() : state;
    const pairCount = nails.reduce((sum, j) => sum + j.count, 0);
    $("#counts").textContent = `${pieces.length} ${pieces.length === 1 ? "piece" : "pieces"} · ${pairCount} ${pairCount === 1 ? "nail" : "nails"}`;
    const hint = tool === "nail"
      ? anchor ? "Click a touching piece to add a nail" : "Click the first piece to nail"
      : tool === "weight" ? "Drag a weight onto your design or click to place"
      : tool === "scale" ? "Drag the corner handle to resize the structure"
      : tool === "saw" ? "Click a piece to mark a crosscut"
      : tool === "rotate" ? "Drag left or right to rotate · Shift snaps to 45°"
      : tool === "lift" ? "Drag a piece up or down"
      : tool === "orbit" ? "Drag to orbit · Scroll to zoom" : "Drag to move · Right-drag to orbit";
    $("#view-hint").innerHTML = icon(tool === "nail" ? "link" : tool === "weight" ? "weight" : "mouse") + hint;
    canvas.dataset.tool = tool;
    if (!keepInspector) {
      inspector.innerHTML = testing ? testInspector() : buildInspector();
      inspector.querySelectorAll("[data-art]").forEach(el => thumbnail(el, el.dataset.art, presets));
    }
    updateViews();
    scene.request();
  }

  function fieldDisplay(value, unit = "mm") {
    return Number((unit === "mm" ? M.toMillimetres(value) : value).toFixed(4));
  }

  function numberField(key, title, value, unit = "mm", limits = fieldLimits[key], step = .1) {
    return `<label><span class="field-label">${title}</span><span class="number-wrap"><input type="number" data-field="${key}" data-unit="${unit}" value="${fieldDisplay(value, unit)}" min="${fieldDisplay(limits[0], unit)}" max="${fieldDisplay(limits[1], unit)}" step="${step}"><span aria-hidden="true">${unit}</span></span></label>`;
  }

  function fieldValue(field) {
    return field.dataset.unit === "mm" ? M.fromMillimetres(field.valueAsNumber) : field.valueAsNumber;
  }

  function dimensionLimits(piece, key) {
    if ((piece.stlBridge || table && piece.stl) && dimensions.includes(key)) return [.002, 15];
    return piece.stl && dimensions.includes(key) ? [.002, fieldLimits[key][1]] : fieldLimits[key];
  }

  function resizeLimits() {
    const sizes = state.pieces.flatMap(piece => dimensions.map(key => [piece[key], dimensionLimits(piece, key)]));
    return [
      Math.min(1, Math.max(.05, ...sizes.map(([size, limits]) => limits[0] / size))),
      Math.max(1, Math.min(4, ...sizes.map(([size, limits]) => limits[1] / size)))
    ];
  }

  function applyResize(resized, factor, before) {
    if (!resized || Math.abs(factor - 1) < .0001) return;
    resizePercent = 100;
    edit(() => { state = resized; }, before);
    announce(`Structure resized to ${Math.round(factor * 100)}%.`);
  }

  function importedTriangles() {
    return state.pieces.reduce((sum, piece) => sum + (piece.stl?.count ?? 0), 0);
  }

  function escapeHtml(value) {
    const entities = {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"};
    return value.replace(/[&<>"']/g, char => entities[char]);
  }

  function selectedMass(piece) {
    const unit = M.isStlBridge(piece) ? " estimated pine" : piece.stl ? " box estimate" : " pine";
    return `#${piece.id} · ${M.pineMass(piece).toFixed(2)} kg${unit}`;
  }

  function stlStatus(message, error = false) {
    const status = $("#stl-status");
    status.textContent = message;
    status.dataset.error = String(error);
    $("#stl-add").disabled = true;
  }

  function stlPlacement() {
    const complete = $("#stl-as-bridge").checked;
    $("#stl-scale").disabled = complete;
    $("#stl-add").textContent = complete ? "Add bridge" : "Add part";
    if (!pendingStl) return null;
    const metres = STL.dimensions(pendingStl.asset, $("#stl-units").value, $("#stl-up").value);
    const sizes = Object.fromEntries(dimensions.map(key => [key, metres[key] / M.metresPerUnit]));
    const scale = complete ? 100 * M.stlFitLength / Math.max(sizes.l, sizes.w) : $("#stl-scale").valueAsNumber;
    if (!complete && (!Number.isFinite(scale) || scale < .01 || scale > 10000)) {
      stlStatus("Enter a scale from 0.01% to 10,000%.", true);
      return null;
    }
    const finalSizes = Object.fromEntries(dimensions.map(key => [key, sizes[key] * scale / 100]));
    const invalid = dimensions.some(key => {
      const [min, max] = dimensionLimits({stl: true, stlBridge: complete}, key);
      return !Number.isFinite(finalSizes[key]) || finalSizes[key] < min - 1e-9 || finalSizes[key] > max + 1e-9;
    });
    const summary = `Length ${M.millimetres(finalSizes.l)} mm · Width ${M.millimetres(finalSizes.w)} mm · Height ${M.millimetres(finalSizes.h)} mm`;
    if (invalid) {
      stlStatus(complete ? "This model’s proportions exceed the workspace limits. Check the up axis." : `${summary}. Change the units or scale to fit the workspace.`, true);
      return null;
    }
    if (state.pieces.length >= maxPieces || importedTriangles() + pendingStl.asset.count > STL.maxSceneFaces) {
      stlStatus("This design is at its limit for pieces or STL triangles. Remove a part before importing another.", true);
      return null;
    }
    stlStatus(complete ? `${summary}. Target length across the gap is ${M.millimetres(M.stlFitLength)} mm, including 10 mm on each support.` : summary);
    $("#stl-add").disabled = false;
    return complete ? sizes : finalSizes;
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
    if (!piece || piece.stl) {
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
    if (!piece || piece.stl || cutDistance === null || state.pieces.length >= maxPieces) {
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
    if (tool === "scale" && state.pieces.length) {
      const range = resizeLimits().map(value => value * 100);
      return `<p class="simulation-note">Drag the corner handle or enter a percentage.</p>
        ${numberField("structure-scale", "Structure size", resizePercent, "%", range, .1)}
        <div class="inspector-actions"><button type="button" class="button primary" data-action="scale-structure">${icon("scale")} Apply scale</button></div>`;
    }
    const p = state.pieces.find(p => p.id === state.selected);
    const selectList = state.pieces.length ? `
      <details class="piece-list" ${listOpen || !p ? "open" : ""}>
        <summary>Find a piece</summary>
        <select id="piece-list" aria-label="Find a piece"><option value="">Choose a piece</option>${state.pieces.map(piece => `<option value="${piece.id}" ${piece.id === state.selected ? "selected" : ""}>${pieceName(piece)}</option>`).join("")}</select>
      </details>` : "";
    const measurements = `<button class="text-button measurements-link" type="button" data-action="measure">${icon("ruler")} Measurements</button>`;
    const paste = `<button class="button outline" type="button" data-action="paste" ${copiedPiece ? "" : "disabled"}>${icon("paste")} Paste</button>`;
    if (!p) return `<p class="empty">${state.pieces.length ? "Select a wood piece in the 3D view to change its shape, size, and position." : `Add timber to start your ${workshop}.`}</p><div class="inspector-actions">
      ${paste}
    </div>${measurements}${selectList}`;
    const cut = tool === "saw" ? `<div class="cut-controls">
        ${p.stl ? '<p class="simulation-note">Resize the imported model with its dimensions below.</p>'
          : cutDistance === null ? '<p class="simulation-note">This piece is too short for another crosscut.</p>'
          : `${numberField("cut", "Length from marked end", cutDistance, "mm", sawLimits(p))}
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
      <div class="selected-item${p.stl ? " stl-detail" : ""}">${p.stl
        ? `<span class="material-art stl-art">${icon("model")}</span><span><strong>${escapeHtml(p.stl.fileName)}</strong><small id="selected-mass">${selectedMass(p)}</small></span>`
        : `<span class="material-art"><canvas width="94" height="82" data-art="${p.kind}" aria-hidden="true"></canvas></span><span><strong>${p.name}</strong><small id="selected-mass">${selectedMass(p)}</small></span>`}</div>
      ${cut}
      ${rotate}
      ${p.stl ? "" : `<label><span class="field-label">Shape</span><select data-field="shape">${p.shape === "cut" ? '<option value="cut" selected>Cut profile</option>' : ""}${Object.entries(M.shapes).map(([id, name]) => `<option value="${id}" ${p.shape === id ? "selected" : ""}>${name}</option>`).join("")}</select></label>`}
      <span class="field-heading">DIMENSIONS</span>
      <div class="field-row">
        ${numberField("l", "Length", p.l, "mm", dimensionLimits(p, "l"))}
        ${numberField("w", "Width", p.w, "mm", dimensionLimits(p, "w"))}
        ${numberField("h", "Height", p.h, "mm", dimensionLimits(p, "h"))}
      </div>
      ${p.stl ? `<label class="stl-lock"><input type="checkbox" data-field="lock-size" ${p.lockSize !== false ? "checked" : ""}> Keep proportions</label>` : ""}
      ${p.stl && !table ? `
        <button class="text-button" type="button" data-action="fit-stl">${icon("ruler")} Fit across supports</button>
        <p class="simulation-note">Fits a complete bridge to the ${gapLabel} gap with 10 mm of bearing on each end.</p>` : ""}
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
        ${p.stl ? "" : `<button type="button" class="button outline" data-action="mark-cut">${icon("saw")} Saw</button>`}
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
    const {pieces, loads} = testScope();
    const importedBridges = table ? [] : state.pieces.filter(M.isStlBridge);
    const isolated = pieces.length === 1 && pieces[0].id === testTarget;
    const total = Math.round(loads.reduce((sum, load) => sum + load.mass, 0) * 100) / 100;
    const current = loads.find(load => load.id === selectedLoad);
    const footprint = current ? current.footprint ?? "wide" : weightFootprint;
    const shaking = mode === "quake";
    const force = value => value.toLocaleString("en-AU", {maximumFractionDigits: 1});
    const reportName = `${workshop}-${shaking ? "earthquake" : "load-test"}`;
    const tabletop = result && (result.tableFlex?.[result.critical] ?? Object.values(result.tableFlex ?? {})[0]);
    const resultPanel = result
      ? `<div class="test-result ${result.passed ? "" : "fail"}" role="status">
          <strong>${result.acceleration ? result.passed ? "Withstood shaking" : "Failed during shaking"
            : result.total ? (result.passed ? `Held ${result.total} kg` : `Failed at ${result.total} kg`) : (result.passed ? "Held under its own weight" : "Failed under its own weight")}</strong>
          ${!result.passed ? `<p>${result.cause}</p>` : ""}
          ${result.passed && result.sag > 0 ? `<p>Estimated sag ${(result.sag * 1000).toFixed(isolated ? 2 : 1)} mm.</p>` : ""}
          ${result.maxTwist >= .0001 ? `<p>Estimated twist ${(result.maxTwist * 180 / Math.PI).toFixed(2)}°.</p>` : ""}
          ${result.tipped ? `<p>${result.tipped} ${result.tipped === 1 ? "piece tipped" : "pieces tipped"}.</p>` : ""}
          ${result.fallen ? `<p>${result.fallen} ${result.fallen === 1 ? "piece fell" : "pieces fell"}.</p>` : ""}
          ${tabletop ? `<p>Estimated tabletop thickness ${Number((tabletop.thickness * 1000).toFixed(1))} mm, with ${M.millimetres(tabletop.span)} mm between supports.</p>` : ""}
          ${result.unmeasuredTabletops ? '<p>The mesh did not provide enough detail to estimate tabletop bending for every imported model.</p>' : ""}
          ${result.unmeasuredSupports ? '<p>The mesh did not provide closed sections for every imported support. Those supports use approximate dimensions.</p>' : ""}
          ${result.peak > 0 ? `<p>Peak demand ${Math.round(result.peak * 100)}% of limit</p><progress max="100" value="${Math.min(100, Math.round(result.peak * 100))}" aria-label="Structural stress"></progress>` : ""}
        </div>` : "";
    return `
      ${importedBridges.length ? `<label><span class="field-label">Bridge to test</span><select id="test-target">
        <option value="">Whole workspace</option>${importedBridges.map(piece => `<option value="${piece.id}" ${isolated && piece.id === testTarget ? "selected" : ""}>${escapeHtml(piece.stl.fileName)} · #${piece.id}</option>`).join("")}
      </select></label>` : ""}
      <div class="test-total"><span>Total applied mass</span><strong>${total} kg</strong><span>${force(total * M.gravity)} N downward</span>
        ${shaking ? `<span>${force(total * M.gravity * acceleration)} N peak sideways from weights</span>` : ""}</div>
      <div class="test-controls">
        ${shaking ? `<label><span class="field-label">Shaking intensity</span><select id="quake-intensity">
          ${[[.2, "Light"], [.45, "Moderate"], [.8, "Strong"]].map(([value, label]) => `<option value="${value}" ${acceleration === value ? "selected" : ""}>${label} · ${value} g</option>`).join("")}
        </select></label><p class="simulation-note">Pine and weights create sideways force as the platform shakes. Test weights move with the tabletop until it gives way.</p>` : ""}
        <span class="field-heading">${current ? "MOVE SELECTED WEIGHT" : "PLACE BY POSITION"}</span>
        ${current ? "" : numberField("weight-mass", "Weight mass", weight, "kg", weightLimits, .01)}
        <label><span class="field-label">Weight footprint</span><select id="weight-footprint">
          <option value="wide" ${footprint === "wide" ? "selected" : ""}>Full width</option>
          <option value="compact" ${footprint === "compact" ? "selected" : ""}>Compact</option>
        </select></label>
        ${footprint === "wide" ? numberField("load-x", "X", current?.x ?? loadX, "mm", fieldLimits.x) : `<div class="field-row">
          ${numberField("load-x", "X", current?.x ?? loadX, "mm", fieldLimits.x)}
          ${numberField("load-z", "Z", current?.z ?? loadZ, "mm", fieldLimits.z)}
        </div>`}
        <button type="button" class="button outline" data-action="place">${icon(current ? "check" : "plus")} ${current ? "Move weight" : `Place ${weight} kg`}</button>
        <button type="button" class="button primary" data-action="run" ${pieces.length || total ? "" : "disabled"}>${icon("play")} ${shaking ? "Run earthquake test" : "Run load test"}</button>
        <button type="button" class="button outline" data-action="clear-all-loads" title="Remove weights from every test target" ${state.loads.length ? "" : "disabled"}>${icon("trash")} Remove all weights</button>
      </div>
      ${resultPanel}
      ${result ? `<div class="export-controls" aria-label="Test exports">
        <h3>Export ${shaking ? "earthquake test" : "load test"}</h3>
        ${preparedFiles.mp4
          ? `<video controls preload="metadata" aria-label="Load test replay" src="${preparedFiles.mp4}"></video>
            <a class="button outline" href="${preparedFiles.mp4}" download="${reportName}.mp4">${icon("download")} Download MP4 video</a>`
          : `<button class="button outline" type="button" data-action="mp4" ${exportBusy ? "disabled" : ""}>${icon("play")} Render MP4 video</button>`}
        <label><span class="field-label">PDF build scale</span><select id="report-scale">
          ${[[1, "Actual dimensions (1:1)"], ...[2, 4, 10, 20, 25].map(scale => [scale, table ? `1:${scale}` : `1:${scale} · ${M.millimetres(M.gapSpan / scale)} mm gap`])]
            .map(([value, title]) => `<option value="${value}" ${reportScale === value ? "selected" : ""}>${title}</option>`).join("")}
        </select></label>
        ${preparedFiles.pdf
          ? `<a class="button outline" href="${preparedFiles.pdf}" download="${reportName}-report.pdf">${icon("download")} Download PDF report</a>`
          : `<button class="button outline" type="button" data-action="pdf" ${exportBusy ? "disabled" : ""}>${icon("download")} Create PDF report</button>`}
        <p id="export-status" class="export-status" role="status" ${exportMessage ? "" : "hidden"}>${exportMessage}</p>
      </div><button type="button" class="text-button" data-action="reset-test">${icon("refresh")} Reset test view</button>` : ""}
      ${loads.length ? `<ul class="load-list">${loads.map(load => `<li><button type="button" data-load-select="${load.id}" aria-pressed="${selectedLoad === load.id}" title="Select weight">${load.mass} kg · X ${M.millimetres(load.x)} mm${load.footprint === "compact" ? `, Z ${M.millimetres(load.z)} mm` : " · Full width"}</button><button type="button" data-load-delete="${load.id}" title="Remove weight" aria-label="Remove ${load.mass} kg weight">${icon("close")}</button></li>`).join("")}</ul>` : ""}
      ${loads.length && loads.length < state.loads.length ? `<button type="button" class="text-button" data-action="clear-loads">${icon("trash")} Clear this test’s weights</button>` : ""}
      <p class="simulation-note">${shaking ? "The platform shakes side to side. The test includes gravity, timber mass and the weights you placed." : "Gravity starts when you run the test. Pine self-weight is included and movement is magnified."}</p>
      ${isolated ? '<p class="simulation-note">The simulation estimates strength from the STL shape and treats it as connected pine.</p>'
        : table && pieces.some(piece => piece.stl) ? '<p class="simulation-note">Imported tabletop strength is estimated from mesh thickness and support spacing.</p>' : ""}`;
  }

  function makePiece(kind, source = null, placement = null) {
    if (state.pieces.length >= maxPieces) {
      announce(`This design already has ${maxPieces} pieces.`);
      return false;
    }
    if (source?.stl && importedTriangles() + source.stl.count > STL.maxSceneFaces) {
      announce("This design is at its limit for STL triangles.");
      return false;
    }
    const settings = source || presets[kind];
    const place = placement ?? (source ? nextTo(source) : {x: stagingX, y: 0, z: 1.4});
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
    return true;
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
    const trial = structuredClone({...testScope(), result, testedAt});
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
      state.loads = state.loads.filter(load => load.testTarget !== state.selected);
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

  function positionWeight(x, z, snap = true, moveSelected = true, requestedFootprint) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      announce("Enter a valid X and Z position.");
      return;
    }
    const exact = [x, z];
    const {pieces, loads} = testScope();
    const current = moveSelected ? loads.find(load => load.id === selectedLoad) : null;
    const footprint = requestedFootprint ?? (current ? current.footprint ?? "wide" : weightFootprint);
    if (snap) {
      x = M.fromMillimetres(Math.round(M.toMillimetres(x)));
      z = M.fromMillimetres(Math.round(M.toMillimetres(z)));
      if (!M.weightPlacement(pieces, {x, z, footprint})) [x, z] = exact.map(n => Math.round(n * 1000) / 1000);
    }
    const top = M.weightPlacement(pieces, {x, z, footprint});
    if (!top) {
      announce("Place the weight on your design’s surface.");
      return false;
    }
    if (!current && loads.length >= maxLoads) {
      announce(`You can place up to ${maxLoads} weights in one test.`);
      return false;
    }
    loadX = x;
    loadZ = top.z;
    const position = {x, z: top.z, y: top.y, width: top.width, footprint};
    edit(() => {
      if (current) Object.assign(current, position);
      else {
        const target = pieces.length === 1 && pieces[0].id === testTarget ? testTarget : null;
        state.loads.push({id: state.next++, mass: weight, ...position, testTarget: target});
      }
    });
    return true;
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
  $("#quake-mode").onclick = () => { if (table && mode !== "quake") setMode("quake"); };
  $("#select-tool").onclick = () => setTool(mode === "build" ? "select" : "weight");
  $("#lift-tool").onclick = () => setTool("lift");
  $("#cut-tool").onclick = () => {
    if (tool === "saw") setTool("select");
    else {
      tool = "saw";
      anchor = null;
      markCut(state.pieces.find(piece => piece.id === state.selected));
    }
  };
  $("#scale-tool").onclick = () => setTool(tool === "scale" ? "select" : "scale");
  $("#snap").onchange = event => { snap = M.fromMillimetres(+event.target.value); };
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
  $("#import-stl").onclick = () => {
    pendingStl = null;
    stlRead++;
    $("#stl-form").reset();
    stlPlacement();
    stlStatus("Select an ASCII or binary STL file.");
    $("#stl-dialog").showModal();
  };
  for (const id of ["#stl-close", "#stl-cancel"]) $(id).onclick = () => $("#stl-dialog").close();
  $("#stl-file").onchange = async event => {
    const request = ++stlRead;
    pendingStl = null;
    const [file] = event.target.files;
    if (!file) {
      stlStatus("Select an ASCII or binary STL file.");
      return;
    }
    stlStatus("Reading the model…");
    try {
      if (file.size > STL.maxBytes) throw new Error("Choose an STL file no larger than 5 MB.");
      const bytes = await file.arrayBuffer();
      if (request !== stlRead || !$("#stl-dialog").open) return;
      pendingStl = {asset: STL.parse(bytes), fileName: file.name};
      stlPlacement();
    } catch (error) {
      if (request === stlRead && $("#stl-dialog").open) stlStatus(error.message, true);
    }
  };
  for (const id of ["#stl-units", "#stl-up", "#stl-scale", "#stl-as-bridge"]) $(id).addEventListener("input", stlPlacement);
  $("#stl-form").onsubmit = event => {
    event.preventDefault();
    const sizes = stlPlacement();
    if (!sizes) return;
    const stl = STL.encode(pendingStl.asset, $("#stl-up").value, pendingStl.fileName);
    const piece = {...sizes, stl, name: "STL part", color: "#74979c", shape: "square",
      x: stagingX, y: sizes.h / 2, z: 1.4, rx: 0, ry: 0, rz: 0};
    const complete = $("#stl-as-bridge").checked;
    const placement = complete ? M.fitStlBridge(piece) : state.pieces.some(other => M.touching(piece, other, 0)) ? nextTo(piece) : piece;
    if (makePiece("stl", piece, placement)) {
      $("#stl-dialog").close();
      pendingStl = null;
      announce(complete ? fittedMessage : "STL added. Select its dimensions to resize it.");
    }
  };
  $("#measurements-body").addEventListener("click", event => {
    const row = event.target.closest("[data-measure-piece]");
    if (!row) return;
    $("#measurements-dialog").close();
    setTool("select");
    choosePiece(state.pieces.find(piece => piece.id === +row.dataset.measurePiece));
  });

  function requestDesign(useExample) {
    pendingDesign = useExample ? (table ? M.exampleTable : M.example) : M.blank;
    if (!state.pieces.length && !state.loads.length) {
      replaceDesign();
      return;
    }
    const dialog = $("#design-dialog");
    dialog.returnValue = "cancel";
    $("#design-title").textContent = useExample ? `Load the example ${workshop}?` : "Start a new design?";
    $("#design-description").textContent = useExample ? `The example replaces your current ${workshop} and weights. You can undo it.` : `This clears your current ${workshop} and weights. You can undo it.`;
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
      testTarget = null;
    });
    if (pendingDesign === M.exampleTable) {
      scene.view("iso");
      if (scene.eye) scene.fit();
    }
  }
  $("#new-design").onclick = () => requestDesign(false);
  $("#load-example").onclick = () => requestDesign(true);
  $("#design-dialog").addEventListener("close", event => {
    if (event.target.returnValue === "replace") replaceDesign();
  });

  inspector.addEventListener("toggle", event => {
    if (event.target.querySelector("#piece-list") && event.target.isConnected) listOpen = event.target.open;
  }, true);
  function updateWeightField(field) {
    if (Number.isFinite(field.valueAsNumber)) weight = M.clamp(Math.round(field.valueAsNumber * 100) / 100, ...weightLimits);
    inspector.querySelector('[data-action="place"]').lastChild.textContent = ` Place ${weight} kg`;
    $$("[data-weight]").forEach(button => button.setAttribute("aria-pressed", +button.dataset.weight === weight));
  }
  inspector.addEventListener("input", event => {
    if (event.target.dataset.field === "weight-mass") updateWeightField(event.target);
  });
  inspector.addEventListener("change", event => {
    const field = event.target.dataset.field;
    if (event.target.id === "test-target") {
      testTarget = +event.target.value || null;
      selectedLoad = null;
      loadX = loadZ = 0;
      result = null;
      clearPreparedFiles();
      render();
    } else if (event.target.id === "weight-footprint") {
      const footprint = event.target.value;
      const {pieces, loads} = testScope();
      const current = loads.find(load => load.id === selectedLoad);
      if (current) {
        const contact = footprint === "compact" && !M.topAt(pieces, current.x, current.z)
          ? M.weightPlacement(pieces, current)?.contacts[0] : null;
        if (!positionWeight(contact?.x ?? current.x, contact?.z ?? current.z, false, true, footprint)) render();
      } else {
        weightFootprint = footprint;
        render();
      }
    } else if (event.target.id === "quake-intensity") {
      acceleration = +event.target.value;
      result = null;
      clearPreparedFiles();
      render();
    } else if (event.target.id === "report-scale") {
      reportScale = +event.target.value;
      clearPreparedFiles("pdf");
      render();
    } else if (event.target.id === "piece-list") {
      const piece = state.pieces.find(p => p.id === +event.target.value);
      if (tool === "saw") markCut(piece);
      else choosePiece(piece);
    } else if (field === "rotation-axis") {
      rotationAxis = event.target.value;
    } else if (field === "lock-size") {
      const piece = state.pieces.find(p => p.id === state.selected);
      if (piece?.stl) {
        edit(() => { piece.lockSize = event.target.checked; }, undefined, () => true);
      }
    } else if (field === "cut") {
      const piece = state.pieces.find(p => p.id === state.selected);
      const value = fieldValue(event.target);
      if (piece && Number.isFinite(value)) cutDistance = M.clamp(value, ...sawLimits(piece));
      event.target.value = fieldDisplay(cutDistance);
      scene.request();
    } else if (field === "weight-mass") {
      updateWeightField(event.target);
      event.target.value = weight;
    } else if (field === "structure-scale") {
      const percent = event.target.valueAsNumber;
      if (Number.isFinite(percent)) resizePercent = M.clamp(percent / 100, ...resizeLimits()) * 100;
      event.target.value = Number(resizePercent.toFixed(2));
    } else if (field === "load-x" || field === "load-z") {
      const value = fieldValue(event.target);
      if (Number.isFinite(value)) {
        if (field === "load-x") loadX = M.clamp(value, ...fieldLimits.x);
        else loadZ = M.clamp(value, ...fieldLimits.z);
      }
    } else if (field) {
      const p = state.pieces.find(p => p.id === state.selected);
      if (!p) return;
      const entered = fieldValue(event.target);
      const value = field === "shape"
        ? event.target.value
        : Number.isFinite(entered) ? M.clamp(entered, ...dimensionLimits(p, field)) : p[field];
      if (value !== p[field]) {
        const joints = state.nails.length;
        edit(() => {
          const keepBase = !["x", "y", "z"].includes(field);
          const beforeBottom = keepBase ? M.bottom(p) : 0;
          if (p.stl && p.lockSize !== false && dimensions.includes(field)) {
            const minScale = Math.max(...dimensions.map(key => dimensionLimits(p, key)[0] / p[key]));
            const maxScale = Math.min(...dimensions.map(key => dimensionLimits(p, key)[1] / p[key]));
            const scale = M.clamp(value / p[field], minScale, maxScale);
            dimensions.forEach(key => { p[key] *= scale; });
          } else p[field] = value;
          if (field === "shape" && value !== "cut") delete p.profile;
          if (keepBase) p.y += beforeBottom - M.bottom(p);
          detachSeparatedNails(p);
          if (tool === "saw" && !p.stl) {
            const bounds = sawLimits(p);
            cutDistance = bounds[1] < bounds[0] ? null : M.clamp(cutDistance ?? p.l / 2, ...bounds);
          }
        }, undefined, () => joints === state.nails.length && field !== "shape" && (field !== "l" || p.stl) && tool !== "saw");
        if (event.target.isConnected) {
          event.target.value = field === "shape" ? p[field] : fieldDisplay(p[field], event.target.dataset.unit);
          if (p.stl && dimensions.includes(field)) dimensions.forEach(key => {
            inspector.querySelector(`[data-field="${key}"]`).value = fieldDisplay(p[key]);
          });
          inspector.querySelector('[data-field="y"]').value = fieldDisplay(p.y);
          $("#selected-mass").textContent = selectedMass(p);
        }
      } else event.target.value = field === "shape" ? value : fieldDisplay(value, event.target.dataset.unit);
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
    if (action === "scale-structure") {
      const percent = inspector.querySelector('[data-field="structure-scale"]').valueAsNumber;
      const bounds = M.structureBounds(state.pieces);
      if (bounds && Number.isFinite(percent)) {
        const factor = M.clamp(percent / 100, ...resizeLimits());
        applyResize(M.scaleStructure(state, bounds.pivot, factor), factor);
      }
    }
    if (action === "fit-stl") {
      const piece = state.pieces.find(p => p.id === state.selected);
      if (piece?.stl) {
        const fitted = M.fitStlBridge(piece);
        if (dimensions.some(key => fitted[key] > dimensionLimits(fitted, key)[1])) {
          announce("This model’s proportions exceed the workspace limits. Check its up axis.");
        } else {
          movePiece(piece, fitted);
          announce(fittedMessage);
        }
      }
    }
    if (action === "place") {
      const mass = inspector.querySelector('[data-field="weight-mass"]');
      if (mass) updateWeightField(mass);
      const x = fieldValue(inspector.querySelector('[data-field="load-x"]'));
      const zField = inspector.querySelector('[data-field="load-z"]');
      const z = zField ? fieldValue(zField) : loadZ;
      positionWeight(M.clamp(x, ...fieldLimits.x), M.clamp(z, ...fieldLimits.z), false);
    }
    if (action === "run") {
      result = M.simulate({...testScope(), acceleration: mode === "quake" ? acceleration : 0});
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
    if (action === "clear-all-loads" && state.loads.length) {
      edit(() => {
        state.loads = [];
        selectedLoad = null;
      });
      announce("All weights removed. Use Undo to restore them.");
    }
    if (action === "clear-loads") {
      const ids = new Set(testScope().loads.map(load => load.id));
      edit(() => { state.loads = state.loads.filter(load => !ids.has(load.id)); selectedLoad = null; });
    }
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
    const piece = drag.moving || {...presets[drag.kind], kind: drag.kind};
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
    const {pieces} = testScope();
    const footprint = drag.movingLoad ? drag.movingLoad.footprint ?? "wide" : weightFootprint;
    let [x, z] = rounded;
    let top = M.weightPlacement(pieces, {x, z, footprint});
    if (!top) {
      [x, z] = [point[0], point[2]].map(n => Math.round(n * 1000) / 1000);
      top = M.weightPlacement(pieces, {x, z, footprint});
    }
    if (footprint === "compact" && !hit?.piece && !side) top = null;
    return {load: {...drag.movingLoad, mass: drag.movingLoad?.mass ?? drag.mass, x, z: top?.z ?? z, width: top?.width, footprint}, y: (top ? top.y : point[1]) + .22,
      supported: !!top};
  }

  function showPreview(drag, position) {
    if (drag.resize) {
      const offset = M.sub(position, drag.start);
      const ratio = 1 + M.dot(offset, drag.direction) / M.dot(drag.direction, drag.direction);
      drag.factor = M.clamp(drag.coarse ? Math.round(ratio * 20) / 20 : ratio, ...drag.limits);
      drag.resized = M.scaleStructure(drag.before, drag.pivot, drag.factor);
      dragHelper.hidden = false;
      dragHelper.textContent = `${Math.round(drag.factor * 100)}% · Release to resize`;
      scene.request();
      return;
    }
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
    announce("Place weights on your design’s surface before running the test.");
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
    const handle = tool === "scale" && scene.scaleHandle;
    if (handle && (hit?.piece || Math.hypot(start[0] - handle.x, start[1] - handle.y) <= 16)) {
      const [x, y] = scene.project(handle.pivot);
      const direction = [Math.max(26, handle.x - x), Math.min(-26, handle.y - y)];
      dragging = {id: event.pointerId, start, resize: true, direction, pivot: handle.pivot, limits: resizeLimits(),
        before: structuredClone(state)};
      canvas.setPointerCapture(event.pointerId);
      return;
    }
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
    if (drag.button || drag.moving || drag.movingLoad || drag.resize) {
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
    if (dragging.far && (dragging.button || dragging.moving || dragging.movingLoad || dragging.resize)) showPreview(dragging, pointer(event));
    const drag = clearDrag();
    if (drag.camera) return;
    if (drag.resize) {
      applyResize(drag.resized, drag.factor, drag.before);
      return;
    }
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
    if (key === "v") setTool(mode === "build" ? "select" : "weight");
    if (key === "o") setTool("orbit");
    if (key === "n" && mode === "build") setTool("nail");
    if (key === "l" && mode === "build") setTool("lift");
    if (key === "escape") {
      if (dragging) cancelDrag({pointerId: dragging.id});
      setTool(mode === "build" ? "select" : "weight");
    }
    if (key === "delete" && mode === "build") removePiece();
  });

  buildPalette();
  save();
  render();
})();
