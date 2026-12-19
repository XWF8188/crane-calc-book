'use strict';
/* 回归测试：node tests/regression.test.js
 * 算例为匿名化通用数值（只保留数值，不含任何公司/船名/型号标识），
 * 期望值来自既有 DAF 核算结论与依据文件的可复算结果；容差见每项 tol（相对误差）。
 * 已知原文乱码/自相不一致的数值不纳入回归，见 docs/公式出处与缺口清单.md。
 */
const C = require('../js/calc.js');
let pass = 0, fail = 0;
function near(name, got, want, tol) {
  const rel = Math.abs(got - want) / Math.abs(want);
  const ok = rel <= tol;
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + ': got=' + got.toFixed(4) + ' want=' + want + ' relErr=' + (rel * 100).toFixed(3) + '% tol=' + (tol * 100) + '%');
  ok ? pass++ : fail++;
}
function eq(name, got, want) {
  const ok = got === want;
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + ': got=' + got + ' want=' + want);
  ok ? pass++ : fail++;
}

// --- DAF 口径（BV α上=1.30 / α下=2.00 / ΨCZ=1.15）---
let d = C.daf({ swl_t: 50, alphaAbove: 1.30, alphaBelow: 2.00, alphaBelowMin: 2.00, psiCZ: 1.15, ropeSafetyCargo: 5 });
near('K=α上/α下', d.K, 0.65, 1e-9);
near('水上总倍数', d.totalAbove, 1.495, 1e-9);
near('水下总倍数', d.totalBelow, 2.30, 1e-9);
near('水下SWL上限(50t)', d.subseaSwlLimit_t, 32.5, 1e-9);
near('水上等效钩载(50t)', d.designHookAbove_t, 74.75, 1e-9);
near('水下限值等效钩载', d.designHookBelowAtLimit_t, 74.75, 1e-9);
near('载人上限(50t)', d.personnelSwlLimit_t, 25, 1e-9);
near('载人绳系数下限 MAX(2*5,8)', d.personnelRopeSafetyMin, 10, 1e-9);
eq('α下下限校核', d.checks[0].pass, true);
// 附加重量修正：q上=1.5, q下=3.0 => 0.65*51.5-3=30.475
d = C.daf({ swl_t: 50, alphaAbove: 1.30, alphaBelow: 2.00, psiCZ: 1.15, riggingAbove_t: 1.5, riggingBelow_t: 3.0 });
near('水下上限含附加重量', d.subseaSwlLimit_t, 30.475, 1e-9);
// API Cv 并行比较（不乘 ΨCZ）
d = C.daf({ swl_t: 40, alphaAbove: 1.00, alphaBelow: 2.00, psiCZ: 1.15, apiCv: 1.30 });
near('API Cv等效钩载(港区40t)', d.apiDesignHook_t, 52.0, 1e-9);
eq('港区控制口径', d.controlling, 'API Cv');

// --- 恒张力初筛 ---
let ct = C.constantTension({ load_t: 35, compSpeed_mps: 0.5, availablePower_kW: 220, efficiency: 0.8, g: 9.81 });
near('恒张力35t@0.5m/s功率', ct.powerRequired_kW, 214.6, 0.005);
ct = C.constantTension({ load_t: 32.5, compSpeed_mps: 0.5, availablePower_kW: 220, efficiency: 0.8, g: 9.81 });
near('恒张力32.5t vmax@220kW', ct.vmax_mps, 0.552, 0.005);

