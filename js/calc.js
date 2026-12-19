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


  /*
   * 油缸几何推力（折臂/变幅/伸缩通用，力矩平衡 + 角度扫描）
   * 坐标：臂架铰点 O 为原点；油缸下铰点 B=(baseX, baseY) 固定（m）；
   * 油缸上铰点 A 在臂架坐标系 (rodAlong, rodPerp)（沿臂/垂直臂，m），随仰角 α 旋转。
   * 油缸力臂 h(α)=|(A−O)×unit(B−A)|；力矩平衡 T=φd·(M载+M臂+M风+M偏摆−M绳)/h。
   * M载=φh·Q·x载，x载=Lc·cosα（Lc 吊点沿臂距离）；M臂=k1·Gb·x重心；
   * M偏摆=Q·tan(偏摆角)·Lc·sinα；M绳=S·h绳（起升绳力矩，符号由用户以正值填入表示抵消）；
   * 附加重量 extraWeights=[{weight_kN, along_m, perp_m}] 按臂架坐标旋转取水平力臂。
   * φd 作业系数作用范围 phiDMode: 'total'（乘总力矩）或 'load'（仅乘载荷力矩），两种口径均见于依据文件。
   * 无坐标时可用 constantArm_m 恒定力臂模式：T=(M1+M2−M3)/H（α=0 水平工况）。
   * 出处：通用静力平衡；依据计算书 1.5.1（T=(M1+M2−M3)/H）与 1.6.1（T=φd·ΣM/(sinθ·r)，
   * sinθ·r 即力臂 h）及伸缩臂表铰点坐标力矩平衡，回归复算一致（见测试）。
   */
  function cylinderGeometry(o) {
    var Q = pos(o.load_kN, '起升载荷 Q');
    var phiH = pos(o.phiH == null ? 1 : o.phiH, '动载系数 φh');
    var phiD = pos(o.phiD == null ? 1 : o.phiD, '作业系数 φd');
    var k1 = pos(o.k1 == null ? 1 : o.k1, '质量载荷系数 k1');
    var Gb = Math.max(0, num(o.boomWeight_kN));
    var Lc = pos(o.boomLength_m, '吊点沿臂距离 Lc');
    var lg = num(o.boomCgAlong_m), lgPerp = num(o.boomCgPerp_m);
    var sway = num(o.swayAngle_deg) * Math.PI / 180;
    var windM = num(o.windMoment_kNm);
    var ropeM = num(o.ropeTension_kN) * num(o.ropeArm_m);
    var extras = o.extraWeights || [];
    var aMin = num(o.alphaMin_deg), aMax = o.alphaMax_deg == null ? aMin : num(o.alphaMax_deg);
    var step = pos(o.alphaStep_deg == null ? 1 : o.alphaStep_deg, '扫描步长');
    if (aMax < aMin) throw new Error('仰角范围 αmax < αmin');
    var useCoord = o.baseX_m != null && o.rodAlong_m != null;
    var samples = [];
    for (var a = aMin; a <= aMax + 1e-9; a += step) {
      var rad = a * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
      var xLoad = Lc * cos;
      var mLoad = phiH * Q * xLoad;
      var mBoom = k1 * Gb * (lg * cos - lgPerp * sin);
      var mExtra = 0;
      extras.forEach(function (w) { mExtra += num(w.weight_kN) * (num(w.along_m) * cos - num(w.perp_m) * sin); });
      var mSway = Q * Math.tan(sway) * Lc * sin;
      var mSum = (o.phiDMode === 'load')
        ? phiD * mLoad + mBoom + mExtra + windM + mSway - ropeM
        : phiD * (mLoad + mBoom + mExtra + windM + mSway - ropeM);
      var arm, cylLen = null;
      if (useCoord) {
        var Ax = num(o.rodAlong_m) * cos - num(o.rodPerp_m) * sin;
        var Ay = num(o.rodAlong_m) * sin + num(o.rodPerp_m) * cos;
        var dx = num(o.baseX_m) - Ax, dy = num(o.baseY_m) - Ay;
        cylLen = Math.hypot(dx, dy);
        if (!(cylLen > 0)) throw new Error('油缸铰点重合，几何无效');
        arm = Math.abs(Ax * dy / cylLen - Ay * dx / cylLen);
      } else {
        arm = pos(o.constantArm_m, '油缸力臂 H');
      }
      if (!(arm > 1e-6)) throw new Error('油缸力臂为零（α=' + a + '°），几何无效');
      samples.push({ alpha_deg: a, thrust_kN: mSum / arm, moment_kNm: mSum, arm_m: arm, cylinderLength_m: cylLen,
        mLoad_kNm: mLoad, mBoom_kNm: mBoom, mExtra_kNm: mExtra, mSway_kNm: mSway });
      if (a === aMax) break;
      if (a + step > aMax && a < aMax) a = aMax - step; // 保证扫到 αmax
    }
    var maxS = samples[0], minS = samples[0], lenMin = Infinity, lenMax = -Infinity;
    samples.forEach(function (s) {
      if (s.thrust_kN > maxS.thrust_kN) maxS = s;
      if (s.thrust_kN < minS.thrust_kN) minS = s;
      if (s.cylinderLength_m != null) { lenMin = Math.min(lenMin, s.cylinderLength_m); lenMax = Math.max(lenMax, s.cylinderLength_m); }
    });
    return { thrustMax_kN: maxS.thrust_kN, alphaAtMax_deg: maxS.alpha_deg, thrustMin_kN: minS.thrust_kN,
      alphaAtMin_deg: minS.alpha_deg, momentAtMax_kNm: maxS.moment_kNm, armAtMax_m: maxS.arm_m,
      mLoadAtMax_kNm: maxS.mLoad_kNm, mBoomAtMax_kNm: maxS.mBoom_kNm,
      cylinderLengthMin_m: isFinite(lenMin) ? lenMin : null, cylinderLengthMax_m: isFinite(lenMax) ? lenMax : null,
      stroke_m: isFinite(lenMin) ? lenMax - lenMin : null, samples: samples };
  }

  /* 联接螺栓（回转支承）：P=4M/(n·D)−Q/n；预紧 Pg=0.7·As·σs；n安全=保证载荷/P。
   * 出处：通用公式，依据计算书 1.7.4 回归复算一致。M/Q 为当量倾覆力矩/轴向载荷。 */
  function boltCheck(o) {
    var M = pos(o.moment_kNm, '当量倾覆力矩 M'), Q = num(o.axial_kN);
    var n = pos(o.boltCount, '螺栓数量'), D = pos(o.pitchDiameter_mm, '螺栓节圆直径') / 1000;
    var P = 4 * M / (n * D) - Q / n;
    var r = { boltLoad_kN: P, checks: [] };
    if (o.stressArea_mm2 && o.yield_MPa) {
      r.preload_kN = num(o.preloadFactor == null ? 0.7 : o.preloadFactor) * num(o.stressArea_mm2) * num(o.yield_MPa) / 1000;
      r.checks.push({ name: '螺栓预紧力 > 最大螺栓载荷', pass: r.preload_kN > P, value: r.preload_kN });
    }
    if (o.proofLoad_kN) {
      r.safety = num(o.proofLoad_kN) / P;
      if (o.safetyRequired) r.checks.push({ name: '螺栓安全系数 ≥ ' + o.safetyRequired, pass: r.safety >= num(o.safetyRequired), value: r.safety });
    }
    return r;
  }

  /* 回转驱动链：减速机/齿轮/制动器/马达。Msw 等效阻力矩、Mmax 最大阻力矩（kN·m）。
   * 总速比 i=i1·Z2/Z1；减速机所需输出扭矩 Tj=Mmax/(nr·(Z2/Z1)·η啮合)；
   * 承载能力 Mcap=nr·T额定·(Z2/Z1)·η啮合；齿轮圆周力 Nt=2Tj/(m·Z1)；
   * 制动 MZ=Tz·i·nr，安全系数 MZ/Mmax；马达 Mr=Msw/(i·η减速·η啮合·nr)；
   * nmax=i·n回转；qm=2πMr/(Δp·ηmv)；Q=nr·nmax·q选/(1000·ηv)；功率 P=Msw·ω/η总。
   * 出处：通用传动/液压公式，依据计算书 1.7.5–1.7.6 与伸缩臂表回转节回归复算（见测试；
   * 个别原文数值自相不一致处见缺口清单，本模块按通用公式计算）。 */
  function slewDrive(o) {
    var Msw = pos(o.equivalentMoment_kNm, '等效阻力矩 Msw');
    var Mmax = pos(o.maxMoment_kNm == null ? Msw : o.maxMoment_kNm, '最大阻力矩 Mmax');
    var nr = Math.max(1, num(o.driveCount, 1));
    var ratioGear = pos(o.ringTeeth, '齿圈齿数 Z2') / pos(o.pinionTeeth, '小齿轮齿数 Z1');
    var i = pos(o.reducerRatio, '减速机速比 i1') * ratioGear;
    var etaMesh = pos(o.meshEfficiency == null ? 0.97 : o.meshEfficiency, '啮合效率');
    var r = { totalRatio: i, gearRatio: ratioGear, checks: [] };
    r.reducerTorqueRequired_Nm = Mmax * 1000 / (nr * ratioGear * etaMesh);
    if (o.reducerRatedTorque_Nm) {
      r.reducerCapacity_kNm = nr * num(o.reducerRatedTorque_Nm) * ratioGear * etaMesh / 1000;
      r.checks.push({ name: '减速机额定扭矩 ≥ 所需输出扭矩', pass: num(o.reducerRatedTorque_Nm) >= r.reducerTorqueRequired_Nm, value: r.reducerTorqueRequired_Nm });
      r.checks.push({ name: '回转承载能力 ≥ 最大阻力矩', pass: r.reducerCapacity_kNm >= Mmax, value: r.reducerCapacity_kNm });
    }
    if (o.module_mm) {
      r.gearTangentialForce_kN = 2 * r.reducerTorqueRequired_Nm / (num(o.module_mm) * num(o.pinionTeeth));
      if (o.gearForceMax_kN) r.checks.push({ name: '齿轮圆周力 ≤ 许用圆周力', pass: r.gearTangentialForce_kN <= num(o.gearForceMax_kN), value: r.gearTangentialForce_kN });
    }
    if (o.brakeTorque_Nm) {
      r.brakeMoment_kNm = num(o.brakeTorque_Nm) * i * nr / 1000;
      r.brakeSafety = r.brakeMoment_kNm / Mmax;
      var req = num(o.brakeSafetyRequired == null ? 1.5 : o.brakeSafetyRequired);
      r.checks.push({ name: '制动安全系数 ≥ ' + req, pass: r.brakeSafety >= req, value: r.brakeSafety });
    }
    var etaRed = pos(o.reducerEfficiency == null ? 0.93 : o.reducerEfficiency, '减速机效率');
    r.motorTorque_Nm = Msw * 1000 / (i * etaRed * etaMesh * nr);
    var nSlew = num(o.slewSpeed_rpm);
    if (nSlew > 0) {
      r.motorSpeedMax_rpm = i * nSlew;
      var omega = 2 * Math.PI * nSlew / 60;
      r.power_kW = Msw * omega / pos(o.totalEfficiency == null ? 0.65 : o.totalEfficiency, '回转总效率');
    }
    var dp = num(o.motorPressureDrop_bar);
    if (dp > 0) {
      var etaMv = pos(o.motorMechEfficiency == null ? 0.96 : o.motorMechEfficiency, '马达机械效率');
      r.motorDisplacementRequired_cm3_rev = 2 * Math.PI * r.motorTorque_Nm / ((dp / 10) * etaMv);
      var qSel = num(o.motorDisplacementSelected_cm3_rev) || r.motorDisplacementRequired_cm3_rev;
      r.motorDisplacementSelected_cm3_rev = qSel;
      if (r.motorSpeedMax_rpm) {
        var etaV = pos(o.motorVolEfficiency == null ? 0.96 : o.motorVolEfficiency, '马达容积效率');
        r.motorFlowTotal_L_min = nr * r.motorSpeedMax_rpm * qSel / 1000 / etaV;
      }
    }
    return r;
  }

  /*
   * 回转机构 1.7 全套
   * 总垂直力 Gp=φh(SWL+q)g+Gb+Gt+G其他；总倾覆力矩 M=φh(SWL+q)g·R+Gb·lb+Gt·lt；
   * 摩擦（两种模型）：'simple' Mf=½·f·d0·(Gp/cosλ+H/cosλ+2M/(d0·cosλ))（伸缩臂表 4.4.3）；
   *   'rolling' φ=acos(Gp·d0/(k·M))，ΣN=Gp(1−2φ/π)/sinλ+2kM·sinφ/(cosλ·d0·π)，Mf=ΣN·μ·d0/2
   *   （依据计算书 1.7.2.1，Mf 回归复算一致）；
   * 倾斜 Ms=[(SWL+q)g·R+Gb·lb+Gt·lt]·sinβ，β=acos(cos横倾·cos纵倾)，等效 Mseq=0.7Ms；
   * 风 Mw=k风·(C·q·A·l/1000 + C塔·q·A塔·l塔/1000 + F载·R)，F载=载荷风力系数×(SWL+q)g，
   *   等效 Mweq=0.7Mw（k风/等效系数可调，默认 0.6/0.7 见依据计算书 1.7.2.3）；
   * 惯性 Mp=(J载+J臂)·ω/t，J载=(SWL+q)·1000·R²，J臂=Gb·1000/g·rg²（通用刚体公式，
   *   与依据文件两种写法等价，回归复算一致）；
   * 等效阻力矩 Msw=Mf+Mseq+Mweq；最大阻力矩 Mmax=Mf+Ms+Mw+Mp（保守组合，见缺口清单注）；
   * 支承当量 Fa'=fs(ka·Gp+kr·H)，M'=fs·ka·M，H=Gp·tanβ+风力水平分量；
   * 螺栓/驱动链见 boltCheck/slewDrive。resistanceOverride_kNm 可覆盖 Msw/Mmax 做驱动选型。
   */
  function slew(o) {
    var g = num(o.g, G_DEFAULT) || G_DEFAULT;
    var load_kN = (pos(o.swl_t, 'SWL') + Math.max(0, num(o.rigging_t))) * g;
    var phiH = pos(o.phiH == null ? 1.1 : o.phiH, '动载系数 φh');
    var Gb = Math.max(0, num(o.boomWeight_kN)), Gt = Math.max(0, num(o.towerWeight_kN));
    var Go = Math.max(0, num(o.otherWeight_kN));
    var R = pos(o.radius_m, '幅度 R'), lb = num(o.boomCgRadius_m), lt = num(o.towerCgRadius_m);
    var Gp = phiH * load_kN + Gb + Gt + Go;
    var overturn = phiH * load_kN * R + Gb * lb + Gt * lt;
    var beta = Math.acos(Math.cos(num(o.heel_deg) * Math.PI / 180) * Math.cos(num(o.trim_deg) * Math.PI / 180));
    var q = Math.max(0, num(o.windPressure_Pa));
    var windForceBoom = num(o.windCoeff == null ? 1.6 : o.windCoeff) * q * num(o.windArea_m2) / 1000;
    var windForceTower = num(o.towerWindCoeff == null ? 1.6 : o.towerWindCoeff) * q * num(o.towerWindArea_m2) / 1000;
    var windForceLoad = num(o.loadWindCoeff == null ? 0.037 : o.loadWindCoeff) * load_kN;
    var H = Gp * Math.tan(beta) + windForceBoom + windForceTower + windForceLoad;
    var d0 = pos(o.bearingRaceDiameter_m, '滚道直径 d0');
    var lambda = num(o.pressureAngle_deg == null ? 45 : o.pressureAngle_deg) * Math.PI / 180;
    var Mf, sigmaN = null;
    if (o.frictionModel === 'rolling') {
      var k = pos(o.stiffnessK == null ? 4.5 : o.stiffnessK, '刚度系数 k');
      var cosPhi = Math.max(-1, Math.min(1, Gp * d0 / (k * overturn)));
      var phi = Math.acos(cosPhi);
      sigmaN = Gp * (1 - 2 * phi / Math.PI) / Math.sin(lambda) +
        2 * k * overturn * Math.sin(phi) / (Math.cos(lambda) * d0 * Math.PI);
      Mf = sigmaN * pos(o.frictionCoeff == null ? 0.01 : o.frictionCoeff, '摩擦系数 μ') * d0 / 2;
    } else {
      var f = pos(o.frictionCoeff == null ? 0.005 : o.frictionCoeff, '摩擦系数 f');
      Mf = 0.5 * f * d0 * (Gp / Math.cos(lambda) + H / Math.cos(lambda) + 2 * overturn / (d0 * Math.cos(lambda)));
    }
    var Ms = (load_kN * R + Gb * lb + Gt * lt) * Math.sin(beta);
    var eqFactor = num(o.equivalentFactor == null ? 0.7 : o.equivalentFactor);
    var Mw = num(o.windFactor == null ? 0.6 : o.windFactor) *
      (windForceBoom * num(o.windArm_m) + windForceTower * num(o.towerWindArm_m) + windForceLoad * R);
    var omega = 2 * Math.PI * num(o.slewSpeed_rpm) / 60;
    var tStart = pos(o.startTime_s == null ? 6 : o.startTime_s, '启动/制动时间');
    var rg = num(o.boomRadiusGyration_m) || lb;
    var Jload = load_kN * 1000 / g * R * R;
    var Jboom = Gb * 1000 / g * rg * rg + Gt * 1000 / g * lt * lt;
    var Mp = (Jload + Jboom) * omega / tStart / 1000;
    var MpLoad = Jload * omega / tStart / 1000;
    var Msw = Mf + eqFactor * Ms + eqFactor * Mw;
    var Mmax = Mf + Ms + Mw + Mp;
    if (o.resistanceOverride_kNm > 0) { Msw = num(o.resistanceOverride_kNm); Mmax = Math.max(Mmax, Msw); }
    var fs = pos(o.dutyFactor_fs == null ? 1.5 : o.dutyFactor_fs, '工况系数 fs');
    var ka = num(o.ka == null ? 1 : o.ka), kr = num(o.kr);
    var FaEq = fs * (ka * Gp + kr * H), MEq = fs * ka * overturn;
    var r = { verticalForce_kN: Gp, overturnMoment_kNm: overturn, horizontalForce_kN: H,
      tiltAngle_deg: beta * 180 / Math.PI, frictionMoment_kNm: Mf, sigmaN_kN: sigmaN,
      tiltMoment_kNm: Ms, tiltMomentEq_kNm: eqFactor * Ms, windMoment_kNm: Mw, windMomentEq_kNm: eqFactor * Mw,
      inertiaMoment_kNm: Mp, inertiaLoadMoment_kNm: MpLoad,
      equivalentMoment_kNm: Msw, maxMoment_kNm: Mmax,
      bearingAxialEq_kN: FaEq, bearingMomentEq_kNm: MEq, checks: [] };
    if (o.bearingAxialAllow_kN) r.checks.push({ name: '支承当量轴向力 ≤ 许用值', pass: FaEq <= num(o.bearingAxialAllow_kN), value: FaEq });
    if (o.bearingMomentAllow_kNm) r.checks.push({ name: '支承当量倾覆力矩 ≤ 许用值', pass: MEq <= num(o.bearingMomentAllow_kNm), value: MEq });
    if (o.boltCount) {
      r.bolt = boltCheck({ moment_kNm: MEq, axial_kN: FaEq, boltCount: o.boltCount,
        pitchDiameter_mm: o.boltPitchDiameter_mm, proofLoad_kN: o.boltProofLoad_kN,
        stressArea_mm2: o.boltStressArea_mm2, yield_MPa: o.boltYield_MPa,
        preloadFactor: o.boltPreloadFactor, safetyRequired: o.boltSafetyRequired });
      r.checks = r.checks.concat(r.bolt.checks);
    }
    if (o.reducerRatio && o.ringTeeth && o.pinionTeeth) {
      r.drive = slewDrive(Object.assign({}, o, { equivalentMoment_kNm: Msw, maxMoment_kNm: Mmax }));
      r.checks = r.checks.concat(r.drive.checks);
    }
    return r;
  }

  /*
   * 电机和液压泵 1.8
   * mechanisms=[{name, power_kW, flow_L_min, pressure_bar}] 各机构需求（功率为输入功率口径）；
   * 同时功率 P同=k同·ΣP，电机校核 ΣP电机≥P同；
   * 流量需求 Q需=max(单机构最大流量, k流·ΣQ)；泵流量 Qp=泵数·qp·n·ηv/1000，
   * 需求排量 qp需=Q需·1000/(泵数·n·ηv)；系统压力需≥各回路最高压力且≤泵额定压力；
   * 液压功率 P液=Q·p/(600·η)（Q L/min、p bar）。出处：通用公式；
   * 泵流量式与伸缩臂表 5.5 节回归复算一致（Q=qp·n·ηv/1000）。
   */
  function powerPump(o) {
    var mechs = (o.mechanisms || []).filter(function (m) { return m && (num(m.power_kW) > 0 || num(m.flow_L_min) > 0); });
    if (!mechs.length) throw new Error('至少填一个机构的功率/流量');
    var sumP = 0, sumQ = 0, maxQ = 0, maxP = 0;
    mechs.forEach(function (m) {
      sumP += Math.max(0, num(m.power_kW)); sumQ += Math.max(0, num(m.flow_L_min));
      maxQ = Math.max(maxQ, num(m.flow_L_min)); maxP = Math.max(maxP, num(m.pressure_bar));
    });
    var kSim = num(o.simultaneityFactor == null ? 0.75 : o.simultaneityFactor);
    var kFlow = num(o.flowSimultaneityFactor == null ? kSim : o.flowSimultaneityFactor);
    var r = { mechanisms: mechs, sumPower_kW: sumP, simultaneousPower_kW: kSim * sumP,
      sumFlow_L_min: sumQ, maxSingleFlow_L_min: maxQ,
      requiredFlow_L_min: Math.max(maxQ, kFlow * sumQ), maxCircuitPressure_bar: maxP, checks: [] };
    var motorTotal = num(o.motorPowerTotal_kW);
    if (motorTotal > 0) {
      r.motorMargin_kW = motorTotal - r.simultaneousPower_kW;
      r.checks.push({ name: '电机总功率 ≥ 同时功率需求', pass: motorTotal >= r.simultaneousPower_kW, value: r.simultaneousPower_kW });
    }
    var pumpCount = Math.max(1, num(o.pumpCount, 1));
    var nPump = num(o.pumpSpeed_rpm), etaV = pos(o.pumpVolEfficiency == null ? 0.95 : o.pumpVolEfficiency, '泵容积效率');
    if (nPump > 0) {
      r.requiredDisplacement_cm3_rev = r.requiredFlow_L_min * 1000 / (pumpCount * nPump * etaV);
      if (o.pumpDisplacement_cm3_rev) {
        r.pumpFlow_L_min = pumpCount * num(o.pumpDisplacement_cm3_rev) * nPump * etaV / 1000;
        r.checks.push({ name: '泵流量 ≥ 流量需求', pass: r.pumpFlow_L_min >= r.requiredFlow_L_min, value: r.pumpFlow_L_min });
      }
    }
    var pSys = num(o.systemPressure_bar);
    if (pSys > 0) {
      r.checks.push({ name: '系统设定压力 ≥ 最高回路压力', pass: pSys >= maxP, value: pSys });
      if (o.pumpRatedPressure_bar) r.checks.push({ name: '系统设定压力 ≤ 泵额定压力', pass: pSys <= num(o.pumpRatedPressure_bar), value: pSys });
      var etaTot = pos(o.pumpTotalEfficiency == null ? 0.85 : o.pumpTotalEfficiency, '泵总效率');
      r.hydraulicPowerAtRequired_kW = r.requiredFlow_L_min * pSys / 600 / etaTot;
    }
    return r;
  }


  /*
   * 二期 结构与零件强度（计算书第 2 章）
   * 口径衔接（重要）：结构强度按载荷组合工况（依据计算书 2.2：Ⅰ无风动载/Ⅱ动载+风载/
   * Ⅳ静载试验，Ⅲ搁置为三期）以 φh（起升动载）/φd（作业）/k1（质量）计入；
   * 一期 DAF 的 αCZ×ΨCZ 是 BV 总设计倍数口径，与 φh/φd 不是同一套系数，
   * 本模块不把两者相乘，避免重复叠加。用户若按 αCZ×ΨCZ 口径校核，
   * 应把等效总倍数填入 φh 并令 φd=1（或反之），并在计算书中注明口径。
   * 许用应力 [σ]=σs/(β·n)（依据计算书 2.1，β 屈强比修正、n 安全系数均用户填）；
   * 复合应力 σcp=√(σ²+3τ²)（von Mises，依据计算书 2.5–2.9 回归复算一致）。
   */

  function materialAllowable(o) {
    var ys = pos(o.yield_MPa, '屈服强度 σs');
    var beta = pos(o.beta == null ? 1 : o.beta, '屈强比修正系数 β');
    var n = pos(o.safetyFactor == null ? 1.33 : o.safetyFactor, '安全系数 n');
    var allow = ys / (beta * n);
    var compFactor = num(o.compositeFactor == null ? 1 : o.compositeFactor) || 1;
    return { yield_MPa: ys, tensile_MPa: num(o.tensile_MPa) || null,
      yieldRatio: o.tensile_MPa ? ys / num(o.tensile_MPa) : null,
      allowable_MPa: allow, compositeAllowable_MPa: allow * compFactor,
      shearAllowable_MPa: num(o.shearAllowable_MPa) || allow / Math.sqrt(3) };
  }

  /* 风载（依据计算书 2.2.1/2.2.3）：工作风压 q=kq·q0（算例 kq=0.6、q0=250Pa）；
   * 臂架风力 Fw=c·q·A；货物风力 Fq=kq载·(SWL+q)g（算例系数 37 N/kN，用户可调）。 */
  function windLoad(o) {
    var q = num(o.windFactor == null ? 0.6 : o.windFactor) * Math.max(0, num(o.windPressure_Pa));
    var c = num(o.windCoeff == null ? 1.6 : o.windCoeff);
    var load_kN = Math.max(0, num(o.load_kN));
    return { workingPressure_Pa: q,
      boomWindForce_kN: c * q * Math.max(0, num(o.boomArea_m2)) / 1000,
      towerWindForce_kN: c * q * Math.max(0, num(o.towerArea_m2)) / 1000,
      loadWindForce_kN: num(o.loadWindCoeff_N_per_kN == null ? 37 : o.loadWindCoeff_N_per_kN) * load_kN / 1000 };
  }

  /* 载荷组合设计载荷（2.2.2 工况Ⅰ/Ⅱ/Ⅳ的垂向口径汇总，水平分量见回转/几何模块）：
   * Ⅰ/Ⅱ 起升设计载荷 φd·φh·(SWL+q)g（φd 是否乘由 phiDMode 控制，默认乘总载荷）；
   * Ⅳ 试验载荷 k试·(SWL+q)g（k试用户填，算例 1.5）；自重 k1·G。 */
  function loadCombination(o) {
    var g = num(o.g, G_DEFAULT) || G_DEFAULT;
    var load_kN = (pos(o.swl_t, 'SWL') + Math.max(0, num(o.rigging_t))) * g;
    var phiH = pos(o.phiH == null ? 1.1 : o.phiH, 'φh'), phiD = pos(o.phiD == null ? 1 : o.phiD, 'φd');
    var k1 = pos(o.k1 == null ? 1 : o.k1, 'k1');
    var wind = windLoad(Object.assign({}, o, { load_kN: load_kN }));
    return { load_kN: load_kN,
      caseI_kN: phiD * phiH * load_kN,
      caseII_kN: phiD * phiH * load_kN,
      caseIV_kN: pos(o.testFactor == null ? 1.5 : o.testFactor, '试验超载系数') * load_kN,
      selfWeightDesign_kN: k1 * Math.max(0, num(o.selfWeight_kN)),
      wind: wind,
      note: '工况Ⅱ另含倾斜/惯性/风载水平分量（回转与几何模块）；αCZ×ΨCZ 不与 φh/φd 叠加' };
  }

  /* 截面特性（通用公式）：box 箱型（b 宽/h 高/tt 上翼缘/tb 下翼缘/ts 单侧腹板，mm）、
   * tube 圆管（D 外径/t 壁厚）、solidRound 实心圆（d）、rect 矩形（b/h）。
   * Ix 为绕水平形心轴（竖向弯曲）、Wx=Ix/(h/2)；Iy/Wy 为侧向。A/I/W 回归见测试。 */
  function sectionProperties(o) {
    var type = o.type || 'box', A, Ix, Iy, h, b;
    if (type === 'box') {
      b = pos(o.width_mm, '截面宽 b'); h = pos(o.height_mm, '截面高 h');
      var tt = pos(o.topThickness_mm, '上翼缘厚'), tb = pos(o.bottomThickness_mm == null ? tt : o.bottomThickness_mm, '下翼缘厚');
      var ts = pos(o.webThickness_mm, '腹板厚');
      var bi = b - 2 * ts, hi = h - tt - tb;
      if (!(bi > 0 && hi > 0)) throw new Error('箱型截面内空尺寸必须为正（板厚过大）');
      A = b * h - bi * hi;
      // 形心偏移（上下翼缘不等厚时）：以底边为基准
      var yBar = (b * tb * tb / 2 + 2 * ts * hi * (tb + hi / 2) + b * tt * (h - tt / 2)) / A;
      // 平行轴定理：外矩形减内矩形（内矩形形心 y=tb+hi/2）
      Ix = (b * Math.pow(h, 3) / 12 + b * h * Math.pow(h / 2 - yBar, 2)) -
           (bi * Math.pow(hi, 3) / 12 + bi * hi * Math.pow(tb + hi / 2 - yBar, 2));
      Iy = (h * Math.pow(b, 3) - hi * Math.pow(bi, 3)) / 12;
      var WxTop = Ix / (h - yBar), WxBot = Ix / yBar;
      return { type: type, area_mm2: A, Ix_mm4: Ix, Iy_mm4: Iy,
        Wx_mm3: Math.min(WxTop, WxBot), WxTop_mm3: WxTop, WxBottom_mm3: WxBot,
        Wy_mm3: Iy / (b / 2), rx_mm: Math.sqrt(Ix / A), ry_mm: Math.sqrt(Iy / A),
        centroidFromBottom_mm: yBar, height_mm: h, width_mm: b };
    }
    if (type === 'tube') {
      var D = pos(o.diameter_mm, '外径 D'), t = pos(o.thickness_mm, '壁厚 t');
      var d = D - 2 * t; if (!(d > 0)) throw new Error('圆管内径必须为正');
      A = Math.PI / 4 * (D * D - d * d);
      Ix = Iy = Math.PI / 64 * (Math.pow(D, 4) - Math.pow(d, 4));
      return { type: type, area_mm2: A, Ix_mm4: Ix, Iy_mm4: Iy, Wx_mm3: Ix / (D / 2), Wy_mm3: Iy / (D / 2),
        rx_mm: Math.sqrt(Ix / A), ry_mm: Math.sqrt(Iy / A), height_mm: D, width_mm: D, innerDiameter_mm: d };
    }
    if (type === 'solidRound') {
      var dd = pos(o.diameter_mm, '直径 d');
      A = Math.PI * dd * dd / 4; Ix = Iy = Math.PI * Math.pow(dd, 4) / 64;
      return { type: type, area_mm2: A, Ix_mm4: Ix, Iy_mm4: Iy, Wx_mm3: Ix / (dd / 2), Wy_mm3: Iy / (dd / 2),
        rx_mm: Math.sqrt(Ix / A), ry_mm: Math.sqrt(Iy / A), height_mm: dd, width_mm: dd };
    }
    if (type === 'rect') {
      b = pos(o.width_mm, '截面宽 b'); h = pos(o.height_mm, '截面高 h');
      A = b * h; Ix = b * Math.pow(h, 3) / 12; Iy = h * Math.pow(b, 3) / 12;
      return { type: type, area_mm2: A, Ix_mm4: Ix, Iy_mm4: Iy, Wx_mm3: Ix / (h / 2), Wy_mm3: Iy / (b / 2),
        rx_mm: Math.sqrt(Ix / A), ry_mm: Math.sqrt(Iy / A), height_mm: h, width_mm: b };
    }
    throw new Error('未知截面型式：' + type);
  }

  /* 构件强度+屈曲（塔身/前臂架/主臂架/基柱通用）：
   * σ弯=M/Wx（+My/Wy），σ轴=N/A（N 压为正），σ正=σ弯+|σ轴|（最不利纤维），
   * τ=V/A（依据计算书口径，平均剪应力），σcp=√(σ正²+3τ²)，利用率=σcp/[σ]复合；
   * 整体屈曲：λ=μL/r（r 取小值或指定轴），欧拉 σE=π²E/λ²，
   * 折减临界 σcr：σE>0.75σs 时 σs(1−σs/(5.35σE))（依据 2.8.1.2 折减式），
   * 屈曲许用 [σcr]=σcr/n屈曲，校核 σ轴压+σ弯 ≤ [σcr]（压弯保守口径，注明）。
   * section 可传 sectionProperties 结果，或直接给 area_mm2/Wx_mm3 覆盖（图纸截面）。 */
  function memberCheck(o) {
    var sec = o.section || (o.area_mm2 && o.Wx_mm3 ? { rx_mm: o.radiusGyration_mm, ry_mm: o.radiusGyration_mm } : sectionProperties(o));
    var A = pos(o.area_mm2 || sec.area_mm2, '截面积 A');
    var Wx = pos(o.Wx_mm3 || sec.Wx_mm3, '抗弯模量 Wx');
    var Wy = num(o.Wy_mm3 || sec.Wy_mm3);
    var N = num(o.axial_kN), M = num(o.moment_kNm), My = num(o.momentY_kNm), V = num(o.shear_kN);
    var allow = pos(o.allowable_MPa, '许用应力 [σ]');
    var compAllow = num(o.compositeAllowable_MPa) || allow;
    var sigmaBend = Math.abs(M) * 1e6 / Wx + (Wy > 0 ? Math.abs(My) * 1e6 / Wy : 0);
    var sigmaAxial = N * 1000 / A;
    var sigmaNormal = sigmaBend + Math.abs(sigmaAxial);
    var tau = Math.abs(V) * 1000 / A;
    var sigmaCp = Math.sqrt(sigmaNormal * sigmaNormal + 3 * tau * tau);
    var r = { section: sec, area_mm2: A, Wx_mm3: Wx, sigmaBend_MPa: sigmaBend,
      sigmaAxial_MPa: sigmaAxial, sigmaNormal_MPa: sigmaNormal, tau_MPa: tau,
      sigmaComposite_MPa: sigmaCp, utilization: sigmaCp / compAllow, checks: [] };
    r.checks.push({ name: (o.name || '构件') + ' 复合应力 ≤ 许用应力', pass: sigmaCp <= compAllow, value: sigmaCp });
    var L = num(o.length_mm);
    if (L > 0) {
      var mu = pos(o.mu == null ? 1 : o.mu, '长度系数 μ');
      var radius = num(o.radiusGyration_mm) || Math.min(sec.rx_mm || Infinity, sec.ry_mm || Infinity);
      if (!isFinite(radius)) throw new Error('屈曲校核需要回转半径（截面或用户填）');
      var lambda = mu * L / radius;
      var E = num(o.youngsModulus_MPa, 206000) || 206000;
      var sigmaE = Math.PI * Math.PI * E / (lambda * lambda);
      var ys = num(o.yield_MPa);
      var sigmaCr = sigmaE;
      if (ys > 0 && sigmaE > 0.75 * ys) sigmaCr = ys * (1 - ys / (5.35 * sigmaE));
      var nBuck = pos(o.bucklingSafety == null ? 1.75 : o.bucklingSafety, '屈曲安全系数');
      r.slenderness = lambda; r.eulerStress_MPa = sigmaE; r.criticalStress_MPa = sigmaCr;
      r.bucklingAllowable_MPa = sigmaCr / nBuck;
      r.stabilityFactor = ys > 0 ? Math.min(1, sigmaCr / ys) : null;
      r.bucklingUtilization = sigmaNormal / r.bucklingAllowable_MPa;
      r.checks.push({ name: (o.name || '构件') + ' 压弯应力 ≤ 屈曲许用应力', pass: sigmaNormal <= r.bucklingAllowable_MPa, value: sigmaNormal });
    }
    return r;
  }

  /* 悬臂隔离体弯矩（前/主臂架，依据 2.6.4/2.7.2）：
   * Mmax=φd·(k1·Qi·Li + φh·Q·Lq)，RZ=φd·(k1·Qi+φh·Q)，RX=φh·S。 */
  function cantileverLoad(o) {
    var Qi = Math.max(0, num(o.selfWeight_kN)), Q = Math.max(0, num(o.load_kN));
    var phiH = pos(o.phiH == null ? 1.1 : o.phiH, 'φh'), phiD = pos(o.phiD == null ? 1 : o.phiD, 'φd');
    var k1 = pos(o.k1 == null ? 1 : o.k1, 'k1');
    return { moment_kNm: phiD * (k1 * Qi * num(o.selfCgDist_m) + phiH * Q * num(o.loadDist_m)),
      vertical_kN: phiD * (k1 * Qi + phiH * Q),
      axial_kN: phiH * Math.max(0, num(o.ropeTension_kN == null ? Q : o.ropeTension_kN)) };
  }

  /* 薄板局部屈曲（塔身背/前板，依据 2.5.3：kc=7.59/(φ+1.1)，φ 应力分布系数）：
   * σcr=kc·π²E/(12(1−ν²))·(t/b)²（通用板屈曲公式）；折减与许用同 memberCheck 口径。 */
  function plateBuckling(o) {
    var t = pos(o.thickness_mm, '板厚 t'), b = pos(o.width_mm, '受压板宽 b');
    var kc = o.kc != null ? pos(o.kc, 'kc') : 7.59 / (num(o.stressRatio_phi == null ? 1 : o.stressRatio_phi) + 1.1);
    var E = num(o.youngsModulus_MPa, 206000) || 206000;
    var nu = num(o.poisson == null ? 0.3 : o.poisson);
    var sigmaCr = kc * Math.PI * Math.PI * E / (12 * (1 - nu * nu)) * Math.pow(t / b, 2);
    var ys = num(o.yield_MPa), sigmaRed = sigmaCr;
    if (ys > 0 && sigmaCr > 0.75 * ys) sigmaRed = ys * (1 - ys / (5.35 * sigmaCr));
    var n = pos(o.safetyFactor == null ? 1.33 : o.safetyFactor, '安全系数');
    var r = { kc: kc, criticalStress_MPa: sigmaCr, reducedCriticalStress_MPa: sigmaRed,
      allowable_MPa: sigmaRed / n, checks: [] };
    if (o.appliedStress_MPa != null) {
      r.utilization = num(o.appliedStress_MPa) / r.allowable_MPa;
      r.checks.push({ name: '板局部屈曲：压应力 ≤ 折减临界许用', pass: num(o.appliedStress_MPa) <= r.allowable_MPa, value: num(o.appliedStress_MPa) });
    }
    return r;
  }

  /* 圆筒壳屈曲（基柱，依据 2.8.1.2）：f=25σs/E，t/R<f 时作稳定性分析；
   * σccr=0.2·E·t/R（R 中面半径），>0.75σs 时折减 σccr1=σs(1−σs/(5.35σccr))，
   * 屈曲许用 [σcr]=σccr1/n。注：依据算例 σccr/σccr1 数值与公式代入不一致，见缺口清单。 */
  function shellBuckling(o) {
    var ys = pos(o.yield_MPa, 'σs'), E = num(o.youngsModulus_MPa, 206000) || 206000;
    var t = pos(o.thickness_mm, '壁厚 t');
    var R = o.meanRadius_mm ? pos(o.meanRadius_mm, '中面半径 R')
      : (pos(o.diameter_mm, '外径 D') - t) / 2;
    var f = 25 * ys / E, ratio = t / R;
    var sigmaCcr = 0.2 * E * t / R;
    var sigmaRed = sigmaCcr > 0.75 * ys ? ys * (1 - ys / (5.35 * sigmaCcr)) : sigmaCcr;
    var n = pos(o.safetyFactor == null ? 1.75 : o.safetyFactor, '安全系数 n');
    var r = { f: f, thicknessRatio: ratio, needStabilityCheck: ratio < f,
      criticalStress_MPa: sigmaCcr, reducedCriticalStress_MPa: sigmaRed,
      bucklingAllowable_MPa: sigmaRed / n, meanRadius_mm: R, checks: [] };
    if (o.appliedStress_MPa != null) {
      r.utilization = num(o.appliedStress_MPa) / r.bucklingAllowable_MPa;
      r.checks.push({ name: '基柱压弯应力 ≤ 屈曲许用应力', pass: num(o.appliedStress_MPa) <= r.bucklingAllowable_MPa, value: num(o.appliedStress_MPa) });
    }
    return r;
  }

  /* 销轴/支撑轴（2.9.1/2.9.2/2.11）：A=πd²/4，W=πd³/32，σ=M/W，τ=N/A，
   * σcp=√(σ²+3τ²)；弯矩可直接填 moment_kNm，或简支集中载荷 M=F·L/4；
   * 支撑板挤压 σj=R/(d·B·板数)。许用由用户按材料填（算例轴 [σ]=σs/1.5）。 */
  function pinCheck(o) {
    var d = pos(o.diameter_mm, '轴径 d');
    var A = Math.PI * d * d / 4, W = Math.PI * Math.pow(d, 3) / 32;
    var M = o.moment_kNm != null ? num(o.moment_kNm)
      : num(o.load_kN) * num(o.span_mm) / 1000 / 4;
    var N = num(o.reaction_kN == null ? num(o.load_kN) / 2 : o.reaction_kN);
    var sigma = Math.abs(M) * 1e6 / W, tau = Math.abs(N) * 1000 / A;
    var sigmaCp = Math.sqrt(sigma * sigma + 3 * tau * tau);
    var r = { area_mm2: A, modulus_mm3: W, moment_kNm: M, reaction_kN: N,
      sigma_MPa: sigma, tau_MPa: tau, sigmaComposite_MPa: sigmaCp, checks: [] };
    if (o.allowable_MPa) {
      r.utilization = sigmaCp / num(o.allowable_MPa);
      r.checks.push({ name: (o.name || '销轴') + ' 复合应力 ≤ 许用应力', pass: sigmaCp <= num(o.allowable_MPa), value: sigmaCp });
    }
    if (o.plateThickness_mm) {
      var plates = Math.max(1, num(o.plateCount, 1));
      r.plateBearing_MPa = Math.abs(N) * 1000 / (d * num(o.plateThickness_mm) * plates);
      if (o.plateAllowable_MPa) {
        r.plateUtilization = r.plateBearing_MPa / num(o.plateAllowable_MPa);
        r.checks.push({ name: (o.name || '销轴') + ' 支撑板挤压应力 ≤ 许用挤压应力', pass: r.plateBearing_MPa <= num(o.plateAllowable_MPa), value: r.plateBearing_MPa });
      }
    }
    return r;
  }

  /* 臂架轴承（2.10）：摆动近似静载，静载安全系数 n=C0/P0；动载额定比对 C/P。
   * 当量载荷 P0=载荷系数×实际载荷（系数用户填，默认 1）。 */
  function bearingCheck(o) {
    var P = pos(o.load_kN, '轴承载荷') * pos(o.loadFactor == null ? 1 : o.loadFactor, '载荷系数');
    var r = { equivalentLoad_kN: P, checks: [] };
    if (o.ratedStatic_kN) {
      r.staticSafety = num(o.ratedStatic_kN) / P;
      var req = num(o.safetyRequired == null ? 2.5 : o.safetyRequired);
      r.checks.push({ name: '轴承静载安全系数 ≥ ' + req, pass: r.staticSafety >= req, value: r.staticSafety });
    }
    if (o.ratedDynamic_kN) r.dynamicRatio = num(o.ratedDynamic_kN) / P;
    return r;
  }

  /*
   * 三期 搁置状态（计算书第 3 章，工况Ⅲ）
   * 依据算例口径：搁置风速 55 m/s、风压 q=0.613·v²、风力 F=C1·q·A（C1=1.6）；
   * 船体运动：垂向加速度 1.0g、水平加速度 0.5g、倾斜 30°（均用户可调）。
   * 分量（m 为部件质量 kg，h 为部件重心至校核截面高度 m）：
   *   垂向 Q=(cosθ+a垂/g)·m·g；
   *   工况A（横向组合）Fx=a水/g·m·g(+该部件计入A的风力)，Fy=sinθ·m·g；
   *   工况B（纵向组合）Fx=0，Fy=(sinθ+a水/g)·m·g+风力。
   *   Mx=ΣFx·h，My=ΣFy·h，M=√(Mx²+My²)，总剪力 Fx总=√((ΣFx)²+(ΣFy)²)。
   * 截面应力 σmax=−Q/A+M/W，σmin=−Q/A−M/W，τ=Fx总/A，σcp=√(σmin²+3τ²)
   * （取绝对值较大纤维）。工况1/2 数值回归复算一致（见测试）；
   * 工况3/4 依据算例应力数值与公式代入不一致，未纳入回归，见缺口清单。
   * 搁置支座反力为通用静力平衡（依据文件未提取支座销算例，须按图纸复核）。
   */
  function stowedWind(o) {
    var v = Math.max(0, num(o.windSpeed_mps == null ? 55 : o.windSpeed_mps));
    var q = 0.613 * v * v;
    var C1 = num(o.windCoeff == null ? 1.6 : o.windCoeff);
    return { windSpeed_mps: v, windPressure_Pa: q,
      force_kN: C1 * q * Math.max(0, num(o.area_m2)) / 1000 };
  }
  function stowedCase(o) {
    var g = num(o.g, 9.8) || 9.8;
    var tilt = num(o.tilt_deg == null ? 30 : o.tilt_deg) * Math.PI / 180;
    var aV = num(o.verticalAccel_g == null ? 1.0 : o.verticalAccel_g);
    var aH = num(o.horizontalAccel_g == null ? 0.5 : o.horizontalAccel_g);
    var mode = o.mode === 'B' ? 'B' : 'A';
    var comps = (o.components || []).map(function (c) {
      var mg = pos(c.mass_kg, '部件质量') * g / 1000; // kN
      var wind = Math.max(0, num(c.windForce_kN));
      var fx, fy;
      if (mode === 'A') { fx = aH * mg + (c.windInCaseA ? wind : 0); fy = Math.sin(tilt) * mg; }
      else { fx = 0; fy = (Math.sin(tilt) + aH) * mg + (c.windForceCaseB_kN == null ? wind : Math.max(0, num(c.windForceCaseB_kN))); }
      return { name: c.name || '', mass_kg: num(c.mass_kg), height_m: num(c.height_m),
        weight_kN: mg, vertical_kN: (Math.cos(tilt) + aV) * mg, fx_kN: fx, fy_kN: fy,
        mx_kNm: fx * num(c.height_m), my_kNm: fy * num(c.height_m), windForce_kN: wind };
    });
    if (!comps.length) throw new Error('搁置计算至少填一个部件');
    var sum = function (k) { return comps.reduce(function (s, c) { return s + c[k]; }, 0); };
    var Mx = sum('mx_kNm'), My = sum('my_kNm'), Fx = sum('fx_kN'), Fy = sum('fy_kN');
    return { mode: mode, components: comps, vertical_kN: sum('vertical_kN'),
      fx_kN: Fx, fy_kN: Fy, shear_kN: Math.hypot(Fx, Fy),
      mx_kNm: Mx, my_kNm: My, moment_kNm: Math.hypot(Mx, My) };
  }
  function stowedMember(o) {
    var A = pos(o.area_mm2, '搁置截面积 A'), W = pos(o.Wx_mm3, '搁置截面模量 W');
    var Q = num(o.vertical_kN), M = num(o.moment_kNm), V = num(o.shear_kN);
    var sigmaMax = -Q * 1000 / A + Math.abs(M) * 1e6 / W;
    var sigmaMin = -Q * 1000 / A - Math.abs(M) * 1e6 / W;
    var tau = Math.abs(V) * 1000 / A;
    var sigmaCp = Math.sqrt(Math.pow(Math.max(Math.abs(sigmaMax), Math.abs(sigmaMin)), 2) + 3 * tau * tau);
    var r = { sigmaMax_MPa: sigmaMax, sigmaMin_MPa: sigmaMin, tau_MPa: tau,
      sigmaComposite_MPa: sigmaCp, checks: [] };
    if (o.allowable_MPa) {
      r.utilization = sigmaCp / num(o.allowable_MPa);
      r.checks.push({ name: (o.name || '搁置构件') + ' 复合应力 ≤ 许用应力', pass: sigmaCp <= num(o.allowable_MPa), value: sigmaCp });
    }
    if (o.length_mm) { // 屈曲复用二期 memberCheck（压弯保守口径）
      var chk = memberCheck({ name: o.name || '搁置构件', area_mm2: A, Wx_mm3: W,
        radiusGyration_mm: o.radiusGyration_mm, axial_kN: Q, moment_kNm: M, shear_kN: V,
        allowable_MPa: o.allowable_MPa || 1e9, compositeAllowable_MPa: o.allowable_MPa || 1e9,
        length_mm: o.length_mm, mu: o.mu, yield_MPa: o.yield_MPa,
        youngsModulus_MPa: o.youngsModulus_MPa, bucklingSafety: o.bucklingSafety });
      r.slenderness = chk.slenderness; r.bucklingAllowable_MPa = chk.bucklingAllowable_MPa;
      r.bucklingUtilization = chk.bucklingUtilization;
      r.checks.push(chk.checks[chk.checks.length - 1]);
    }
    return r;
  }
  /* 臂架搁置支座反力（通用静力平衡）：R=(k·Gb·lg+M风)/L支座，铰点反力=k·Gb−R。
   * k 为搁置载荷系数（自重+运动加速度等效，用户填）；销校核复用 pinCheck。 */
  function stowedSupport(o) {
    var Gb = pos(o.boomWeight_kN, '臂架自重');
    var k = pos(o.loadFactor == null ? 1 : o.loadFactor, '搁置载荷系数');
    var R = (k * Gb * num(o.cgDist_m) + num(o.windMoment_kNm)) / pos(o.supportDist_m, '支座距铰点距离');
    var r = { supportReaction_kN: R, pivotReaction_kN: k * Gb - R, checks: [] };
    if (o.pinDiameter_mm) {
      r.pin = pinCheck({ name: '搁置销', diameter_mm: o.pinDiameter_mm, load_kN: Math.abs(R),
        span_mm: o.pinSpan_mm, allowable_MPa: o.pinAllowable_MPa,
        plateThickness_mm: o.plateThickness_mm, plateCount: o.plateCount,
        plateAllowable_MPa: o.plateAllowable_MPa });
      r.checks = r.checks.concat(r.pin.checks);
    }
    return r;
  }

  /*
   * 三期 多工况载荷表（载人/水下深化）
   * cases=[{radius_m, swl_t}]；逐工况 q上=吊钩索具+绳线密度×水上放绳/1000，
   * q下=吊钩索具+绳线密度×水下放绳（水深+臂端至水面，用户填总放绳）/1000；
   * 水下上限/有效K/载人上限复用 daf()；等效钩载一致性差=水下限值钩载−水上钩载（应为0）；
   * 恒张力逐工况以悬吊总重（水下上限+q下）算 P需求与 vmax（主动式初筛）。
   */
  function loadChart(o) {
    var cases = o.cases || [];
    if (!cases.length) throw new Error('多工况载荷表至少填一行 半径,SWL');
    var hook = Math.max(0, num(o.hookRigging_t));
    var dens = Math.max(0, num(o.ropeDensity_kg_m));
    var qAbove = hook + dens * Math.max(0, num(o.paidOutAbove_m)) / 1000;
    var qBelow = hook + dens * Math.max(0, num(o.paidOutBelow_m)) / 1000;
    var rows = cases.map(function (c) {
      var d = daf({ swl_t: c.swl_t, alphaAbove: o.alphaAbove, alphaBelow: o.alphaBelow,
        alphaBelowMin: o.alphaBelowMin, psiCZ: o.psiCZ, riggingAbove_t: qAbove, riggingBelow_t: qBelow,
        ropeSafetyCargo: o.ropeSafetyCargo });
      var row = { radius_m: num(c.radius_m), swl_t: num(c.swl_t), K: d.K,
        qAbove_t: qAbove, qBelow_t: qBelow,
        subseaSwlLimit_t: d.subseaSwlLimit_t,
        effectiveK: d.subseaSwlLimit_t / num(c.swl_t),
        personnelSwlLimit_t: d.personnelSwlLimit_t,
        designHookAbove_t: d.designHookAbove_t,
        designHookBelowAtLimit_t: d.designHookBelowAtLimit_t,
        hookConsistencyDiff_t: d.designHookBelowAtLimit_t - d.designHookAbove_t,
        personnelRopeSafetyMin: d.personnelRopeSafetyMin || null };
      if (o.ctAvailablePower_kW > 0 && d.subseaSwlLimit_t + qBelow > 0) {
        var ct = constantTension({ load_t: d.subseaSwlLimit_t + qBelow,
          compSpeed_mps: o.ctCompSpeed_mps, availablePower_kW: o.ctAvailablePower_kW,
          efficiency: o.ctEfficiency, g: o.g });
        row.ctSuspended_t = d.subseaSwlLimit_t + qBelow;
        row.ctPowerRequired_kW = ct.powerRequired_kW;
        row.ctVmax_mps = ct.vmax_mps;
        row.ctPowerPass = ct.powerPass;
      }
      return row;
    });
    return { rows: rows, qAbove_t: qAbove, qBelow_t: qBelow,
      ropeWeightAbove_t: dens * Math.max(0, num(o.paidOutAbove_m)) / 1000,
      ropeWeightBelow_t: dens * Math.max(0, num(o.paidOutBelow_m)) / 1000 };
  }

  /*
   * 载人深化校核：实际载人总重 ≤ 载人上限（50%货物SWL，取控制工况）；
   * 绳实际安全系数 ≥ MAX(2η,8)；吊具额定 ≥ 2×载人总重力；吊篮额定 ≥ 10×吊篮毛重力
   * （2倍/10:1 为既有核算口径，送审以持证规范与厂家手册为准）；
   * 环境 Hs/风速实际 ≤ 用户填上限；载人时恒张力/AHC 须锁定停用（开关校验）。
   */
  function personnelCheck(o) {
    var g = num(o.g, G_DEFAULT) || G_DEFAULT;
    var gross_t = Math.max(0, num(o.personnelGross_t));
    var r = { gross_t: gross_t, gross_kN: gross_t * g, checks: [] };
    if (o.personnelLimit_t != null) {
      r.limit_t = num(o.personnelLimit_t);
      r.utilization = r.limit_t > 0 ? gross_t / r.limit_t : null;
      r.checks.push({ name: '载人总重 ≤ 载人 SWL 上限（50%货物SWL）', pass: gross_t <= r.limit_t, value: gross_t });
    }
    if (o.ropeSafetyCargo > 0) {
      r.ropeSafetyMin = Math.max(2 * num(o.ropeSafetyCargo), 8);
      if (o.ropeSafetyActual > 0) r.checks.push({ name: '载人绳安全系数 ≥ MAX(2η,8)=' + r.ropeSafetyMin.toFixed(2),
        pass: num(o.ropeSafetyActual) >= r.ropeSafetyMin, value: num(o.ropeSafetyActual) });
    }
    if (o.slingRated_kN > 0) {
      r.slingRequired_kN = 2 * r.gross_kN;
      r.checks.push({ name: '载人吊具额定 ≥ 2×载人总重力', pass: num(o.slingRated_kN) >= r.slingRequired_kN, value: num(o.slingRated_kN) });
    }
    if (o.basketRated_kN > 0) {
      r.basketRequired_kN = 10 * r.gross_kN;
      r.checks.push({ name: '吊篮额定 ≥ 10×吊篮毛重力（10:1）', pass: num(o.basketRated_kN) >= r.basketRequired_kN, value: num(o.basketRated_kN) });
    }
    if (o.hsLimit_m != null && o.hsActual_m != null && num(o.hsLimit_m) > 0)
      r.checks.push({ name: '载人 Hs ≤ 上限 ' + o.hsLimit_m + ' m', pass: num(o.hsActual_m) <= num(o.hsLimit_m), value: num(o.hsActual_m) });
    if (o.windLimit_mps != null && o.windActual_mps != null && num(o.windLimit_mps) > 0)
      r.checks.push({ name: '载人风速 ≤ 上限 ' + o.windLimit_mps + ' m/s', pass: num(o.windActual_mps) <= num(o.windLimit_mps), value: num(o.windActual_mps) });
    if (o.constantTensionEnabled)
      r.checks.push({ name: '载人时恒张力已锁定停用', pass: !!o.constantTensionLocked, value: o.constantTensionLocked ? 1 : 0 });
    if (o.ahcEnabled)
      r.checks.push({ name: '载人时 AHC 已锁定停用', pass: !!o.ahcLocked, value: o.ahcLocked ? 1 : 0 });
    return r;
  }

  /* 规范出处表（只引条款号，自动生成附录用） */
  function normativeReferences() {
    return [
      { topic: '水上 αCZ 指导值', ref: 'BV NR526 Ch.3 Sec.1 [2.3.2]', note: 'Hs≤1.5m、SWL≤100t 单体船指导曲线；超出范围按公式/厂家计算' },
      { topic: '水下 αCZ 与水下载荷表', ref: 'BV NR526 Ch.3 Sec.2 [1.1]–[2.2.2]', note: 'Hs≤1.5m 时 αCZ 通常不小于 2.00' },
      { topic: 'ΨCZ 与总设计载荷', ref: 'BV NR526 Ch.2 Sec.2 [2.1.3]、[4.1.3]', note: '总倍数=αCZ×ΨCZ' },
      { topic: '恒张力/运动补偿', ref: 'BV NR526 Ch.3 Sec.1 [3.5]', note: '型式、设定张力、速度与失效模式须厂家确认' },
      { topic: '载人吊装', ref: 'BV NR526 Ch.3 Sec.3', note: '载人上限50%、绳系数、恒张力/过载保护锁定、环境限制以持证原文为准' },
      { topic: 'API 设计倍数 Cv', ref: 'API Spec 2C（版本须注明）', note: 'Cv 为总倍数不与 ΨCZ 叠加；第8版水下无公开固定 Cv 值' },
      { topic: '搁置状态', ref: 'BV NR526 搁置工况 / 厂家手册', note: '风速、船体运动加速度与倾斜口径须厂家/船级社确认' },
      { topic: '机构/液压/结构公式', ref: '通用机械公式', note: '逐条出处见 docs/公式出处与缺口清单.md' }
    ];
  }

  /*
   * 厂家确认清单自动生成：按当前输入与开关动态增减。
   * state: {optPersonnel,optSubsea,optCT,apiCv,alphaAbove,alphaBelow,K,hs,ctType,
   *         personnelLocked,ahcEnabled,chartCases,stowedEnabled}
   */
  function manufacturerChecklist(s) {
    s = s || {};
    var items = [];
    function add(item, reason, priority) { items.push({ item: item, reason: reason, priority: priority || '一般' }); }
    add('结构设计包络按哪个水上系数设计（α上=' + (s.alphaAbove == null ? '—' : s.alphaAbove) +
      '、K=' + (s.K == null ? '—' : Number(s.K).toFixed(3)) + ' 是否成立）',
      '水下上限由 K 推导；若包络系数更低，水下 SWL 须同步下调', '高');
    if (!s.apiCv) add('API Spec 2C 版本、Cv 计算方法与取值（onboard/offboard/subsea）',
      '当前未填 API Cv；第8版水下无公开固定值，须厂家按持证版给出且不得与 ΨCZ 叠加', '高');
    else add('已填 API Cv=' + s.apiCv + ' 的版本与计算方法证明',
      '核对 Cv 口径（刚度/相对速度/海况）与不叠加 ΨCZ 的说明', '高');
    if (s.optSubsea) {
      add('水下吊装载荷表（各半径/水深）与操作手册、放绳长度指示',
        '多工况表为推导上限，须厂家正式载荷表确认', '高');
      add('水下 SWL 是否已扣吊钩/索具/钢丝绳重量（绳重随放绳长度）',
        'q下 口径影响有效 K 与净载荷', '高');
    }
    if (s.optCT) {
      add('恒张力型式（主动/被动蓄能器）、设定张力范围、最大收放速度、响应/超调',
        '功率初筛仅适用于主动式；被动式须蓄能器容量/行程/张力波动数据', '高');
      add('恒张力满载功率余量与单点失效 FMEA',
        '逐工况 vmax 为初筛，须厂家运动分析与失效模式确认', '高');
    }
    if (s.ahcEnabled) add('AHC 行程/速度/精度与失效模式', '运动补偿能力须与海况升沉速度对照', '一般');
    if (s.optPersonnel) {
      add('载人额定（各半径）、载人吊具/吊篮证书与 2倍/10:1 证明',
        '载人上限为货物 SWL 50% 推导值，实际额定由厂家载荷表定', '高');
      add('载人时恒张力/AHC 与过载保护锁定逻辑、环境限制（Hs/风速/昼夜）',
        '锁定与环境限制须厂家手册与持证规范确认' + (s.personnelLocked ? '' : '；当前输入未确认锁定'), '高');
    }
    add('回转支承承载曲线（Fa′/M′ 当量载荷点核对）', '工具未内置厂家曲线，只与填入许用值比对', '一般');
    add('卷筒强度清晰原稿（壁厚/应力/安全系数）', '依据数值自相矛盾，工具未实现卷筒强度', '一般');
    add('钢丝绳安全系数要求值、绳系图（η 指数构成）与绞车校核',
      'Smax 指数与要求值须按实际绳系/工作级别核对', '一般');
    add('回转最大阻力矩 Mmax 组合口径、压弯屈曲相关公式口径',
      '工具采用保守组合/保守口径，送审口径待厂家/船级社确认', '一般');
    if (s.stowedEnabled) add('搁置固定方式、支座/搁置销图纸与搁置风速/运动加速度口径',
      '搁置支座反力为通用静力平衡，须按图纸与船级社口径复核', '一般');
    add('疲劳、焊缝、开孔加强与有限元校核报告', '工具未实现，须厂家/设计方提供', '一般');
    return items;
  }

  return { daf: daf, constantTension: constantTension, hoist: hoist, cylinder: cylinder,
    cylinderGeometry: cylinderGeometry, slew: slew, slewDrive: slewDrive, boltCheck: boltCheck,
    powerPump: powerPump, materialAllowable: materialAllowable, windLoad: windLoad,
    loadCombination: loadCombination, sectionProperties: sectionProperties, memberCheck: memberCheck,
    cantileverLoad: cantileverLoad, plateBuckling: plateBuckling, shellBuckling: shellBuckling,
    pinCheck: pinCheck, bearingCheck: bearingCheck, stowedWind: stowedWind, stowedCase: stowedCase,
    stowedMember: stowedMember, stowedSupport: stowedSupport, loadChart: loadChart,
    personnelCheck: personnelCheck, normativeReferences: normativeReferences,
    manufacturerChecklist: manufacturerChecklist, G_DEFAULT: G_DEFAULT };
});
