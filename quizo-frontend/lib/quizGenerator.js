/**
 * Real Document / Image / Text Extractor & Quiz Generator
 * - Uses Mozilla `pdfjs-dist` for accurate Unicode PDF text extraction + embedded PDF image extraction.
 * - Uses `jszip` + XML DOM parsing for accurate DOCX paragraph extraction + embedded `word/media/*` image extraction.
 * - Generates 100% unique, distinct quiz questions strictly from the uploaded file content,
 *   attaching extracted PDF/DOCX pictures directly to their corresponding questions.
 */

const STOP_WORDS = new Set([
  "about", "above", "after", "again", "against", "almost", "along", "already", "also",
  "although", "always", "among", "another", "around", "because", "before", "being",
  "below", "between", "both", "cannot", "could", "does", "doing", "down", "during",
  "each", "either", "every", "first", "found", "from", "further", "have", "having",
  "here", "however", "into", "just", "know", "large", "later", "like", "make", "many",
  "more", "most", "much", "must", "need", "never", "next", "only", "other", "over",
  "part", "same", "several", "should", "since", "small", "some", "still", "such",
  "take", "than", "that", "their", "them", "then", "there", "these", "they", "this",
  "those", "through", "time", "under", "until", "upon", "used", "using", "very",
  "want", "well", "were", "what", "when", "where", "which", "while", "will", "with",
  "within", "without", "would", "your", "example", "following", "given", "question",
  "answer", "notes", "guide", "chapter", "section", "page", "figure", "table",
]);

/** Clean up a filename into a readable topic title */
export function deriveTopicFromFileName(fileName = "") {
  const withoutExt = String(fileName || "")
    .replace(/\.[^/.]+$/, "")
    .replace(/\(\d+\)/g, " ")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return withoutExt || "Uploaded Study Material";
}

/** Strict readability filter so garbled binary / symbol noise can never appear in questions */
function isReadableHumanText(str) {
  const s = String(str || "").trim();
  if (s.length < 12) return false;
  const words = s.match(/\b[A-Za-z]{2,}\b/g) || [];
  if (words.length < 3) return false;

  // Reject lines dominated by non-alphanumeric punctuation / binary artifacts
  const alphaNum = (s.match(/[A-Za-z0-9\s]/g) || []).length;
  const ratio = alphaNum / s.length;
  if (ratio < 0.72) return false;

  // Reject single-letter scattered glyph noise (e.g. "w r P ; _i | @ w 2")
  const singleCharTokens = (s.match(/(?:^|\s)[A-Za-z0-9](?=\s|$)/g) || []).length;
  const totalTokens = s.split(/\s+/).length;
  if (totalTokens >= 5 && singleCharTokens / totalTokens > 0.45) return false;

  return true;
}

/** Clean a single line of extracted document text */
function cleanLine(str) {
  return String(str || "")
    .replace(/\u00a0/g, " ")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Compress a Blob or ImageBitmap/Canvas into a crisp lightweight JPEG data URL */
async function blobToCompressedDataUrl(blob, maxDim = 900, quality = 0.8) {
  if (typeof window === "undefined") return "";
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new window.Image();
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve("");
    };
    img.onload = () => {
      URL.revokeObjectURL(url);
      // Skip tiny spacer pixels or decorative bullets
      if ((img.width || 0) < 75 || (img.height || 0) < 55) {
        resolve("");
        return;
      }
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve("");
        return;
      }
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      try {
        resolve(canvas.toDataURL("image/jpeg", quality));
      } catch {
        resolve("");
      }
    };
    img.src = url;
  });
}

/** Convert a PDF.js image object (ImageBitmap or raw RGB/RGBA/Grayscale buffer) to JPEG data URL */
function pdfImageObjToDataUrl(imgObj, maxDim = 900, quality = 0.8) {
  if (typeof document === "undefined" || !imgObj) return "";
  const srcW = Number(imgObj.width || imgObj.bitmap?.width || 0);
  const srcH = Number(imgObj.height || imgObj.bitmap?.height || 0);
  if (srcW < 85 || srcH < 60) return "";

  try {
    const srcCanvas = document.createElement("canvas");
    srcCanvas.width = srcW;
    srcCanvas.height = srcH;
    const srcCtx = srcCanvas.getContext("2d");
    if (!srcCtx) return "";

    if (imgObj.bitmap) {
      srcCtx.drawImage(imgObj.bitmap, 0, 0);
    } else if (imgObj.data && imgObj.data.length > 0) {
      const data = imgObj.data;
      const rgba = new Uint8ClampedArray(srcW * srcH * 4);
      const pixelCount = srcW * srcH;

      if (data.length === pixelCount * 4) {
        rgba.set(data);
      } else if (data.length === pixelCount * 3) {
        for (let i = 0, j = 0; i < data.length; i += 3, j += 4) {
          rgba[j] = data[i];
          rgba[j + 1] = data[i + 1];
          rgba[j + 2] = data[i + 2];
          rgba[j + 3] = 255;
        }
      } else if (data.length === pixelCount) {
        for (let i = 0, j = 0; i < data.length; i += 1, j += 4) {
          rgba[j] = data[i];
          rgba[j + 1] = data[i];
          rgba[j + 2] = data[i];
          rgba[j + 3] = 255;
        }
      } else {
        return "";
      }

      const imageData = new ImageData(rgba, srcW, srcH);
      srcCtx.putImageData(imageData, 0, 0);
    } else {
      return "";
    }

    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const outW = Math.max(1, Math.round(srcW * scale));
    const outH = Math.max(1, Math.round(srcH * scale));
    const outCanvas = document.createElement("canvas");
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext("2d");
    if (!outCtx) return "";
    outCtx.fillStyle = "#FFFFFF";
    outCtx.fillRect(0, 0, outW, outH);
    outCtx.drawImage(srcCanvas, 0, 0, outW, outH);
    return outCanvas.toDataURL("image/jpeg", quality);
  } catch {
    return "";
  }
}

