'use strict';
var $ = function (s) { return document.querySelector(s); };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function fmt(v, d) { return v == null || !isFinite(v) ? '—' : Number(v).toFixed(d == null ? 2 : d); }
function verdict(c) { return c.pass ? '<span class="pass">满足</span>' : '<span class="fail">不满足</span>'; }

function readParams() {
  var f = new FormData($('#params')), p = {};
  f.forEach(function (v, k) { p[k] = v; });
  ['swl','radius','rmin','rmax','hoistSpeed','liftHeight','slewSpeed','motorPower','rigging','g','hs',
   'alphaAbove','alphaBelow','alphaBelowMin','psi','apiCv','riggingAbove','riggingBelow','falls','sheaveEta',
   'guideSheaves','ropeSafetyReq','ropeBreaking','ropeDia','diaRatio','sheaveDia','drumDia','drumLayers',
   'groovePitch','hoistEta','gearRatio','gearEta','motorCount','motorDp','motorDispSel','cylThrust','cylCount',
   'cylDesignP','cylBore','cylRod','cylVext','cylVret','cylBuckleL','cylMu','cylBuckleReq','ctLoad','ctSpeed','ctEta',
   'geoBaseX','geoBaseY','geoRodAlong','geoRodPerp','geoBoomLen','geoBoomWeight','geoBoomCg','geoPhiH','geoPhiD',
   'geoAlphaMin','geoAlphaMax','geoSway','geoWindMoment',
   'slewBoomWeight','slewBoomCg','slewTowerWeight','slewTowerCg','slewOtherWeight','slewPhiH','slewHeel','slewTrim',
   'slewWindP','slewWindArea','slewWindCoeff','slewWindArm','slewStartTime','slewRaceDia','slewFriction','slewFs',
   'slewBearingFaAllow','slewBearingMAllow','slewBoltCount','slewBoltPitch','slewBoltProof','slewBoltArea',
   'slewBoltYield','slewBoltReq','slewDriveCount','slewReducerRatio','slewReducerRated','slewRingTeeth',
   'slewPinionTeeth','slewModule','slewGearForceMax','slewBrakeTorque','slewMotorDp','slewMotorDispSel',
   'pumpSimFactor','pumpFlowFactor','pumpCount','pumpDisp','pumpSpeed','pumpEtaV','pumpSysP','pumpRatedP',
   'matYield','matTensile','matBeta','matN','matCompFactor','matE','strPhiH','strPhiD','strK1','strTestFactor',
   'strWindFactor','strLoadWindCoeff','strBuckleN','towerPlateT','towerPlateB','towerPlatePhi',
   'frontQi','frontLi','frontQ','frontLq','frontS','mainQi','mainLi','mainQ','mainLq','mainS',
   'shaftYield','shaftN','plateAllow','pinSupD','pinSupR','pinSupM','pinSupPlateB','pinSupPlateN',
   'pinSheaveD','pinSheaveF','pinSheaveSpan','pinSheavePlateB','bearingLoad','bearingRatedStatic',
   'bearingRatedDyn','bearingReq','cylPinD','cylPinSpan','cylPinPlateB',
   'chartHook','chartRopeDensity','chartPaidAbove','chartPaidBelow','persGross','persRopeActual',
   'persSlingRated','persBasketRated','persHsLimit','persWindLimit','persWindActual',
   'stowWindSpeed','stowWindCoeff','stowTilt','stowAccelV','stowAccelH','stowBoomMass','stowBoomH','stowBoomArea',
   'stowTowerMass','stowTowerH','stowTowerArea','stowOtherMass','stowOtherH','stowOtherArea',
   'stowArea','stowModulus','stowSupportDist','stowBoomCgDist','stowLoadFactor','stowPinD','stowPinSpan','stowPlateB','stowPlateN'
  ].forEach(function (k) { p[k] = p[k] === '' || p[k] == null ? null : Number(p[k]); });
  ['tower','front','main','base'].forEach(function (pre) {
    ['B','H','Tt','Tb','Ts','D','T','Len','Mu','Axial','Moment','Shear'].forEach(function (suf) {
      var k = pre + suf; p[k] = p[k] === '' || p[k] == null ? null : Number(p[k]);
    });
  });
  p.optPersonnel = !!p.optPersonnel; p.optSubsea = !!p.optSubsea; p.optCT = !!p.optCT;
  p.persCTLocked = !!p.persCTLocked; p.optAHC = !!p.optAHC; p.persAHCLocked = !!p.persAHCLocked; p.optStowed = !!p.optStowed;
  return p;
}


/* 参数校验：填错给中文报错，不生成坏文件。返回错误字符串数组。 */
function validateParams(p) {
  var errs = [];
  function pos(key, label) { if (!(Number(p[key]) > 0)) errs.push(label + ' 必须为正数（当前：' + p[key] + '）'); }
  function range(key, label, lo, hi) {
    var v = Number(p[key]);
    if (!(v >= lo && v <= hi)) errs.push(label + ' 应在 ' + lo + '–' + hi + ' 之间（当前：' + p[key] + '）');
  }
  pos('swl', 'SWL (t)'); pos('radius', '对应幅度 R (m)'); pos('rmin', 'Rmin (m)'); pos('rmax', 'Rmax (m)');
  pos('liftHeight', '起升高度 (m)'); pos('hoistSpeed', '起升速度 (m/min)');
  pos('slewSpeed', '回转速度 (r/min)'); pos('motorPower', '主电机总功率 (kW)');
  range('hs', 'Hs (m)', 0, 15);
  if (Number(p.rmin) >= Number(p.rmax)) errs.push('Rmin 必须小于 Rmax');
  if (Number(p.radius) < Number(p.rmin) || Number(p.radius) > Number(p.rmax))
    errs.push('对应幅度 R 应在 Rmin–Rmax 之间');
  range('alphaAbove', 'αCZ 水上', 0.5, 4); range('alphaBelow', 'αCZ 水下', 0.5, 5);
  range('psi', 'ΨCZ', 0.5, 2);
  if (p.apiCv != null && p.apiCv !== '') range('apiCv', 'API Cv', 0.5, 5);
  pos('falls', '倍率 mq'); range('sheaveEta', '单滑轮效率', 0.5, 1);
  pos('ropeBreaking', '钢丝绳破断拉力 (kN)'); pos('ropeDia', '绳径 ds (mm)');
  pos('cylBore', '油缸缸径 D (mm)'); pos('cylRod', '油缸杆径 d (mm)');
  if (Number(p.cylRod) >= Number(p.cylBore)) errs.push('油缸杆径 d 必须小于缸径 D');
  pos('cylCount', '缸数'); pos('cylDesignP', '油缸设计压力 (bar)');
  pos('slewRaceDia', '回转滚道直径 d0 (m)');
  pos('matYield', '材料屈服强度 σs (MPa)'); pos('matTensile', '材料抗拉强度 σb (MPa)');
  if (Number(p.matTensile) < Number(p.matYield)) errs.push('抗拉强度 σb 不应小于屈服强度 σs');
  ['tower', 'front', 'main', 'base'].forEach(function (pre) {
    var nm = { tower: '塔身', front: '前臂架', main: '主臂架', base: '基柱' }[pre];
    var type = p[pre + 'SecType'] || 'box';
    if (type === 'tube') { pos(pre + 'D', nm + '圆管外径 D (mm)'); pos(pre + 'T', nm + '圆管壁厚 t (mm)');
      if (2 * Number(p[pre + 'T']) >= Number(p[pre + 'D'])) errs.push(nm + '圆管壁厚 2t 必须小于外径 D'); }
    else if (type === 'solidRound') pos(pre + 'D', nm + '实心圆直径 d (mm)');
    else { pos(pre + 'B', nm + '截面宽 b (mm)'); pos(pre + 'H', nm + '截面高 h (mm)');
      if (type === 'box') { pos(pre + 'Tt', nm + '上翼缘厚 (mm)'); pos(pre + 'Tb', nm + '下翼缘厚 (mm)');
        pos(pre + 'Ts', nm + '腹板厚 (mm)');
        if (2 * Number(p[pre + 'Ts']) >= Number(p[pre + 'B'])) errs.push(nm + '腹板厚 2ts 必须小于截面宽 b');
        if (Number(p[pre + 'Tt']) + Number(p[pre + 'Tb']) >= Number(p[pre + 'H'])) errs.push(nm + '上下翼缘厚之和必须小于截面高 h'); } }
    pos(pre + 'Len', nm + '构件计算长度 L (mm)');
  });
  if (Number(p.geoAlphaMin) > Number(p.geoAlphaMax)) errs.push('仰角扫描 αmin 不能大于 αmax');
  range('geoAlphaMin', '仰角扫描 αmin (°)', -30, 90); range('geoAlphaMax', '仰角扫描 αmax (°)', -30, 90);
  String(p.chartCases || '').split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (line) {
    var parts = line.split(/[,，\s]+/).filter(Boolean);
    if (parts.length < 2 || !(Number(parts[0]) > 0) || !(Number(parts[1]) > 0))
      errs.push('载荷表每行应为「半径m,SWL t」且为正数：' + line);
  });
  if (!String(p.chartCases || '').trim()) errs.push('多工况载荷表不能为空（每行 半径m,SWL t）');
  return errs;
}
function assertValid(p) {
  var errs = validateParams(p);
  if (errs.length) throw new Error('参数有误，请修改：\n' + errs.join('；'));
}
if (typeof window !== 'undefined') window.validateParams = validateParams;

