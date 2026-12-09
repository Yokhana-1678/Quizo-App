"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  FileType,
  Flame,
  Gauge,
  HelpCircle,
  Home,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Minus,
  Pencil,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Timer,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { AppHeader } from "@/components/AppHeader";
import { useToast } from "@/components/ToastProvider";
import { sessionApi } from "@/lib/api";
import { triggerHaptic } from "@/lib/device";
import { resetQuizAttempt } from "@/lib/quizAttempt";
import { generateQuestionsFromSource, readUploadedSource } from "@/lib/quizGenerator";
import { generatePollByTopic, generateQuizByTopic } from "@/lib/topicGenerator";
import { SkeletonSessionCard } from "@/components/Skeleton";
import "./create.css";

const CARD_PASTEL_BANNERS = [
  "bg-[#FFF3E6] border-[#FED7AA] dark:bg-[#2A2016] dark:border-[#FF7A00]/35",
  "bg-[#EAF1FD] border-[#C9D6EE] dark:bg-[#162238] dark:border-[#60A5FA]/35",
  "bg-[#F3EEFF] border-[#DDD6FE] dark:bg-[#211A36] dark:border-[#A78BFA]/35",
  "bg-[#ECFDF5] border-[#A7F3D0] dark:bg-[#142820] dark:border-[#4ADE80]/35",
];

const TIMER_OPTIONS = [15, 30, 45, 60, 90];
const QUESTION_COUNT_PRESETS = [3, 5, 8, 10];

const DIFFICULTY_LEVELS = [
  {
    id: "easy",
    label: "Easy",
    hint: "Direct definitions & straightforward recall",
    Icon: ShieldCheck,
    activeClass: "bg-[#15803D] text-white border-[#15803D] shadow-[0_4px_12px_rgba(21,128,61,0.28)]",
    badgeClass: "bg-[#E8F7F0] text-[#15803D] dark:bg-[#15803D]/25 dark:text-[#4ADE80]",
  },
  {
    id: "medium",
    label: "Medium",
    hint: "Balanced concepts, reverse terms & fill-in-the-blank",
    Icon: Gauge,
    activeClass: "bg-[#FF7A00] text-white border-[#FF7A00] shadow-[0_4px_12px_rgba(255,122,0,0.3)]",
    badgeClass: "bg-[#FFF3E6] text-[#C25E00] dark:bg-[#FF7A00]/25 dark:text-[#FDBA74]",
  },
  {
    id: "tough",
    label: "Tough",
    hint: "Analytical evaluation, technical blanks & close distractors",
    Icon: Flame,
    activeClass: "bg-[#DC2626] text-white border-[#DC2626] shadow-[0_4px_12px_rgba(220,38,38,0.3)]",
    badgeClass: "bg-[#FEE2E2] text-[#B91C1C] dark:bg-[#DC2626]/25 dark:text-[#FCA5A5]",
  },
];

const DIFFICULTY_BY_ID = Object.fromEntries(DIFFICULTY_LEVELS.map((d) => [d.id, d]));

const IMPORT_MODES = [
  { id: "pdf", label: "PDF", Icon: FileText },
  { id: "docx", label: "DOCX", Icon: FileType },
  { id: "image", label: "Image", Icon: ImageIcon },
  { id: "text", label: "Text", Icon: AlignLeft },
];

const OPTION_LETTERS = ["A", "B", "C", "D", "E"];