/** Wait safely for a PDF.js page object without hanging */
function resolvePdfObject(objs, name, timeoutMs = 1500) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (!settled) {
        settled = true;
        resolve(val || null);
      }
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    try {
      if (objs.has && objs.has(name)) {
        clearTimeout(timer);
        done(objs.get(name));
        return;
      }
      objs.get(name, (val) => {
        clearTimeout(timer);
        done(val);
      });
    } catch {
      clearTimeout(timer);
      done(null);
    }
  });
}

/**
 * Extract clean Unicode text per page AND embedded images from a real PDF using pdfjs-dist.
 * Returns { text, sections: [{ text, page, images }], images: [{ dataUrl, page, name }] }.
 */
async function extractPdfContent(arrayBuffer) {
  const pdfjs = await import("pdfjs-dist");
  if (typeof window !== "undefined") {
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  }

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(arrayBuffer),
    useSystemFonts: true,
    isEvalSupported: false,
  });
  const pdf = await loadingTask.promise;
  const maxPages = Math.min(pdf.numPages, 35);
  const OPS = pdfjs.OPS || {};
  const imageOpCodes = new Set(
    [OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageXObjectRepeat].filter(
      (v) => typeof v === "number"
    )
  );

  const sections = [];
  const allImages = [];
  const seenImageKeys = new Set();

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    const page = await pdf.getPage(pageNum);

    // 1. Line-aware text extraction (groups spans by Y coordinate)
    const textContent = await page.getTextContent();
    const linesByY = [];
    for (const item of textContent.items || []) {
      const str = typeof item.str === "string" ? item.str : "";
      if (!str) continue;
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5] / 3) * 3 : 0;
      const x = Array.isArray(item.transform) ? item.transform[4] : 0;

      let row = linesByY.find((r) => Math.abs(r.y - y) <= 4);
      if (!row) {
        row = { y, parts: [] };
        linesByY.push(row);
      }
      row.parts.push({ x, str });
    }

    linesByY.sort((a, b) => b.y - a.y);
    const pageLines = linesByY
      .map((row) =>
        cleanLine(
          row.parts
            .sort((a, b) => a.x - b.x)
            .map((p) => p.str)
            .join(" ")
        )
      )
      .filter((line) => line.length > 0);

    // 2. Extract embedded images on this page (cap at 12 total images across document)
    const pageImages = [];
    if (allImages.length < 12 && typeof document !== "undefined") {
      try {
        const opList = await page.getOperatorList();
        const fnArray = opList?.fnArray || [];
        const argsArray = opList?.argsArray || [];

        for (let i = 0; i < fnArray.length && pageImages.length < 3 && allImages.length < 12; i++) {
          const fn = fnArray[i];
          if (!imageOpCodes.has(fn)) continue;
          const arg0 = argsArray[i]?.[0];

          let imgObj = null;
          let dedupeKey = "";

          if (fn === OPS.paintInlineImageXObject && arg0 && typeof arg0 === "object") {
            imgObj = arg0;
            dedupeKey = `inline_${pageNum}_${i}`;
          } else if (typeof arg0 === "string") {
            dedupeKey = `obj_${arg0}`;
            if (seenImageKeys.has(dedupeKey)) continue;
            imgObj = await resolvePdfObject(page.objs, arg0);
            if (!imgObj && page.commonObjs) {
              imgObj = await resolvePdfObject(page.commonObjs, arg0, 600);
            }
          }

          if (!imgObj || (dedupeKey && seenImageKeys.has(dedupeKey))) continue;
          const dataUrl = pdfImageObjToDataUrl(imgObj);
          if (dataUrl) {
            if (dedupeKey) seenImageKeys.add(dedupeKey);
            const record = {
              dataUrl,
              page: pageNum,
              name: `PDF Page ${pageNum} Figure ${pageImages.length + 1}`,
            };
            pageImages.push(record);
            allImages.push(record);
          }
        }
      } catch {
        // Never fail text extraction if an individual PDF image stream uses an exotic color space
      }
    }

    const pageText = pageLines.join("\n").trim();
    if (pageText || pageImages.length > 0) {
      sections.push({ page: pageNum, text: pageText, images: pageImages });
    }
  }

  return {
    text: sections.map((s) => s.text).filter(Boolean).join("\n\n"),
    sections,
    images: allImages,
  };
}