var lastRows = [];
function compute(p) {
  var C = window.CraneCalc;
  var daf = C.daf({ swl_t: p.swl, alphaAbove: p.alphaAbove, alphaBelow: p.alphaBelow, alphaBelowMin: p.alphaBelowMin,
    psiCZ: p.psi, apiCv: p.apiCv, riggingAbove_t: p.riggingAbove, riggingBelow_t: p.riggingBelow,
    ropeSafetyCargo: p.ropeSafetyReq });
  var hoist = C.hoist({ swl_t: p.swl, rigging_t: p.rigging, g: p.g, falls: p.falls, sheaveEfficiency: p.sheaveEta,
    guideSheaves: p.guideSheaves, ropeSafetyRequired: p.ropeSafetyReq, ropeBreaking_kN: p.ropeBreaking,
    ropeDiameter_mm: p.ropeDia, diameterRatio_e: p.diaRatio, sheaveDiameter_mm: p.sheaveDia,
    drumDiameter_mm: p.drumDia, drumLayers: p.drumLayers, groovePitch_mm: p.groovePitch,
    liftHeight_m: p.liftHeight, hoistSpeed_m_min: p.hoistSpeed, hoistEfficiency: p.hoistEta,
    gearRatio: p.gearRatio, gearEfficiency: p.gearEta, motorCount: p.motorCount,
    motorPressureDrop_bar: p.motorDp, motorDisplacementSelected_cm3_rev: p.motorDispSel || null });
  var geo = C.cylinderGeometry({ load_kN: (p.swl + (p.rigging || 0)) * p.g, phiH: p.geoPhiH, phiD: p.geoPhiD,
    phiDMode: p.geoPhiDMode, boomLength_m: p.geoBoomLen, boomWeight_kN: p.geoBoomWeight, boomCgAlong_m: p.geoBoomCg,
    swayAngle_deg: p.geoSway, windMoment_kNm: p.geoWindMoment,
    baseX_m: p.geoBaseX, baseY_m: p.geoBaseY, rodAlong_m: p.geoRodAlong, rodPerp_m: p.geoRodPerp,
    alphaMin_deg: p.geoAlphaMin, alphaMax_deg: p.geoAlphaMax, alphaStep_deg: 1 });
  var thrustUsed = p.cylThrust > 0 ? p.cylThrust : geo.thrustMax_kN;
  var cyl = C.cylinder({ thrust_kN: thrustUsed, count: p.cylCount, designPressure_bar: p.cylDesignP,
    bore_mm: p.cylBore, rod_mm: p.cylRod, extendSpeed_mm_s: p.cylVext, retractSpeed_mm_s: p.cylVret,
    bucklingLength_mm: p.cylBuckleL, bucklingFactor_mu: p.cylMu, bucklingSafetyRequired: p.cylBuckleReq });
  var slew = C.slew({ swl_t: p.swl, rigging_t: p.rigging, g: p.g, phiH: p.slewPhiH, radius_m: p.radius,
    boomWeight_kN: p.slewBoomWeight, boomCgRadius_m: p.slewBoomCg, towerWeight_kN: p.slewTowerWeight,
    towerCgRadius_m: p.slewTowerCg, otherWeight_kN: p.slewOtherWeight, heel_deg: p.slewHeel, trim_deg: p.slewTrim,
    windPressure_Pa: p.slewWindP, windArea_m2: p.slewWindArea, windCoeff: p.slewWindCoeff, windArm_m: p.slewWindArm,
    slewSpeed_rpm: p.slewSpeed, startTime_s: p.slewStartTime, bearingRaceDiameter_m: p.slewRaceDia,
    frictionModel: p.slewFrictionModel, frictionCoeff: p.slewFriction, dutyFactor_fs: p.slewFs,
    bearingAxialAllow_kN: p.slewBearingFaAllow || null, bearingMomentAllow_kNm: p.slewBearingMAllow || null,
    boltCount: p.slewBoltCount, boltPitchDiameter_mm: p.slewBoltPitch, boltProofLoad_kN: p.slewBoltProof,
    boltStressArea_mm2: p.slewBoltArea, boltYield_MPa: p.slewBoltYield, boltSafetyRequired: p.slewBoltReq,
    driveCount: p.slewDriveCount, reducerRatio: p.slewReducerRatio, reducerRatedTorque_Nm: p.slewReducerRated,
    ringTeeth: p.slewRingTeeth, pinionTeeth: p.slewPinionTeeth, module_mm: p.slewModule,
    gearForceMax_kN: p.slewGearForceMax || null, brakeTorque_Nm: p.slewBrakeTorque,
    motorPressureDrop_bar: p.slewMotorDp, motorDisplacementSelected_cm3_rev: p.slewMotorDispSel || null });
  var cylPower = (cyl.flowExtend_L_min || 0) * (cyl.workingPressure_bar || 0) / 600;
  var pump = C.powerPump({ mechanisms: [
      { name: '起升', power_kW: hoist.hoistPower_kW, flow_L_min: hoist.motorFlowTotal_L_min, pressure_bar: p.motorDp },
      { name: p.cylName, power_kW: cylPower, flow_L_min: cyl.flowExtend_L_min, pressure_bar: cyl.workingPressure_bar },
      { name: '回转', power_kW: slew.drive ? slew.drive.power_kW : 0,
        flow_L_min: slew.drive ? slew.drive.motorFlowTotal_L_min : 0, pressure_bar: p.slewMotorDp }],
    simultaneityFactor: p.pumpSimFactor, flowSimultaneityFactor: p.pumpFlowFactor,
    motorPowerTotal_kW: p.motorPower, pumpCount: p.pumpCount, pumpDisplacement_cm3_rev: p.pumpDisp,
    pumpSpeed_rpm: p.pumpSpeed, pumpVolEfficiency: p.pumpEtaV,
    systemPressure_bar: p.pumpSysP, pumpRatedPressure_bar: p.pumpRatedP });
  var ct = null;
  if (p.optCT) {
    var load = p.ctLoad > 0 ? p.ctLoad : Math.max(0.1, daf.subseaSwlLimit_t);
    ct = C.constantTension({ load_t: load, compSpeed_mps: p.ctSpeed, availablePower_kW: p.motorPower,
      efficiency: p.ctEta, g: p.g });
  }
  // --- 二期 结构与零件强度 ---
  var mat = C.materialAllowable({ yield_MPa: p.matYield, tensile_MPa: p.matTensile, beta: p.matBeta,
    safetyFactor: p.matN, compositeFactor: p.matCompFactor });
  var combo = C.loadCombination({ swl_t: p.swl, rigging_t: p.rigging, g: p.g, phiH: p.strPhiH, phiD: p.strPhiD,
    k1: p.strK1, testFactor: p.strTestFactor, selfWeight_kN: p.slewBoomWeight + p.slewTowerWeight,
    windPressure_Pa: p.slewWindP, windFactor: p.strWindFactor, windCoeff: p.slewWindCoeff,
    boomArea_m2: p.slewWindArea, loadWindCoeff_N_per_kN: p.strLoadWindCoeff });
  function member(pre, name, auto) {
    var sec = C.sectionProperties({ type: p[pre + 'SecType'], width_mm: p[pre + 'B'], height_mm: p[pre + 'H'],
      topThickness_mm: p[pre + 'Tt'], bottomThickness_mm: p[pre + 'Tb'], webThickness_mm: p[pre + 'Ts'],
      diameter_mm: p[pre + 'D'], thickness_mm: p[pre + 'T'] });
    return C.memberCheck({ name: name, section: sec,
      axial_kN: p[pre + 'Axial'] > 0 ? p[pre + 'Axial'] : auto.axial_kN,
      moment_kNm: p[pre + 'Moment'] > 0 ? p[pre + 'Moment'] : auto.moment_kNm,
      shear_kN: p[pre + 'Shear'] > 0 ? p[pre + 'Shear'] : auto.shear_kN,
      allowable_MPa: mat.allowable_MPa, compositeAllowable_MPa: mat.compositeAllowable_MPa,
      length_mm: p[pre + 'Len'], mu: p[pre + 'Mu'], yield_MPa: p.matYield,
      youngsModulus_MPa: p.matE, bucklingSafety: p.strBuckleN });
  }
  var tower = member('tower', '塔身', { axial_kN: slew.verticalForce_kN, moment_kNm: slew.overturnMoment_kNm, shear_kN: slew.horizontalForce_kN });
  var towerPlate = C.plateBuckling({ thickness_mm: p.towerPlateT, width_mm: p.towerPlateB,
    stressRatio_phi: p.towerPlatePhi, yield_MPa: p.matYield, youngsModulus_MPa: p.matE,
    safetyFactor: p.matN, appliedStress_MPa: tower.sigmaNormal_MPa });
  function boom(pre, name) {
    var load = C.cantileverLoad({ selfWeight_kN: p[pre + 'Qi'], selfCgDist_m: p[pre + 'Li'],
      load_kN: p[pre + 'Q'], loadDist_m: p[pre + 'Lq'], ropeTension_kN: p[pre + 'S'],
      phiH: p.strPhiH, phiD: p.strPhiD, k1: p.strK1 });
    var chk = member(pre, name, { axial_kN: load.axial_kN, moment_kNm: load.moment_kNm, shear_kN: load.vertical_kN });
    chk.load = load; return chk;
  }
  var front = boom('front', '前臂架'), main = boom('main', '主臂架');
  var base = member('base', '基柱', { axial_kN: slew.verticalForce_kN, moment_kNm: slew.overturnMoment_kNm, shear_kN: slew.horizontalForce_kN });
  var baseShell = C.shellBuckling({ yield_MPa: p.matYield, youngsModulus_MPa: p.matE,
    thickness_mm: p.baseT, diameter_mm: p.baseD, safetyFactor: p.strBuckleN,
    appliedStress_MPa: base.sigmaNormal_MPa });
  var shaftAllow = p.shaftYield / p.shaftN;
  var pinSup = C.pinCheck({ name: '臂架支撑轴', diameter_mm: p.pinSupD, reaction_kN: p.pinSupR,
    moment_kNm: p.pinSupM, allowable_MPa: shaftAllow, plateThickness_mm: p.pinSupPlateB,
    plateCount: p.pinSupPlateN, plateAllowable_MPa: p.plateAllow });
  var sheaveF = p.pinSheaveF > 0 ? p.pinSheaveF : 2 * hoist.Smax_kN;
  var pinSheave = C.pinCheck({ name: '滑轮轴', diameter_mm: p.pinSheaveD, load_kN: sheaveF,
    span_mm: p.pinSheaveSpan, allowable_MPa: shaftAllow, plateThickness_mm: p.pinSheavePlateB,
    plateCount: 1, plateAllowable_MPa: p.plateAllow });
  var bearing = C.bearingCheck({ load_kN: p.bearingLoad > 0 ? p.bearingLoad : p.pinSupR,
    ratedStatic_kN: p.bearingRatedStatic, ratedDynamic_kN: p.bearingRatedDyn, safetyRequired: p.bearingReq });
  var cylPinLoad = thrustUsed / Math.max(1, p.cylCount || 1);
  var pinCyl = C.pinCheck({ name: '变幅油缸轴', diameter_mm: p.cylPinD, load_kN: cylPinLoad,
    span_mm: p.cylPinSpan, allowable_MPa: shaftAllow, plateThickness_mm: p.cylPinPlateB,
    plateCount: 1, plateAllowable_MPa: p.plateAllow });
  var structure = { mat: mat, combo: combo, tower: tower, towerPlate: towerPlate, front: front, main: main,
    base: base, baseShell: baseShell, shaftAllow: shaftAllow, pinSup: pinSup, pinSheave: pinSheave,
    sheaveF: sheaveF, bearing: bearing, pinCyl: pinCyl, cylPinLoad: cylPinLoad };
  // --- 三期 搁置 / 载人水下深化 / 厂家清单 ---
  var chartCases = String(p.chartCases || '').split(/\n+/).map(function (line) { return line.trim(); })
    .filter(Boolean).map(function (line) {
      var parts = line.split(/[,，\s]+/).filter(Boolean);
      if (parts.length < 2 || !(Number(parts[0]) > 0) || !(Number(parts[1]) > 0))
        throw new Error('载荷表格式应为每行「半径,SWL」：' + line);
      return { radius_m: Number(parts[0]), swl_t: Number(parts[1]) };
    });
  var chart = C.loadChart({ cases: chartCases, alphaAbove: p.alphaAbove, alphaBelow: p.alphaBelow,
    alphaBelowMin: p.alphaBelowMin, psiCZ: p.psi, hookRigging_t: p.chartHook,
    ropeDensity_kg_m: p.chartRopeDensity, paidOutAbove_m: p.chartPaidAbove, paidOutBelow_m: p.chartPaidBelow,
    ropeSafetyCargo: p.ropeSafetyReq, ctAvailablePower_kW: p.optCT ? p.motorPower : 0,
    ctCompSpeed_mps: p.ctSpeed, ctEfficiency: p.ctEta, g: p.g });
  var persLimit = chart.rows.reduce(function (m, x) { return Math.min(m, x.personnelSwlLimit_t); }, Infinity);
  var personnel = p.optPersonnel ? C.personnelCheck({ personnelGross_t: p.persGross,
    personnelLimit_t: isFinite(persLimit) ? persLimit : daf.personnelSwlLimit_t, g: p.g,
    ropeSafetyCargo: p.ropeSafetyReq, ropeSafetyActual: p.persRopeActual,
    slingRated_kN: p.persSlingRated, basketRated_kN: p.persBasketRated,
    hsActual_m: p.hs, hsLimit_m: p.persHsLimit, windActual_mps: p.persWindActual, windLimit_mps: p.persWindLimit,
    constantTensionEnabled: p.optCT, constantTensionLocked: p.persCTLocked,
    ahcEnabled: p.optAHC, ahcLocked: p.persAHCLocked }) : null;
  var stowed = null;
  if (p.optStowed) {
    var windOf = function (area) { return C.stowedWind({ windSpeed_mps: p.stowWindSpeed, windCoeff: p.stowWindCoeff, area_m2: area }); };
    var wBoom = windOf(p.stowBoomArea), wTower = windOf(p.stowTowerArea), wOther = windOf(p.stowOtherArea);
    var comps = [
      { name: '臂架', mass_kg: p.stowBoomMass, height_m: p.stowBoomH, windForce_kN: wBoom.force_kN },
      { name: '塔身', mass_kg: p.stowTowerMass, height_m: p.stowTowerH, windForce_kN: wTower.force_kN, windInCaseA: true },
      { name: '机房/其他', mass_kg: p.stowOtherMass, height_m: p.stowOtherH, windForce_kN: wOther.force_kN }];
    var stowOpts = { components: comps, tilt_deg: p.stowTilt, verticalAccel_g: p.stowAccelV,
      horizontalAccel_g: p.stowAccelH, g: p.g };
    var caseA = C.stowedCase(Object.assign({}, stowOpts, { mode: 'A' }));
    var caseB = C.stowedCase(Object.assign({}, stowOpts, { mode: 'B' }));
    var secA = p.stowArea > 0 ? p.stowArea : base.section.area_mm2;
    var secW = p.stowModulus > 0 ? p.stowModulus : base.section.Wx_mm3;
    var memberOf = function (cs, nm) { return C.stowedMember({ name: nm, area_mm2: secA, Wx_mm3: secW,
      vertical_kN: cs.vertical_kN, moment_kNm: cs.moment_kNm, shear_kN: cs.shear_kN,
      allowable_MPa: mat.allowable_MPa, length_mm: p.baseLen, mu: p.baseMu,
      radiusGyration_mm: Math.min(base.section.rx_mm || 1e9, base.section.ry_mm || 1e9),
      yield_MPa: p.matYield, youngsModulus_MPa: p.matE, bucklingSafety: p.strBuckleN }); };
    var support = C.stowedSupport({ boomWeight_kN: p.stowBoomMass * p.g / 1000,
      cgDist_m: p.stowBoomCgDist, supportDist_m: p.stowSupportDist, loadFactor: p.stowLoadFactor,
      pinDiameter_mm: p.stowPinD, pinSpan_mm: p.stowPinSpan, pinAllowable_MPa: shaftAllow,
      plateThickness_mm: p.stowPlateB, plateCount: p.stowPlateN, plateAllowable_MPa: p.plateAllow });
    stowed = { windPressure_Pa: wBoom.windPressure_Pa, caseA: caseA, caseB: caseB,
      memberA: memberOf(caseA, '搁置工况A截面'), memberB: memberOf(caseB, '搁置工况B截面'),
      support: support, sectionArea_mm2: secA, sectionModulus_mm3: secW };
  }
  var checklist = C.manufacturerChecklist({ optPersonnel: p.optPersonnel, optSubsea: p.optSubsea,
    optCT: p.optCT, ahcEnabled: p.optAHC, apiCv: p.apiCv, alphaAbove: p.alphaAbove, K: daf.K,
    personnelLocked: p.persCTLocked, stowedEnabled: p.optStowed });
  var phase3 = { chart: chart, personnel: personnel, stowed: stowed, checklist: checklist,
    references: C.normativeReferences() };
  return { daf: daf, hoist: hoist, geo: geo, thrustUsed: thrustUsed, cyl: cyl, slew: slew, pump: pump, ct: ct, structure: structure, phase3: phase3 };
}