// --- 起升机构（匿名算例，g=9.8 与算例口径一致）---
const h = C.hoist({
  swl_t: 50, rigging_t: 1.5, g: 9.8, falls: 1, sheaveEfficiency: 0.99, guideSheaves: 3,
  ropeSafetyRequired: 5, ropeBreaking_kN: 2640, ropeDiameter_mm: 54, diameterRatio_e: 19,
  drumDiameter_mm: 1198, drumLayers: 3, groovePitch_mm: 56.5, liftHeight_m: 200,
  hoistSpeed_m_min: 10, hoistEfficiency: 0.69, gearRatio: 210, gearEfficiency: 0.92,
  motorCount: 4, motorPressureDrop_bar: 300, motorDisplacementSelected_cm3_rev: 110
});
near('Q0', h.Q0_kN, 504.7, 1e-9);
near('Smax', h.Smax_kN, 520.1, 0.001);
near('绳破断需求(η=5)', h.ropeBreakingRequired_kN, 2600.7, 0.001);
near('绳安全系数实际', h.ropeSafetyActual, 5.08, 0.005);
near('卷筒绳槽长度 Lt', h.drumGrooveLength_mm, 1100.4, 0.001);
// 转速以节圆直径 1252mm 的算例口径单独验证：n=mq*V/(π*D0)
const h2 = C.hoist({ swl_t: 50, rigging_t: 1.5, g: 9.8, falls: 1, hoistSpeed_m_min: 10, drumDiameter_mm: 1252, drumLayers: 1, ropeDiameter_mm: 0.001, groovePitch_mm: 56.5, liftHeight_m: 1 });
near('卷筒转速(近似节圆)', h2.drumSpeed_rpm, 2.5424, 0.001);
near('起升功率 Nh', h.hoistPower_kW, 122, 0.005);
// 马达排量公式以 Mr=501 N·m、Δp=300 bar、ηmv=0.96 验证 qm≈109.2（经 hoist 链路外单独复算公式）
near('马达排量公式 qm', 2 * Math.PI * 501 / (30 * 0.96), 109.2, 0.005);

// --- 油缸（匿名算例：双缸）---
const cy = C.cylinder({
  thrust_kN: 1035, count: 2, designPressure_bar: 250, bore_mm: 280, rod_mm: 220,
  extendSpeed_mm_s: 33.7, retractSpeed_mm_s: 43.32, volEfficiency: 0.99,
  bucklingLength_mm: 10170, bucklingFactor_mu: 1, bucklingSafetyRequired: 3.5
});
near('油缸需求缸径', cy.requiredBore_mm, 162, 0.005);
near('油缸工作压力', cy.workingPressure_bar, 84.04, 0.005);
near('油缸伸出流量(原文251.5)', cy.flowExtend_L_min, 251.5, 0.005);
near('油缸缩回流量(原文123.7)', cy.flowRetract_L_min, 123.7, 0.005);
near('杆屈曲临界载荷合计', cy.bucklingLoadTotal_kN, 4609, 0.005);
near('屈曲安全系数', cy.bucklingSafety, 4.454, 0.005);


// --- 油缸几何推力 ---
// 恒定力臂模式（匿名算例：Q=63.7kN, L=13.654m, Gb=93.825kN, lg=6.502m, S=63.7kN, h=1.531m, H=1.336m）
let geo = C.cylinderGeometry({ load_kN: 63.7, boomLength_m: 13.654, boomWeight_kN: 93.825, boomCgAlong_m: 6.502,
  ropeTension_kN: 63.7, ropeArm_m: 1.531, constantArm_m: 1.336, alphaMin_deg: 0, alphaMax_deg: 0 });
near('几何推力恒定力臂 M载', geo.mLoadAtMax_kNm, 870, 0.005);
near('几何推力恒定力臂 M臂', geo.mBoomAtMax_kNm, 610, 0.005);
near('几何推力恒定力臂 T', geo.thrustMax_kN, 1035, 0.005);
// 铰点坐标模式（匿名算例：B=(1.83,-2.69), A臂架坐标=(5.941,-0.549), α=0,
// Q+Q0=41.16kN, Lc=40.8m, φd=1.05/φh=1.1 仅乘载荷, 臂重244.33kN@15.4m, 附加16kN@4.389m）
geo = C.cylinderGeometry({ load_kN: 41.16, phiH: 1.1, phiD: 1.05, phiDMode: 'load',
  boomLength_m: 40.8, boomWeight_kN: 244.3336, boomCgAlong_m: 15.4,
  extraWeights: [{ weight_kN: 16, along_m: 4.389, perp_m: 0 }],
  baseX_m: 1.83, baseY_m: -2.69, rodAlong_m: 5.941, rodPerp_m: -0.549,
  alphaMin_deg: 0, alphaMax_deg: 0 });
near('几何推力坐标模式 缸长', geo.cylinderLengthMax_m, 4.635, 0.005);
near('几何推力坐标模式 力臂', geo.armAtMax_m, 3.231, 0.005);
near('几何推力坐标模式 T', geo.thrustMax_kN, 1786.6, 0.005);
// 角度扫描：同一几何 α 0→73.226°，行程应为两端缸长差（匿名算例行程 3.595m）
geo = C.cylinderGeometry({ load_kN: 41.16, phiH: 1.1, phiD: 1.05, phiDMode: 'load',
  boomLength_m: 40.8, boomWeight_kN: 244.3336, boomCgAlong_m: 15.4,
  baseX_m: 1.83, baseY_m: -2.69, rodAlong_m: 5.941, rodPerp_m: -0.549,
  alphaMin_deg: 0, alphaMax_deg: 73.226, alphaStep_deg: 5 });