/**
 * Extract clean paragraphs AND embedded images (mapped to their exact paragraphs!)
 * from a real .docx archive using JSZip + DOMParser.
 */
async function extractDocxContent(arrayBuffer) {
  const JSZipModule = await import("jszip");
  const JSZip = JSZipModule.default || JSZipModule;
  const zip = await JSZip.loadAsync(arrayBuffer);

  // 1. Parse relationships (word/_rels/document.xml.rels) to map rId -> media path
  const relMap = new Map();
  const relsFile = zip.file("word/_rels/document.xml.rels");
  if (relsFile) {
    const relsXml = await relsFile.async("string");
    const relRegex = /Id="([^"]+)"[^>]*Target="([^"]+)"/g;
    let m;
    while ((m = relRegex.exec(relsXml)) !== null) {
      const target = m[2].replace(/^\/+/, "");
      const fullPath = target.startsWith("word/") ? target : `word/${target}`;
      relMap.set(m[1], fullPath);
    }
  }

  // 2. Pre-decode embedded media images cleanly via Canvas
  const mediaDataUrls = new Map();
  const allImages = [];
  const mediaEntries = Object.keys(zip.files).filter((p) =>
    /^word\/media\/.+\.(png|jpe?g|webp|gif|bmp)$/i.test(p)
  );

  for (let i = 0; i < mediaEntries.length && allImages.length < 12; i++) {
    const mediaPath = mediaEntries[i];
    try {
      const blob = await zip.file(mediaPath).async("blob");
      const dataUrl = await blobToCompressedDataUrl(blob);
      if (dataUrl) {
        const record = {
          dataUrl,
          page: i + 1,
          name: mediaPath.split("/").pop() || `Document Picture ${i + 1}`,
        };
        mediaDataUrls.set(mediaPath, record);
        allImages.push(record);
      }
    } catch {
      // Skip unsupported image formats like WMF/EMF
    }
  }

  // 3. Parse word/document.xml paragraphs in exact document order
  const docFile = zip.file("word/document.xml");
  if (!docFile) {
    return { text: "", sections: [], images: allImages };
  }

  const docXml = await docFile.async("string");
  const sections = [];

  if (typeof DOMParser !== "undefined") {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(docXml, "application/xml");
    const paragraphs = Array.from(xmlDoc.getElementsByTagName("w:p"));

    let chunkLines = [];
    let chunkImages = [];
    let sectionNum = 1;

    const flushChunk = () => {
      const text = chunkLines.join("\n").trim();
      if (text || chunkImages.length > 0) {
        sections.push({ page: sectionNum++, text, images: [...chunkImages] });
      }
      chunkLines = [];
      chunkImages = [];
    };

    for (const p of paragraphs) {
      const textNodes = Array.from(p.getElementsByTagName("w:t"));
      const line = cleanLine(textNodes.map((n) => n.textContent || "").join(""));

      // Detect embedded images in this paragraph via DrawingML <a:blip r:embed="..."> or VML <v:imagedata r:id="...">
      const paraImages = [];
      const blips = [
        ...Array.from(p.getElementsByTagName("a:blip")),
        ...Array.from(p.getElementsByTagName("v:imagedata")),
      ];
      for (const node of blips) {
        const rId =
          node.getAttribute("r:embed") ||
          node.getAttribute("r:id") ||
          node.getAttribute("embed") ||
          "";
        const mediaPath = relMap.get(rId);
        const imgRec = mediaPath ? mediaDataUrls.get(mediaPath) : null;
        if (imgRec && !paraImages.some((x) => x.dataUrl === imgRec.dataUrl)) {
          paraImages.push(imgRec);
        }
      }

      if (line) chunkLines.push(line);
      if (paraImages.length > 0) {
        chunkImages.push(...paraImages);
        // Group each image tightly with its nearby text so the right question inherits it
        if (chunkLines.length >= 2) {
          flushChunk();
        }
      } else if (chunkLines.length >= 6) {
        flushChunk();
      }
    }
    flushChunk();
  } else {
    // Non-DOM fallback
    const lines = docXml
      .replace(/<\/w:p>/g, "\n")
      .replace(/<[^>]+>/g, " ")
      .split("\n")
      .map(cleanLine)
      .filter((l) => l.length > 2);
    sections.push({ page: 1, text: lines.join("\n"), images: allImages });
  }

  return {
    text: sections.map((s) => s.text).filter(Boolean).join("\n\n"),
    sections,
    images: allImages,
  };
}

/** Read an uploaded Image file as compressed Data URL */
async function readImageAsDataUrl(file) {
  const compressed = await blobToCompressedDataUrl(file, 960, 0.82);
  if (compressed) return compressed;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => resolve("");
    reader.readAsDataURL(file);
  });
}