function rows(p, r) {
  var out = [];
  function add(sec, name, formula, value, unit, check) { out.push({ sec: sec, name: name, formula: formula, value: value, unit: unit, check: check || '' }); }
  add('DAF', '折减系数 K', 'K = α上/α下 = ' + p.alphaAbove + '/' + p.alphaBelow, fmt(r.daf.K, 3), '—');
  add('DAF', '水上总倍数', 'α上×ΨCZ = ' + p.alphaAbove + '×' + p.psi, fmt(r.daf.totalAbove, 3), '—');
  add('DAF', '水下总倍数', 'α下×ΨCZ = ' + p.alphaBelow + '×' + p.psi, fmt(r.daf.totalBelow, 3), '—');
  add('DAF', '水上等效设计钩载', '(SWL+q上)×α上×ΨCZ', fmt(r.daf.designHookAbove_t), 't');
  if (p.optSubsea) add('DAF', '水下 SWL 上限（推导）', 'K×(SWL+q上) − q下', fmt(r.daf.subseaSwlLimit_t), 't');
  if (r.daf.apiCv) add('DAF', 'API Cv 等效钩载 / 控制口径', '(SWL+q上)×Cv（不乘 ΨCZ）', fmt(r.daf.apiDesignHook_t) + ' / ' + r.daf.controlling, 't');
  if (p.optPersonnel) {
    add('载人', '载人 SWL 上限', '50% × 货物 SWL', fmt(r.daf.personnelSwlLimit_t), 't');
    add('载人', '载人绳安全系数下限', 'MAX(2η, 8)', fmt(r.daf.personnelRopeSafetyMin), '—');
  }
  if (r.ct) {
    add('恒张力', '初筛载荷', p.ctLoad > 0 ? '用户填入' : '取水下 SWL 上限', fmt(r.ct.load_t), 't');
    add('恒张力', '补偿功率需求', 'P = m·g·v/η', fmt(r.ct.powerRequired_kW, 1), 'kW',
      r.ct.powerPass == null ? '' : (r.ct.powerPass ? '满足（≤主电机 ' + p.motorPower + ' kW）' : '不满足（>主电机 ' + p.motorPower + ' kW）'));
    add('恒张力', '可用功率下 vmax', 'vmax = P·η/(m·g)', fmt(r.ct.vmax_mps, 3), 'm/s');
  }
  add('起升', '总起升载荷 Q0', 'Q0 = (SWL+q)·g', fmt(r.hoist.Q0_kN, 1), 'kN');
  add('起升', '钢丝绳最大拉力 Smax', 'Smax = Q0/(mq·η^n)', fmt(r.hoist.Smax_kN, 1), 'kN');
  add('起升', '绳破断拉力需求', 'Smax × η绳要求', fmt(r.hoist.ropeBreakingRequired_kN, 1), 'kN');
  add('起升', '绳安全系数（实际）', '破断拉力 / Smax', fmt(r.hoist.ropeSafetyActual), '—');
  add('起升', '滑轮/卷筒最小直径', 'Dmin = e·ds', fmt(r.hoist.minSheaveDrumDiameter_mm, 0), 'mm');
  add('起升', '卷筒绳槽长度 Lt', '[H·mq/(π(Dj·ns+(2ns−1)ds))+3]·Ds', fmt(r.hoist.drumGrooveLength_mm, 1), 'mm');
  add('起升', '卷筒扭矩 M', 'Smax × Dpitch外层/2', fmt(r.hoist.drumTorque_Nm, 0), 'N·m');
  add('起升', '卷筒转速', 'mq·V/(π·Dpitch)', fmt(r.hoist.drumSpeed_rpm, 3), 'r/min');
  add('起升', '起升功率 Nh', 'Q0·V/(60·η总)', fmt(r.hoist.hoistPower_kW, 1), 'kW');
  add('起升', '马达扭矩 Mr（单台）', 'M/(i·η齿·马达数)', fmt(r.hoist.motorTorque_Nm, 0), 'N·m');
  add('起升', '马达转速 nm', 'i × 卷筒转速', fmt(r.hoist.motorSpeed_rpm, 1), 'r/min');
  add('起升', '马达需求排量 qm', '2π·Mr/(Δp·ηmv)', fmt(r.hoist.motorDisplacement_cm3_rev, 1), 'cm³/rev');
  add('起升', '马达总流量', '马达数·nm·qm/(1000·ηv)', fmt(r.hoist.motorFlowTotal_L_min, 1), 'L/min');
  add('油缸', '需求缸径', 'sqrt(4(T/缸数)/(π·p设计))', fmt(r.cyl.requiredBore_mm, 1), 'mm');
  add('油缸', '工作压力', '(T/缸数)/(π·D²/4)', fmt(r.cyl.workingPressure_bar, 1), 'bar');
  add('油缸', '伸出流量（合计）', '缸数·A无杆·v/ηv', fmt(r.cyl.flowExtend_L_min, 1), 'L/min');
  add('油缸', '缩回流量（合计）', '缸数·A有杆·v/ηv', fmt(r.cyl.flowRetract_L_min, 1), 'L/min');
  add('油缸', '杆屈曲临界载荷（合计）', '缸数·π²EJ/(μL)²', fmt(r.cyl.bucklingLoadTotal_kN, 0), 'kN');
  add('油缸', '屈曲安全系数', 'Pk合计 / T', fmt(r.cyl.bucklingSafety), '—');
  add('几何', p.cylName + '几何推力 Tmax', 'T=φd·ΣM/h(α)，α ' + p.geoAlphaMin + '°–' + p.geoAlphaMax + '° 扫描', fmt(r.geo.thrustMax_kN, 1), 'kN');
  add('几何', 'Tmax 对应仰角 / 力臂', 'α / h(α)', fmt(r.geo.alphaAtMax_deg, 0) + ' / ' + fmt(r.geo.armAtMax_m, 3), '° / m');
  add('几何', '力矩构成（Tmax 处）', 'M载 / M臂', fmt(r.geo.mLoadAtMax_kNm, 1) + ' / ' + fmt(r.geo.mBoomAtMax_kNm, 1), 'kN·m');
  add('几何', '油缸安装距 / 行程', '缸长 min–max / 行程', fmt(r.geo.cylinderLengthMin_m, 3) + '–' + fmt(r.geo.cylinderLengthMax_m, 3) + ' / ' + fmt(r.geo.stroke_m, 3), 'm');
  add('几何', '油缸校核采用推力', p.cylThrust > 0 ? '手动覆盖值' : '几何 Tmax', fmt(r.thrustUsed, 1), 'kN');
  var sw = r.slew;
  add('回转', '总垂直力 Gp', 'φh(SWL+q)g+Gb+Gt+G其他', fmt(sw.verticalForce_kN, 1), 'kN');
  add('回转', '总倾覆力矩 M', 'φh(SWL+q)g·R+Gb·lb+Gt·lt', fmt(sw.overturnMoment_kNm, 1), 'kN·m');
  add('回转', '水平力 H', 'Gp·tanβ+风力', fmt(sw.horizontalForce_kN, 1), 'kN');
  add('回转', '摩擦阻力矩 Mf', p.slewFrictionModel === 'rolling' ? 'ΣN·μ·d0/2' : '½·f·d0·(Gp+H+2M/d0)/cosλ', fmt(sw.frictionMoment_kNm, 1), 'kN·m');
  add('回转', '倾斜阻力矩 Ms / 等效', 'ΣM·sinβ / 0.7Ms（β=' + fmt(sw.tiltAngle_deg) + '°）', fmt(sw.tiltMoment_kNm, 1) + ' / ' + fmt(sw.tiltMomentEq_kNm, 1), 'kN·m');
  add('回转', '风阻力矩 Mw / 等效', 'k风(CqAl+F载R) / 0.7Mw', fmt(sw.windMoment_kNm, 1) + ' / ' + fmt(sw.windMomentEq_kNm, 1), 'kN·m');
  add('回转', '惯性阻力矩 Mp', '(J载+J臂)·ω/t', fmt(sw.inertiaMoment_kNm, 1), 'kN·m');
  add('回转', '等效阻力矩 Msw', 'Mf+0.7Ms+0.7Mw', fmt(sw.equivalentMoment_kNm, 1), 'kN·m');
  add('回转', '最大阻力矩 Mmax', 'Mf+Ms+Mw+Mp', fmt(sw.maxMoment_kNm, 1), 'kN·m');
  add('回转', '支承当量 Fa′ / M′', 'fs(ka·Gp+kr·H) / fs·ka·M', fmt(sw.bearingAxialEq_kN, 1) + ' / ' + fmt(sw.bearingMomentEq_kNm, 1), 'kN / kN·m');
  if (sw.bolt) {
    add('回转', '联接螺栓最大载荷 P', '4M′/(n·D)−Fa′/n', fmt(sw.bolt.boltLoad_kN, 1), 'kN');
    add('回转', '螺栓预紧力 Pg / 安全系数', '0.7·As·σs / 保证载荷÷P', fmt(sw.bolt.preload_kN, 1) + ' / ' + fmt(sw.bolt.safety), 'kN / —');
  }
  if (sw.drive) {
    var dv = sw.drive;
    add('回转', '总速比 i', 'i1·Z2/Z1', fmt(dv.totalRatio, 1), '—');
    add('回转', '减速机所需输出扭矩', 'Mmax/(nr·Z2/Z1·η啮合）', fmt(dv.reducerTorqueRequired_Nm, 0), 'N·m');
    add('回转', '回转承载能力', 'nr·T额定·Z2/Z1·η啮合', fmt(dv.reducerCapacity_kNm, 1), 'kN·m');
    add('回转', '齿轮圆周力 Nt', '2Tj/(m·Z1)', fmt(dv.gearTangentialForce_kN, 1), 'kN');
    add('回转', '制动安全系数', 'Tz·i·nr/Mmax', fmt(dv.brakeSafety), '—');
    add('回转', '回转马达扭矩 / 最高转速', 'Msw/(i·η·nr) / i·n回转', fmt(dv.motorTorque_Nm, 1) + ' / ' + fmt(dv.motorSpeedMax_rpm, 0), 'N·m / r/min');
    add('回转', '马达需求排量 / 总流量', '2πMr/(Δp·ηmv) / nr·nmax·q选/(1000ηv)', fmt(dv.motorDisplacementRequired_cm3_rev, 1) + ' / ' + fmt(dv.motorFlowTotal_L_min, 1), 'cm³/rev / L/min');
    add('回转', '回转功率', 'Msw·ω/η总', fmt(dv.power_kW, 1), 'kW');
  }
  var pp = r.pump;
  pp.mechanisms.forEach(function (m) {
    add('电机泵', m.name + ' 功率/流量/压力', '取自各机构计算', fmt(m.power_kW, 1) + ' / ' + fmt(m.flow_L_min, 1) + ' / ' + fmt(m.pressure_bar, 0), 'kW / L/min / bar');
  });
  add('电机泵', '功率合计 / 同时功率', 'ΣP / k同·ΣP（k同=' + p.pumpSimFactor + '）', fmt(pp.sumPower_kW, 1) + ' / ' + fmt(pp.simultaneousPower_kW, 1), 'kW');
  add('电机泵', '电机总功率 / 余量', '基本数据栏 / 电机−同时功率', fmt(p.motorPower, 1) + ' / ' + fmt(pp.motorMargin_kW, 1), 'kW');
  add('电机泵', '流量需求 Q需', 'max（单机构最大， k流·ΣQ）', fmt(pp.requiredFlow_L_min, 1), 'L/min');
  add('电机泵', '泵流量 Qp / 需求排量', '泵数·qp·n·ηv/1000 / Q需换算', fmt(pp.pumpFlow_L_min, 1) + ' / ' + fmt(pp.requiredDisplacement_cm3_rev, 1), 'L/min / cm³/r');
  add('电机泵', '最高回路压力 / 系统设定', 'max（各回路） / 设定值', fmt(pp.maxCircuitPressure_bar, 0) + ' / ' + fmt(p.pumpSysP, 0), 'bar');

  var st = r.structure;
  add('材料', '许用应力 [σ]', '[σ]=σs/(β·n)=' + p.matYield + '/(' + p.matBeta + '×' + p.matN + ')', fmt(st.mat.allowable_MPa, 1), 'MPa');
  add('材料', '复合许用 / 屈强比', '[σ]×倍数 / σs/σb', fmt(st.mat.compositeAllowable_MPa, 1) + ' / ' + fmt(st.mat.yieldRatio, 3), 'MPa / —');
  add('载荷组合', '工况Ⅰ/Ⅱ 起升设计载荷', 'φd·φh·(SWL+q)g（不叠加 αCZ×ΨCZ）', fmt(st.combo.caseII_kN, 1), 'kN');
  add('载荷组合', '工况Ⅳ 试验载荷', 'k试·(SWL+q)g', fmt(st.combo.caseIV_kN, 1), 'kN');
  add('载荷组合', '工作风压 / 臂架风力 / 货物风力', 'q=k·q0 / c·q·A / k载·Q', fmt(st.combo.wind.workingPressure_Pa, 0) + ' / ' + fmt(st.combo.wind.boomWindForce_kN, 2) + ' / ' + fmt(st.combo.wind.loadWindForce_kN, 2), 'Pa / kN / kN');
  add('几何', '幅度 / Tmax 仰角 / 变幅力', 'R / α(Tmax) / 几何 Tmax（2.3/2.4）', fmt(p.radius, 1) + ' / ' + fmt(r.geo.alphaAtMax_deg, 0) + ' / ' + fmt(r.geo.thrustMax_kN, 1), 'm / ° / kN');
  function memberRows(secName, chk, loadNote) {
    var sec = chk.section;
    add(secName, '截面 A / Ix / Wx', loadNote, fmt(sec.area_mm2, 0) + ' / ' + fmt(sec.Ix_mm4 / 1e8, 3) + '×10⁸ / ' + fmt(sec.Wx_mm3 / 1e6, 2) + '×10⁶', 'mm² / mm⁴ / mm³');
    add(secName, '弯曲/轴向/剪应力', 'σ弯=M/Wx，σ轴=N/A，τ=V/A', fmt(chk.sigmaBend_MPa, 1) + ' / ' + fmt(chk.sigmaAxial_MPa, 1) + ' / ' + fmt(chk.sigmaNormal_MPa ? chk.tau_MPa : 0, 1), 'MPa');
    add(secName, '复合应力 / 利用率', 'σcp=√(σ正²+3τ²) / σcp÷[σ]复合', fmt(chk.sigmaComposite_MPa, 1) + ' / ' + fmt(chk.utilization, 3), 'MPa / —',
      chk.utilization <= 1 ? '满足' : '不满足');
    if (chk.slenderness) add(secName, '长细比 λ / 屈曲许用 / 利用率', 'λ=μL/r，[σcr]=σcr折减/n屈曲', fmt(chk.slenderness, 1) + ' / ' + fmt(chk.bucklingAllowable_MPa, 1) + ' / ' + fmt(chk.bucklingUtilization, 3), '— / MPa / —',
      chk.bucklingUtilization <= 1 ? '满足' : '不满足');
  }
  memberRows('塔身', st.tower, 'N/M/V 取回转 Gp/倾覆力矩/H（覆盖值优先）');
  add('塔身', '受压板局部屈曲 kc / 折减临界 / 许用', 'kc=7.59/(φ+1.1)，σcr=kcπ²E/(12(1−ν²))(t/b)²', fmt(st.towerPlate.kc, 3) + ' / ' + fmt(st.towerPlate.reducedCriticalStress_MPa, 1) + ' / ' + fmt(st.towerPlate.allowable_MPa, 1), '— / MPa / MPa',
    st.towerPlate.utilization <= 1 ? '满足' : '不满足');
  add('前臂架', '隔离体弯矩 Mmax / RZ / RX', 'φd(k1QiLi+φhQLq) / φd(k1Qi+φhQ) / φhS', fmt(st.front.load.moment_kNm, 1) + ' / ' + fmt(st.front.load.vertical_kN, 1) + ' / ' + fmt(st.front.load.axial_kN, 1), 'kN·m / kN / kN');
  memberRows('前臂架', st.front, '悬臂隔离体截面');
  add('主臂架', '隔离体弯矩 Mmax / RZ / RX', 'φd(k1QiLi+φhQLq) / φd(k1Qi+φhQ) / φhS', fmt(st.main.load.moment_kNm, 1) + ' / ' + fmt(st.main.load.vertical_kN, 1) + ' / ' + fmt(st.main.load.axial_kN, 1), 'kN·m / kN / kN');
  memberRows('主臂架', st.main, '悬臂隔离体截面');
  memberRows('基柱', st.base, 'N/M/V 取回转 Gp/倾覆力矩/H（覆盖值优先）');
  add('基柱', '壳屈曲 t/R / f=25σs/E / 屈曲许用', 'σccr=0.2Et/R，折减后 ÷n屈曲', fmt(st.baseShell.thicknessRatio, 4) + ' / ' + fmt(st.baseShell.f, 4) + ' / ' + fmt(st.baseShell.bucklingAllowable_MPa, 1), '— / — / MPa',
    st.baseShell.utilization <= 1 ? '满足' : '不满足');
  function pinRows(secName, pin, note) {
    add(secName, '轴 A / W / 弯矩', note, fmt(pin.area_mm2, 0) + ' / ' + fmt(pin.modulus_mm3, 0) + ' / ' + fmt(pin.moment_kNm, 2), 'mm² / mm³ / kN·m');
    add(secName, 'σ / τ / 复合应力 / 利用率', 'σ=M/W，τ=N/A，σcp=√(σ²+3τ²)', fmt(pin.sigma_MPa, 1) + ' / ' + fmt(pin.tau_MPa, 1) + ' / ' + fmt(pin.sigmaComposite_MPa, 1) + ' / ' + fmt(pin.utilization, 3), 'MPa / —',
      pin.utilization <= 1 ? '满足' : '不满足');
    if (pin.plateBearing_MPa != null) add(secName, '支撑板挤压应力 / 利用率', 'σj=N/(d·B·板数)', fmt(pin.plateBearing_MPa, 1) + ' / ' + fmt(pin.plateUtilization, 3), 'MPa / —',
      pin.plateUtilization <= 1 ? '满足' : '不满足');
  }
  add('零件', '轴许用应力', '[σ]轴=σs轴/n轴', fmt(st.shaftAllow, 1), 'MPa');
  pinRows('零件·支撑轴', st.pinSup, '支反力与弯矩用户填（图纸）');
  pinRows('零件·滑轮轴', st.pinSheave, '简支集中载荷 M=F·L/4，F=' + fmt(st.sheaveF, 1) + ' kN');
  add('轴承', '当量载荷 / 静载安全系数 / 动载比', 'n=C0/P0，C/P', fmt(st.bearing.equivalentLoad_kN, 1) + ' / ' + fmt(st.bearing.staticSafety, 2) + ' / ' + fmt(st.bearing.dynamicRatio, 2), 'kN / — / —',
    st.bearing.staticSafety >= p.bearingReq ? '满足' : '不满足');
  pinRows('油缸轴', st.pinCyl, '单缸推力 ' + fmt(st.cylPinLoad, 1) + ' kN，M=F·L/4');
  var ph = r.phase3;
  add('多工况', '附加重量 q上 / q下（绳重）', '吊钩索具+绳线密度×放绳长度', fmt(ph.chart.qAbove_t) + ' / ' + fmt(ph.chart.qBelow_t) +
    '（' + fmt(ph.chart.ropeWeightAbove_t) + ' / ' + fmt(ph.chart.ropeWeightBelow_t) + '）', 't');
  ph.chart.rows.forEach(function (x) {
    add('多工况载荷表', 'R=' + x.radius_m + ' m，SWL=' + x.swl_t + ' t',
      '水下上限=K(SWL+q上)−q下；载人上限=50%SWL',
      '水下 ' + fmt(x.subseaSwlLimit_t) + ' / 有效K ' + fmt(x.effectiveK, 3) + ' / 载人 ' + fmt(x.personnelSwlLimit_t) +
      ' / 钩载 ' + fmt(x.designHookAbove_t) + '=' + fmt(x.designHookBelowAtLimit_t) +
      (x.ctVmax_mps != null ? ' / CT vmax ' + fmt(x.ctVmax_mps, 3) + ' m/s，P ' + fmt(x.ctPowerRequired_kW, 1) + ' kW' : ''),
      't', x.ctPowerPass == null ? '' : (x.ctPowerPass ? '满足（恒张力功率）' : '不满足（恒张力功率）'));
  });
  if (ph.personnel) {
    var pe = ph.personnel;
    add('载人深化', '实际总重 / 控制上限 / 利用率', '上限取多工况载人上限最小值', fmt(pe.gross_t) + ' / ' + fmt(pe.limit_t) + ' / ' + fmt(pe.utilization, 3), 't / —',
      pe.utilization <= 1 ? '满足' : '不满足');
    add('载人深化', '绳系数下限 / 实际', 'MAX(2η,8)', fmt(pe.ropeSafetyMin) + ' / ' + fmt(p.persRopeActual), '—',
      p.persRopeActual >= pe.ropeSafetyMin ? '满足' : '不满足');
    add('载人深化', '吊具需求（2倍）/ 额定', '2×载人总重力', fmt(pe.slingRequired_kN, 1) + ' / ' + fmt(p.persSlingRated, 1), 'kN',
      p.persSlingRated >= pe.slingRequired_kN ? '满足' : '不满足');
    add('载人深化', '吊篮需求（10:1）/ 额定', '10×吊篮毛重力', fmt(pe.basketRequired_kN, 1) + ' / ' + fmt(p.persBasketRated, 1), 'kN',
      p.persBasketRated >= pe.basketRequired_kN ? '满足' : '不满足');
    add('载人深化', '环境 Hs / 风速（实际/上限）', '用户填上限判定', fmt(p.hs) + '/' + fmt(p.persHsLimit) + ' m，' + fmt(p.persWindActual) + '/' + fmt(p.persWindLimit) + ' m/s', '—',
      (p.hs <= p.persHsLimit && p.persWindActual <= p.persWindLimit) ? '满足' : '不满足');
    add('载人深化', '恒张力/AHC 锁定', '载人时须锁定停用', (p.optCT ? ('恒张力' + (p.persCTLocked ? '已锁定' : '未锁定')) : '无恒张力') +
      '；' + (p.optAHC ? ('AHC' + (p.persAHCLocked ? '已锁定' : '未锁定')) : '无AHC'), '—',
      ((!p.optCT || p.persCTLocked) && (!p.optAHC || p.persAHCLocked)) ? '满足' : '不满足');
  }
  if (ph.stowed) {
    var so = ph.stowed;
    add('搁置', '搁置风压 q', 'q=0.613v²，v=' + p.stowWindSpeed + ' m/s', fmt(so.windPressure_Pa, 1), 'Pa');
    [['A', so.caseA, so.memberA], ['B', so.caseB, so.memberB]].forEach(function (t) {
      var cs = t[1], mb = t[2];
      add('搁置', '工况' + t[0] + ' Q / 总剪力 / M', 'Q=(cosθ+a垂)Σmg；M=√(Mx²+My²)',
        fmt(cs.vertical_kN, 1) + ' / ' + fmt(cs.shear_kN, 1) + ' / ' + fmt(cs.moment_kNm, 1), 'kN / kN·m');
      add('搁置', '工况' + t[0] + ' σmax / σmin / τ / σcp', 'σ=−Q/A±M/W，τ=V/A，σcp=√(σ²+3τ²)',
        fmt(mb.sigmaMax_MPa, 1) + ' / ' + fmt(mb.sigmaMin_MPa, 1) + ' / ' + fmt(mb.tau_MPa, 1) + ' / ' + fmt(mb.sigmaComposite_MPa, 1), 'MPa',
        mb.utilization <= 1 ? '满足' : '不满足');
      if (mb.bucklingUtilization != null) add('搁置', '工况' + t[0] + ' 屈曲利用率', '复用二期压弯屈曲（保守口径）', fmt(mb.bucklingUtilization, 3), '—',
        mb.bucklingUtilization <= 1 ? '满足' : '不满足');
    });
    add('搁置', '支座反力 / 铰点反力', 'R=(k·Gb·lg+M风)/L支座', fmt(so.support.supportReaction_kN, 1) + ' / ' + fmt(so.support.pivotReaction_kN, 1), 'kN');
    if (so.support.pin) add('搁置', '搁置销复合应力 / 挤压', 'σ=M/W，M=F·L/4；σj=N/(d·B·板数)',
      fmt(so.support.pin.sigmaComposite_MPa, 1) + ' / ' + fmt(so.support.pin.plateBearing_MPa, 1), 'MPa',
      (so.support.pin.utilization <= 1 && so.support.pin.plateUtilization <= 1) ? '满足' : '不满足');
  }
  ph.checklist.forEach(function (x, i) {
    add('厂家确认清单', (i + 1) + '. ' + x.item, x.reason, x.priority, '优先级');
  });
  ph.references.forEach(function (x) {
    add('规范出处', x.topic, x.note, x.ref, '条款号');
  });
  return out;
}