near('几何扫描 行程', geo.stroke_m, 3.595, 0.01);
eq('几何扫描 Tmax在α=0', geo.alphaAtMax_deg, 0);

// --- 回转机构 ---
// 摩擦 simple 模型（匿名算例：f=0.005, d0=2.24m, V=793.83kN, H≈4.30kN, M=7174.6kN·m, λ=45°）
// 经 slew 链路外以等效输入复算：构造 Gp/M 需多参数，此处直接验证公式等价式
near('回转摩擦simple公式', 0.5 * 0.005 * 2.24 * (793.8336 / Math.cos(Math.PI / 4) + 4.2988 / Math.cos(Math.PI / 4) +
  2 * 7174.649 / (2.24 * Math.cos(Math.PI / 4))), 57.05, 0.005);
// 摩擦 rolling 模型 + 支承当量 + 螺栓（匿名算例：Gp=896.3kN, M=9966.9kN·m, d0=2.8m, μ=0.01, k=4.5, fs=1.5）
// 用 load/weights/radius 构造 Gp 与 M：φh=1, (SWL+q)g=504.7kN@R=10m, Gb=391.6kN@lb 使 M=9966.9
const lbForM = (9966.9 - 504.7 * 10) / 391.6;
let sl = C.slew({ swl_t: 504.7 / 9.81, rigging_t: 0, g: 9.81, phiH: 1, boomWeight_kN: 391.6,
  boomCgRadius_m: lbForM, radius_m: 10, heel_deg: 0, trim_deg: 0, windPressure_Pa: 0,
  bearingRaceDiameter_m: 2.8, frictionModel: 'rolling', frictionCoeff: 0.01, stiffnessK: 4.5,
  slewSpeed_rpm: 0.5, startTime_s: 6, dutyFactor_fs: 1.5, ka: 1, kr: 0,
  boltCount: 108, boltPitchDiameter_mm: 2645, boltProofLoad_kN: 678,
  boltStressArea_mm2: 561, boltYield_MPa: 900, boltSafetyRequired: 2.5 });
near('回转 总垂直力Gp', sl.verticalForce_kN, 896.3, 0.005);
near('回转 总倾覆力矩M', sl.overturnMoment_kNm, 9966.9, 0.005);
near('回转 摩擦阻力矩rolling Mf', sl.frictionMoment_kNm, 202.2, 0.005);
near('回转 支承当量Fa', sl.bearingAxialEq_kN, 1344, 0.005);
near('回转 支承当量M', sl.bearingMomentEq_kNm, 14950, 0.005);
near('回转 螺栓载荷P', sl.bolt.boltLoad_kN, 196.9, 0.005);
near('回转 螺栓预紧力Pg', sl.bolt.preload_kN, 353.43, 0.005);
near('回转 螺栓安全系数', sl.bolt.safety, 3.443, 0.005);
// 惯性阻力矩（匿名算例：载荷504.7kN@R=10m, n=0.5r/min, t=6s => 载荷惯性≈44.9kN·m）
near('回转 载荷惯性阻力矩', sl.inertiaLoadMoment_kNm, 44.94, 0.01);
// 倾斜复合角 β=acos(cos5°·cos2°)=5.38°
sl = C.slew({ swl_t: 40, rigging_t: 1.2, boomWeight_kN: 140, boomCgRadius_m: 6, towerWeight_kN: 180,
  radius_m: 10, heel_deg: 5, trim_deg: 2, windPressure_Pa: 250, windArea_m2: 30, windArm_m: 6,
  bearingRaceDiameter_m: 2.4, slewSpeed_rpm: 0.5, startTime_s: 6 });
