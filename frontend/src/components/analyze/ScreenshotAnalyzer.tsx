"use client";

import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ImageUp,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";

import { APIError, sentinelApi } from "@/lib/api-client";
import type {
  ExtractedChatMessage,
  OCRLanguage,
  ScreenshotAnalyseResponse,
  ScreenshotExtractResponse,
  SenderRole,
  Severity,
} from "@/lib/types";

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024;

function severityColor(severity: Severity): string {
  switch (severity) {
    case "CRITICAL":
      return "text-[var(--a)] border-[var(--a)]";
    case "HIGH":
      return "text-[#ff8a65] border-[#ff8a65]";
    case "MODERATE":
      return "text-[var(--g)] border-[var(--g)]";
    default:
      return "text-[var(--mint)] border-[var(--line)]";
  }
}

export function ScreenshotAnalyzer() {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [language, setLanguage] = useState<OCRLanguage>("en");
  const [retainImage, setRetainImage] = useState(false);

  const [extractResult, setExtractResult] = useState<ScreenshotExtractResponse | null>(null);
  const [editableMessages, setEditableMessages] = useState<ExtractedChatMessage[]>([]);
  const [analysisResult, setAnalysisResult] = useState<ScreenshotAnalyseResponse | null>(null);

  const [extracting, setExtracting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (file: File | null) => {
    setError(null);
    setExtractResult(null);
    setEditableMessages([]);
    setAnalysisResult(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);

    if (!file) return;
    if (!ALLOWED_TYPES.has(file.type)) {
      setError("Unsupported file type. Upload a PNG, JPG, JPEG, or WebP screenshot.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Screenshot exceeds the 5 MB limit.");
      return;
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const runOCR = async () => {
    if (!selectedFile) return;
    setExtracting(true);
    setError(null);
    setAnalysisResult(null);
    try {
      const res = await sentinelApi.extractScreenshot(selectedFile, language, retainImage);
      setExtractResult(res);
      setEditableMessages(
        res.messages.length > 0
          ? res.messages
          : [
              {
                sequence_no: 1,
                speaker_name: null,
                sender_role: "counterparty",
                timestamp_raw: null,
                content: "",
                confidence: 1.0,
              },
            ],
      );
    } catch (err) {
      if (err instanceof APIError && err.status === 401) {
        setError("Sign in on the Account page first so your Bearer JWT can authenticate.");
      } else {
        setError(err instanceof Error ? err.message : "OCR extraction failed.");
      }
    } finally {
      setExtracting(false);
    }
  };

  const updateMessage = (idx: number, patch: Partial<ExtractedChatMessage>) => {
    setEditableMessages((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, ...patch } : m)),
    );
  };

  const moveMessage = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= editableMessages.length) return;
    setEditableMessages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy.map((m, i) => ({ ...m, sequence_no: i + 1 }));
    });
  };

  const removeMessage = (idx: number) => {
    setEditableMessages((prev) =>
      prev.filter((_, i) => i !== idx).map((m, i) => ({ ...m, sequence_no: i + 1 })),
    );
  };

  const addMessageRow = () => {
    setEditableMessages((prev) => [
      ...prev,
      {
        sequence_no: prev.length + 1,
        speaker_name: null,
        sender_role: "counterparty",
        timestamp_raw: null,
        content: "",
        confidence: 1.0,
      },
    ]);
  };

  const confirmAndAnalyze = async () => {
    const valid = editableMessages
      .filter((m) => m.content.trim().length > 0)
      .map((m, i) => ({ ...m, sequence_no: i + 1, content: m.content.trim() }));
    if (valid.length === 0) {
      setError("Add or edit at least one non-empty message before analyzing.");
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const res = await sentinelApi.analyseScreenshot({
        upload_id: extractResult?.upload_id ?? null,
        raw_extracted_text: extractResult?.raw_extracted_text ?? "",
        messages: valid,
        retain_image: retainImage,
      });
      setAnalysisResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Screenshot analysis failed.");
    } finally {
      setAnalyzing(false);
    }
  };

  const suspiciousSeqs = new Set(
    (analysisResult?.assessment.supporting_messages ?? []).map((s) => s.sequence_no),
  );

  return (
    <div className="space-y-6">
      {error && (
        <div className="sentinel-glass flex items-center gap-3 border-[var(--a)] px-5 py-3 text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--a)]" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        {/* Left: Upload, Preview & OCR Review Editor */}
        <div className="sentinel-glass flex flex-col gap-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <ImageUp className="h-4 w-4 text-[var(--g)]" />
              1. Upload & Preview Screenshot
            </div>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as OCRLanguage)}
              aria-label="OCR language"
              className="rounded-xl border border-[var(--line)] bg-black/40 px-3 py-1.5 text-xs text-[var(--t)]"
            >
              <option value="en">English (Active)</option>
              <option value="hi">Hindi + English</option>
              <option value="kn">Kannada + English</option>
            </select>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--line)] bg-black/25 p-5 text-center transition-colors hover:border-[var(--g)]">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            />
            <ImageUp className="h-6 w-6 text-[var(--g)]" />
            <span className="text-xs font-semibold text-[var(--t)]">
              {selectedFile ? selectedFile.name : "Choose PNG, JPG, JPEG, or WebP screenshot (max 5 MB)"}
            </span>
          </label>

          <label className="flex items-center gap-2.5 text-xs text-[var(--m)]">
            <input
              type="checkbox"
              checked={!retainImage}
              onChange={(e) => setRetainImage(!e.target.checked)}
              className="accent-[var(--g)]"
            />
            Delete temporary screenshot immediately after OCR (privacy-first default)
          </label>

          {previewUrl && (
            <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-black/40 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Uploaded conversation screenshot preview"
                className="max-h-64 w-full rounded-xl object-contain"
              />
            </div>
          )}

          <button
            type="button"
            disabled={!selectedFile || extracting}
            onClick={() => void runOCR()}
            className="sentinel-btn py-2 text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {extracting ? "Running OCR..." : "Extract Text for Review"}
          </button>

          {/* Step 2: User Review & Editing */}
          {extractResult && (
            <div className="space-y-4 border-t border-[var(--line)] pt-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">2. Review & Correct Extracted Messages</span>
                <span className="font-mono text-[11px] text-[var(--m)]">
                  {extractResult.width}×{extractResult.height} · {extractResult.ocr_engine}
                </span>
              </div>

              <p className="text-[11px] text-[var(--mint)]">
                <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                {extractResult.retention_policy}
              </p>

              {extractResult.quality_warnings.map((w) => (
                <div
                  key={w}
                  className="rounded-xl border border-[var(--g)]/50 bg-black/30 px-3 py-2 text-xs text-[var(--g)]"
                >
                  {w}
                </div>
              ))}

              {extractResult.raw_extracted_text && (
                <details className="rounded-xl border border-[var(--line)] bg-black/25 p-3 text-xs">
                  <summary className="cursor-pointer font-semibold text-[var(--m)]">
                    View Raw OCR Output
                  </summary>
                  <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] text-[var(--t)]">
                    {extractResult.raw_extracted_text}
                  </pre>
                </details>
              )}

              <div className="space-y-2.5">
                {editableMessages.map((msg, idx) => (
                  <div
                    key={`ocr-msg-${idx}`}
                    className="rounded-xl border border-[var(--line)] bg-black/30 p-3 text-xs"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[var(--g)]">#{idx + 1}</span>
                        <select
                          value={msg.sender_role}
                          onChange={(e) =>
                            updateMessage(idx, { sender_role: e.target.value as SenderRole })
                          }
                          aria-label={`Message ${idx + 1} sender role`}
                          className="rounded-lg border border-[var(--line)] bg-black/50 px-2 py-1 text-[11px] text-[var(--t)]"
                        >
                          <option value="counterparty">Counterparty</option>
                          <option value="user">You (User)</option>
                          <option value="unknown">Unknown</option>
                        </select>
                        {msg.speaker_name && (
                          <span className="text-[11px] text-[var(--m)]">{msg.speaker_name}</span>
                        )}
                        {msg.timestamp_raw && (
                          <span className="font-mono text-[11px] text-[var(--m)]">
                            {msg.timestamp_raw}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveMessage(idx, -1)}
                          aria-label="Move message up"
                          className="rounded-lg border border-[var(--line)] p-1 hover:bg-white/10"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveMessage(idx, 1)}
                          aria-label="Move message down"
                          className="rounded-lg border border-[var(--line)] p-1 hover:bg-white/10"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeMessage(idx)}
                          aria-label="Delete message"
                          className="rounded-lg border border-[var(--line)] p-1 hover:bg-white/10"
                        >
                          <Trash2 className="h-3 w-3 text-[var(--a)]" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={msg.content}
                      onChange={(e) => updateMessage(idx, { content: e.target.value })}
                      placeholder="Edit extracted message text..."
                      className="w-full rounded-lg border border-[var(--line)] bg-black/40 p-2 text-xs text-[var(--t)]"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={addMessageRow}
                  className="sentinel-btn-alt px-3 py-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Message
                </button>
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => void confirmAndAnalyze()}
                  className="sentinel-btn flex-1 py-2 text-xs"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {analyzing ? "Analyzing..." : "Confirm & Analyze Conversation"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Results Display */}
        <div className="sentinel-glass flex flex-col gap-5 p-6">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold">3. Screenshot Risk Assessment</span>
            {analysisResult && (
              <span
                className={`rounded-full border px-3 py-0.5 text-xs font-bold ${severityColor(
                  analysisResult.assessment.severity,
                )}`}
              >
                {analysisResult.assessment.severity} · {analysisResult.assessment.overall_score}/100
              </span>
            )}
          </div>

          {!analysisResult ? (
            <div className="my-auto flex flex-col items-center gap-3 py-12 text-center text-sm text-[var(--m)]">
              <ShieldCheck className="h-10 w-10 text-[var(--g)]" />
              <p>
                Upload a screenshot, review or edit the extracted messages, and confirm to run the
                full SENTINEL detection, multi-turn, and RAG pipeline.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-black/25 px-4 py-3 text-xs">
                <span className="text-[var(--m)]">Detected Category</span>
                <span className="font-bold text-[var(--a)] uppercase">
                  {(analysisResult.assessment.detected_category ?? "benign").replace("_", " ")}
                </span>
              </div>

              {/* Confirmed Messages with Suspicious Highlights */}
              <div>
                <h2 className="mb-2 text-xs font-bold tracking-wider text-[var(--g)] uppercase">
                  Confirmed Messages (Suspicious Highlighted)
                </h2>
                <div className="space-y-2">
                  {analysisResult.corrected_messages.map((m) => {
                    const isSuspicious = suspiciousSeqs.has(m.sequence_no);
                    return (
                      <div
                        key={`res-msg-${m.sequence_no}`}
                        className={`rounded-xl border p-3 text-xs ${
                          isSuspicious
                            ? "border-[var(--a)] bg-[var(--a)]/10"
                            : "border-[var(--line)] bg-black/25"
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--m)]">
                          <span>
                            #{m.sequence_no} · {m.speaker_name ?? m.sender_role}
                          </span>
                          {isSuspicious && (
                            <span className="font-bold text-[var(--a)]">Suspicious Signal</span>
                          )}
                        </div>
                        <p className="text-[var(--t)]">{m.content}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <p className="text-sm text-[var(--t)]">
                {analysisResult.assessment.summary_explanation}
              </p>

              {/* Recommended Actions */}
              <div>
                <h2 className="mb-2 text-xs font-bold tracking-wider text-[var(--g)] uppercase">
                  Recommended Safety Actions
                </h2>
                <ul className="space-y-1.5 text-xs text-[var(--t)]">
                  {analysisResult.assessment.recommended_actions.map((action) => (
                    <li
                      key={action}
                      className="rounded-xl border border-[var(--line)] bg-black/20 px-3 py-2"
                    >
                      {action}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
