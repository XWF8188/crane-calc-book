/*
 * crane-calc-book 参数化工程示意图（程序按参数绘制，非公司图纸）
 * 画法：真实吊机轮廓（基柱/回转支承/回转平台/塔身/折臂或伸缩臂/油缸/钢丝绳/吊钩组）、
 * 线宽分级（轮廓粗、细节中、尺寸细）、剖面线、销轴画法、尺寸箭头与引出线。
 * 参数化：仰角/幅度/截面尺寸/缸径杆径等变化，图跟着变。浏览器与 Node 共用。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CraneDiagrams = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function n(v, d) { var x = Number(v); return isFinite(x) ? x : (d || 0); }
  function f(v, d) { return n(v).toFixed(d == null ? 2 : d); }
  var INK = '#1c2733', ACC = '#0b6e4f', MUT = '#5a6b7a', RED = '#b3261e', BLUE = '#1455a3',
      SAND = '#c98a2d', STEEL = '#dfe7ee', STEEL2 = '#b9c9d6', DARK = '#33475b';

  function svgOpen(w, h, title) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
      '<rect width="100%" height="100%" fill="#ffffff"/>' +
      '<defs>' +
      '<marker id="ar" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="auto"><path d="M0,0 L8,3.5 L0,7 Z" fill="' + RED + '"/></marker>' +
      '<marker id="arb" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="auto"><path d="M0,0 L8,3.5 L0,7 Z" fill="' + BLUE + '"/></marker>' +
      '<marker id="ard" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto-start-reverse"><path d="M0,0 L9,3 L0,6 Z" fill="' + INK + '"/></marker>' +
      '<pattern id="hatch" width="7" height="7" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">' +
      '<rect width="7" height="7" fill="#eef3f6"/><line x1="0" y1="0" x2="0" y2="7" stroke="' + DARK + '" stroke-width="1.1"/></pattern>' +
      '<linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2f6f9"/><stop offset="1" stop-color="#c3d2de"/></linearGradient>' +
      '<linearGradient id="boomg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdf6e3"/><stop offset="1" stop-color="#e8cf9a"/></linearGradient>' +
      '</defs>' +
      '<text x="' + (w / 2) + '" y="27" text-anchor="middle" font-size="17" font-weight="700" fill="' + INK + '" font-family="sans-serif">' + esc(title) + '</text>';
  }
  function line(x1, y1, x2, y2, color, w, dash, marker) {
    return '<line x1="' + f(x1, 1) + '" y1="' + f(y1, 1) + '" x2="' + f(x2, 1) + '" y2="' + f(y2, 1) +
      '" stroke="' + (color || INK) + '" stroke-width="' + (w || 1.6) + '"' +
      (dash ? ' stroke-dasharray="' + dash + '"' : '') + (marker ? ' marker-end="url(#' + marker + ')"' : '') + '/>';
  }
  function text(x, y, s, size, color, anchor, bold) {
    return '<text x="' + f(x, 1) + '" y="' + f(y, 1) + '" font-size="' + (size || 13) + '" fill="' + (color || INK) +
      '" text-anchor="' + (anchor || 'middle') + '" font-family="sans-serif" style="paint-order:stroke;stroke:#ffffff;stroke-width:3.5px;stroke-linejoin:round"' + (bold ? ' font-weight="700"' : '') + '>' + esc(s) + '</text>';
  }
  function poly(pts, fill, stroke, w) {
    return '<polygon points="' + pts.map(function (p) { return f(p[0], 1) + ',' + f(p[1], 1); }).join(' ') +
      '" fill="' + (fill || 'none') + '" stroke="' + (stroke || INK) + '" stroke-width="' + (w || 2.2) + '" stroke-linejoin="round"/>';
  }
  function rect(x, y, w, h, fill, stroke, sw) {
    return '<rect x="' + f(x, 1) + '" y="' + f(y, 1) + '" width="' + f(w, 1) + '" height="' + f(h, 1) +
      '" fill="' + (fill || 'none') + '" stroke="' + (stroke || INK) + '" stroke-width="' + (sw || 2) + '"/>';
  }
  function circ(x, y, r, fill, stroke, w) {
    return '<circle cx="' + f(x, 1) + '" cy="' + f(y, 1) + '" r="' + f(r, 1) + '" fill="' + (fill || '#fff') +
      '" stroke="' + (stroke || INK) + '" stroke-width="' + (w || 2.2) + '"/>';
  }
  /* 销轴画法：外圈+内孔+中心线十字 */
  function pin(x, y, r, label, dx, dy) {
    r = r || 9;
    var s = circ(x, y, r, '#fff', INK, 2.4) + circ(x, y, r * 0.42, STEEL2, INK, 1.6);
    s += line(x - r - 7, y, x + r + 7, y, MUT, 0.8, '7 3 2 3') + line(x, y - r - 7, x, y + r + 7, MUT, 0.8, '7 3 2 3');
    if (label) s += text(x + (dx || r + 12), y + (dy || -r - 4), label, 15, INK, 'middle', true);
    return s;
  }
  /* 尺寸线：双箭头+界线 */
  function dimH(x1, x2, y, label) {
    var s = line(x1, y, x2, y, INK, 1);
    s += '<line x1="' + f(x1, 1) + '" y1="' + f(y, 1) + '" x2="' + f(x2, 1) + '" y2="' + f(y, 1) +
      '" stroke="' + INK + '" stroke-width="1" marker-start="url(#ard)" marker-end="url(#ard)"/>';
    s += line(x1, y - 6, x1, y + 6, INK, 1) + line(x2, y - 6, x2, y + 6, INK, 1);
    if (label) s += text((x1 + x2) / 2, y + 20, label, 13, INK);
    return s;
  }
  function dimV(x, y1, y2, label) {
    var s = '<line x1="' + f(x, 1) + '" y1="' + f(y1, 1) + '" x2="' + f(x, 1) + '" y2="' + f(y2, 1) +
      '" stroke="' + INK + '" stroke-width="1" marker-start="url(#ard)" marker-end="url(#ard)"/>';
    s += line(x - 6, y1, x + 6, y1, INK, 1) + line(x - 6, y2, x + 6, y2, INK, 1);
    if (label) s += '<text x="' + f(x + 16, 1) + '" y="' + f((y1 + y2) / 2, 1) +
      '" font-size="13" fill="' + INK + '" font-family="sans-serif" transform="rotate(-90 ' + f(x + 16, 1) + ' ' +
      f((y1 + y2) / 2, 1) + ')" text-anchor="middle">' + esc(label) + '</text>';
    return s;
  }
  /* 引出线标注 */
  function leader(x, y, tx, ty, label, anchor) {
    var mx = tx + (anchor === 'end' ? 8 : -8);
    return line(x, y, mx, ty - 4, MUT, 1) + circ(x, y, 2.2, MUT, MUT, 1) +
      text(tx, ty, label, 13, INK, anchor || 'start');
  }
  function projector(pts, w, h, padL, padR, padT, padB) {
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
    var minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    var sx = (w - padL - padR) / Math.max(1e-6, maxX - minX), sy = (h - padT - padB) / Math.max(1e-6, maxY - minY);
    var s = Math.min(sx, sy);
    var ox = padL + (w - padL - padR - s * (maxX - minX)) / 2, oy = h - padB - (h - padT - padB - s * (maxY - minY)) / 2;
    var fn = function (x, y) { return [ox + s * (x - minX), oy - s * (y - minY)]; };
    fn.scale = s;
    return fn;
  }
  /* 锥形箱型臂段：p1->p2，半高 w1->w2（画布坐标） */
  function beam(p1, p2, w1, w2, fill) {
    var dx = p2[0] - p1[0], dy = p2[1] - p1[1], L = Math.hypot(dx, dy) || 1;
    var nx = -dy / L, ny = dx / L;
    var pts = [[p1[0] + nx * w1, p1[1] + ny * w1], [p2[0] + nx * w2, p2[1] + ny * w2],
               [p2[0] - nx * w2, p2[1] - ny * w2], [p1[0] - nx * w1, p1[1] - ny * w1]];
    var s = poly(pts, fill || 'url(#boomg)', INK, 2.4);
    // 腹板加强筋线
    for (var i = 1; i <= 3; i++) {
      var t = i / 4, cx = p1[0] + dx * t, cy = p1[1] + dy * t, ww = w1 + (w2 - w1) * t;
      s += line(cx + nx * ww, cy + ny * ww, cx - nx * ww, cy - ny * ww, MUT, 0.9);
    }
    return s;
  }
  /* 油缸：B 缸筒端耳环 -> A 活塞杆端耳环（画布坐标），缸筒粗、杆细、端盖/导向套 */
  function cylinderDraw(B, A, borePx) {
    var dx = A[0] - B[0], dy = A[1] - B[1], L = Math.hypot(dx, dy) || 1;
    var ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    var barrelEnd = [B[0] + dx * 0.58, B[1] + dy * 0.58];
    var s = '';
    // 活塞杆（镀铬）
    var rodW = borePx * 0.34;
    s += poly([[barrelEnd[0] + nx * rodW, barrelEnd[1] + ny * rodW], [A[0] + nx * rodW * 0.8, A[1] + ny * rodW * 0.8],
               [A[0] - nx * rodW * 0.8, A[1] - ny * rodW * 0.8], [barrelEnd[0] - nx * rodW, barrelEnd[1] - ny * rodW]],
              '#e9eef2', INK, 2);
    // 缸筒
    var bw = borePx / 2;
    s += poly([[B[0] + nx * bw, B[1] + ny * bw], [barrelEnd[0] + nx * bw, barrelEnd[1] + ny * bw],
               [barrelEnd[0] - nx * bw, barrelEnd[1] - ny * bw], [B[0] - nx * bw, B[1] - ny * bw]],
              'url(#steel)', INK, 2.4);
    // 端盖与导向套
    [0.04, 0.52].forEach(function (t) {
      var cx = B[0] + dx * t, cy = B[1] + dy * t;
      s += line(cx + nx * (bw + 2), cy + ny * (bw + 2), cx - nx * (bw + 2), cy - ny * (bw + 2), INK, 3);
    });
    // 油口
    var px = B[0] + dx * 0.12, py = B[1] + dy * 0.12;
    s += line(px + nx * bw, py + ny * bw, px + nx * (bw + 12), py + ny * (bw + 12), INK, 3);
    s += circ(px + nx * (bw + 14), py + ny * (bw + 14), 4, '#fff', INK, 1.6);
    // 耳环
    s += line(B[0] - ux * 16, B[1] - uy * 16, B[0] + ux * 6, B[1] + uy * 6, INK, 7);
    s += line(A[0] + ux * 16, A[1] + uy * 16, A[0] - ux * 6, A[1] - uy * 6, INK, 6);
    return s;
  }
  /* 甲板与海面 */
  function deck(P, x1, x2, y) {
    var a = P(x1, y), b = P(x2, y), s = line(a[0], a[1], b[0], b[1], INK, 2.6);
    for (var x = a[0] + 8; x < b[0]; x += 30) s += line(x, a[1], x - 11, a[1] + 11, MUT, 1);
    // 舷墙
    var bw = P(x2 - 0.15, y);
    s += line(bw[0], bw[1], bw[0], bw[1] - 26, INK, 2.2) + line(bw[0] - 4, bw[1] - 26, bw[0] + 8, bw[1] - 26, INK, 2.2);
    return s;
  }
  /* 吊钩组+吊重 */
  function hookLoad(x, tipY, hookY, p, showLoad) {
    var s = '';
    // 吊钩组侧板（梯形）
    s += poly([[x - 20, hookY], [x + 20, hookY], [x + 13, hookY + 52], [x - 13, hookY + 52]], 'url(#steel)', INK, 2.4);
    s += circ(x, hookY + 24, 13, '#fff', INK, 2) + circ(x, hookY + 24, 4.5, STEEL2, INK, 1.4);
    // 吊钩
    s += '<path d="M ' + f(x, 1) + ' ' + f(hookY + 52, 1) + ' L ' + f(x, 1) + ' ' + f(hookY + 70, 1) +
      ' q 24 3 19 27 q -4 21 -28 17" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linecap="round"/>';
    if (showLoad !== false) {
      var ly = hookY + 118;
      s += line(x, hookY + 92, x - 52, ly, INK, 1.8) + line(x, hookY + 92, x + 52, ly, INK, 1.8);
      s += rect(x - 58, ly, 116, 44, '#f3e2c7', INK, 2.4);
      s += line(x - 58, ly + 14, x + 58, ly + 14, MUT, 1) + line(x - 58, ly + 30, x + 58, ly + 30, MUT, 1);
      s += text(x, ly + 28, 'SWL ' + f(p.swl, 1) + ' t', 14, RED, 'middle', true);
    }
    return s;
  }

  /*
   * 整机侧面轮廓（折臂/伸缩）。世界坐标：回转中心 x=0，甲板 y=0。
   * opts: {radius, tipHeight, stowed} 返回 {svg, P, O, E, T, B, A, deckY}
   */
  function craneSilhouette(p, opts) {
    opts = opts || {};
    var R = Math.max(3, n(opts.radius != null ? opts.radius : p.radius, 10));
    var telescopic = String(p.type || '').indexOf('伸缩') >= 0;
    var baseD = Math.max(1.2, n(p.baseD, 2780) / 1000);
    var pedH = 2.6, platY = pedH + 0.55, towerTop = platY + 3.1;
    var O = [0.55, towerTop - 0.35];               // 主臂铰点
    var tipH = opts.tipHeight != null ? opts.tipHeight : Math.max(towerTop + 1.2, Math.min(16, 4 + R * 0.62));
    var T = [R, tipH];
    var E = null;
    if (!telescopic && !opts.stowed) {
      // 两段折臂：主臂/前臂等长二连杆，肘部向上
      var d = Math.hypot(T[0] - O[0], T[1] - O[1]);
      var Lm = Math.max(d * 0.56, 3), Lf = Math.max(d * 0.56, 3);
      var a = (Lm * Lm - Lf * Lf + d * d) / (2 * d), h = Math.sqrt(Math.max(0.1, Lm * Lm - a * a));
      var ux = (T[0] - O[0]) / d, uy = (T[1] - O[1]) / d;
      E = [O[0] + a * ux - h * uy, O[1] + a * uy + h * ux];
      if (E[1] < O[1] + 0.8) E = [O[0] + a * ux + h * uy, O[1] + a * uy - h * ux];
    }
    var xMin = -4.6, xMax = Math.max(R + 2.2, 8);
    var yMax = Math.max(tipH, E ? E[1] : 0, towerTop) + 1.6;
    var P = projector([[xMin, -1.5], [xMax, yMax]], 920, 520, 56, 56, 52, 64);
    var s = deck(P, xMin, xMax, 0);
    // 基柱（锥形圆筒+法兰+加强筋）
    var b0 = P(-baseD / 2 - 0.25, 0), b1 = P(baseD / 2 + 0.25, 0);
    var t0 = P(-baseD / 2, pedH), t1 = P(baseD / 2, pedH);
    s += poly([b0, b1, t1, t0], 'url(#steel)', INK, 2.6);
    s += rect(b0[0] - 8, b0[1] - 9, (b1[0] - b0[0]) + 16, 9, STEEL2, INK, 2);
    for (var i = 0; i < 9; i++) {
      var fx = b0[0] + 8 + i * ((b1[0] - b0[0] - 16) / 8);
      s += circ(fx, b0[1] - 4.5, 2.4, INK, INK, 1);
    }
    [-0.8, 0, 0.8].forEach(function (k) {
      var gx = P(k * baseD / 2, 0), gt = P(k * baseD / 2.6, pedH * 0.55);
      s += line(gx[0], gx[1] - 9, gt[0], gt[1], MUT, 1.2);
    });
    // 回转支承（内外圈+滚珠示意+螺栓）
    var sr0 = P(-baseD / 2 - 0.32, pedH), sr1 = P(baseD / 2 + 0.32, platY);
    s += rect(sr0[0], sr1[1], sr1[0] - sr0[0], sr0[1] - sr1[1], '#f3e2c7', INK, 2.4);
    var midY = (sr0[1] + sr1[1]) / 2;
    s += line(sr0[0], midY, sr1[0], midY, MUT, 1);
    for (var j = 0; j < 11; j++) {
      var bx = sr0[0] + 12 + j * ((sr1[0] - sr0[0] - 24) / 10);
      s += circ(bx, midY, 4.6, '#fff', DARK, 1.4);
    }
    // 回转平台+机房+配重+驾驶室
    var pl0 = P(-3.4, platY), pl1 = P(1.7, platY + 0.42);
    s += rect(pl0[0], pl1[1], pl1[0] - pl0[0], pl0[1] - pl1[1], STEEL2, INK, 2.4);
    var mh0 = P(-3.3, platY + 0.42), mh1 = P(-0.7, platY + 2.15);
    s += rect(mh0[0], mh1[1], mh1[0] - mh0[0], mh0[1] - mh1[1], 'url(#steel)', INK, 2.4);
    for (var v = 0; v < 4; v++) { // 机房百叶
      var vy = mh1[1] + 16 + v * 15;
      s += line(mh0[0] + 12, vy, mh0[0] + 74, vy, MUT, 1.6);
    }
    s += rect(mh0[0] - 16, mh1[1] + 22, 16, mh0[1] - mh1[1] - 40, DARK, INK, 2); // 配重
    // 塔身（A 架式双立柱+横梁）与驾驶室
    var tw0 = P(-0.55, platY + 0.42), tw1 = P(1.05, towerTop);
    s += poly([[tw0[0], tw0[1]], [P(1.35, platY + 0.42)[0], tw0[1]], [tw1[0] + 20, tw1[1]], [tw1[0] - 34, tw1[1]]],
              'url(#steel)', INK, 2.4);
    var cab = P(1.15, platY + 1.55);
    s += poly([[cab[0], cab[1] + 52], [cab[0] + 48, cab[1] + 52], [cab[0] + 54, cab[1] + 6], [cab[0] + 6, cab[1]]],
              '#cfe4f2', INK, 2.2);
    s += line(cab[0] + 10, cab[1] + 10, cab[0] + 50, cab[1] + 13, MUT, 1.2);
    var o = P(O[0], O[1]), t = P(T[0], T[1]);
    var A = null, B = P(0.95, platY + 0.55);
    if (opts.stowed) {
      // 搁置：主臂低仰角、前臂折回，落在支座上
      var supX = Math.max(4, n(p.stowSupportDist, 10) * 0.82);
      var supTop = [supX, 2.5];
      var tipS = [supX + 3.4, 2.05];
      var eS = [supX - 2.6, 3.15];
      s += beam(o, P(eS[0], eS[1]), 30, 21);
      s += beam(P(eS[0], eS[1]), P(tipS[0], tipS[1]), 20, 12);
      A = P(O[0] + (eS[0] - O[0]) * 0.52, O[1] + (eS[1] - O[1]) * 0.52 - 0.55);
      s += cylinderDraw(B, A, 30);
      // 搁置支座（A 字架+鞍座+销）
      var sp = P(supX, 0), spt = P(supTop[0], supTop[1]);
      s += poly([[sp[0] - 52, sp[1]], [sp[0] + 52, sp[1]], [spt[0] + 15, spt[1]], [spt[0] - 15, spt[1]]],
                '#f3e2c7', INK, 2.4);
      s += line(sp[0] - 40, sp[1] - 8, spt[0] + 8, spt[1] + 26, MUT, 1.4);
      s += line(sp[0] + 40, sp[1] - 8, spt[0] - 8, spt[1] + 26, MUT, 1.4);
      s += rect(sp[0] - 62, sp[1] - 8, 124, 8, STEEL2, INK, 2);
      s += pin(spt[0], spt[1] - 6, 9, '搁置销', 0, -20);
      s += pin(o[0], o[1], 11, '铰点', -6, -22);
      s += pin(P(eS[0], eS[1])[0], P(eS[0], eS[1])[1], 10);
      return { svg: s, P: P, O: o, E: P(eS[0], eS[1]), T: P(tipS[0], tipS[1]), B: B, A: A,
               deckY: P(0, 0)[1], sup: spt, supBase: sp, R: R, telescopic: telescopic };
    }
    if (telescopic) {
      // 多节伸缩臂：4 节嵌套，节间台阶
      var secs = [[0, 0.42, 27], [0.38, 0.66, 22], [0.62, 0.85, 17], [0.82, 1, 12]];
      secs.forEach(function (sec) {
        var p1 = [o[0] + (t[0] - o[0]) * sec[0], o[1] + (t[1] - o[1]) * sec[0]];
        var p2 = [o[0] + (t[0] - o[0]) * sec[1], o[1] + (t[1] - o[1]) * sec[1]];
        s += beam(p1, p2, sec[2], sec[2] * 0.92);
      });
      A = [o[0] + (t[0] - o[0]) * 0.34, o[1] + (t[1] - o[1]) * 0.34 + 34];
      s += cylinderDraw(B, A, 32);
    } else {
      var e = P(E[0], E[1]);
      s += beam(o, e, 34, 24);
      s += beam(e, t, 23, 12);
      // 变幅油缸 B->主臂下缘 A；折臂油缸 主臂上缘->前臂
      A = [o[0] + (e[0] - o[0]) * 0.55, o[1] + (e[1] - o[1]) * 0.55 + 30];
      s += cylinderDraw(B, A, 30);
      var c1 = [o[0] + (e[0] - o[0]) * 0.78, o[1] + (e[1] - o[1]) * 0.78 - 26];
      var c2 = [e[0] + (t[0] - e[0]) * 0.3, e[1] + (t[1] - e[1]) * 0.3 - 20];
      s += cylinderDraw(c1, c2, 22);
      s += pin(e[0], e[1], 11);
    }
    // 钢丝绳：绞车->沿臂->臂端滑轮->吊钩
    var winch = P(-1.55, platY + 2.3);
    s += circ(winch[0], winch[1] - 14, 17, STEEL2, INK, 2.2) + circ(winch[0], winch[1] - 14, 6, '#fff', INK, 1.6);
    var ropePts = telescopic ? [winch, [o[0] - 6, o[1] - 30], [t[0] - 4, t[1] - 14]]
      : [winch, [o[0] - 6, o[1] - 34], [P(E[0], E[1])[0], P(E[0], E[1])[1] - 26], [t[0] - 4, t[1] - 14]];
    for (var rp = 0; rp < ropePts.length - 1; rp++)
      s += line(ropePts[rp][0], ropePts[rp][1] - (rp === 0 ? 14 : 0), ropePts[rp + 1][0], ropePts[rp + 1][1], INK, 1.7);
    // 臂端滑轮
    s += circ(t[0], t[1], 15, '#fff', INK, 2.4) + circ(t[0], t[1], 5, STEEL2, INK, 1.4);
    var deckY = P(0, 0)[1];
    var hookY = Math.min(deckY - 208, t[1] + 118);
    s += line(t[0], t[1] + 12, t[0], hookY, INK, 1.9);
    if (Math.round(n(p.falls, 1)) > 1) s += line(t[0] - 13, t[1] + 12, t[0] - 13, hookY, INK, 1.4);
    s += hookLoad(t[0], t[1], hookY, p, true);
    s += pin(o[0], o[1], 11);
    return { svg: s, P: P, O: o, E: E ? P(E[0], E[1]) : null, T: t, B: B, A: A,
             deckY: deckY, hookY: hookY, R: R, telescopic: telescopic, towerTop: towerTop };
  }

  /* 1) 起升机构简图 */
  function hoistSVG(p, r) {
    var W = 920, H = 520, ho = (r && r.hoist) || {};
    var mq = Math.max(1, Math.round(n(p.falls, 1)));
    var s = svgOpen(W, H, '起升机构简图（倍率 mq=' + mq + '）');
    // 绞车：马达+减速机+卷筒（侧视圆+法兰+绳槽）
    var dx = 168, dy = 322, dr = 86;
    s += rect(52, 118, 232, 66, '#fff4e0', INK, 2.4);
    s += text(168, 146, '起升马达 ×' + f(p.motorCount, 0) + ' + 减速机 i=' + f(p.gearRatio, 0), 13, INK, 'middle', true);
    s += text(168, 170, 'Δp=' + f(p.motorDp, 0) + ' bar，V=' + f(p.hoistSpeed, 1) + ' m/min', 13, MUT);
    s += line(168, 184, 168, dy - dr, MUT, 2, '6 4');
    s += poly([[dx - 78, dy + dr + 34], [dx + 78, dy + dr + 34], [dx + 24, dy + 10], [dx - 24, dy + 10]], STEEL2, INK, 2.2);
    s += circ(dx, dy, dr, 'url(#steel)', INK, 2.8);
    s += circ(dx, dy, dr - 13, 'none', MUT, 1.4);
    for (var i = 0; i < 5; i++) s += circ(dx, dy, dr - 24 - i * 11, 'none', MUT, 0.9);
    s += circ(dx, dy, 15, STEEL2, INK, 2.2) + circ(dx, dy, 6, '#fff', INK, 1.6);
    s += text(dx, dy + dr + 60, '卷筒 Dj=' + f(p.drumDia, 0) + ' mm，' + f(p.drumLayers, 0) + ' 层', 14, INK, 'middle', true);
    s += text(dx, dy + dr + 84, 'M=' + f(ho.drumTorque_Nm, 0) + ' N·m，n=' + f(ho.drumSpeed_rpm, 2) + ' r/min', 13, MUT);
    // 导向滑轮（带绳槽与支架）
    var gx = 452, gy = 168, gr = 52;
    s += poly([[gx - 16, gy - gr - 34], [gx + 16, gy - gr - 34], [gx + 10, gy], [gx - 10, gy]], STEEL2, INK, 2);
    s += circ(gx, gy, gr, '#fff', INK, 2.8) + circ(gx, gy, gr - 10, 'none', MUT, 1.6);
    s += circ(gx, gy, 11, STEEL2, INK, 2) + circ(gx, gy, 4.5, '#fff', INK, 1.4);
    for (var k = 0; k < 6; k++) {
      var ang = k * Math.PI / 3;
      s += circ(gx + Math.cos(ang) * (gr - 24), gy + Math.sin(ang) * (gr - 24), 6, STEEL, MUT, 1.2);
    }
    s += leader(gx - 30, gy - 40, gx - 118, 84, '导向滑轮 ×' + f(p.guideSheaves, 0) + '，η=' + f(p.sheaveEta, 2), 'middle');
    // 臂端定滑轮
    var tx = 716, ty = 150, tr = 48;
    s += poly([[tx - 16, ty - tr - 34], [tx + 16, ty - tr - 34], [tx + 10, ty], [tx - 10, ty]], STEEL2, INK, 2);
    s += circ(tx, ty, tr, '#fff', INK, 2.8) + circ(tx, ty, tr - 10, 'none', MUT, 1.6);
    s += circ(tx, ty, 11, STEEL2, INK, 2) + circ(tx, ty, 4.5, '#fff', INK, 1.4);
    for (var k2 = 0; k2 < 6; k2++) {
      var ang2 = k2 * Math.PI / 3 + 0.4;
      s += circ(tx + Math.cos(ang2) * (tr - 22), ty + Math.sin(ang2) * (tr - 22), 6, STEEL, MUT, 1.2);
    }
    s += leader(tx + 34, ty - 36, tx + 86, 84, '臂端定滑轮 D=' + f(p.sheaveDia, 0) + ' mm', 'middle');
    // 钢丝绳走向
    s += line(dx + dr * 0.72, dy - dr * 0.72, gx - gr * 0.72, gy + gr * 0.72, INK, 2);
    s += line(gx + gr * 0.72, gy - gr * 0.72, tx - tr * 0.72, ty - tr * 0.72, INK, 2);
    var hookY = 316, spread = Math.min(140, 36 * mq);
    for (var m = 0; m < mq; m++) {
      var fx = mq === 1 ? tx : tx - spread / 2 + spread * m / (mq - 1);
      s += line(fx, ty + tr * 0.9, fx, hookY, INK, 2);
    }
    s += hookLoad(tx, ty, hookY, p, true);
    s += line(tx + 82, hookY + 118, tx + 82, hookY + 168, RED, 2.6, null, 'ar');
    s += text(tx + 100, hookY + 148, 'Q0=' + f(ho.Q0_kN, 0) + ' kN', 13, RED, 'start', true);
    // 绳参数标注（引出线，不与滑轮重叠）
    s += leader((gx + tx) / 2, 112, (gx + tx) / 2, 66,
      '钢丝绳 ds=' + f(p.ropeDia, 0) + ' mm，Smax=' + f(ho.Smax_kN, 0) + ' kN', 'middle');
    s += text((gx + tx) / 2, 88, '破断拉力 ' + f(p.ropeBreaking, 0) + ' kN，安全系数 ' + f(ho.ropeSafetyActual, 2), 13, MUT);
    s += text(168, 84, '起升高度 Hmax=' + f(p.liftHeight, 0) + ' m', 13, MUT);
    s += '</svg>';
    return s;
  }

  /* 2) 臂架/油缸几何：整机轮廓 + 铰点 O/A/B + 仰角/幅度尺寸 */
  function geometrySVG(p, r) {
    var W = 920, H = 520;
    var alpha = r && r.geo ? n(r.geo.alphaAtMax_deg, 0) : 0;
    var c = craneSilhouette(p, {});
    var s = svgOpen(W, H, '臂架 / 油缸几何示意图（' + (c.telescopic ? '伸缩臂' : '折臂') +
      '，Tmax 位置 α=' + f(alpha, 0) + '°）') + c.svg;
    // 铰点标注
    s += pin(c.O[0], c.O[1], 11);
    s += leader(c.O[0] - 8, c.O[1] + 4, c.O[0] - 76, c.O[1] - 26, 'O', 'middle');
    s += pin(c.A[0], c.A[1], 9, 'A', 20, 22);
    s += pin(c.B[0], c.B[1], 9);
    s += leader(c.B[0] + 6, c.B[1] + 6, c.B[0] + 52, c.B[1] + 44, 'B', 'middle');
    if (c.E) s += leader(c.E[0], c.E[1] - 14, c.E[0] - 30, c.E[1] - 52, '折臂铰点', 'middle');
    // 主臂仰角弧（以 O 为圆心）
    var target = c.E || c.T;
    var ang = Math.atan2(-(target[1] - c.O[1]), target[0] - c.O[0]);
    var arcR = 96;
    s += line(c.O[0], c.O[1], c.O[0] + arcR + 26, c.O[1], MUT, 1, '7 3 2 3');
    s += '<path d="M ' + f(c.O[0] + arcR, 1) + ' ' + f(c.O[1], 1) + ' A ' + arcR + ' ' + arcR + ' 0 0 0 ' +
      f(c.O[0] + arcR * Math.cos(ang), 1) + ' ' + f(c.O[1] - arcR * Math.sin(ang), 1) +
      '" fill="none" stroke="' + BLUE + '" stroke-width="1.8"/>';
    var alphaWork = ang * 180 / Math.PI;
    s += text(c.O[0] + (arcR + 34) * Math.cos(ang / 2), c.O[1] - (arcR + 34) * Math.sin(ang / 2) + 5,
      'α=' + f(alphaWork, 0) + '°', 15, BLUE, 'middle', true);
    // 幅度尺寸
    var dimY = c.deckY + 38;
    s += line(c.T[0], c.hookY + 170, c.T[0], dimY, MUT, 0.9, '5 4');
    s += line(0, 0, 0, 0, MUT, 0); // 占位保持结构
    var x0 = c.P(0, 0)[0];
    s += line(x0, c.deckY + 8, x0, dimY + 6, MUT, 0.9, '5 4');
    s += dimH(x0, c.T[0], dimY, '幅度 R=' + f(p.radius, 2) + ' m');
    // 引出标注
    s += leader((c.B[0] + c.A[0]) / 2, (c.B[1] + c.A[1]) / 2, c.B[0] + 196, c.B[1] - 118,
      (p.cylName || '油缸') + ' Tmax=' + (r && r.geo ? f(r.geo.thrustMax_kN, 0) : '—') + ' kN', 'start');
    s += text(c.B[0] + 196, c.B[1] - 96, '力臂 h=' + (r && r.geo ? f(r.geo.armAtMax_m, 2) : '—') + ' m', 13, MUT, 'start');
    s += leader(c.T[0], c.T[1], c.T[0] + 44, c.T[1] - 34, '吊点', 'start');
    s += '</svg>';
    return s;
  }

  /* 3) 油缸受力：真实油缸剖面（缸筒剖面线/活塞/杆/耳环/油口） */
  function cylinderSVG(p, r) {
    var W = 920, H = 520, cy = (r && r.cyl) || {};
    var s = svgOpen(W, H, '油缸受力简图（' + (p.cylName || '控制油缸') + '，' + f(p.cylCount, 0) + ' 缸）');
    var y = 238, x0 = 196, x1 = 566, x2 = 748;
    var boreH = 124, rodH = Math.max(36, boreH * n(p.cylRod, 250) / Math.max(1, n(p.cylBore, 320)));
    var wall = 13;
    // 缸筒剖面：上下壁剖面线，内腔留白
    s += rect(x0, y - boreH / 2, x1 - x0, wall, 'url(#hatch)', INK, 2.2);
    s += rect(x0, y + boreH / 2 - wall, x1 - x0, wall, 'url(#hatch)', INK, 2.2);
    s += rect(x0, y - boreH / 2, 30, boreH, 'url(#hatch)', INK, 2.2);          // 缸底
    s += rect(x1 - 34, y - boreH / 2, 34, boreH, 'url(#hatch)', INK, 2.2);      // 导向套
    s += rect(x0 + 30, y - boreH / 2 + wall, x1 - x0 - 64, boreH - 2 * wall, '#f7fafc', 'none', 0);
    // 活塞
    var px = x1 - 92;
    s += rect(px, y - boreH / 2 + wall, 40, boreH - 2 * wall, STEEL2, INK, 2.2);
    s += line(px + 12, y - boreH / 2 + wall, px + 12, y + boreH / 2 - wall, MUT, 1.4);
    s += line(px + 28, y - boreH / 2 + wall, px + 28, y + boreH / 2 - wall, MUT, 1.4);
    // 活塞杆
    s += rect(px + 40, y - rodH / 2, x2 - px - 40, rodH, '#e9eef2', INK, 2.2);
    s += line(px + 40, y - rodH / 2 + 7, x2, y - rodH / 2 + 7, MUT, 1);
    // 油口
    [[x0 + 52, -1], [x1 - 52, -1]].forEach(function (pt) {
      s += rect(pt[0] - 8, y - boreH / 2 - 22, 16, 22, STEEL2, INK, 1.8);
      s += circ(pt[0], y - boreH / 2 - 28, 6, '#fff', INK, 1.6);
    });
    s += text(x0 + 52, y - boreH / 2 - 44, '油口', 12, MUT);
    s += text(x1 - 52, y - boreH / 2 - 44, '油口', 12, MUT);
    // 耳环（双耳+销孔）
    s += poly([[x0, y - 34], [x0 - 58, y - 20], [x0 - 58, y + 20], [x0, y + 34]], 'url(#steel)', INK, 2.4);
    s += poly([[x2, y - 28], [x2 + 54, y - 17], [x2 + 54, y + 17], [x2, y + 28]], 'url(#steel)', INK, 2.4);
    s += pin(x0 - 42, y, 13, 'B', -4, -30);
    s += pin(x2 + 38, y, 12, 'A', 4, -28);
    // 中心线
    s += line(56, y, W - 56, y, MUT, 0.9, '12 4 2 4');
    // 推力箭头
    s += line(58, y - 52, 128, y - 52, RED, 3.4, null, 'ar');
    s += line(W - 58, y - 52, W - 128, y - 52, RED, 3.4, null, 'ar');
    s += text(92, y - 66, 'T/缸', 14, RED, 'middle', true);
    s += text(W - 92, y - 66, 'T/缸', 14, RED, 'middle', true);
    var thrust = r && r.thrustUsed != null ? r.thrustUsed : (r && r.geo ? r.geo.thrustMax_kN : 0);
    s += text(W / 2, 86, '采用推力 T=' + f(thrust, 0) + ' kN（合计），单缸 ' +
      f(thrust / Math.max(1, n(p.cylCount, 1)), 0) + ' kN', 16, RED, 'middle', true);
    s += text(W / 2, 112, '工作压力 ' + f(cy.workingPressure_bar, 0) + ' bar / 设计压力 ' + f(p.cylDesignP, 0) + ' bar', 14, MUT);
    // 缸径/杆径尺寸（带箭头）
    s += dimV(x0 + 120, y - boreH / 2 + wall, y + boreH / 2 - wall, '缸径 D=' + f(p.cylBore, 0) + ' mm');
    s += dimV(x1 + 104, y - rodH / 2, y + rodH / 2, '杆径 d=' + f(p.cylRod, 0) + ' mm');
    s += leader(px + 20, y + 30, px - 66, y + boreH / 2 + 44, '活塞', 'middle');
    s += leader(x0 + 170, y - boreH / 2 + 6, x0 + 170, y - boreH / 2 - 44, '缸筒（剖面）', 'middle');
    s += leader(x1 + 150, y - rodH / 2, x1 + 190, y - boreH / 2 - 44, '活塞杆', 'middle');
    // 屈曲长度尺寸
    var dimY = y + boreH / 2 + 74;
    s += dimH(x0 - 42, x2 + 38, dimY,
      '屈曲计算长度 μL=' + f(n(p.cylMu, 1) * n(p.cylBuckleL, 0), 0) + ' mm（μ=' + f(p.cylMu, 2) + '，L=' + f(p.cylBuckleL, 0) + ' mm）');
    s += text(W / 2, dimY + 48, '屈曲临界载荷（合计）Pk=' + f(cy.bucklingLoadTotal_kN, 0) +
      ' kN，安全系数 ' + f(cy.bucklingSafety, 2) + '（要求 ≥' + f(p.cylBuckleReq, 2) + '）', 13, INK);
    s += '</svg>';
    return s;
  }

  /* 4) 载荷与倾覆力矩：整机轮廓 + Gp/H/M + 支承剖面小图 */
  function slewSVG(p, r) {
    var W = 920, H = 520, sw = (r && r.slew) || {};
    var c = craneSilhouette(p, {});
    var s = svgOpen(W, H, '载荷与倾覆力矩示意图（回转机构）') + c.svg;
    var x0 = c.P(0, 0)[0], platY = c.P(0, 3.15)[1];
    // Gp 箭头（回转中心右侧）
    s += line(x0 + 128, platY - 140, x0 + 128, platY - 40, RED, 3.4, null, 'ar');
    s += text(x0 + 142, platY - 92, 'Gp=' + f(sw.verticalForce_kN, 0) + ' kN', 14, RED, 'start', true);
    // H 箭头（支承处）
    s += line(x0 + 30, platY + 16, x0 + 138, platY + 16, BLUE, 3.2, null, 'arb');
    s += text(x0 + 150, platY + 21, 'H=' + f(sw.horizontalForce_kN, 0) + ' kN', 14, BLUE, 'start', true);
    // 倾覆力矩弧
    var mc = [x0, platY + 26];
    s += '<path d="M ' + f(mc[0] - 104, 1) + ' ' + f(mc[1] + 34, 1) + ' A 112 112 0 0 1 ' +
      f(mc[0] + 96, 1) + ' ' + f(mc[1] + 56, 1) + '" fill="none" stroke="' + RED + '" stroke-width="3.2" marker-end="url(#ar)"/>';
    s += text(168, c.deckY + 40, '倾覆力矩 M=' + f(sw.overturnMoment_kNm, 0) + ' kN·m', 15, RED, 'middle', true);
    // 风
    var tip = c.T;
    s += line(96, 78, 216, 78, BLUE, 2.6, null, 'arb');
    s += line(76, 106, 196, 106, BLUE, 2.6, null, 'arb');
    s += text(156, 62, '风 q=' + f(p.slewWindP, 0) + ' Pa', 13, BLUE);
    // 载荷箭头
    s += line(tip[0] + 74, c.hookY + 118, tip[0] + 74, c.hookY + 168, RED, 2.8, null, 'ar');
    s += text(tip[0] + 92, c.hookY + 148, 'φh·Q', 13, RED, 'start', true);
    // 幅度尺寸
    var dimY = c.deckY + 38;
    s += line(tip[0], c.hookY + 170, tip[0], dimY, MUT, 0.9, '5 4');
    s += line(x0, c.deckY + 8, x0, dimY + 6, MUT, 0.9, '5 4');
    s += dimH(x0, tip[0], dimY, '幅度 R=' + f(p.radius, 2) + ' m');
    s += text(W - 138, 66, '横倾 ' + f(p.slewHeel, 1) + '° / 纵倾 ' + f(p.slewTrim, 1) + '°', 13, MUT);
    s += text(W - 138, 90, 'β=' + f(sw.tiltAngle_deg, 2) + '°', 13, MUT);
    s += leader(x0 - 78, platY + 10, 118, platY + 66, '回转支承 d0=' + f(p.slewRaceDia, 2) + ' m', 'middle');
    s += '</svg>';
    return s;
  }

  /* 5) 截面剖面图：剖面线+中心线+尺寸箭头 */
  function sectionPanel(p, pre, name, x0, y0, w, h) {
    var type = p[pre + 'SecType'] || 'box';
    var s = text(x0 + w / 2, y0 + 20, name, 15, INK, 'middle', true);
    var cx = x0 + w / 2, cy = y0 + h / 2 - 6;
    if (type === 'tube' || type === 'solidRound') {
      var D = Math.max(1, n(p[pre + 'D'])), t = n(p[pre + 'T']);
      var Rr = Math.min(w - 56, h - 128) / 2;
      if (type === 'tube' && D > 0) {
        var ri = Math.max(8, Rr - Math.max(6, Rr * 2 * t / D));
        s += circ(cx, cy, Rr, 'url(#hatch)', INK, 2.6);
        s += circ(cx, cy, ri, '#fff', INK, 2.2);
        s += leader(cx + Rr * 0.72, cy - Rr * 0.72, cx + Rr * 0.4, y0 + 44, 't=' + f(t, 0), 'middle');
        s += text(cx, y0 + h - 18, 'D=' + f(D, 0) + ' mm，t=' + f(t, 0) + ' mm', 13, MUT);
      } else {
        s += circ(cx, cy, Rr, 'url(#hatch)', INK, 2.6);
        s += text(cx, y0 + h - 18, 'd=' + f(D, 0) + ' mm（实心圆）', 13, MUT);
      }
      s += line(cx - Rr - 14, cy, cx + Rr + 14, cy, MUT, 0.9, '10 4 2 4');
      s += line(cx, cy - Rr - 14, cx, cy + Rr + 14, MUT, 0.9, '10 4 2 4');
      s += dimH(cx - Rr, cx + Rr, cy + Rr + 24, f(D, 0));
      return s;
    }
    var b = Math.max(1, n(p[pre + 'B'])), hh = Math.max(1, n(p[pre + 'H']));
    var scale = Math.min((w - 84) / b, (h - 168) / hh);
    var bw = b * scale, bh = hh * scale, x = cx - bw / 2, y = cy - bh / 2;
    if (type === 'box') {
      var tt = n(p[pre + 'Tt']), tb = n(p[pre + 'Tb']), ts = n(p[pre + 'Ts']);
      var iT = Math.max(6, tt * scale), iB = Math.max(6, tb * scale), iS = Math.max(6, ts * scale);
      s += rect(x, y, bw, iT, 'url(#hatch)', INK, 2.4);
      s += rect(x, y + bh - iB, bw, iB, 'url(#hatch)', INK, 2.4);
      s += rect(x, y + iT, iS, bh - iT - iB, 'url(#hatch)', INK, 2.4);
      s += rect(x + bw - iS, y + iT, iS, bh - iT - iB, 'url(#hatch)', INK, 2.4);
      s += text(cx, y0 + h - 38, 'b=' + f(b, 0) + '，h=' + f(hh, 0) + ' mm', 13, MUT);
      s += text(cx, y0 + h - 16, '翼缘 ' + f(tt, 0) + '/' + f(tb, 0) + '，腹板 ' + f(ts, 0) + ' mm', 13, MUT);
    } else {
      s += rect(x, y, bw, bh, 'url(#hatch)', INK, 2.4);
      s += text(cx, y0 + h - 18, 'b=' + f(b, 0) + '，h=' + f(hh, 0) + ' mm（矩形）', 13, MUT);
    }
    s += line(cx, y - 14, cx, y + bh + 14, MUT, 0.9, '10 4 2 4');
    s += line(x - 14, cy, x + bw + 14, cy, MUT, 0.9, '10 4 2 4');
    s += dimH(x, x + bw, y + bh + 24, f(b, 0));
    s += dimV(x + bw + 24, y, y + bh, f(hh, 0));
    return s;
  }
  function sectionSVG(p) {
    var W = 920, H = 470, pw = W / 4;
    var s = svgOpen(W, H, '结构截面剖面图（尺寸随参数）');
    s += sectionPanel(p, 'tower', '塔身 2.5', 0, 40, pw, H - 50);
    s += sectionPanel(p, 'front', '前臂架 2.6', pw, 40, pw, H - 50);
    s += sectionPanel(p, 'main', '主臂架 2.7', pw * 2, 40, pw, H - 50);
    s += sectionPanel(p, 'base', '基柱 2.8', pw * 3, 40, pw, H - 50);
    s += '</svg>';
    return s;
  }

  /* 6) 搁置状态：整机搁置轮廓 + 支座 + 风/加速度 */
  function stowedSVG(p, r) {
    var W = 920, H = 520;
    var tilt = n(p.stowTilt, 30);
    var c = craneSilhouette(p, { stowed: true, radius: Math.max(8, n(p.stowSupportDist, 10)) });
    var s = svgOpen(W, H, '搁置状态示意图（工况Ⅲ）') + c.svg;
    var so = r && r.phase3 && r.phase3.stowed ? r.phase3.stowed.support : null;
    s += text(c.supBase[0], c.deckY + 34, '支座反力 R=' + (so ? f(so.supportReaction_kN, 0) : '—') + ' kN', 14, INK, 'middle', true);
    s += leader(c.E[0] + 90, c.E[1] + 26, c.E[0] + 90, 84, '臂架（搁置，绑扎固定）', 'middle');
    // 风
    for (var i = 0; i < 3; i++) s += line(96, 96 + i * 32, 272, 96 + i * 32, BLUE, 2.6, null, 'arb');
    s += text(184, 76, '搁置风 v=' + f(p.stowWindSpeed, 0) + ' m/s', 14, BLUE, 'middle', true);
    s += text(184, 196, 'q=0.613v²=' + (r && r.phase3 && r.phase3.stowed ? f(r.phase3.stowed.windPressure_Pa, 0) : '—') + ' Pa', 13, MUT);
    // 加速度箭头
    var x0 = c.P(0, 0)[0];
    s += line(x0 + 210, c.deckY - 190, x0 + 210, c.deckY - 116, RED, 3.2, null, 'ar');
    s += text(x0 + 224, c.deckY - 148, '垂向 ' + f(p.stowAccelV, 2) + 'g', 13, RED, 'start', true);
    s += line(x0 + 96, c.deckY - 44, x0 + 196, c.deckY - 44, RED, 3.2, null, 'ar');
    s += text(x0 + 208, c.deckY - 39, '水平 ' + f(p.stowAccelH, 2) + 'g', 13, RED, 'start', true);
    s += text(W - 168, 74, '倾斜 θ=' + f(tilt, 0) + '°（示意）', 13, MUT);
    s += text(W - 168, 100, '工况A 横向组合', 13, MUT);
    s += text(W - 168, 124, '工况B 纵向组合', 13, MUT);
    if (r && r.phase3 && r.phase3.stowed) {
      s += text(W - 168, 152, 'M_A=' + f(r.phase3.stowed.caseA.moment_kNm, 0) + ' kN·m', 13, INK);
      s += text(W - 168, 176, 'M_B=' + f(r.phase3.stowed.caseB.moment_kNm, 0) + ' kN·m', 13, INK);
    }
    s += '</svg>';
    return s;
  }

  function allDiagrams(p, r) {
    return [
      { key: 'hoist', figNo: '图1-1', title: '起升机构简图', sheet: '1-总体与机构', svg: hoistSVG(p, r), width: 920, height: 520 },
      { key: 'geometry', figNo: '图1-2', title: '臂架/油缸几何示意图', sheet: '1-总体与机构', svg: geometrySVG(p, r), width: 920, height: 520 },
      { key: 'cylinder', figNo: '图1-3', title: '油缸受力简图', sheet: '1-总体与机构', svg: cylinderSVG(p, r), width: 920, height: 520 },
      { key: 'slew', figNo: '图1-4', title: '载荷与倾覆力矩示意图', sheet: '1-总体与机构', svg: slewSVG(p, r), width: 920, height: 520 },
      { key: 'section', figNo: '图2-1', title: '结构截面剖面图', sheet: '2-结构强度', svg: sectionSVG(p), width: 920, height: 470 },
      { key: 'stowed', figNo: '图3-1', title: '搁置状态示意图', sheet: '3-搁置状态', svg: stowedSVG(p, r), width: 920, height: 520 }
    ];
  }

  /* 浏览器：SVG -> PNG 字节（Excel 嵌入用）；Node 下不可用返回 null */
  function svgToPngBytes(svg, w, h) {
    if (typeof document === 'undefined' || typeof Image === 'undefined') return Promise.resolve(null);
    return new Promise(function (resolve) {
      var img = new Image();
      var url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
      img.onload = function () {
        try {
          var scale = 1.6;
          var cv = document.createElement('canvas');
          cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.drawImage(img, 0, 0, cv.width, cv.height);
          URL.revokeObjectURL(url);
          var b64 = cv.toDataURL('image/png').split(',')[1];
          var bin = atob(b64), bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          resolve(bytes);
        } catch (e) { resolve(null); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }

  return { geometrySVG: geometrySVG, slewSVG: slewSVG, sectionSVG: sectionSVG, hoistSVG: hoistSVG,
    cylinderSVG: cylinderSVG, stowedSVG: stowedSVG, allDiagrams: allDiagrams, svgToPngBytes: svgToPngBytes };
});
