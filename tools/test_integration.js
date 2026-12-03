// Tests de regresión simulados; no sustituyen Photoshop UXP real.
const fs = require("fs");
const path = require("path");
const assert = require("assert/strict");
async function run(load, assert) {
  const cases = [];
  const test = async (name, fn) => { await fn(); cases.push(name); };
  const st = { layers: {art:1,shirt:2,mapGroup:3,mapArt:4,mapBg:5,ko:6,desat:7,levels:8,threshold:9,halftone:10}, workDocId:42, previewMode:"shirt", maskStale:false, setPatternOk:null };
  const doc = { id:42, layers:Object.values(st.layers).map(id=>({id,layers:[]})) };
  const app = {activeDocument:doc};
  let count=0, failRefresh=false;
  const no=async()=>{};
  const layerMocks={setSolid:no,setSolids:no,setLevels:no,setShadowBoost:no,setHalftoneParams:no,setHalftonePattern:async()=>true};
  const live=load("src/ps/live.js",{"photoshop":{app},"../state":{state:st},"./bp":{modal:async(n,f)=>f(),findLayer:()=>{},selectLayer:no},"./layers":layerMocks,"./mask":{refreshMask:async()=>{count++;if(failRefresh)throw Error("test");st.maskStale=false}},"./preview":{setPreviewMode:no}});
  await test("Máscara actualiza",async()=>{st.previewMode="mask";await live.sync({},new Set(["ht"]));assert(count===1&&!st.maskStale,"mask stale")});
  await test("Original difiere; Alfa consume una vez",async()=>{st.previewMode="original";await live.sync({},new Set(["levels"]));assert(count===1&&st.maskStale,"defer");st.previewMode="alpha";await live.sync({},new Set(["preview"]));await live.sync({},new Set(["preview"]));assert(count===2&&!st.maskStale,"cache")});
  await test("Error no valida caché",async()=>{failRefresh=true;try{await live.sync({},new Set(["ht"]));throw Error("expected failure")}catch(e){assert(e.message==="test"&&st.maskStale,"failed refresh stale")}failRefresh=false});
  let bpCalls=[],nativeCalls=0;
  const bp=async(d)=>{bpCalls.push(...(Array.isArray(d)?d:[d]));return []};
  const channel=v=>({_ref:"channel",_value:v}), layerById=id=>({_ref:"layer",_id:id});
  const prev={vis:(id,on)=>({_obj:on?"show":"hide",id}),previewDescs:()=>[]};
  const mask=load("src/ps/mask.js",{"../state":{state:st},"./bp":{bp,layerById,channel},"./preview":prev,"./screen":{nativeScreenMask:async(s,prepare)=>{nativeCalls++;await prepare()}}});
  await test("Nativo sin composición de motivo",async()=>{await mask.refreshMask({nativeFinal:true,halftone:true,knockout:true});assert(nativeCalls===1&&!st.maskStale,"native count");assert(!bpCalls.some(d=>d._obj==="set"&&d.to?._value==="RGB"),"redundant pattern composition")});
  await test("Knockout apagado no llama motor",async()=>{await mask.refreshMask({nativeFinal:true,halftone:true,knockout:false});assert(nativeCalls===1&&!st.maskStale,"knockout")});
  let closed=0,resize=[],failConvert=false,prepared=0;
  const work={id:42,width:{value:2000},height:{value:2000},resolution:300};
  const tmp={id:43,resizeImage:async(...a)=>resize.push(a),closeWithoutSaving:async()=>closed++};
  const host={activeDocument:work};
  const screen=load("src/ps/screen.js",{"photoshop":{app:host,constants:{ResampleMethod:{BICUBIC:"bicubic"}}},"../state":{state:st},"../util":{dimPx:v=>typeof v==="number"?v:v.value},"./bp":{bp:async(d)=>{const ds=Array.isArray(d)?d:[d];if(ds.some(x=>x._obj==="duplicate"))host.activeDocument=tmp;if(failConvert&&ds.some(x=>x._obj==="convertMode"))throw Error("conversion");},layerById,channel,selectLayer:no,docById:id=>({_id:id})},"./preview":prev});
  await test("Factores y límites de 64 MP",async()=>{for(const [w,h,f] of [[1000,1000,4],[2000,2000,4],[2500,2500,3],[3500,3500,2],[4500,5400,1],[8000,8000,1],[6614,11811,1]])assert(screen.supersamplingFactor(w,h)===f,"factor "+w)});
  await test("Conversión y cierre normal",async()=>{await screen.nativeScreenMask({lpi:30,angle:33,htType:"ROUND"},async()=>prepared++);assert(closed===1&&host.activeDocument===work&&prepared===1&&resize[0][0]===2000,"cleanup normal")});
  await test("Error conserva máscara anterior y cierra temporal",async()=>{failConvert=true;try{await screen.nativeScreenMask({lpi:30,angle:33,htType:"ROUND"},async()=>prepared++);throw Error("expected failure")}catch(e){assert(e.message==="conversion","original failure")}assert(closed===2&&host.activeDocument===work&&prepared===1,"cleanup failure")});
  await test("Aplicar reutiliza máscara vigente y activa ART desde Original",async()=>{
    let refreshed=0, descriptors=[], validated=0;
    const state={workDocId:42,layers:{art:1,shirt:2,mapGroup:3},previewMode:"original",maskStale:false};
    const art={id:1}, shirt={id:2,delete:async()=>{}}, map={id:3,delete:async()=>{}};
    const out={id:44,layers:[art]};
    const work={id:42,title:"test - Prep",layers:[art,shirt,map],duplicate:async()=>out,closeWithoutSaving:async()=>{}};
    const app={documents:[work],activeDocument:work};
    const pipeline=load("src/ps/pipeline.js",{
      "photoshop":{app,constants:{}}, "../state":{state,resetState:()=>{},HT_TYPES:[]},
      "../util":{dimPx:v=>v}, "./bp":{bp:async(d)=>descriptors.push(...(Array.isArray(d)?d:[d])),modal:async(n,f)=>f({reportProgress:()=>{},isCancelled:false}),px:v=>v,layerById,channel,findLayer:(d,id)=>d.layers.find(x=>x.id===id),baseName:v=>v},
      "./layers":{}, "./mask":{refreshMask:async()=>{refreshed++;state.maskStale=false}},
      "./preview":{}, "./live":{validateState:()=>validated++}
    });
    await pipeline.applyPrep({cleanup:"none",defringe:false});
    assert(refreshed===0&&validated===1&&state.applyInvalidated,"valid mask reused");
    assert(descriptors.some(d=>d._obj==="set"&&d.to?.userMaskEnabled===true),"mask re-enabled");
    state.maskStale=true; state.applyInvalidated=false; app.activeDocument=work;
    await pipeline.applyPrep({cleanup:"none",defringe:false});
    assert(refreshed===1,"stale mask computed only once");
  });
  await test("Eventos ignoran el documento temporal durante modal",async()=>{
    let listener,locks=0,unlocks=0;
    const state={phase:"ACTIVE",workDocId:42,hostBusy:1};
    const app={documents:[{id:42},{id:43}],activeDocument:{id:43}};
    const events=load("src/ps/events.js",{"photoshop":{app,action:{addNotificationListener:(e,fn)=>listener=fn}},"../state":{state},"../util":{debounce:fn=>fn}});
    events.init({onLock:()=>locks++,onUnlock:()=>unlocks++,onWorkClosed:()=>{throw Error("closed")},onIdleChange:()=>{}});
    listener("select"); assert(locks===0,"temporary must not lock UI");
    state.hostBusy=0; app.activeDocument={id:42}; listener("select"); assert(unlocks===1,"restore work");
    app.activeDocument={id:43}; listener("select"); assert(locks===1,"actual external switch locks");
  });
  await test("Modal libera hostBusy aunque falle el historial",async()=>{
    const state={hostBusy:0};
    const bp=load("src/ps/bp.js",{"photoshop":{app:{activeDocument:{id:42}},action:{},core:{executeAsModal:async f=>f({hostControl:{suspendHistory:async()=>{throw Error("history")}}})}},"../state":{state}});
    try{await bp.modal("test",async()=>{throw Error("unexpected")},{history:true});throw Error("expected failure")}catch(e){assert(e.message==="history","original error")}
    assert(state.hostBusy===0,"modal released");
  });
  return cases;
}
function load(file, mocks) {
  const m = { exports: {} };
  const src = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  new Function("module", "exports", "require", src)(m, m.exports, key => {
    if (!(key in mocks)) throw Error("Missing mock " + key);
    return mocks[key];
  });
  return m.exports;
}
run(load, assert).then(cases => console.log("OK: " + cases.join("; "))).catch(e => { console.error(e); process.exitCode = 1; });