function checksHtml(r) {
  var st = r.structure;
  var ph = r.phase3;
  var all = r.daf.checks.concat(r.hoist.checks, r.cyl.checks, r.slew.checks, r.pump.checks,
    st.tower.checks, st.towerPlate.checks, st.front.checks, st.main.checks, st.base.checks,
    st.baseShell.checks, st.pinSup.checks, st.pinSheave.checks, st.bearing.checks, st.pinCyl.checks,
    ph.personnel ? ph.personnel.checks : [],
    ph.stowed ? ph.stowed.memberA.checks.concat(ph.stowed.memberB.checks, ph.stowed.support.checks) : []);
  if (r.ct && r.ct.powerPass != null) all.push({ name: '恒张力补偿功率 ≤ 主电机总功率', pass: r.ct.powerPass });
  if (!all.length) return '';
  return '<h3>校核结论</h3><table><tr><th>项目</th><th>结论</th></tr>' +
    all.map(function (c) { return '<tr><td>' + esc(c.name) + '</td><td>' + verdict(c) + '</td></tr>'; }).join('') + '</table>';
}

function tableHtml(rs) {
  return '<table><tr><th>类别</th><th>项目</th><th>公式（代入见计算书）</th><th>结果</th><th>单位</th><th>结论</th></tr>' +
    rs.map(function (x) {
      var chk = x.check ? (x.check.indexOf('不满足') === 0 ? '<span class="fail">' + esc(x.check) + '</span>' : '<span class="pass">' + esc(x.check) + '</span>') : '';
      return '<tr><td>' + esc(x.sec) + '</td><td>' + esc(x.name) + '</td><td>' + esc(x.formula) + '</td><td>' + esc(x.value) + '</td><td>' + esc(x.unit) + '</td><td>' + chk + '</td></tr>';
    }).join('') + '</table>';
}

