import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  RefreshCw,
  Search,
  Printer,
  AlertCircle,
  CheckCircle2,
  XCircle,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  BookOpen,
} from 'lucide-react';

interface ActiveExam {
  examid: number;
  examtitle: string;
  semesterid: number;
  internship: number;
}

interface StudentDetails {
  examtitle?: string;
  college_name?: string;
  PRN?: string;
  studentname?: string;
  programme?: string;
}

interface CourseDetail {
  paper_identifier?: string;
  course_code?: string;
  course_name?: string;
  college_course_type?: string;
  theory_pract?: string;
  theory_credit?: string | number | null;
  practical_credit?: string | number | null;
  total_credit?: string | number | null;
  acquired_credit?: string | number | null;
  credit_point?: string | number | null;
  GP?: string | number | null;
  grade?: string;
  result?: string;
  theory_result?: string;
  practical_result?: string;
  student_status?: string;
  theory_int_mark?: string | number | null;
  theory_internal_max?: string | number | null;
  theory_ext_tot_marks?: string | number | null;
  theory_external_max?: string | number | null;
  pract_int_mark?: string | number | null;
  practical_internal_max?: string | number | null;
  pract_ext_total_marks?: string | number | null;
  practical_external_max?: string | number | null;
  normalised_TI?: string | number | null;
  normalised_TI_MAX?: string | number | null;
  normalised_TE?: string | number | null;
  normalised_TE_MAX?: string | number | null;
  normalised_T_Max?: string | number | null;
  T_Total?: string | number | null;
  T_Total_percent?: string | number | null;
  normalised_PI?: string | number | null;
  normalised_PI_MAX?: string | number | null;
  normalised_PE?: string | number | null;
  normalised_PE_MAX?: string | number | null;
  normalised_P_Max?: string | number | null;
  P_Total?: string | number | null;
  P_Total_percent?: string | number | null;
  Total_Mark?: string | number | null;
  Total_Mark_Max?: string | number | null;
}

interface MguResultPayload {
  gradeDetails?: {
    concatenated_result?: string;
  };
  studentDetails?: StudentDetails;
  courseDetails?: CourseDetail[];
}

interface ResultViewerProps {
  initialExamId?: string;
  initialPrn?: string;
  onExit: () => void;
}

const toNumber = (value: unknown): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.trim();
    if (!cleaned) return 0;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const formatMark = (val: unknown): string => {
  if (val === null || typeof val === 'undefined' || val === '') return '—';
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val);
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.00$/, '');
};

const cleanCourseName = (courseName?: string, courseCode?: string): string => {
  if (!courseName) return 'Untitled Course';
  if (!courseCode) return courseName.trim();
  const escaped = courseCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return courseName.replace(new RegExp(`^${escaped}\\s*[-:]\\s*`, 'i'), '').trim();
};

const formatPaperIdentifier = (identifier?: string): string => {
  if (!identifier) return '';
  return identifier.replace(/_/g, ' ').trim();
};

const formatCourseType = (code?: string): string => {
  if (code === 'B') return 'Theory + Practical';
  if (code === 'P') return 'Practical';
  if (code === 'T') return 'Theory';
  return code || '—';
};

