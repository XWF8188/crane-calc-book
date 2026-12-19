/*
 * crane-calc-book Excel 计算书生成器（真 .xlsx，纯前端/Node 无依赖）
 * 多工作表成册：封面/目录/参数表/1-总体与机构/2-结构强度/3-搁置状态/4-附录。
 * 各章关键结果为 Excel 活公式，引用「参数表」黄色单元格；改参数表即联动重算。
 * 几何 Tmax 角度扫描等复杂项为生成值单元格并标注，油缸校核公式引用该生成值。
 * 示意图 PNG 通过 drawings 部件嵌入对应工作表。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CraneExcelBook = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function n(v, d) { var x = Number(v); return isFinite(x) ? x : (d || 0); }
  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

  // ---- zip (stored) ----
  var CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) { CRC_TABLE = []; for (var i = 0; i < 256; i++) { var c = i; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_TABLE[i] = c >>> 0; } }
    var crc = 0xFFFFFFFF;
    for (var j = 0; j < bytes.length; j++) crc = CRC_TABLE[(crc ^ bytes[j]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function utf8(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var u = unescape(encodeURIComponent(str)), b = new Uint8Array(u.length);
    for (var i = 0; i < u.length; i++) b[i] = u.charCodeAt(i);
    return b;
  }
  function zipStore(files) { // files: [{name, data:Uint8Array}]
    var chunks = [], central = [], offset = 0;
    function u16(v) { return [v & 255, (v >> 8) & 255]; }
    function u32(v) { return [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255]; }
    files.forEach(function (file) {
      var nameB = utf8(file.name), crc = crc32(file.data), size = file.data.length;
      var local = new Uint8Array([].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21),
        u32(crc), u32(size), u32(size), u16(nameB.length), u16(0)));
      chunks.push(local, nameB, file.data);
      var cen = new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21),
        u32(crc), u32(size), u32(size), u16(nameB.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset)));
      central.push(cen, nameB);
      offset += local.length + nameB.length + size;
    });
    var cenSize = central.reduce(function (s, c) { return s + c.length; }, 0);
    var end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
      u32(cenSize), u32(offset), u16(0)));
    var all = chunks.concat(central, [end]);
    var total = all.reduce(function (s, c) { return s + c.length; }, 0);
    var out = new Uint8Array(total), pos = 0;
    all.forEach(function (c) { out.set(c, pos); pos += c.length; });
    return out;
  }

  // ---- styles ----
  // xf index: 0默认 1封面标题 2封面副题 3表头 4章节 5小节 6标签 7公式文字 8结果 9输入(黄) 10结论 11备注 12居中 13标题行 14结果整数
  var STYLES_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="4"><numFmt numFmtId="164" formatCode="0.00"/><numFmt numFmtId="165" formatCode="0.000"/>' +
    '<numFmt numFmtId="166" formatCode="0.0"/><numFmt numFmtId="167" formatCode="#,##0"/></numFmts>' +
    '<fonts count="9">' +
    '<font><sz val="11"/><name val="Microsoft YaHei"/></font>' +
    '<font><b/><sz val="22"/><color rgb="FF1C2733"/><name val="Microsoft YaHei"/></font>' +
    '<font><sz val="14"/><color rgb="FF5A6B7A"/><name val="Microsoft YaHei"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font>' +
    '<font><b/><sz val="14"/><color rgb="FF0B6E4F"/><name val="Microsoft YaHei"/></font>' +
    '<font><b/><sz val="12"/><color rgb="FF1C2733"/><name val="Microsoft YaHei"/></font>' +
    '<font><sz val="10"/><color rgb="FF5A6B7A"/><name val="Microsoft YaHei"/></font>' +
    '<font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Microsoft YaHei"/></font>' +
    '<font><b/><sz val="12"/><color rgb="FF1C2733"/><name val="Microsoft YaHei"/></font></fonts>' +
    '<fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF0B6E4F"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEAF3EE"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFD9EAD3"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF4CCCC"/></patternFill></fill></fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left style="thin"><color rgb="FFD8E2DC"/></left><right style="thin"><color rgb="FFD8E2DC"/></right>' +
    '<top style="thin"><color rgb="FFD8E2DC"/></top><bottom style="thin"><color rgb="FFD8E2DC"/></bottom><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="21">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="5" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="6" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>' +
    '<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>' +
    '<xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="7" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="8" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '</cellXfs>' +
    '<dxfs count="2">' +
    '<dxf><font><b/><color rgb="FF0B6E4F"/></font><fill><patternFill><bgColor rgb="FFD9EAD3"/></patternFill></fill></dxf>' +
    '<dxf><font><b/><color rgb="FFB3261E"/></font><fill><patternFill><bgColor rgb="FFF4CCCC"/></patternFill></fill></dxf></dxfs>' +
    '</styleSheet>';
  var S = { def: 0, coverTitle: 1, coverSub: 2, header: 3, chapter: 4, section: 5, label: 6, formula: 7,
    result: 8, input: 9, verdict: 10, note: 11, center: 12, title: 13, result3: 14, result1: 15, resultInt: 16,
    hyperlink: 17, coverLabel: 18, coverValue: 19, caption: 20 };

  function Sheet(name, widths) {
    this.name = name; this.widths = widths || [44, 54, 18, 13, 20, 16];
    this.rows = []; this.merges = []; this.images = []; this.rowHeights = {};
    this.breaks = []; this.validations = []; this.hyperlinks = []; this.freezeRow = 0; this.projectName = '';
  }
  Sheet.prototype.addRow = function (cells, height) {
    this.rows.push(cells || []);
    if (height) this.rowHeights[this.rows.length] = height;
    return this.rows.length; // 1-based
  };
  Sheet.prototype.blank = function (count) { for (var i = 0; i < (count || 1); i++) this.addRow([]); };
  Sheet.prototype.merged = function (text, style, height, cols) {
    var r = this.addRow([{ v: text, s: style == null ? S.label : style }], height);
    this.merges.push('A' + r + ':' + colName((cols || 6) - 1) + r);
    return r;
  };
  Sheet.prototype.ref = function (row, col) { return "'" + this.name + "'!" + colName(col || 2) + row; };
  Sheet.prototype.xml = function (drawingRid) {
    var self = this;
    var cols = '<cols>' + this.widths.map(function (w, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
    }).join('') + '</cols>';
    var rowsXml = this.rows.map(function (cells, ri) {
      var r = ri + 1;
      var cs = cells.map(function (cell, ci) {
        if (cell == null) return '';
        var ref = colName(ci) + r, style = cell.s == null ? 0 : cell.s;
        if (cell.f) return '<c r="' + ref + '" s="' + style + '"><f>' + esc(cell.f) + '</f></c>';
        if (cell.v == null || cell.v === '') return '<c r="' + ref + '" s="' + style + '"/>';
        if (typeof cell.v === 'number' && isFinite(cell.v))
          return '<c r="' + ref + '" s="' + style + '"><v>' + cell.v + '</v></c>';
        return '<c r="' + ref + '" s="' + style + '" t="inlineStr"><is><t xml:space="preserve">' + esc(cell.v) + '</t></is></c>';
      }).join('');
      var ht = self.rowHeights[r] ? ' ht="' + self.rowHeights[r] + '" customHeight="1"' : '';
      return '<row r="' + r + '"' + ht + '>' + cs + '</row>';
    }).join('');
    var merges = this.merges.length ? '<mergeCells count="' + this.merges.length + '">' +
      this.merges.map(function (m) { return '<mergeCell ref="' + m + '"/>'; }).join('') + '</mergeCells>' : '';
    var cf = '';
    if (this.name.indexOf('-') > 0) {
      var last = Math.max(this.rows.length, 2);
      cf = '<conditionalFormatting sqref="F2:F' + last + '">' +
        '<cfRule type="cellIs" operator="equal" priority="1" dxfId="0"><formula>"满足"</formula></cfRule>' +
        '<cfRule type="cellIs" operator="equal" priority="2" dxfId="1"><formula>"不满足"</formula></cfRule></conditionalFormatting>';
    }
    var dv = this.validations.length ? '<dataValidations count="' + this.validations.length + '">' +
      this.validations.map(function (v) {
        return '<dataValidation type="decimal" operator="greaterThan" allowBlank="1" showErrorMessage="1" ' +
          'errorTitle="参数有误" error="' + esc(v.msg) + '" sqref="' + v.sqref + '"><formula1>0</formula1></dataValidation>';
      }).join('') + '</dataValidations>' : '';
    var hl = this.hyperlinks.length ? '<hyperlinks>' + this.hyperlinks.map(function (h) {
      return '<hyperlink ref="' + h.ref + '" location="' + esc(h.location) + '" display="' + esc(h.display) + '"/>';
    }).join('') + '</hyperlinks>' : '';
    var breaks = this.breaks.length ? '<rowBreaks count="' + this.breaks.length + '" manualBreakCount="' +
      this.breaks.length + '">' + this.breaks.map(function (b) {
        return '<brk id="' + (b - 1) + '" man="1" max="16383"/>';
      }).join('') + '</rowBreaks>' : '';
    var pane = this.freezeRow ? '<pane ySplit="' + this.freezeRow + '" topLeftCell="A' + (this.freezeRow + 1) +
      '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A' + (this.freezeRow + 1) +
      '" sqref="A' + (this.freezeRow + 1) + '"/>' : '';
    var proj = this.projectName ? ' · ' + String(this.projectName).replace(/[<>&]/g, '') : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheetProperties><pageSetUpPr fitToPage="1"/></sheetProperties>' +
      '<sheetViews><sheetView workbookViewId="0" showGridLines="0">' + pane + '</sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="18"/>' + cols +
      '<sheetData>' + rowsXml + '</sheetData>' + merges + cf + dv + hl +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>' +
      '<pageSetup paperSize="9" orientation="' + ((this.name === '封面' || this.name === '目录') ? 'portrait' : 'landscape') + '" fitToWidth="1" fitToHeight="0"/>' +
      '<headerFooter><oddHeader><![CDATA[&L&"Microsoft YaHei"海工吊/船吊计算书' + proj + '&R&"Microsoft YaHei"&A]]></oddHeader>' +
      '<oddFooter><![CDATA[&C&"Microsoft YaHei"第 &P 页 / 共 &N 页]]></oddFooter></headerFooter>' +
      breaks +
      (drawingRid ? '<drawing r:id="' + drawingRid + '"/>' : '') +
      '</worksheet>';
  };

var PARAM_LABELS = {"project": "项目/船名（可空）", "model": "吊机型号（可空）", "docNo": "计算书编号（可空）", "docVersion": "版本", "type": "型式", "author": "编制", "checker": "校对", "approver": "审核", "swl": "SWL (t)", "radius": "对应幅度 R (m)", "rmin": "Rmin (m)", "rmax": "Rmax (m)", "hoistSpeed": "起升速度 V (m/min)", "liftHeight": "起升高度 Hmax (m)", "slewSpeed": "回转速度 (r/min)", "motorPower": "主电机总功率 (kW)", "rigging": "吊钩/索具重量 q (t)", "g": "g (m/s²)", "area": "海域", "hs": "Hs (m)", "alphaAbove": "αCZ 水上", "alphaBelow": "αCZ 水下", "alphaBelowMin": "αCZ 水下下限", "psi": "ΨCZ", "apiCv": "API Cv（选填，用户按持证版填）", "riggingAbove": "水上附加重量 q上 (t)", "riggingBelow": "水下附加重量 q下 (t，含绳重）", "falls": "倍率 mq", "sheaveEta": "单滑轮效率 η", "guideSheaves": "导向滑轮数 n", "ropeSafetyReq": "绳安全系数要求 η绳", "ropeBreaking": "钢丝绳破断拉力 (kN)", "ropeDia": "绳径 ds (mm)", "diaRatio": "直径比 e", "sheaveDia": "滑轮直径 (mm)", "drumDia": "卷筒直径 Dj (mm)", "drumLayers": "卷筒层数 ns", "groovePitch": "绳槽节距 Ds (mm)", "hoistEta": "起升总效率", "gearRatio": "减速机速比 i", "gearEta": "减速机效率", "motorCount": "起升马达数", "motorDp": "马达压差 Δp (bar)", "motorDispSel": "马达选型排量 (cm³/rev，0=按需求）", "cylName": "控制油缸", "cylThrust": "推力覆盖 T (kN，0=几何自动求）", "geoBaseX": "下铰点 B 坐标 x (m，铰点 O 为原点）", "geoBaseY": "下铰点 B 坐标 y (m)", "geoRodAlong": "上铰点 A 沿臂距 (m)", "geoRodPerp": "上铰点 A 垂直臂偏距 (m)", "geoBoomLen": "吊点沿臂距离 Lc (m)", "geoBoomWeight": "臂架自重 Gb (kN)", "geoBoomCg": "臂架重心沿臂距 (m)", "geoPhiH": "动载系数 φh", "geoPhiD": "作业系数 φd", "geoPhiDMode": "φd 作用范围", "geoAlphaMin": "仰角扫描 αmin (°)", "geoAlphaMax": "仰角扫描 αmax (°)", "geoSway": "货物偏摆角 (°)", "geoWindMoment": "风载力矩 (kN·m，选填）", "cylCount": "缸数", "cylDesignP": "设计压力 (bar)", "cylBore": "缸径 D (mm)", "cylRod": "杆径 d (mm)", "cylVext": "伸出速度 (mm/s)", "cylVret": "缩回速度 (mm/s)", "cylBuckleL": "屈曲计算长度 L (mm)", "cylMu": "长度系数 μ", "cylBuckleReq": "屈曲安全系数要求", "slewBoomWeight": "臂架自重 (kN)", "slewBoomCg": "臂架重心半径 (m)", "slewTowerWeight": "塔身自重 (kN)", "slewTowerCg": "塔身重心半径 (m)", "slewOtherWeight": "其他回转部自重 (kN)", "slewPhiH": "动载系数 φh", "slewHeel": "横倾 (°)", "slewTrim": "纵倾 (°)", "slewWindP": "风压 q (Pa)", "slewWindArea": "臂架迎风面积 (m²)", "slewWindCoeff": "风力系数 C", "slewWindArm": "迎风面积形心半径 (m)", "slewStartTime": "启动/制动时间 (s)", "slewRaceDia": "滚道直径 d0 (m)", "slewFrictionModel": "摩擦模型", "slewFriction": "摩擦系数 f/μ", "slewFs": "工况系数 fs", "slewBearingFaAllow": "支承许用轴向力 (kN，0=不校核）", "slewBearingMAllow": "支承许用倾覆力矩 (kN·m，0=不校核）", "slewBoltCount": "联接螺栓数量", "slewBoltPitch": "螺栓节圆直径 (mm)", "slewBoltProof": "螺栓保证载荷 (kN/只）", "slewBoltArea": "螺栓应力面积 (mm²)", "slewBoltYield": "螺栓屈服强度 (MPa)", "slewBoltReq": "螺栓安全系数要求", "slewDriveCount": "回转驱动数 nr", "slewReducerRatio": "减速机速比 i1", "slewReducerRated": "减速机额定扭矩 (N·m)", "slewRingTeeth": "齿圈齿数 Z2", "slewPinionTeeth": "小齿轮齿数 Z1", "slewModule": "齿轮模数 m (mm)", "slewGearForceMax": "许用齿轮圆周力 (kN，0=不校核）", "slewBrakeTorque": "制动器扭矩 Tz (N·m/台）", "slewMotorDp": "回转马达压差 Δp (bar)", "slewMotorDispSel": "回转马达选型排量 (cm³/rev，0=按需求）", "pumpSimFactor": "同时工作系数 k同", "pumpFlowFactor": "流量同时系数 k流", "pumpCount": "泵数量", "pumpDisp": "单泵排量 (cm³/r)", "pumpSpeed": "泵转速 (r/min)", "pumpEtaV": "泵容积效率", "pumpSysP": "系统设定压力 (bar)", "pumpRatedP": "泵额定压力 (bar)", "optPersonnel": "", "optSubsea": "", "optCT": "", "ctLoad": "恒张力载荷 (t，0=用水下上限）", "ctSpeed": "补偿速度 (m/s)", "ctEta": "恒张力效率", "matGrade": "材料牌号（选填）", "matYield": "屈服强度 σs (MPa)", "matTensile": "抗拉强度 σb (MPa)", "matBeta": "屈强比修正 β", "matN": "安全系数 n", "matCompFactor": "复合应力许用倍数", "matE": "弹性模量 E (MPa)", "strPhiH": "结构动载系数 φh", "strPhiD": "结构作业系数 φd", "strK1": "质量载荷系数 k1", "strTestFactor": "试验超载系数（工况Ⅳ）", "strWindFactor": "工作风压系数（q=k·q0）", "strLoadWindCoeff": "货物风载系数 (N/kN)", "strBuckleN": "屈曲安全系数 n屈曲", "towerSecType": "截面型式", "towerB": "塔身截面宽 b (mm)", "towerH": "塔身截面高 h (mm)", "towerTt": "塔身上翼缘厚 (mm)", "towerTb": "塔身下翼缘厚 (mm)", "towerTs": "塔身腹板厚（单侧）(mm)", "towerD": "塔身圆管外径 D (mm)", "towerT": "塔身圆管壁厚 t (mm)", "towerLen": "构件计算长度 L (mm)", "towerMu": "长度系数 μ", "towerAxial": "轴力覆盖 N (kN，压正，0=自动）", "towerMoment": "弯矩覆盖 M (kN·m，0=自动）", "towerShear": "剪力覆盖 V (kN，0=自动）", "towerPlateT": "受压板厚 t (mm)", "towerPlateB": "受压板宽 b (mm)", "towerPlatePhi": "应力分布系数 φ", "frontSecType": "截面型式", "frontB": "截面宽 b (mm)", "frontH": "截面高 h (mm)", "frontTt": "上翼缘厚 (mm)", "frontTb": "下翼缘厚 (mm)", "frontTs": "腹板厚（单侧）(mm)", "frontD": "圆管外径 D (mm)", "frontT": "圆管壁厚 t (mm)", "frontLen": "构件计算长度 L (mm)", "frontMu": "长度系数 μ", "frontAxial": "轴力覆盖 N (kN，压正，0=自动）", "frontMoment": "弯矩覆盖 M (kN·m，0=自动）", "frontShear": "剪力覆盖 V (kN，0=自动）", "frontQi": "隔离体自重 Qi (kN)", "frontLi": "隔离体重心至截面 Li (m)", "frontQ": "吊点载荷 Q (kN)", "frontLq": "吊点至截面 Lq (m)", "frontS": "起升绳拉力 S (kN)", "mainSecType": "截面型式", "mainB": "主臂架截面宽 b (mm)", "mainH": "主臂架截面高 h (mm)", "mainTt": "主臂架上翼缘厚 (mm)", "mainTb": "主臂架下翼缘厚 (mm)", "mainTs": "主臂架腹板厚（单侧）(mm)", "mainD": "主臂架圆管外径 D (mm)", "mainT": "主臂架圆管壁厚 t (mm)", "mainLen": "构件计算长度 L (mm)", "mainMu": "长度系数 μ", "mainAxial": "轴力覆盖 N (kN，压正，0=自动）", "mainMoment": "弯矩覆盖 M (kN·m，0=自动）", "mainShear": "剪力覆盖 V (kN，0=自动）", "mainQi": "隔离体自重 Qi (kN，含前臂架）", "mainLi": "隔离体重心至截面 Li (m)", "mainQ": "吊点载荷 Q (kN)", "mainLq": "吊点至截面 Lq (m)", "mainS": "起升绳拉力 S (kN)", "baseSecType": "截面型式", "baseB": "截面宽 b (mm)", "baseH": "截面高 h (mm)", "baseTt": "上翼缘厚 (mm)", "baseTb": "下翼缘厚 (mm)", "baseTs": "腹板厚（单侧）(mm)", "baseD": "基柱圆管外径 D (mm)", "baseT": "基柱圆管壁厚 t (mm)", "baseLen": "构件计算长度 L (mm)", "baseMu": "长度系数 μ", "baseAxial": "轴力覆盖 N (kN，压正，0=自动）", "baseMoment": "弯矩覆盖 M (kN·m，0=自动）", "baseShear": "剪力覆盖 V (kN，0=自动）", "shaftYield": "轴材料屈服 σs (MPa)", "shaftN": "轴安全系数 n", "plateAllow": "支撑板许用挤压 [σj] (MPa)", "pinSupD": "臂架支撑轴径 (mm)", "pinSupR": "支撑轴支反力 Nmax (kN)", "pinSupM": "支撑轴最大弯矩 (kN·m)", "pinSupPlateB": "支撑座侧板厚 B (mm)", "pinSupPlateN": "支撑座侧板数", "pinSheaveD": "滑轮轴径 (mm)", "pinSheaveF": "滑轮轴载荷 F (kN，0=2×Smax）", "pinSheaveSpan": "滑轮轴支承跨距 (mm)", "pinSheavePlateB": "滑轮支撑板厚 B (mm)", "bearingLoad": "臂架轴承载荷 (kN，0=支撑轴反力）", "bearingRatedStatic": "轴承额定静载荷 C0 (kN)", "bearingRatedDyn": "轴承额定动载荷 C (kN)", "bearingReq": "轴承静载安全系数要求", "cylPinD": "变幅油缸轴径 (mm)", "cylPinSpan": "油缸轴支承跨距 (mm)", "cylPinPlateB": "油缸支撑座侧板厚 B (mm)", "chartCases": "载荷表（每行 半径m,SWL t）", "chartHook": "吊钩/索具重量 (t)", "chartRopeDensity": "钢丝绳线密度 (kg/m)", "chartPaidAbove": "水上放绳长度 (m)", "chartPaidBelow": "水下总放绳长度 (m，含臂端至水面）", "persGross": "载人实际总重 (t，含吊篮/人员）", "persRopeActual": "载人绳实际安全系数", "persSlingRated": "载人吊具额定 (kN)", "persBasketRated": "吊篮额定 (kN)", "persHsLimit": "载人 Hs 上限 (m)", "persWindLimit": "载人风速上限 (m/s)", "persWindActual": "当前风速 (m/s)", "persCTLocked": "", "optAHC": "", "persAHCLocked": "", "optStowed": "", "stowWindSpeed": "搁置风速 (m/s)", "stowWindCoeff": "风力系数 C1", "stowTilt": "倾斜角 θ (°)", "stowAccelV": "垂向加速度 (g)", "stowAccelH": "水平加速度 (g)", "stowBoomMass": "臂架质量 (kg)", "stowBoomH": "臂架重心高 (m)", "stowBoomArea": "臂架迎风面积 (m²)", "stowTowerMass": "塔身质量 (kg)", "stowTowerH": "塔身重心高 (m)", "stowTowerArea": "塔身迎风面积 (m²)", "stowOtherMass": "机房/其他质量 (kg)", "stowOtherH": "机房重心高 (m)", "stowOtherArea": "机房迎风面积 (m²)", "stowArea": "校核截面 A (mm²，0=基柱截面）", "stowModulus": "校核截面 W (mm³，0=基柱截面）", "stowSupportDist": "搁置支座距铰点 (m)", "stowBoomCgDist": "臂架重心距铰点 (m)", "stowLoadFactor": "搁置载荷系数 k", "stowPinD": "搁置销径 (mm)", "stowPinSpan": "搁置销支承跨距 (mm)", "stowPlateB": "支座侧板厚 (mm)", "stowPlateN": "支座侧板数"};

  var BASIC_KEYS = ['project', 'model', 'docNo', 'docVersion', 'type', 'author', 'checker', 'approver',
    'swl', 'radius', 'rmin', 'rmax', 'hoistSpeed', 'liftHeight', 'slewSpeed', 'motorPower', 'area', 'hs',
    'chartCases', 'optPersonnel', 'optSubsea', 'optCT'];
  var COMMON_KEYS = ['rigging', 'falls', 'ropeBreaking', 'ropeDia', 'cylCount', 'cylDesignP', 'cylBore',
    'cylRod', 'slewRaceDia', 'slewBearingFaAllow', 'slewBearingMAllow', 'matGrade', 'matYield',
    'towerB', 'towerH', 'towerTt', 'towerTb', 'towerTs', 'mainB', 'mainH', 'mainTt', 'mainTb', 'mainTs',
    'baseD', 'baseT'];
  var PARAM_SECTIONS = { project: '基本参数 · 项目信息', swl: '基本参数 · 基本技术数据', area: '作业条件与 DAF 口径',
    falls: '高级参数 · 起升机构与液压', cylName: '高级参数 · 油缸几何与校核', slewBoomWeight: '高级参数 · 回转机构',
    pumpSimFactor: '高级参数 · 电机和液压泵', optPersonnel: '基本参数 · 专项开关', matGrade: '高级参数 · 结构材料与载荷组合',
    towerSecType: '高级参数 · 塔身', frontSecType: '高级参数 · 前臂架', mainSecType: '高级参数 · 主臂架',
    baseSecType: '高级参数 · 基柱', shaftYield: '高级参数 · 主要零件与轴承', chartCases: '基本参数 · 多工况载荷表',
    optStowed: '高级参数 · 搁置状态' };

  function build(p, r, opts) {
    opts = opts || {};
    var images = opts.images || {}; // key -> Uint8Array PNG
    var today = opts.date || new Date().toISOString().slice(0, 10);
    var sheets = [];
    var cover = new Sheet('封面', [6, 26, 26, 26]);
    var toc = new Sheet('目录', [8, 54, 20]);
    var param = new Sheet('参数表', [48, 24, 36]);
    var ch1 = new Sheet('1-总体与机构', [32, 38, 14, 9, 15, 12]);
    var ch2 = new Sheet('2-结构强度', [32, 38, 14, 9, 15, 12]);
    var ch3 = new Sheet('3-搁置状态', [32, 38, 14, 9, 15, 12]);
    var ch4 = new Sheet('4-附录', [32, 38, 14, 9, 15, 12]);
    sheets.push(cover, toc, param, ch1, ch2, ch3, ch4);
    var formulaCount = 0, imageCount = 0;
    var R = {}; // 结果引用登记

    // ---------- 参数表 ----------
    param.merged('参数表（黄色单元格可改，各章公式自动联动重算）', S.chapter, 26, 3);
    param.addRow([{ v: '参数', s: S.header }, { v: '数值（可改）', s: S.header }, { v: '说明', s: S.header }], 22);
    var paramRow = {};
    function addParam(key, label, value, note) {
      var v = value;
      if (typeof v === 'boolean') { v = v ? 1 : 0; note = (note || '') + '（1=是，0=否）'; }
      var row = param.addRow([{ v: label, s: S.label },
        { v: (v == null ? '' : v), s: S.input },
        { v: note || '', s: S.note }]);
      paramRow[key] = row;
      return row;
    }
    var orderedKeys = BASIC_KEYS.concat(COMMON_KEYS).concat(
      Object.keys(PARAM_LABELS).filter(function (k) {
        return BASIC_KEYS.indexOf(k) < 0 && COMMON_KEYS.indexOf(k) < 0;
      }));
    var lastGroup = '', advGroup = '高级参数（模板默认值，可改）';
    orderedKeys.forEach(function (key) {
      if (PARAM_SECTIONS[key] && BASIC_KEYS.indexOf(key) < 0 && COMMON_KEYS.indexOf(key) < 0)
        advGroup = PARAM_SECTIONS[key];
      var group = BASIC_KEYS.indexOf(key) >= 0 ? '基本参数（网页首页填写）'
        : COMMON_KEYS.indexOf(key) >= 0 ? '常用参数（建议按图纸/厂家数据核对，模板默认值）'
        : advGroup;
      if (group !== lastGroup) { param.merged(group, S.section, 22, 3); lastGroup = group; }
      addParam(key, PARAM_LABELS[key], p[key],
        BASIC_KEYS.indexOf(key) >= 0 ? '基本参数'
        : COMMON_KEYS.indexOf(key) >= 0 ? '常用参数：与真实吊机不符时结论失真，请核对'
        : '高级参数（模板默认值，可改）');
    });
    ['swl', 'radius', 'rmin', 'rmax', 'liftHeight', 'hoistSpeed', 'slewSpeed', 'motorPower',
     'ropeBreaking', 'ropeDia', 'cylBore', 'cylRod', 'slewRaceDia', 'matYield'].forEach(function (key) {
      if (paramRow[key]) param.validations.push({ sqref: 'B' + paramRow[key],
        msg: (PARAM_LABELS[key] || key) + ' 必须为正数' });
    });
    param.freezeRow = 2;
    // 多工况逐行参数（活公式引用）
    var chartRows = (r.phase3 && r.phase3.chart && r.phase3.chart.rows) || [];
    param.merged('多工况载荷表（逐行，改这里附录表联动）', S.section, 22, 3);
    chartRows.forEach(function (x, i) {
      addParam('chartCase' + i + 'Radius', '工况' + (i + 1) + ' 半径 (m)', x.radius_m, '基本参数');
      addParam('chartCase' + i + 'Swl', '工况' + (i + 1) + ' SWL (t)', x.swl_t, '基本参数');
    });
    function P(key) {
      if (!paramRow[key]) addParam(key, PARAM_LABELS[key] || key, p[key], '高级参数（模板默认值，可改）');
      return "'参数表'!$B$" + paramRow[key];
    }
    function Pref(key) { return "'参数表'!B" + paramRow[key]; }

    // ---------- 章节通用 ----------
    function chapterTitle(sheet, title, intro) {
      sheet.freezeRow = 3;
      sheet.merged(title, S.chapter, 30);
      if (intro) sheet.merged(intro, S.note, Math.max(30, Math.ceil(intro.length / 62) * 18));
      sheet.addRow(['项目', '公式', '结果', '单位', '许用 / 要求', '结论'].map(function (t) { return { v: t, s: S.header }; }), 22);
    }
    function section(sheet, text, breakBefore) {
      if (breakBefore && sheet.rows.length > 4) sheet.breaks.push(sheet.rows.length + 1);
      sheet.merged(text, S.section, 24);
    }
    function note(sheet, text) { sheet.merged(text, S.note, Math.max(26, Math.ceil(text.length / 62) * 17)); }
    // calc: formula 为 Excel 公式（不带 =）；无 formula 时 value 为生成值
    function fmtStyle(unit) {
      if (['mm²', 'mm³', 'mm⁴', 'Pa'].indexOf(unit) >= 0) return S.resultInt;
      if (['MPa', 'kN', 'kN·m', 'kW', 'bar', 'L/min', 'N·m', 'mm', 'r/min', 'cm³/rev', 'cm³/r'].indexOf(unit) >= 0) return S.result1;
      if (unit === '—') return S.result3;
      return S.result;
    }
    function calc(sheet, key, name, formulaText, formula, value, unit, allow, verdictFn) {
      var row = sheet.rows.length + 1;
      var ref = sheet.ref(row, 2);
      var allowCell = { v: '', s: S.center };
      if (allow != null) {
        if (typeof allow === 'object' && allow.f) { allowCell = { f: allow.f, s: fmtStyle(unit) }; formulaCount++; }
        else if (typeof allow === 'object') allowCell = { v: allow.v, s: typeof allow.v === 'number' ? fmtStyle(unit) : S.center };
        else allowCell = { v: allow, s: typeof allow === 'number' ? fmtStyle(unit) : S.center };
      }
      var allowRef = sheet.ref(row, 4);
      var verdictCell = { v: '', s: S.verdict };
      if (verdictFn) {
        var vf = typeof verdictFn === 'function' ? verdictFn(ref, allowRef) : verdictFn;
        if (vf && vf.charAt(0) === '=') { verdictCell = { f: vf.slice(1), s: S.verdict }; formulaCount++; }
        else verdictCell = { v: vf || '', s: S.verdict };
      }
      var resultCell;
      if (formula) { resultCell = { f: formula, s: fmtStyle(unit) }; formulaCount++; }
      else resultCell = { v: (value == null ? '' : value), s: typeof value === 'number' ? fmtStyle(unit) : S.center };
      sheet.addRow([{ v: name, s: S.label }, { v: formulaText, s: S.formula }, resultCell,
        { v: unit || '', s: S.center }, allowCell, verdictCell]);
      if (key) R[key] = ref;
      return ref;
    }
    function le(ref, allowRef) { return '=IF(' + ref + '<=' + allowRef + ',"满足","不满足")'; }
    function ge(ref, allowRef) { return '=IF(' + ref + '>=' + allowRef + ',"满足","不满足")'; }
    function addImage(sheet, key, figNo, title, w, h) {
      var png = images[key];
      if (png && png.length) {
        if (sheet.rows.length > 4) sheet.breaks.push(sheet.rows.length + 1);
        var anchorRow = sheet.rows.length + 1;
        sheet.images.push({ png: png, anchorRow: anchorRow, anchorCol: 0, width: w || 840, height: h || 475 });
        imageCount++;
        sheet.blank(Math.ceil((h || 497) * 0.75 / 18) + 3);
        sheet.merged(figNo + '  ' + title + '（程序按参数绘制，非公司图纸；改参数后图需回网页重新生成）', S.caption, 22);
      } else {
        note(sheet, '（' + figNo + ' ' + title + ' PNG 未能嵌入：请在网页预览查看，或重新生成。）');
      }
    }

    // ---------- 封面 / 目录 ----------
    sheets.forEach(function (s) { s.projectName = p.project || ''; });
    cover.blank(3);
    cover.merged('海工吊 / 船吊', S.coverSub, 26, 4);
    cover.merged('起重机计算书', S.coverTitle, 48, 4);
    cover.merged('BV NR526 与 API Spec 2C 双口径核算', S.coverSub, 28, 4);
    cover.blank(2);
    function coverRow(label, formula, value) {
      var cells = [{ v: '', s: S.def }, { v: label, s: S.coverLabel }];
      if (formula) { cells.push({ f: formula, s: S.coverValue }); formulaCount++; }
      else cells.push({ v: value == null ? '' : value, s: S.coverValue });
      var row = cover.addRow(cells, 26);
      cover.merges.push('C' + row + ':D' + row);
      return row;
    }
    coverRow('项目 / 船名', 'IF(' + Pref('project') + '="","（未填）",' + Pref('project') + ')');
    coverRow('吊机型号', 'IF(' + Pref('model') + '="","（未填）",' + Pref('model') + ')');
    coverRow('计算书编号', 'IF(' + Pref('docNo') + '="","（未填）",' + Pref('docNo') + ')');
    coverRow('版本', 'IF(' + Pref('docVersion') + '="","A",' + Pref('docVersion') + ')');
    coverRow('型式', Pref('type'));
    coverRow('额定起重量 SWL', Pref('swl') + '&" t @ "&' + Pref('radius') + '&" m"');
    coverRow('作业海域 / Hs', 'IF(' + Pref('area') + '="harbour","港区/遮蔽","近海")&" / Hs="&' + Pref('hs') + '&" m"');
    cover.blank(1);
    coverRow('编制', 'IF(' + Pref('author') + '="","",' + Pref('author') + ')');
    coverRow('校对', 'IF(' + Pref('checker') + '="","",' + Pref('checker') + ')');
    coverRow('审核', 'IF(' + Pref('approver') + '="","",' + Pref('approver') + ')');
    coverRow('日期', null, today);
    cover.blank(2);
    cover.merged('校核结论汇总（活公式，随参数表联动）', S.section, 24, 4);
    var verdictSheets = ['1-总体与机构', '2-结构强度', '3-搁置状态', '4-附录'];
    coverRow('满足项数', verdictSheets.map(function (s) {
      return 'COUNTIF(\'' + s + '\'!F:F,"满足")'; }).join('+'));
    coverRow('不满足项数', verdictSheets.map(function (s) {
      return 'COUNTIF(\'' + s + '\'!F:F,"不满足")'; }).join('+'));
    cover.blank(2);
    cover.merged('使用方法：改「参数表」黄色单元格，各章结果与结论按 Excel 公式自动重算；基本参数在参数表前部，常用参数建议按图纸核对，高级参数为模板默认值。', S.note, 40, 4);
    cover.merged('免责声明：本计算书为初步核算辅助，不替代有限元分析、图纸、持证工程师校核与船级社送审。规范只引条款号，送审以持证规范原文与厂家计算书为准。', S.note, 40, 4);
    cover.merged('由 crane-calc-book 生成（参数只在本机浏览器计算，不上传）。', S.note, 24, 4);

    toc.merged('目录（点击跳转工作表）', S.chapter, 30, 3);
    toc.addRow([{ v: '章', s: S.header }, { v: '内容', s: S.header }, { v: '工作表', s: S.header }], 22);
    [['', '封面', '封面'], ['', '目录', '目录'], ['', '参数表（黄色可改，公式联动）', '参数表'],
     ['1', '总体与机构', '1-总体与机构'],
     ['', '　1.1 概述 / 1.2 作业条件与 DAF / 1.3 基本技术数据', '1-总体与机构'],
     ['', '　1.4 起升机构（图1-1）', '1-总体与机构'],
     ['', '　1.5 折臂·伸缩机构 / 1.6 变幅机构（图1-2、图1-3）', '1-总体与机构'],
     ['', '　1.7 回转机构（图1-4） / 1.8 电机和液压泵', '1-总体与机构'],
     ['2', '结构与零件强度', '2-结构强度'],
     ['', '　2.1 材料 / 2.2 载荷组合 / 2.3 几何 / 2.4 幅度仰角变幅力（图2-1）', '2-结构强度'],
     ['', '　2.5 塔身 / 2.6 前臂架 / 2.7 主臂架 / 2.8 基柱', '2-结构强度'],
     ['', '　2.9 主要零件 / 2.10 臂架轴承 / 2.11 变幅油缸轴', '2-结构强度'],
     ['3', '搁置状态（工况Ⅲ，工况A/B，图3-1）', '3-搁置状态'],
     ['4', '附录（多工况载荷表 / 载人深化 / 规范出处表 / 厂家确认清单）', '4-附录']
    ].forEach(function (x) {
      var row = toc.addRow([{ v: x[0], s: S.center }, { v: x[1], s: S.label },
        { v: x[2], s: S.hyperlink }], 24);
      toc.hyperlinks.push({ ref: 'C' + row, location: "'" + x[2] + "'!A1", display: x[2] });
    });
    toc.blank(1);
    toc.merged('说明：各章结果单元格为 Excel 活公式（引用参数表）；标注「生成值」者为角度扫描等复杂项，改相关参数后须回网页重新生成。结论由 IF 公式判定，满足为绿、不满足为红。打印：A4，各章表头行重复，页眉为项目名、页脚为页码。', S.note, 52, 3);

    // ---------- 第 1 章 ----------
    chapterTitle(ch1, '1  总体与机构',
      '1.1 概述：折臂/伸缩臂海工吊机构与液压核算。1.2 作业条件与 DAF 口径见 1.2 节；1.3 基本技术数据见参数表。');
    section(ch1, '1.2  作业条件与 DAF 核算（BV 双口径 + API Cv 并行比较）');
    note(ch1, '海域/Hs/αCZ/ΨCZ 见参数表。BV：水上 αCZ Ch.3 Sec.1 [2.3.2]、水下 αCZ Ch.3 Sec.2、ΨCZ Ch.2 Sec.2。API Cv 为总倍数，不与 ΨCZ 叠加。');
    calc(ch1, 'K', '折减系数 K', 'K = α上/α下 = ' + p.alphaAbove + '/' + p.alphaBelow, P('alphaAbove') + '/' + P('alphaBelow'), null, '—');
    calc(ch1, 'totalAbove', '水上总倍数', 'α上 × ΨCZ', P('alphaAbove') + '*' + P('psi'), null, '—');
    calc(ch1, 'totalBelow', '水下总倍数', 'α下 × ΨCZ', P('alphaBelow') + '*' + P('psi'), null, '—');
    calc(ch1, 'hookAbove', '水上等效设计钩载', '(SWL+q上) × α上 × ΨCZ',
      '(' + P('swl') + '+' + P('riggingAbove') + ')*' + R.totalAbove, null, 't');
    calc(ch1, 'subseaLimit', '水下 SWL 上限（推导）', 'K×(SWL+q上) − q下',
      R.K + '*(' + P('swl') + '+' + P('riggingAbove') + ')-' + P('riggingBelow'), null, 't');
    calc(ch1, 'hookBelow', '水下限值等效钩载（一致性）', '(水下上限+q下) × α下 × ΨCZ',
      '(' + R.subseaLimit + '+' + P('riggingBelow') + ')*' + R.totalBelow, null, 't', { f: R.hookAbove },
      function (ref, a) { return '=IF(ABS(' + ref + '-' + a + ')<0.01,"满足","不满足")'; });
    calc(ch1, 'alphaCheck', 'αCZ 水下', 'α下 ≥ 下限', P('alphaBelow'), null, '—',
      { f: P('alphaBelowMin') }, ge);
    calc(ch1, 'apiHook', 'API Cv 等效钩载（选填）', '(SWL+q上) × Cv（不乘 ΨCZ）',
      'IF(' + P('apiCv') + '="","未填",(' + P('swl') + '+' + P('riggingAbove') + ')*' + P('apiCv') + ')', null, 't');
    calc(ch1, 'persLimit', '载人 SWL 上限', '50% × 货物 SWL', '0.5*' + P('swl'), null, 't');
    calc(ch1, 'persRopeMin', '载人绳安全系数下限', 'MAX(2η绳, 8)', 'MAX(2*' + P('ropeSafetyReq') + ',8)', null, '—');
    section(ch1, '恒张力功率初筛（主动式，BV Ch.3 Sec.1 [3.5]）');
    calc(ch1, 'ctLoadUsed', '初筛载荷', '填入值，0 时取水下 SWL 上限',
      'IF(' + P('ctLoad') + '>0,' + P('ctLoad') + ',' + R.subseaLimit + ')', null, 't');
    calc(ch1, 'ctPower', '补偿功率需求', 'P = m·g·v / η',
      R.ctLoadUsed + '*' + P('g') + '*' + P('ctSpeed') + '/' + P('ctEta'), null, 'kW',
      { f: P('motorPower') }, le);
    calc(ch1, 'ctVmax', '可用功率下 vmax', 'vmax = P电机·η / (m·g)',
      P('motorPower') + '*' + P('ctEta') + '/(' + R.ctLoadUsed + '*' + P('g') + ')', null, 'm/s');

    section(ch1, '1.4  起升机构（见图1-1）', true);
    calc(ch1, 'Q0', '总起升载荷 Q0', 'Q0 = (SWL+q)·g = (' + p.swl + '+' + p.rigging + ')×' + p.g, '(' + P('swl') + '+' + P('rigging') + ')*' + P('g'), null, 'kN');
    calc(ch1, 'Smax', '钢丝绳最大拉力 Smax', 'Smax = Q0 / (mq·η^n)',
      R.Q0 + '/(' + P('falls') + '*' + P('sheaveEta') + '^' + P('guideSheaves') + ')', null, 'kN');
    calc(ch1, 'ropeReq', '绳破断拉力需求', 'Smax × η绳要求', R.Smax + '*' + P('ropeSafetyReq'), null, 'kN');
    calc(ch1, 'ropeSafety', '绳安全系数（实际）', '破断拉力 / Smax', P('ropeBreaking') + '/' + R.Smax, null, '—',
      { f: P('ropeSafetyReq') }, ge);
    calc(ch1, 'Dmin', '滑轮/卷筒最小直径', 'Dmin = e·ds', P('diaRatio') + '*' + P('ropeDia'), null, 'mm');
    calc(ch1, 'sheaveDiaChk', '滑轮直径', '选型直径 ≥ Dmin', P('sheaveDia'), null, 'mm', { f: R.Dmin }, ge);
    calc(ch1, 'drumDiaChk', '卷筒直径', '选型直径 ≥ Dmin', P('drumDia'), null, 'mm', { f: R.Dmin }, ge);
    calc(ch1, 'drumPitch', '卷筒最外层绳中心径', 'Dj + (2ns−1)·ds',
      P('drumDia') + '+(2*' + P('drumLayers') + '-1)*' + P('ropeDia'), null, 'mm');
    calc(ch1, 'grooveLen', '卷筒绳槽长度 Lt', '[H·mq/(π(Dj·ns+(2ns−1)ds))+3]·Ds',
      '(' + P('liftHeight') + '*1000*' + P('falls') + '/(PI()*(' + P('drumDia') + '*' + P('drumLayers') +
      '+(2*' + P('drumLayers') + '-1)*' + P('ropeDia') + '))+3)*' + P('groovePitch'), null, 'mm');
    calc(ch1, 'drumTorque', '卷筒扭矩 M', 'Smax × Dpitch / 2', R.Smax + '*1000*' + R.drumPitch + '/1000/2', null, 'N·m');
    calc(ch1, 'drumSpeed', '卷筒转速', 'mq·V / (π·Dpitch)', P('falls') + '*' + P('hoistSpeed') + '/(PI()*' + R.drumPitch + '/1000)', null, 'r/min');
    calc(ch1, 'hoistPower', '起升功率 Nh', 'Q0·V / (60·η总)', R.Q0 + '*' + P('hoistSpeed') + '/60/' + P('hoistEta'), null, 'kW');
    calc(ch1, 'motorTorque', '马达扭矩 Mr（单台）', 'M / (i·η齿·马达数)',
      R.drumTorque + '/(' + P('gearRatio') + '*' + P('gearEta') + '*' + P('motorCount') + ')', null, 'N·m');
    calc(ch1, 'motorSpeed', '马达转速 nm', 'i × 卷筒转速', P('gearRatio') + '*' + R.drumSpeed, null, 'r/min');
    calc(ch1, 'motorDisp', '马达需求排量 qm', '2π·Mr / (Δp·ηmv)，ηmv=0.96',
      '2*PI()*' + R.motorTorque + '/((' + P('motorDp') + '/10)*0.96)', null, 'cm³/rev');
    calc(ch1, 'motorFlow', '马达总流量', '马达数·nm·qm选 / (1000·ηv)，ηv=0.96',
      P('motorCount') + '*' + R.motorSpeed + '*IF(' + P('motorDispSel') + '>0,' + P('motorDispSel') + ',' + R.motorDisp + ')/1000/0.96', null, 'L/min');

    addImage(ch1, 'hoist', '图1-1', '起升机构简图', 880, 497);
    section(ch1, '1.5  折臂·伸缩机构 / 1.6  变幅机构（控制油缸几何推力与校核，见图1-2、图1-3）', true);
    note(ch1, '式中：T 油缸推力，ΣM 对臂架铰点 O 的总力矩，h(α) 油缸力臂。仰角扫描 Tmax 与控制仰角为生成值；T(α) 行用活公式在控制仰角复算校验，改几何/SWL 后若校验不满足，须回网页重新生成。其余油缸校核为活公式。');
    calc(ch1, 'geoTmax', '几何推力 Tmax（生成值）', '仰角 ' + p.geoAlphaMin + '°–' + p.geoAlphaMax + '° 扫描取最大值（生成值）',
      null, r.geo ? r.geo.thrustMax_kN : null, 'kN');
    // T(α) 在控制仰角处全公式复算校验：改几何参数后本行联动，与生成值不一致即提示回网页重新生成
    var alphaCtrl = r.geo ? r.geo.alphaAtMax_deg : 0;
    calc(ch1, 'geoAlphaCtrl', '控制仰角 α（生成值）', '扫描最大值对应仰角', null, alphaCtrl, '°');
    var radF = '(' + R.geoAlphaCtrl + '*PI()/180)';
    calc(ch1, 'geoAx', '上铰点 A 坐标 x', 'xA = a·cosα − b·sinα（a 沿臂距，b 垂直偏距）',
      P('geoRodAlong') + '*COS' + radF + '-' + P('geoRodPerp') + '*SIN' + radF, null, 'm');
    calc(ch1, 'geoAy', '上铰点 A 坐标 y', 'yA = a·sinα + b·cosα',
      P('geoRodAlong') + '*SIN' + radF + '+' + P('geoRodPerp') + '*COS' + radF, null, 'm');
    calc(ch1, 'geoCylLen', '油缸安装距 |B−A|', 'sqrt((xB−xA)²+(yB−yA)²)',
      'SQRT((' + P('geoBaseX') + '-' + R.geoAx + ')^2+(' + P('geoBaseY') + '-' + R.geoAy + ')^2)', null, 'm');
    calc(ch1, 'geoArm', '油缸力臂 h(α)', 'h = |xA·(yB−yA) − yA·(xB−xA)| / |B−A|',
      'ABS(' + R.geoAx + '*(' + P('geoBaseY') + '-' + R.geoAy + ')-' + R.geoAy + '*(' + P('geoBaseX') + '-' + R.geoAx + '))/' + R.geoCylLen, null, 'm');
    calc(ch1, 'geoMLoad', '载荷力矩 M载', 'φh·Q·Lc·cosα，Q=(SWL+q)g',
      P('geoPhiH') + '*(' + P('swl') + '+' + P('rigging') + ')*' + P('g') + '*' + P('geoBoomLen') + '*COS' + radF, null, 'kN·m');
    calc(ch1, 'geoMBoom', '臂架自重力矩 M臂', 'Gb·lg·cosα',
      P('geoBoomWeight') + '*' + P('geoBoomCg') + '*COS' + radF, null, 'kN·m');
    calc(ch1, 'geoMSway', '偏摆力矩 M偏', 'Q·tan(偏摆角)·Lc·sinα',
      '(' + P('swl') + '+' + P('rigging') + ')*' + P('g') + '*TAN(' + P('geoSway') + '*PI()/180)*' + P('geoBoomLen') + '*SIN' + radF, null, 'kN·m');
    var mSumF = p.geoPhiDMode === 'load'
      ? P('geoPhiD') + '*' + R.geoMLoad + '+' + R.geoMBoom + '+' + P('geoWindMoment') + '+' + R.geoMSway
      : P('geoPhiD') + '*(' + R.geoMLoad + '+' + R.geoMBoom + '+' + P('geoWindMoment') + '+' + R.geoMSway + ')';
    calc(ch1, 'geoMSum', '总力矩 ΣM(α)', p.geoPhiDMode === 'load' ? 'φd·M载+M臂+M风+M偏' : 'φd·(M载+M臂+M风+M偏)',
      mSumF, null, 'kN·m');
    calc(ch1, 'geoTAlpha', 'T(α) 公式复算', 'T(α) = ΣM(α)/h(α)（活公式）',
      R.geoMSum + '/' + R.geoArm, null, 'kN', { f: R.geoTmax },
      function (ref, a) { return '=IF(ABS(' + ref + '-' + a + ')<1,"满足","不满足（几何已改，回网页重新生成）")'; });
    calc(ch1, 'thrustUsed', '油缸校核采用推力 T', '覆盖值>0 时用覆盖值，否则用几何 Tmax',
      'IF(' + P('cylThrust') + '>0,' + P('cylThrust') + ',' + R.geoTmax + ')', null, 'kN');
    calc(ch1, 'cylReqBore', '需求缸径', 'sqrt(4(T/缸数)/(π·p设计))',
      'SQRT(4*(' + R.thrustUsed + '*1000/' + P('cylCount') + ')/(PI()*' + P('cylDesignP') + '*100000))*1000', null, 'mm');
    calc(ch1, 'cylPressure', '工作压力', '(T/缸数) / (π·D²/4)',
      '(' + R.thrustUsed + '*1000/' + P('cylCount') + ')/(PI()*(' + P('cylBore') + '/1000)^2/4)/100000', null, 'bar',
      { f: P('cylDesignP') }, le);
    calc(ch1, 'cylFlowExt', '伸出流量（合计）', '缸数·A无杆·v / ηv，ηv=0.99',
      P('cylCount') + '*(PI()*(' + P('cylBore') + '/1000)^2/4)*(' + P('cylVext') + '/1000)*60000/0.99', null, 'L/min');
    calc(ch1, 'cylFlowRet', '缩回流量（合计）', '缸数·A有杆·v / ηv',
      P('cylCount') + '*(PI()*((' + P('cylBore') + '/1000)^2-(' + P('cylRod') + '/1000)^2)/4)*(' + P('cylVret') + '/1000)*60000/0.99', null, 'L/min');
    calc(ch1, 'cylBuckleLoad', '杆屈曲临界载荷（合计）', '缸数·π²EJ/(μL)²，J=πd⁴/64，E=210GPa',
      P('cylCount') + '*PI()^2*210000000000*(PI()*(' + P('cylRod') + '/1000)^4/64)/((' + P('cylMu') + '*' + P('cylBuckleL') + '/1000)^2)/1000', null, 'kN');
    calc(ch1, 'cylBuckleSafety', '屈曲安全系数', 'Pk合计 / T', R.cylBuckleLoad + '/' + R.thrustUsed, null, '—',
      { f: P('cylBuckleReq') }, ge);
    addImage(ch1, 'geometry', '图1-2', '臂架/油缸几何示意图', 880, 497);
    addImage(ch1, 'cylinder', '图1-3', '油缸受力简图', 880, 497);

    section(ch1, '1.7  回转机构（见图1-4）', true);
    calc(ch1, 'slewLoad', '起升载荷（回转口径）', '(SWL+q)·g', '(' + P('swl') + '+' + P('rigging') + ')*' + P('g'), null, 'kN');
    calc(ch1, 'Gp', '总垂直力 Gp', 'φh(SWL+q)g + Gb + Gt + G其他',
      P('slewPhiH') + '*' + R.slewLoad + '+' + P('slewBoomWeight') + '+' + P('slewTowerWeight') + '+' + P('slewOtherWeight'), null, 'kN');
    calc(ch1, 'overturn', '总倾覆力矩 M', 'φh(SWL+q)g·R + Gb·lb + Gt·lt',
      P('slewPhiH') + '*' + R.slewLoad + '*' + P('radius') + '+' + P('slewBoomWeight') + '*' + P('slewBoomCg') +
      '+' + P('slewTowerWeight') + '*' + P('slewTowerCg'), null, 'kN·m');
    calc(ch1, 'beta', '复合倾斜角 β', 'β = acos(cos横倾·cos纵倾)',
      'ACOS(COS(' + P('slewHeel') + '*PI()/180)*COS(' + P('slewTrim') + '*PI()/180))*180/PI()', null, '°');
    calc(ch1, 'windBoomF', '臂架风力', 'C·q·A / 1000', P('slewWindCoeff') + '*' + P('slewWindP') + '*' + P('slewWindArea') + '/1000', null, 'kN');
    calc(ch1, 'windLoadF', '货物风力', '0.037 × 起升载荷', '0.037*' + R.slewLoad, null, 'kN');
    calc(ch1, 'Hforce', '水平力 H', 'Gp·tanβ + 臂架风力 + 货物风力',
      R.Gp + '*TAN(' + R.beta + '*PI()/180)+' + R.windBoomF + '+' + R.windLoadF, null, 'kN');
    if (p.slewFrictionModel === 'rolling') {
      calc(ch1, 'sigmaN', '滚动体正压力和 ΣN', 'φ=acos(Gp·d0/(k·M))，k=4.5，λ=45°',
        R.Gp + '*(1-2*ACOS(MIN(1,MAX(-1,' + R.Gp + '*' + P('slewRaceDia') + '/(4.5*' + R.overturn + '))))/PI())/SIN(45*PI()/180)' +
        '+2*4.5*' + R.overturn + '*SIN(ACOS(MIN(1,MAX(-1,' + R.Gp + '*' + P('slewRaceDia') + '/(4.5*' + R.overturn + ')))))/(COS(45*PI()/180)*' + P('slewRaceDia') + '*PI())', null, 'kN');
      calc(ch1, 'Mf', '摩擦阻力矩 Mf（滚动体模型）', 'ΣN·μ·d0/2', R.sigmaN + '*' + P('slewFriction') + '*' + P('slewRaceDia') + '/2', null, 'kN·m');
    } else {
      calc(ch1, 'Mf', '摩擦阻力矩 Mf（简式）', '½·f·d0·(Gp+H+2M/d0)/cos45°',
        '0.5*' + P('slewFriction') + '*' + P('slewRaceDia') + '*(' + R.Gp + '+' + R.Hforce + '+2*' + R.overturn + '/' + P('slewRaceDia') + ')/COS(45*PI()/180)', null, 'kN·m');
    }
    calc(ch1, 'Ms', '倾斜阻力矩 Ms', '[(SWL+q)g·R+Gb·lb+Gt·lt]·sinβ',
      '(' + R.slewLoad + '*' + P('radius') + '+' + P('slewBoomWeight') + '*' + P('slewBoomCg') + '+' +
      P('slewTowerWeight') + '*' + P('slewTowerCg') + ')*SIN(' + R.beta + '*PI()/180)', null, 'kN·m');
    calc(ch1, 'Mw', '风阻力矩 Mw', '0.6×(臂架风力×l + 货物风力×R)',
      '0.6*(' + R.windBoomF + '*' + P('slewWindArm') + '+' + R.windLoadF + '*' + P('radius') + ')', null, 'kN·m');
    calc(ch1, 'Mp', '惯性阻力矩 Mp', '(J载+J臂)·ω/t，ω=2πn/60',
      '((' + R.slewLoad + '*1000/' + P('g') + '*' + P('radius') + '^2+' + P('slewBoomWeight') + '*1000/' + P('g') + '*' + P('slewBoomCg') + '^2+' +
      P('slewTowerWeight') + '*1000/' + P('g') + '*' + P('slewTowerCg') + '^2)*(2*PI()*' + P('slewSpeed') + '/60)/' + P('slewStartTime') + '/1000', null, 'kN·m');
    calc(ch1, 'Msw', '等效阻力矩 Msw', 'Mf + 0.7Ms + 0.7Mw', R.Mf + '+0.7*' + R.Ms + '+0.7*' + R.Mw, null, 'kN·m');
    calc(ch1, 'Mmax', '最大阻力矩 Mmax', 'Mf + Ms + Mw + Mp（保守组合）', R.Mf + '+' + R.Ms + '+' + R.Mw + '+' + R.Mp, null, 'kN·m');
    calc(ch1, 'FaEq', '支承当量轴向力 Fa′', 'fs × Gp', P('slewFs') + '*' + R.Gp, null, 'kN',
      { f: P('slewBearingFaAllow') }, le);
    calc(ch1, 'MEq', '支承当量倾覆力矩 M′', 'fs × M', P('slewFs') + '*' + R.overturn, null, 'kN·m',
      { f: P('slewBearingMAllow') }, le);
    calc(ch1, 'boltP', '联接螺栓最大载荷 P', '4M′/(n·D) − Fa′/n',
      '4*' + R.MEq + '/(' + P('slewBoltCount') + '*' + P('slewBoltPitch') + '/1000)-' + R.FaEq + '/' + P('slewBoltCount'), null, 'kN');
    calc(ch1, 'boltPg', '螺栓预紧力 Pg', '0.7·As·σs / 1000', '0.7*' + P('slewBoltArea') + '*' + P('slewBoltYield') + '/1000', null, 'kN',
      { f: R.boltP }, ge);
    calc(ch1, 'boltSafety', '螺栓安全系数', '保证载荷 / P', P('slewBoltProof') + '/' + R.boltP, null, '—',
      { f: P('slewBoltReq') }, ge);
    calc(ch1, 'slewRatio', '总速比 i', 'i1 × Z2/Z1', P('slewReducerRatio') + '*' + P('slewRingTeeth') + '/' + P('slewPinionTeeth'), null, '—');
    calc(ch1, 'reducerTorque', '减速机所需输出扭矩', 'Mmax×1000 / (nr·Z2/Z1·η啮合)，η=0.97',
      R.Mmax + '*1000/(' + P('slewDriveCount') + '*' + P('slewRingTeeth') + '/' + P('slewPinionTeeth') + '*0.97)', null, 'N·m',
      { f: P('slewReducerRated') }, le);
    calc(ch1, 'reducerCap', '回转承载能力', 'nr·T额定·Z2/Z1·η啮合 / 1000',
      P('slewDriveCount') + '*' + P('slewReducerRated') + '*' + P('slewRingTeeth') + '/' + P('slewPinionTeeth') + '*0.97/1000', null, 'kN·m',
      { f: R.Mmax }, ge);
    calc(ch1, 'gearForce', '齿轮圆周力 Nt', '2Tj / (m·Z1)', '2*' + R.reducerTorque + '/(' + P('slewModule') + '*' + P('slewPinionTeeth') + ')', null, 'kN',
      { f: P('slewGearForceMax') }, le);
    calc(ch1, 'brakeSafety', '制动安全系数', 'Tz·i·nr / (Mmax×1000)',
      P('slewBrakeTorque') + '*' + R.slewRatio + '*' + P('slewDriveCount') + '/(' + R.Mmax + '*1000)', null, '—', 1.5, ge);
    calc(ch1, 'slewMotorTorque', '回转马达扭矩', 'Msw×1000 / (i·η减速·η啮合·nr)，η=0.93/0.97',
      R.Msw + '*1000/(' + R.slewRatio + '*0.93*0.97*' + P('slewDriveCount') + ')', null, 'N·m');
    calc(ch1, 'slewMotorSpeed', '回转马达最高转速', 'i × n回转', R.slewRatio + '*' + P('slewSpeed'), null, 'r/min');
    calc(ch1, 'slewMotorDisp', '回转马达需求排量', '2π·Mr / (Δp·ηmv)，ηmv=0.96',
      '2*PI()*' + R.slewMotorTorque + '/((' + P('slewMotorDp') + '/10)*0.96)', null, 'cm³/rev');
    calc(ch1, 'slewMotorFlow', '回转马达总流量', 'nr·nmax·q选 / (1000·ηv)',
      P('slewDriveCount') + '*' + R.slewMotorSpeed + '*IF(' + P('slewMotorDispSel') + '>0,' + P('slewMotorDispSel') + ',' + R.slewMotorDisp + ')/1000/0.96', null, 'L/min');
    calc(ch1, 'slewPower', '回转功率', 'Msw·ω / η总，η总=0.65', R.Msw + '*(2*PI()*' + P('slewSpeed') + '/60)/0.65', null, 'kW');
    addImage(ch1, 'slew', '图1-4', '载荷与倾覆力矩示意图', 880, 497);

    section(ch1, '1.8  电机和液压泵', true);
    calc(ch1, 'cylPower', '控制油缸功率', 'Q伸 × p工作 / 600', R.cylFlowExt + '*' + R.cylPressure + '/600', null, 'kW');
    calc(ch1, 'sumPower', '机构功率合计 ΣP', '起升 + 油缸 + 回转', R.hoistPower + '+' + R.cylPower + '+' + R.slewPower, null, 'kW');
    calc(ch1, 'simPower', '同时功率需求', 'k同 × ΣP', P('pumpSimFactor') + '*' + R.sumPower, null, 'kW',
      { f: P('motorPower') }, le);
    calc(ch1, 'sumFlow', '机构流量合计 ΣQ', '起升 + 油缸伸出 + 回转', R.motorFlow + '+' + R.cylFlowExt + '+' + R.slewMotorFlow, null, 'L/min');
    calc(ch1, 'reqFlow', '流量需求 Q需', 'MAX(单机构最大, k流·ΣQ)',
      'MAX(' + R.motorFlow + ',' + R.cylFlowExt + ',' + R.slewMotorFlow + ',' + P('pumpFlowFactor') + '*' + R.sumFlow + ')', null, 'L/min');
    calc(ch1, 'pumpFlow', '泵流量 Qp', '泵数·qp·n·ηv / 1000',
      P('pumpCount') + '*' + P('pumpDisp') + '*' + P('pumpSpeed') + '*' + P('pumpEtaV') + '/1000', null, 'L/min',
      { f: R.reqFlow }, ge);
    calc(ch1, 'pumpReqDisp', '泵需求排量', 'Q需×1000 / (泵数·n·ηv)',
      R.reqFlow + '*1000/(' + P('pumpCount') + '*' + P('pumpSpeed') + '*' + P('pumpEtaV') + ')', null, 'cm³/r');
    calc(ch1, 'maxCircuitP', '最高回路压力', 'MAX(起升Δp, 油缸工作压力, 回转Δp)',
      'MAX(' + P('motorDp') + ',' + R.cylPressure + ',' + P('slewMotorDp') + ')', null, 'bar',
      { f: P('pumpSysP') }, le);
    calc(ch1, 'sysPchk', '系统设定压力', '设定值 ≤ 泵额定压力', P('pumpSysP'), null, 'bar',
      { f: P('pumpRatedP') }, le);


    // ---------- 第 2 章 ----------
    chapterTitle(ch2, '2  结构与零件强度',
      'φh/φd/k1 口径与 BV αCZ×ΨCZ 分开，不得重复叠加；若按 αCZ×ΨCZ 校核，把等效总倍数填入 φh 并令 φd=1。');
    section(ch2, '2.1  材料与许用应力');
    calc(ch2, 'allowBasic', '基本许用应力 [σ]', '[σ] = σs/(β·n) = ' + p.matYield + '/(' + p.matBeta + '×' + p.matN + ')',
      P('matYield') + '/(' + P('matBeta') + '*' + P('matN') + ')', null, 'MPa');
    calc(ch2, 'allowComp', '复合许用应力', '[σ] × 复合倍数', R.allowBasic + '*' + P('matCompFactor'), null, 'MPa');
    calc(ch2, 'allowShear', '剪切许用应力', '[σ]/√3', R.allowBasic + '/SQRT(3)', null, 'MPa');
    calc(ch2, 'yieldRatio', '屈强比', 'σs/σb', P('matYield') + '/' + P('matTensile'), null, '—');
    section(ch2, '2.2  载荷组合（工况Ⅰ/Ⅱ/Ⅳ）');
    calc(ch2, 'combo12', '工况Ⅰ/Ⅱ 起升设计载荷', 'φd·φh·(SWL+q)g（不叠加 αCZ×ΨCZ）',
      P('strPhiD') + '*' + P('strPhiH') + '*' + R.Q0, null, 'kN');
    calc(ch2, 'combo4', '工况Ⅳ 试验载荷', 'k试·(SWL+q)g', P('strTestFactor') + '*' + R.Q0, null, 'kN');
    calc(ch2, 'comboSelf', '自重设计值', 'k1·(Gb+Gt)', P('strK1') + '*(' + P('slewBoomWeight') + '+' + P('slewTowerWeight') + ')', null, 'kN');
    calc(ch2, 'windQ', '工作风压 q', 'q = k风压系数·q0', P('strWindFactor') + '*' + P('slewWindP'), null, 'Pa');
    calc(ch2, 'windBoom', '臂架风力', 'c·q·A/1000', P('slewWindCoeff') + '*' + R.windQ + '*' + P('slewWindArea') + '/1000', null, 'kN');
    calc(ch2, 'windLoadF2', '货物风力', '货物风载系数(N/kN)×Q0/1000', P('strLoadWindCoeff') + '*' + R.Q0 + '/1000', null, 'kN');
    section(ch2, '2.3  几何尺寸 / 2.4  幅度、仰角与变幅力');
    note(ch2, '幅度 R、仰角扫描范围、油缸几何参数见参数表；几何推力 Tmax 为生成值（见 1.5/1.6 节），变幅力采用值引用该节。');
    calc(ch2, 'luffForce', '变幅力（采用）', '引用 1.6 节油缸校核采用推力', R.thrustUsed, null, 'kN');
    addImage(ch2, 'section', '图2-1', '结构截面剖面图', 880, 449);

    function sectionFormulas(pre) {
      var type = p[pre + 'SecType'] || 'box';
      var B = P(pre + 'B'), H = P(pre + 'H'), Tt = P(pre + 'Tt'), Tb = P(pre + 'Tb'), Ts = P(pre + 'Ts');
      var D = P(pre + 'D'), T = P(pre + 'T');
      var bi = '(' + B + '-2*' + Ts + ')', hi = '(' + H + '-' + Tt + '-' + Tb + ')';
      if (type === 'tube') return {
        A: 'PI()/4*(' + D + '^2-(' + D + '-2*' + T + ')^2)',
        Ix: 'PI()/64*(' + D + '^4-(' + D + '-2*' + T + ')^4)',
        Iy: 'PI()/64*(' + D + '^4-(' + D + '-2*' + T + ')^4)',
        desc: '圆管 A=π(D²−(D−2t)²)/4，I=π(D⁴−(D−2t)⁴)/64，Wx=I/(D/2)' };
      if (type === 'solidRound') return {
        A: 'PI()/4*' + D + '^2', Ix: 'PI()/64*' + D + '^4', Iy: 'PI()/64*' + D + '^4',
        desc: '实心圆 A=πd²/4，I=πd⁴/64，Wx=I/(d/2)' };
      if (type === 'rect') return {
        A: B + '*' + H, Ix: B + '*' + H + '^3/12', Iy: H + '*' + B + '^3/12',
        desc: '矩形 A=b·h，Ix=b·h³/12，Wx=Ix/(h/2)' };
      return {
        A: B + '*' + H + '-' + bi + '*' + hi,
        yBar: '(' + B + '*' + Tb + '^2/2+2*' + Ts + '*' + hi + '*(' + Tb + '+' + hi + '/2)+' + B + '*' + Tt + '*(' + H + '-' + Tt + '/2))/A',
        Ix: '(' + B + '*' + H + '^3/12+' + B + '*' + H + '*(' + H + '/2-YBAR)^2)-(' + bi + '*' + hi + '^3/12+' + bi + '*' + hi + '*(' + Tb + '+' + hi + '/2-YBAR)^2)',
        Iy: '(' + H + '*' + B + '^3-' + hi + '*' + bi + '^3)/12',
        desc: '箱型 A=b·h−(b−2ts)(h−tt−tb)，形心 ȳ 按板面积矩，Ix 平行轴外减内，Wx=MIN(Ix/(h−ȳ),Ix/ȳ)' };
    }
    function memberSection(sheet, pre, title, autoN, autoM, autoV) {
      section(sheet, title);
      var sf = sectionFormulas(pre);
      note(sheet, '截面型式：' + (p[pre + 'SecType'] || 'box') + '。' + sf.desc + '（改截面尺寸公式联动；改型式须回网页重新生成）');
      var A = calc(sheet, pre + 'A', '截面面积 A', sf.desc, sf.A, null, 'mm²');
      var yBar = null;
      if (sf.yBar) yBar = calc(sheet, pre + 'Ybar', '形心距 ȳ（自底）', '各板面积矩 / A', sf.yBar.replace('/A', '/' + A), null, 'mm');
      var Ix = calc(sheet, pre + 'Ix', '惯性矩 Ix', '见截面公式',
        yBar ? sf.Ix.split('YBAR').join(yBar) : sf.Ix, null, 'mm⁴');
      var Iy = calc(sheet, pre + 'Iy', '惯性矩 Iy', '见截面公式', sf.Iy, null, 'mm⁴');
      var Wx;
      if (yBar) Wx = calc(sheet, pre + 'Wx', '截面模量 Wx', 'MIN(Ix/(h−ȳ), Ix/ȳ)',
        'MIN(' + Ix + '/(' + P(pre + 'H') + '-' + yBar + '),' + Ix + '/' + yBar + ')', null, 'mm³');
      else if ((p[pre + 'SecType'] || 'box') === 'rect')
        Wx = calc(sheet, pre + 'Wx', '截面模量 Wx', 'Ix/(h/2)', Ix + '/(' + P(pre + 'H') + '/2)', null, 'mm³');
      else Wx = calc(sheet, pre + 'Wx', '截面模量 Wx', 'Ix/(D/2)', Ix + '/(' + P(pre + 'D') + '/2)', null, 'mm³');
      var rx = calc(sheet, pre + 'Rx', '回转半径 rx', 'sqrt(Ix/A)', 'SQRT(' + Ix + '/' + A + ')', null, 'mm');
      var ry = calc(sheet, pre + 'Ry', '回转半径 ry', 'sqrt(Iy/A)', 'SQRT(' + Iy + '/' + A + ')', null, 'mm');
      var N = calc(sheet, pre + 'N', '轴力 N（采用）', '覆盖值>0 用覆盖，否则自动值',
        'IF(' + P(pre + 'Axial') + '>0,' + P(pre + 'Axial') + ',' + autoN + ')', null, 'kN');
      var M = calc(sheet, pre + 'M', '弯矩 M（采用）', '覆盖值>0 用覆盖，否则自动值',
        'IF(' + P(pre + 'Moment') + '>0,' + P(pre + 'Moment') + ',' + autoM + ')', null, 'kN·m');
      var V = calc(sheet, pre + 'V', '剪力 V（采用）', '覆盖值>0 用覆盖，否则自动值',
        'IF(' + P(pre + 'Shear') + '>0,' + P(pre + 'Shear') + ',' + autoV + ')', null, 'kN');
      var sigB = calc(sheet, pre + 'SigB', '弯曲应力 σb', '|M|×10⁶/Wx', 'ABS(' + M + ')*1000000/' + Wx, null, 'MPa');
      var sigA = calc(sheet, pre + 'SigA', '轴向应力 σa', 'N×1000/A', N + '*1000/' + A, null, 'MPa');
      var sigN = calc(sheet, pre + 'SigN', '正应力 σ正', 'σb+|σa|', sigB + '+ABS(' + sigA + ')', null, 'MPa');
      var tau = calc(sheet, pre + 'Tau', '剪应力 τ', '|V|×1000/A（平均）', 'ABS(' + V + ')*1000/' + A, null, 'MPa');
      var sigCp = calc(sheet, pre + 'SigCp', '复合应力 σcp', 'sqrt(σ正²+3τ²)',
        'SQRT(' + sigN + '^2+3*' + tau + '^2)', null, 'MPa', { f: R.allowComp }, le);
      calc(sheet, pre + 'Util', '复合应力利用率', 'σcp/复合许用', sigCp + '/' + R.allowComp, null, '—', 1, le);
      var lambda = calc(sheet, pre + 'Lambda', '长细比 λ', 'μL/min(rx,ry)',
        P(pre + 'Mu') + '*' + P(pre + 'Len') + '/MIN(' + rx + ',' + ry + ')', null, '—');
      var sigE = calc(sheet, pre + 'SigE', '欧拉临界应力 σE', 'π²E/λ²',
        'PI()^2*' + P('matE') + '/' + lambda + '^2', null, 'MPa');
      var sigCr = calc(sheet, pre + 'SigCr', '折减临界应力 σcr', 'σE>0.75σs 时 σs(1−σs/(5.35σE))，否则 σE',
        'IF(' + sigE + '>0.75*' + P('matYield') + ',' + P('matYield') + '*(1-' + P('matYield') + '/(5.35*' + sigE + ')),' + sigE + ')', null, 'MPa');
      var allowBuck = calc(sheet, pre + 'AllowBuck', '屈曲许用应力 [σcr]', 'σcr/n屈曲', sigCr + '/' + P('strBuckleN'), null, 'MPa');
      calc(sheet, pre + 'BuckChk', '压弯应力 σ正', 'σ正 ≤ [σcr]（保守口径）', sigN, null, 'MPa', { f: allowBuck }, le);
      calc(sheet, pre + 'BuckUtil', '屈曲利用率', 'σ正/[σcr]', sigN + '/' + allowBuck, null, '—', 1, le);
      return { A: A, Ix: Ix, Wx: Wx, rx: rx, ry: ry, N: N, M: M, sigN: sigN, sigCp: sigCp };
    }
    var tower = memberSection(ch2, 'tower', '2.5  塔身强度', R.Gp, R.overturn, R.Hforce);
    section(ch2, '塔身受压板局部屈曲（2.5.3）');
    calc(ch2, 'plateKc', '板屈曲系数 kc', 'kc=7.59/(φ+1.1)', '7.59/(' + P('towerPlatePhi') + '+1.1)', null, '—');
    calc(ch2, 'plateSigCr', '板临界应力 σcr', 'kc·π²E/(12(1−ν²))·(t/b)²，ν=0.3',
      R.plateKc + '*PI()^2*' + P('matE') + '/(12*(1-0.3^2))*(' + P('towerPlateT') + '/' + P('towerPlateB') + ')^2', null, 'MPa');
    calc(ch2, 'plateSigRed', '板折减临界应力', 'σcr>0.75σs 时 σs(1−σs/(5.35σcr))，否则 σcr',
      'IF(' + R.plateSigCr + '>0.75*' + P('matYield') + ',' + P('matYield') + '*(1-' + P('matYield') + '/(5.35*' + R.plateSigCr + ')),' + R.plateSigCr + ')', null, 'MPa');
    calc(ch2, 'plateAllow', '板屈曲许用', '折减临界/n', R.plateSigRed + '/' + P('matN'), null, 'MPa');
    calc(ch2, 'plateChk', '塔身正应力（作用）', 'σ正 ≤ 板屈曲许用', tower.sigN, null, 'MPa', { f: R.plateAllow }, le);
    function cantilever(pre) {
      var nm = pre === 'front' ? '前臂架' : '主臂架';
      var M = calc(ch2, pre + 'CantM', nm + '根部弯矩（自动）', 'φd·(k1·Qi·Li+φh·Q·Lq)',
        P('strPhiD') + '*(' + P('strK1') + '*' + P(pre + 'Qi') + '*' + P(pre + 'Li') + '+' + P('strPhiH') + '*' + P(pre + 'Q') + '*' + P(pre + 'Lq') + ')', null, 'kN·m');
      var RZ = calc(ch2, pre + 'CantRZ', nm + '竖向反力 RZ（自动）', 'φd·(k1·Qi+φh·Q)',
        P('strPhiD') + '*(' + P('strK1') + '*' + P(pre + 'Qi') + '+' + P('strPhiH') + '*' + P(pre + 'Q') + ')', null, 'kN');
      var RX = calc(ch2, pre + 'CantRX', nm + '轴向反力 RX（自动）', 'φh·S', P('strPhiH') + '*' + P(pre + 'S'), null, 'kN');
      return { M: M, RZ: RZ, RX: RX };
    }
    section(ch2, '悬臂隔离体自动载荷（前臂/主臂根部）');
    var cantF = cantilever('front'), cantM = cantilever('main');
    var front = memberSection(ch2, 'front', '2.6  前臂架强度', cantF.RX, cantF.M, cantF.RZ);
    var main = memberSection(ch2, 'main', '2.7  主臂架强度', cantM.RX, cantM.M, cantM.RZ);
    var base = memberSection(ch2, 'base', '2.8  基柱强度', R.Gp, R.overturn, R.Hforce);
    section(ch2, '基柱圆筒壳屈曲（2.8.1.2）');
    calc(ch2, 'shellR', '中面半径 R', '(D−t)/2', '(' + P('baseD') + '-' + P('baseT') + ')/2', null, 'mm');
    calc(ch2, 'shellSigCcr', '圆筒临界应力 σccr', '0.2·E·t/R', '0.2*' + P('matE') + '*' + P('baseT') + '/' + R.shellR, null, 'MPa');
    calc(ch2, 'shellSigRed', '折减临界应力', 'σccr>0.75σs 时 σs(1−σs/(5.35σccr))，否则 σccr',
      'IF(' + R.shellSigCcr + '>0.75*' + P('matYield') + ',' + P('matYield') + '*(1-' + P('matYield') + '/(5.35*' + R.shellSigCcr + ')),' + R.shellSigCcr + ')', null, 'MPa');
    calc(ch2, 'shellAllow', '圆筒屈曲许用 [σcr]', '折减临界/n屈曲', R.shellSigRed + '/' + P('strBuckleN'), null, 'MPa');
    calc(ch2, 'shellChk', '基柱正应力（作用）', 'σ正 ≤ [σcr]', base.sigN, null, 'MPa', { f: R.shellAllow }, le);

    section(ch2, '2.9  主要零件 / 2.10  臂架轴承 / 2.11  变幅油缸轴');
    calc(ch2, 'shaftAllow', '轴许用应力 [σ]轴', 'σs轴/n轴', P('shaftYield') + '/' + P('shaftN'), null, 'MPa');
    function pinRows(key, title, dKey, momentFormula, reactionFormula, plateBKey, plateNFormula) {
      section(ch2, title);
      var M = calc(ch2, key + 'M', '弯矩 M', '见参数/简支集中载荷 M=F·L/4', momentFormula, null, 'kN·m');
      var N = calc(ch2, key + 'N', '支反力 N', '见参数/载荷一半', reactionFormula, null, 'kN');
      var sig = calc(ch2, key + 'Sig', '弯曲应力 σ', 'M×10⁶/(πd³/32)', 'ABS(' + M + ')*1000000/(PI()*' + P(dKey) + '^3/32)', null, 'MPa');
      var tau = calc(ch2, key + 'Tau', '剪应力 τ', 'N×1000/(πd²/4)', 'ABS(' + N + ')*1000/(PI()*' + P(dKey) + '^2/4)', null, 'MPa');
      var cp = calc(ch2, key + 'Cp', '复合应力 σcp', 'sqrt(σ²+3τ²)', 'SQRT(' + sig + '^2+3*' + tau + '^2)', null, 'MPa',
        { f: R.shaftAllow }, le);
      calc(ch2, key + 'Plate', '支撑板挤压应力 σj', 'N×1000/(d·B·板数)',
        'ABS(' + N + ')*1000/(' + P(dKey) + '*' + P(plateBKey) + '*' + plateNFormula + ')', null, 'MPa',
        { f: P('plateAllow') }, le);
      return cp;
    }
    pinRows('pinSup', '臂架支撑轴（2.9）', 'pinSupD', P('pinSupM'), P('pinSupR'), 'pinSupPlateB', P('pinSupPlateN'));
    calc(ch2, 'sheaveF', '滑轮轴载荷 F（采用）', '填入值，0 时取 2×Smax',
      'IF(' + P('pinSheaveF') + '>0,' + P('pinSheaveF') + ',2*' + R.Smax + ')', null, 'kN');
    pinRows('pinSheave', '滑轮轴（2.9）', 'pinSheaveD', R.sheaveF + '*' + P('pinSheaveSpan') + '/4000',
      R.sheaveF + '/2', 'pinSheavePlateB', '1');
    section(ch2, '臂架轴承（2.10）');
    calc(ch2, 'bearingLoadUsed', '轴承载荷（采用）', '填入值，0 时取支撑轴反力',
      'IF(' + P('bearingLoad') + '>0,' + P('bearingLoad') + ',' + P('pinSupR') + ')', null, 'kN');
    calc(ch2, 'bearingStaticSafety', '静载安全系数 n', 'C0/P', P('bearingRatedStatic') + '/' + R.bearingLoadUsed, null, '—',
      { f: P('bearingReq') }, ge);
    calc(ch2, 'bearingDynRatio', '动载额定比 C/P', 'C/P', P('bearingRatedDyn') + '/' + R.bearingLoadUsed, null, '—');
    calc(ch2, 'cylPinLoad', '油缸轴载荷（单缸）', '采用推力/缸数', R.thrustUsed + '/' + P('cylCount'), null, 'kN');
    pinRows('pinCyl', '变幅油缸轴（2.11）', 'cylPinD', R.cylPinLoad + '*' + P('cylPinSpan') + '/4000',
      R.cylPinLoad + '/2', 'cylPinPlateB', '1');
    note(ch2, '未实现：卷筒强度（依据数值矛盾待清晰原稿）、疲劳/焊缝/开孔加强/有限元、回转支承承载曲线（只与填入许用值比对）。');

    // ---------- 第 3 章 ----------
    chapterTitle(ch3, '3  搁置状态（工况Ⅲ）',
      '搁置风速/船体运动加速度/倾斜口径须厂家与船级社确认；支座反力为通用静力平衡，须按图纸复核。');
    addImage(ch3, 'stowed', '图3-1', '搁置状态示意图', 880, 497);
    section(ch3, '搁置风载');
    calc(ch3, 'stowQ', '搁置风压 q', 'q = 0.613·v² = 0.613×' + p.stowWindSpeed + '²', '0.613*' + P('stowWindSpeed') + '^2', null, 'Pa');
    var compKeys = [['Boom', '臂架'], ['Tower', '塔身'], ['Other', '机房/其他']];
    var comp = {};
    compKeys.forEach(function (pair) {
      var wind = calc(ch3, 'stowWind' + pair[0], pair[1] + '风力', 'C1·q·A/1000',
        P('stowWindCoeff') + '*' + R.stowQ + '*' + P('stow' + pair[0] + 'Area') + '/1000', null, 'kN');
      var weight = calc(ch3, 'stowWeight' + pair[0], pair[1] + '重量', 'm·g/1000',
        P('stow' + pair[0] + 'Mass') + '*' + P('g') + '/1000', null, 'kN');
      comp[pair[0]] = { wind: wind, weight: weight, height: P('stow' + pair[0] + 'Height') };
    });
    // 部件重心高参数名 stowBoomH 等
    comp.Boom.height = P('stowBoomH'); comp.Tower.height = P('stowTowerH'); comp.Other.height = P('stowOtherH');
    calc(ch3, 'stowWeight', '搁置总重', 'Σ 部件重量',
      comp.Boom.weight + '+' + comp.Tower.weight + '+' + comp.Other.weight, null, 'kN');
    calc(ch3, 'stowSecA', '校核截面积 A（采用）', '填入值，0 时取基柱截面',
      'IF(' + P('stowArea') + '>0,' + P('stowArea') + ',' + base.A + ')', null, 'mm²');
    calc(ch3, 'stowSecW', '校核截面模量 W（采用）', '填入值，0 时取基柱截面',
      'IF(' + P('stowModulus') + '>0,' + P('stowModulus') + ',' + base.Wx + ')', null, 'mm³');
    function stowedCase(caseKey, title, mode) {
      section(ch3, title);
      var fxParts = [], fyParts = [], mxParts = [], myParts = [];
      compKeys.forEach(function (pair) {
        var c = comp[pair[0]];
        var fx, fy;
        if (mode === 'A') {
          fx = P('stowAccelH') + '*' + c.weight + (pair[0] === 'Tower' ? '+' + c.wind : '');
          fy = 'SIN(' + P('stowTilt') + '*PI()/180)*' + c.weight;
        } else {
          fx = '0';
          fy = '(SIN(' + P('stowTilt') + '*PI()/180)+' + P('stowAccelH') + ')*' + c.weight + '+' + c.wind;
        }
        fxParts.push('(' + fx + ')'); fyParts.push('(' + fy + ')');
        mxParts.push('(' + fx + ')*' + c.height); myParts.push('(' + fy + ')*' + c.height);
      });
      var Q = calc(ch3, caseKey + 'Q', '垂向载荷 Q', '(cosθ+a垂)·Σ重量',
        '(COS(' + P('stowTilt') + '*PI()/180)+' + P('stowAccelV') + ')*' + R.stowWeight, null, 'kN');
      var Fx = calc(ch3, caseKey + 'Fx', '水平力 ΣFx', mode === 'A' ? 'Σ(a水·mg)，塔身另计风力' : '0',
        fxParts.join('+'), null, 'kN');
      var Fy = calc(ch3, caseKey + 'Fy', '水平力 ΣFy',
        mode === 'A' ? 'Σ sinθ·mg' : 'Σ[(sinθ+a水)·mg+风力]', fyParts.join('+'), null, 'kN');
      var shear = calc(ch3, caseKey + 'Shear', '总剪力', 'sqrt(ΣFx²+ΣFy²)',
        'SQRT(' + Fx + '^2+' + Fy + '^2)', null, 'kN');
      var Mx = calc(ch3, caseKey + 'Mx', '力矩 Mx', 'Σ Fx·h', mxParts.join('+'), null, 'kN·m');
      var My = calc(ch3, caseKey + 'My', '力矩 My', 'Σ Fy·h', myParts.join('+'), null, 'kN·m');
      var M = calc(ch3, caseKey + 'M', '合成力矩 M', 'sqrt(Mx²+My²)', 'SQRT(' + Mx + '^2+' + My + '^2)', null, 'kN·m');
      var sigMax = calc(ch3, caseKey + 'SigMax', '截面最大应力 σmax', '−Q×1000/A+M×10⁶/W',
        '-' + Q + '*1000/' + R.stowSecA + '+' + M + '*1000000/' + R.stowSecW, null, 'MPa');
      var sigMin = calc(ch3, caseKey + 'SigMin', '截面最小应力 σmin', '−Q×1000/A−M×10⁶/W',
        '-' + Q + '*1000/' + R.stowSecA + '-' + M + '*1000000/' + R.stowSecW, null, 'MPa');
      var tau = calc(ch3, caseKey + 'Tau', '剪应力 τ', '总剪力×1000/A', shear + '*1000/' + R.stowSecA, null, 'MPa');
      var cp = calc(ch3, caseKey + 'Cp', '复合应力 σcp', 'sqrt(max(|σmax|,|σmin|)²+3τ²)',
        'SQRT(MAX(ABS(' + sigMax + '),ABS(' + sigMin + '))^2+3*' + tau + '^2)', null, 'MPa',
        { f: R.allowBasic }, le);
      var lambda = calc(ch3, caseKey + 'Lambda', '基柱长细比 λ', 'μL/min(rx,ry)',
        P('baseMu') + '*' + P('baseLen') + '/MIN(' + base.rx + ',' + base.ry + ')', null, '—');
      var sigE = calc(ch3, caseKey + 'SigE', '欧拉临界应力 σE', 'π²E/λ²',
        'PI()^2*' + P('matE') + '/' + lambda + '^2', null, 'MPa');
      var sigCr = calc(ch3, caseKey + 'SigCr', '折减临界应力 σcr', 'σE>0.75σs 时 σs(1−σs/(5.35σE))，否则 σE',
        'IF(' + sigE + '>0.75*' + P('matYield') + ',' + P('matYield') + '*(1-' + P('matYield') + '/(5.35*' + sigE + ')),' + sigE + ')', null, 'MPa');
      var sigN = calc(ch3, caseKey + 'SigN', '压弯正应力', 'M×10⁶/W+Q×1000/A',
        M + '*1000000/' + R.stowSecW + '+' + Q + '*1000/' + R.stowSecA, null, 'MPa',
        { f: sigCr + '/' + P('strBuckleN') }, le);
      return { Q: Q, M: M, cp: cp };
    }
    stowedCase('stowA', '工况A（横向组合）', 'A');
    stowedCase('stowB', '工况B（纵向组合）', 'B');
    section(ch3, '搁置支座与搁置销');
    calc(ch3, 'supBoomWeight', '臂架自重 Gb', 'm臂·g/1000', P('stowBoomMass') + '*' + P('g') + '/1000', null, 'kN');
    calc(ch3, 'supR', '支座反力 R', 'k·Gb·lg/L支座',
      P('stowLoadFactor') + '*' + R.supBoomWeight + '*' + P('stowBoomCgDist') + '/' + P('stowSupportDist'), null, 'kN');
    calc(ch3, 'supPivot', '铰点反力', 'k·Gb−R', P('stowLoadFactor') + '*' + R.supBoomWeight + '-' + R.supR, null, 'kN');
    calc(ch3, 'supPinM', '搁置销弯矩', 'R·L跨/4000', 'ABS(' + R.supR + ')*' + P('stowPinSpan') + '/4000', null, 'kN·m');
    calc(ch3, 'supPinSig', '搁置销弯曲应力 σ', 'M×10⁶/(πd³/32)',
      R.supPinM + '*1000000/(PI()*' + P('stowPinD') + '^3/32)', null, 'MPa');
    calc(ch3, 'supPinTau', '搁置销剪应力 τ', '(R/2)×1000/(πd²/4)',
      'ABS(' + R.supR + ')/2*1000/(PI()*' + P('stowPinD') + '^2/4)', null, 'MPa');
    calc(ch3, 'supPinCp', '搁置销复合应力 σcp', 'sqrt(σ²+3τ²)',
      'SQRT(' + R.supPinSig + '^2+3*' + R.supPinTau + '^2)', null, 'MPa', { f: R.shaftAllow }, le);
    calc(ch3, 'supPlate', '支座板挤压应力 σj', '(R/2)×1000/(d·B·板数)',
      'ABS(' + R.supR + ')/2*1000/(' + P('stowPinD') + '*' + P('stowPlateB') + '*' + P('stowPlateN') + ')', null, 'MPa',
      { f: P('plateAllow') }, le);

    // ---------- 第 4 章 附录 ----------
    chapterTitle(ch4, '4  附录', '多工况载荷表、载人深化校核、规范出处表与厂家确认清单。');
    section(ch4, '附录A  多工况载荷表（水下/载人上限推导，K 口径）');
    calc(ch4, 'qAbove', '水上附加重量 q上', '吊钩索具 + 绳线密度×水上放绳/1000',
      P('chartHook') + '+' + P('chartRopeDensity') + '*' + P('chartPaidAbove') + '/1000', null, 't');
    calc(ch4, 'qBelow', '水下附加重量 q下', '吊钩索具 + 绳线密度×水下总放绳/1000',
      P('chartHook') + '+' + P('chartRopeDensity') + '*' + P('chartPaidBelow') + '/1000', null, 't');
    chartRows.forEach(function (x, i) {
      var label = '工况' + (i + 1) + ' R=' + x.radius_m + ' m';
      calc(ch4, 'chartSubsea' + i, label + ' 水下上限', 'K×(SWL+q上)−q下',
        R.K + '*(' + P('chartCase' + i + 'Swl') + '+' + R.qAbove + ')-' + R.qBelow, null, 't');
      calc(ch4, 'chartPers' + i, label + ' 载人上限', '50% × SWL', '0.5*' + P('chartCase' + i + 'Swl'), null, 't');
      calc(ch4, 'chartEffK' + i, label + ' 有效 K', '水下上限/SWL',
        R['chartSubsea' + i] + '/' + P('chartCase' + i + 'Swl'), null, '—');
      calc(ch4, 'chartHookDiff' + i, label + ' 钩载一致性差', '(水下上限+q下)×α下×Ψ−(SWL+q上)×α上×Ψ（应为0）',
        '(' + R['chartSubsea' + i] + '+' + R.qBelow + ')*' + R.totalBelow + '-(' + P('chartCase' + i + 'Swl') + '+' + R.qAbove + ')*' + R.totalAbove, null, 't');
      calc(ch4, 'chartCtP' + i, label + ' CT 功率需求', '(水下上限+q下)·g·v/η',
        '(' + R['chartSubsea' + i] + '+' + R.qBelow + ')*' + P('g') + '*' + P('ctSpeed') + '/' + P('ctEta'), null, 'kW',
        { f: P('motorPower') }, le);
      calc(ch4, 'chartCtV' + i, label + ' CT vmax', 'P电机·η/((水下上限+q下)·g)',
        P('motorPower') + '*' + P('ctEta') + '/((' + R['chartSubsea' + i] + '+' + R.qBelow + ')*' + P('g') + ')', null, 'm/s');
    });
    section(ch4, '附录B  载人深化校核');
    var persLimitFormula = chartRows.length
      ? 'MIN(' + chartRows.map(function (_, i) { return R['chartPers' + i]; }).join(',') + ')'
      : R.persLimit;
    calc(ch4, 'persLimitUsed', '载人上限（控制工况）', '各工况载人上限最小值', persLimitFormula, null, 't');
    calc(ch4, 'persGrossChk', '载人总重', '总重 ≤ 载人上限', P('persGross'), null, 't', { f: R.persLimitUsed }, le);
    calc(ch4, 'persRopeChk', '载人绳安全系数', '实际 ≥ MAX(2η,8)', P('persRopeActual'), null, '—',
      { f: R.persRopeMin }, ge);
    calc(ch4, 'persSlingReq', '吊具额定需求', '2×载人总重力', '2*' + P('persGross') + '*' + P('g'), null, 'kN');
    calc(ch4, 'persSlingChk', '吊具额定', '额定 ≥ 需求', P('persSlingRated'), null, 'kN', { f: R.persSlingReq }, ge);
    calc(ch4, 'persBasketReq', '吊篮额定需求', '10×吊篮毛重力', '10*' + P('persGross') + '*' + P('g'), null, 'kN');
    calc(ch4, 'persBasketChk', '吊篮额定', '额定 ≥ 需求', P('persBasketRated'), null, 'kN', { f: R.persBasketReq }, ge);
    calc(ch4, 'persHsChk', '载人 Hs', '实际 ≤ 上限', P('hs'), null, 'm', { f: P('persHsLimit') }, le);
    calc(ch4, 'persWindChk', '载人风速', '实际 ≤ 上限', P('persWindActual'), null, 'm/s', { f: P('persWindLimit') }, le);
    note(ch4, '载人时恒张力/AHC 须锁定停用（参数表开关校验）；2倍/10:1 为既有核算口径，送审以持证规范与厂家手册为准。');
    section(ch4, '附录C  规范出处表（只引条款号）');
    ((r.phase3 && r.phase3.references) || []).forEach(function (x) {
      ch4.addRow([{ v: x.topic, s: S.label }, { v: x.ref + '；' + x.note, s: S.formula }], 30);
      ch4.merges.push('B' + ch4.rows.length + ':F' + ch4.rows.length);
    });
    section(ch4, '附录D  厂家确认清单（按当前开关自动生成，生成值）');
    ((r.phase3 && r.phase3.checklist) || []).forEach(function (x, i) {
      ch4.addRow([{ v: (i + 1) + '. [' + x.priority + '] ' + x.item, s: S.label },
        { v: x.reason, s: S.formula }], 36);
      ch4.merges.push('B' + ch4.rows.length + ':F' + ch4.rows.length);
    });

    // ---------- 打包 xlsx ----------
    var files = [];
    var sheetXmls = [], drawingFiles = [], mediaFiles = [];
    var drawingId = 0, mediaId = 0;
    sheets.forEach(function (sheet, si) {
      var drawingRid = null, sheetRels = [];
      if (sheet.images.length) {
        drawingId++;
        var anchors = sheet.images.map(function (img) {
          mediaId++;
          var mediaName = 'xl/media/image' + mediaId + '.png';
          mediaFiles.push({ name: mediaName, data: img.png });
          var rid = 'rId' + mediaId;
          var cx = Math.round(img.width * 9525), cy = Math.round(img.height * 9525);
          return { rid: rid, mediaName: mediaName, xml:
            '<xdr:oneCellAnchor><xdr:from><xdr:col>' + img.anchorCol + '</xdr:col><xdr:colOff>0</xdr:colOff>' +
            '<xdr:row>' + (img.anchorRow - 1) + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>' +
            '<xdr:ext cx="' + cx + '" cy="' + cy + '"/>' +
            '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="' + (mediaId + 1) + '" name="diagram' + mediaId + '"/>' +
            '<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
            '<xdr:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
            '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
            '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>' };
        });
        var drawingXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" ' +
          'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
          'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
          anchors.map(function (a) { return a.xml; }).join('') + '</xdr:wsDr>';
        drawingFiles.push({ name: 'xl/drawings/drawing' + drawingId + '.xml', data: utf8(drawingXml) });
        var dRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          anchors.map(function (a) {
            return '<Relationship Id="' + a.rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/' +
              a.mediaName.split('/').pop() + '"/>';
          }).join('') + '</Relationships>';
        drawingFiles.push({ name: 'xl/drawings/_rels/drawing' + drawingId + '.xml.rels', data: utf8(dRels) });
        drawingRid = 'rId1';
        sheetRels.push('<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing' + drawingId + '.xml"/>');
      }
      sheetXmls.push({ name: 'xl/worksheets/sheet' + (si + 1) + '.xml', data: utf8(sheet.xml(drawingRid)) });
      if (sheetRels.length) {
        files.push({ name: 'xl/worksheets/_rels/sheet' + (si + 1) + '.xml.rels',
          data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            sheetRels.join('') + '</Relationships>') });
      }
    });
    var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Default Extension="png" ContentType="image/png"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets.map(function (_, i) {
        return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
      }).join('') +
      drawingFiles.filter(function (f) { return /\.xml$/.test(f.name); }).map(function (f) {
        return '<Override PartName="/' + f.name + '" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>';
      }).join('') + '</Types>';
    var workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      sheets.map(function (s, i) {
        return '<sheet name="' + esc(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
      }).join('') + '</sheets>' +
      '<definedNames>' +
      '<definedName name="_xlnm.Print_Titles" localSheetId="2">\'参数表\'!$2:$2</definedName>' +
      [3, 4, 5, 6].map(function (i) {
        return '<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">\'' +
          sheets[i].name + '\'!$3:$3</definedName>';
      }).join('') + '</definedNames>' +
      '<calcPr fullCalcOnLoad="1"/></workbook>';
    var wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets.map(function (_, i) {
        return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
      }).join('') +
      '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';
    var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';
    var allFiles = [
      { name: '[Content_Types].xml', data: utf8(contentTypes) },
      { name: '_rels/.rels', data: utf8(rootRels) },
      { name: 'xl/workbook.xml', data: utf8(workbook) },
      { name: 'xl/_rels/workbook.xml.rels', data: utf8(wbRels) },
      { name: 'xl/styles.xml', data: utf8(STYLES_XML) }
    ].concat(sheetXmls, files, drawingFiles, mediaFiles);
    return {
      bytes: zipStore(allFiles),
      sheetNames: sheets.map(function (s) { return s.name; }),
      formulaCount: formulaCount,
      imageCount: imageCount,
      paramRows: paramRow,
      resultRefs: R,
      fileNames: allFiles.map(function (f) { return f.name; })
    };
  }

  return { build: build, PARAM_LABELS: PARAM_LABELS, BASIC_KEYS: BASIC_KEYS };
});