function bookHtml(p, r, rs) {
  var today = new Date().toISOString().slice(0, 10);
  return '<div class="cover"><h2>起重机计算书</h2><p>' + esc(p.model || '（型号未填）') + ' · ' + esc(p.type) + '</p>' +
    '<p>项目：' + esc(p.project || '—') + '</p><p>编制：' + esc(p.author || '—') + '　校对：' + esc(p.checker || '—') + '　审核：' + esc(p.approver || '—') + '</p>' +
    '<p>日期：' + today + '</p><p class="src">由 crane-calc-book 一/二/三期生成。免责声明：初步核算辅助，不替代有限元分析、图纸、持证工程师校核与船级社送审；规范只引条款号，送审以持证原文与厂家计算书为准。</p></div>' +
    '<h3>目录</h3><ol><li>总体与机构（1.1 概述 / 1.2 作业条件 / 1.3 基本技术数据 / 1.4 起升机构 / 1.5 折臂·伸缩机构 / 1.6 变幅机构 / 1.7 回转机构 / 1.8 电机和液压泵）</li>' +
     '<li>结构与零件强度（2.1–2.11）</li><li>搁置状态（工况Ⅲ，工况A/B）</li><li>附录：DAF/多工况载荷表/载人/水下/恒张力、规范出处表与厂家确认清单</li></ol>' +
    '<h3>1. 总体与机构</h3>' +
    '<p><b>1.2 作业条件：</b>海域 ' + (p.area === 'harbour' ? '港区/遮蔽' : '近海') + '，Hs=' + p.hs + ' m。DAF 口径见附录。</p>' +
    '<p><b>1.3 基本技术数据：</b>SWL ' + p.swl + ' t @ ' + p.radius + ' m，R ' + p.rmin + '–' + p.rmax + ' m，起升速度 ' + p.hoistSpeed + ' m/min，起升高度 ' + p.liftHeight + ' m，回转 ' + p.slewSpeed + ' r/min，主电机总功率 ' + p.motorPower + ' kW。</p>' +
    '<p><b>1.4 起升机构：</b>见下表，公式带代入口径与结果。</p>' +
    tableHtml(rs.filter(function (x) { return x.sec === '起升'; })) +
    '<p><b>1.5 折臂机构 / 1.6 变幅·伸缩机构（控制油缸：' + esc(p.cylName) + '）：</b>几何推力由力矩平衡 ' +
    'T=φd·ΣM/h(α) 仰角扫描求 Tmax（φh=' + p.geoPhiH + '，φd=' + p.geoPhiD + '，' +
    (p.geoPhiDMode === 'load' ? 'φd 仅乘载荷力矩' : 'φd 乘总力矩') + '），' +
    (p.cylThrust > 0 ? '油缸校核采用手动覆盖推力 ' + fmt(r.thrustUsed, 1) + ' kN。' : '油缸校核采用几何 Tmax。') + '</p>' +
    tableHtml(rs.filter(function (x) { return x.sec === '几何' || x.sec === '油缸'; })) +
    '<p><b>1.7 回转机构：</b>总垂直力、倾覆力矩、摩擦/倾斜/风/惯性阻力矩、支承当量载荷、联接螺栓、' +
    '减速机与齿轮、制动器、回转马达见下表；支承选型须另按厂家承载曲线核对当量载荷点。</p>' +
    tableHtml(rs.filter(function (x) { return x.sec === '回转'; })) +
    '<p><b>1.8 电机和液压泵：</b>各机构功率/流量/压力汇总、同时工作系数、电机与泵校核见下表。</p>' +
    tableHtml(rs.filter(function (x) { return x.sec === '电机泵'; })) +
    '<h3>2. 结构与零件强度</h3>' +
    '<p><b>2.1 材料：</b>' + esc(p.matGrade || '（牌号未填）') + '，σs=' + p.matYield + ' MPa，σb=' + p.matTensile +
    ' MPa，[σ]=σs/(β·n)=' + fmt(r.structure.mat.allowable_MPa, 1) + ' MPa，复合许用 ' + fmt(r.structure.mat.compositeAllowable_MPa, 1) + ' MPa。</p>' +
    tableHtml(rs.filter(function (x) { return x.sec === '材料'; })) +
    '<p><b>2.2 载荷工况与组合：</b>工况Ⅰ无风动载（机构功率）、Ⅱ动载+风载（结构与零件强度）、Ⅳ静载试验；' +
    '结构系数 φh=' + p.strPhiH + '、φd=' + p.strPhiD + '、k1=' + p.strK1 + '。αCZ×ΨCZ 为 BV 总倍数口径，不与 φh/φd 叠加。</p>' +
    tableHtml(rs.filter(function (x) { return x.sec === '载荷组合'; })) +
    '<p><b>2.3 几何尺寸 / 2.4 幅度、仰角及变幅力：</b>幅度 R=' + p.radius + ' m（Rmin–Rmax ' + p.rmin + '–' + p.rmax +
    ' m），几何推力 Tmax=' + fmt(r.geo.thrustMax_kN, 1) + ' kN @ α=' + fmt(r.geo.alphaAtMax_deg, 0) + '°，力臂 h=' + fmt(r.geo.armAtMax_m, 3) + ' m（详见 1.5/1.6）。</p>' +
    '<p><b>2.5 塔身：</b>N/M/V 自动取回转总垂直力/倾覆力矩/水平力（覆盖值优先），含受压板局部屈曲。</p>' +
    tableHtml(rs.filter(function (x) { return x.sec === '塔身'; })) +
    '<p><b>2.6 前臂架 / 2.7 主臂架：</b>悬臂隔离体 Mmax=φd(k1·Qi·Li+φh·Q·Lq)，截面 A/I/W 自动计算，' +
    'σcp=√(σ正²+3τ²)，含整体屈曲（λ=μL/r、欧拉+折减）。</p>' +
    tableHtml(rs.filter(function (x) { return x.sec === '前臂架' || x.sec === '主臂架'; })) +
    '<p><b>2.8 基柱：</b>圆筒壳屈曲 σccr=0.2Et/R，t/R 与 f=25σs/E 比较，折减后除以屈曲安全系数。</p>' +
    tableHtml(rs.filter(function (x) { return x.sec === '基柱'; })) +
    '<p><b>2.9 主要零件 / 2.10 臂架轴承 / 2.11 变幅油缸轴：</b>轴 σ=M/W、τ=N/A、σcp=√(σ²+3τ²)，' +
    '支撑板挤压 σj=N/(d·B·板数)，轴承静载安全系数 n=C0/P0。</p>' +
    tableHtml(rs.filter(function (x) { return x.sec.indexOf('零件') === 0 || x.sec === '轴承' || x.sec === '油缸轴'; })) +
    '<h3>3. 搁置状态（工况Ⅲ）</h3>' +
    (r.phase3.stowed ?
      '<p>搁置风速 ' + p.stowWindSpeed + ' m/s，q=0.613v²=' + fmt(r.phase3.stowed.windPressure_Pa, 1) + ' Pa，风力 F=C1·q·A（C1=' + p.stowWindCoeff + '）；' +
      '船体运动口径：垂向加速度 ' + p.stowAccelV + 'g、水平加速度 ' + p.stowAccelH + 'g、倾斜 ' + p.stowTilt + '°（用户可调，送审口径须厂家/船级社确认）。' +
      'Q=(cosθ+a垂)Σmg；工况A Fx=a水·mg(+塔身风力)、Fy=sinθ·mg；工况B Fy=(sinθ+a水)mg+风力；M=√(Mx²+My²)；' +
      'σ=−Q/A±M/W，τ=V/A，σcp=√(σ²+3τ²)，屈曲复用二期压弯保守口径。校核截面 A=' + fmt(r.phase3.stowed.sectionArea_mm2, 0) +
      ' mm²、W=' + fmt(r.phase3.stowed.sectionModulus_mm3, 0) + ' mm³（0 时取基柱截面）。臂架搁置支座反力为通用静力平衡，须按图纸复核。</p>' +
      tableHtml(rs.filter(function (x) { return x.sec === '搁置'; }))
      : '<p>搁置开关未启用，本章未计算。</p>') +
    '<h3>4. 附录：DAF / 多工况载荷表 / 载人 / 水下 / 恒张力核算</h3>' +
    '<p class="formula">K = α上/α下 = ' + p.alphaAbove + '/' + p.alphaBelow + ' = ' + fmt(r.daf.K, 3) +
    '；水上总倍数 = ' + fmt(r.daf.totalAbove, 3) + '；水下总倍数 = ' + fmt(r.daf.totalBelow, 3) + '</p>' +
    tableHtml(rs.filter(function (x) { return ['DAF', '载人', '恒张力'].indexOf(x.sec) >= 0; })) +
    '<p><b>多工况载荷表：</b>逐半径水下上限（K 折减+绳重随放绳长度）、有效 K、载人上限、水上/水下等效钩载一致性与恒张力逐工况 vmax/功率见下表。' +
    '推导上限须厂家正式水下载荷表确认。</p>' +
    tableHtml(rs.filter(function (x) { return x.sec === '多工况' || x.sec === '多工况载荷表'; })) +
    (r.phase3.personnel ? '<p><b>载人深化：</b>实际总重、绳系数 MAX(2η,8)、吊具 2 倍、吊篮 10:1、环境限制与恒张力/AHC 锁定校核见下表；' +
      '2倍/10:1 与环境上限为既有核算口径/用户填入值，送审以持证规范与厂家手册为准。</p>' +
      tableHtml(rs.filter(function (x) { return x.sec === '载人深化'; })) : '') +
    checksHtml(r) +
    '<p><b>规范出处表（只引条款号）：</b></p>' +
    tableHtml(rs.filter(function (x) { return x.sec === '规范出处'; })) +
    '<p><b>待厂家确认清单（按当前输入与开关自动生成）：</b></p>' +
    tableHtml(rs.filter(function (x) { return x.sec === '厂家确认清单'; })) +
    '<p class="src">规范出处（只引条款号）：BV NR526 Ch.3 Sec.1 [2.3.2] 水上 αCZ 指导曲线；Ch.3 Sec.2 [1.1]–[2.2.2] 水下 αCZ；' +
    'Ch.2 Sec.2 [2.1.3]、[4.1.3] ΨCZ 与总设计载荷；Ch.3 Sec.1 [3.5] 恒张力/运动补偿；Ch.3 Sec.3 载人。' +
    'API Spec 2C：Cv 为总倍数、不与 ΨCZ 叠加，第 8 版水下无公开固定 Cv 值，用户填入值须注明版本与方法。' +
    (p.optPersonnel ? '载人时恒张力/过载保护默认停用锁定，环境限制以持证规范与厂家手册为准。' : '') + '</p>';
}

