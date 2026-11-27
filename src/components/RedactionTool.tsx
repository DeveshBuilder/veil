import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FlaskConical,
  KeyRound,
  Link2,
  Link2Off,
  Loader2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  buildAuditLogJSON,
  buildKeyMapCSV,
  buildKeyMapJSON,
  redactText,
  utf8ByteLength,
} from '../engine/piiEngine.ts';
import { SAMPLE_NOISY_DATA } from '../engine/sampleData.ts';
import { runSelfTests, SelfTestCase } from '../engine/selfTests.ts';
import type {
  CategoryModeOverride,
  DetectedEntity,
  EntityType,
  RedactionMode,
  RedactionOptions,
  RedactionResult,
  WorkerResponse,
} from '../engine/types.ts';
import {
  DEFAULT_OPTIONS,
  ENTITY_META,
  ENTITY_ORDER,
} from '../engine/types.ts';

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const LARGE_PREVIEW_CHAR_THRESHOLD = 140_000;
const PREVIEW_WINDOW_LINES = 350;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function getExtensionFromFileName(name: string): 'txt' | 'csv' | 'log' | 'json' {
  const lower = name.toLowerCase();
  if (lower.endsWith('.csv')) return 'csv';
  if (lower.endsWith('.log')) return 'log';
  if (lower.endsWith('.json')) return 'json';
  return 'txt';
}

interface HighlightSegment {
  key: string;
  text: string;
  entity?: DetectedEntity;
}

function buildOriginalSegments(
  sliceText: string,
  sliceStartOffset: number,
  entities: DetectedEntity[]
): HighlightSegment[] {
  const sliceEndOffset = sliceStartOffset + sliceText.length;
  const segments: HighlightSegment[] = [];
  let cursor = sliceStartOffset;

  for (const ent of entities) {
    if (ent.end <= sliceStartOffset) continue;
    if (ent.start >= sliceEndOffset) break;

    const clampedStart = Math.max(ent.start, sliceStartOffset);
    const clampedEnd = Math.min(ent.end, sliceEndOffset);

    if (clampedStart > cursor) {
      segments.push({
        key: `p-${cursor}`,
        text: sliceText.slice(
          cursor - sliceStartOffset,
          clampedStart - sliceStartOffset
        ),
      });
    }

    segments.push({
      key: `e-${ent.id}`,
      text: sliceText.slice(
        clampedStart - sliceStartOffset,
        clampedEnd - sliceStartOffset
      ),
      entity: ent,
    });
    cursor = clampedEnd;
  }

  if (cursor < sliceEndOffset) {
    segments.push({
      key: `p-end-${cursor}`,
      text: sliceText.slice(cursor - sliceStartOffset),
    });
  }

  return segments;
}

function buildSanitizedSegments(
  sourceText: string,
  sliceStartOffset: number,
  sliceEndOffset: number,
  entities: DetectedEntity[]
): Array<{
  key: string;
  text: string;
  entity?: DetectedEntity;
}> {
  const segments: Array<{
    key: string;
    text: string;
    entity?: DetectedEntity;
  }> = [];
  let cursor = sliceStartOffset;

  for (const ent of entities) {
    if (ent.end <= sliceStartOffset) continue;
    if (ent.start >= sliceEndOffset) break;

    const clampedStart = Math.max(ent.start, sliceStartOffset);
    const clampedEnd = Math.min(ent.end, sliceEndOffset);

    if (clampedStart > cursor) {
      segments.push({
        key: `sp-${cursor}`,
        text: sourceText.slice(cursor, clampedStart),
      });
    }

    segments.push({
      key: `se-${ent.id}`,
      text: ent.replacement,
      entity: ent,
    });
    cursor = clampedEnd;
  }

  if (cursor < sliceEndOffset) {
    segments.push({
      key: `sp-end-${cursor}`,
      text: sourceText.slice(cursor, sliceEndOffset),
    });
  }

  return segments;
}

