/*
  Photoshop ExtendScript (JSX) – PSD → export/design.json + export/assets/*.png (MVP)
  実行手順:
  1) PSDを開いた状態で、ファイル > スクリプト > 参照… から本スクリプトを実行
  2) ドキュメントと同階層(またはこのリポジトリ直下)に export/ が作成されます
*/

#target photoshop
app.bringToFront();

// --- Minimal JSON.stringify polyfill for ExtendScript ---
if (typeof JSON === 'undefined') {
  JSON = {};
}
if (typeof JSON.stringify !== 'function') {
  (function(){
    function esc(str) {
      var map = {"\\":"\\\\","\"":"\\\"","\b":"\\b","\f":"\\f","\n":"\\n","\r":"\\r","\t":"\\t"};
      return (str+"").replace(/[\\"\u0000-\u001F]/g, function(ch){
        return map[ch] || ('\\u' + ('0000' + ch.charCodeAt(0).toString(16)).slice(-4));
      });
    }
    function _stringify(value, replacer, space, depth) {
      var t = typeof value;
      if (value === null) return 'null';
      if (t === 'number' || t === 'boolean') return String(value);
      if (t === 'string') return '"' + esc(value) + '"';
      // Array
      if (value && typeof value.length === 'number' && !(value instanceof File) && !(value instanceof Folder)) {
        var arr = [];
        for (var i = 0; i < value.length; i++) {
          arr.push(_stringify(value[i], replacer, space, depth+1) || 'null');
        }
        if (space) {
          var indent = new Array(depth+1).join(space);
          var indentIn = new Array(depth+2).join(space);
          return '[\n' + indentIn + arr.join(',\n' + indentIn) + '\n' + indent + ']';
        }
        return '[' + arr.join(',') + ']';
      }
      // Object
      if (t === 'object') {
        var keys = [];
        for (var k in value) {
          if (value.hasOwnProperty && !value.hasOwnProperty(k)) continue;
          var v = _stringify(value[k], replacer, space, depth+1);
          if (typeof v !== 'undefined') keys.push('"' + esc(k) + '":' + (space ? ' ' : '') + v);
        }
        if (space) {
          var indentO = new Array(depth+1).join(space);
          var indentInO = new Array(depth+2).join(space);
          return '{\n' + indentInO + keys.join(',\n' + indentInO) + '\n' + indentO + '}';
        }
        return '{' + keys.join(',') + '}';
      }
      return undefined;
    }
    JSON.stringify = function(value, replacer, space) {
      var sp = typeof space === 'number' ? new Array(Math.min(space, 10)+1).join(' ') : (typeof space === 'string' ? space : '');
      return _stringify(value, replacer, sp, 0);
    };
  })();
}