function allChecks(r) {
  var st = r.structure, ph = r.phase3;
  var all = r.daf.checks.concat(r.hoist.checks, r.cyl.checks, r.slew.checks, r.pump.checks,
    st.tower.checks, st.towerPlate.checks, st.front.checks, st.main.checks, st.base.checks,
    st.baseShell.checks, st.pinSup.checks, st.pinSheave.checks, st.bearing.checks, st.pinCyl.checks,
    ph.personnel ? ph.personnel.checks : [],
    ph.stowed ? ph.stowed.memberA.checks.concat(ph.stowed.memberB.checks, ph.stowed.support.checks) : []);
  if (r.ct && r.ct.powerPass != null) all.push({ name: '恒张力补偿功率 ≤ 主电机总功率', pass: r.ct.powerPass });
  return all;
}
function summaryHtml(p, r) {
  var all = allChecks(r);
  var ok = all.filter(function (c) { return c.pass; }).length;
  var bad = all.filter(function (c) { return !c.pass; });
  function card(k, v, u) { return '<div class="card"><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) +
    ' <span class="u">' + esc(u || '') + '</span></div></div>'; }
  var html = '<h2>关键结论摘要（完整计算书点上方「生成 Excel 计算书」）</h2><div class="cards">' +
    card('SWL / 幅度', fmt(p.swl, 1) + ' t @ ' + fmt(p.radius, 1) + ' m') +
    card('折减系数 K', fmt(r.daf.K, 3)) +
    (p.optSubsea ? card('水下 SWL 上限', fmt(r.daf.subseaSwlLimit_t, 1), 't') : '') +
    (p.optPersonnel ? card('载人 SWL 上限', fmt(r.daf.personnelSwlLimit_t, 1), 't') : '') +
    card('油缸采用推力', fmt(r.thrustUsed, 0), 'kN') +
    card('倾覆力矩 M', fmt(r.slew.overturnMoment_kNm, 0), 'kN·m') +
    card('同时功率 / 电机', fmt(r.pump.simultaneousPower_kW, 0) + ' / ' + fmt(p.motorPower, 0), 'kW') +
    card('校核结论', ok + ' 满足 / ' + bad.length + ' 不满足') +
    '</div>';
  if (bad.length) html += '<p class="err">不满足项：' + bad.map(function (c) { return esc(c.name); }).join('；') + '</p>';
  else html += '<p class="pass">全部校核项满足（初步核算，送审以持证规范与厂家计算书为准）。</p>';
  return html;
}
function diagramsHtml(p, r) {
  if (!window.CraneDiagrams) return '';
  return '<h2>参数化示意图（随参数变，Excel 内同步嵌入）</h2>' +
    window.CraneDiagrams.allDiagrams(p, r).map(function (d) {
      return '<figure class="fig">' + d.svg + '<figcaption>' + esc(d.figNo + '  ' + d.title) + '</figcaption></figure>';
    }).join('');
}