export const RedactionTool: React.FC = () => {
  const [inputText, setInputText] = useState<string>(SAMPLE_NOISY_DATA);
  const [debouncedText, setDebouncedText] = useState<string>(SAMPLE_NOISY_DATA);
  const [options, setOptions] = useState<RedactionOptions>(DEFAULT_OPTIONS);
  const [sourceFormat, setSourceFormat] = useState<'txt' | 'csv' | 'log' | 'json'>(
    'txt'
  );
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  const [result, setResult] = useState<RedactionResult>(() =>
    redactText(SAMPLE_NOISY_DATA, DEFAULT_OPTIONS)
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; stage: string }>({
    percent: 100,
    stage: 'Ready',
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [copiedOutput, setCopiedOutput] = useState(false);
  const [syncScroll, setSyncScroll] = useState(true);
  const [showOverrides, setShowOverrides] = useState(false);
  const [showKeyMap, setShowKeyMap] = useState(false);
  const [showSelfTests, setShowSelfTests] = useState(false);
  const [selfTestResults, setSelfTestResults] = useState<SelfTestCase[] | null>(
    null
  );
  const [previewPage, setPreviewPage] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const leftPaneRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef<'left' | 'right' | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);

  // Initialize dedicated Web Worker for non-blocking processing up to 5 MB
  useEffect(() => {
    try {
      const worker = new Worker(
        new URL('../worker/piiWorker.ts', import.meta.url),
        { type: 'module' }
      );
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const msg = event.data;
        if (msg.id !== requestIdRef.current) return;

        if (msg.kind === 'progress') {
          setProgress({ percent: msg.percent, stage: msg.stage });
        } else if (msg.kind === 'result') {
          setResult(msg.result);
          setIsProcessing(false);
          setProgress({ percent: 100, stage: 'Complete' });
        } else if (msg.kind === 'error') {
          setErrorMsg(msg.message);
          setIsProcessing(false);
        }
      };
      worker.onerror = () => {
        // Fallback smoothly if worker initialization fails in restricted CSP environments
        workerRef.current = null;
      };
      workerRef.current = worker;
      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      workerRef.current = null;
      return undefined;
    }
  }, []);

  // Expose built-in verification tests on window for DevTools inspection too
  useEffect(() => {
    const w = window as unknown as {
      __VEIL_RUN_TESTS__?: () => SelfTestCase[];
    };
    w.__VEIL_RUN_TESTS__ = runSelfTests;
    return () => {
      delete w.__VEIL_RUN_TESTS__;
    };
  }, []);

  // Debounce live textarea edits (~150 ms)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedText(inputText);
      setPreviewPage(0);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [inputText]);

  // Trigger Web Worker (or async fallback) whenever debounced text or options change
  useEffect(() => {
    const reqId = ++requestIdRef.current;

    if (!debouncedText) {
      setResult(redactText('', options));
      setIsProcessing(false);
      setProgress({ percent: 100, stage: 'Ready' });
      return;
    }

    if (workerRef.current) {
      setIsProcessing(true);
      setProgress({ percent: 10, stage: 'Scanning in local Web Worker' });
      workerRef.current.postMessage({
        id: reqId,
        text: debouncedText,
        options,
      });
    } else {
      setIsProcessing(true);
      const handle = window.setTimeout(() => {
        if (reqId !== requestIdRef.current) return;
        const res = redactText(debouncedText, options);
        setResult(res);
        setIsProcessing(false);
      }, 0);
      return () => window.clearTimeout(handle);
    }
  }, [debouncedText, options]);

  const inputBytes = useMemo(() => utf8ByteLength(inputText), [inputText]);

  const activeOverrideCount = useMemo(
    () =>
      ENTITY_ORDER.filter((t) => options.categoryOverrides[t] !== 'global')
        .length,
    [options.categoryOverrides]
  );

  const hasAnyPseudonymMode = useMemo(() => {
    if (options.globalMode === 'pseudonym') return true;
    return ENTITY_ORDER.some((t) => options.categoryOverrides[t] === 'pseudonym');
  }, [options]);

  const hasAnyFullMode = useMemo(() => {
    if (options.globalMode === 'full') return true;
    return ENTITY_ORDER.some((t) => options.categoryOverrides[t] === 'full');
  }, [options]);

  // Compute safe window slice for massive multi-megabyte inputs so DOM stays 60fps
  const previewWindow = useMemo(() => {
    if (debouncedText.length <= LARGE_PREVIEW_CHAR_THRESHOLD) {
      return {
        isWindowed: false,
        startOffset: 0,
        endOffset: debouncedText.length,
        totalPages: 1,
        startLine: 1,
        endLine: result.audit.lineCount || 1,
        totalLines: result.audit.lineCount || 1,
      };
    }

    // Compute line start offsets cleanly
    const lineStarts: number[] = [0];
    for (let i = 0; i < debouncedText.length; i++) {
      if (debouncedText.charCodeAt(i) === 10) {
        lineStarts.push(i + 1);
      }
    }
    const totalLines = lineStarts.length;
    const totalPages = Math.max(1, Math.ceil(totalLines / PREVIEW_WINDOW_LINES));
    const safePage = Math.min(previewPage, totalPages - 1);
    const startLineIdx = safePage * PREVIEW_WINDOW_LINES;
    const endLineIdx = Math.min(totalLines, startLineIdx + PREVIEW_WINDOW_LINES);
    const startOffset = lineStarts[startLineIdx] ?? 0;
    const endOffset =
      endLineIdx < totalLines ? lineStarts[endLineIdx] : debouncedText.length;

    return {
      isWindowed: true,
      startOffset,
      endOffset,
      totalPages,
      startLine: startLineIdx + 1,
      endLine: endLineIdx,
      totalLines,
    };
  }, [debouncedText, previewPage, result.audit.lineCount]);

  const originalSegments = useMemo(() => {
    const slice = debouncedText.slice(
      previewWindow.startOffset,
      previewWindow.endOffset
    );
    return buildOriginalSegments(slice, previewWindow.startOffset, result.entities);
  }, [debouncedText, previewWindow, result.entities]);

  const sanitizedSegments = useMemo(
    () =>
      buildSanitizedSegments(
        debouncedText,
        previewWindow.startOffset,
        previewWindow.endOffset,
        result.entities
      ),
    [debouncedText, previewWindow, result.entities]
  );

  // Synchronized scroll handler
  const handlePaneScroll = useCallback(
    (source: 'left' | 'right') => {
      if (!syncScroll) return;
      if (syncingRef.current && syncingRef.current !== source) return;

      const fromEl =
        source === 'left' ? leftPaneRef.current : rightPaneRef.current;
      const toEl =
        source === 'left' ? rightPaneRef.current : leftPaneRef.current;
      if (!fromEl || !toEl) return;

      syncingRef.current = source;

      const maxFromScroll = fromEl.scrollHeight - fromEl.clientHeight;
      const maxToScroll = toEl.scrollHeight - toEl.clientHeight;
      if (maxFromScroll > 0 && maxToScroll > 0) {
        const ratio = fromEl.scrollTop / maxFromScroll;
        toEl.scrollTop = ratio * maxToScroll;
      }
      toEl.scrollLeft = fromEl.scrollLeft;

      requestAnimationFrame(() => {
        syncingRef.current = null;
      });
    },
    [syncScroll]
  );

  const loadFile = useCallback((file: File) => {
    setErrorMsg(null);
    const allowedExt = /\.(txt|csv|log|json)$/i.test(file.name);
    if (!allowedExt) {
      setErrorMsg(
        `Unsupported file "${file.name}". Please drop a .txt, .csv, .log, or .json file.`
      );
      return;
    }
    if (file.size > MAX_BYTES) {
      setErrorMsg(
        `File "${file.name}" (${formatBytes(file.size)}) exceeds the 5.00 MB local browser limit.`
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setUploadedFileName(file.name);
      setSourceFormat(getExtensionFromFileName(file.name));
      setInputText(content);
      setDebouncedText(content);
      setPreviewPage(0);
    };
    reader.onerror = () => {
      setErrorMsg(`Could not read file "${file.name}".`);
    };
    reader.readAsText(file);
  }, []);

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const bytes = utf8ByteLength(val);
    if (bytes > MAX_BYTES) {
      setErrorMsg(
        `Input exceeds the 5.00 MB ceiling (${formatBytes(bytes)}). Trim content before pasting.`
      );
      return;
    }
    setErrorMsg(null);
    setInputText(val);
  };

  const handleLoadSample = () => {
    setErrorMsg(null);
    setUploadedFileName(null);
    setSourceFormat('txt');
    setInputText(SAMPLE_NOISY_DATA);
    setDebouncedText(SAMPLE_NOISY_DATA);
    setPreviewPage(0);
  };

  const handleClear = () => {
    setErrorMsg(null);
    setUploadedFileName(null);
    setInputText('');
    setDebouncedText('');
    setPreviewPage(0);
  };

  const handleCopyOutput = async () => {
    if (!result.sanitizedText) return;
    try {
      await navigator.clipboard.writeText(result.sanitizedText);
      setCopiedOutput(true);
      window.setTimeout(() => setCopiedOutput(false), 1800);
    } catch {
      setErrorMsg('Clipboard access was blocked by the browser.');
    }
  };

  const handleExportSanitized = (format: 'txt' | 'csv' | 'log' | 'json') => {
    if (!result.sanitizedText) return;
    const baseName = uploadedFileName
      ? `sanitized_${uploadedFileName.replace(/\.[^.]+$/, '')}`
      : 'sanitized_output';
    const mimeMap = {
      txt: 'text/plain;charset=utf-8',
      csv: 'text/csv;charset=utf-8',
      log: 'text/plain;charset=utf-8',
      json: 'application/json;charset=utf-8',
    };
    downloadBlob(
      result.sanitizedText,
      `${baseName}.${format}`,
      mimeMap[format]
    );
  };

  const handleExportAuditLog = () => {
    const json = buildAuditLogJSON(result.audit, options);
    downloadBlob(json, 'audit_log.json', 'application/json;charset=utf-8');
  };

  const handleToggleEntity = (type: EntityType) => {
    setOptions((prev) => ({
      ...prev,
      enabledTypes: {
        ...prev.enabledTypes,
        [type]: !prev.enabledTypes[type],
      },
    }));
  };

  const handleGlobalMode = (mode: RedactionMode) => {
    setOptions((prev) => ({ ...prev, globalMode: mode }));
  };

  const handleCategoryOverride = (
    type: EntityType,
    override: CategoryModeOverride
  ) => {
    setOptions((prev) => ({
      ...prev,
      categoryOverrides: {
        ...prev.categoryOverrides,
        [type]: override,
      },
    }));
  };

  const handleRunSelfTests = () => {
    const res = runSelfTests();
    setSelfTestResults(res);
    setShowSelfTests(true);
  };

  const sizePct = Math.min(100, (inputBytes / MAX_BYTES) * 100);

  return (
    <section
      id="app"
      aria-label="Veil Live PII Redaction Studio"
      className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 sm:py-16"
    >
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-[#22D3EE]">
            Full Browser Studio
          </span>
          <h2 className="font-display mt-1 text-3xl font-bold text-[#F8FAFC] sm:text-4xl">
            Redact sensitive text right now
          </h2>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Free for unlimited local use — no account, no paywall, no trial
            limits.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-3.5 py-1.5 font-mono text-xs text-[#10B981] sm:self-auto">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>100% Local / Offline-Safe</span>
        </div>
      </div>

      {/* Main Working Tool Panel */}
      <div className="glass-surface-elevated overflow-hidden border border-white/10">
        {/* Tool Top Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#0B0D12]/80 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#22D3EE]/35 bg-[#22D3EE]/12 px-3.5 py-1.5 text-xs font-medium text-[#22D3EE] transition-colors hover:bg-[#22D3EE]/20"
            >
              <Sparkles size={13} aria-hidden="true" />
              <span>Load Sample Noisy Data</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-[#F8FAFC] transition-colors hover:border-white/25 hover:bg-white/[0.08]"
            >
              <Upload size={13} aria-hidden="true" />
              <span>Upload File</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.csv,.log,.json,text/plain,text/csv,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) loadFile(f);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={handleClear}
              disabled={!inputText}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-[#94A3B8] transition-colors hover:text-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 size={13} aria-hidden="true" />
              <span>Clear All</span>
            </button>
          </div>

          {/* Live Size / Char Counter */}
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-[#94A3B8]">
            {uploadedFileName && (
              <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-[#F8FAFC]">
                {uploadedFileName}
              </span>
            )}
            <span>
              {inputText.length.toLocaleString()} chars ·{' '}
              {result.audit.lineCount.toLocaleString()} lines
            </span>
            <span
              className={
                sizePct > 85 ? 'text-[#FBBF24]' : 'text-[#F8FAFC]'
              }
            >
              {formatBytes(inputBytes)} / 5.00 MB
            </span>
          </div>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 border-b border-[#F472B6]/30 bg-[#F472B6]/10 px-4 py-2.5 text-xs text-[#F8FAFC] sm:px-6"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle
                size={15}
                className="shrink-0 text-[#F472B6]"
                aria-hidden="true"
              />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Dismiss error"
              className="rounded p-1 text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Drag-and-Drop + Source Monospace Input */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const droppedFile = e.dataTransfer.files?.[0];
            if (droppedFile) loadFile(droppedFile);
          }}
          className={`relative border-b border-white/8 p-4 transition-colors sm:p-6 ${
            isDragging ? 'bg-[#22D3EE]/10' : 'bg-[#050507]/45'
          }`}
        >
          <div className="mb-2 flex items-center justify-between text-xs text-[#94A3B8]">
            <label htmlFor="veil-source-input" className="font-medium text-[#F8FAFC]">
              Source Input{' '}
              <span className="font-normal text-[#94A3B8]">
                — paste raw text or drop .txt, .csv, .log, .json (up to 5 MB)
              </span>
            </label>
            {isDragging && (
              <span className="font-mono text-[#22D3EE]">
                Drop file to process locally
              </span>
            )}
          </div>

          <textarea
            id="veil-source-input"
            value={inputText}
            onChange={handleTextChange}
            rows={7}
            spellCheck={false}
            placeholder="Paste support logs, KYC exports, CSV rows, or server traces here..."
            className="glass-input veil-scroll w-full resize-y p-3.5 font-mono text-xs leading-6 text-[#F8FAFC] placeholder-[#94A3B8]/55 sm:p-4 sm:text-[13px]"
          />

          {/* Worker Progress Indicator */}
          {isProcessing && (
            <div
              role="status"
              aria-live="polite"
              className="mt-3 flex items-center gap-3 font-mono text-xs text-[#22D3EE]"
            >
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              <span>{progress.stage}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${progress.percent}%`,
                    background:
                      'linear-gradient(90deg, #22D3EE 0%, #8B5CF6 100%)',
                  }}
                />
              </div>
              <span>{progress.percent}%</span>
            </div>
          )}
        </div>

        {/* Toolbar: Mode Segmented Control, Entity Filter Pills, Per-Category Overrides, Copy */}
        <div className="space-y-3 border-b border-white/8 bg-[#0B0D12]/60 px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Segmented Mode Control */}
            <div className="flex flex-wrap items-center gap-3">
              <div
                role="group"
                aria-label="Global redaction mode"
                className="inline-flex rounded-full border border-white/10 bg-[#050507]/80 p-1"
              >
                {(
                  [
                    { id: 'full', label: 'Full Mask' },
                    { id: 'partial', label: 'Partial Mask' },
                    { id: 'pseudonym', label: 'Pseudonymize' },
                  ] as const
                ).map((mode) => {
                  const active = options.globalMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleGlobalMode(mode.id)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                        active
                          ? 'bg-gradient-to-r from-[#22D3EE] to-[#8B5CF6] text-[#050507] font-semibold'
                          : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              {hasAnyFullMode && (
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC]">
                  <input
                    type="checkbox"
                    checked={options.useGenericFullMask}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        useGenericFullMask: e.target.checked,
                      }))
                    }
                    className="h-3.5 w-3.5 accent-[#22D3EE]"
                  />
                  <span className="font-mono text-[11px]">
                    Generic [REDACTED]
                  </span>
                </label>
              )}

              <button
                type="button"
                aria-expanded={showOverrides}
                onClick={() => setShowOverrides((s) => !s)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                  activeOverrideCount > 0 || showOverrides
                    ? 'border-[#8B5CF6]/45 bg-[#8B5CF6]/15 text-[#F8FAFC]'
                    : 'border-white/10 bg-white/[0.03] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                <SlidersHorizontal size={12} aria-hidden="true" />
                <span>
                  Per-category overrides
                  {activeOverrideCount > 0 ? ` (${activeOverrideCount})` : ''}
                </span>
              </button>
            </div>

            {/* Right Toolbar Actions */}
            <div className="flex flex-wrap items-center gap-2">
              {hasAnyPseudonymMode && (
                <button
                  type="button"
                  aria-expanded={showKeyMap}
                  onClick={() => setShowKeyMap((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#A78BFA]/40 bg-[#A78BFA]/12 px-3.5 py-1.5 text-xs font-medium text-[#A78BFA] hover:bg-[#A78BFA]/20"
                >
                  <KeyRound size={13} aria-hidden="true" />
                  <span>Key Map ({result.keyMap.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyOutput}
                disabled={!result.sanitizedText}
                className="btn-primary px-4 py-1.5 text-xs disabled:opacity-40"
              >
                {copiedOutput ? (
                  <>
                    <Check size={13} aria-hidden="true" />
                    <span>Copied Output</span>
                  </>
                ) : (
                  <>
                    <Copy size={13} aria-hidden="true" />
                    <span>Copy Output</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Entity Filter Pills with Live Category Color Badges */}
          <div
            role="group"
            aria-label="Entity detector toggles"
            className="flex flex-wrap items-center gap-2"
          >
            {ENTITY_ORDER.map((type) => {
              const meta = ENTITY_META[type];
              const enabled = options.enabledTypes[type];
              const count = result.audit.countsByType[type];
              const override = options.categoryOverrides[type];

              return (
                <button
                  key={type}
                  type="button"
                  role="checkbox"
                  aria-checked={enabled}
                  aria-label={`Toggle ${meta.label} detection (${count} detected)`}
                  onClick={() => handleToggleEntity(type)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                    enabled
                      ? 'border-white/15 bg-white/[0.06] text-[#F8FAFC]'
                      : 'border-white/6 bg-white/[0.015] text-[#94A3B8]/60'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="flex h-3.5 w-3.5 items-center justify-center rounded border"
                    style={{
                      borderColor: enabled
                        ? meta.color
                        : 'rgba(148,163,184,0.35)',
                      backgroundColor: enabled
                        ? `${meta.color}26`
                        : 'transparent',
                    }}
                  >
                    {enabled && (
                      <Check
                        size={10}
                        style={{ color: meta.color }}
                        strokeWidth={3}
                      />
                    )}
                  </span>
                  <span>{meta.shortLabel}</span>
                  {override !== 'global' && (
                    <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[#22D3EE]">
                      {override}
                    </span>
                  )}
                  <span
                    className="rounded-full px-1.5 py-0.5 font-mono text-[11px] font-semibold"
                    style={{
                      backgroundColor: `${meta.color}22`,
                      color: meta.color,
                    }}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Collapsible Per-Category Mode Override Controls */}
          {showOverrides && (
            <div className="rounded-xl border border-white/10 bg-[#050507]/75 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#94A3B8]">
                  Per-category redaction mode overrides
                </span>
                {activeOverrideCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setOptions((prev) => ({
                        ...prev,
                        categoryOverrides: { ...DEFAULT_OPTIONS.categoryOverrides },
                      }))
                    }
                    className="font-mono text-[11px] text-[#22D3EE] hover:underline"
                  >
                    Reset all to global
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {ENTITY_ORDER.map((type) => {
                  const meta = ENTITY_META[type];
                  return (
                    <label
                      key={type}
                      className="flex flex-col gap-1 rounded-lg border border-white/8 bg-white/[0.02] p-2 text-xs"
                    >
                      <span
                        className="font-mono text-[11px] font-medium"
                        style={{ color: meta.color }}
                      >
                        {meta.shortLabel}
                      </span>
                      <select
                        aria-label={`${meta.label} redaction mode override`}
                        value={options.categoryOverrides[type]}
                        onChange={(e) =>
                          handleCategoryOverride(
                            type,
                            e.target.value as CategoryModeOverride
                          )
                        }
                        className="rounded border border-white/10 bg-[#0B0D12] px-2 py-1 font-mono text-[11px] text-[#F8FAFC]"
                      >
                        <option value="global">Global ({options.globalMode})</option>
                        <option value="full">Full Mask</option>
                        <option value="partial">Partial Mask</option>
                        <option value="pseudonym">Pseudonymize</option>
                      </select>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Pseudonym Key Map Drawer (with Raw PII Warning & JSON/CSV Export) */}
        {showKeyMap && hasAnyPseudonymMode && (
          <div className="border-b border-[#A78BFA]/25 bg-[#0B0D12]/90 p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#FBBF24]/35 bg-[#FBBF24]/10 p-3.5 text-xs">
              <div className="flex items-start gap-2.5 text-[#F8FAFC]">
                <AlertTriangle
                  size={16}
                  className="mt-0.5 shrink-0 text-[#FBBF24]"
                  aria-hidden="true"
                />
                <div>
                  <div className="font-semibold text-[#FBBF24]">
                    Key Map contains raw, unredacted PII
                  </div>
                  <p className="mt-0.5 text-[#94A3B8]">
                    Held strictly in tab memory and discarded on refresh. Export
                    only to encrypted local storage if you need to reverse
                    pseudonyms later.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={result.keyMap.length === 0}
                  onClick={() =>
                    downloadBlob(
                      buildKeyMapJSON(result.keyMap),
                      'veil_key_map_SENSITIVE.json',
                      'application/json;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 font-mono text-[11px] text-[#F8FAFC] hover:border-[#22D3EE]/50 disabled:opacity-40"
                >
                  <FileJson size={12} aria-hidden="true" />
                  <span>Export Key Map JSON</span>
                </button>
                <button
                  type="button"
                  disabled={result.keyMap.length === 0}
                  onClick={() =>
                    downloadBlob(
                      buildKeyMapCSV(result.keyMap),
                      'veil_key_map_SENSITIVE.csv',
                      'text/csv;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 font-mono text-[11px] text-[#F8FAFC] hover:border-[#22D3EE]/50 disabled:opacity-40"
                >
                  <FileSpreadsheet size={12} aria-hidden="true" />
                  <span>Export Key Map CSV</span>
                </button>
              </div>
            </div>

            {result.keyMap.length === 0 ? (
              <p className="font-mono text-xs text-[#94A3B8]">
                No pseudonymized entities in the current input yet.
              </p>
            ) : (
              <div className="veil-scroll max-h-56 overflow-auto rounded-xl border border-white/10 bg-[#050507]/80">
                <table className="w-full text-left font-mono text-xs">
                  <thead className="sticky top-0 border-b border-white/10 bg-[#0B0D12] text-[11px] uppercase text-[#94A3B8]">
                    <tr>
                      <th className="px-3 py-2">Token</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">Normalized Key</th>
                      <th className="px-3 py-2">Raw Variants Seen</th>
                      <th className="px-3 py-2 text-right">Hits</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {result.keyMap.map((entry) => {
                      const meta = ENTITY_META[entry.type];
                      return (
                        <tr key={entry.token} className="hover:bg-white/[0.02]">
                          <td className="px-3 py-2 font-semibold text-[#22D3EE]">
                            {entry.token}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className="rounded px-1.5 py-0.5 text-[11px]"
                              style={{
                                backgroundColor: `${meta.color}22`,
                                color: meta.color,
                              }}
                            >
                              {meta.shortLabel}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-[#F8FAFC]">
                            {entry.normalized}
                          </td>
                          <td className="px-3 py-2 text-[#94A3B8]">
                            {entry.originalSamples.join(', ')}
                          </td>
                          <td className="px-3 py-2 text-right text-[#F8FAFC]">
                            {entry.occurrences}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Diff Header + Windowing Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 bg-[#0B0D12]/40 px-4 py-2.5 text-xs sm:px-6">
          <div className="flex items-center gap-3">
            <span className="font-display font-semibold text-[#F8FAFC]">
              Side-by-side Audit Diff
            </span>
            <span className="hidden font-mono text-[11px] text-[#94A3B8] sm:inline">
              Hover highlighted tokens to inspect checksum validation
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {previewWindow.isWindowed && (
              <div className="flex items-center gap-2 font-mono text-[11px] text-[#94A3B8]">
                <span>
                  Lines {previewWindow.startLine.toLocaleString()}–
                  {previewWindow.endLine.toLocaleString()} of{' '}
                  {previewWindow.totalLines.toLocaleString()}
                </span>
                <button
                  type="button"
                  disabled={previewPage === 0}
                  onClick={() => setPreviewPage((p) => Math.max(0, p - 1))}
                  className="rounded border border-white/10 p-1 text-[#F8FAFC] disabled:opacity-35"
                  aria-label="Previous diff chunk"
                >
                  <ChevronLeft size={12} />
                </button>
                <button
                  type="button"
                  disabled={previewPage >= previewWindow.totalPages - 1}
                  onClick={() =>
                    setPreviewPage((p) =>
                      Math.min(previewWindow.totalPages - 1, p + 1)
                    )
                  }
                  className="rounded border border-white/10 p-1 text-[#F8FAFC] disabled:opacity-35"
                  aria-label="Next diff chunk"
                >
                  <ChevronRight size={12} />
                </button>
              </div>
            )}

            <button
              type="button"
              aria-pressed={syncScroll}
              onClick={() => setSyncScroll((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                syncScroll
                  ? 'border-[#22D3EE]/35 bg-[#22D3EE]/12 text-[#22D3EE]'
                  : 'border-white/10 bg-white/[0.03] text-[#94A3B8]'
              }`}
            >
              {syncScroll ? (
                <Link2 size={12} aria-hidden="true" />
              ) : (
                <Link2Off size={12} aria-hidden="true" />
              )}
              <span>Sync scroll</span>
            </button>
          </div>
        </div>

        {/* Empty State or Synchronized Side-by-Side Diff Panes */}
        {!debouncedText ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-[#22D3EE]">
              <FileCode2 size={28} aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
              Ready for local inspection
            </h3>
            <p className="max-w-md text-sm text-[#94A3B8]">
              Paste logs above, drag and drop a .txt / .csv / .log / .json file,
              or load our realistic sample containing planted false positives.
            </p>
            <button
              type="button"
              onClick={handleLoadSample}
              className="btn-primary mt-1 px-4 py-2 text-xs"
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>Load Sample Noisy Data</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 divide-y divide-white/8 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {/* Left Pane: Original with Color-Coded Inline Highlights */}
            <div className="flex flex-col">
              <div className="flex items-center justify-between border-b border-white/8 bg-[#0B0D12]/50 px-4 py-2 font-mono text-[11px] text-[#94A3B8]">
                <span>ORIGINAL (DETECTED ENTITIES HIGHLIGHTED)</span>
                <span>{result.audit.totalEntities} matches</span>
              </div>
              <div
                ref={leftPaneRef}
                tabIndex={0}
                aria-label="Original text with highlighted PII entities"
                onScroll={() => handlePaneScroll('left')}
                className="veil-scroll h-80 overflow-auto bg-[#050507]/70 p-4 font-mono text-xs leading-6 whitespace-pre-wrap break-words text-[#F8FAFC] sm:h-96 sm:text-[13px]"
              >
                {originalSegments.map((seg) => {
                  if (!seg.entity) {
                    return <React.Fragment key={seg.key}>{seg.text}</React.Fragment>;
                  }
                  const meta = ENTITY_META[seg.entity.type];
                  const tooltip = `${meta.label} • ${seg.entity.validationStatus}`;
                  return (
                    <mark
                      key={seg.key}
                      tabIndex={0}
                      title={tooltip}
                      aria-label={`${seg.text} — ${tooltip}`}
                      className="group relative inline-block rounded px-1 py-0 text-[#F8FAFC]"
                      style={{
                        backgroundColor: `${meta.color}26`,
                        borderBottom: `1px solid ${meta.color}66`,
                      }}
                    >
                      {seg.text}
                      <span
                        role="tooltip"
                        className="pointer-events-none invisible absolute bottom-full left-1/2 z-30 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-[#12151E] px-2.5 py-1 font-mono text-[11px] text-[#F8FAFC] opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus:visible group-focus:opacity-100"
                      >
                        <span
                          className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: meta.color }}
                        />
                        {tooltip}
                      </span>
                    </mark>
                  );
                })}
              </div>
            </div>

            {/* Right Pane: Sanitized Output */}
            <div className="flex flex-col">
              <div className="flex items-center justify-between border-b border-white/8 bg-[#0B0D12]/50 px-4 py-2 font-mono text-[11px] text-[#94A3B8]">
                <span>SANITIZED OUTPUT (SAFE TO SHARE)</span>
                <span className="text-[#10B981]">0 bytes uploaded</span>
              </div>
              <div
                ref={rightPaneRef}
                tabIndex={0}
                aria-label="Sanitized output preview"
                onScroll={() => handlePaneScroll('right')}
                className="veil-scroll h-80 overflow-auto bg-[#050507]/55 p-4 font-mono text-xs leading-6 whitespace-pre-wrap break-words text-[#F8FAFC] sm:h-96 sm:text-[13px]"
              >
                {sanitizedSegments.map((seg) => {
                  if (!seg.entity) {
                    return <React.Fragment key={seg.key}>{seg.text}</React.Fragment>;
                  }
                  const meta = ENTITY_META[seg.entity.type];
                  return (
                    <span
                      key={seg.key}
                      title={`${meta.label} (${seg.entity.modeUsed})`}
                      className="inline-block rounded border px-1 py-0 text-[#22D3EE]"
                      style={{
                        backgroundColor: 'rgba(34, 211, 238, 0.11)',
                        borderColor: 'rgba(34, 211, 238, 0.28)',
                      }}
                    >
                      {seg.text}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Audit Summary & Export Footer */}
        <div
          id="app-audit"
          className="border-t border-white/8 bg-[#0B0D12]/80 p-4 sm:p-6"
        >
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            {/* Audit Metrics */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <div>
                  <span className="font-mono text-[11px] uppercase text-[#94A3B8]">
                    Total Redacted
                  </span>
                  <div className="font-display text-2xl font-bold text-[#F8FAFC]">
                    {result.audit.totalEntities}
                  </div>
                </div>
                <div className="h-8 w-px bg-white/10" aria-hidden="true" />
                <div>
                  <span className="font-mono text-[11px] uppercase text-[#94A3B8]">
                    False Positives Rejected
                  </span>
                  <div className="font-display text-2xl font-bold text-[#10B981]">
                    {result.audit.totalRejected}
                  </div>
                </div>
                <div className="h-8 w-px bg-white/10" aria-hidden="true" />
                <div>
                  <span className="font-mono text-[11px] uppercase text-[#94A3B8]">
                    Processing Time
                  </span>
                  <div className="font-display text-2xl font-bold text-[#22D3EE]">
                    {result.audit.processingMs.toFixed(2)}{' '}
                    <span className="text-sm font-normal text-[#94A3B8]">
                      ms
                    </span>
                  </div>
                </div>
              </div>

              {/* False-positive explicit validator reasons */}
              {result.audit.totalRejected > 0 && (
                <div className="flex flex-wrap gap-2 font-mono text-[11px] text-[#94A3B8]">
                  {result.audit.rejected.card > 0 && (
                    <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5">
                      {result.audit.rejected.card} invalid card
                      {result.audit.rejected.card > 1 ? 's' : ''} ignored via Luhn
                    </span>
                  )}
                  {result.audit.rejected.aadhaar > 0 && (
                    <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5">
                      {result.audit.rejected.aadhaar} Aadhaar lookalike
                      {result.audit.rejected.aadhaar > 1 ? 's' : ''} ignored via
                      prefix/Verhoeff
                    </span>
                  )}
                  {result.audit.rejected.ip > 0 && (
                    <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5">
                      {result.audit.rejected.ip} invalid IP
                      {result.audit.rejected.ip > 1 ? 's' : ''} ignored (&gt;255
                      octet)
                    </span>
                  )}
                  {result.audit.rejected.pan > 0 && (
                    <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5">
                      {result.audit.rejected.pan} PAN candidate
                      {result.audit.rejected.pan > 1 ? 's' : ''} ignored (4th
                      char rule)
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Export Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!result.sanitizedText}
                onClick={() => handleExportSanitized(sourceFormat)}
                className="btn-primary px-4 py-2 text-xs disabled:opacity-40"
              >
                <Download size={14} aria-hidden="true" />
                <span>Download .{sourceFormat}</span>
              </button>

              {sourceFormat !== 'csv' && (
                <button
                  type="button"
                  disabled={!result.sanitizedText}
                  onClick={() => handleExportSanitized('csv')}
                  className="btn-secondary px-3.5 py-2 text-xs disabled:opacity-40"
                >
                  <FileSpreadsheet size={14} aria-hidden="true" />
                  <span>Export .csv</span>
                </button>
              )}

              {sourceFormat !== 'txt' && (
                <button
                  type="button"
                  disabled={!result.sanitizedText}
                  onClick={() => handleExportSanitized('txt')}
                  className="btn-secondary px-3.5 py-2 text-xs disabled:opacity-40"
                >
                  <Download size={14} aria-hidden="true" />
                  <span>Export .txt</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportAuditLog}
                className="btn-secondary px-3.5 py-2 text-xs"
                title="Contains counts, rejections, and timestamps only — never raw PII"
              >
                <FileJson size={14} aria-hidden="true" />
                <span>Audit Log (.json)</span>
              </button>
            </div>
          </div>

          {/* Built-in Verification Self-Test Runner */}
          <div
            id="app-self-test"
            className="mt-5 border-t border-white/8 pt-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleRunSelfTests}
                className="inline-flex items-center gap-2 font-mono text-xs text-[#94A3B8] hover:text-[#22D3EE]"
              >
                <FlaskConical size={14} aria-hidden="true" />
                <span>Run Built-in Validator Self-Tests</span>
                <ChevronDown
                  size={14}
                  className={`transition-transform ${
                    showSelfTests ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {selfTestResults && (
                <span className="font-mono text-xs text-[#10B981]">
                  {selfTestResults.filter((t) => t.passed).length}/
                  {selfTestResults.length} assertions passed
                </span>
              )}
            </div>

            {showSelfTests && selfTestResults && (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {selfTestResults.map((t) => (
                  <div
                    key={t.name}
                    className={`rounded-lg border px-3 py-2 font-mono text-[11px] ${
                      t.passed
                        ? 'border-[#10B981]/25 bg-[#10B981]/8 text-[#F8FAFC]'
                        : 'border-[#F472B6]/40 bg-[#F472B6]/10 text-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2
                        size={13}
                        className={
                          t.passed ? 'text-[#10B981]' : 'text-[#F472B6]'
                        }
                        aria-hidden="true"
                      />
                      <span>{t.name}</span>
                    </div>
                    <div className="mt-0.5 text-[#94A3B8]">{t.details}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