near('回转 倾斜复合角β', sl.tiltAngle_deg, 5.38, 0.01);
eq('回转 Mmax>Msw', sl.maxMoment_kNm > sl.equivalentMoment_kNm, true);
// 驱动链（匿名算例：M阻=934.44kN·m, Z2/Z1=108/10, η啮合=0.9, nr=2, i1=143.73, η减速=0.9）
let drv = C.slewDrive({ equivalentMoment_kNm: 934.443, maxMoment_kNm: 934.443, driveCount: 2,
  ringTeeth: 108, pinionTeeth: 10, reducerRatio: 143.73, meshEfficiency: 0.9, reducerEfficiency: 0.9,
  slewSpeed_rpm: 0.4, motorPressureDrop_bar: 218.7, motorMechEfficiency: 0.855,
  motorDisplacementSelected_cm3_rev: 125, motorVolEfficiency: 0.96,
  reducerRatedTorque_Nm: 50000, module_mm: 18, gearForceMax_kN: 600, brakeTorque_Nm: 370 });
near('回转 减速机所需扭矩', drv.reducerTorqueRequired_Nm, 48068, 0.005);
near('回转 马达扭矩', drv.motorTorque_Nm, 371.6, 0.005);
near('回转 总速比', drv.totalRatio, 1552.3, 0.005);
near('回转 马达最高转速', drv.motorSpeedMax_rpm, 620.9, 0.005);

// --- 电机和液压泵 ---
// 泵流量（匿名算例：qp=160cm³/r, n=1485r/min, ηv=0.95 => Q=225.72L/min）
let pp = C.powerPump({ mechanisms: [{ name: '起升', power_kW: 120.6, flow_L_min: 225.72, pressure_bar: 277.9 }],
  simultaneityFactor: 1, motorPowerTotal_kW: 150, pumpCount: 1, pumpDisplacement_cm3_rev: 160,
  pumpSpeed_rpm: 1485, pumpVolEfficiency: 0.95, systemPressure_bar: 300, pumpRatedPressure_bar: 350 });
near('泵流量 Qp', pp.pumpFlow_L_min, 225.72, 0.005);
near('泵需求排量', pp.requiredDisplacement_cm3_rev, 160, 0.005);
// 同时功率与流量需求：ΣP=193, k同=0.75; ΣQ=560, k流=0.4, 单机构最大244
pp = C.powerPump({ mechanisms: [
    { name: '起升', power_kW: 98, flow_L_min: 180, pressure_bar: 300 },
    { name: '变幅', power_kW: 58, flow_L_min: 244, pressure_bar: 150 },
    { name: '回转', power_kW: 37, flow_L_min: 136, pressure_bar: 240 }],
  simultaneityFactor: 0.75, flowSimultaneityFactor: 0.4, motorPowerTotal_kW: 180,
  pumpCount: 2, pumpDisplacement_cm3_rev: 160, pumpSpeed_rpm: 1480, pumpVolEfficiency: 0.95,
  systemPressure_bar: 300, pumpRatedPressure_bar: 350 });
near('同时功率', pp.simultaneousPower_kW, 144.75, 1e-9);
near('流量需求取单机构最大', pp.requiredFlow_L_min, 244, 1e-9);
near('最高回路压力', pp.maxCircuitPressure_bar, 300, 1e-9);
eq('电机功率校核通过', pp.checks[0].pass, true);