/**
 * Extract readable text + embedded images from a user-selected File (PDF, DOCX, TXT, or Image).
 * Returns { text, sections, images, previewUrl, fileName, fileType, charCount }.
 */
export async function readUploadedSource(file) {
  if (!file) {
    return {
      text: "",
      sections: [],
      images: [],
      previewUrl: "",
      fileName: "",
      fileType: "text",
      charCount: 0,
    };
  }

  const lowerName = (file.name || "").toLowerCase();
  const mime = (file.type || "").toLowerCase();

  // Image upload
  if (mime.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/.test(lowerName)) {
    const previewUrl = await readImageAsDataUrl(file);
    return {
      text: "",
      sections: [],
      images: previewUrl ? [{ dataUrl: previewUrl, page: 1, name: file.name }] : [],
      previewUrl,
      fileName: file.name,
      fileType: "image",
      charCount: 0,
    };
  }

  // Plain text / markdown
  if (mime.startsWith("text/") || /\.(txt|md|csv)$/.test(lowerName)) {
    const text = (await file.text()).trim();
    return {
      text,
      sections: [{ page: 1, text, images: [] }],
      images: [],
      previewUrl: "",
      fileName: file.name,
      fileType: "document",
      charCount: text.length,
    };
  }

  const buffer = await file.arrayBuffer();

  // Real DOCX extraction (text + word/media/* pictures)
  if (lowerName.endsWith(".docx") || mime.includes("wordprocessingml")) {
    const { text, sections, images } = await extractDocxContent(buffer);
    return {
      text,
      sections,
      images,
      previewUrl: images[0]?.dataUrl || "",
      fileName: file.name,
      fileType: "document",
      charCount: text.length,
    };
  }

  // Real PDF extraction (pdfjs-dist Unicode text + embedded PDF images)
  if (lowerName.endsWith(".pdf") || mime === "application/pdf") {
    const { text, sections, images } = await extractPdfContent(buffer);
    return {
      text,
      sections,
      images,
      previewUrl: images[0]?.dataUrl || "",
      fileName: file.name,
      fileType: "document",
      charCount: text.length,
    };
  }

  // Legacy .doc fallback (strictly filtered for readable human sentences only)
  const rawLines = new TextDecoder("utf-8", { fatal: false })
    .decode(new Uint8Array(buffer))
    .split(/\r?\n/)
    .map(cleanLine)
    .filter(isReadableHumanText);
  const text = rawLines.join("\n").slice(0, 12000);

  return {
    text,
    sections: text ? [{ page: 1, text, images: [] }] : [],
    images: [],
    previewUrl: "",
    fileName: file.name,
    fileType: "document",
    charCount: text.length,
  };
}

