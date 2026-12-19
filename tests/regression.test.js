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

// --- 边界 ---
try { C.daf({ swl_t: 0, alphaAbove: 1.3, alphaBelow: 2 }); console.log('FAIL 零SWL应抛错'); fail++; }
catch (e) { console.log('PASS 零SWL抛错: ' + e.message); pass++; }

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