function run() {
  $('#err').textContent = '';
  try {
    var p = readParams(); assertValid(p); var r = compute(p);
    lastRows = rows(p, r);
    $('#results').innerHTML = summaryHtml(p, r);
    $('#diagrams').innerHTML = diagramsHtml(p, r);
    $('#book').innerHTML = bookHtml(p, r, lastRows);
  } catch (e) { $('#err').textContent = '计算失败：' + e.message; }
}

function downloadExcel() {
  var btn = $('#btnExcel');
  $('#err').textContent = '';
  btn.disabled = true; btn.textContent = '生成中…';
  try {
    var p = readParams(); assertValid(p); var r = compute(p);
    lastRows = rows(p, r);
    $('#results').innerHTML = summaryHtml(p, r);
    $('#diagrams').innerHTML = diagramsHtml(p, r);
    $('#book').innerHTML = bookHtml(p, r, lastRows);
    var diagrams = window.CraneDiagrams ? window.CraneDiagrams.allDiagrams(p, r) : [];
    Promise.all(diagrams.map(function (d) {
      return window.CraneDiagrams.svgToPngBytes(d.svg, d.width, d.height)
        .then(function (png) { return { key: d.key, png: png }; });
    })).then(function (list) {
      var images = {};
      list.forEach(function (x) { if (x.png) images[x.key] = x.png; });
      var book = window.CraneExcelBook.build(p, r, { images: images });
      var blob = new Blob([book.bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'crane-calc-book-计算书.xlsx';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      if (book.imageCount < diagrams.length)
        $('#err').textContent = '注意：示意图 PNG 仅嵌入 ' + book.imageCount + '/' + diagrams.length + ' 张，其余请看网页预览。';
    }).catch(function (e) { $('#err').textContent = '生成失败：' + e.message; })
      .then(function () { btn.disabled = false; btn.textContent = '生成 Excel 计算书'; });
  } catch (e) {
    $('#err').textContent = '生成失败：' + e.message;
    btn.disabled = false; btn.textContent = '生成 Excel 计算书';
  }
}

$('#btnCalc').addEventListener('click', run);
$('#btnPrint').addEventListener('click', function () { run(); window.print(); });
$('#btnExcel').addEventListener('click', downloadExcel);
$('#params').addEventListener('input', run);
run();