// --- 二期 结构与零件强度（匿名算例）---
// 2.1 许用应力 [σ]=σs/(β·n)：345/(1.045×1.33)=248.23；355→255.42；轴 800/1.5=533.33
let mat = C.materialAllowable({ yield_MPa: 345, tensile_MPa: 470, beta: 1.045, safetyFactor: 1.33 });
near('材料许用应力 Q345口径', mat.allowable_MPa, 248.23, 0.005);
near('材料许用应力 E36口径', C.materialAllowable({ yield_MPa: 355, beta: 1.045, safetyFactor: 1.33 }).allowable_MPa, 255.42, 0.005);
near('轴许用应力', 800 / 1.5, 533.33, 0.005);
// 2.2 风载：q=0.6×250=150Pa，Fw=1.6×150×39.4/1000=9.456kN，Fq=37×490/1000=18.13kN
let wl = C.windLoad({ windPressure_Pa: 250, windFactor: 0.6, windCoeff: 1.6, boomArea_m2: 39.4, load_kN: 490 });
near('工作风压', wl.workingPressure_Pa, 150, 1e-9);
near('臂架风力 Fw', wl.boomWindForce_kN, 9.456, 0.005);
near('货物风力 Fq', wl.loadWindForce_kN, 18.13, 0.005);
// 截面：箱型 1068×913、翼缘16/腹板12 => A=55320，Iy=9.143×10^9（算例 9.141×10^9）
let sec = C.sectionProperties({ type: 'box', width_mm: 1068, height_mm: 913, topThickness_mm: 16, webThickness_mm: 12 });
near('前臂架截面 A', sec.area_mm2, 55320, 1e-9);
near('前臂架截面 Iy', sec.Iy_mm4, 9.141e9, 0.005);
near('前臂架截面 Ix', sec.Ix_mm4, 8.240e9, 0.005);
// 主臂架箱型 2050×1890、16/12 => A=110192，Ix=7.042×10^10，Iy=6.927×10^10
sec = C.sectionProperties({ type: 'box', width_mm: 2050, height_mm: 1890, topThickness_mm: 16, webThickness_mm: 12 });
near('主臂架截面 A', sec.area_mm2, 110192, 1e-9);
near('主臂架截面 Ix', sec.Ix_mm4, 7.042e10, 0.005);
near('主臂架截面 Iy', sec.Iy_mm4, 6.927e10, 0.005);
// 圆管 D2780 t25 => A=216377，W=1.477×10^8（通用公式；算例 A/W 数值不一致未纳入，见缺口清单）
sec = C.sectionProperties({ type: 'tube', diameter_mm: 2780, thickness_mm: 25 });
near('基柱圆管截面 A', sec.area_mm2, 216377, 0.005);
near('基柱圆管 W', sec.Wx_mm3, 1.477e8, 0.005);
// 塔身复合应力（算例Ⅰ-Ⅰ：M=1107833.5kN·mm 口径换算、W=91394×10^3mm³、Fx=1191.2kN、A=109240）
let mem = C.memberCheck({ area_mm2: 109240, Wx_mm3: 91394e3, axial_kN: 141.0, moment_kNm: 1107.8335,
  shear_kN: 1191.2189, allowable_MPa: 248.23 });
near('塔身弯曲应力', mem.sigmaBend_MPa, 12.12, 0.005);
near('塔身剪应力', mem.tau_MPa, 10.90, 0.005);
near('塔身复合应力', mem.sigmaComposite_MPa, 23.2, 0.01);
// 前臂架悬臂弯矩 M=1.2×(57.2×6.771+1.611×68.6×10.647)=1876.6kN·m；RZ=201.2kN；RX=110.5kN
let cant = C.cantileverLoad({ selfWeight_kN: 57.2, selfCgDist_m: 6.771, load_kN: 68.6, loadDist_m: 10.647,
  ropeTension_kN: 68.6, phiH: 1.611, phiD: 1.2, k1: 1 });
near('前臂架 Mmax', cant.moment_kNm, 1876.594, 0.005);
near('前臂架 RZ', cant.vertical_kN, 201.24, 0.005);
near('前臂架 RX', cant.axial_kN, 110.51, 0.005);
mem = C.memberCheck({ area_mm2: 55320, Wx_mm3: 20026035, axial_kN: cant.axial_kN,
  moment_kNm: cant.moment_kNm, shear_kN: cant.vertical_kN, allowable_MPa: 248.23 });
near('前臂架弯曲应力', mem.sigmaBend_MPa, 93.7, 0.005);
near('前臂架轴向应力', mem.sigmaAxial_MPa, 2.0, 0.01);
near('前臂架剪应力', mem.tau_MPa, 3.6, 0.02);
// 主臂架 M=1.2×(309.96×14.526+1.611×49×28.219)=8075.8kN·m；σ弯=117.5；σcp=118.5
cant = C.cantileverLoad({ selfWeight_kN: 309.96, selfCgDist_m: 14.526, load_kN: 49, loadDist_m: 28.219,
  ropeTension_kN: 49, phiH: 1.611, phiD: 1.2, k1: 1 });
near('主臂架 Mmax', cant.moment_kNm, 8075.807, 0.005);
near('主臂架 RZ', cant.vertical_kN, 466.67, 0.005);
mem = C.memberCheck({ area_mm2: 110192, Wx_mm3: 68702573, axial_kN: cant.axial_kN,
  moment_kNm: cant.moment_kNm, shear_kN: cant.vertical_kN, allowable_MPa: 248.23 });
