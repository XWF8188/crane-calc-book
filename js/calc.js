/*
 * crane-calc-book 计算核心（独立模块，浏览器与 Node 共用，无依赖）
 *
 * 口径与出处（只引条款号，不抄规范原文）：
 * - BV NR526：水上 αCZ 指导值（Hs≤1.5 m、SWL≤100 t 单体船）见 Ch.3 Sec.1 [2.3.2] 指导曲线；
 *   水下 αCZ 下限见 Ch.3 Sec.2 [1.1]–[2.2.2]；ΨCZ 与总设计载荷见 Ch.2 Sec.2 [2.1.3]、[4.1.3]；
 *   恒张力/运动补偿见 Ch.3 Sec.1 [3.5]；载人见 Ch.3 Sec.3。
 * - API Spec 2C：Cv 为总垂向设计倍数，不与 BV 的 αCZ×ΨCZ 叠加；第 8 版水下方法无公开固定 Cv 值，
 *   本模块只接受用户填入的 Cv 做并行比较，不内置未经核实的 Cv 公式。
 * - 机构/液压公式为通用机械公式，逐条在函数注释中标注；核实不了的项目见 docs/公式出处与缺口清单.md。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CraneCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var G_DEFAULT = 9.81;

  function num(v, d) { var n = Number(v); return isFinite(n) ? n : (d || 0); }
  function pos(v, name) { var n = num(v); if (!(n > 0)) throw new Error(name + ' 必须为正数'); return n; }

  /*
   * DAF 核算（BV 口径 + API Cv 并行比较）
   * K = αCZ水上 / αCZ水下（同结构包络折减系数，通用推导）
   * 水下 SWL 上限由等效设计钩载相等推导：
   *   (SWL水下 + q水下)·α水下·Ψ = (SWL水上 + q水上)·α水上·Ψ
   *   => SWL水下 = K·(SWL水上 + q水上) − q水下
   * q 为吊钩/索具/钢丝绳等附加重量（t），由用户填入；为 0 时即 SWL水下 = K·SWL水上。
   */
  function daf(o) {
    var swl = pos(o.swl_t, 'SWL');
    var aAbove = pos(o.alphaAbove, 'αCZ水上');
    var aBelow = pos(o.alphaBelow, 'αCZ水下');
    var psi = pos(o.psiCZ == null ? 1.15 : o.psiCZ, 'ΨCZ');
    var qAbove = Math.max(0, num(o.riggingAbove_t));
    var qBelow = Math.max(0, num(o.riggingBelow_t));
    var K = aAbove / aBelow;
    var totalAbove = aAbove * psi;
    var totalBelow = aBelow * psi;
    var subseaLimit = K * (swl + qAbove) - qBelow;
    var r = {
      K: K,
      totalAbove: totalAbove,
      totalBelow: totalBelow,
      designHookAbove_t: (swl + qAbove) * totalAbove,
      subseaSwlLimit_t: subseaLimit,
      designHookBelowAtLimit_t: (subseaLimit + qBelow) * totalBelow,
      personnelSwlLimit_t: 0.5 * swl, // 载人上限为货物 SWL 的 50%（BV Ch.3 Sec.3 / API 载人要求）
      checks: []
    };
    if (o.alphaBelowMin != null) {
      r.checks.push({ name: 'αCZ水下 ≥ 下限 ' + o.alphaBelowMin, pass: aBelow >= num(o.alphaBelowMin) - 1e-9, value: aBelow });
    }
    if (o.apiCv != null && num(o.apiCv) > 0) {
      // API Cv 本身即总倍数，不再乘 ΨCZ；仅作并行比较，取大者为控制口径提示
      r.apiCv = num(o.apiCv);
      r.apiDesignHook_t = (swl + qAbove) * r.apiCv;
      r.controlling = r.apiCv > totalAbove ? 'API Cv' : 'BV αCZ×ΨCZ';
    }
    if (o.ropeSafetyCargo != null && num(o.ropeSafetyCargo) > 0) {
      // 载人钢丝绳安全系数下限 MAX(2η, 8)（既有核算口径，送审以持证规范为准）
      r.personnelRopeSafetyMin = Math.max(2 * num(o.ropeSafetyCargo), 8);
    }
    return r;
  }

  /*
   * 恒张力功率初筛（主动式）：P = m·g·v / η；vmax = P可用·η / (m·g)
   * 被动/蓄能器式不适用此初筛。出处：通用功率公式；恒张力要求见 BV Ch.3 Sec.1 [3.5]。
   */
  function constantTension(o) {
    var m = pos(o.load_t, '恒张力载荷') * 1000;
    var eta = pos(o.efficiency == null ? 0.8 : o.efficiency, '效率');
    var g = num(o.g, G_DEFAULT) || G_DEFAULT;
    var r = { load_t: m / 1000, efficiency: eta };
    if (o.compSpeed_mps != null) r.powerRequired_kW = m * g * num(o.compSpeed_mps) / eta / 1000;
    if (o.availablePower_kW != null && num(o.availablePower_kW) > 0) {
      r.vmax_mps = num(o.availablePower_kW) * 1000 * eta / (m * g);
      if (r.powerRequired_kW != null) r.powerPass = r.powerRequired_kW <= num(o.availablePower_kW);
    }
    return r;
  }

  /*
   * 起升机构核心项（通用公式）
   * Q0 = (SWL+q)·g；Smax = Q0 / (mq·η^n)（mq 倍率，η 单滑轮效率，n 导向滑轮数——
   *   指数构成须按实际绳系图核对，见缺口清单）；绳安全系数 n = 破断拉力 / Smax；
   * 滑轮/卷筒最小直径 Dmin = e·ds；卷筒绳槽长度
   *   Lt = [H·mq / (π·(Dj·ns + (2ns−1)·ds)) + 3]·Ds（Dj 卷筒直径，ns 层数，Ds 绳槽节距）；
   * 卷筒转速 n = mq·V / (π·D0)；卷筒扭矩 M = Smax·Dpitch/2（Dpitch 为最外层绳中心径）；
   * 起升功率 Nh = Q0·V / (60·η总)；马达扭矩 Mr = M / (i·η齿·马达数)；
   * 马达排量 qm = 2π·Mr / (Δp·ηmv)（Δp 以 MPa 计，qm 为 cm³/rev）；
   * 马达总流量 Q = 马达数·nm·qm / (1000·ηv)（L/min）。
   */
  function hoist(o) {
    var g = num(o.g, G_DEFAULT) || G_DEFAULT;
    var swl = pos(o.swl_t, 'SWL');
    var q = Math.max(0, num(o.rigging_t));
    var mq = pos(o.falls == null ? 1 : o.falls, '倍率 mq');
    var etaSheave = pos(o.sheaveEfficiency == null ? 0.99 : o.sheaveEfficiency, '滑轮效率');
    var nGuide = Math.max(0, num(o.guideSheaves));
    var Q0_kN = (swl + q) * g; // t·(m/s²) = kN
    var Smax_kN = Q0_kN / (mq * Math.pow(etaSheave, nGuide));
    var r = { Q0_kN: Q0_kN, Smax_kN: Smax_kN, checks: [] };

    if (o.ropeSafetyRequired != null && num(o.ropeSafetyRequired) > 0) {
      r.ropeBreakingRequired_kN = Smax_kN * num(o.ropeSafetyRequired);
    }
    if (o.ropeBreaking_kN != null && num(o.ropeBreaking_kN) > 0) {
      r.ropeSafetyActual = num(o.ropeBreaking_kN) / Smax_kN;
      if (o.ropeSafetyRequired != null) {
        r.checks.push({ name: '钢丝绳安全系数 ≥ ' + o.ropeSafetyRequired, pass: r.ropeSafetyActual >= num(o.ropeSafetyRequired), value: r.ropeSafetyActual });
      }
    }
    var ds = num(o.ropeDiameter_mm);
    var e = num(o.diameterRatio_e);
    if (ds > 0 && e > 0) {
      r.minSheaveDrumDiameter_mm = e * ds;
      if (o.sheaveDiameter_mm) r.checks.push({ name: '滑轮直径 ≥ e·ds', pass: num(o.sheaveDiameter_mm) >= r.minSheaveDrumDiameter_mm, value: num(o.sheaveDiameter_mm) });
      if (o.drumDiameter_mm) r.checks.push({ name: '卷筒直径 ≥ e·ds', pass: num(o.drumDiameter_mm) >= r.minSheaveDrumDiameter_mm, value: num(o.drumDiameter_mm) });
    }
    var Dj = num(o.drumDiameter_mm), ns = num(o.drumLayers), Ds = num(o.groovePitch_mm), H = num(o.liftHeight_m);
    if (Dj > 0 && ns > 0 && Ds > 0 && H > 0 && ds > 0) {
      r.drumGrooveLength_mm = (H * 1000 * mq / (Math.PI * (Dj * ns + (2 * ns - 1) * ds)) + 3) * Ds;
      r.drumPitchDiameterOuter_mm = Dj + (2 * ns - 1) * ds;
      r.drumTorque_Nm = Smax_kN * 1000 * (r.drumPitchDiameterOuter_mm / 1000) / 2;
    }
    var D0 = num(o.drumPitchDiameter_mm) || r.drumPitchDiameterOuter_mm;
    var V = num(o.hoistSpeed_m_min);
    if (D0 > 0 && V > 0) r.drumSpeed_rpm = mq * V / (Math.PI * D0 / 1000);
    if (V > 0) {
      var etaTot = pos(o.hoistEfficiency == null ? 0.69 : o.hoistEfficiency, '起升总效率');
      r.hoistPower_kW = Q0_kN * V / 60 / etaTot;
    }
    var i = num(o.gearRatio), nMotors = Math.max(1, num(o.motorCount, 1));
    if (r.drumTorque_Nm && i > 0) {
      var etaGear = pos(o.gearEfficiency == null ? 0.92 : o.gearEfficiency, '减速机效率');
      r.motorTorque_Nm = r.drumTorque_Nm / (i * etaGear * nMotors);
      if (r.drumSpeed_rpm) r.motorSpeed_rpm = i * r.drumSpeed_rpm;
      var dp = num(o.motorPressureDrop_bar);
      if (dp > 0) {
        var etaMv = pos(o.motorMechEfficiency == null ? 0.96 : o.motorMechEfficiency, '马达机械效率');
        r.motorDisplacement_cm3_rev = 2 * Math.PI * r.motorTorque_Nm / ((dp / 10) * etaMv);
        var qmSel = num(o.motorDisplacementSelected_cm3_rev) || r.motorDisplacement_cm3_rev;
        if (r.motorSpeed_rpm) {
          var etaV = pos(o.motorVolEfficiency == null ? 0.96 : o.motorVolEfficiency, '马达容积效率');
          r.motorFlowTotal_L_min = nMotors * r.motorSpeed_rpm * qmSel / 1000 / etaV;
        }
      }
    }
    return r;
  }

  /*
   * 油缸核心项（折臂/变幅/伸缩通用）
   * 需求缸径 D = sqrt(4·(T/缸数) / (π·p))；工作压力 p = (T/缸数) / (π·D²/4)；
   * 流量 Q伸 = 缸数·A无杆·v / ηv，Q缩 = 缸数·A有杆·v / ηv；
   * 活塞杆欧拉屈曲 Pk = π²·E·J / (μ·L)²，J = π·d⁴/64，安全系数 n = 缸数·Pk / T。
   */
  function cylinder(o) {
    var T = pos(o.thrust_kN, '油缸推力 T') * 1000;
    var count = Math.max(1, num(o.count, 1));
    var r = { checks: [] };
    var pDesign = num(o.designPressure_bar);
    if (pDesign > 0) r.requiredBore_mm = Math.sqrt(4 * (T / count) / (Math.PI * pDesign * 1e5)) * 1000;
    var D = num(o.bore_mm) / 1000, d = num(o.rod_mm) / 1000;
    if (D > 0) {
      r.workingPressure_bar = (T / count) / (Math.PI * D * D / 4) / 1e5;
      if (pDesign > 0) r.checks.push({ name: '工作压力 ≤ 设计压力 ' + pDesign + ' bar', pass: r.workingPressure_bar <= pDesign, value: r.workingPressure_bar });
      var etaV = pos(o.volEfficiency == null ? 0.99 : o.volEfficiency, '油缸容积效率');
      if (o.extendSpeed_mm_s) r.flowExtend_L_min = count * (Math.PI * D * D / 4) * (num(o.extendSpeed_mm_s) / 1000) * 60 * 1000 / etaV;
      if (d > 0 && o.retractSpeed_mm_s) r.flowRetract_L_min = count * (Math.PI * (D * D - d * d) / 4) * (num(o.retractSpeed_mm_s) / 1000) * 60 * 1000 / etaV;
    }
    var L = num(o.bucklingLength_mm) / 1000;
    if (d > 0 && L > 0) {
      var E = num(o.youngsModulus_GPa, 210) * 1e9;
      var mu = pos(o.bucklingFactor_mu == null ? 1 : o.bucklingFactor_mu, '长度系数 μ');
      var J = Math.PI * Math.pow(d, 4) / 64;
      r.bucklingLoadTotal_kN = count * Math.PI * Math.PI * E * J / Math.pow(mu * L, 2) / 1000;
      r.bucklingSafety = r.bucklingLoadTotal_kN / (T / 1000);
      if (o.bucklingSafetyRequired) r.checks.push({ name: '屈曲安全系数 ≥ ' + o.bucklingSafetyRequired, pass: r.bucklingSafety >= num(o.bucklingSafetyRequired), value: r.bucklingSafety });
    }
    return r;
  }

  return { daf: daf, constantTension: constantTension, hoist: hoist, cylinder: cylinder, G_DEFAULT: G_DEFAULT };
});