/** Trim an option cleanly at word boundaries */
function clampText(str, maxLen = 96) {
  const clean = cleanLine(str).replace(/[.!?;,:-]+$/, "").trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

/** Deterministic option placement with strict uniqueness across all 4 options */
function buildMcqOptions(correctAnswer, distractorPool, seed = 0) {
  const unique = [];
  const seen = new Set();

  const tryAdd = (raw) => {
    const clean = clampText(raw, 96);
    if (!clean || clean.length < 2) return false;
    const key = clean.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    unique.push(clean);
    return true;
  };

  tryAdd(correctAnswer);
  for (const d of distractorPool) {
    if (unique.length >= 4) break;
    tryAdd(d);
  }

  const backupChoices = [
    "None of the other statements listed",
    "Not applicable in this context",
    "Applies only during initialization failure",
    "Disabled automatically by default",
  ];
  for (const b of backupChoices) {
    if (unique.length >= 4) break;
    tryAdd(b);
  }

  const four = unique.slice(0, 4);
  const targetIdx = Math.abs(seed * 3 + 1) % four.length;
  const [correct] = four.splice(0, 1);
  four.splice(targetIdx, 0, correct);

  return { options: four, correctIndex: targetIdx };
}

/** Parse structured knowledge units from the uploaded file's sections */
function parseKnowledgeUnits(sections, fallbackText) {
  const normalizedSections =
    Array.isArray(sections) && sections.length > 0
      ? sections
      : [{ page: 1, text: String(fallbackText || ""), images: [] }];

  const qaPairs = [];
  const definitions = [];
  const facts = [];
  const allKeywords = new Map();

  const registerKeywords = (text) => {
    const words = String(text || "").match(/\b[A-Za-z][A-Za-z0-9+#-]{2,}\b/g) || [];
    for (const w of words) {
      const lower = w.toLowerCase();
      if (STOP_WORDS.has(lower) || /^\d+$/.test(lower)) continue;
      const prev = allKeywords.get(lower);
      allKeywords.set(lower, { count: (prev?.count || 0) + 1, display: prev?.display || w });
    }
  };

  for (const sec of normalizedSections) {
    const secImage = sec.images?.[0]?.dataUrl || "";
    const secImageName = sec.images?.[0]?.name || "";
    const lines = String(sec.text || "")
      .split(/\r?\n/)
      .map(cleanLine)
      .filter((l) => l.length >= 4);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!isReadableHumanText(line)) continue;
      registerKeywords(line);

      // 1. Explicit Q&A / Viva Guide pattern: line ending with '?' or starting with Q1. / Question:
      const isExplicitQ =
        /^(?:Q\s*\d*[.):-]?\s+|Question\s*\d*[.):-]?\s+|\d+[.)]\s+)/i.test(line) &&
        line.includes("?") &&
        line.length >= 16;
      const isStandaloneQ = line.endsWith("?") && line.length >= 18 && line.length <= 180;

      if (isExplicitQ || isStandaloneQ) {
        const cleanQ = line
          .replace(/^(?:Q\s*\d*[.):-]?\s+|Question\s*\d*[.):-]?\s+|\d+[.)]\s+|[-*•]\s+)/i, "")
          .trim();

        // Collect answer from the next 1-2 lines
        let ansParts = [];
        for (let k = i + 1; k < Math.min(lines.length, i + 3); k++) {
          const nextLine = lines[k];
          if (!isReadableHumanText(nextLine)) continue;
          if (nextLine.endsWith("?") || /^(?:Q\s*\d*[.):-]|Question\s*\d*)/i.test(nextLine)) break;
          const stripped = nextLine.replace(/^(?:Ans(?:wer)?|A)[.):-]?\s+/i, "").trim();
          if (stripped.length >= 8) {
            ansParts.push(stripped);
            if (stripped.length >= 45) break;
          }
        }

        const answer = ansParts.join(" ").trim();
        if (cleanQ.length >= 14 && answer.length >= 10 && isReadableHumanText(answer)) {
          qaPairs.push({
            question: cleanQ,
            answer,
            imageUrl: secImage,
            imageName: secImageName,
            page: sec.page,
          });
          i += ansParts.length;
          continue;
        }
      }

      // 2. Definition / Key-Value pattern: "Term: definition" or "Term - definition" or "Term is/means/refers to ..."
      const cleanedNoBullet = line.replace(/^(?:\d+[.)]\s+|[-*•●▪]\s+)/, "").trim();
      const defMatch = cleanedNoBullet.match(
        /^([A-Za-z][A-Za-z0-9\s/+.#()-]{2,42}?)\s*(?::|—|–|\s-\s|\bis defined as\b|\brefers to\b|\bmeans\b|\bis a\b|\bis an\b|\bis the\b|\bare\b)\s+(.{14,220})$/i
      );
      if (defMatch) {
        const term = defMatch[1].trim();
        const def = defMatch[2].trim();
        if (
          term.split(/\s+/).length <= 6 &&
          isReadableHumanText(def) &&
          !/^(note|tip|example|output|input|syntax|code|figure|table|page|unit|module)$/i.test(term)
        ) {
          definitions.push({
            term,
            definition: def,
            fullText: cleanedNoBullet,
            imageUrl: secImage,
            imageName: secImageName,
            page: sec.page,
          });
          continue;
        }
      }

      // 3. Factual sentences split cleanly by sentence punctuation
      const subSentences = cleanedNoBullet
        .split(/(?<=[.!])\s+/)
        .map(cleanLine)
        .filter((s) => s.length >= 28 && s.length <= 210 && isReadableHumanText(s));

      for (const s of subSentences) {
        if (!s.endsWith("?")) {
          facts.push({
            sentence: s,
            imageUrl: secImage,
            imageName: secImageName,
            page: sec.page,
          });
        }
      }
    }
  }

  const rankedKeywords = Array.from(allKeywords.values())
    .sort((a, b) => b.count - a.count)
    .map((k) => k.display);

  return { qaPairs, definitions, facts, rankedKeywords };
}

/**
 * Rank distractors according to difficulty:
 * - easy: pick options whose length differs clearly from the right answer (clear contrast)
 * - medium: rotate naturally across the uploaded file's facts/terms
 * - tough: pick options closest in length & structure to the right answer (tricky plausible choices)
 */
function rankDistractorsByDifficulty(correctAnswer, pool, difficulty = "medium", offset = 0) {
  const cleanCorrect = String(correctAnswer || "").trim();
  const targetLen = cleanCorrect.length;
  const filtered = pool.filter(
    (item) => String(item || "").trim().toLowerCase() !== cleanCorrect.toLowerCase()
  );
  if (filtered.length <= 1) return filtered;

  const start = Math.abs(offset) % filtered.length;
  const rotated = [...filtered.slice(start), ...filtered.slice(0, start)];

  if (difficulty === "tough") {
    return [...rotated].sort(
      (a, b) => Math.abs(String(a).length - targetLen) - Math.abs(String(b).length - targetLen)
    );
  }
  if (difficulty === "easy") {
    return [...rotated].sort(
      (a, b) => Math.abs(String(b).length - targetLen) - Math.abs(String(a).length - targetLen)
    );
  }
  return rotated;
}

/**
 * Create a realistic near-miss statement for Tough-level questions by swapping a key term
 * with another real domain term from the uploaded document (never inventing off-topic trivia).
 */
