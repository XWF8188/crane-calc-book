'use strict';
/* Excel 计算书导出结构测试：多表/样式部件/PNG 嵌入/活公式求值与计算核心比对/改 SWL 联动 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = got === want;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ` got=${got} want=${want}`));
  ok ? pass++ : fail++;
}
function near(name, got, want, tol) {
  const ok = Math.abs(got - want) <= (tol || 0.01) * Math.max(1, Math.abs(want));
  console.log((ok ? 'PASS ' : 'FAIL ') + name + ` got=${got} want=${want}`);
  ok ? pass++ : fail++;
}

// --- 从 index.html 解析默认参数，复用 app.js compute ---
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const p = {};
for (const m of html.matchAll(/<label[^>]*>([\s\S]*?)<\/label>/g)) {
  const inner = m[1];
  const nameM = inner.match(/name="([^"]+)"/);
  if (!nameM) continue;
  const name = nameM[1];
  const ta = inner.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/);
  const sel = inner.match(/<select[^>]*>([\s\S]*?)<\/select>/);
  const inp = inner.match(/<input([^>]*)>/);
  if (ta) p[name] = ta[1];
  else if (sel) {
    const opts = [...sel[1].matchAll(/<option([^>]*)>([^<]*)<\/option>/g)];
    const chosen = opts.find(o => /selected/.test(o[1])) || opts[0];
    const val = chosen[1].match(/value="([^"]*)"/);
    p[name] = val ? val[1] : chosen[2];
  } else if (inp) {
    if (/type="checkbox"/.test(inp[1])) p[name] = /checked/.test(inp[1]);
    else {
      const val = inp[1].match(/value="([^"]*)"/);
      p[name] = val ? val[1] : '';
    }
  }
}
const numericKeys = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  .match(/\[('swl'[\s\S]*?)\]\.forEach/)[1].match(/'([A-Za-z0-9]+)'/g).map(s => s.slice(1, -1));
numericKeys.forEach(k => { p[k] = p[k] === '' || p[k] == null ? null : Number(p[k]); });
['tower', 'front', 'main', 'base'].forEach(pre => {
  ['B', 'H', 'Tt', 'Tb', 'Ts', 'D', 'T', 'Len', 'Mu', 'Axial', 'Moment', 'Shear'].forEach(suf => {
    const k = pre + suf; p[k] = p[k] === '' || p[k] == null ? null : Number(p[k]);
  });
});
['optPersonnel', 'optSubsea', 'optCT', 'persCTLocked', 'optAHC', 'persAHCLocked', 'optStowed']
  .forEach(k => { p[k] = !!p[k]; });

global.window = { CraneCalc: require(path.join(root, 'js/calc.js')) };
global.document = { querySelector: () => ({ addEventListener() {}, textContent: '', innerHTML: '' }) };
const appSrc = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
eval(appSrc.replace(/run\(\);\s*$/, '') + '\nglobal.__compute = compute;');
const r = global.__compute(p);

// --- 示意图 SVG ---
const D = require(path.join(root, 'js/diagrams.js'));
const diagrams = D.allDiagrams(p, r);
eq('示意图数量', diagrams.length, 6);
const byKey = {}; diagrams.forEach(d => { byKey[d.key] = d; });
eq('图号齐全', diagrams.map(d => d.figNo).join(','), '图1-1,图1-2,图1-3,图1-4,图2-1,图3-1');
eq('起升图含卷筒与倍率', byKey.hoist.svg.includes('卷筒') && byKey.hoist.svg.includes('mq='), true);
eq('几何图含铰点 O/A/B', ['>O<', '>A<', '>B<'].every(s => byKey.geometry.svg.includes(s)), true);
eq('几何图含仰角与幅度', byKey.geometry.svg.includes('α=') && byKey.geometry.svg.includes('幅度 R'), true);
eq('油缸图含缸径杆径', byKey.cylinder.svg.includes('缸径 D=') && byKey.cylinder.svg.includes('杆径 d='), true);
eq('回转图含 Gp/H/M', byKey.slew.svg.includes('Gp=') && byKey.slew.svg.includes('倾覆力矩 M='), true);
eq('截面图含四构件', ['塔身', '前臂架', '主臂架', '基柱'].every(s => byKey.section.svg.includes(s)), true);
eq('搁置图含支座反力', byKey.stowed.svg.includes('支座反力 R='), true);
const p2 = Object.assign({}, p, { towerB: 999 });
eq('截面图随参数变', D.sectionSVG(p2).includes('999'), true);

// --- 生成 xlsx（测试用 1x1 PNG 占位字节，浏览器端为 SVG 渲染的真图）---
const png1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
const images = {};
diagrams.forEach(d => { images[d.key] = new Uint8Array(png1x1); });
const X = require(path.join(root, 'js/xlsx-book.js'));
const book = X.build(p, r, { images, date: '2026-12-19' });
eq('工作表清单', book.sheetNames.join('|'), '封面|目录|参数表|1-总体与机构|2-结构强度|3-搁置状态|4-附录');
eq('嵌入图片数', book.imageCount, 6);
eq('media 部件数', book.fileNames.filter(f => f.startsWith('xl/media/') && f.endsWith('.png')).length, 6);
eq('drawing 部件数', book.fileNames.filter(f => /^xl\/drawings\/drawing\d+\.xml$/.test(f)).length, 3);
eq('活公式数量>200', book.formulaCount > 200, true);

// --- 解析 zip(stored) ---
function unzip(bytes) {
  const files = {};
  let off = 0;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  while (off + 30 <= bytes.length && dv.getUint32(off, true) === 0x04034b50) {
    const nameLen = dv.getUint16(off + 26, true);
    const extraLen = dv.getUint16(off + 28, true);
    const size = dv.getUint32(off + 18, true);
    const name = Buffer.from(bytes.subarray(off + 30, off + 30 + nameLen)).toString('utf8');
    files[name] = bytes.subarray(off + 30 + nameLen + extraLen, off + 30 + nameLen + extraLen + size);
    off += 30 + nameLen + extraLen + size;
  }
  return files;
}
const files = unzip(book.bytes);
eq('zip 含 workbook', !!files['xl/workbook.xml'], true);
eq('zip 含 styles', !!files['xl/styles.xml'], true);
const wbXml = Buffer.from(files['xl/workbook.xml']).toString('utf8');
eq('workbook 含参数表', wbXml.includes('name="参数表"'), true);
eq('fullCalcOnLoad', wbXml.includes('fullCalcOnLoad="1"'), true);

// --- 解析单元格 ---
function unesc(s) {
  return s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
const cells = {}; // 'sheet!A1' -> {v, f}
book.sheetNames.forEach((sheet, i) => {
  const xml = Buffer.from(files[`xl/worksheets/sheet${i + 1}.xml`]).toString('utf8');
  eq(sheet + ' A4 打印设置', xml.includes('paperSize="9"'), true);
  for (const m of xml.matchAll(/<c r="([A-Z]+\d+)"[^>]*(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const ref = m[1], inner = m[2] || '';
    const f = inner.match(/<f>([\s\S]*?)<\/f>/);
    const v = inner.match(/<v>([\s\S]*?)<\/v>/);
    const t = inner.match(/<t[^>]*>([\s\S]*?)<\/t>/);
    cells[sheet + '!' + ref] = {
      f: f ? unesc(f[1]) : null,
      v: v ? Number(v[1]) : (t ? unesc(t[1]) : null)
    };
  }
});
const paramSheetXml = Buffer.from(files['xl/worksheets/sheet3.xml']).toString('utf8');
eq('参数表黄色输入样式存在', (paramSheetXml.match(/s="9"/g) || []).length > 200, true);
const ch1Xml = Buffer.from(files['xl/worksheets/sheet4.xml']).toString('utf8');
eq('第1章公式引用参数表', (ch1Xml.match(/参数表/g) || []).length > 30, true);
eq('结论 IF 公式存在', ch1Xml.includes('IF(') && ch1Xml.includes('满足'), true);

// --- Excel 公式求值器（子集）---
function evalFormula(formula, sheet, overrides, memo) {
  let i = 0;
  const s = formula;
  function peek() { return s[i]; }
  function parseExpr() { return parseCompare(); }
  function parseCompare() {
    let left = parseAdd();
    while (true) {
      const two = s.substr(i, 2);
      if (['<=', '>=', '<>'].includes(two)) { i += 2; const right = parseAdd();
        left = two === '<=' ? left <= right : two === '>=' ? left >= right : left !== right; }
      else if (peek() === '<' || peek() === '>' || peek() === '=') {
        const op = s[i++]; const right = parseAdd();
        left = op === '<' ? left < right : op === '>' ? left > right : left === right;
      } else return left;
    }
  }
  function parseAdd() {
    let left = parseMul();
    while (peek() === '+' || peek() === '-') { const op = s[i++]; const right = parseMul();
      left = op === '+' ? left + right : left - right; }
    return left;
  }
  function parseMul() {
    let left = parsePow();
    while (peek() === '*' || peek() === '/') { const op = s[i++]; const right = parsePow();
      left = op === '*' ? left * right : left / right; }
    return left;
  }
  function parsePow() {
    let left = parseUnary();
    while (peek() === '^') { i++; left = Math.pow(left, parseUnary()); }
    return left;
  }
  function parseUnary() {
    if (peek() === '-') { i++; return -parseUnary(); }
    if (peek() === '+') { i++; return parseUnary(); }
    return parseAtom();
  }
  function parseAtom() {
    if (peek() === '(') { i++; const v = parseExpr(); i++; return v; } // skip )
    if (peek() === '"') { const end = s.indexOf('"', i + 1); const v = s.slice(i + 1, end); i = end + 1; return v; }
    const rest = s.slice(i);
    let m = rest.match(/^'([^']+)'!\$?([A-Z]+)\$?(\d+)/);
    if (m) { i += m[0].length; return evalCell(m[1] + '!' + m[2] + m[3], overrides, memo); }
    m = rest.match(/^([A-Z]+)\((.*)$/);
    if (m && ['IF', 'MAX', 'MIN', 'SQRT', 'ABS', 'SIN', 'COS', 'TAN', 'ACOS', 'PI'].includes(m[1])) {
      const fn = m[1]; i += fn.length + 1;
      const args = [];
      if (peek() !== ')') {
        while (true) { args.push(parseExpr()); if (peek() === ',') { i++; continue; } break; }
      }
      i++; // )
      if (fn === 'IF') return args[0] ? args[1] : args[2];
      if (fn === 'MAX') return Math.max(...args);
      if (fn === 'MIN') return Math.min(...args);
      if (fn === 'SQRT') return Math.sqrt(args[0]);
      if (fn === 'ABS') return Math.abs(args[0]);
      if (fn === 'SIN') return Math.sin(args[0]);
      if (fn === 'COS') return Math.cos(args[0]);
      if (fn === 'TAN') return Math.tan(args[0]);
      if (fn === 'ACOS') return Math.acos(args[0]);
      if (fn === 'PI') return Math.PI;
    }
    m = rest.match(/^\$?([A-Z]+)\$?(\d+)/);
    if (m) { i += m[0].length; return evalCell(sheet + '!' + m[1] + m[2], overrides, memo); }
    m = rest.match(/^\d+(\.\d+)?/);
    if (m) { i += m[0].length; return Number(m[0]); }
    throw new Error('无法解析公式片段: ' + rest + ' in ' + formula);
  }
  const v = parseExpr();
  if (i < s.length) throw new Error('公式未解析完: ' + formula + ' @' + i);
  return v;
}
function evalCell(key, overrides, memo) {
  overrides = overrides || {}; memo = memo || {};
  if (key in overrides) return overrides[key];
  if (key in memo) return memo[key];
  const cell = cells[key];
  if (!cell) return 0;
  let v;
  if (cell.f) v = evalFormula(cell.f, key.split('!')[0], overrides, memo);
  else v = cell.v == null ? 0 : cell.v;
  memo[key] = v;
  return v;
}
function refKey(ref) { // '1-总体与机构'!C12 -> 1-总体与机构!C12
  const m = ref.match(/^'([^']+)'!([A-Z]+\d+)$/);
  return m[1] + '!' + m[2];
}
function evalRef(key, overrides) { return evalCell(refKey(book.resultRefs[key]), overrides || {}, {}); }

// 与计算核心比对（活公式求值）
near('公式 K', evalRef('K'), r.daf.K, 1e-9);
near('公式 水上钩载', evalRef('hookAbove'), r.daf.designHookAbove_t, 1e-9);
near('公式 水下上限', evalRef('subseaLimit'), r.daf.subseaSwlLimit_t, 1e-9);
near('公式 Q0', evalRef('Q0'), r.hoist.Q0_kN, 1e-9);
near('公式 Smax', evalRef('Smax'), r.hoist.Smax_kN, 1e-9);
near('公式 起升功率', evalRef('hoistPower'), r.hoist.hoistPower_kW, 1e-9);
near('公式 油缸工作压力', evalRef('cylPressure'), r.cyl.workingPressure_bar, 1e-9);
near('公式 Gp', evalRef('Gp'), r.slew.verticalForce_kN, 1e-9);
near('公式 倾覆力矩', evalRef('overturn'), r.slew.overturnMoment_kNm, 1e-9);
near('公式 水平力 H', evalRef('Hforce'), r.slew.horizontalForce_kN, 1e-9);
near('公式 Mf', evalRef('Mf'), r.slew.frictionMoment_kNm, 1e-6);
near('公式 Msw', evalRef('Msw'), r.slew.equivalentMoment_kNm, 1e-6);
near('公式 Mmax', evalRef('Mmax'), r.slew.maxMoment_kNm, 1e-6);
near('公式 同时功率', evalRef('simPower'), r.pump.simultaneousPower_kW, 1e-6);
near('公式 泵流量', evalRef('pumpFlow'), r.pump.pumpFlow_L_min, 1e-9);
near('公式 许用应力', evalRef('allowBasic'), r.structure.mat.allowable_MPa, 1e-9);
near('公式 塔身面积', evalRef('towerA'), r.structure.tower.section.area_mm2, 1e-9);
near('公式 塔身 Wx', evalRef('towerWx'), r.structure.tower.section.Wx_mm3, 1e-9);
near('公式 塔身复合应力', evalRef('towerSigCp'), r.structure.tower.sigmaComposite_MPa, 1e-6);
near('公式 前臂根部弯矩', evalRef('frontCantM'), r.structure.front.load.moment_kNm, 1e-9);
near('公式 基柱复合应力', evalRef('baseSigCp'), r.structure.base.sigmaComposite_MPa, 1e-6);
near('公式 板屈曲许用', evalRef('plateAllow'), r.structure.towerPlate.allowable_MPa, 1e-6);
near('公式 圆筒屈曲许用', evalRef('shellAllow'), r.structure.baseShell.bucklingAllowable_MPa, 1e-6);
near('公式 支撑轴复合应力', evalRef('pinSupCp'), r.structure.pinSup.sigmaComposite_MPa, 1e-9);
near('公式 轴承静载安全', evalRef('bearingStaticSafety'), r.structure.bearing.staticSafety, 1e-9);
if (r.phase3.stowed) {
  near('公式 搁置A合成力矩', evalRef('stowAM'), r.phase3.stowed.caseA.moment_kNm, 1e-6);
  near('公式 搁置A复合应力', evalRef('stowACp'), r.phase3.stowed.memberA.sigmaComposite_MPa, 1e-6);
  near('公式 支座反力', evalRef('supR'), r.phase3.stowed.support.supportReaction_kN, 1e-9);
}
near('公式 工况1水下上限', evalRef('chartSubsea0'), r.phase3.chart.rows[0].subseaSwlLimit_t, 1e-9);
near('公式 工况1载人上限', evalRef('chartPers0'), 25, 1e-9);
near('公式 载人控制上限', evalRef('persLimitUsed'), 2.5, 1e-9);
near('公式 T(α)复算=Tmax', evalRef('geoTAlpha'), r.geo.thrustMax_kN, 1e-6);
near('公式 力臂h(α)', evalRef('geoArm'), r.geo.armAtMax_m, 1e-6);
// 参数校验
const validate = global.window.validateParams;
eq('校验函数存在', typeof validate, 'function');
eq('默认参数校验通过', validate(p).length, 0);
eq('SWL=0 报错', validate(Object.assign({}, p, { swl: 0 })).some(s => s.includes('SWL')), true);
eq('杆径≥缸径报错', validate(Object.assign({}, p, { cylRod: 999 })).some(s => s.includes('杆径')), true);
eq('载荷表格式报错', validate(Object.assign({}, p, { chartCases: 'abc' })).length > 0, true);
eq('R 超出范围报错', validate(Object.assign({}, p, { radius: 99 })).length > 0, true);

// 结论单元格求值
let verdictOk = 0, verdictBad = 0;
Object.keys(cells).forEach(k => {
  if (!/^[1234]-/.test(k) || !/!F\d+$/.test(k)) return;
  const v = evalCell(k, {}, {});
  if (v === '满足') verdictOk++;
  else if (v === '不满足') verdictBad++;
});
console.log(`结论单元格: 满足 ${verdictOk}, 不满足 ${verdictBad}`);
eq('结论单元格有满足项', verdictOk > 20, true);
eq('默认示例结论 0 项不满足', verdictBad, 0);

// 改参数表 SWL -> 联动
const swlKey = '参数表!B' + book.paramRows.swl;
const hookBefore = evalRef('hookAbove');
const hookAfter = evalRef('hookAbove', { [swlKey]: 50 });
near('改SWL后水上钩载', hookAfter, (50 + p.riggingAbove) * r.daf.totalAbove, 1e-9);
eq('改SWL钩载变化', hookAfter !== hookBefore, true);
const gpAfter = evalRef('Gp', { [swlKey]: 50 });
eq('改SWL后 Gp 增大', gpAfter > evalRef('Gp'), true);
const subseaAfter = evalRef('subseaLimit', { [swlKey]: 50 });
near('改SWL后水下上限', subseaAfter, r.daf.K * (50 + p.riggingAbove) - p.riggingBelow, 1e-9);
// 改截面尺寸 -> 塔身面积联动
const towerBKey = '参数表!B' + book.paramRows.towerB;
eq('改截面宽后面积变化', evalRef('towerA', { [towerBKey]: p.towerB + 100 }) !== evalRef('towerA'), true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