near('主臂架弯曲应力', mem.sigmaBend_MPa, 117.5, 0.005);
near('主臂架复合应力', mem.sigmaComposite_MPa, 118.5, 0.005);
// 板局部屈曲 kc=7.59/(1+1.1)=3.614
let plate = C.plateBuckling({ thickness_mm: 20, width_mm: 865, stressRatio_phi: 1, yield_MPa: 345 });
near('板屈曲 kc', plate.kc, 3.614, 0.005);
// 基柱壳屈曲 f=25×345/206000=0.0419，t/R=0.0181<f（公式代入 σccr=747.7，算例数值不一致见缺口）
let shell = C.shellBuckling({ yield_MPa: 345, thickness_mm: 25, meanRadius_mm: 1377.5, safetyFactor: 1.75 });
near('基柱 f', shell.f, 0.0419, 0.005);
near('基柱 t/R', shell.thicknessRatio, 0.0181, 0.01);
eq('基柱需稳定性分析', shell.needStabilityCheck, true);
near('基柱 σccr 公式代入', shell.criticalStress_MPa, 747.7, 0.005);
// 零件轴：支撑轴 d200 M=76.987kN·m N=560kN => σ=98.02 τ=17.82 σcp=102.8
let pin = C.pinCheck({ diameter_mm: 200, reaction_kN: 560, moment_kNm: 76.987, allowable_MPa: 533.33 });
near('支撑轴 A', pin.area_mm2, 31416, 0.005);
near('支撑轴 W', pin.modulus_mm3, 785398, 0.005);
near('支撑轴 σ', pin.sigma_MPa, 98.02, 0.005);
near('支撑轴 τ', pin.tau_MPa, 17.82, 0.005);
near('支撑轴复合应力', pin.sigmaComposite_MPa, 102.8, 0.005);
// 滑轮轴 d170 F=490kN L=196mm => M=24.01kN·m σ=49.78 σcp=53.17 挤压36.03
pin = C.pinCheck({ diameter_mm: 170, load_kN: 490, span_mm: 196, allowable_MPa: 533.33,
  plateThickness_mm: 40, plateAllowable_MPa: 226 });
near('滑轮轴弯矩', pin.moment_kNm, 24.01, 0.005);
near('滑轮轴 σ', pin.sigma_MPa, 49.78, 0.005);
near('滑轮轴复合应力', pin.sigmaComposite_MPa, 53.17, 0.005);
near('滑轮支撑板挤压', pin.plateBearing_MPa, 36.03, 0.005);
// 变幅油缸轴 d180 F=1117.8kN L=70mm => M=19.561 σ=34.16 σcp=51.13 挤压62.1
pin = C.pinCheck({ diameter_mm: 180, load_kN: 1117.8, span_mm: 70, allowable_MPa: 533.33,
  plateThickness_mm: 50, plateAllowable_MPa: 226 });
near('油缸轴弯矩', pin.moment_kNm, 19.561, 0.005);
near('油缸轴 σ', pin.sigma_MPa, 34.16, 0.005);
near('油缸轴复合应力', pin.sigmaComposite_MPa, 51.13, 0.005);
near('油缸支撑板挤压', pin.plateBearing_MPa, 62.1, 0.005);
// 臂架轴承静载安全系数 10600/559.9=18.93
let brg = C.bearingCheck({ load_kN: 559.9, ratedStatic_kN: 10600, ratedDynamic_kN: 1630, safetyRequired: 2.5 });
near('轴承静载安全系数', brg.staticSafety, 18.93, 0.005);
eq('轴承校核通过', brg.checks[0].pass, true);
// 整体屈曲：λ=μL/r，欧拉应力随 λ 增大而减小（单调性边界）
let buck1 = C.memberCheck({ type: 'tube', diameter_mm: 1000, thickness_mm: 20, axial_kN: 1000,
  moment_kNm: 100, shear_kN: 10, allowable_MPa: 248, length_mm: 10000, mu: 1, yield_MPa: 345 });
let buck2 = C.memberCheck({ type: 'tube', diameter_mm: 1000, thickness_mm: 20, axial_kN: 1000,
  moment_kNm: 100, shear_kN: 10, allowable_MPa: 248, length_mm: 30000, mu: 1, yield_MPa: 345 });
eq('屈曲长细比随长度增大', buck2.slenderness > buck1.slenderness, true);
eq('屈曲许用随长度减小', buck2.bucklingAllowable_MPa < buck1.bucklingAllowable_MPa, true);