function main() {
  if (!documents.length) { alert('ドキュメントが開かれていません'); return; }
  var doc = app.activeDocument;

  // PSDと同じディレクトリをベースに出力
  var rootFolder = doc.path; // PSDが保存されているフォルダ
  var exportDir = rootFolder; // JSONは直下に配置
  var assetsDir = new Folder(rootFolder.fsName + '/assets');
  if (!assetsDir.exists) assetsDir.create();

  var design = {
    canvas: { width: doc.width.as('px'), height: doc.height.as('px') },
    fonts: [],
    sections: []
  };

  // Traverse layers and detect sections
  function toPx(n) { try { return Number(n.as('px')); } catch(e) { return Number(n); } }

  function boundsToXYWH(b) {
    // b: [left, top, right, bottom]
    return { x: toPx(b[0]), y: toPx(b[1]), w: toPx(b[2]) - toPx(b[0]), h: toPx(b[3]) - toPx(b[1]) };
  }

  function sanitizeName(s) { return String(s || '').replace(/[^a-zA-Z0-9-_:.]/g, '-'); }

  function solidColorToHex(sc) {
    try {
      var r = Math.round(sc.rgb.red), g = Math.round(sc.rgb.green), b = Math.round(sc.rgb.blue);
      function to2(n){ var s=n.toString(16); return s.length===1?('0'+s):s; }
      return '#' + to2(r) + to2(g) + to2(b);
    } catch(e) { return undefined; }
  }

  function inferWeight(fontName, fauxBold) {
    if (fauxBold) return 700;
    var f = String(fontName || '').toLowerCase();
    if (/black|heavy/.test(f)) return 900;
    if (/extrabold|ultrabold/.test(f)) return 800;
    if (/bold/.test(f)) return 700;
    if (/semibold|demibold/.test(f)) return 600;
    if (/medium/.test(f)) return 500;
    if (/light/.test(f)) return 300;
    if (/thin|hair/.test(f)) return 200;
    return 400;
  }

  var fontSet = {};

  function getTextInfo(lyr) {
    try {
      if (lyr.kind !== LayerKind.TEXT) return null;
      var ti = lyr.textItem;
      var b = boundsToXYWH(lyr.bounds);
      var size = toPx(ti.size);
      var fam = ti.font; // e.g., "NotoSansJP-Bold"
      var colorHex = solidColorToHex(ti.color);
      var weight = inferWeight(fam, ti.fauxBold);
      var familyOnly = fam ? String(fam).split('-')[0] : fam;
      if (familyOnly) fontSet[familyOnly] = true;
      return {
        type: 'text',
        name: sanitizeName(lyr.name).replace(/^text:/i, ''),
        content: ti.contents,
        font: familyOnly || fam || undefined,
        size: size,
        weight: weight,
        color: colorHex,
        x: b.x, y: b.y
      };
    } catch(e) { return null; }
  }

  function extractButtonFromGroup(group) {
    var bb = boundsToXYWH(group.bounds);
    var nm = sanitizeName(group.name);
    var variant = /btn:primary/i.test(nm) ? 'primary' : (/btn:secondary/i.test(nm) ? 'secondary' : 'primary');
    var label = '';
    // find first text layer inside
    for (var i = group.layers.length - 1; i >= 0; i--) {
      var lyr = group.layers[i];
      if (!lyr.visible) continue;
      if (lyr.typename === 'ArtLayer' && lyr.kind === LayerKind.TEXT) {
        try { label = lyr.textItem.contents; break; } catch(e) {}
      }
    }
    if (!label) label = nm.replace(/^btn:/i, '');
    return { type: 'button', name: nm, label: label, x: bb.x, y: bb.y, variant: variant };
  }

  function extractChildrenInGroup(group) {
    // Return array of simple children (text/img/button) for repeat blocks
    var arr = [];
    for (var i = group.layers.length - 1; i >= 0; i--) {
      var lyr = group.layers[i];
      if (!lyr.visible) continue;
      if (lyr.typename === 'ArtLayer') {
        var nm = sanitizeName(lyr.name);
        if (/^text:/i.test(nm) && lyr.kind === LayerKind.TEXT) {
          var info = getTextInfo(lyr); if (info) arr.push(info);
        } else if (/^img:/i.test(nm)) {
          var b = boundsToXYWH(lyr.bounds);
          var base = nm.replace(/^img:/i, '') || ('img-' + i);
          var filename = base + '.png';
          try { exportLayerPNG(lyr, assetsDir.fsName + '/' + filename, b); } catch (e) {}
          arr.push({ type: 'image', name: base, src: 'assets/' + filename, x: b.x, y: b.y, w: b.w, h: b.h, fit: 'cover', radius: 0 });
        } else if (/^btn:/i.test(nm)) {
          var bb = boundsToXYWH(lyr.bounds);
          var variant = /btn:primary/i.test(nm) ? 'primary' : (/btn:secondary/i.test(nm) ? 'secondary' : 'primary');
          arr.push({ type: 'button', name: nm, label: lyr.name.replace(/^btn:/i, ''), x: bb.x, y: bb.y, variant: variant });
        }
      } else if (lyr.typename === 'LayerSet') {
        var gnm = sanitizeName(lyr.name);
        if (/^btn:/i.test(gnm)) {
          arr.push(extractButtonFromGroup(lyr));
        }
      }
    }
    return arr;
  }

  function exportLayerPNG(layer, outPath, b) {
    // Duplicate the layer into a temporary doc bounded to its own size and export
    var oldUnits = app.preferences.rulerUnits;
    app.preferences.rulerUnits = Units.PIXELS;
    try {
      var bb = b || boundsToXYWH(layer.bounds);
      var tmp = app.documents.add(bb.w, bb.h, doc.resolution, 'tmp-export', NewDocumentMode.RGB, DocumentFill.TRANSPARENT);
      app.activeDocument = doc;
      layer.duplicate(tmp, ElementPlacement.PLACEATBEGINNING);
      app.activeDocument = tmp;
      try { tmp.layers[0].translate(-bb.x, -bb.y); } catch(e) {}
      var file = new File(outPath);
      var opts = new ExportOptionsSaveForWeb();
      opts.format = SaveDocumentType.PNG;
      opts.PNG8 = false;
      opts.transparency = true;
      tmp.exportDocument(file, ExportType.SAVEFORWEB, opts);
      tmp.close(SaveOptions.DONOTSAVECHANGES);
    } catch (e) {
      // ignore
    } finally {
      app.preferences.rulerUnits = oldUnits;
    }
  }

  function collectSimpleChildrenRec(group, outArr) {
    for (var i = group.layers.length - 1; i >= 0; i--) {
      var lyr = group.layers[i];
      if (!lyr.visible) continue;
      if (lyr.typename === 'LayerSet') {
        var gname = sanitizeName(lyr.name);
        if (/^repeat:/i.test(gname)) {
          outArr.push({ type: 'repeat', name: gname.replace(/^repeat:/i, ''), children: extractChildrenInGroup(lyr) });
        } else if (/^btn:/i.test(gname)) {
          outArr.push(extractButtonFromGroup(lyr));
        } else {
          collectSimpleChildrenRec(lyr, outArr);
        }
      } else {
        var nm = sanitizeName(lyr.name);
        if (lyr.kind === LayerKind.TEXT) {
          var info = getTextInfo(lyr); if (info) outArr.push(info);
        } else if (/^img:/i.test(nm)) {
          var b = boundsToXYWH(lyr.bounds);
          var base = nm.replace(/^img:/i, '') || ('img-' + i);
          var filename = base + '.png';
          try { exportLayerPNG(lyr, assetsDir.fsName + '/' + filename, b); } catch (e) {}
          outArr.push({ type: 'image', name: base, src: 'assets/' + filename, x: b.x, y: b.y, w: b.w, h: b.h, fit: 'cover', radius: 0 });
        } else if (/^btn:/i.test(nm)) {
          var bb = boundsToXYWH(lyr.bounds);
          var variant = /btn:primary/i.test(nm) ? 'primary' : (/btn:secondary/i.test(nm) ? 'secondary' : 'primary');
          outArr.push({ type: 'button', name: nm, label: lyr.name.replace(/^btn:/i, ''), x: bb.x, y: bb.y, variant: variant });
        }
      }
    }
  }

  function walkGroup(group) {
    var sec = null;
    if (/^section:/i.test(group.name)) {
      var sid = String(group.name).split(':')[1] || 'section';
      sec = { id: sid, bounds: boundsToXYWH(group.bounds), children: [] };
    }
    for (var i = group.layers.length - 1; i >= 0; i--) {
      var lyr = group.layers[i];
      if (!lyr.visible) continue;
      if (lyr.typename === 'LayerSet') {
        if (sec) {
          // When inside a section, collect simple children recursively from any nested group
          collectSimpleChildrenRec(lyr, sec.children);
        }
        var inner = walkGroup(lyr);
        if (!sec && inner) {
          design.sections.push(inner);
        }
      } else {
        var nm = sanitizeName(lyr.name);
        if (!sec) continue; // ignore non-section leaf
        if (lyr.kind === LayerKind.TEXT) {
          var info = getTextInfo(lyr); if (info) sec.children.push(info);
        } else if (/^img:/i.test(nm)) {
          var b = boundsToXYWH(lyr.bounds);
          var base = nm.replace(/^img:/i, '') || ('img-' + i);
          var filename = base + '.png';
          try { exportLayerPNG(lyr, assetsDir.fsName + '/' + filename, b); } catch (e) {}
          sec.children.push({ type: 'image', name: base, src: 'assets/' + filename, x: b.x, y: b.y, w: b.w, h: b.h, fit: 'cover', radius: 0 });
        } else if (/^btn:/i.test(nm)) {
          var bb = boundsToXYWH(lyr.bounds);
          var variant = /btn:primary/i.test(nm) ? 'primary' : (/btn:secondary/i.test(nm) ? 'secondary' : 'primary');
          sec.children.push({ type: 'button', name: nm, label: lyr.name.replace(/^btn:/i, ''), x: bb.x, y: bb.y, variant: variant });
        }
      }
    }
    return sec;
  }

  // top-level pass
  var top = doc.layers;
  for (var i = top.length - 1; i >= 0; i--) {
    var L = top[i];
    if (!L.visible) continue;
    if (L.typename === 'LayerSet') {
      var s = walkGroup(L);
      if (s) design.sections.push(s);
    }
  }

  // Fallback: if no section:* found, create a default section and collect visible text/img/btn
  if (design.sections.length === 0) {
    var def = { id: 'hero', bounds: { x:0, y:0, w: doc.width.as('px'), h: doc.height.as('px') }, children: [] };
    collectSimpleChildrenRec(doc, def.children);
    design.sections.push(def);
  }

  // collect fonts
  for (var fam in fontSet) {
    if (fontSet.hasOwnProperty(fam)) design.fonts.push({ family: fam });
  }

  // write JSON
  // JSONはPSDと同じディレクトリ直下に出力
  var out = new File(rootFolder.fsName + '/design.json');
  out.encoding = 'UTF8';
  out.open('w');
  // Write JSON (pretty)
  out.write(JSON.stringify(design, null, 2));
  out.close();

  alert('exported: ' + out.fsName);
}

try { app.displayDialogs = DialogModes.NO; main(); } catch (e) { alert(e); }