function makeBlankQuestion(mode = "quiz", idx = 1, timer = 30) {
  return {
    id: `q_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
    prompt: "",
    timer,
    imageUrl: "",
    imageName: "",
    options: mode === "poll" ? ["", "", ""] : ["", "", "", ""],
    correctIndex: 0,
  };
}

/** Resize & compress an uploaded question image into a lightweight Data URL for Neon Postgres */
function compressImageFile(file, maxDimension = 960, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const img = new window.Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL("image/jpeg", quality));
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatSessionCode(code) {
  const s = String(code || "").replace(/\D/g, "");
  return s.length === 6 ? `${s.slice(0, 3)} ${s.slice(3, 6)}` : s;
}

/** Normalize questions loaded from Neon Postgres so both Quiz & Poll sessions edit cleanly */
function normalizeLoadedQuestions(rawList, sessionType = "quiz", fallbackTimer = 30) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return [makeBlankQuestion(sessionType, 1, fallbackTimer)];
  }
  return rawList.map((q, idx) => {
    const rawOpts = Array.isArray(q.options) ? q.options : [];
    const options = rawOpts.map((opt) =>
      typeof opt === "string" ? opt : String(opt?.label ?? "")
    );
    const optionMeta = rawOpts.map((opt) =>
      opt && typeof opt === "object" ? { id: opt.id || "", votes: Number(opt.votes || 0) } : null
    );
    const minOpts = sessionType === "poll" ? 2 : 4;
    while (options.length < minOpts) options.push("");
    return {
      id: q.id || `q_edit_${Date.now()}_${idx}`,
      prompt: String(q.prompt || ""),
      timer: Number(q.timer || fallbackTimer || 30),
      difficulty: q.difficulty || "",
      imageUrl: q.imageUrl || "",
      imageName: q.imageName || "",
      options,
      optionMeta,
      correctIndex: Math.max(0, Math.min(options.length - 1, Number(q.correctIndex ?? 0))),
      explanation: q.explanation || "",
      whyWrong: q.whyWrong || "",
    };
  });
}

/**
 * T4-02: Create & Edit Quiz / Poll Screen
 * - Supports creating new sessions OR editing any existing Active Session (?edit=XXXXXX)
 * - Edit session title, edit/add/reorder/delete questions, regenerate or append questions,
 *   and save with existing Code/QR or regenerate a brand-new 6-digit Code & QR to share!
 */
function CreateSessionContent({ initialMode = "quiz", editCode = "" }) {
  const router = useRouter();
  const { toast } = useToast();
  const isEditMode = Boolean(editCode);
  const pdfInputRef = useRef(null);
  const docxInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const questionImageInputRef = useRef(null);
  const questionsSectionRef = useRef(null);

  const [loadingExisting, setLoadingExisting] = useState(isEditMode);
  const [loadError, setLoadError] = useState("");
  const [mode, setMode] = useState(initialMode);
  const [title, setTitle] = useState("");

  // Import & Generate Quiz state
  const [importType, setImportType] = useState("pdf"); // "pdf" | "docx" | "image" | "text"
  const [uploadedPdf, setUploadedPdf] = useState(null);
  const [uploadedDocx, setUploadedDocx] = useState(null);
  const [uploadedImage, setUploadedImage] = useState(null);
  const [imageNotes, setImageNotes] = useState("");
  const [pastedText, setPastedText] = useState("");
  const [readingFile, setReadingFile] = useState(false);

  const [genQuestionCount, setGenQuestionCount] = useState(5);
  const [genDifficulty, setGenDifficulty] = useState("medium"); // "easy" | "medium" | "tough"
  const [genTimeLimit, setGenTimeLimit] = useState(30);
  const [genApplyMode, setGenApplyMode] = useState("replace"); // "replace" | "append" (used in Edit mode)
  const [topicQuery, setTopicQuery] = useState("");
  const [pollTopicCount, setPollTopicCount] = useState(3);
  const [generatingTopic, setGeneratingTopic] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [submittingAction, setSubmittingAction] = useState(null); // null | "start" | "code" | "regen"
  const [editingIds, setEditingIds] = useState(isEditMode ? {} : { q_init_1: true });
  const [imageTargetIndex, setImageTargetIndex] = useState(null);
  const [uploadingQuestionImage, setUploadingQuestionImage] = useState(false);
  const [hasGeneratedQuiz, setHasGeneratedQuiz] = useState(false);

  const [questions, setQuestions] = useState([
    {
      id: "q_init_1",
      prompt: "",
      timer: 30,
      imageUrl: "",
      imageName: "",
      options: initialMode === "poll" ? ["", "", ""] : ["", "", "", ""],
      correctIndex: 0,
    },
  ]);

  // Load existing Active Session when opened via /create?edit=XXXXXX
  useEffect(() => {
    if (!editCode) return;
    let active = true;
    sessionApi
      .getSessionByCode(editCode)
      .then((found) => {
        if (!active) return;
        const resolvedType = found.type === "poll" ? "poll" : "quiz";
        const defaultTimer = Number(found.timerSeconds || 30);
        setMode(resolvedType);
        setTitle(found.title || "");
        setGenTimeLimit(TIMER_OPTIONS.includes(defaultTimer) ? defaultTimer : 30);
        setQuestions(normalizeLoadedQuestions(found.questions, resolvedType, defaultTimer));
        setEditingIds({});
        setLoadError("");
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err.message || `Could not load active session ${editCode}.`);
      })
      .finally(() => {
        if (active) setLoadingExisting(false);
      });
    return () => {
      active = false;
    };
  }, [editCode]);

  const handleBack = () => {
    triggerHaptic("light");
    router.back();
  };

  const handleGoHome = () => {
    triggerHaptic("light");
    router.push("/home");
  };

  const switchMode = (nextMode) => {
    if (nextMode === mode) return;
    triggerHaptic("light");
    setMode(nextMode);
    setHasGeneratedQuiz(false);
    const blank = makeBlankQuestion(nextMode, 1, genTimeLimit);
    setQuestions([blank]);
    setEditingIds({ [blank.id]: true });
  };

  const handlePickDocument = async (e, targetKind = "pdf") => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReadingFile(true);
    triggerHaptic("light");
    try {
      const parsed = await readUploadedSource(file);
      const record = {
        fileName: parsed.fileName,
        fileSize: file.size,
        text: parsed.text,
        sections: parsed.sections || [],
        images: parsed.images || [],
        charCount: parsed.charCount,
      };
      if (targetKind === "docx") {
        setUploadedDocx(record);
      } else {
        setUploadedPdf(record);
      }
      const imgCount = record.images.length;
      toast({
        title: targetKind === "docx" ? "DOCX Loaded" : "PDF Loaded",
        description:
          record.charCount > 0
            ? `${parsed.fileName}: ${record.charCount.toLocaleString()} chars${
                imgCount > 0 ? ` & ${imgCount} ${imgCount === 1 ? "picture" : "pictures"}` : ""
              } extracted. Tap Generate Quiz!`
            : `${parsed.fileName} loaded${
                imgCount > 0 ? ` (${imgCount} pictures found)` : ""
              }. If scanned, add notes in Text tab.`,
        variant: record.charCount > 0 ? "success" : "warning",
      });
    } catch {
      toast({
        title: "Could not read file",
        description:
          targetKind === "docx"
            ? "Try a standard DOCX, DOC, or TXT file."
            : "Try a standard PDF file.",
        variant: "error",
      });
    } finally {
      setReadingFile(false);
      e.target.value = "";
    }
  };

  const handlePickImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReadingFile(true);
    triggerHaptic("light");
    try {
      const parsed = await readUploadedSource(file);
      setUploadedImage({
        fileName: parsed.fileName,
        fileSize: file.size,
        previewUrl: parsed.previewUrl,
        images: parsed.images || [],
      });
      toast({
        title: "Image Uploaded",
        description: `${parsed.fileName} loaded. Choose question count & time limit, then tap Generate Quiz.`,
        variant: "success",
      });
    } catch {
      toast({
        title: "Could not load image",
        description: "Please select a PNG, JPG, or WEBP image.",
        variant: "error",
      });
    } finally {
      setReadingFile(false);
      e.target.value = "";
    }
  };

  const handleGenerateByTopic = async (explicitTopic = null) => {
    const rawTopic = String(explicitTopic ?? topicQuery).trim();
    if (rawTopic.length < 2) {
      triggerHaptic("error");
      toast({
        title: "Enter a Topic First",
        description:
          mode === "poll"
            ? "Type any topic (e.g. Python Programming, Team Outing) to generate poll questions."
            : "Type any topic (e.g. Python Programming, Apple) to generate quiz questions.",
        variant: "warning",
      });
      return;
    }

    if (explicitTopic !== null) {
      setTopicQuery(rawTopic);
    }

    triggerHaptic("medium");
    setGeneratingTopic(true);

    try {
      if (mode === "poll") {
        const res = await generatePollByTopic({
          topic: rawTopic,
          questionCount: pollTopicCount,
          timeLimit: genTimeLimit,
        });
        const generated = res.questions || [];
        if (generated.length === 0) {
          throw new Error("Could not generate poll questions for this topic.");
        }
        if (isEditMode && genApplyMode === "append") {
          setQuestions((prev) => [...prev, ...generated]);
        } else {
          setQuestions(generated);
        }
        setEditingIds({});
        setHasGeneratedQuiz(true);
        if (!title.trim() && res.suggestedTitle) {
          setTitle(res.suggestedTitle);
        }
        triggerHaptic("success");
        toast({
          title: `${generated.length} Poll ${generated.length === 1 ? "Prompt" : "Prompts"} Generated!`,
          description: `Generated instant live poll questions for "${rawTopic}". Review or edit below!`,
          variant: "success",
        });
      } else {
        const safeCount = Math.max(1, Math.min(20, Number(genQuestionCount) || 5));
        const res = await generateQuizByTopic({
          topic: rawTopic,
          questionCount: safeCount,
          timeLimit: genTimeLimit,
          difficulty: genDifficulty,
        });
        const generated = res.questions || [];
        if (generated.length === 0) {
          throw new Error("Could not generate quiz questions for this topic.");
        }
        if (isEditMode && genApplyMode === "append") {
          setQuestions((prev) => [...prev, ...generated]);
        } else {
          setQuestions(generated);
        }
        setEditingIds({});
        setHasGeneratedQuiz(true);
        if (!title.trim() && res.suggestedTitle) {
          setTitle(res.suggestedTitle);
        }
        triggerHaptic("success");
        const activeDiffLabel = DIFFICULTY_BY_ID[genDifficulty]?.label || "Medium";
        toast({
          title: `${generated.length} ${activeDiffLabel} ${
            generated.length === 1 ? "Question" : "Questions"
          } Generated!`,
          description: `Instant quiz ready for "${rawTopic}" (${activeDiffLabel} level). Review or edit below!`,
          variant: "success",
        });
      }

      setTimeout(() => {
        questionsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    } catch (err) {
      triggerHaptic("error");
      toast({
        title: "Topic Generation Failed",
        description: err.message || "Please try another topic.",
        variant: "error",
      });
    } finally {
      setGeneratingTopic(false);
    }
  };

  const handleGenerateFromSource = () => {
    // Ensure user has actually supplied content for the active import source
    if (importType === "pdf" && !uploadedPdf) {
      triggerHaptic("error");
      toast({
        title: "Upload a PDF First",
        description: "Pick a PDF file from your file manager to generate questions.",
        variant: "warning",
      });
      pdfInputRef.current?.click();
      return;
    }

    if (importType === "docx" && !uploadedDocx) {
      triggerHaptic("error");
      toast({
        title: "Upload a DOCX First",
        description: "Pick a DOCX, DOC, or TXT file from your file manager to generate questions.",
        variant: "warning",
      });
      docxInputRef.current?.click();
      return;
    }

    if (importType === "image" && !uploadedImage) {
      triggerHaptic("error");
      toast({
        title: "Upload an Image First",
        description: "Choose an image from your device to generate quiz questions.",
        variant: "warning",
      });
      imageInputRef.current?.click();
      return;
    }

    if (importType === "text" && pastedText.trim().length < 20) {
      triggerHaptic("error");
      toast({
        title: "Add More Study Text",
        description: "Paste or type at least a sentence of notes to generate questions.",
        variant: "warning",
      });
      return;
    }

    const safeCount = Math.max(1, Math.min(20, Number(genQuestionCount) || 5));
    setGenQuestionCount(safeCount);
    triggerHaptic("medium");
    setExtracting(true);

    setTimeout(async () => {
      try {
        const sourcePayload =
          importType === "pdf"
            ? {
                sourceType: "document",
                fileName: uploadedPdf.fileName,
                text: uploadedPdf.text,
                sections: uploadedPdf.sections || [],
                images: uploadedPdf.images || [],
                questionCount: safeCount,
                timeLimit: genTimeLimit,
                difficulty: genDifficulty,
              }
            : importType === "docx"
              ? {
                  sourceType: "document",
                  fileName: uploadedDocx.fileName,
                  text: uploadedDocx.text,
                  sections: uploadedDocx.sections || [],
                  images: uploadedDocx.images || [],
                  questionCount: safeCount,
                  timeLimit: genTimeLimit,
                  difficulty: genDifficulty,
                }
              : importType === "image"
                ? {
                    sourceType: "image",
                    fileName: uploadedImage.fileName,
                    text: imageNotes,
                    sections: [],
                    images: uploadedImage.images || (uploadedImage.previewUrl ? [{ dataUrl: uploadedImage.previewUrl, name: uploadedImage.fileName }] : []),
                    questionCount: safeCount,
                    timeLimit: genTimeLimit,
                    difficulty: genDifficulty,
                  }
                : {
                    sourceType: "text",
                    fileName: title.trim() || "Custom Study Notes",
                    text: pastedText,
                    sections: [],
                    images: [],
                    questionCount: safeCount,
                    timeLimit: genTimeLimit,
                    difficulty: genDifficulty,
                  };

        const result = generateQuestionsFromSource(sourcePayload);
        if (!result.questions || result.questions.length === 0) {
          triggerHaptic("warning");
          toast({
            title: "No readable text found in file",
            description:
              "This file appears to be a scanned image without selectable text. Try a text-based PDF/DOCX or paste notes in the Text tab.",
            variant: "warning",
          });
          return;
        }

        const generatedWithMedia = result.questions.map((q) => ({
          ...q,
          imageUrl: q.imageUrl || "",
          imageName: q.imageName || "",
        }));
        const attachedPics = generatedWithMedia.filter((q) => Boolean(q.imageUrl)).length;
        if (isEditMode && genApplyMode === "append") {
          setQuestions((prev) => [...prev, ...generatedWithMedia]);
        } else {
          setQuestions(generatedWithMedia);
        }
        setEditingIds({});
        setHasGeneratedQuiz(true);

        const resolvedTitle = title.trim() || result.suggestedTitle || "";
        if (resolvedTitle) {
          setTitle(resolvedTitle);
        }

        triggerHaptic("success");
        const activeDiffLabel = DIFFICULTY_BY_ID[genDifficulty]?.label || "Medium";
        const actionWord = isEditMode && genApplyMode === "append" ? "Added" : "Generated";
        toast({
          title: `${generatedWithMedia.length} ${activeDiffLabel} ${
            generatedWithMedia.length === 1 ? "Question" : "Questions"
          } ${actionWord}!`,
          description:
            attachedPics > 0
              ? `${actionWord} from your file (${activeDiffLabel} level) with ${attachedPics} embedded ${
                  attachedPics === 1 ? "picture" : "pictures"
                } attached. Review or edit below!`
              : `${actionWord} strictly from your uploaded file at ${activeDiffLabel} level. Review or edit below!`,
          variant: "success",
        });

        setTimeout(() => {
          questionsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 120);
      } catch (err) {
        triggerHaptic("error");
        toast({
          title: "Could not generate quiz",
          description: err.message || "Please try again.",
          variant: "error",
        });
      } finally {
        setExtracting(false);
      }
    }, 550);
  };

  const toggleEditQuestion = (id) => {
    triggerHaptic("light");
    setEditingIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleOpenQuestionImagePicker = (qIdx) => {
    setImageTargetIndex(qIdx);
    questionImageInputRef.current?.click();
  };

  const handlePickQuestionImage = async (e) => {
    const file = e.target.files?.[0];
    const targetIdx = imageTargetIndex;
    e.target.value = "";
    if (!file || targetIdx === null) return;

    if (!file.type.startsWith("image/")) {
      triggerHaptic("error");
      toast({
        title: "Invalid Image File",
        description: "Please select a PNG, JPG, GIF, or WEBP picture.",
        variant: "error",
      });
      return;
    }

    setUploadingQuestionImage(true);
    try {
      const compressedDataUrl = await compressImageFile(file);
      updateQuestion(targetIdx, {
        imageUrl: compressedDataUrl,
        imageName: file.name,
      });
      triggerHaptic("success");
      toast({
        title: "Picture Added",
        description: `Attached ${file.name} to Question ${targetIdx + 1}.`,
        variant: "success",
      });
    } catch (err) {
      triggerHaptic("error");
      toast({
        title: "Could not attach picture",
        description: err.message || "Please try another image.",
        variant: "error",
      });
    } finally {
      setUploadingQuestionImage(false);
      setImageTargetIndex(null);
    }
  };

  const updateQuestion = (qIndex, patch) => {
    setQuestions((prev) => prev.map((q, idx) => (idx === qIndex ? { ...q, ...patch } : q)));
  };

  const updateOption = (qIndex, optIndex, value) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        const nextOpts = [...q.options];
        nextOpts[optIndex] = value;
        return { ...q, options: nextOpts };
      })
    );
  };

  const addPollOption = (qIndex) => {
    triggerHaptic("light");
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex || q.options.length >= 5) return q;
        return { ...q, options: [...q.options, ""] };
      })
    );
  };

  const removePollOption = (qIndex, optIndex) => {
    triggerHaptic("light");
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex || q.options.length <= 2) return q;
        return { ...q, options: q.options.filter((_, oi) => oi !== optIndex) };
      })
    );
  };

  const addQuestion = () => {
    triggerHaptic("light");
    const nextQ = makeBlankQuestion(mode, questions.length + 1, genTimeLimit);
    setQuestions((prev) => [...prev, nextQ]);
    setEditingIds((prev) => ({ ...prev, [nextQ.id]: true }));
  };

  const duplicateQuestion = (idx) => {
    triggerHaptic("light");
    setQuestions((prev) => {
      const clone = {
        ...prev[idx],
        id: `q_copy_${Date.now()}`,
        options: [...prev[idx].options],
      };
      const copy = [...prev];
      copy.splice(idx + 1, 0, clone);
      return copy;
    });
    toast({ title: "Question duplicated", variant: "info" });
  };

  const moveQuestion = (idx, direction) => {
    const target = idx + direction;
    if (target < 0 || target >= questions.length) return;
    triggerHaptic("light");
    setQuestions((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeQuestion = (idx) => {
    if (questions.length <= 1) {
      triggerHaptic("warning");
      toast({
        title: "At least 1 question required",
        description: "Edit this question or add another question before deleting it.",
        variant: "warning",
      });
      return;
    }
    const removed = questions[idx];
    triggerHaptic("light");
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
    if (removed?.id) {
      setEditingIds((prev) => {
        const next = { ...prev };
        delete next[removed.id];
        return next;
      });
    }
    toast({
      title: `Question ${idx + 1} deleted`,
      variant: "info",
    });
  };

  const validateSessionBeforeSave = () => {
    if (!title.trim()) {
      triggerHaptic("error");
      toast({
        title: "Missing Session Title",
        description: "Give your session a clear title.",
        variant: "error",
      });
      return false;
    }

    const incompleteIdx = questions.findIndex(
      (q) => !q.prompt.trim() || q.options.some((opt) => !opt.trim())
    );
    if (incompleteIdx !== -1) {
      const badQ = questions[incompleteIdx];
      if (badQ?.id) {
        setEditingIds((prev) => ({ ...prev, [badQ.id]: true }));
      }
      triggerHaptic("error");
      toast({
        title: `Complete Question ${incompleteIdx + 1}`,
        description: "Fill in the question prompt and all answer options first.",
        variant: "warning",
      });
      return false;
    }
    return true;
  };

  const buildFormattedQuestions = () =>
    mode === "poll"
      ? questions.map((q, qi) => ({
          id: q.id || `poll_${qi}`,
          prompt: q.prompt.trim(),
          timer: q.timer,
          imageUrl: q.imageUrl || "",
          options: q.options.map((opt, oi) => ({
            id: q.optionMeta?.[oi]?.id || `opt_${qi}_${oi}`,
            label: opt.trim(),
            votes: Number(q.optionMeta?.[oi]?.votes || 0),
          })),
        }))
      : questions.map((q) => {
          const { optionMeta: _meta, ...rest } = q;
          return {
            ...rest,
            prompt: q.prompt.trim(),
            imageUrl: q.imageUrl || "",
            options: q.options.map((o) => o.trim()),
          };
        });

  const handleStartQuiz = async () => {
    if (!validateSessionBeforeSave()) return;
    setSubmittingAction("start");
    try {
      const saved = isEditMode
        ? await sessionApi.updateSession(editCode, {
            type: "quiz",
            title: title.trim(),
            questions: buildFormattedQuestions(),
          })
        : await sessionApi.createSession({
            type: "quiz",
            title: title.trim(),
            questions: buildFormattedQuestions(),
            startImmediately: true,
          });
      if (isEditMode && saved.status === "waiting") {
        await sessionApi.startSession(saved.code);
      }
      resetQuizAttempt(saved.code);
      triggerHaptic("success");
      toast({
        title: isEditMode ? "Session Updated & Live!" : "Quiz Session Live!",
        description: `Share code ${formatSessionCode(saved.code)} with participants and watch the live leaderboard.`,
        variant: "success",
      });
      router.push(`/lobby?code=${saved.code}`);
    } catch (err) {
      triggerHaptic("error");
      toast({
        title: isEditMode ? "Could not update quiz" : "Could not start quiz",
        description: err.message || "Please try again.",
        variant: "error",
      });
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleGenerateCode = async (regenerateCode = false) => {
    if (!validateSessionBeforeSave()) return;
    setSubmittingAction(regenerateCode ? "regen" : "code");
    try {
      const saved = isEditMode
        ? await sessionApi.updateSession(editCode, {
            type: mode,
            title: title.trim(),
            questions: buildFormattedQuestions(),
            regenerateCode,
          })
        : await sessionApi.createSession({
            type: mode,
            title: title.trim(),
            questions: buildFormattedQuestions(),
          });

      if (isEditMode) {
        resetQuizAttempt(editCode);
        resetQuizAttempt(saved.code);
      }

      triggerHaptic("success");
      toast({
        title: regenerateCode
          ? "New Session Code & QR Generated!"
          : isEditMode
            ? "Session Saved & Ready to Share!"
            : "Session Code Generated!",
        description: `Share code ${formatSessionCode(saved.code)} or QR so participants can join.`,
        variant: "success",
      });
      router.push(`/lobby?code=${saved.code}`);
    } catch (err) {
      triggerHaptic("error");
      toast({
        title: "Could not save session",
        description: err.message || "Please try again.",
        variant: "error",
      });
    } finally {
      setSubmittingAction(null);
    }
  };

  const hasSelectedSource =
    (importType === "pdf" && Boolean(uploadedPdf)) ||
    (importType === "docx" && Boolean(uploadedDocx)) ||
    (importType === "image" && Boolean(uploadedImage)) ||
    (importType === "text" && pastedText.trim().length >= 20);

  return (
    <MobileShell className="create-screen">
      <div className="create-screen min-h-dvh">
        {/* 1. Unified AppHeader + Create Session title + Home/Exit action */}
        <AppHeader
          showBack
          onBack={handleBack}
          rightSlot={
            <div className="flex items-center gap-2">
              <span className="num-tabular inline-flex items-center rounded-full bg-[#FFF3E6] px-2.5 py-1.5 text-[11.5px] font-bold text-[#C25E00] dark:bg-[#FF7A00]/20 dark:text-[#FDBA74]">
                {questions.length} {questions.length === 1 ? "Q" : "Qs"}
              </span>
              <button
                type="button"
                onClick={handleGoHome}
                aria-label="Exit to Home"
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full border border-border-subtle bg-surface px-3 text-[12px] font-bold text-ink shadow-xs transition hover:bg-subtle active:scale-95"
              >
                <Home className="h-3.5 w-3.5 text-[#FF7A00]" />
                <span>Home</span>
              </button>
            </div>
          }
        />

        <div className="flex items-center justify-between gap-2 px-4 pb-1 pt-2.5">
          <h1 className="text-[20px] font-bold tracking-[-0.015em] text-ink">
            {isEditMode ? "Edit Active Session" : "Create Session"}
          </h1>
          <span className="text-[12px] font-semibold text-ink-secondary">
            {mode === "poll" ? "Live Poll Builder" : "Quiz Builder"}
          </span>
        </div>

        {loadingExisting ? (
          <div className="space-y-3 px-4 py-6">
            <SkeletonSessionCard />
            <SkeletonSessionCard />
          </div>
        ) : loadError ? (
          <div className="space-y-3 px-4 py-8 text-center">
            <p className="text-[15px] font-extrabold text-ink">Session Not Found</p>
            <p className="text-[13px] text-ink-secondary">{loadError}</p>
            <button
              type="button"
              onClick={handleGoHome}
              className="mx-auto inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-5 text-[14px] font-bold text-white"
            >
              <Home className="h-4 w-4" />
              Back to Home
            </button>
          </div>
        ) : (
        <div className="space-y-4 px-4 pb-10 pt-2">
          {/* Edit Mode Status Banner with Room Code & Quick View QR Shortcut */}
          {isEditMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#FDE2C4] bg-[#FFF5E6] px-3.5 py-2.5 dark:border-[#FF7A00]/35 dark:bg-[#261D15]">
              <div className="min-w-0">
                <p className="text-[12px] font-extrabold text-ink">
                  Editing Room <span className="num-tabular text-[#FF7A00]">{formatSessionCode(editCode)}</span>
                </p>
                <p className="text-[11px] font-medium text-ink-secondary">
                  Rename, add/regenerate questions, or mint a new Code &amp; QR below
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  router.push(`/lobby?code=${editCode}`);
                }}
                className="inline-flex min-h-8.5 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-surface px-3 text-[11.5px] font-bold text-[#1E3A8A] shadow-xs transition hover:bg-subtle active:scale-95 dark:text-[#93C5FD]"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>View QR</span>
              </button>
            </div>
          )}
          {/* 2. Quiz Mode / Poll Mode Toggle with smooth 200ms sliding pill */}
          <div
            role="tablist"
            aria-label="Session mode"
            className="create-toggle-track relative grid grid-cols-2 rounded-full p-1"
          >
            <div
              aria-hidden="true"
              className={`create-toggle-indicator pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full ${
                mode === "quiz" ? "translate-x-0" : "translate-x-full"
              }`}
            />

            <button
              type="button"
              role="tab"
              aria-selected={mode === "quiz"}
              onClick={() => switchMode("quiz")}
              className={`relative z-10 flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full text-[13px] font-bold transition-colors duration-200 ${
                mode === "quiz" ? "text-white" : "text-ink-secondary hover:text-ink"
              }`}
            >
              <HelpCircle className="h-4 w-4" />
              Quiz Mode
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === "poll"}
              onClick={() => switchMode("poll")}
              className={`relative z-10 flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full text-[13px] font-bold transition-colors duration-200 ${
                mode === "poll" ? "text-white" : "text-ink-secondary hover:text-ink"
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              Poll Mode
            </button>
          </div>

          {/* 3. Session Title */}
          <div>
            <label
              htmlFor="session-title"
              className="mb-1.5 block text-[14px] font-semibold text-ink-secondary"
            >
              Session title
            </label>
            <input
              id="session-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={mode === "poll" ? "Enter poll title" : "Enter quiz title"}
              className={`create-field min-h-12 w-full px-4 text-[15px] ${
                title.trim() ? "is-filled" : ""
              }`}
            />
          </div>

          {/* 3.5. Generate Quiz / Poll by Topic Card (matching Image 2 — works in BOTH Quiz & Poll Modes!) */}
          <div className="space-y-3 rounded-3xl border-[1.5px] border-[#FF9B3D] bg-[#FFF8EE] p-4 shadow-[0_4px_16px_rgba(255,122,0,0.08)] dark:border-[#FF7A00]/45 dark:bg-[#261D15]">
            <div className="flex items-start gap-3">
              <TopicMagicWandIcon />
              <div className="min-w-0 flex-1">
                <h2 className="text-[17px] font-extrabold leading-tight tracking-[-0.015em] text-ink">
                  {mode === "poll" ? "Generate Poll by Topic" : "Generate Quiz by Topic"}
                </h2>
                <p className="mt-0.5 text-[12.5px] font-medium text-ink-secondary">
                  {mode === "poll"
                    ? "Enter any topic to generate poll questions instantly!"
                    : "Enter any topic to generate questions instantly!"}
                </p>
              </div>
            </div>

            {/* Clean Rounded Search Pill matching Image 2 */}
            <div className="flex items-center gap-2 rounded-full border-[1.5px] border-[#DCE4F0] bg-white px-3.5 py-1.5 shadow-xs focus-within:border-[#FF7A00] focus-within:ring-4 focus-within:ring-[#FF7A00]/15 dark:border-border-strong dark:bg-surface">
              <Search className="h-4.5 w-4.5 shrink-0 text-ink-secondary" />
              <input
                type="text"
                value={topicQuery}
                onChange={(e) => setTopicQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleGenerateByTopic();
                  }
                }}
                placeholder={
                  mode === "poll"
                    ? "e.g. Python Programming, Team Outing..."
                    : "e.g. Python Programming, Apple..."
                }
                aria-label={mode === "poll" ? "Poll topic" : "Quiz topic"}
                className="min-h-9 w-full min-w-0 bg-transparent text-[14px] font-medium text-ink placeholder:text-ink-muted focus:outline-none"
              />
              {topicQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setTopicQuery("")}
                  aria-label="Clear topic"
                  className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-subtle text-ink-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Poll Mode Count Selector OR Quiz Mode Difficulty Quick Pills */}
            {mode === "poll" ? (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <span className="text-[12px] font-semibold text-ink-secondary">
                  Poll questions:
                </span>
                <div className="flex gap-1.5">
                  {[2, 3, 4, 5].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setPollTopicCount(cnt);
                      }}
                      className={`num-tabular min-h-8 min-w-8 cursor-pointer rounded-full px-2.5 text-[12px] font-bold transition ${
                        pollTopicCount === cnt
                          ? "create-timer-active"
                          : "border border-border-subtle bg-surface text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <span className="text-[12px] font-semibold text-ink-secondary">
                  Difficulty Level:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {DIFFICULTY_LEVELS.map(({ id, label, activeClass }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setGenDifficulty(id);
                      }}
                      className={`min-h-8 cursor-pointer rounded-full border px-2.5 text-[11.5px] font-bold transition ${
                        genDifficulty === id
                          ? activeClass
                          : "border-border-subtle bg-surface text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={generatingTopic || extracting}
              onClick={() => handleGenerateByTopic()}
              className="create-primary-btn flex min-h-11.5 w-full items-center justify-center gap-2 rounded-full px-5 text-[14.5px] font-bold disabled:opacity-65"
            >
              {generatingTopic ? (
                <Loader2 className="h-4 w-4 animate-spin text-white" />
              ) : (
                <Sparkles className="h-4 w-4 text-white" />
              )}
              <span>
                {generatingTopic
                  ? `Generating ${mode === "poll" ? "Poll" : "Quiz"} for "${topicQuery.trim()}"...`
                  : mode === "poll"
                    ? `Generate Poll (${pollTopicCount} Prompts)`
                    : `Generate ${DIFFICULTY_BY_ID[genDifficulty]?.label} Quiz (${genQuestionCount} Qs)`}
              </span>
            </button>
          </div>

          {/* 4. Multi-Source Import & Generate Quiz Card */}
          {mode === "quiz" && (
            <div className="create-import-card space-y-3.5 p-4">
              {/* Card Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[15.5px] font-bold text-ink">Import &amp; Generate Quiz</p>
                  <p className="mt-0.5 text-[13px] text-ink-secondary">
                    Import a PDF, DOCX, Image, or paste Text from your device
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#EAF1FD] px-2.5 py-1 text-[11px] font-bold text-[#1E3A8A] dark:bg-[#2563EB]/25 dark:text-[#93C5FD]">
                  AUTO QUIZ
                </span>
              </div>

              {/* Clean 4-Column Symmetrical Source Selector Tabs (PDF | DOCX | Image | Text) */}
              <div
                role="tablist"
                aria-label="Import source type"
                className="grid grid-cols-4 gap-1.5 rounded-2xl border border-[#FDE2C4] bg-surface p-1.5 shadow-[0_2px_8px_rgba(30,58,138,0.05)] dark:border-border-subtle"
              >
                {IMPORT_MODES.map(({ id, label, Icon }) => {
                  const active = importType === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        triggerHaptic("light");
                        setImportType(id);
                      }}
                      className={`flex min-h-14.5 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[12px] font-bold transition duration-150 ${
                        active
                          ? "create-blue-active"
                          : "text-ink-secondary hover:bg-[#FFF3E6] hover:text-[#C25E00] dark:hover:bg-subtle dark:hover:text-ink"
                      }`}
                    >
                      <Icon className="h-4.5 w-4.5 shrink-0" />
                      <span className="leading-none">{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* SOURCE PANEL A: PDF from File Manager */}
              {importType === "pdf" && (
                <div className="rounded-xl border border-[#DCE8FB] bg-surface p-3.5 dark:border-border-subtle">
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept=".pdf,application/pdf"
                    className="sr-only"
                    onChange={(e) => handlePickDocument(e, "pdf")}
                  />

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF3E6] text-[#F56E00] dark:bg-[#FF7A00]/20 dark:text-[#FDBA74]">
                        {readingFile ? (
                          <Loader2 className="h-5 w-5 animate-spin" />
                        ) : (
                          <FileText className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-bold text-ink">
                          {uploadedPdf ? uploadedPdf.fileName : "No PDF selected"}
                        </p>
                        <p className="truncate text-[12.5px] text-ink-secondary">
                          {uploadedPdf
                            ? `${formatBytes(uploadedPdf.fileSize)}${
                                uploadedPdf.charCount > 0
                                  ? ` • ${uploadedPdf.charCount.toLocaleString()} chars`
                                  : " • Ready"
                              }${
                                uploadedPdf.images?.length > 0
                                  ? ` • ${uploadedPdf.images.length} ${
                                      uploadedPdf.images.length === 1 ? "pic" : "pics"
                                    }`
                                  : ""
                              }`
                            : "Choose a .pdf document from your files"}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {uploadedPdf && (
                        <button
                          type="button"
                          onClick={() => setUploadedPdf(null)}
                          aria-label="Remove uploaded PDF"
                          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-state-error-bg text-state-error transition hover:opacity-85"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => pdfInputRef.current?.click()}
                        className="inline-flex min-h-12 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-[#C9D6EE] bg-surface px-3.5 text-[12.5px] font-bold text-[#1E3A8A] shadow-[0_2px_6px_rgba(30,58,138,0.06)] transition hover:border-[#93B0E6] active:scale-95 dark:border-border-strong dark:text-[#93C5FD] dark:hover:border-[#60A5FA]"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {uploadedPdf ? "Change" : "Browse"}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* SOURCE PANEL B: DOCX / DOC / TXT from File Manager */}
              {importType === "docx" && (
                <div className="rounded-xl border border-[#DCE8FB] bg-surface p-3.5 dark:border-border-subtle">
                  <input
                    ref={docxInputRef}
                    type="file"
                    accept=".docx,.doc,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                    className="sr-only"
                    onChange={(e) => handlePickDocument(e, "docx")}
                  />

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF1FD] text-[#1E3A8A] dark:bg-[#2563EB]/25 dark:text-[#93C5FD]">
                        {readingFile ? (
                          <Loader2 className="h-5 w-5 animate-spin" />
                        ) : (
                          <FileType className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-bold text-ink">
                          {uploadedDocx ? uploadedDocx.fileName : "No DOCX selected"}
                        </p>
                        <p className="truncate text-[12.5px] text-ink-secondary">
                          {uploadedDocx
                            ? `${formatBytes(uploadedDocx.fileSize)}${
                                uploadedDocx.charCount > 0
                                  ? ` • ${uploadedDocx.charCount.toLocaleString()} chars`
                                  : " • Ready"
                              }${
                                uploadedDocx.images?.length > 0
                                  ? ` • ${uploadedDocx.images.length} ${
                                      uploadedDocx.images.length === 1 ? "pic" : "pics"
                                    }`
                                  : ""
                              }`
                            : "Supports DOCX, DOC, and TXT files"}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {uploadedDocx && (
                        <button
                          type="button"
                          onClick={() => setUploadedDocx(null)}
                          aria-label="Remove uploaded DOCX"
                          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-state-error-bg text-state-error transition hover:opacity-85"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => docxInputRef.current?.click()}
                        className="inline-flex min-h-12 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-[#C9D6EE] bg-surface px-3.5 text-[12.5px] font-bold text-[#1E3A8A] shadow-[0_2px_6px_rgba(30,58,138,0.06)] transition hover:border-[#93B0E6] active:scale-95 dark:border-border-strong dark:text-[#93C5FD] dark:hover:border-[#60A5FA]"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {uploadedDocx ? "Change" : "Browse"}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* SOURCE PANEL C: Image from File Manager / Gallery */}
              {importType === "image" && (
                <div className="space-y-3 rounded-xl border border-[#DCE8FB] bg-surface p-3.5 dark:border-border-subtle">
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={handlePickImage}
                  />

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {uploadedImage?.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={uploadedImage.previewUrl}
                          alt={uploadedImage.fileName}
                          className="h-12 w-12 shrink-0 rounded-xl border border-border-subtle object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF1FD] text-[#1E3A8A] dark:bg-[#2563EB]/25 dark:text-[#93C5FD]">
                          {readingFile ? (
                            <Loader2 className="h-5 w-5 animate-spin" />
                          ) : (
                            <ImageIcon className="h-5 w-5" />
                          )}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-bold text-ink">
                          {uploadedImage ? uploadedImage.fileName : "No image selected"}
                        </p>
                        <p className="truncate text-[12.5px] text-ink-secondary">
                          {uploadedImage
                            ? `${formatBytes(uploadedImage.fileSize)} • Ready to generate`
                            : "Upload notes, slide, or diagram (PNG, JPG)"}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {uploadedImage && (
                        <button
                          type="button"
                          onClick={() => {
                            setUploadedImage(null);
                            setImageNotes("");
                          }}
                          aria-label="Remove uploaded image"
                          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-state-error-bg text-state-error transition hover:opacity-85"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="inline-flex min-h-12 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-[#C9D6EE] bg-surface px-3.5 text-[12.5px] font-bold text-[#1E3A8A] shadow-[0_2px_6px_rgba(30,58,138,0.06)] transition hover:border-[#93B0E6] active:scale-95 dark:border-border-strong dark:text-[#93C5FD] dark:hover:border-[#60A5FA]"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {uploadedImage ? "Change" : "Upload"}
                      </button>
                    </div>
                  </div>

                  {uploadedImage && (
                    <div>
                      <label
                        htmlFor="image-notes"
                        className="mb-1 block text-[12.5px] font-semibold text-ink-secondary"
                      >
                        Key text or topic from image (optional)
                      </label>
                      <textarea
                        id="image-notes"
                        rows={2}
                        value={imageNotes}
                        onChange={(e) => setImageNotes(e.target.value)}
                        placeholder="Add key definitions or facts shown in the image for even sharper questions..."
                        className={`create-field w-full resize-none px-3 py-2 text-[13.5px] ${
                          imageNotes.trim() ? "is-filled" : ""
                        }`}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* SOURCE PANEL D: Direct Pasted / Typed Study Text */}
              {importType === "text" && (
                <div className="rounded-xl border border-[#DCE8FB] bg-surface p-3.5 dark:border-border-subtle">
                  <label
                    htmlFor="import-raw-text"
                    className="mb-1.5 block text-[13px] font-semibold text-ink-secondary"
                  >
                    Paste study notes or paragraph
                  </label>
                  <textarea
                    id="import-raw-text"
                    rows={4}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder="Paste lecture notes, definitions, or key bullet points here (e.g., Photosynthesis is the process by which plants convert sunlight into chemical energy...)"
                    className={`create-field w-full resize-none px-3.5 py-2.5 text-[14px] ${
                      pastedText.trim() ? "is-filled" : ""
                    }`}
                  />
                  <p className="mt-1 text-right text-[12px] font-medium text-ink-secondary">
                    {pastedText.trim().length} characters
                  </p>
                </div>
              )}

              {/* Generation Settings: Question Count, Difficulty Level & Time Limit */}
              <div className="space-y-3 rounded-xl border border-[#DCE8FB] bg-surface p-3.5 dark:border-border-subtle">
                {/* How many questions? */}
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label
                      htmlFor="gen-question-count"
                      className="text-[13.5px] font-semibold text-ink-secondary"
                    >
                      How many questions?
                    </label>
                    <span className="num-tabular rounded-full bg-[#DCE8FB] px-2.5 py-0.5 text-[12px] font-bold text-[#1E3A8A] dark:bg-[#2563EB]/25 dark:text-[#93C5FD]">
                      {genQuestionCount} {genQuestionCount === 1 ? "Question" : "Questions"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1.5">
                      {QUESTION_COUNT_PRESETS.map((num) => {
                        const active = genQuestionCount === num;
                        return (
                          <button
                            key={num}
                            type="button"
                            onClick={() => {
                              triggerHaptic("light");
                              setGenQuestionCount(num);
                            }}
                            className={`num-tabular min-h-11 min-w-11 cursor-pointer rounded-full px-3 text-[13px] font-bold transition ${
                              active
                                ? "create-timer-active"
                                : "border-[1.5px] border-[#C9D6EE] bg-surface text-ink-secondary hover:border-[#93B0E6] hover:text-ink dark:border-border-strong"
                            }`}
                          >
                            {num}
                          </button>
                        );
                      })}
                    </div>

                    {/* Custom Stepper (1-20) */}
                    <div className="flex items-center gap-1 rounded-full border-[1.5px] border-[#C9D6EE] bg-subtle p-0.5 dark:border-border-strong">
                      <button
                        type="button"
                        aria-label="Decrease question count"
                        onClick={() => {
                          triggerHaptic("light");
                          setGenQuestionCount((c) => Math.max(1, c - 1));
                        }}
                        className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-surface text-ink transition hover:bg-canvas active:scale-95"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <input
                        id="gen-question-count"
                        type="number"
                        min={1}
                        max={20}
                        value={genQuestionCount}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          if (!Number.isNaN(val)) {
                            setGenQuestionCount(Math.max(1, Math.min(20, val)));
                          }
                        }}
                        className="num-tabular w-10 bg-transparent text-center text-[14px] font-bold text-ink focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label="Increase question count"
                        onClick={() => {
                          triggerHaptic("light");
                          setGenQuestionCount((c) => Math.min(20, c + 1));
                        }}
                        className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-surface text-ink transition hover:bg-canvas active:scale-95"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Difficulty Level (Easy | Medium | Tough) */}
                <div className="border-t border-border-subtle pt-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-semibold text-ink-secondary">
                      Difficulty level
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${
                        DIFFICULTY_BY_ID[genDifficulty]?.badgeClass
                      }`}
                    >
                      {DIFFICULTY_BY_ID[genDifficulty]?.label || "Medium"}
                    </span>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label="Quiz difficulty level"
                    className="grid grid-cols-3 gap-2"
                  >
                    {DIFFICULTY_LEVELS.map(({ id, label, Icon, activeClass }) => {
                      const active = genDifficulty === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => {
                            triggerHaptic("light");
                            setGenDifficulty(id);
                          }}
                          className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-[1.5px] px-2.5 text-[13px] font-bold transition duration-150 active:scale-[0.97] ${
                            active
                              ? activeClass
                              : "border-[#C9D6EE] bg-canvas text-ink-secondary hover:border-[#93B0E6] hover:text-ink dark:border-border-strong"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <p className="mt-1.5 text-[11.5px] font-medium text-ink-secondary">
                    {DIFFICULTY_BY_ID[genDifficulty]?.hint}
                  </p>
                </div>

                {/* Time limit per question */}
                <div className="border-t border-border-subtle pt-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-semibold text-ink-secondary">
                      Time limit per question
                    </span>
                    <span className="num-tabular inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[12px] font-bold text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FCD34D]">
                      <Timer className="h-3 w-3" />
                      {genTimeLimit}s
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {TIMER_OPTIONS.map((sec) => {
                      const active = genTimeLimit === sec;
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => {
                            triggerHaptic("light");
                            setGenTimeLimit(sec);
                          }}
                          className={`num-tabular min-h-11 min-w-12 cursor-pointer rounded-full px-3 text-[12.5px] font-bold transition ${
                            active
                              ? "create-timer-active"
                              : "border-[1.5px] border-[#C9D6EE] bg-surface text-ink-secondary hover:border-[#93B0E6] hover:text-ink dark:border-border-strong"
                          }`}
                        >
                          {sec}s
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Separate Generate Quiz CTA (+ Add vs Replace mode when editing an active session) */}
              {isEditMode && (
                <div className="grid grid-cols-2 gap-1.5 rounded-full bg-subtle p-1">
                  {[
                    { id: "append", label: "Add to Existing" },
                    { id: "replace", label: "Replace Questions" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setGenApplyMode(opt.id);
                      }}
                      className={`min-h-9 cursor-pointer rounded-full text-[12px] font-bold transition ${
                        genApplyMode === opt.id
                          ? "bg-[#0A1D4D] text-white shadow-xs dark:bg-[#2563EB]"
                          : "text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              <div>
                <button
                  type="button"
                  disabled={extracting || readingFile}
                  onClick={handleGenerateFromSource}
                  className="create-orange-btn flex min-h-12.5 w-full items-center justify-center gap-2 rounded-full px-5 text-[15px] font-bold disabled:opacity-65"
                >
                  {extracting ? (
                    <Loader2 className="h-4 w-4 animate-spin text-white" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-white" />
                  )}
                  <span>
                    {extracting
                      ? `Generating ${genQuestionCount} ${DIFFICULTY_BY_ID[genDifficulty]?.label} Questions...`
                      : hasSelectedSource
                        ? `${isEditMode ? (genApplyMode === "append" ? "Add Generated Qs" : "Regenerate Quiz") : "Generate Quiz"} (${genQuestionCount} ${
                            DIFFICULTY_BY_ID[genDifficulty]?.label
                          } ${genQuestionCount === 1 ? "Q" : "Qs"} · ${genTimeLimit}s)`
                        : isEditMode
                          ? `Regenerate ${DIFFICULTY_BY_ID[genDifficulty]?.label} Quiz`
                          : `Generate ${DIFFICULTY_BY_ID[genDifficulty]?.label} Quiz`}
                  </span>
                </button>
                <p className="mt-2 text-center text-[12px] font-medium text-ink-secondary">
                  Generates the question list below so you can edit, add pictures, or delete before starting.
                </p>
              </div>

              {extracting && (
                <div className="flex items-center gap-2 rounded-full bg-surface px-3.5 py-2 text-[12.5px] font-medium text-ink-secondary">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1E3A8A] dark:text-[#60A5FA]" />
                  Generating {genQuestionCount} {DIFFICULTY_BY_ID[genDifficulty]?.label.toLowerCase()} questions ({genTimeLimit}s each) from your{" "}
                  {importType === "pdf"
                    ? "PDF document"
                    : importType === "docx"
                      ? "DOCX document"
                      : importType === "image"
                        ? "uploaded image"
                        : "notes"}
                  ...
                </div>
              )}
            </div>
          )}

          {/* Hidden File Picker for Attaching a Picture to Any Question in Edit Mode */}
          <input
            ref={questionImageInputRef}
            type="file"
            accept="image/*"
            onChange={handlePickQuestionImage}
            className="hidden"
          />

          {/* 5. Questions List Section (Review, Edit, Add Picture, Delete) */}
          <div ref={questionsSectionRef} className="space-y-3.5 scroll-mt-4">
            <div className="flex items-center justify-between gap-2 px-1">
              <div>
                <h2 className="text-[16px] font-extrabold text-ink">
                  {mode === "poll" ? "Poll Questions" : "Quiz Questions"} ({questions.length})
                </h2>
                <p className="text-[12.5px] font-medium text-ink-secondary">
                  {hasGeneratedQuiz
                    ? "Review your generated questions — tap Edit to modify or add a picture."
                    : "Tap Edit on any question to change text, options, timer, or add a picture."}
                </p>
              </div>
              {hasGeneratedQuiz && (
                <span className="shrink-0 rounded-full bg-state-success-bg px-2.5 py-1 text-[11.5px] font-bold text-state-success">
                  Ready to Edit
                </span>
              )}
            </div>

            {questions.map((q, qIdx) => {
              const bannerTint = CARD_PASTEL_BANNERS[qIdx % CARD_PASTEL_BANNERS.length];
              const isEditing = Boolean(editingIds[q.id]);
              const qDiffMeta = q.difficulty ? DIFFICULTY_BY_ID[q.difficulty] : null;

              return (
                <div key={q.id} className="create-question-card space-y-3.5 p-4">
                  {/* Question Header + Timer Pill + Difficulty Badge + Edit & Delete Controls */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2 ${bannerTint}`}
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <h3 className="text-[15px] font-bold text-ink">Question {qIdx + 1}</h3>
                      <span className="num-tabular inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-bold text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FCD34D]">
                        <Timer className="h-3 w-3" />
                        {q.timer}s
                      </span>
                      {qDiffMeta && (
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-extrabold ${qDiffMeta.badgeClass}`}
                        >
                          {qDiffMeta.label}
                        </span>
                      )}
                      {q.imageUrl && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface/90 px-2 py-0.5 text-[11px] font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                          <ImageIcon className="h-3 w-3" />
                          Pic
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleEditQuestion(q.id)}
                        className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12.5px] font-bold transition active:scale-95 ${
                          isEditing
                            ? "bg-[#22A06B] text-white shadow-xs"
                            : "border border-[#C9D6EE] bg-surface text-ink hover:bg-subtle dark:border-border-strong"
                        }`}
                      >
                        {isEditing ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Done
                          </>
                        ) : (
                          <>
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => removeQuestion(qIdx)}
                        aria-label={`Delete question ${qIdx + 1}`}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full border border-[#FECACA] bg-state-error-bg px-2.5 text-[12px] font-bold text-state-error transition hover:opacity-85 active:scale-95 dark:border-[#F87171]/35"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="hidden xs:inline">Delete</span>
                      </button>
                    </div>
                  </div>

                  {/* VIEW MODE: Clean Preview of Question + Picture + Options */}
                  {!isEditing ? (
                    <div className="space-y-3">
                      <p className="min-w-0 wrap-anywhere text-[15px] font-bold leading-relaxed text-ink">
                        {q.prompt.trim() ? (
                          q.prompt
                        ) : (
                          <span className="italic text-ink-muted">
                            Empty question — tap Edit to add prompt &amp; options
                          </span>
                        )}
                      </p>

                      {q.imageUrl && (
                        <div className="overflow-hidden rounded-2xl border border-border-subtle bg-white p-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={q.imageUrl}
                            alt={`Question ${qIdx + 1} picture`}
                            className="mx-auto max-h-48 w-full rounded-xl object-contain"
                          />
                        </div>
                      )}

                      <div className="space-y-2">
                        {q.options.map((opt, optIdx) => {
                          const isCorrect = mode === "quiz" && q.correctIndex === optIdx;
                          return (
                            <div
                              key={optIdx}
                              className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-[13.5px] ${
                                isCorrect
                                  ? "border-[#86EFAC] bg-[#E8F7F0] font-bold text-ink dark:border-[#4ADE80]/45 dark:bg-[#15803D]/25"
                                  : "border-border-subtle bg-canvas font-medium text-ink-secondary"
                              }`}
                            >
                              <span
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11.5px] font-extrabold ${
                                  isCorrect
                                    ? "bg-[#22A06B] text-white"
                                    : "bg-[#EAF1FD] text-[#1E3A8A] dark:bg-[#1E2B4A] dark:text-[#93C5FD]"
                                }`}
                              >
                                {OPTION_LETTERS[optIdx] || optIdx + 1}
                              </span>
                              <span className="min-w-0 flex-1 wrap-anywhere">
                                {opt.trim() || (
                                  <span className="italic text-ink-muted">Option {optIdx + 1}</span>
                                )}
                              </span>
                              {isCorrect && (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#22A06B] px-2 py-0.5 text-[10.5px] font-bold text-white">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Correct
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Secondary Reorder & Duplicate Row */}
                      <div className="flex items-center justify-between border-t border-border-subtle pt-2">
                        <span className="text-[11.5px] font-medium text-ink-muted">
                          Tap Edit to update text, options, or add a picture
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={qIdx === 0}
                            onClick={() => moveQuestion(qIdx, -1)}
                            aria-label="Move question up"
                            className="create-icon-btn flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={qIdx === questions.length - 1}
                            onClick={() => moveQuestion(qIdx, 1)}
                            aria-label="Move question down"
                            className="create-icon-btn flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateQuestion(qIdx)}
                            aria-label="Duplicate question"
                            className="create-icon-btn flex h-8 w-8 items-center justify-center rounded-full"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* EDIT MODE: Prompt + Add/Change/Remove Picture + Options + Timer */
                    <div className="space-y-3.5">
                      {/* Question Prompt */}
                      <div>
                        <label
                          htmlFor={`question-prompt-${q.id}`}
                          className="mb-1.5 block text-[13px] font-semibold text-ink-secondary"
                        >
                          Question prompt
                        </label>
                        <textarea
                          id={`question-prompt-${q.id}`}
                          rows={2}
                          value={q.prompt}
                          onChange={(e) => updateQuestion(qIdx, { prompt: e.target.value })}
                          placeholder={
                            mode === "poll"
                              ? "Ask your audience a poll question..."
                              : "Write your quiz question..."
                          }
                          className={`create-field w-full resize-none px-3.5 py-2.5 text-[14px] ${
                            q.prompt.trim() ? "is-filled" : ""
                          }`}
                        />
                      </div>

                      {/* Add / Change / Remove Picture for this Question */}
                      <div className="rounded-2xl border border-dashed border-[#C9D6EE] bg-canvas p-3 dark:border-border-strong">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                            <ImagePlus className="h-4 w-4 text-[#F56E00]" />
                            Question Picture (optional)
                          </span>
                          {q.imageUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic("light");
                                updateQuestion(qIdx, { imageUrl: "", imageName: "" });
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-state-error-bg px-2.5 py-1 text-[11.5px] font-bold text-state-error transition hover:opacity-85"
                            >
                              <X className="h-3 w-3" />
                              Remove
                            </button>
                          )}
                        </div>

                        {q.imageUrl ? (
                          <div className="space-y-2.5">
                            <div className="overflow-hidden rounded-xl border border-border-subtle bg-white p-1.5">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={q.imageUrl}
                                alt={q.imageName || `Question ${qIdx + 1} image`}
                                className="mx-auto max-h-44 w-full rounded-lg object-contain"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={uploadingQuestionImage}
                              onClick={() => handleOpenQuestionImagePicker(qIdx)}
                              className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full border border-border-strong bg-surface px-4 text-[12.5px] font-bold text-ink transition hover:bg-subtle active:scale-[0.98] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {uploadingQuestionImage && imageTargetIndex === qIdx ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Upload className="h-3.5 w-3.5" />
                              )}
                              Change Picture
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={uploadingQuestionImage}
                            onClick={() => handleOpenQuestionImagePicker(qIdx)}
                            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2.5 text-[13px] font-bold text-ink shadow-xs transition hover:border-[#93B0E6] hover:bg-subtle active:scale-[0.98] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {uploadingQuestionImage && imageTargetIndex === qIdx ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <ImagePlus className="h-4 w-4 text-[#F56E00]" />
                            )}
                            <span>Add Picture to Question</span>
                          </button>
                        )}
                      </div>

                      {/* 6. Answer / Poll Options */}
                      <div className="space-y-2">
                        <p className="text-[12.5px] font-semibold text-ink-secondary">
                          {mode === "quiz"
                            ? "Answer options (tap circle to mark correct)"
                            : "Poll options"}
                        </p>

                        {q.options.map((opt, optIdx) => {
                          const isCorrect = mode === "quiz" && q.correctIndex === optIdx;
                          return (
                            <div key={optIdx} className="flex items-center gap-1.5">
                              {mode === "quiz" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic("light");
                                    updateQuestion(qIdx, { correctIndex: optIdx });
                                  }}
                                  aria-label={`Mark option ${optIdx + 1} as correct`}
                                  className="-ml-1.5 flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full transition active:scale-95"
                                >
                                  <span
                                    className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-all duration-200 ${
                                      isCorrect
                                        ? "border-[#22A06B] bg-[#22A06B] text-white"
                                        : "border-[#C9D6EE] bg-surface text-transparent dark:border-border-strong"
                                    }`}
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                  </span>
                                </button>
                              )}

                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => updateOption(qIdx, optIdx, e.target.value)}
                                placeholder={`Option ${optIdx + 1}`}
                                className={`create-option-input min-h-12 w-full px-3 text-[13.5px] ${
                                  isCorrect ? "is-correct" : opt.trim() ? "is-filled" : ""
                                }`}
                              />

                              {mode === "poll" && q.options.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() => removePollOption(qIdx, optIdx)}
                                  aria-label={`Remove option ${optIdx + 1}`}
                                  className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-state-error-bg text-state-error transition hover:opacity-85 active:scale-95"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          );
                        })}

                        {mode === "poll" && q.options.length < 5 && (
                          <button
                            type="button"
                            onClick={() => addPollOption(qIdx)}
                            className="inline-flex min-h-12 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12.5px] font-bold text-[#1E3A8A] transition hover:bg-subtle dark:text-[#93C5FD]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add Poll Option
                          </button>
                        )}
                      </div>

                      {/* Per-Question Timer Pills */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[12.5px] font-semibold text-ink-secondary">
                          Question timer
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {TIMER_OPTIONS.map((sec) => {
                            const active = q.timer === sec;
                            return (
                              <button
                                key={sec}
                                type="button"
                                onClick={() => {
                                  triggerHaptic("light");
                                  updateQuestion(qIdx, { timer: sec });
                                }}
                                className={`num-tabular min-h-10 min-w-10 cursor-pointer rounded-full px-3 text-[12px] font-bold transition duration-150 ${
                                  active
                                    ? "create-timer-active"
                                    : "border-[1.5px] border-[#C9D6EE] bg-surface text-ink-secondary hover:border-[#93B0E6] hover:text-ink dark:border-border-strong"
                                }`}
                              >
                                {sec}s
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Done Editing Button */}
                      <button
                        type="button"
                        onClick={() => toggleEditQuestion(q.id)}
                        className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-state-success-bg text-[13.5px] font-bold text-state-success transition hover:opacity-90 active:scale-[0.985]"
                      >
                        <Check className="h-4 w-4" />
                        Done Editing Question {qIdx + 1}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 7. Bottom Actions: Add Question + Start Quiz + Generate Session Code + Exit to Home */}
          <button
            type="button"
            onClick={addQuestion}
            className="create-secondary-btn flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-[14px] font-bold"
          >
            <Plus className="h-4 w-4" />
            <span>Add Another Question</span>
          </button>

          <div className="grid grid-cols-1 gap-2.5 pt-1">
            {mode === "quiz" && (
              <button
                type="button"
                disabled={Boolean(submittingAction)}
                onClick={handleStartQuiz}
                className="create-orange-btn flex min-h-13.5 w-full items-center justify-center gap-2.5 rounded-full px-6 text-[16px] font-bold disabled:opacity-65"
              >
                {submittingAction === "start" ? (
                  <Loader2 className="h-5 w-5 animate-spin text-white" />
                ) : (
                  <Play className="h-5 w-5 fill-white text-white" />
                )}
                <span>{isEditMode ? "Save & Start Quiz" : "Start Quiz"}</span>
              </button>
            )}

            <button
              type="button"
              disabled={Boolean(submittingAction)}
              onClick={() => handleGenerateCode(false)}
              className="create-primary-btn flex min-h-13 w-full items-center justify-center gap-2.5 rounded-full px-6 text-[15px] font-bold disabled:opacity-65"
            >
              {submittingAction === "code" ? (
                <Loader2 className="h-5 w-5 animate-spin text-white" />
              ) : isEditMode ? (
                <Save className="h-5 w-5" />
              ) : (
                <QrCode className="h-5 w-5" />
              )}
              <span>
                {isEditMode ? "Save & Share Code / QR" : "Generate Session Code"}
              </span>
            </button>

            {isEditMode && (
              <button
                type="button"
                disabled={Boolean(submittingAction)}
                onClick={() => handleGenerateCode(true)}
                className="flex min-h-12.5 w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-[#FF7A00] bg-[#FFF3E6] px-5 text-[14.5px] font-extrabold text-[#C25E00] transition hover:bg-[#FFE6CC] active:scale-[0.985] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#FF7A00]/18 dark:text-[#FDBA74] dark:hover:bg-[#FF7A00]/28"
              >
                {submittingAction === "regen" ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-4.5 w-4.5" />
                )}
                <span>Regenerate New Code &amp; QR</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleGoHome}
              className="flex min-h-11.5 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-border-subtle bg-surface px-5 text-[14px] font-bold text-ink transition hover:bg-subtle active:scale-[0.985]"
            >
              <Home className="h-4 w-4 text-[#FF7A00]" />
              <span>Exit to Home</span>
            </button>
          </div>
        </div>
        )}
      </div>
    </MobileShell>
  );
}

function TopicMagicWandIcon() {
  return (
    <svg
      viewBox="0 0 48 48"
      className="h-11 w-11 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      {/* Navy diagonal magic wand matching Image 2 */}
      <g transform="rotate(-45 22 26)">
        <rect
          x="18"
          y="10"
          width="7.5"
          height="32"
          rx="3.75"
          fill="#0A1D4D"
          className="dark:fill-[#93C5FD]"
        />
        <rect x="19.8" y="13" width="3.9" height="7" rx="1.95" fill="#FFFFFF" />
      </g>
      {/* Glowing orange 4-point sparkles matching Image 2 */}
      <path d="M18 4L19.6 8.4L24 10L19.6 11.6L18 16L16.4 11.6L12 10L16.4 8.4L18 4Z" fill="#FF7A00" />
      <path d="M35 3L37.4 9.6L44 12L37.4 14.4L35 21L32.6 14.4L26 12L32.6 9.6L35 3Z" fill="#FF8A00" />
      <path d="M37 25L38.8 30.2L44 32L38.8 33.8L37 39L35.2 33.8L30 32L35.2 30.2L37 25Z" fill="#FF7A00" />
      <circle cx="9.5" cy="18.5" r="2" fill="#FFA000" />
      <circle cx="43" cy="21.5" r="1.8" fill="#FFA000" />
    </svg>
  );
}

function CreateSessionRouter() {
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode") === "poll" ? "poll" : "quiz";
  const editCode = (searchParams.get("edit") || "").replace(/\D/g, "");
  return (
    <CreateSessionContent
      key={editCode ? `edit-${editCode}` : `new-${initialMode}`}
      initialMode={initialMode}
      editCode={editCode}
    />
  );
}

export default function CreateSessionPage() {
  return (
    <Suspense fallback={<MobileShell className="create-screen" />}>
      <CreateSessionRouter />
    </Suspense>
  );
}
