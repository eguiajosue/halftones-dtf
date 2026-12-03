const TILE_PX = 128;

const DEFAULTS = {
  lpi: 30, angle: 33, htType: "ROUND", halftone: true, knockout: true,
  knockoutColor: { r: 0, g: 0, b: 0 }, shirt: { r: 0, g: 0, b: 0 }, linked: true,
  black: 7, gamma: 2.0, white: 100, outBlack: 0, outWhite: 255, shadow: 0,
  cleanup: "none", defringe: false, nativeFinal: true
};

const HT_TYPES = ["ROUND", "LINE", "DIAMOND", "ELLIPSE"];
const CLEANUPS = ["none", "standard", "high"];

const state = {
  phase: "IDLE",          // IDLE | RUNNING | ACTIVE
  srcDocId: null,         // documento original (no se toca)
  workDocId: null,        // duplicado "<doc> - Prep"
  layers: {},             // IDs: art, shirt, mapGroup, mapArt, mapBg, ko, desat, levels, threshold, halftone
  settings: JSON.parse(JSON.stringify(DEFAULTS)),
  previewMode: "shirt",
  shadowOn: false,
  hostBusy: 0,           // Operaciones modales internas, no cambios de documento del usuario
  applyInvalidated: false, // Un acabado interrumpido exige preparar de nuevo
  setPatternOk: null,     // null = sin probar; true/false = si cambiar el motivo "en sitio" funciona (se conserva entre documentos)
  maskStale: true         // Solo se limpia tras generar la máscara completa
};

function resetState() {
  state.phase = "IDLE";
  state.srcDocId = null;
  state.workDocId = null;
  state.layers = {};
  state.previewMode = "shirt";
  state.shadowOn = false;
  state.applyInvalidated = false;
  state.maskStale = true;
}

module.exports = { TILE_PX, DEFAULTS, HT_TYPES, CLEANUPS, state, resetState };
