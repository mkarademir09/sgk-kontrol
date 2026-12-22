/* ============================================================================
 * Acarlar MESEM — SGK & Bağ-Kur (4B) Cihaz İçi (Offline) Analiz & Boyama Motoru
 * 100% Client-Side (PDF.js + pdf-lib) — Zero Server Upload, KVKK Safe
 * ============================================================================ */

(function (global) {
  "use strict";

  const CODE_RE = /^\d{4}\.\d{2}$/;
  const BAGKUR_PROF_CODE_RE = /^\d{6}$/;
  const DONEM_RE = /^\d{4}\/\d{2}$/;
  const DONEM_ALT_RE = /^(\d{4})[-/](\d{2})$/;
  const DONEM_REV_RE = /^(\d{2})[-/](\d{4})$/;
  const DATE_RE = /^\d{1,2}[./]\d{1,2}[./]\d{4}$/;
  const DATE_ANY_RE = /\b(\d{1,2}[./]\d{1,2}[./]\d{4})\b/g;

  const BAGKUR_MARKER_RE = /(?:^|[\s(/\-:,])(?:4\s*[/\-]?\s*b|4\s*\(\s*b\s*\)|ba[gğ][\s\-]*kur)(?:$|[\s)/\-,.:])/i;
  const SGK_4A_MARKER_RE = /(?:^|[\s(/\-:,])(?:4\s*[/\-]?\s*a|4\s*\(\s*a\s*\)|ssk)(?:$|[\s)/\-,.:])/i;
  const BAGKUR_NO_INLINE_RE = /(?:ba[gğ][\s\-]*kur(?:\s*sicil)?\s*(?:no|numaras[ıi])|4\s*[/\-]?\s*b\s*sicil\s*no)\s*[:\-]?\s*(\d{7,13})/i;
  const TC_NO_INLINE_RE = /(?:t\.?\s*c\.?\s*kimlik(?:\s*no)?|kimlik\s*no)\s*[:\-]?\s*(\d{11})/i;
  const YMD_DURATION_RE = /(?:(\d+)\s*y[ıi]l)?\s*(?:(\d+)\s*ay)?\s*(?:(\d+)\s*g[üu]n)/i;

  const BAGKUR_DEFAULT_NO = "BAGKUR";
  const BAGKUR_KEY_PREFIX = "4B-";

  const HIGHLIGHT_COLORS = {
    "Sarı": [1.0, 0.96, 0.0, 0.38],
    "Açık Yeşil": [0.20, 0.88, 0.35, 0.30],
    "Açık Mavi": [0.20, 0.68, 1.0, 0.30],
    "Turuncu": [1.0, 0.60, 0.0, 0.34],
    "Pembe": [1.0, 0.42, 0.72, 0.30],
    "Lila": [0.68, 0.45, 1.0, 0.28],
    "Turkuaz": [0.0, 0.85, 0.80, 0.28],
    "Açık Gri": [0.60, 0.64, 0.68, 0.32]
  };

  const HIGHLIGHT_SWATCHES = {
    "Sarı": "#FFF176",
    "Açık Yeşil": "#A5D6A7",
    "Açık Mavi": "#81D4FA",
    "Turuncu": "#FFCC80",
    "Pembe": "#F48FB1",
    "Lila": "#CE93D8",
    "Turkuaz": "#80DEEA",
    "Açık Gri": "#CFD8DC"
  };

  const TR_MAP = {
    "İ": "i", "I": "i", "ı": "i",
    "Ğ": "g", "ğ": "g",
    "Ü": "u", "ü": "u",
    "Ş": "s", "ş": "s",
    "Ö": "o", "ö": "o",
    "Ç": "c", "ç": "c"
  };

  function normAscii(text) {
    return String(text || "")
      .replace(/[İIıĞğÜüŞşÖöÇç]/g, (ch) => TR_MAP[ch] || ch)
      .toLowerCase();
  }

  function formatTrInt(n) {
    return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function formatMonthsDays(days) {
    if (!days || days <= 0) return "0 gün";
    const m = Math.floor(days / 30);
    const r = days % 30;
    if (m > 0 && r === 0) return `${m} ay (${formatTrInt(days)} gün)`;
    if (m > 0) return `${m} ay ${r} gün (${formatTrInt(days)} gün)`;
    return `${r} gün`;
  }

  function parseTrDate(val) {
    if (!val) return null;
    const m = String(val).trim().match(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/);
    if (!m) return null;
    const d = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    const y = parseInt(m[3], 10);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return { y, m: mo, d, ts: dt.getTime() };
  }

  function fmtDateObj(dt) {
    if (!dt) return "-";
    return `${String(dt.d).padStart(2, "0")}.${String(dt.m).padStart(2, "0")}.${dt.y}`;
  }

  function daysInMonth(y, m) {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  function subOneDay(dt) {
    const d2 = new Date(dt.ts - 86400000);
    return { y: d2.getUTCFullYear(), m: d2.getUTCMonth() + 1, d: d2.getUTCDate(), ts: d2.getTime() };
  }

  function parseDonemFlexible(text) {
    const t = String(text || "").trim();
    let m = t.match(DONEM_ALT_RE);
    if (m) {
      const y = parseInt(m[1], 10), mo = parseInt(m[2], 10);
      if (y >= 1950 && y <= 2100 && mo >= 1 && mo <= 12) {
        return `${String(y).padStart(4, "0")}/${String(mo).padStart(2, "0")}`;
      }
    }
    m = t.match(DONEM_REV_RE);
    if (m) {
      const mo = parseInt(m[1], 10), y = parseInt(m[2], 10);
      if (y >= 1950 && y <= 2100 && mo >= 1 && mo <= 12) {
        return `${String(y).padStart(4, "0")}/${String(mo).padStart(2, "0")}`;
      }
    }
    return null;
  }

  function makeBagkurKey(bkNo) {
    const clean = String(bkNo || "").replace(/\s+/g, "").trim();
    return clean ? `${BAGKUR_KEY_PREFIX}${clean}` : `${BAGKUR_KEY_PREFIX}${BAGKUR_DEFAULT_NO}`;
  }

  function makeBagkurDisplayName(bkNo, status) {
    let base = "Bağ-Kur (4B)";
    if (status) {
      const cleanSt = String(status).replace(/\s+/g, " ").replace(/^[\s\-:/]+|[\s\-:/]+$/g, "");
      const n = normAscii(cleanSt);
      if (cleanSt && n !== "4b" && n !== "4/b" && n !== "bag-kur" && n !== "bagkur") {
        base = `Bağ-Kur (4B - ${cleanSt})`;
      }
    }
    if (bkNo && bkNo !== BAGKUR_DEFAULT_NO) {
      return `${base} - No: ${bkNo}`;
    }
    return base;
  }

  function nextPeriod(period) {
    if (!period || !period.includes("/")) return "";
    let [y, m] = period.split("/").map(Number);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
    return `${String(y).padStart(4, "0")}/${String(m).padStart(2, "0")}`;
  }

  function findAllDates(str) {
    const out = [];
    const re = new RegExp(DATE_ANY_RE.source, "g");
    let m;
    while ((m = re.exec(str)) !== null) out.push(m[1]);
    return out;
  }

  function isDigits(t) {
    return /^\d+$/.test(t);
  }

  /* ---------------- PDF Page Extraction via PDF.js ---------------- */

  async function extractPageData(pdfDoc, pageNum, pdfjsLib) {
    const page = await pdfDoc.getPage(pageNum);
    const [textContent, opList] = await Promise.all([
      page.getTextContent(),
      page.getOperatorList()
    ]);

    // Extract text items with exact (x, y) PDF coordinates.
    // PDF.js occasionally merges adjacent table cells (e.g. "0961101 2020/09" or "4b 1479-4/b-1")
    // into a single text item; split merged tokens containing structured values with proportional X.
    const items = [];
    for (const it of textContent.items) {
      if (!it || typeof it.str !== "string") continue;
      const raw = it.str;
      const t = raw.trim();
      if (!t) continue;
      const x = it.transform[4];
      const y = it.transform[5];
      const w = typeof it.width === "number" ? it.width : 0;

      // Check if this item merges a structured token (period, date, 4a/4b/4c, code, belge) with something else
      const hasSpace = /\s/.test(t);
      const hasStructured = hasSpace && (
        /\b\d{4}\/\d{2}\b/.test(t) ||
        /\b\d{1,2}[./]\d{1,2}[./]\d{4}\b/.test(t) ||
        /\b\d{4}\.\d{2}\b/.test(t) ||
        /\b(?:4a|4b|4c|4\/a|4\/b|4\/c)\b/i.test(t) ||
        /\b(?:Asıl|Asil|Ek|İptal|Iptal)\b/i.test(t) ||
        /^\d+\s+\d/.test(t)
      );

      if (hasStructured && w > 0 && raw.length > 0) {
        const tokRe = /\S+/g;
        let m;
        while ((m = tokRe.exec(raw)) !== null) {
          const tok = m[0];
          const tokX = x + (m.index / raw.length) * w;
          items.push({ x: tokX, y, t: tok });
        }
      } else {
        items.push({ x, y, t });
      }
    }

    // Reconstruct readable page lines (top-to-bottom) for legend / metadata extraction
    const byLine = new Map();
    for (const it of items) {
      const bucket = Math.round(it.y / 3) * 3;
      if (!byLine.has(bucket)) byLine.set(bucket, []);
      byLine.get(bucket).push(it);
    }
    const sortedBuckets = Array.from(byLine.keys()).sort((a, b) => b - a);
    const textLines = sortedBuckets.map((b) =>
      byLine.get(b).sort((a, b2) => a.x - b2.x).map((it) => it.t).join(" ")
    );
    const pageText = textLines.join("\n");

    // Extract table row rectangles from PDF operator list
    const rects = [];
    const OPS = pdfjsLib.OPS;
    const fnArray = opList.fnArray;
    const argsArray = opList.argsArray;

    function pushRect(x, y, w, h) {
      if (w >= 350 && Math.abs(h) >= 10 && Math.abs(h) <= 45) {
        const yb = h < 0 ? y + h : y;
        rects.push([x, yb, w, Math.abs(h)]);
      }
    }

    for (let i = 0; i < fnArray.length; i++) {
      const fn = fnArray[i];
      const args = argsArray[i];
      if (fn === OPS.rectangle && args && args.length >= 4) {
        pushRect(args[0], args[1], args[2], args[3]);
      } else if (fn === OPS.constructPath && args && args.length >= 2) {
        const subOps = args[0];
        const coords = args[1];
        if (subOps && coords) {
          let ci = 0;
          for (let j = 0; j < subOps.length; j++) {
            const sop = subOps[j];
            if (sop === OPS.rectangle) {
              pushRect(coords[ci], coords[ci + 1], coords[ci + 2], coords[ci + 3]);
              ci += 4;
            } else if (sop === OPS.moveTo || sop === OPS.lineTo) {
              ci += 2;
            } else if (sop === OPS.curveTo) {
              ci += 6;
            } else if (sop === OPS.curveTo2 || sop === OPS.curveTo3) {
              ci += 4;
            }
          }
        }
      }
    }

    return { pageIndex: pageNum - 1, items, textLines, pageText, rects };
  }

  function matchRowRect(yText, rects) {
    let best = null;
    let bestH = 1e9;
    for (const r of rects) {
      const [x, yb, w, h] = r;
      if (yb - 1.0 <= yText && yText <= yb + h + 1.0) {
        if (h < bestH) {
          best = r;
          bestH = h;
        }
      }
    }
    if (best) return best;
    return [31.0, Math.round((yText - 7.72) * 100) / 100, 534.0, 20.0];
  }

  function groupPageItems(items, rowRects) {
    const rectGroups = new Map();
    const bucketGroups = new Map();

    const indexedRects = rowRects
      .map((r, idx) => ({ idx, r }))
      .sort((a, b) => a.r[3] - b.r[3]);

    for (const it of items) {
      let matchedIdx = null;
      let bestDist = 1e9;
      for (const { idx, r } of indexedRects) {
        const [rx, yb, rw, rh] = r;
        if (it.x >= rx - 5 && it.x <= rx + rw + 5 && it.y >= yb - 1 && it.y <= yb + rh + 1) {
          const dist = Math.abs(it.y - (yb + rh / 2));
          if (dist < bestDist) {
            bestDist = dist;
            matchedIdx = idx;
          }
        }
      }
      if (matchedIdx !== null) {
        if (!rectGroups.has(matchedIdx)) rectGroups.set(matchedIdx, []);
        rectGroups.get(matchedIdx).push(it);
      } else {
        const bucket = Math.round(it.y / 5) * 5;
        if (!bucketGroups.has(bucket)) bucketGroups.set(bucket, []);
        bucketGroups.get(bucket).push(it);
      }
    }

    const rowsOut = [];
    for (const [idx, grp] of rectGroups.entries()) {
      const [, yb, , rh] = rowRects[idx];
      grp.sort((a, b) => (b.y - a.y) || (a.x - b.x));
      rowsOut.push({ refY: yb + rh / 2, items: grp });
    }
    for (const [, grp] of bucketGroups.entries()) {
      const avgY = grp.reduce((acc, it) => acc + it.y, 0) / grp.length;
      grp.sort((a, b) => (a.x - b.x) || (b.y - a.y));
      rowsOut.push({ refY: avgY, items: grp });
    }
    rowsOut.sort((a, b) => b.refY - a.refY);
    return rowsOut;
  }

  /* ---------------- Metadata, Legend & Workplace Extraction ---------------- */

  function extractDocumentDate(pages) {
    if (!pages.length) return "Belirtilmemiş";
    const p0 = pages[0];
    const topRight = [];
    const anyTop = [];
    for (const it of p0.items) {
      if (DATE_RE.test(it.t) && it.y >= 650) {
        if (it.x >= 400) topRight.push(it);
        else anyTop.push(it);
      }
    }
    if (topRight.length) {
      topRight.sort((a, b) => b.y - a.y);
      return topRight[0].t;
    }
    if (anyTop.length) {
      anyTop.sort((a, b) => b.y - a.y);
      return anyTop[0].t;
    }
    const txt = p0.pageText || "";
    const konuIdx = txt.indexOf("Konu");
    const head = konuIdx !== -1 ? txt.slice(0, konuIdx) : txt.slice(0, 400);
    const m = head.match(/\b(\d{2}\.\d{2}\.\d{4})\b/);
    return m ? m[1] : "Belirtilmemiş";
  }

  function extractDocumentMetadata(pages) {
    let tcNo = null;
    let docBagkurNo = null;
    for (const p of pages) {
      const txt = p.pageText || "";
      if (!tcNo) {
        const m = txt.match(TC_NO_INLINE_RE);
        if (m) tcNo = m[1];
      }
      if (!docBagkurNo) {
        const m = txt.match(BAGKUR_NO_INLINE_RE);
        if (m && m[1] !== tcNo) docBagkurNo = m[1];
      }
      if (tcNo && docBagkurNo) break;
    }
    return { tcNo, docBagkurNo };
  }

  function extractLegendNames(pages) {
    const codeNames = {};
    const parts = [];
    for (const p of pages) {
      if (/meslek kodlar[ıi]\s*:/i.test(p.pageText)) parts.push(p.pageText);
    }
    if (!parts.length) return codeNames;
    const combined = parts.join("\n");
    const mStart = combined.match(/meslek kodlar[ıi]\s*:/i);
    if (!mStart) return codeNames;

    let block = combined.slice(mStart.index + mStart[0].length);
    const mStop = block.match(/(sigortalının çalıştığı işlerdeki eksik gün|eksik gün kodlar[ıi]\s*:|işten çıkış kodlar[ıi]\s*:|belge türü)/i);
    if (mStop) block = block.slice(0, mStop.index);
    block = block.replace(/\s+/g, " ").trim();

    const re = /(\d{4}\.\d{2}|\d{6})\s*:\s*([^;]+)/g;
    let m;
    while ((m = re.exec(block)) !== null) {
      const code = m[1].trim();
      const name = m[2].trim().replace(/^[-\s]+/, "").trim();
      if (code && name) codeNames[code] = name;
    }
    return codeNames;
  }

  function extractWorkplaceNames(pages) {
    const wpNames = {};
    for (const p of pages) {
      if (!p.pageText.includes("İş Yeri Ünvanı") && !p.pageText.includes("İşyeri Ünvan Listesi")) continue;
      const anchors = [];
      const frags = [];
      for (const it of p.items) {
        if (it.x >= 95 && it.x <= 140 && isDigits(it.t) && it.t.length >= 5) {
          anchors.push({ y: it.y, code: it.t });
        } else if (it.x >= 238 && it.x <= 485 && it.t !== "İş Yeri Ünvanı" && it.t !== "İşyeri Ünvan Listesi") {
          frags.push(it);
        }
      }
      for (const anc of anchors) {
        const matched = frags.filter((f) => Math.abs(f.y - anc.y) <= 9.5);
        if (matched.length) {
          matched.sort((a, b) => (b.y - a.y) || (a.x - b.x));
          const full = matched.map((f) => f.t).join(" ").replace(/\s+/g, " ").trim();
          if (full && !wpNames[anc.code]) wpNames[anc.code] = full;
        }
      }
    }
    return wpNames;
  }

  function extractBagkurBottomInfo(pages, wpNames, bagkurNos) {
    const bottomInfo = {};
    const bottomLines = [];
    const seen = new Set();

    for (const bn of bagkurNos) {
      if (wpNames[bn]) bottomInfo[bn] = wpNames[bn];
    }

    const skipProse = [
      "5510 sayili kanun", "hizmetlerinizin cakismasi", "iptal edilir",
      "muracaat edilmesi", "barkodlu belge", "bu belgede sigortalilarin",
      "sigortalilarin 2004", "genel saglik sigortasi primi"
    ];
    const keywords = [
      "4b", "4/b", "4-b", "bag-kur", "bagkur", "nace", "faaliyet",
      "esnaf", "sirket", "tarim", "vergi", "oda ", "sigortalilik", "meslek kodlari"
    ];

    for (const p of pages) {
      const pn = normAscii(p.pageText);
      const isBottom = ["isyeri unvan", "is yeri unvani", "meslek kodlari", "aciklama", "tescil", "nace", "4b", "4/b", "bag-kur", "bagkur"]
        .some((k) => pn.includes(k));
      for (const rawLine of p.textLines) {
        const line = rawLine.replace(/\s+/g, " ").trim();
        if (!line || line.length < 4) continue;
        const ln = normAscii(line);
        if (skipProse.some((s) => ln.includes(s))) continue;

        for (const bn of bagkurNos) {
          if (bn && bn !== BAGKUR_DEFAULT_NO && line.includes(bn)) {
            let desc = line.replace(bn, "").replace(/^[\s:\-|]+|[\s:\-|]+$/g, "");
            desc = desc.replace(DATE_ANY_RE, "").replace(/^[\s:\-|]+|[\s:\-|]+$/g, "").replace(/\s+/g, " ").trim();
            if (desc.length >= 4 && (!bottomInfo[bn] || desc.length > bottomInfo[bn].length)) {
              bottomInfo[bn] = desc;
            }
          }
        }

        if (
          isBottom &&
          (keywords.some((k) => ln.includes(k)) ||
            Array.from(bagkurNos).some((bn) => bn !== BAGKUR_DEFAULT_NO && line.includes(bn)))
        ) {
          const tagged = `[Sayfa ${p.pageIndex + 1}] ${line}`;
          if (!seen.has(tagged)) {
            seen.add(tagged);
            bottomLines.push(tagged);
          }
        }
      }
    }
    return { bottomInfo, bottomLines: bottomLines.slice(0, 120) };
  }

  /* ---------------- Section / Header / Metadata Helpers ---------------- */

  function detectSectionChange(lineNorm) {
    if (
      lineNorm === "not:" ||
      lineNorm.startsWith("not:") ||
      lineNorm.includes("isyeri unvan listesi") ||
      lineNorm.includes("is yeri unvani") ||
      lineNorm.includes("meslek kodlari:") ||
      lineNorm.includes("eksik gun kodlari:") ||
      lineNorm.includes("isten cikis kodlari:")
    ) {
      return "IGNORE";
    }

    const proseGuards = [
      "5510 sayili kanun", "bendine tabi", "hizmetlerinizin cakismasi",
      "iptal edilir", "gecerli olur", "muracaat edilmesi",
      "bilgi edinilmesini", "barkodlu belge"
    ];
    if (proseGuards.some((p) => lineNorm.includes(p))) return null;

    const has4b = /(?:^|[\s(/\-])(?:4\s*[/\-]?\s*b|4\s*\(\s*b\s*\)|bag[\s\-]*kur)/.test(lineNorm);
    const has4a = /(?:^|[\s(/\-])(?:4\s*[/\-]?\s*a|4\s*\(\s*a\s*\))/.test(lineNorm);

    if (has4b && !has4a && !lineNorm.includes("toplam")) {
      if (["hizmet", "dokum", "tescil", "sigortalilik", "basamak", "terk", "bag-kur", "bagkur", "prim"].some((k) => lineNorm.includes(k))) {
        return "4B";
      }
    }
    if (has4a && !has4b && !lineNorm.includes("toplam")) {
      if (["hizmet", "dokum", "uzun vade", "tescil"].some((k) => lineNorm.includes(k))) {
        return "4A";
      }
    }
    return null;
  }

  function detectBagkurTableHeader(items) {
    const joined = items.map((it) => it.t).join(" ");
    if (findAllDates(joined).length > 0 || items.some((it) => parseDonemFlexible(it.t))) return null;

    const colMap = {};
    for (const it of items) {
      const tn = normAscii(it.t);
      if (["bagkur no", "bag-kur no", "bagkur num", "sicil no", "b.no"].some((k) => tn.includes(k))) {
        if (colMap.bagkur_no === undefined) colMap.bagkur_no = it.x;
      } else if (["baslangic", "ise giris", "giris tar", "tescil tar"].some((k) => tn.includes(k))) {
        if (colMap.start_date === undefined) colMap.start_date = it.x;
      } else if (["bitis", "terk", "cikis tar", "ayrilis"].some((k) => tn.includes(k))) {
        if (colMap.end_date === undefined) colMap.end_date = it.x;
      } else if (tn.includes("donem")) {
        if (colMap.donem === undefined) colMap.donem = it.x;
      } else if (["hizmet suresi", "gun", "prim gun"].some((k) => tn.includes(k))) {
        if (colMap.gun === undefined) colMap.gun = it.x;
      } else if (["kapsam", "statu", "hizmet tur", "sigortalilik tur", "durum", "tur"].some((k) => tn.includes(k))) {
        if (colMap.status === undefined) colMap.status = it.x;
      }
    }
    return Object.keys(colMap).length >= 2 ? colMap : null;
  }

  function isNonServiceMetadataLine(lineNorm, y) {
    if (y < 38) return true;
    const skips = [
      "dogum tarihi", "belge tarihi", "sorgulama tarihi", "barkod", "dogrulama",
      "t.c. kimlik", "tc kimlik", "ilk ise giris", "genel toplam", "toplam hizmet",
      "toplam gun", "toplam 4a", "toplam 4b", "sayfa ", "sosyal guvenlik kurumu",
      "turkiye.gov.tr", "5510 sayili", "hizmetlerinizin cakismasi", "iptal edilir",
      "gecerli olur", "gecerli sayilir", "bendine tabi", "fikrasinin",
      "muracaat edilmesi", "bilgi edinilmesini", "bu belgede sigortalilarin",
      "sigortalilarin 2004", "sigortalilik tescil ve hizmet kaydi", "tespit edilmis olup"
    ];
    if (skips.some((p) => lineNorm.includes(p))) return true;
    if (lineNorm.split(/\s+/).length >= 18) return true;
    return false;
  }

  function extractBagkurNoFromItems(items, colMap, tcNo, docBagkurNo, fallbackIsyeri) {
    if (colMap.bagkur_no !== undefined) {
      const cands = [];
      for (const it of items) {
        if (DATE_RE.test(it.t)) continue;
        const digits = it.t.replace(/\D/g, "");
        if (digits.length >= 7 && digits.length <= 13 && digits !== tcNo) {
          cands.push({ dist: Math.abs(it.x - colMap.bagkur_no), digits });
        }
      }
      cands.sort((a, b) => a.dist - b.dist);
      if (cands.length && cands[0].dist <= 65) return cands[0].digits;
    }

    const joined = items.map((it) => it.t).join(" ");
    const mInline = joined.match(BAGKUR_NO_INLINE_RE);
    if (mInline && mInline[1] !== tcNo) return mInline[1];

    for (const it of items) {
      if (DATE_RE.test(it.t) || parseDonemFlexible(it.t)) continue;
      const digits = it.t.replace(/[\s\-]/g, "");
      if (isDigits(digits) && digits.length === 10 && digits !== tcNo) return digits;
    }
    for (const it of items) {
      if (DATE_RE.test(it.t) || parseDonemFlexible(it.t) || it.t.includes(",") || it.t.includes(".")) continue;
      if (isDigits(it.t) && it.t.length >= 8 && it.t.length <= 12 && it.t !== tcNo) return it.t;
    }
    if (fallbackIsyeri && fallbackIsyeri !== tcNo) return fallbackIsyeri;
    if (docBagkurNo) return docBagkurNo;
    return null;
  }

  function extractBagkurPdfGun(items, colMap, existingGun, bkNo, tcNo) {
    const joined = items.map((it) => it.t).join(" ");
    const mDur = joined.match(YMD_DURATION_RE);
    if (mDur && (mDur[1] || mDur[2] || mDur[3])) {
      return parseInt(mDur[1] || "0", 10) * 360 + parseInt(mDur[2] || "0", 10) * 30 + parseInt(mDur[3] || "0", 10);
    }
    if (colMap.gun !== undefined) {
      const cands = [];
      for (const it of items) {
        if (isDigits(it.t) && it.t !== bkNo && it.t !== tcNo) {
          const v = parseInt(it.t, 10);
          if (v >= 0 && v <= 20000) cands.push({ dist: Math.abs(it.x - colMap.gun), v });
        }
      }
      cands.sort((a, b) => a.dist - b.dist);
      if (cands.length && cands[0].dist <= 55) return cands[0].v;
    }
    return existingGun;
  }

  function extractBagkurStatus(items, colMap, adSoyad) {
    const known = [
      ["esnaf", "Esnaf"], ["tarim", "Tarım"], ["istege bagli", "İsteğe Bağlı"],
      ["sirket ortag", "Şirket Ortağı"], ["muhtar", "Muhtar"], ["zorunlu", "Zorunlu"]
    ];
    const jn = normAscii(items.map((it) => it.t).join(" "));
    for (const [kw, lbl] of known) {
      if (jn.includes(kw)) return lbl;
    }
    if (colMap.status !== undefined) {
      const frags = items
        .filter((it) => Math.abs(it.x - colMap.status) <= 70 && !isDigits(it.t) && !DATE_RE.test(it.t) && !parseDonemFlexible(it.t) && it.t !== adSoyad)
        .sort((a, b) => a.x - b.x);
      const st = frags.map((f) => f.t).join(" ").trim();
      if (st.length >= 2 && st.length <= 40) return st;
    }
    return null;
  }

  /* ---------------- 4A Cap & 4B Overlap Calculation Engine ---------------- */

  function sum4aCapped(rows4a) {
    const byPeriod = new Map();
    let noPeriodSum = 0;
    for (const r of rows4a) {
      if (r.cancelled || r.is_bagkur || r.gun <= 0) continue;
      if (r.donem) {
        byPeriod.set(r.donem, (byPeriod.get(r.donem) || 0) + r.gun);
      } else {
        noPeriodSum += r.gun;
      }
    }
    let rawTotal = noPeriodSum;
    let cappedTotal = noPeriodSum;
    const overMonths = [];
    for (const per of Array.from(byPeriod.keys()).sort()) {
      const mRaw = byPeriod.get(per);
      const mCap = Math.min(30, mRaw);
      rawTotal += mRaw;
      cappedTotal += mCap;
      if (mRaw > 30) overMonths.push({ donem: per, raw_days: mRaw, deducted: mRaw - 30 });
    }
    return { rawTotal, cappedTotal, capDeducted: rawTotal - cappedTotal, overMonths };
  }

  function compute4aMonthIntervals(rows4a) {
    const sgk4aDays = new Map();
    const sgk4aIntervals = new Map();
    const ambiguous = new Set();

    for (const r of rows4a) {
      if (r.cancelled || !r.donem || r.gun <= 0) continue;
      sgk4aDays.set(r.donem, (sgk4aDays.get(r.donem) || 0) + r.gun);

      const parts = r.donem.split("/");
      if (parts.length !== 2) { ambiguous.add(r.donem); continue; }
      const y = parseInt(parts[0], 10), m = parseInt(parts[1], 10);
      const lastCal = daysInMonth(y, m);
      const gDt = parseTrDate(r.giris_tarihi);
      const cDt = parseTrDate(r.cikis_tarihi);
      const gIn = gDt && gDt.y === y && gDt.m === m;
      const cIn = cDt && cDt.y === y && cDt.m === m;

      if (!sgk4aIntervals.has(r.donem)) sgk4aIntervals.set(r.donem, []);
      if (gIn && cIn) {
        const sd = Math.min(gDt.d, 30);
        const ed = cDt.d === lastCal ? 30 : Math.min(cDt.d, 30);
        if (sd <= ed) sgk4aIntervals.get(r.donem).push([sd, ed]);
        else ambiguous.add(r.donem);
      } else if (gIn && !cIn) {
        const sd = Math.min(gDt.d, 30);
        sgk4aIntervals.get(r.donem).push([sd, Math.min(30, sd + r.gun - 1)]);
      } else if (cIn && !gIn) {
        const ed = cDt.d === lastCal ? 30 : Math.min(cDt.d, 30);
        sgk4aIntervals.get(r.donem).push([Math.max(1, ed - r.gun + 1), ed]);
      } else if (r.gun >= 30) {
        sgk4aIntervals.get(r.donem).push([1, 30]);
      } else {
        ambiguous.add(r.donem);
      }
    }

    for (const per of ambiguous) sgk4aIntervals.delete(per);
    return { sgk4aDays, sgk4aIntervals };
  }

  function calcMonthBagkurNet(period, bStart, bEnd, sgk4aDays, sgk4aIntervals, remaining4bCap) {
    const rawDays = Math.max(0, bEnd - bStart + 1);
    if (rawDays === 0) return { rawDays: 0, aDays: 0, dedDays: 0, netDays: 0 };

    const aDays = Math.min(30, sgk4aDays.get(period) || 0);
    if (!remaining4bCap.has(period)) remaining4bCap.set(period, Math.max(0, 30 - aDays));
    const cap = remaining4bCap.get(period);

    let netDays;
    if (aDays > 0 && sgk4aIntervals.has(period)) {
      const aSet = new Set();
      for (const [as, ae] of sgk4aIntervals.get(period)) {
        for (let d = as; d <= ae; d++) aSet.add(d);
      }
      let overlap = 0;
      for (let d = bStart; d <= bEnd; d++) {
        if (aSet.has(d)) overlap++;
      }
      netDays = Math.min(Math.max(0, rawDays - overlap), cap);
    } else {
      netDays = Math.min(rawDays, cap);
    }

    const dedDays = Math.max(0, rawDays - netDays);
    remaining4bCap.set(period, Math.max(0, cap - netDays));
    return { rawDays, aDays, dedDays, netDays };
  }

  function iterYearMonths(startDt, endDt) {
    const out = [];
    let y = startDt.y, m = startDt.m;
    while (y < endDt.y || (y === endDt.y && m <= endDt.m)) {
      out.push([y, m]);
      m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
    return out;
  }

  function computeBagkurDays(allRows, documentDate) {
    const rows4a = allRows.filter((r) => !r.is_bagkur);
    const rows4b = allRows.filter((r) => r.is_bagkur);
    if (!rows4b.length) return [];

    const { sgk4aDays, sgk4aIntervals } = compute4aMonthIntervals(rows4a);
    const now = new Date();
    const docDt = parseTrDate(documentDate) || {
      y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate(),
      ts: Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
    };

    const remaining4bCap = new Map();
    const coveredMonthly = new Set();
    const details = [];

    const monthlyRows = [];
    const rangeRows = [];
    for (const r of rows4b) {
      const gDt = parseTrDate(r.giris_tarihi);
      const cDt = parseTrDate(r.cikis_tarihi);
      if (gDt && cDt && (gDt.y !== cDt.y || gDt.m !== cDt.m)) rangeRows.push(r);
      else if (!r.donem && gDt) rangeRows.push(r);
      else if (r.donem) monthlyRows.push(r);
      else if (gDt) rangeRows.push(r);
    }

    monthlyRows.sort((a, b) => {
      if ((a.donem || "") !== (b.donem || "")) return (a.donem || "").localeCompare(b.donem || "");
      const oa = (a.cikis_tarihi && !a.giris_tarihi) ? 0 : (a.giris_tarihi ? 1 : 2);
      const ob = (b.cikis_tarihi && !b.giris_tarihi) ? 0 : (b.giris_tarihi ? 1 : 2);
      if (oa !== ob) return oa - ob;
      const da = parseTrDate(a.giris_tarihi || a.cikis_tarihi);
      const db = parseTrDate(b.giris_tarihi || b.cikis_tarihi);
      if ((da ? da.ts : 0) !== (db ? db.ts : 0)) return (da ? da.ts : 0) - (db ? db.ts : 0);
      return (a.page_index - b.page_index) || (b.y_code - a.y_code);
    });

    for (const r of monthlyRows) {
      const period = r.donem;
      if (!period) continue;
      const bkKey = r.code || makeBagkurKey(r.bagkur_no);
      const bkNo = r.bagkur_no || BAGKUR_DEFAULT_NO;
      const [y, m] = period.split("/").map(Number);
      if (!y || !m) continue;

      const lastCal = daysInMonth(y, m);
      const gDt = parseTrDate(r.giris_tarihi);
      const cDt = parseTrDate(r.cikis_tarihi);

      let bStart = 1, sDisp = `01.${String(m).padStart(2, "0")}.${y}`;
      if (gDt && gDt.y === y && gDt.m === m) {
        bStart = Math.min(gDt.d, 30);
        sDisp = fmtDateObj(gDt);
      }

      let bEnd = 30, eDisp = `${String(lastCal).padStart(2, "0")}.${String(m).padStart(2, "0")}.${y}`;
      if (cDt && cDt.y === y && cDt.m === m) {
        bEnd = cDt.d === lastCal ? 30 : Math.min(cDt.d, 30);
        eDisp = fmtDateObj(cDt);
      } else if (y === docDt.y && m === docDt.m && (r.pdf_gun === null || r.pdf_gun === 0)) {
        bEnd = docDt.d === lastCal ? 30 : Math.min(docDt.d, 30);
        eDisp = `${fmtDateObj(docDt)} (Devam)`;
      }

      let { rawDays, aDays, dedDays, netDays } = calcMonthBagkurNet(
        period, bStart, bEnd, sgk4aDays, sgk4aIntervals, remaining4bCap
      );

      if (r.pdf_gun !== null && r.pdf_gun > 0 && r.pdf_gun <= 30 && aDays === 0 && r.pdf_gun > rawDays) {
        const target = Math.min(30, r.pdf_gun);
        const diff = target - rawDays;
        if ((remaining4bCap.get(period) || 0) >= diff) {
          rawDays = target;
          netDays = target;
          remaining4bCap.set(period, Math.max(0, (remaining4bCap.get(period) || 0) - diff));
        }
      }

      r.raw_bagkur_days = rawDays;
      r.overlap_deducted_days = dedDays;
      r.gun = netDays;
      r.covered_periods = [period];
      coveredMonthly.add(`${bkKey}|${period}`);

      const notes = [];
      notes.push((r.pdf_gun === null || r.pdf_gun === 0) ? `Borçlu/Günsüz (${rawDays}g hesaplandı)` : `PDF: ${r.pdf_gun}g`);
      if (dedDays > 0) notes.push(`4A çakışma (-${dedDays}g)`);
      else if (aDays > 0) notes.push(`Aynı ay 4A: ${aDays}g (çakışma yok)`);

      details.push({
        bagkur_no: bkNo, bagkur_key: bkKey, donem: period,
        start_date: sDisp, end_date: eDisp, pdf_gun: r.pdf_gun,
        raw_days: rawDays, sgk_4a_days: aDays, deducted_days: dedDays,
        net_days: netDays, note: notes.join(" | ")
      });
    }

    rangeRows.sort((a, b) => {
      const da = parseTrDate(a.giris_tarihi), db = parseTrDate(b.giris_tarihi);
      return ((da ? da.ts : 1e18) - (db ? db.ts : 1e18)) || (a.page_index - b.page_index);
    });

    for (const r of rangeRows) {
      const bkKey = r.code || makeBagkurKey(r.bagkur_no);
      const bkNo = r.bagkur_no || BAGKUR_DEFAULT_NO;
      const startDt = parseTrDate(r.giris_tarihi);
      if (!startDt) continue;

      const explicitEnd = parseTrDate(r.cikis_tarihi);
      let endDt;
      if (explicitEnd) {
        if (explicitEnd.d === 1 && (explicitEnd.y > startDt.y || (explicitEnd.y === startDt.y && explicitEnd.m > startDt.m))) {
          endDt = subOneDay(explicitEnd);
        } else {
          endDt = explicitEnd;
        }
      } else {
        endDt = docDt;
      }
      if (endDt.ts < startDt.ts) continue;

      let totRaw = 0, totDed = 0, totNet = 0;
      const periods = [];

      for (const [y, m] of iterYearMonths(startDt, endDt)) {
        const period = `${String(y).padStart(4, "0")}/${String(m).padStart(2, "0")}`;
        if (coveredMonthly.has(`${bkKey}|${period}`)) continue;

        const lastCal = daysInMonth(y, m);
        const bStart = (y === startDt.y && m === startDt.m) ? Math.min(startDt.d, 30) : 1;
        const sDisp = (y === startDt.y && m === startDt.m) ? fmtDateObj(startDt) : `01.${String(m).padStart(2, "0")}.${y}`;
        let bEnd = 30, eDisp = `${String(lastCal).padStart(2, "0")}.${String(m).padStart(2, "0")}.${y}`;
        if (y === endDt.y && m === endDt.m) {
          bEnd = endDt.d === lastCal ? 30 : Math.min(endDt.d, 30);
          eDisp = explicitEnd ? fmtDateObj(endDt) : `${fmtDateObj(endDt)} (Devam)`;
        }

        const { rawDays, aDays, dedDays, netDays } = calcMonthBagkurNet(
          period, bStart, bEnd, sgk4aDays, sgk4aIntervals, remaining4bCap
        );
        totRaw += rawDays; totDed += dedDays; totNet += netDays;
        periods.push(period);

        const notes = [];
        notes.push((r.pdf_gun === null || r.pdf_gun === 0) ? `Borçlu/Günsüz (${rawDays}g hesaplandı)` : `Aralık hesabı (${rawDays}g)`);
        if (dedDays > 0) notes.push(`4A çakışma (-${dedDays}g)`);
        else if (aDays > 0) notes.push(`Aynı ay 4A: ${aDays}g (çakışma yok)`);

        details.push({
          bagkur_no: bkNo, bagkur_key: bkKey, donem: period,
          start_date: sDisp, end_date: eDisp, pdf_gun: r.pdf_gun,
          raw_days: rawDays, sgk_4a_days: aDays, deducted_days: dedDays,
          net_days: netDays, note: notes.join(" | ")
        });
      }

      r.raw_bagkur_days = totRaw;
      r.overlap_deducted_days = totDed;
      r.gun = totNet;
      r.covered_periods = periods;
      if (periods.length && !r.donem) r.donem = periods[0];
    }

    details.sort((a, b) => a.bagkur_no.localeCompare(b.bagkur_no) || a.donem.localeCompare(b.donem));
    return details;
  }

  /* ---------------- Chronological Episodes Builders ---------------- */

  function buildBagkurEpisodes(allRows, codeNames, documentDate) {
    const indexed = [];
    allRows.forEach((r, idx) => { if (r.is_bagkur) indexed.push({ idx, r }); });
    if (!indexed.length) return [];

    indexed.sort((a, b) => {
      if ((a.r.bagkur_no || "") !== (b.r.bagkur_no || "")) return (a.r.bagkur_no || "").localeCompare(b.r.bagkur_no || "");
      const pa = a.r.covered_periods.length ? a.r.covered_periods[0] : (a.r.donem || "9999/99");
      const pb = b.r.covered_periods.length ? b.r.covered_periods[0] : (b.r.donem || "9999/99");
      if (pa !== pb) return pa.localeCompare(pb);
      const oa = (a.r.cikis_tarihi && !a.r.giris_tarihi) ? 0 : (a.r.giris_tarihi ? 1 : 2);
      const ob = (b.r.cikis_tarihi && !b.r.giris_tarihi) ? 0 : (b.r.giris_tarihi ? 1 : 2);
      if (oa !== ob) return oa - ob;
      const da = parseTrDate(a.r.giris_tarihi || a.r.cikis_tarihi);
      const db = parseTrDate(b.r.giris_tarihi || b.r.cikis_tarihi);
      return ((da ? da.ts : 0) - (db ? db.ts : 0)) || (a.idx - b.idx);
    });

    const episodes = [];
    let cur = [];
    let closed = false;

    function flush() {
      if (!cur.length) return;
      const firstR = cur[0].r;
      const lastR = cur[cur.length - 1].r;
      const periods = [];
      for (const item of cur) {
        if (item.r.covered_periods.length) periods.push(...item.r.covered_periods);
        else if (item.r.donem) periods.push(item.r.donem);
      }
      periods.sort();
      const minP = periods[0] || firstR.donem || "-";
      const maxP = periods[periods.length - 1] || lastR.donem || "-";
      const perRange = minP !== maxP ? `${minP} – ${maxP}` : minP;

      let startDisp = "-";
      if (firstR.giris_tarihi) startDisp = firstR.giris_tarihi;
      else if (minP.includes("/")) { const [yy, mm] = minP.split("/"); startDisp = `01.${mm}.${yy}`; }

      let endDisp, isOngoing;
      if (lastR.cikis_tarihi) { endDisp = lastR.cikis_tarihi; isOngoing = false; }
      else { endDisp = `${documentDate} (Devam)`; isOngoing = true; }

      const status = (cur.find((c) => c.r.bagkur_status)?.r.bagkur_status) || "Bağ-Kur (4B)";
      const epCode = firstR.code || makeBagkurKey(firstR.bagkur_no);
      const epCodeName = codeNames[epCode] || makeBagkurDisplayName(firstR.bagkur_no, status);
      const rawDays = cur.reduce((s, c) => s + c.r.raw_bagkur_days, 0);
      const dedDays = cur.reduce((s, c) => s + c.r.overlap_deducted_days, 0);
      const netDays = cur.reduce((s, c) => s + c.r.gun, 0);

      episodes.push({
        episode_id: "",
        bagkur_no: firstR.bagkur_no || BAGKUR_DEFAULT_NO,
        code: epCode,
        code_name: epCodeName,
        status,
        start_date: startDisp,
        end_date: endDisp,
        is_ongoing: isOngoing,
        period_range: perRange,
        raw_days: rawDays,
        deducted_days: dedDays,
        net_days: netDays,
        raw_duration: formatMonthsDays(rawDays),
        net_duration: formatMonthsDays(netDays),
        row_count: cur.length,
        row_indices: cur.map((c) => c.idx)
      });
      cur = [];
      closed = false;
    }

    for (const item of indexed) {
      if (item.r.covered_periods.length > 1) {
        flush();
        cur = [item];
        flush();
        continue;
      }
      let startNew = false;
      if (!cur.length || closed || item.r.giris_tarihi) startNew = true;
      else {
        const prev = cur[cur.length - 1].r;
        if (item.r.bagkur_no !== prev.bagkur_no || item.r.code !== prev.code) startNew = true;
        else if (prev.donem && item.r.donem && item.r.donem !== prev.donem && item.r.donem !== nextPeriod(prev.donem)) startNew = true;
      }
      if (startNew) flush();
      cur.push(item);
      if (item.r.cikis_tarihi) closed = true;
    }
    flush();

    episodes.sort((a, b) => {
      const da = parseTrDate(a.start_date), db = parseTrDate(b.start_date);
      return ((da ? da.ts : 1e18) - (db ? db.ts : 1e18)) || a.period_range.localeCompare(b.period_range);
    });
    episodes.forEach((ep, i) => { ep.episode_id = `bk_ep_${i + 1}`; });
    return episodes;
  }

  function buildSgkEpisodes(allRows, codeNames, workplaceNames, documentDate) {
    const byGroup = new Map();
    allRows.forEach((r, idx) => {
      if (!r.is_bagkur && !r.cancelled) {
        const wp = r.isyeri || "Bilinmiyor";
        const cd = r.code || "Kodsuz";
        const key = `${wp}|${cd}`;
        if (!byGroup.has(key)) byGroup.set(key, { wp, cd, list: [] });
        byGroup.get(key).list.push({ idx, r });
      }
    });

    const episodes = [];
    for (const { wp, cd, list } of byGroup.values()) {
      list.sort((a, b) => {
        const pa = a.r.donem || "9999/99", pb = b.r.donem || "9999/99";
        if (pa !== pb) return pa.localeCompare(pb);
        const oa = (a.r.cikis_tarihi && !a.r.giris_tarihi) ? 0 : (a.r.giris_tarihi ? 1 : 2);
        const ob = (b.r.cikis_tarihi && !b.r.giris_tarihi) ? 0 : (b.r.giris_tarihi ? 1 : 2);
        return (oa - ob) || (a.idx - b.idx);
      });

      let cur = [];
      let closed = false;
      function flush() {
        if (!cur.length) return;
        const firstR = cur[0].r, lastR = cur[cur.length - 1].r;
        const periods = cur.map((c) => c.r.donem).filter(Boolean).sort();
        const minP = periods[0] || "-", maxP = periods[periods.length - 1] || "-";
        const perRange = minP !== maxP ? `${minP} – ${maxP}` : minP;
        let startDisp = "-";
        if (firstR.giris_tarihi) startDisp = firstR.giris_tarihi;
        else if (minP.includes("/")) { const [yy, mm] = minP.split("/"); startDisp = `01.${mm}.${yy}`; }

        const endDisp = lastR.cikis_tarihi ? lastR.cikis_tarihi : (maxP !== "-" ? `${maxP} sonu` : documentDate);
        const { cappedTotal } = sum4aCapped(cur.map((c) => c.r));
        episodes.push({
          episode_id: "",
          code: cd,
          code_name: codeNames[cd] || (cd === "Kodsuz" ? "Meslek Kodu Belirtilmemiş" : "Bilinmeyen Meslek Kodu"),
          isyeri: wp,
          isyeri_name: workplaceNames[wp] || "Ünvan Listesinde Bulunamadı",
          start_date: startDisp,
          end_date: endDisp,
          is_ongoing: !lastR.cikis_tarihi,
          period_range: perRange,
          net_days: cappedTotal,
          net_duration: formatMonthsDays(cappedTotal),
          row_count: cur.length,
          row_indices: cur.map((c) => c.idx)
        });
        cur = [];
        closed = false;
      }

      for (const item of list) {
        let startNew = false;
        if (!cur.length || closed || item.r.giris_tarihi) startNew = true;
        else {
          const prev = cur[cur.length - 1].r;
          if (prev.donem && item.r.donem && item.r.donem !== prev.donem && item.r.donem !== nextPeriod(prev.donem)) startNew = true;
        }
        if (startNew) flush();
        cur.push(item);
        if (item.r.cikis_tarihi) closed = true;
      }
      flush();
    }

    episodes.sort((a, b) => {
      const da = parseTrDate(a.start_date), db = parseTrDate(b.start_date);
      return ((da ? da.ts : 1e18) - (db ? db.ts : 1e18)) || a.period_range.localeCompare(b.period_range);
    });
    episodes.forEach((ep, i) => { ep.episode_id = `sgk_ep_${i + 1}`; });
    return episodes;
  }

  function buildWorkplaceEpisodes(allRows, bagkurEpisodes, workplaceNames, documentDate) {
    const episodes = [];
    const byWp = new Map();
    allRows.forEach((r, idx) => {
      if (!r.is_bagkur && !r.cancelled) {
        const wp = r.isyeri || "Bilinmiyor";
        if (!byWp.has(wp)) byWp.set(wp, []);
        byWp.get(wp).push({ idx, r });
      }
    });

    for (const [wp, list] of byWp.entries()) {
      list.sort((a, b) => {
        const pa = a.r.donem || "9999/99", pb = b.r.donem || "9999/99";
        if (pa !== pb) return pa.localeCompare(pb);
        const oa = (a.r.cikis_tarihi && !a.r.giris_tarihi) ? 0 : (a.r.giris_tarihi ? 1 : 2);
        const ob = (b.r.cikis_tarihi && !b.r.giris_tarihi) ? 0 : (b.r.giris_tarihi ? 1 : 2);
        return (oa - ob) || (a.idx - b.idx);
      });

      let cur = [];
      let closed = false;
      function flush() {
        if (!cur.length) return;
        const firstR = cur[0].r, lastR = cur[cur.length - 1].r;
        const periods = cur.map((c) => c.r.donem).filter(Boolean).sort();
        const minP = periods[0] || "-", maxP = periods[periods.length - 1] || "-";
        const perRange = minP !== maxP ? `${minP} – ${maxP}` : minP;
        let startDisp = "-";
        if (firstR.giris_tarihi) startDisp = firstR.giris_tarihi;
        else if (minP.includes("/")) { const [yy, mm] = minP.split("/"); startDisp = `01.${mm}.${yy}`; }

        const endDisp = lastR.cikis_tarihi ? lastR.cikis_tarihi : `${documentDate} (Evrak Tar.)`;
        const codes = Array.from(new Set(cur.map((c) => c.r.code).filter(Boolean))).sort();
        const { cappedTotal } = sum4aCapped(cur.map((c) => c.r));
        episodes.push({
          episode_id: "",
          isyeri: wp,
          isyeri_name: workplaceNames[wp] || "Ünvan Listesinde Bulunamadı",
          is_bagkur: false,
          profession_codes: codes,
          status: "4A SGK",
          start_date: startDisp,
          end_date: endDisp,
          is_ongoing: !lastR.cikis_tarihi,
          period_range: perRange,
          net_days: cappedTotal,
          raw_days: 0,
          deducted_days: 0,
          duration: formatMonthsDays(cappedTotal),
          row_count: cur.length,
          row_indices: cur.map((c) => c.idx)
        });
        cur = [];
        closed = false;
      }

      for (const item of list) {
        let startNew = false;
        if (!cur.length || closed || item.r.giris_tarihi) startNew = true;
        else {
          const prev = cur[cur.length - 1].r;
          if (prev.donem && item.r.donem && item.r.donem !== prev.donem && item.r.donem !== nextPeriod(prev.donem)) startNew = true;
        }
        if (startNew) flush();
        cur.push(item);
        if (item.r.cikis_tarihi) closed = true;
      }
      flush();
    }

    for (const ep of bagkurEpisodes) {
      episodes.push({
        episode_id: "",
        isyeri: makeBagkurKey(ep.bagkur_no),
        isyeri_name: `Bağ-Kur (No: ${ep.bagkur_no}) — ${ep.code_name}`,
        is_bagkur: true,
        profession_codes: ep.code ? [ep.code] : [],
        status: ep.status,
        start_date: ep.start_date,
        end_date: ep.end_date,
        is_ongoing: ep.is_ongoing,
        period_range: ep.period_range,
        net_days: ep.net_days,
        raw_days: ep.raw_days,
        deducted_days: ep.deducted_days,
        duration: formatMonthsDays(ep.net_days),
        row_count: ep.row_count,
        row_indices: [...ep.row_indices]
      });
    }

    episodes.sort((a, b) => {
      const da = parseTrDate(a.start_date), db = parseTrDate(b.start_date);
      return ((da ? da.ts : 1e18) - (db ? db.ts : 1e18)) || a.period_range.localeCompare(b.period_range);
    });
    episodes.forEach((ep, i) => { ep.episode_id = `wp_ep_${i + 1}`; });
    return episodes;
  }

  /* ---------------- Main Parse Function (Client-Side) ---------------- */

  async function parseSgkPdfBytes(arrayBuffer, filename, onProgress) {
    const t0 = performance.now();
    const pdfjsLib = global.pdfjsLib;
    if (!pdfjsLib) throw new Error("PDF.js kütüphanesi yüklenemedi.");

    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer.slice(0)) });
    const pdfDoc = await loadingTask.promise;
    const numPages = pdfDoc.numPages;

    // Extract pages in small concurrent batches (4 pages at a time) for speed
    const pages = new Array(numPages);
    const BATCH = 4;
    for (let start = 1; start <= numPages; start += BATCH) {
      const jobs = [];
      for (let p = start; p < Math.min(start + BATCH, numPages + 1); p++) {
        jobs.push(extractPageData(pdfDoc, p, pdfjsLib).then((pd) => { pages[p - 1] = pd; }));
      }
      await Promise.all(jobs);
      if (onProgress) onProgress(Math.min(start + BATCH - 1, numPages), numPages);
    }

    const documentDate = extractDocumentDate(pages);
    const { tcNo, docBagkurNo: initialDocBkNo } = extractDocumentMetadata(pages);
    let docBagkurNo = initialDocBkNo;
    const codeNames = extractLegendNames(pages);
    const workplaceNames = extractWorkplaceNames(pages);

    const allRows = [];
    const personNames = new Map();
    let currentSection = "4A";
    let bagkurColMap = {};

    for (const page of pages) {
      const groupedRows = groupPageItems(page.items, page.rects);

      for (const { refY, items } of groupedRows) {
        const sortedX = [...items].sort((a, b) => a.x - b.x);
        const lineText = sortedX.map((it) => it.t).join(" ");
        const lineNorm = normAscii(lineText);

        const mBkInline = lineText.match(BAGKUR_NO_INLINE_RE);
        if (mBkInline && mBkInline[1] !== tcNo) docBagkurNo = mBkInline[1];

        const secChange = detectSectionChange(lineNorm);
        if (secChange !== null) {
          if (secChange !== currentSection) {
            currentSection = secChange;
            if (secChange === "4B") bagkurColMap = {};
          }
          if (findAllDates(lineText).length === 0 && !items.some((it) => parseDonemFlexible(it.t))) {
            continue;
          }
        }
        if (currentSection === "IGNORE") continue;

        if ((lineNorm.includes("belge turu") || lineNorm.includes("meslek kodu")) && lineNorm.includes("donem")) {
          currentSection = "4A";
          continue;
        }

        const hdrCols = detectBagkurTableHeader(items);
        if (hdrCols !== null) {
          if (
            currentSection === "4B" ||
            hdrCols.bagkur_no !== undefined ||
            lineNorm.includes("terk") ||
            lineNorm.includes("basamak") ||
            BAGKUR_MARKER_RE.test(lineText)
          ) {
            currentSection = "4B";
            bagkurColMap = hdrCols;
          }
          continue;
        }

        // Standard SGK table column extraction (exact e-Devlet coordinates)
        let sgrtKolu = "";
        let sgrtStatu = "";
        let sicilNo = null;
        let code = null;
        let codeY = null;
        let profCode4b = null;
        let donem = null;
        let donemY = null;
        let isyeri = null;
        let belge = "";
        let gun = null;
        let girisTarihi = null;
        let cikisTarihi = null;
        let adSoyad = null;

        for (const it of items) {
          const { x, y, t } = it;
          const tn = normAscii(t);
          if (x >= 26 && x <= 50 && ["4a", "4/a", "4b", "4/b", "4c", "4/c"].includes(tn)) {
            sgrtKolu = tn.replace("/", "");
          } else if (x > 50 && x <= 94 && !DATE_RE.test(t) && tn !== "sgrt. statu" && tn !== "statu") {
            sgrtStatu = (sgrtStatu + " " + t).trim();
          } else if (x >= 94 && x <= 145 && isDigits(t) && t.length >= 6 && t !== tcNo) {
            sicilNo = t;
          } else if (x >= 215 && x <= 242 && CODE_RE.test(t)) {
            code = t;
            codeY = y;
          } else if (x >= 215 && x <= 242 && BAGKUR_PROF_CODE_RE.test(t)) {
            profCode4b = t;
            if (codeY === null) codeY = y;
          } else if (x >= 298 && x <= 328 && DONEM_RE.test(t)) {
            donem = t;
            donemY = y;
          } else if (x >= 240 && x <= 278 && isDigits(t) && t.length >= 5) {
            isyeri = t;
          } else if (x >= 330 && x <= 358 && ["asil", "ek", "iptal"].includes(tn)) {
            belge = tn === "asil" ? "Asıl" : (tn === "iptal" ? "İptal" : "Ek");
          } else if (x >= 384 && x <= 416 && DATE_RE.test(t)) {
            girisTarihi = t;
          } else if (x >= 480 && x <= 516 && DATE_RE.test(t)) {
            cikisTarihi = t;
          } else if (x >= 412 && x <= 436 && isDigits(t)) {
            gun = parseInt(t, 10);
          } else if (x >= 142 && x <= 215 && t.length >= 3 && !isDigits(t)) {
            if (t !== "Adı Soyadı" && t !== "Adı" && t !== "Soyadı") adSoyad = t;
          }
        }

        const has4bMarker = sgrtKolu === "4b" || BAGKUR_MARKER_RE.test(lineText);
        const has4aMarker = sgrtKolu === "4a" || SGK_4A_MARKER_RE.test(lineText);
        if (sgrtKolu === "4c") continue;

        let flexDonem = donem;
        let flexDonemY = donemY;
        if (flexDonem === null) {
          for (const it of items) {
            const dp = parseDonemFlexible(it.t);
            if (dp) { flexDonem = dp; flexDonemY = it.y; break; }
            const mDon = it.t.match(/\b(\d{4}\/\d{2})\b/);
            if (mDon) { flexDonem = mDon[1]; flexDonemY = it.y; break; }
          }
        }

        const isDefinite4a = (sgrtKolu === "4a" || code !== null || ["Asıl", "Ek", "İptal"].includes(belge) || has4aMarker)
          && sgrtKolu !== "4b" && !has4bMarker;

        // Case 1: Standard 4A row
        if (donem !== null && gun !== null && (isDefinite4a || (currentSection !== "4B" && !has4bMarker))) {
          const isUnpaidBkCombined = !isDefinite4a && gun === 0 && (has4bMarker || (isyeri && isyeri.length === 10 && isyeri !== tcNo));
          if (!isUnpaidBkCombined) {
            const ry = codeY !== null ? codeY : (donemY !== null ? donemY : refY);
            const [rx, ryb, rw, rh] = matchRowRect(ry, page.rects);
            if (adSoyad) personNames.set(adSoyad, (personNames.get(adSoyad) || 0) + 1);
            allRows.push({
              page_index: page.pageIndex, y_code: ry,
              row_x: rx, row_y_bottom: ryb, row_w: rw, row_h: rh,
              code, isyeri, donem, belge_turu: belge || "Asıl", gun,
              giris_tarihi: girisTarihi, cikis_tarihi: cikisTarihi, ad_soyad: adSoyad,
              cancelled: false, is_bagkur: false, bagkur_no: null, bagkur_status: null,
              bagkur_code_info: null, raw_line_text: lineText, pdf_gun: null,
              raw_bagkur_days: 0, overlap_deducted_days: 0, covered_periods: []
            });
            continue;
          }
        }

        if (isNonServiceMetadataLine(lineNorm, refY)) continue;

        // Case 2: Monthly 4B row
        let isMonthly4b = false;
        if (flexDonem !== null && !isDefinite4a) {
          if (has4bMarker || currentSection === "4B") isMonthly4b = true;
          else if (gun === null) {
            const hasBkNo = (isyeri && isyeri.length === 10 && isyeri !== tcNo)
              || (docBagkurNo && lineText.includes(docBagkurNo))
              || items.some((it) => isDigits(it.t) && it.t.length === 10 && it.t !== tcNo);
            if (hasBkNo) isMonthly4b = true;
          }
        }

        if (isMonthly4b && flexDonem !== null) {
          const bkNo = extractBagkurNoFromItems(items, bagkurColMap, tcNo, docBagkurNo, isyeri || sicilNo);
          const bkWpKey = makeBagkurKey(bkNo);
          const bkCodeKey = profCode4b ? profCode4b : bkWpKey;
          const pdfGun = extractBagkurPdfGun(items, bagkurColMap, gun, bkNo, tcNo);
          const bkStatus = extractBagkurStatus(items, bagkurColMap, adSoyad) || (sgrtStatu || null);

          const rowDates = [];
          for (const it of sortedX) {
            for (const ds of findAllDates(it.t)) rowDates.push({ x: it.x, d: ds });
          }
          if (girisTarihi === null && rowDates.length) {
            if (bagkurColMap.start_date !== undefined) {
              const near = [...rowDates].sort((a, b) => Math.abs(a.x - bagkurColMap.start_date) - Math.abs(b.x - bagkurColMap.start_date));
              if (Math.abs(near[0].x - bagkurColMap.start_date) <= 65 && near[0].d !== cikisTarihi) girisTarihi = near[0].d;
            } else {
              const cand = rowDates.find((rd) => rd.x < 450 && rd.d !== cikisTarihi);
              if (cand) girisTarihi = cand.d;
            }
          }
          if (cikisTarihi === null && rowDates.length) {
            if (bagkurColMap.end_date !== undefined) {
              const near = [...rowDates].sort((a, b) => Math.abs(a.x - bagkurColMap.end_date) - Math.abs(b.x - bagkurColMap.end_date));
              if (Math.abs(near[0].x - bagkurColMap.end_date) <= 65 && near[0].d !== girisTarihi) cikisTarihi = near[0].d;
            } else {
              const cand = rowDates.find((rd) => rd.x >= 450 && rd.d !== girisTarihi);
              if (cand) cikisTarihi = cand.d;
            }
          }

          const ry = flexDonemY !== null ? flexDonemY : refY;
          const [rx, ryb, rw, rh] = matchRowRect(ry, page.rects);
          if (adSoyad) personNames.set(adSoyad, (personNames.get(adSoyad) || 0) + 1);

          allRows.push({
            page_index: page.pageIndex, y_code: ry,
            row_x: rx, row_y_bottom: ryb, row_w: rw, row_h: rh,
            code: bkCodeKey, isyeri: bkWpKey, donem: flexDonem, belge_turu: "4B", gun: 0,
            giris_tarihi: girisTarihi, cikis_tarihi: cikisTarihi, ad_soyad: adSoyad,
            cancelled: false, is_bagkur: true, bagkur_no: bkNo || BAGKUR_DEFAULT_NO,
            bagkur_status: bkStatus, bagkur_code_info: null, raw_line_text: lineText,
            pdf_gun: pdfGun, raw_bagkur_days: 0, overlap_deducted_days: 0, covered_periods: []
          });
          continue;
        }

        // Case 3: Range 4B row (Start Date - End Date, no YYYY/MM)
        if (flexDonem === null && !isDefinite4a && (currentSection === "4B" || has4bMarker)) {
          const rowDates = [];
          for (const it of sortedX) {
            for (const ds of findAllDates(it.t)) rowDates.push({ x: it.x, y: it.y, d: ds });
          }
          if (rowDates.length) {
            let startStr = null, endStr = null;
            if (bagkurColMap.start_date !== undefined) {
              const ns = [...rowDates].sort((a, b) => Math.abs(a.x - bagkurColMap.start_date) - Math.abs(b.x - bagkurColMap.start_date));
              if (Math.abs(ns[0].x - bagkurColMap.start_date) <= 75) startStr = ns[0].d;
            }
            if (bagkurColMap.end_date !== undefined) {
              const ne = [...rowDates].sort((a, b) => Math.abs(a.x - bagkurColMap.end_date) - Math.abs(b.x - bagkurColMap.end_date));
              if (Math.abs(ne[0].x - bagkurColMap.end_date) <= 75 && ne[0].d !== startStr) endStr = ne[0].d;
            }
            if (!startStr) {
              startStr = rowDates[0].d;
              if (rowDates.length >= 2 && !endStr) endStr = rowDates[1].d;
            } else if (!endStr && rowDates.length >= 2) {
              const other = rowDates.find((rd) => rd.d !== startStr);
              if (other) endStr = other.d;
            }

            if (parseTrDate(startStr)) {
              const bkNo = extractBagkurNoFromItems(items, bagkurColMap, tcNo, docBagkurNo, isyeri || sicilNo);
              const bkWpKey = makeBagkurKey(bkNo);
              const bkCodeKey = profCode4b ? profCode4b : bkWpKey;
              const pdfGun = extractBagkurPdfGun(items, bagkurColMap, gun, bkNo, tcNo);
              const bkStatus = extractBagkurStatus(items, bagkurColMap, adSoyad) || (sgrtStatu || null);
              const ry = rowDates[0].y;
              const [rx, ryb, rw, rh] = matchRowRect(ry, page.rects);
              if (adSoyad) personNames.set(adSoyad, (personNames.get(adSoyad) || 0) + 1);

              allRows.push({
                page_index: page.pageIndex, y_code: ry,
                row_x: rx, row_y_bottom: ryb, row_w: rw, row_h: rh,
                code: bkCodeKey, isyeri: bkWpKey, donem: null, belge_turu: "4B", gun: 0,
                giris_tarihi: startStr, cikis_tarihi: endStr, ad_soyad: adSoyad,
                cancelled: false, is_bagkur: true, bagkur_no: bkNo || BAGKUR_DEFAULT_NO,
                bagkur_status: bkStatus, bagkur_code_info: null, raw_line_text: lineText,
                pdf_gun: pdfGun, raw_bagkur_days: 0, overlap_deducted_days: 0, covered_periods: []
              });
            }
          }
        }
      }
    }

    // 4A İptal cancellations by (isyeri, donem) with code + Asıl priority
    const byKey = new Map();
    for (const r of allRows) {
      if (!r.is_bagkur) {
        const k = `${r.isyeri || ""}|${r.donem || ""}`;
        if (!byKey.has(k)) byKey.set(k, []);
        byKey.get(k).push(r);
      }
    }
    for (const grp of byKey.values()) {
      const iptals = grp.filter((r) => r.belge_turu === "İptal");
      if (!iptals.length) continue;
      const actives = grp.filter((r) => r.belge_turu !== "İptal");
      for (const ip of iptals) {
        ip.cancelled = true;
        const ranked = actives
          .filter((a) => !a.cancelled)
          .sort((a, b) => {
            const ca = a.code === ip.code ? 0 : 1, cb = b.code === ip.code ? 0 : 1;
            if (ca !== cb) return ca - cb;
            const aa = a.belge_turu === "Asıl" ? 0 : 1, ab = b.belge_turu === "Asıl" ? 0 : 1;
            return aa - ab;
          });
        const exact = ranked.find((a) => a.gun === ip.gun);
        if (exact) {
          exact.cancelled = true;
        } else {
          const partial = ranked.find((a) => a.gun >= ip.gun);
          if (partial) {
            partial.gun -= ip.gun;
            if (partial.gun === 0) partial.cancelled = true;
          }
        }
      }
    }

    // Compute 4B days + 4A overlap
    const bagkurMonthDetails = computeBagkurDays(allRows, documentDate);

    // Bottom info for 4B
    const allBkNos = new Set(allRows.filter((r) => r.is_bagkur && r.bagkur_no).map((r) => r.bagkur_no));
    if (docBagkurNo) allBkNos.add(docBagkurNo);
    const { bottomInfo, bottomLines } = extractBagkurBottomInfo(pages, workplaceNames, allBkNos);

    const bagkurKeys = new Set();
    for (const r of allRows) {
      if (r.is_bagkur) {
        const bottomDesc = bottomInfo[r.bagkur_no || ""];
        if (r.code && codeNames[r.code]) r.bagkur_code_info = `${r.code} - ${codeNames[r.code]}`;
        else if (bottomDesc) r.bagkur_code_info = bottomDesc;

        if (r.code) {
          bagkurKeys.add(r.code);
          if (!codeNames[r.code]) {
            let dn = makeBagkurDisplayName(r.bagkur_no, r.bagkur_status);
            if (bottomDesc && !dn.includes(bottomDesc)) dn = `${dn} | ${bottomDesc.slice(0, 70)}`;
            codeNames[r.code] = dn;
          }
        }
        if (r.isyeri && !workplaceNames[r.isyeri]) {
          let wd = makeBagkurDisplayName(r.bagkur_no, r.bagkur_status);
          if (r.code && codeNames[r.code] && !r.code.startsWith(BAGKUR_KEY_PREFIX)) {
            wd = `${wd} | ${codeNames[r.code].slice(0, 65)}`;
          } else if (bottomDesc && !wd.includes(bottomDesc)) {
            wd = `${wd} | ${bottomDesc.slice(0, 65)}`;
          }
          workplaceNames[r.isyeri] = wd;
        }
      }
    }

    const bagkurEpisodes = buildBagkurEpisodes(allRows, codeNames, documentDate);
    const sgkEpisodes = buildSgkEpisodes(allRows, codeNames, workplaceNames, documentDate);
    const workplaceEpisodes = buildWorkplaceEpisodes(allRows, bagkurEpisodes, workplaceNames, documentDate);

    // Aggregate summaries
    const summariesMap = new Map();
    let bagkurNetDays = 0, bagkurRawDays = 0, bagkurDeductedDays = 0;

    allRows.forEach((r, idx) => {
      const rp = r.covered_periods.length ? r.covered_periods : (r.donem ? [r.donem] : []);
      if (r.code) {
        if (!summariesMap.has(r.code)) {
          summariesMap.set(r.code, {
            code: r.code,
            name: codeNames[r.code] || "Bilinmeyen Meslek Kodu",
            net_days: 0, total_rows: 0, active_rows: 0,
            workplaces: new Set(), periods: [],
            is_bagkur: r.is_bagkur, raw_days: 0, deducted_days: 0,
            row_indices: []
          });
        }
        const s = summariesMap.get(r.code);
        s.total_rows += 1;
        s.row_indices.push(idx);
      }
      if (!r.cancelled) {
        if (r.is_bagkur) {
          bagkurNetDays += r.gun;
          bagkurRawDays += r.raw_bagkur_days;
          bagkurDeductedDays += r.overlap_deducted_days;
          if (r.code) {
            const s = summariesMap.get(r.code);
            s.net_days += r.gun;
            s.raw_days += r.raw_bagkur_days;
            s.deducted_days += r.overlap_deducted_days;
            s.active_rows += 1;
            s.workplaces.add(r.isyeri || r.code);
            s.periods.push(...rp);
          }
        } else if (r.code) {
          const s = summariesMap.get(r.code);
          s.active_rows += 1;
          if (r.isyeri) s.workplaces.add(r.isyeri);
          s.periods.push(...rp);
        }
      }
    });

    const allActive4a = allRows.filter((r) => !r.is_bagkur && !r.cancelled);
    const { rawTotal: sgk4aRawDays, cappedTotal: sgk4aNetDays, capDeducted: sgk4aCapDeducted } = sum4aCapped(allActive4a);
    const { cappedTotal: codedNetDays } = sum4aCapped(allActive4a.filter((r) => r.code));
    const { cappedTotal: uncodedNetDays } = sum4aCapped(allActive4a.filter((r) => !r.code));
    const totalNetDays = sgk4aNetDays + bagkurNetDays;

    const summaries = Array.from(summariesMap.values()).map((s) => {
      if (!s.is_bagkur) {
        const sRows = s.row_indices.map((i) => allRows[i]).filter((r) => !r.cancelled);
        s.net_days = sum4aCapped(sRows).cappedTotal;
      }
      s.periods.sort();
      const periodRange = s.periods.length ? `${s.periods[0]} – ${s.periods[s.periods.length - 1]}` : "-";
      return {
        code: s.code,
        name: s.name,
        net_days: s.net_days,
        raw_days: s.raw_days,
        deducted_days: s.deducted_days,
        duration: formatMonthsDays(s.net_days),
        period_range: periodRange,
        workplaces_count: s.workplaces.size,
        total_rows: s.total_rows,
        is_bagkur: s.is_bagkur,
        row_indices: s.row_indices
      };
    }).sort((a, b) => (b.net_days - a.net_days) || a.code.localeCompare(b.code));

    let personName = "Belirtilmemiş";
    let bestCnt = 0;
    for (const [nm, cnt] of personNames.entries()) {
      if (cnt > bestCnt) { bestCnt = cnt; personName = nm; }
    }

    const elapsedMs = Math.round(performance.now() - t0);

    return {
      filename: filename || "sgk_dokum.pdf",
      page_count: numPages,
      elapsed_ms: elapsedMs,
      person_name: personName,
      document_date: documentDate,
      total_net_days: totalNetDays,
      sgk_4a_net_days: sgk4aNetDays,
      sgk_4a_raw_days: sgk4aRawDays,
      sgk_4a_cap_deducted: sgk4aCapDeducted,
      coded_net_days: codedNetDays,
      uncoded_net_days: uncodedNetDays,
      bagkur_net_days: bagkurNetDays,
      bagkur_raw_days: bagkurRawDays,
      bagkur_deducted_days: bagkurDeductedDays,
      bagkur_net_duration: formatMonthsDays(bagkurNetDays),
      bagkur_keys: Array.from(bagkurKeys).sort(),
      rows: allRows,
      summaries,
      workplace_episodes: workplaceEpisodes,
      bagkur_episodes: bagkurEpisodes,
      sgk_episodes: sgkEpisodes,
      bagkur_month_details: bagkurMonthDetails,
      bagkur_bottom_lines: bottomLines
    };
  }

  /* ---------------- Unified Mixed Selection Summary ---------------- */

  function computeUnifiedSelectionSummary(doc, selectedRowIndices) {
    const idxSet = new Set(selectedRowIndices);
    const validIndices = Array.from(idxSet).filter((i) => i >= 0 && i < doc.rows.length).sort((a, b) => a - b);
    const activeRows = validIndices.map((i) => doc.rows[i]).filter((r) => !r.cancelled);

    if (!activeRows.length) {
      return {
        has_selection: false,
        document_date: doc.document_date,
        start_date: "-",
        end_date: "-",
        end_is_document_date: false,
        sgk_days: 0,
        sgk_raw_days: 0,
        sgk_cap_deducted: 0,
        sgk_capped_months: [],
        bagkur_days: 0,
        bagkur_raw_days: 0,
        bagkur_deducted_days: 0,
        total_days: 0,
        total_duration: "0 gün",
        selected_row_count: 0,
        explanation: "Henüz seçim yapılmadı.",
        report_text: "Özet oluşturmak için yukarıdaki sekmelerden en az bir kayıt veya dönem seçin."
      };
    }

    const active4a = activeRows.filter((r) => !r.is_bagkur);
    const active4b = activeRows.filter((r) => r.is_bagkur);
    const { rawTotal: sgkRawDays, cappedTotal: sgkDays, capDeducted: sgkCapDeducted, overMonths } = sum4aCapped(active4a);
    const bagkurDays = active4b.reduce((s, r) => s + r.gun, 0);
    const bagkurRawDays = active4b.reduce((s, r) => s + r.raw_bagkur_days, 0);
    const bagkurDedDays = active4b.reduce((s, r) => s + r.overlap_deducted_days, 0);
    const totalDays = sgkDays + bagkurDays;

    // Earliest start date
    const startCands = [];
    for (const r of activeRows) {
      const dt = parseTrDate(r.giris_tarihi);
      if (dt) { startCands.push(dt); continue; }
      let fbDt = null;
      if (!r.is_bagkur && r.isyeri) {
        for (const prev of doc.rows) {
          if (prev === r) break;
          if (prev.isyeri === r.isyeri && prev.giris_tarihi) {
            const c = parseTrDate(prev.giris_tarihi);
            if (c) fbDt = c;
          }
        }
      }
      if (fbDt) { startCands.push(fbDt); continue; }
      const per = r.covered_periods.length ? r.covered_periods[0] : r.donem;
      if (per && per.includes("/")) {
        const [yy, mm] = per.split("/").map(Number);
        if (yy && mm) startCands.push({ y: yy, m: mm, d: 1, ts: Date.UTC(yy, mm - 1, 1) });
      }
    }
    startCands.sort((a, b) => a.ts - b.ts);
    const earliestStartStr = startCands.length ? fmtDateObj(startCands[0]) : "-";

    // Latest end date (if ongoing / no exit date -> document_date)
    let latestRow = activeRows[0];
    function endSortKey(r) {
      const per = r.covered_periods.length ? r.covered_periods[r.covered_periods.length - 1] : (r.donem || "0000/00");
      const cDt = parseTrDate(r.cikis_tarihi);
      const gDt = parseTrDate(r.giris_tarihi);
      return { per, ongoing: cDt ? 0 : 1, ts: cDt ? cDt.ts : (gDt ? gDt.ts : 0) };
    }
    let bestK = endSortKey(latestRow);
    for (let i = 1; i < activeRows.length; i++) {
      const k = endSortKey(activeRows[i]);
      if (
        k.per > bestK.per ||
        (k.per === bestK.per && k.ongoing > bestK.ongoing) ||
        (k.per === bestK.per && k.ongoing === bestK.ongoing && k.ts > bestK.ts)
      ) {
        latestRow = activeRows[i];
        bestK = k;
      }
    }
    const latestExit = parseTrDate(latestRow.cikis_tarihi);
    const endDateStr = latestExit ? fmtDateObj(latestExit) : doc.document_date;
    const endIsDocDate = !latestExit;

    const explanation = `${formatTrInt(sgkDays)} gün SGK'lı, ${formatTrInt(bagkurDays)} gün Bağ-Kur'lu olarak toplam ${formatTrInt(totalDays)} gün primi vardır.`;
    const endDisplay = endIsDocDate ? `${endDateStr} (Çıkış yok - Evrak tarihi)` : endDateStr;

    const lines = [
      "SGK & BAĞ-KUR (4B) SEÇİLİ KAYITLAR ÖZET RAPORU",
      "=".repeat(64),
      `Sigortalı Adı Soyadı            : ${doc.person_name}`,
      `Evrak Tarihi (SGK Belge Tarihi) : ${doc.document_date}`,
      `Başlangıç Tarihi (En Eski)      : ${earliestStartStr}`,
      `Bitiş Tarihi                    : ${endDisplay}`,
      `Toplam Prim Günü                : ${formatTrInt(totalDays)} gün (${formatMonthsDays(totalDays)})`,
      `  - 4A (SGK) Prim Günü          : ${formatTrInt(sgkDays)} gün` +
        (sgkCapDeducted > 0 ? ` (Ham: ${formatTrInt(sgkRawDays)}g, 30g/ay tavan: -${formatTrInt(sgkCapDeducted)}g)` : ""),
      `  - 4B (Bağ-Kur) Prim Günü      : ${formatTrInt(bagkurDays)} gün` +
        (bagkurDedDays > 0 ? ` (Brüt: ${formatTrInt(bagkurRawDays)}g, 4A Çakışma: -${formatTrInt(bagkurDedDays)}g)` : ""),
      "",
      "AÇIKLAMA:",
      explanation
    ];

    if (overMonths.length) {
      lines.push("");
      lines.push(`4A Aylık 30 Gün Tavanı Uygulanan Aylar (${overMonths.length} ay, -${formatTrInt(sgkCapDeducted)}g):`);
      for (const om of overMonths) {
        lines.push(`  - ${om.donem}: ${om.raw_days} gün -> 30 gün (-${om.deducted} gün)`);
      }
    }

    lines.push("", `Seçilen Dönem / İşletme Dökümü (${activeRows.length} aktif satır)`, "-".repeat(64));
    for (const ep of doc.workplace_episodes) {
      const hits = ep.row_indices.filter((i) => idxSet.has(i) && !doc.rows[i].cancelled);
      if (!hits.length) continue;
      const hitRows = hits.map((i) => doc.rows[i]);
      const dSum = ep.is_bagkur ? hitRows.reduce((s, r) => s + r.gun, 0) : sum4aCapped(hitRows).cappedTotal;
      const kind = ep.is_bagkur ? "4B Bağ-Kur" : "4A SGK";
      const codesLbl = ep.profession_codes.length ? ep.profession_codes.join(", ") : "Kodsuz";
      lines.push(`• [${kind}] ${ep.start_date} – ${ep.end_date} | ${ep.isyeri} (${ep.isyeri_name.slice(0, 52)}) | Kod: ${codesLbl} | ${formatMonthsDays(dSum)}`);
    }

    return {
      has_selection: true,
      document_date: doc.document_date,
      start_date: earliestStartStr,
      end_date: endDateStr,
      end_is_document_date: endIsDocDate,
      sgk_days: sgkDays,
      sgk_raw_days: sgkRawDays,
      sgk_cap_deducted: sgkCapDeducted,
      sgk_capped_months: overMonths,
      bagkur_days: bagkurDays,
      bagkur_raw_days: bagkurRawDays,
      bagkur_deducted_days: bagkurDedDays,
      total_days: totalDays,
      total_duration: formatMonthsDays(totalDays),
      selected_row_count: activeRows.length,
      explanation,
      report_text: lines.join("\n")
    };
  }

  /* ---------------- Client-Side PDF Highlighting via pdf-lib ---------------- */

  async function highlightSgkPdfBytes(pdfArrayBuffer, doc, selectedRowIndices, opts = {}) {
    const PDFLib = global.PDFLib;
    if (!PDFLib) throw new Error("pdf-lib kütüphanesi yüklenemedi.");

    const colorName = opts.colorName || "Sarı";
    const bkColorName = opts.bagkurColorName && HIGHLIGHT_COLORS[opts.bagkurColorName]
      ? opts.bagkurColorName
      : colorName;
    const includeCancelled = opts.includeCancelled !== false;

    const rgbaMain = HIGHLIGHT_COLORS[colorName] || HIGHLIGHT_COLORS["Sarı"];
    const rgbaBk = HIGHLIGHT_COLORS[bkColorName] || rgbaMain;

    const idxSet = new Set(selectedRowIndices);
    const byPage = new Map();
    let totalHighlighted = 0;

    for (const idx of idxSet) {
      const row = doc.rows[idx];
      if (!row) continue;
      if (!includeCancelled && row.cancelled) continue;
      if (!byPage.has(row.page_index)) byPage.set(row.page_index, []);
      byPage.get(row.page_index).push(row);
      totalHighlighted++;
    }

    const pdfDoc = await PDFLib.PDFDocument.load(pdfArrayBuffer.slice(0), { ignoreEncryption: true });
    const pages = pdfDoc.getPages();

    for (const [pi, rows] of byPage.entries()) {
      const page = pages[pi];
      if (!page) continue;
      for (const r of rows) {
        const [cr, cg, cb, alpha] = r.is_bagkur ? rgbaBk : rgbaMain;
        page.drawRectangle({
          x: r.row_x,
          y: r.row_y_bottom,
          width: r.row_w,
          height: r.row_h,
          color: PDFLib.rgb(cr, cg, cb),
          opacity: alpha,
          borderWidth: 0
        });
      }
    }

    const savedBytes = await pdfDoc.save({ useObjectStreams: true });
    return { bytes: savedBytes, highlightedCount: totalHighlighted };
  }

  global.SgkEngine = {
    HIGHLIGHT_COLORS,
    HIGHLIGHT_SWATCHES,
    formatTrInt,
    formatMonthsDays,
    parseSgkPdfBytes,
    computeUnifiedSelectionSummary,
    highlightSgkPdfBytes
  };
})(window);
