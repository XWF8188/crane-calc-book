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
   'cylDesignP','cylBore','cylRod','cylVext','cylVret','cylBuckleL','cylMu','cylBuckleReq','ctLoad','ctSpeed','ctEta'
  ].forEach(function (k) { p[k] = p[k] === '' || p[k] == null ? null : Number(p[k]); });
  p.optPersonnel = !!p.optPersonnel; p.optSubsea = !!p.optSubsea; p.optCT = !!p.optCT;
  return p;
}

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
  var cyl = C.cylinder({ thrust_kN: p.cylThrust, count: p.cylCount, designPressure_bar: p.cylDesignP,
    bore_mm: p.cylBore, rod_mm: p.cylRod, extendSpeed_mm_s: p.cylVext, retractSpeed_mm_s: p.cylVret,
    bucklingLength_mm: p.cylBuckleL, bucklingFactor_mu: p.cylMu, bucklingSafetyRequired: p.cylBuckleReq });
  var ct = null;
  if (p.optCT) {
    var load = p.ctLoad > 0 ? p.ctLoad : Math.max(0.1, daf.subseaSwlLimit_t);
    ct = C.constantTension({ load_t: load, compSpeed_mps: p.ctSpeed, availablePower_kW: p.motorPower,
      efficiency: p.ctEta, g: p.g });
  }
  return { daf: daf, hoist: hoist, cyl: cyl, ct: ct };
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
  return out;
}

function checksHtml(r) {
  var all = r.daf.checks.concat(r.hoist.checks, r.cyl.checks);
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
    '<p>日期：' + today + '</p><p class="src">由 crane-calc-book 一期首版生成。免责声明：初步核算辅助，不替代有限元分析、图纸、持证工程师校核与船级社送审；规范只引条款号，送审以持证原文与厂家计算书为准。</p></div>' +
    '<h3>目录</h3><ol><li>总体与机构（1.1 概述 / 1.2 作业条件 / 1.3 基本技术数据 / 1.4 起升机构 / 1.5 折臂·伸缩机构 / 1.6 变幅机构 / 1.7 回转机构 / 1.8 电机和液压泵）</li>' +
    '<li>结构与零件强度（二期，未实现）</li><li>搁置状态（三期，未实现）</li><li>附录：DAF/载人/水下/恒张力核算与规范出处</li></ol>' +
    '<h3>1. 总体与机构</h3>' +
    '<p><b>1.2 作业条件：</b>海域 ' + (p.area === 'harbour' ? '港区/遮蔽' : '近海') + '，Hs=' + p.hs + ' m。DAF 口径见附录。</p>' +
    '<p><b>1.3 基本技术数据：</b>SWL ' + p.swl + ' t @ ' + p.radius + ' m，R ' + p.rmin + '–' + p.rmax + ' m，起升速度 ' + p.hoistSpeed + ' m/min，起升高度 ' + p.liftHeight + ' m，回转 ' + p.slewSpeed + ' r/min，主电机总功率 ' + p.motorPower + ' kW。</p>' +
    '<p><b>1.4 起升机构 / 1.5–1.6 油缸：</b>见下表，公式带代入口径与结果；校核结论见表后。</p>' +
    '<p class="src">1.7 回转机构、1.8 电机和液压泵全套为一期后续项，本首版未实现，不应据此送审。</p>' +
    tableHtml(rs.filter(function (x) { return x.sec === '起升' || x.sec === '油缸'; })) +
    '<h3>2. 结构与零件强度</h3><p>二期实现，本首版未计算。</p>' +
    '<h3>3. 搁置状态</h3><p>三期实现，本首版未计算。</p>' +
    '<h3>4. 附录：DAF / 载人 / 水下 / 恒张力核算</h3>' +
    '<p class="formula">K = α上/α下 = ' + p.alphaAbove + '/' + p.alphaBelow + ' = ' + fmt(r.daf.K, 3) +
    '；水上总倍数 = ' + fmt(r.daf.totalAbove, 3) + '；水下总倍数 = ' + fmt(r.daf.totalBelow, 3) + '</p>' +
    tableHtml(rs.filter(function (x) { return ['DAF', '载人', '恒张力'].indexOf(x.sec) >= 0; })) +
    checksHtml(r) +
    '<p class="src">规范出处（只引条款号）：BV NR526 Ch.3 Sec.1 [2.3.2] 水上 αCZ 指导曲线；Ch.3 Sec.2 [1.1]–[2.2.2] 水下 αCZ；' +
    'Ch.2 Sec.2 [2.1.3]、[4.1.3] ΨCZ 与总设计载荷；Ch.3 Sec.1 [3.5] 恒张力/运动补偿；Ch.3 Sec.3 载人。' +
    'API Spec 2C：Cv 为总倍数、不与 ΨCZ 叠加，第 8 版水下无公开固定 Cv 值，用户填入值须注明版本与方法。' +
    (p.optPersonnel ? '载人时恒张力/过载保护默认停用锁定，环境限制以持证规范与厂家手册为准。' : '') + '</p>';
}

function run() {
  $('#err').textContent = '';
  try {
    var p = readParams(), r = compute(p);
    lastRows = rows(p, r);
    $('#results').innerHTML = '<h2>核算表</h2>' + tableHtml(lastRows) + checksHtml(r);
    $('#book').innerHTML = bookHtml(p, r, lastRows);
  } catch (e) { $('#err').textContent = '计算失败：' + e.message; }
}

function downloadExcel() {
  if (!lastRows.length) run();
  var cell = function (v) { return '<Cell><Data ss:Type="String">' + esc(v) + '</Data></Cell>'; };
  var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
    '<Worksheet ss:Name="核算表"><Table>' +
    '<Row>' + ['类别', '项目', '公式', '结果', '单位', '结论'].map(cell).join('') + '</Row>' +
    lastRows.map(function (x) { return '<Row>' + [x.sec, x.name, x.formula, x.value, x.unit, x.check].map(cell).join('') + '</Row>'; }).join('') +
    '<Row>' + cell('免责声明：初步核算辅助，不替代持证工程师校核与船级社送审；规范只引条款号。') + '</Row>' +
    '</Table></Worksheet></Workbook>';
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + xml], { type: 'application/vnd.ms-excel' }));
  a.download = 'crane-calc-book-核算表.xls';
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
}

$('#btnCalc').addEventListener('click', run);
$('#btnPrint').addEventListener('click', function () { run(); window.print(); });
$('#btnExcel').addEventListener('click', downloadExcel);
$('#params').addEventListener('input', run);
run();