export default function ResultViewer({ initialExamId, initialPrn, onExit }: ResultViewerProps) {
  const [exams, setExams] = useState<ActiveExam[]>([]);
  const [examsLoading, setExamsLoading] = useState(true);
  const [examsError, setExamsError] = useState<string | null>(null);
  const [examFilter, setExamFilter] = useState('');

  const [selectedExamId, setSelectedExamId] = useState<string>(initialExamId || '');
  const [prn, setPrn] = useState<string>(initialPrn ? initialPrn.toUpperCase() : '');

  const [captchaId, setCaptchaId] = useState<string>('');
  const [captchaImg, setCaptchaImg] = useState<string>('');
  const [captchaInput, setCaptchaInput] = useState<string>('');
  const [captchaLoading, setCaptchaLoading] = useState<boolean>(false);
  const [captchaError, setCaptchaError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [resultData, setResultData] = useState<MguResultPayload | null>(null);
  const [showNormalized, setShowNormalized] = useState<boolean>(false);

  const prnInputRef = useRef<HTMLInputElement>(null);
  const captchaInputRef = useRef<HTMLInputElement>(null);

  const loadExams = useCallback(async () => {
    setExamsLoading(true);
    setExamsError(null);
    try {
      const res = await fetch('/api/mgu/exams', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to load active examinations.');
      }
      const list: ActiveExam[] = Array.isArray(json.activeexam) ? json.activeexam : [];
      setExams(list);

      setSelectedExamId((prev) => {
        if (prev) return prev;
        if (initialExamId) return initialExamId;
        return list.length > 0 ? String(list[0].examid) : '';
      });
    } catch (err: any) {
      setExamsError(err?.message || 'Unable to load active examinations.');
    } finally {
      setExamsLoading(false);
    }
  }, [initialExamId]);

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    setCaptchaError(null);
    try {
      const res = await fetch('/api/mgu/captcha', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json?.success || !json?.cap_img || !json?.captcha_id) {
        throw new Error(json?.error || 'Could not load CAPTCHA image.');
      }
      setCaptchaId(String(json.captcha_id));
      setCaptchaImg(String(json.cap_img));
      setCaptchaInput('');
    } catch (err: any) {
      setCaptchaError(err?.message || 'Failed to load CAPTCHA.');
      setCaptchaId('');
      setCaptchaImg('');
    } finally {
      setCaptchaLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExams();
    loadCaptcha();
  }, [loadExams, loadCaptcha]);

  const filteredExams = useMemo(() => {
    const query = examFilter.trim().toLowerCase();
    if (!query) return exams;
    return exams.filter(
      (exam) =>
        exam.examtitle.toLowerCase().includes(query) ||
        String(exam.examid).includes(query) ||
        `semester ${exam.semesterid}`.includes(query)
    );
  }, [exams, examFilter]);

  const hasCustomExamId = useMemo(() => {
    if (!selectedExamId) return false;
    return !exams.some((exam) => String(exam.examid) === selectedExamId);
  }, [exams, selectedExamId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanExamId = selectedExamId.trim();
    const cleanPrn = prn.trim().toUpperCase();
    const cleanCaptcha = captchaInput.trim();

    if (!cleanExamId) {
      setFormError('Select an examination before checking results.');
      return;
    }
    if (!cleanPrn || cleanPrn.length < 4) {
      setFormError('Enter a valid PRN (for example, MG25101A5828).');
      prnInputRef.current?.focus();
      return;
    }
    if (!captchaId) {
      setFormError('CAPTCHA has not loaded yet. Refresh the CAPTCHA and try again.');
      return;
    }
    if (!cleanCaptcha) {
      setFormError('Enter the CAPTCHA code shown in the image.');
      captchaInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const params = new URLSearchParams({
        examid: cleanExamId,
        prn: cleanPrn,
        captcha_in: cleanCaptcha,
        captcha_id: captchaId,
      });

      const res = await fetch(`/api/mgu/result?${params.toString()}`, {
        cache: 'no-store',
      });
      const json = await res.json();

      if (!res.ok || !json?.success) {
        setFormError(json?.error || 'Could not retrieve the result. Please check your details.');
        if (json?.code === 'INVALID_CAPTCHA' || res.status === 422 || res.status === 404) {
          await loadCaptcha();
          if (json?.code === 'INVALID_CAPTCHA' || res.status === 422) {
            setTimeout(() => captchaInputRef.current?.focus(), 60);
          }
        }
        return;
      }

      setResultData(json.data as MguResultPayload);
      setShowNormalized(false);
      await loadCaptcha();
    } catch {
      setFormError('Network error while connecting to the result server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setResultData(null);
    setFormError(null);
    setPrn('');
    setCaptchaInput('');
    setShowNormalized(false);
    loadCaptcha();
    setTimeout(() => prnInputRef.current?.focus(), 50);
  };

  const summary = useMemo(() => {
    const courses = Array.isArray(resultData?.courseDetails) ? resultData.courseDetails : [];
    if (courses.length === 0) {
      return null;
    }

    let totalCredits = 0;
    let acquiredCredits = 0;
    let totalCreditPoints = 0;
    let totalObtained = 0;
    let totalMax = 0;
    let passedCount = 0;
    let failedCount = 0;

    for (const c of courses) {
      totalCredits += toNumber(c.total_credit);
      acquiredCredits += toNumber(c.acquired_credit);
      totalCreditPoints += toNumber(c.credit_point);
      totalObtained += toNumber(c.Total_Mark);
      totalMax += toNumber(c.Total_Mark_Max);

      const status = (c.result || '').trim().toLowerCase();
      if (status === 'pass') {
        passedCount += 1;
      } else if (status) {
        failedCount += 1;
      }
    }

    const allPassed = passedCount === courses.length && failedCount === 0;
    const sgpa = allPassed && totalCredits > 0 ? (totalCreditPoints / totalCredits).toFixed(2) : null;
    const percentage = totalMax > 0 ? ((totalObtained / totalMax) * 100).toFixed(2) : null;

    return {
      courseCount: courses.length,
      passedCount,
      failedCount,
      allPassed,
      totalCredits,
      acquiredCredits,
      totalCreditPoints,
      totalObtained,
      totalMax,
      sgpa,
      percentage,
    };
  }, [resultData]);

  const gradeScaleItems = useMemo(() => {
    const raw = resultData?.gradeDetails?.concatenated_result;
    if (!raw) return [];
    return raw
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);
  }, [resultData]);

  const courses = Array.isArray(resultData?.courseDetails) ? resultData.courseDetails : [];
  const student = resultData?.studentDetails;

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 print:max-w-none print:px-0 print:py-0">
      {/* Top Utility Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-8 border-b border-white/10 no-print">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-mono uppercase tracking-wider text-white/70 hover:text-white border border-white/10 hover:border-white/25 bg-[#0c0d0e] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <div className="h-4 w-px bg-white/10 hidden sm:block" />
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-display font-semibold text-white tracking-tight truncate">
              MGU UGP Result Viewer
            </h1>
            <p className="text-xs text-white/45 truncate">
              Mahatma Gandhi University — Public Examination Results
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-mono text-white/40 px-2.5 py-1.5 border border-white/10 bg-[#0c0d0e]">
            <span>Shortcut:</span>
            <kbd className="text-white/75">Ctrl+Shift+M</kbd>
          </span>
          {resultData && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-mono font-semibold uppercase tracking-wider bg-white text-black hover:bg-white/90 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          )}
        </div>
      </div>

      {/* Lookup Form Container */}
      <div className="bg-[#0b0c0d] border border-white/10 p-5 sm:p-7 mb-8 no-print">
        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          {/* Row 1: Examination Selection */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="mgu-exam-select"
                className="block text-xs font-mono uppercase tracking-wider text-white/65"
              >
                Examination
              </label>
              <div className="flex items-center gap-3">
                {exams.length > 6 && (
                  <input
                    type="text"
                    value={examFilter}
                    onChange={(e) => setExamFilter(e.target.value)}
                    placeholder="Filter exams..."
                    aria-label="Filter examinations"
                    className="w-44 sm:w-56 px-2.5 py-1 text-xs bg-[#050505] border border-white/10 text-white placeholder:text-white/30 focus:outline-none focus:border-white/40"
                  />
                )}
                <button
                  type="button"
                  onClick={loadExams}
                  disabled={examsLoading}
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono text-white/50 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                >
                  <RefreshCw className={`w-3 h-3 ${examsLoading ? 'animate-spin' : ''}`} />
                  <span>Reload</span>
                </button>
              </div>
            </div>

            {examsLoading && exams.length === 0 ? (
              <div className="h-11 w-full bg-white/[0.04] border border-white/10 animate-pulse" />
            ) : examsError ? (
              <div className="flex items-center justify-between gap-3 px-4 py-3 border border-red-500/30 bg-red-500/10 text-xs text-red-200">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{examsError}</span>
                </div>
                <button
                  type="button"
                  onClick={loadExams}
                  className="px-2.5 py-1 border border-red-400/40 text-red-100 hover:bg-red-500/20 font-mono uppercase text-[11px] cursor-pointer shrink-0"
                >
                  Retry
                </button>
              </div>
            ) : (
              <select
                id="mgu-exam-select"
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="w-full h-11 px-3.5 bg-[#050505] border border-white/15 text-sm text-white focus:outline-none focus:border-white/45 transition-colors"
              >
                {filteredExams.length === 0 && !hasCustomExamId && (
                  <option value="">No matching examinations</option>
                )}
                {hasCustomExamId && (
                  <option value={selectedExamId}>
                    Examination ID #{selectedExamId}
                  </option>
                )}
                {filteredExams.map((exam) => (
                  <option key={exam.examid} value={String(exam.examid)} className="bg-[#0b0c0d] text-white">
                    {exam.semesterid ? `[Sem ${exam.semesterid}] ` : ''}
                    {exam.examtitle}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Row 2: PRN + CAPTCHA + Submit */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4 space-y-2">
              <label
                htmlFor="mgu-prn-input"
                className="block text-xs font-mono uppercase tracking-wider text-white/65"
              >
                Permanent Register Number (PRN)
              </label>
              <input
                ref={prnInputRef}
                id="mgu-prn-input"
                type="text"
                value={prn}
                onChange={(e) => setPrn(e.target.value.toUpperCase())}
                placeholder="e.g. MG25101A5828"
                autoComplete="off"
                spellCheck={false}
                maxLength={32}
                className="w-full h-11 px-3.5 bg-[#050505] border border-white/15 font-mono text-sm tracking-wider text-white placeholder:text-white/25 focus:outline-none focus:border-white/45 transition-colors uppercase"
              />
            </div>

            <div className="md:col-span-5 space-y-2">
              <label
                htmlFor="mgu-captcha-input"
                className="block text-xs font-mono uppercase tracking-wider text-white/65"
              >
                Security Verification (CAPTCHA)
              </label>
              <div className="flex items-stretch gap-2">
                <div className="relative flex items-center justify-center w-36 h-11 bg-white border border-white/20 shrink-0 overflow-hidden select-none">
                  {captchaLoading ? (
                    <span className="text-[11px] font-mono text-neutral-500">Loading...</span>
                  ) : captchaImg ? (
                    <img
                      src={captchaImg}
                      alt="MGU verification CAPTCHA"
                      className="w-full h-full object-contain px-1"
                      draggable={false}
                    />
                  ) : (
                    <span className="text-[11px] font-mono text-red-600 px-2 text-center">
                      Unavailable
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={loadCaptcha}
                  disabled={captchaLoading}
                  title="Refresh CAPTCHA"
                  aria-label="Refresh CAPTCHA"
                  className="w-11 h-11 flex items-center justify-center border border-white/15 bg-[#050505] text-white/70 hover:text-white hover:border-white/35 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                >
                  <RefreshCw className={`w-4 h-4 ${captchaLoading ? 'animate-spin' : ''}`} />
                </button>

                <input
                  ref={captchaInputRef}
                  id="mgu-captcha-input"
                  type="text"
                  value={captchaInput}
                  onChange={(e) => setCaptchaInput(e.target.value)}
                  placeholder="Enter code"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={12}
                  className="flex-1 min-w-0 h-11 px-3 bg-[#050505] border border-white/15 font-mono text-sm tracking-widest text-white placeholder:text-white/25 focus:outline-none focus:border-white/45 transition-colors"
                />
              </div>
              {captchaError && (
                <p className="text-xs text-red-400">{captchaError}</p>
              )}
            </div>

            <div className="md:col-span-3 flex items-center gap-2">
              <button
                type="submit"
                disabled={submitting || examsLoading}
                className="flex-1 h-11 px-4 bg-white text-black text-xs font-mono font-bold uppercase tracking-wider hover:bg-white/90 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Fetching...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-3.5 h-3.5" />
                    <span>View Result</span>
                  </>
                )}
              </button>
              {resultData && (
                <button
                  type="button"
                  onClick={handleReset}
                  title="Check another PRN"
                  aria-label="Reset form"
                  className="w-11 h-11 flex items-center justify-center border border-white/15 bg-[#050505] text-white/65 hover:text-white hover:border-white/35 transition-colors cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 px-4 py-3 border border-red-500/30 bg-red-500/10 text-xs sm:text-sm text-red-200"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}
        </form>
      </div>

      {/* Empty State */}
      {!resultData && !submitting && (
        <div className="border border-white/10 bg-[#08090a] px-6 py-12 text-center no-print">
          <BookOpen className="w-6 h-6 text-white/30 mx-auto mb-3" />
          <h2 className="text-sm font-medium text-white/85 mb-1">
            Ready for Result Lookup
          </h2>
          <p className="text-xs text-white/45 max-w-md mx-auto leading-relaxed">
            Choose an active examination above, enter your PRN and CAPTCHA verification code, and the official course-wise statement of marks will appear here.
          </p>
        </div>
      )}

      {/* Loading Skeleton for Result Sheet */}
      {submitting && !resultData && (
        <div className="border border-white/10 bg-[#0b0c0d] p-6 space-y-6 no-print">
          <div className="space-y-2">
            <div className="h-4 w-48 bg-white/10 animate-pulse" />
            <div className="h-6 w-2/3 bg-white/[0.06] animate-pulse" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-white/10 border border-white/10">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="bg-[#0b0c0d] p-4 space-y-2">
                <div className="h-3 w-16 bg-white/10 animate-pulse" />
                <div className="h-6 w-20 bg-white/[0.06] animate-pulse" />
              </div>
            ))}
          </div>
          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="h-10 w-full bg-white/[0.04] animate-pulse" />
            ))}
          </div>
        </div>
      )}

      {/* Populated Result Sheet */}
      {resultData && (
        <article className="bg-[#0b0c0d] border border-white/15 print:bg-white print:text-black print:border-neutral-300">
          {/* University / Exam Banner */}
          <div className="px-5 sm:px-7 py-5 border-b border-white/10 print:border-neutral-300">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-white/45 print:text-neutral-600">
                  Mahatma Gandhi University • Statement of Marks
                </p>
                <h2 className="text-base sm:text-lg font-display font-semibold text-white leading-snug print:text-black">
                  {student?.examtitle || 'MGU-UGP Examination Result'}
                </h2>
              </div>

              {summary && (
                <div
                  className={`inline-flex items-center gap-2 px-3 py-1.5 border text-xs font-mono font-semibold uppercase tracking-wider shrink-0 self-start ${
                    summary.allPassed
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 print:border-neutral-400 print:bg-transparent print:text-black'
                      : 'border-red-500/35 bg-red-500/10 text-red-300 print:border-neutral-400 print:bg-transparent print:text-black'
                  }`}
                >
                  {summary.allPassed ? (
                    <CheckCircle2 className="w-3.5 h-3.5 print:hidden" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 print:hidden" />
                  )}
                  <span>{summary.allPassed ? 'Passed' : 'Not Passed'}</span>
                </div>
              )}
            </div>
          </div>

          {/* Student Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-b border-white/10 divide-y sm:divide-y-0 sm:divide-x divide-white/10 print:border-neutral-300 print:divide-neutral-300">
            <div className="px-5 sm:px-6 py-4">
              <span className="block text-[10px] font-mono uppercase tracking-wider text-white/40 mb-1 print:text-neutral-500">
                Candidate Name
              </span>
              <span className="text-sm font-semibold text-white print:text-black">
                {student?.studentname || '—'}
              </span>
            </div>
            <div className="px-5 sm:px-6 py-4">
              <span className="block text-[10px] font-mono uppercase tracking-wider text-white/40 mb-1 print:text-neutral-500">
                PRN
              </span>
              <span className="text-sm font-mono font-semibold text-white tabular-nums print:text-black">
                {student?.PRN || prn}
              </span>
            </div>
            <div className="px-5 sm:px-6 py-4">
              <span className="block text-[10px] font-mono uppercase tracking-wider text-white/40 mb-1 print:text-neutral-500">
                Programme
              </span>
              <span className="text-sm text-white/90 print:text-black">
                {student?.programme || '—'}
              </span>
            </div>
            <div className="px-5 sm:px-6 py-4">
              <span className="block text-[10px] font-mono uppercase tracking-wider text-white/40 mb-1 print:text-neutral-500">
                College
              </span>
              <span className="text-sm text-white/85 leading-snug block print:text-black">
                {student?.college_name || '—'}
              </span>
            </div>
          </div>

          {/* Semester Summary Metrics */}
          {summary && (
            <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-white/10 divide-y lg:divide-y-0 divide-x divide-white/10 bg-[#08090a] print:bg-neutral-50 print:border-neutral-300 print:divide-neutral-300">
              <div className="px-5 sm:px-6 py-4">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-white/45 mb-1 print:text-neutral-500">
                  SGPA
                </span>
                <div className="text-xl font-mono font-semibold text-white tabular-nums print:text-black">
                  {summary.sgpa ?? '—'}
                </div>
                <span className="text-[11px] text-white/40 font-mono tabular-nums print:text-neutral-600">
                  CP: {formatMark(summary.totalCreditPoints)} / Cr: {formatMark(summary.totalCredits)}
                </span>
              </div>

              <div className="px-5 sm:px-6 py-4">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-white/45 mb-1 print:text-neutral-500">
                  Total Marks
                </span>
                <div className="text-xl font-mono font-semibold text-white tabular-nums print:text-black">
                  {formatMark(summary.totalObtained)}
                  <span className="text-sm font-normal text-white/45 print:text-neutral-500">
                    {' '}/ {formatMark(summary.totalMax)}
                  </span>
                </div>
                <span className="text-[11px] text-white/40 font-mono tabular-nums print:text-neutral-600">
                  {summary.percentage ? `${summary.percentage}%` : '—'}
                </span>
              </div>

              <div className="px-5 sm:px-6 py-4">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-white/45 mb-1 print:text-neutral-500">
                  Credits Earned
                </span>
                <div className="text-xl font-mono font-semibold text-white tabular-nums print:text-black">
                  {formatMark(summary.acquiredCredits)}
                  <span className="text-sm font-normal text-white/45 print:text-neutral-500">
                    {' '}/ {formatMark(summary.totalCredits)}
                  </span>
                </div>
                <span className="text-[11px] text-white/40 font-mono tabular-nums print:text-neutral-600">
                  {summary.passedCount} of {summary.courseCount} courses passed
                </span>
              </div>

              <div className="px-5 sm:px-6 py-4">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-white/45 mb-1 print:text-neutral-500">
                  Course Breakdown
                </span>
                <div className="text-xl font-mono font-semibold text-white tabular-nums print:text-black">
                  {summary.courseCount} Papers
                </div>
                <button
                  type="button"
                  onClick={() => setShowNormalized((prev) => !prev)}
                  className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-mono text-white/55 hover:text-white transition-colors cursor-pointer no-print"
                >
                  <span>{showNormalized ? 'Hide normalized' : 'Show normalized'}</span>
                  {showNormalized ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Course-wise Marks Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-[#08090a] text-[10px] font-mono uppercase tracking-wider text-white/50 print:bg-neutral-100 print:text-neutral-700 print:border-neutral-300">
                  <th className="py-3 pl-5 sm:pl-6 pr-3 font-medium">Course</th>
                  <th className="py-3 px-3 font-medium whitespace-nowrap">Theory (Int / Ext)</th>
                  <th className="py-3 px-3 font-medium whitespace-nowrap">Practical (Int / Ext)</th>
                  <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Total</th>
                  <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Credits</th>
                  <th className="py-3 px-3 font-medium text-right whitespace-nowrap">GP</th>
                  <th className="py-3 px-3 font-medium text-center whitespace-nowrap">Grade</th>
                  <th className="py-3 pl-3 pr-5 sm:pr-6 font-medium text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07] text-xs sm:text-[13px] print:divide-neutral-200">
                {courses.map((course, idx) => {
                  const hasPractical =
                    course.theory_pract === 'B' ||
                    course.theory_pract === 'P' ||
                    toNumber(course.practical_internal_max) > 0 ||
                    toNumber(course.practical_external_max) > 0;
                  const isPass = (course.result || '').trim().toLowerCase() === 'pass';
                  const rowKey = `${course.course_code || 'course'}-${idx}`;

                  return (
                    <React.Fragment key={rowKey}>
                      <tr className="hover:bg-white/[0.02] transition-colors print:hover:bg-transparent">
                        <td className="py-3.5 pl-5 sm:pl-6 pr-3 align-top min-w-[230px]">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-0.5">
                            <span className="font-mono text-[11px] font-semibold text-white/80 print:text-neutral-700">
                              {course.course_code || '—'}
                            </span>
                            {course.paper_identifier && (
                              <span className="text-[11px] text-white/40 print:text-neutral-500">
                                · {formatPaperIdentifier(course.paper_identifier)}
                              </span>
                            )}
                            <span className="text-[10px] font-mono text-white/35 print:text-neutral-500">
                              ({formatCourseType(course.theory_pract)})
                            </span>
                          </div>
                          <div className="text-white/95 font-medium leading-snug print:text-black">
                            {cleanCourseName(course.course_name, course.course_code)}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top font-mono tabular-nums whitespace-nowrap text-white/80 print:text-black">
                          <div>
                            {formatMark(course.theory_int_mark)}
                            <span className="text-white/35 print:text-neutral-500">
                              /{formatMark(course.theory_internal_max)}
                            </span>
                            <span className="mx-1.5 text-white/25 print:text-neutral-400">·</span>
                            {formatMark(course.theory_ext_tot_marks)}
                            <span className="text-white/35 print:text-neutral-500">
                              /{formatMark(course.theory_external_max)}
                            </span>
                          </div>
                          {showNormalized && (
                            <div className="text-[11px] text-white/45 mt-1 print:text-neutral-600">
                              Norm: {formatMark(course.T_Total)}/{formatMark(course.normalised_T_Max)}
                              {course.T_Total_percent !== null && typeof course.T_Total_percent !== 'undefined'
                                ? ` (${formatMark(course.T_Total_percent)}%)`
                                : ''}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-3 align-top font-mono tabular-nums whitespace-nowrap text-white/80 print:text-black">
                          {hasPractical ? (
                            <>
                              <div>
                                {formatMark(course.pract_int_mark)}
                                <span className="text-white/35 print:text-neutral-500">
                                  /{formatMark(course.practical_internal_max)}
                                </span>
                                <span className="mx-1.5 text-white/25 print:text-neutral-400">·</span>
                                {formatMark(course.pract_ext_total_marks)}
                                <span className="text-white/35 print:text-neutral-500">
                                  /{formatMark(course.practical_external_max)}
                                </span>
                              </div>
                              {showNormalized && (
                                <div className="text-[11px] text-white/45 mt-1 print:text-neutral-600">
                                  Norm: {formatMark(course.P_Total)}/{formatMark(course.normalised_P_Max)}
                                  {course.P_Total_percent !== null && typeof course.P_Total_percent !== 'undefined'
                                    ? ` (${formatMark(course.P_Total_percent)}%)`
                                    : ''}
                                </div>
                              )}
                            </>
                          ) : (
                            <span className="text-white/30 print:text-neutral-400">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 align-top text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-white print:text-black">
                            {formatMark(course.Total_Mark)}
                          </span>
                          <span className="text-white/40 print:text-neutral-500">
                            /{formatMark(course.Total_Mark_Max)}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 align-top text-right font-mono tabular-nums whitespace-nowrap text-white/80 print:text-black">
                          {formatMark(course.acquired_credit)}
                          <span className="text-white/35 print:text-neutral-500">
                            /{formatMark(course.total_credit)}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 align-top text-right font-mono tabular-nums whitespace-nowrap text-white/85 print:text-black">
                          {formatMark(course.GP)}
                        </td>

                        <td className="py-3.5 px-3 align-top text-center font-mono font-semibold whitespace-nowrap text-white print:text-black">
                          {course.grade || '—'}
                        </td>

                        <td className="py-3.5 pl-3 pr-5 sm:pr-6 align-top text-right font-mono text-xs font-semibold whitespace-nowrap">
                          <span
                            className={
                              isPass
                                ? 'text-emerald-400 print:text-black'
                                : 'text-red-400 print:text-black'
                            }
                          >
                            {course.result || '—'}
                          </span>
                        </td>
                      </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Grade Scale & Disclaimer Footer */}
          <div className="px-5 sm:px-7 py-4 border-t border-white/10 bg-[#08090a] space-y-2 print:bg-white print:border-neutral-300">
            {gradeScaleItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-white/50 print:text-neutral-600">
                <span className="uppercase tracking-wider text-white/35 print:text-neutral-500">
                  Grade Scale:
                </span>
                {gradeScaleItems.map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>
            )}
            <p className="text-[11px] text-white/35 print:text-neutral-500">
              Data fetched live from Mahatma Gandhi University UGP public result API. Verify against official university marklists for formal use.
            </p>
          </div>
        </article>
      )}
    </section>
  );
}