function buildNearMissDistractor(sentence, targetWord, altWord) {
  if (!sentence || !targetWord || !altWord) return "";
  if (targetWord.toLowerCase() === altWord.toLowerCase()) return "";
  const escaped = targetWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const swapped = sentence.replace(new RegExp(`\\b${escaped}\\b`, "i"), altWord);
  if (swapped.toLowerCase() === sentence.toLowerCase()) return "";
  return swapped;
}

/**
 * Generate unique, accurate multiple-choice questions strictly from the user's uploaded file
 * (PDF, DOCX, Image, or Text), tailored to difficulty ("easy" | "medium" | "tough")
 * and automatically attaching extracted PDF/DOCX pictures cleanly.
 */
export function generateQuestionsFromSource({
  sourceType = "document",
  fileName = "",
  text = "",
  sections = [],
  images = [],
  questionCount = 5,
  timeLimit = 30,
  difficulty = "medium",
}) {
  const safeCount = Math.max(1, Math.min(20, Number(questionCount) || 5));
  const safeTimer = Number(timeLimit) || 30;
  const level = ["easy", "medium", "tough"].includes(String(difficulty).toLowerCase())
    ? String(difficulty).toLowerCase()
    : "medium";
  const topic = deriveTopicFromFileName(fileName);

  const { qaPairs, definitions, facts, rankedKeywords } = parseKnowledgeUnits(sections, text);

  // Build pools of real answers/terms from the uploaded document for authentic distractors
  const realAnswerPool = [
    ...qaPairs.map((q) => q.answer),
    ...definitions.map((d) => d.definition),
    ...facts.map((f) => f.sentence),
  ];
  const realTermPool = [
    ...definitions.map((d) => d.term),
    ...rankedKeywords.filter((k) => k.length >= 4),
  ];
  // Rarest / longest domain terms for Tough cloze & analytical questions
  const toughKeywords = [...rankedKeywords]
    .filter((k) => k.length >= 6)
    .reverse();

  const generated = [];
  const usedPrompts = new Set();
  const usedCorrects = new Set();
  const usedWords = new Set();
  const usedSectionImages = new Set();

  const tryPushQuestion = ({
    prompt,
    correct,
    distractors,
    explanation,
    whyWrong,
    imageUrl = "",
    imageName = "",
    seed = 0,
  }) => {
    const cleanPrompt = cleanLine(prompt);
    const cleanCorrect = clampText(correct, 96);
    if (!cleanPrompt || !cleanCorrect || cleanCorrect.length < 2) return false;
    const pKey = cleanPrompt.toLowerCase();
    const cKey = cleanCorrect.toLowerCase();
    if (usedPrompts.has(pKey) || usedCorrects.has(cKey)) return false;

    const { options, correctIndex } = buildMcqOptions(cleanCorrect, distractors, seed);
    usedPrompts.add(pKey);
    usedCorrects.add(cKey);

    let assignedImageUrl = "";
    let assignedImageName = "";
    if (imageUrl && !usedSectionImages.has(imageUrl)) {
      assignedImageUrl = imageUrl;
      assignedImageName = imageName || "";
      usedSectionImages.add(imageUrl);
    }

    generated.push({
      id: `gen_${Date.now()}_${generated.length}_${Math.random().toString(36).slice(2, 5)}`,
      prompt: cleanPrompt,
      timer: safeTimer,
      difficulty: level,
      imageUrl: assignedImageUrl,
      imageName: assignedImageName,
      options,
      correctIndex,
      explanation: cleanLine(explanation),
      whyWrong: cleanLine(whyWrong),
    });
    return true;
  };

  // Helper passes so each difficulty level chooses the ideal strategy & ordering
  const runQaPass = () => {
    for (let i = 0; i < qaPairs.length && generated.length < safeCount; i++) {
      const qa = qaPairs[i];
      const distractors = rankDistractorsByDifficulty(qa.answer, realAnswerPool, level, i * 3);
      const promptText =
        level === "tough"
          ? `Analyze the material: ${qa.question}`
          : qa.question;

      tryPushQuestion({
        prompt: promptText,
        correct: qa.answer,
        distractors,
        explanation: `From "${topic}": ${qa.answer}`,
        whyWrong: `Review the answer for "${qa.question}" in your uploaded document.`,
        imageUrl: qa.imageUrl,
        imageName: qa.imageName,
        seed: i + 1,
      });
    }
  };

  const runDefinitionPass = () => {
    const easyStems = [
      (term) => `What is ${term}?`,
      (term) => `${term} is best described as:`,
    ];
    const mediumStems = [
      (term) => `What is ${term}?`,
      (term) => `Which statement best describes ${term}?`,
      (term) => `How is ${term} defined in this material?`,
    ];
    const toughStems = [
      (term) => `Which explanation accurately distinguishes ${term} in "${topic}"?`,
      (term) => `In the context of "${topic}", which statement precisely defines ${term}?`,
    ];

    for (let i = 0; i < definitions.length && generated.length < safeCount; i++) {
      const item = definitions[i];
      // Easy: always direct recall; Medium: every 3rd reverse; Tough: majority reverse/analytical
      const useReverse =
        realTermPool.length >= 4 &&
        ((level === "medium" && i % 3 === 2) || (level === "tough" && i % 2 === 0));

      if (useReverse) {
        const distractors = rankDistractorsByDifficulty(item.term, realTermPool, level, i * 2);
        const promptText =
          level === "tough"
            ? `Identify the exact concept described here: "${clampText(item.definition, 130)}"`
            : `Which concept is described as: "${clampText(item.definition, 120)}"?`;

        tryPushQuestion({
          prompt: promptText,
          correct: item.term,
          distractors,
          explanation: `"${item.term}" is defined as: ${item.definition}`,
          whyWrong: `That option refers to a different concept in "${topic}".`,
          imageUrl: item.imageUrl,
          imageName: item.imageName,
          seed: i + 2,
        });
      } else {
        const stems = level === "easy" ? easyStems : level === "tough" ? toughStems : mediumStems;
        const distractors = rankDistractorsByDifficulty(
          item.definition,
          realAnswerPool,
          level,
          i * 3 + 1
        );
        tryPushQuestion({
          prompt: stems[i % stems.length](item.term),
          correct: item.definition,
          distractors,
          explanation: `${item.term}: ${item.definition}`,
          whyWrong: `That description belongs to another topic in "${topic}", not ${item.term}.`,
          imageUrl: item.imageUrl,
          imageName: item.imageName,
          seed: i + 3,
        });
      }
    }
  };

  const runToughAnalyticalPass = () => {
    // High-order analytical & near-miss discrimination questions strictly grounded in the file
    for (let i = 0; i < facts.length && generated.length < safeCount; i++) {
      const fact = facts[i];
      const words = (fact.sentence.match(/\b[A-Za-z][A-Za-z0-9+#-]{4,}\b/g) || []).filter(
        (w) => !STOP_WORDS.has(w.toLowerCase())
      );
      if (words.length < 2) continue;

      const focusWord =
        words.find((w) => !usedWords.has(w.toLowerCase()) && w.length >= 6) ||
        words.find((w) => !usedWords.has(w.toLowerCase()));
      if (!focusWord) continue;

      const altTerms = realTermPool.filter(
        (t) =>
          t.length >= 4 &&
          t.toLowerCase() !== focusWord.toLowerCase() &&
          !fact.sentence.toLowerCase().includes(t.toLowerCase())
      );

      // Build subtle near-miss distractors by substituting real concepts from the same document
      const nearMisses = [];
      for (let k = 0; k < altTerms.length && nearMisses.length < 2; k++) {
        const candidate = buildNearMissDistractor(fact.sentence, focusWord, altTerms[(i + k) % altTerms.length]);
        if (candidate) nearMisses.push(candidate);
      }

      const otherFacts = rankDistractorsByDifficulty(
        fact.sentence,
        facts.filter((_, idx) => idx !== i).map((f) => f.sentence),
        "tough",
        i * 2
      );

      const added = tryPushQuestion({
        prompt: `Carefully evaluate the statements about "${focusWord}". Which statement is ACCURATELY supported by "${topic}"?`,
        correct: fact.sentence,
        distractors: [...nearMisses, ...otherFacts],
        explanation: `Verified statement from "${topic}": "${fact.sentence}"`,
        whyWrong: `Watch closely for swapped concepts — only the verified statement matches "${topic}".`,
        imageUrl: fact.imageUrl,
        imageName: fact.imageName,
        seed: i + 7,
      });
      if (added) {
        usedWords.add(focusWord.toLowerCase());
      }
    }
  };

  const runClozePass = () => {
    const keywordSource = level === "tough" && toughKeywords.length >= 4 ? toughKeywords : rankedKeywords;

    for (let i = 0; i < facts.length && generated.length < safeCount; i++) {
      const fact = facts[i];
      const words = fact.sentence.match(/\b[A-Za-z][A-Za-z0-9+#-]{3,}\b/g) || [];
      const candidates = words.filter(
        (w) => !STOP_WORDS.has(w.toLowerCase()) && !usedWords.has(w.toLowerCase())
      );

      let targetWord = null;
      if (level === "tough") {
        // Pick the longest / most technical term in the sentence
        targetWord = [...candidates].sort((a, b) => b.length - a.length)[0];
      } else if (level === "easy") {
        // Pick a clear, common domain keyword from the sentence
        targetWord =
          candidates.find((w) =>
            rankedKeywords.slice(0, 25).some((k) => k.toLowerCase() === w.toLowerCase())
          ) || candidates[0];
      } else {
        targetWord =
          candidates.find((w) =>
            rankedKeywords.some((k) => k.toLowerCase() === w.toLowerCase())
          ) || candidates[0];
      }

      if (targetWord && keywordSource.length >= 4) {
        const escaped = targetWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const blanked = fact.sentence.replace(new RegExp(`\\b${escaped}\\b`), "______");
        const distractors = rankDistractorsByDifficulty(targetWord, keywordSource, level, i * 3);

        const promptText =
          level === "easy"
            ? `Fill in the blank: "${blanked}"`
            : level === "tough"
              ? `Which exact technical term accurately completes this excerpt: "${blanked}"?`
              : `Complete the statement: "${blanked}"`;

        const added = tryPushQuestion({
          prompt: promptText,
          correct: targetWord,
          distractors,
          explanation: `Exact statement from "${topic}": "${fact.sentence}"`,
          whyWrong: `Only "${targetWord}" accurately completes this statement from "${topic}".`,
          imageUrl: fact.imageUrl,
          imageName: fact.imageName,
          seed: i + 4,
        });
        if (added) {
          usedWords.add(targetWord.toLowerCase());
        }
      }
    }
  };

  const runTopicAnchorPass = () => {
    for (let i = 0; i < facts.length && generated.length < safeCount; i++) {
      const fact = facts[i];
      const words = (fact.sentence.match(/\b[A-Za-z][A-Za-z0-9+#-]{3,}\b/g) || []).filter(
        (w) => !STOP_WORDS.has(w.toLowerCase())
      );
      const focusWord = words.find((w) => !usedWords.has(w.toLowerCase())) || words[0];
      if (!focusWord) continue;

      const otherFacts = facts
        .filter((_, idx) => idx !== i)
        .map((f) => f.sentence)
        .filter((s) => !s.toLowerCase().includes(focusWord.toLowerCase()));

      const distractors = rankDistractorsByDifficulty(
        fact.sentence,
        otherFacts.length >= 3 ? otherFacts : realAnswerPool,
        level,
        i * 2 + 1
      );

      const promptText =
        level === "easy"
          ? `According to the file, which fact is true about "${focusWord}"?`
          : level === "tough"
            ? `Which nuanced detail about "${focusWord}" is directly established in the uploaded file?`
            : `What does the uploaded file state about "${focusWord}"?`;

      const added = tryPushQuestion({
        prompt: promptText,
        correct: fact.sentence,
        distractors,
        explanation: `Direct excerpt: "${fact.sentence}"`,
        whyWrong: `The selected option describes a different point rather than "${focusWord}".`,
        imageUrl: fact.imageUrl,
        imageName: fact.imageName,
        seed: i + 5,
      });
      if (added) {
        usedWords.add(focusWord.toLowerCase());
      }
    }
  };

  // Execute passes in difficulty-tailored order!
  if (level === "easy") {
    // Easy: Direct definitions & straightforward Q&A first, then clear blanks, then simple true facts
    runDefinitionPass();
    runQaPass();
    runClozePass();
    runTopicAnchorPass();
  } else if (level === "tough") {
    // Tough: Deep near-miss analytical statements & reverse concept IDs first, then hard technical cloze, then Q&A
    runToughAnalyticalPass();
    runDefinitionPass();
    runClozePass();
    runQaPass();
    runTopicAnchorPass();
  } else {
    // Medium: Balanced mix of Q&A, direct+reverse definitions, cloze, and topic-anchored comprehension
    runQaPass();
    runDefinitionPass();
    runClozePass();
    runTopicAnchorPass();
  }

  // PASS 5: Image-only upload (when user uploaded a picture on the Image tab with optional notes)
  if (generated.length === 0 && sourceType === "image" && images.length > 0) {
    const imgRec = images[0];
    tryPushQuestion({
      prompt: `Look closely at the uploaded image ("${topic}"). Which option best explains the main concept shown?`,
      correct: text.trim() ? clampText(text.trim(), 96) : `Key concept illustrated in ${topic}`,
      distractors: [
        "An unrelated diagram from a different subject",
        "An outdated chart not shown in this figure",
        "None of the visual elements depicted above",
      ],
      explanation: text.trim() || `Review the uploaded image "${topic}" carefully.`,
      whyWrong: "Check the labels and visual structure in the attached picture.",
      imageUrl: imgRec.dataUrl,
      imageName: imgRec.name || fileName,
      seed: 1,
    });
  }

  // Attach any remaining extracted document pictures to questions that don't yet have an image
  if (Array.isArray(images) && images.length > 0 && generated.length > 0) {
    const alreadyUsedImgs = new Set(generated.map((q) => q.imageUrl).filter(Boolean));
    const unusedImgs = images.filter((img) => img?.dataUrl && !alreadyUsedImgs.has(img.dataUrl));

    let imgCursor = 0;
    for (let i = 0; i < generated.length && imgCursor < unusedImgs.length; i++) {
      if (!generated[i].imageUrl) {
        generated[i].imageUrl = unusedImgs[imgCursor].dataUrl;
        generated[i].imageName = unusedImgs[imgCursor].name || `Figure ${imgCursor + 1}`;
        imgCursor += 1;
      }
    }
  }

  return {
    suggestedTitle: topic,
    difficulty: level,
    extractedSentences: qaPairs.length + definitions.length + facts.length,
    extractedImageCount: Array.isArray(images) ? images.length : 0,
    questions: generated.slice(0, safeCount),
  };
}
