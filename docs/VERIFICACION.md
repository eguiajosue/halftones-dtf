# Verificación pendiente en Photoshop

El plugin se escribió sin poder ejecutarlo en Photoshop. Antes de distribuirlo, valida en UDT cada punto marcado `🔍` en `src/` (graba la operación a mano y usa **Copiar como JavaScript**) y corre el plan de pruebas T1–T15 de la especificación.

## Desviaciones respecto a la especificación (decisiones de implementación)
- **Motivos sin PSD manual:** en vez de `HalftoneLibrary.psd` (que exige crearlo a mano en Photoshop), el plugin abre `assets/tiles/ht_*.png` y ejecuta *Definir motivo* una vez por sesión (`layers.js › ensurePattern`). Riesgo: la clave exacta del descriptor `make pattern` y si el relleno admite el motivo solo por nombre (sin `ID`). Si falla, crea `assets/HalftoneLibrary.psd` como indica §6.3 y adapta `makeHalftoneLayer`.
- **DOM en vez de batchPlay** para agrupar (`createLayerGroup`), duplicar capa y mover (`moveBelow/moveAbove`) y para crear el documento final (`documents.add` + `layer.duplicate(doc)`).
- **MAP BG:** capa sólida del color de knockout bajo `MAP ART`, para que el arte transparente cuente como fondo (§8.2).
- **MAP THRESHOLD:** umbral 128 dentro del grupo, visible solo con el semitono desactivado.
- Knockout desactivado → máscara rellena de blanco (§8.2). El realce de sombras se aplica a `ART` y a `MAP ART`.
- Los 4 tipos de motivo (Redondo, Línea, Diamante, Elipse) están en la UI; el motor nativo (opción "Trama de precisión de Photoshop") es el método 2 de §6.4.

## Descriptores a validar (§18)
- [ ] `selectAllLayers` + `newPlacedLayer` · [ ] `make pattern` (Definir motivo) y `make contentLayer/patternLayer` con `scale`/`angle`
- [ ] `createLayerGroup`, `moveBelow/moveAbove`, `layer.duplicate(doc)`, `documents.add`
- [ ] `adaptCorrect` y borrado del filtro inteligente (`filterFX` índice 1)
- [ ] Máscara desde selección (`set selection` ← canal RGB, `make` máscara `revealSelection`; sustituye a `applyImageEvent`, que fallaba con "error de programa"). El método 2 (trama nativa) usa `applyImageEvent`; si falla, informa el error y exige seleccionar el método 1 explícitamente
- [ ] `minimum` + `preserveShape`, `defringe`, `median`, `thresholdClassEvent`, `thresholdClassEvent` como capa de ajuste
- [ ] Respuesta de `showColorPicker` · [ ] `duplicate merged` · [ ] `convertMode bitmapMode/halftoneScreen`
- [ ] Polaridad (T2): si los puntos salen invertidos, invertir los tiles (`255 - v`) y regenerar con `npm run tiles`.

## Optimización de rendimiento — descriptores nuevos a validar (paso 3)
- [ ] Batch `[make, …, get layerID]` (`layers.js › makeAndId`): el `get` devuelve la capa recién creada. En el semitono, el `set` de modo Hard Mix va con `_target: targetLayer` dentro del mismo batch (antes por ID).
- [ ] `convertMode` con `depth: 8` (`pipeline.js › ensure8Bit`) en documentos de 16/32 bits; si falla, el plugin sigue sin convertir.
- [ ] Aplicar: la selección de máscara + limpieza + erosión van en un solo `batchPlay`, y `select RGB` + `rasterizeLayer` + `delete máscara apply` + `defringe` en otro. Comparar el resultado con la versión anterior.
- [ ] Aplicar no recalcula una máscara vigente en ninguna vista; si está pendiente, la calcula una sola vez.
- [ ] Realce de sombras en un solo batch (`select` + `delete filterFX` + `adaptCorrect` por capa); si el batch falla, cae al camino paso a paso.
- [ ] Los `moveBelow/moveAbove` del DOM se mantienen: no hay descriptor `move` por ID validado para sustituirlos.

## Optimización de rendimiento — descriptores nuevos a validar (paso 4)
- [ ] Cambiar el tipo de semitono con `set` sobre la capa existente (`layers.js › setHalftonePattern`) y confirmación con `get` de la capa (el nombre `HT <TIPO>` debe aparecer). Si no se confirma, el plugin recuerda `state.setPatternOk = false` y vuelve a crear/mover/borrar la capa. Comprobar visualmente que el motivo cambia de verdad.
- [ ] Los 4 motivos se definen al pulsar Preparar (`pipeline.js`), una vez por sesión; revisar que no queden duplicados en el panel Motivos.
- [ ] `Document.mergeVisibleLayers()` antes de redimensionar, solo al reducir. Comprobar transparencia y que el resultado coincide con el flujo anterior; al ampliar no se aplana (texto/vectores nítidos).
- [ ] Aplicar: `work.duplicate(name)` tras borrar SHIRT COLOR y MAP GROUP en lugar de `documents.add` + `layer.duplicate`. Revisar perfil ICC, transparencia, resolución y nombre «- Prepped»; si el resultado no tiene 1 capa, cae al camino clásico.

## Integración precisión + rendimiento (#10 / #11)

- [ ] Prenda, Alfa y Máscara usan la misma máscara de ART. Original puede diferir el cálculo. Al volver a otra vista se calcula una sola vez si quedó pendiente.
- [ ] Aplicar con caché vigente: cero llamadas adicionales a nativeScreenMask. Con caché pendiente: una llamada. Aplicar desde Original habilita la máscara antes del acabado.
- [ ] Motor nativo por defecto, limpieza ninguna. Los presets antiguos conservan valores explícitos. Si el motor nativo falla, no se genera salida por motivos sin autorización: seleccionar manualmente el motor alternativo.
- [ ] Bitmap temporal a 1–4×, presupuesto 64 MP para seleccionar factor; documentos mayores a 64 MP van a 1×. Confirmar memoria y tiempos reales.
- [ ] Validar especialmente applyImageEvent (canal gris/documento temporal), máscara revealAll, selección RGB/Mask, resizeImage bicúbico y restauración al fallar. El camino nativo ya no calcula primero la composición por motivos.
- [ ] Probar sombras y escritura de LPI/ángulo seguida inmediatamente de Aplicar, cambios rápidos, cancelación, cambio de documento y Undo manual con capas existentes. Verificar coincidencia de alfa sin limpieza ni de-fringe.
- [ ] Ejecutar npm run check (incluye tools/test_integration.js) y npm run build. Los tests simulados verifican flujo y descriptores enviados, no aceptación por el host ni calidad visual.

- [ ] El temporal nativo no activa el bloqueo por documento equivocado ni cancela los ajustes pendientes. Un acabado interrumpido después de empezar a modificar ART exige cancelar y preparar de nuevo.
