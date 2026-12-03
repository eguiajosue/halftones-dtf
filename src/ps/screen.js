// Trama nativa compartida por la vista previa y Aplicar.
const { app, constants } = require("photoshop");
const { state } = require("../state");
const { dimPx } = require("../util");
const { bp, layerById, selectLayer, channel, docById } = require("./bp");

const { previewDescs, vis } = require("./preview");

const SHAPES = { ROUND: "round", LINE: "line", DIAMOND: "diamond", ELLIPSE: "ellipse" };

function supersamplingFactor(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("Dimensiones de trama inválidas");
  }
  return Math.max(1, Math.min(4, Math.floor(Math.sqrt(64000000 / (width * height)))));
}

async function nativeScreenMask({ lpi, angle, htType }, prepareMask) {
  const work = app.activeDocument;
  const L = state.layers;

  let tmp = null;
  let failure = null;
  const width = dimPx(work.width);
  const height = dimPx(work.height);
  const factor = supersamplingFactor(width, height);
  try {
    await bp([{ _obj: "select", _target: [channel("RGB")], makeVisible: false },
      vis(L.halftone, false), vis(L.threshold, false),
      vis(L.art, false), vis(L.shirt, false), vis(L.mapGroup, true)]);
    await bp({ _obj: "duplicate", _target: [{ _ref: "document", _enum: "ordinal", _value: "targetEnum" }],
      name: "__ht_tmp", merged: true });
    const duplicate = app.activeDocument;
    if (!duplicate || duplicate.id === work.id) throw new Error("No se creó el documento temporal de trama");
    tmp = duplicate;
    await bp([
      { _obj: "convertMode", to: { _class: "grayscaleMode" } },
      { _obj: "convertMode", to: { _obj: "bitmapMode",
        resolution: { _unit: "densityUnit", _value: work.resolution * factor },
        method: { _enum: "method", _value: "halftoneScreen" },
        frequency: { _unit: "densityUnit", _value: lpi },
        angle: { _unit: "angleUnit", _value: angle },
        shape: { _enum: "shape", _value: SHAPES[htType] || "round" } } },
      { _obj: "convertMode", to: { _class: "grayscaleMode" }, ratio: 1 }
    ]);
    if (factor > 1) {
      await tmp.resizeImage(width, height, work.resolution, constants.ResampleMethod.BICUBIC);
    }
    app.activeDocument = work;
    // No sustituir la máscara anterior hasta que el bitmap esté listo.
    await prepareMask();
    await selectLayer(L.art);
    await bp([
      { _obj: "select", _target: [channel("mask")], makeVisible: false },
      { _obj: "applyImageEvent", with: { _obj: "calculation",
        to: [channel("gray"), docById(tmp.id)],
        calculation: { _enum: "calculationType", _value: "normal" } } }
    ]);
  } catch (e) {
    failure = e;
    throw e;
  } finally {
    let cleanupError = null;
    try {
      if (tmp) await tmp.closeWithoutSaving();
    } catch (e) { cleanupError = e; }
    try {
      app.activeDocument = work;
      await bp([vis(L.halftone, true), vis(L.threshold, false),
        ...previewDescs(state.previewMode)]);
    } catch (e) { cleanupError = cleanupError || e; }
    if (cleanupError) {
      console.log("Restauración de trama nativa:", cleanupError);
      if (!failure) throw cleanupError;
    }
  }
}

module.exports = { nativeScreenMask, supersamplingFactor };