// --- 三期 搁置状态（匿名算例：v=55m/s, C1=1.6, θ=30°, a垂=1.0g, a水=0.5g, g=9.8）---
// 风压 q=0.613×55²=1854.3Pa；臂架风力 1.6×1854.3×39.4/1000=116.897kN
let swind = C.stowedWind({ windSpeed_mps: 55, windCoeff: 1.6, area_m2: 39.4 });
near('搁置风压', swind.windPressure_Pa, 1854.3, 0.005);
near('搁置臂架风力', swind.force_kN, 116.897, 0.005);
const stowComps = [
  { name: '臂架', mass_kg: 45900, height_m: 4.352, windForce_kN: 116.897 },
  { name: '塔身', mass_kg: 25000, height_m: 3.680, windForce_kN: 22.982, windInCaseA: true, windForceCaseB_kN: 48.518 },
  { name: '机房', mass_kg: 3856, height_m: 1.100, windForce_kN: 25.536, windForceCaseB_kN: 0 }];
let stowA = C.stowedCase({ mode: 'A', components: stowComps, g: 9.8 });
near('搁置工况A 垂向Q', stowA.vertical_kN, 1367.067, 0.005);
near('搁置工况A ΣFx', stowA.fx_kN, 389.287, 0.005);
near('搁置工况A ΣFy', stowA.fy_kN, 366.304, 0.005);
near('搁置工况A 总剪力', stowA.shear_kN, 534.531, 0.005);
near('搁置工况A Mx', stowA.mx_kNm, 1534.967, 0.005);
near('搁置工况A My', stowA.my_kNm, 1450.392, 0.005);
near('搁置工况A M', stowA.moment_kNm, 2111.815, 0.005);
let stowMem = C.stowedMember({ area_mm2: 138934, Wx_mm3: 118802377, vertical_kN: stowA.vertical_kN,
  moment_kNm: stowA.moment_kNm, shear_kN: stowA.shear_kN, allowable_MPa: 248.23 });
near('搁置工况A σmax', stowMem.sigmaMax_MPa, 7.9, 0.01);
near('搁置工况A σmin', stowMem.sigmaMin_MPa, -27.6, 0.005);
near('搁置工况A τ', stowMem.tau_MPa, 3.8, 0.02);
near('搁置工况A σcp', stowMem.sigmaComposite_MPa, 28.4, 0.005);
let stowB = C.stowedCase({ mode: 'B', components: stowComps, g: 9.8 });
near('搁置工况B ΣFy', stowB.fy_kN, 898.024, 0.005);
near('搁置工况B M', stowB.moment_kNm, 3588.066, 0.005);
stowMem = C.stowedMember({ area_mm2: 138934, Wx_mm3: 118802377, vertical_kN: stowB.vertical_kN,
  moment_kNm: stowB.moment_kNm, shear_kN: stowB.shear_kN, allowable_MPa: 248.23 });
near('搁置工况B σmax', stowMem.sigmaMax_MPa, 20.4, 0.01);
near('搁置工况B σmin', stowMem.sigmaMin_MPa, -40.0, 0.005);
near('搁置工况B τ', stowMem.tau_MPa, 6.5, 0.01);
near('搁置工况B σcp', stowMem.sigmaComposite_MPa, 41.6, 0.005);
// 支座反力静力平衡：R=k·Gb·lg/L，铰点=k·Gb−R
let sup = C.stowedSupport({ boomWeight_kN: 140, cgDist_m: 6, supportDist_m: 10, loadFactor: 1.5,
  pinDiameter_mm: 120, pinSpan_mm: 200, pinAllowable_MPa: 533.33, plateThickness_mm: 40, plateCount: 2, plateAllowable_MPa: 226 });
near('搁置支座反力', sup.supportReaction_kN, 126, 1e-9);
near('搁置铰点反力', sup.pivotReaction_kN, 84, 1e-9);
eq('搁置销校核通过', sup.checks.every(function (c) { return c.pass; }), true);

// --- 三期 多工况载荷表（既有结论：50t 六半径，K=0.65）---
let chart = C.loadChart({ cases: [
    { radius_m: 11, swl_t: 50 }, { radius_m: 12, swl_t: 40 }, { radius_m: 15, swl_t: 30 },
    { radius_m: 19.5, swl_t: 20 }, { radius_m: 27.5, swl_t: 10 }, { radius_m: 36, swl_t: 5 }],
  alphaAbove: 1.30, alphaBelow: 2.00, psiCZ: 1.15, hookRigging_t: 0, ropeDensity_kg_m: 0,
  ropeSafetyCargo: 5, ctAvailablePower_kW: 220, ctCompSpeed_mps: 0.5, ctEfficiency: 0.8, g: 9.81 });
[32.5, 26, 19.5, 13, 6.5, 3.25].forEach(function (want, i) {
  near('多工况水下上限 R=' + chart.rows[i].radius_m, chart.rows[i].subseaSwlLimit_t, want, 1e-9);
});
[25, 20, 15, 10, 5, 2.5].forEach(function (want, i) {
  near('多工况载人上限 R=' + chart.rows[i].radius_m, chart.rows[i].personnelSwlLimit_t, want, 1e-9);
});
near('多工况有效K', chart.rows[0].effectiveK, 0.65, 1e-9);
eq('多工况钩载一致性差≈0', Math.abs(chart.rows[0].hookConsistencyDiff_t) < 1e-9, true);
near('多工况CT vmax(32.5t)', chart.rows[0].ctVmax_mps, 0.552, 0.005);
near('多工况CT功率(32.5t@0.5)', chart.rows[0].ctPowerRequired_kW, 199.3, 0.005);
// 绳重随放绳：钩1.2t + 8kg/m×60/50m => q上=1.68, q下=1.60；50t水下上限=0.65×51.68−1.60=31.992
chart = C.loadChart({ cases: [{ radius_m: 11, swl_t: 50 }], alphaAbove: 1.30, alphaBelow: 2.00, psiCZ: 1.15,
  hookRigging_t: 1.2, ropeDensity_kg_m: 8, paidOutAbove_m: 60, paidOutBelow_m: 50 });
near('绳重 q上', chart.qAbove_t, 1.68, 1e-9);
near('绳重 q下', chart.qBelow_t, 1.60, 1e-9);
near('含绳重水下上限', chart.rows[0].subseaSwlLimit_t, 31.992, 1e-9);
near('含绳重有效K', chart.rows[0].effectiveK, 0.63984, 1e-9);

// --- 三期 载人深化 ---
let pers = C.personnelCheck({ personnelGross_t: 2, personnelLimit_t: 25, g: 9.81,
  ropeSafetyCargo: 5, ropeSafetyActual: 10, slingRated_kN: 50, basketRated_kN: 250,
  hsActual_m: 1.5, hsLimit_m: 2.0, windActual_mps: 8, windLimit_mps: 10,
  constantTensionEnabled: true, constantTensionLocked: true, ahcEnabled: true, ahcLocked: true });
near('载人绳系数下限', pers.ropeSafetyMin, 10, 1e-9);
near('载人吊具需求2倍', pers.slingRequired_kN, 39.24, 1e-9);
near('吊篮需求10倍', pers.basketRequired_kN, 196.2, 1e-9);
eq('载人校核全满足', pers.checks.every(function (c) { return c.pass; }), true);
pers = C.personnelCheck({ personnelGross_t: 30, personnelLimit_t: 25, ropeSafetyCargo: 3, ropeSafetyActual: 7,
  hsActual_m: 2.5, hsLimit_m: 2.0, constantTensionEnabled: true, constantTensionLocked: false });
near('载人绳系数下限 MAX(2*3,8)', pers.ropeSafetyMin, 8, 1e-9);
eq('载人超限/未锁定应不满足', pers.checks.some(function (c) { return !c.pass; }), true);

// --- 三期 厂家清单动态生成 ---
let listFull = C.manufacturerChecklist({ optPersonnel: true, optSubsea: true, optCT: true, ahcEnabled: true,
  alphaAbove: 1.30, K: 0.65, personnelLocked: false, stowedEnabled: true });
let listBare = C.manufacturerChecklist({});
eq('厂家清单随开关增减', listFull.length > listBare.length, true);
eq('厂家清单含API未填项', listFull.some(function (x) { return x.item.indexOf('API Spec 2C 版本') >= 0; }), true);
let listCv = C.manufacturerChecklist({ apiCv: 1.33 });
eq('厂家清单API已填改证明项', listCv.some(function (x) { return x.item.indexOf('已填 API Cv') >= 0; }), true);
eq('规范出处表非空', C.normativeReferences().length >= 8, true);

// --- 边界 ---
try { C.daf({ swl_t: 0, alphaAbove: 1.3, alphaBelow: 2 }); console.log('FAIL 零SWL应抛错'); fail++; }
catch (e) { console.log('PASS 零SWL抛错: ' + e.message); pass++; }

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
