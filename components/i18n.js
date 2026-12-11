"use client";
// Evaluator pages in English or Arabic. One switch in the top bar (and on the sign-in page) sets the language of the
// whole page for evaluators: menus, queue, evaluations, the scoring form, "About the artwork" and the file viewer.
// Other roles always see English here (their pages aren't translated); the choice is remembered per browser.
import { createContext, useContext, useEffect, useState } from "react";
import { gradeAr } from "@/lib/grades";

const KEY = "nae.ui", EVT = "nae-ui";
export const AR_FONT = '"IBM Plex Sans Arabic", var(--sans)';

// the saved choice, kept in step across components and tabs of this page
export function useUiLang() {
  const [lang, setLang] = useState("en");
  useEffect(() => {
    try { const s = localStorage.getItem(KEY); if (s === "ar" || s === "en") setLang(s); } catch {}
    const h = e => setLang(e.detail);
    window.addEventListener(EVT, h); return () => window.removeEventListener(EVT, h);
  }, []);
  const set = l => {
    setLang(l);
    try { localStorage.setItem(KEY, l); localStorage.setItem("nae.lang", l); } catch {}
    window.dispatchEvent(new CustomEvent(EVT, { detail: l }));
    // the artwork text ("About the artwork") follows the page language
    window.dispatchEvent(new CustomEvent("nae-lang", { detail: l }));
  };
  return [lang, set];
}

// { lang: "en" | "ar", ar, t, on }: on = this page offers the switch (evaluators)
export const UiCtx = createContext({ lang: "en", on: false });
export function useUi() { const c = useContext(UiCtx); const lang = c.on && c.lang === "ar" ? "ar" : "en"; return { lang, ar: lang === "ar", t: U[lang], on: !!c.on }; }

// the switch: two buttons, each language written in itself
export function UiSwitch({ lang, onChange, dark }) {
  return <div className={`ui-sw${dark ? " dark" : ""}`} role="group" aria-label="Language / اللغة">
    <button type="button" className={lang === "en" ? "on" : ""} aria-pressed={lang === "en"} onClick={() => onChange("en")} lang="en">English</button>
    <button type="button" className={lang === "ar" ? "on" : ""} aria-pressed={lang === "ar"} onClick={() => onChange("ar")} lang="ar">العربية</button>
  </div>;
}

const MON_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateIn = (d, ar) => { if (!d) return ""; const [, M, D] = String(d).slice(0, 10).split("-"); return ar ? `${+D} ${MON_AR[+M - 1]}` : `${+D} ${MON[+M - 1]}`; };
const hm = t => (t ? String(t).slice(0, 5) : "");

// pathway and subpathway names (they are stored in English)
const NAMES = {
  "Digital Arts": "الفنون الرقمية", "Literary Arts": "الفنون الأدبية", "Visual Arts": "الفنون البصرية", "Performing Arts": "الفنون الأدائية",
  "Game Design": "تصميم الألعاب", "Playwriting": "التأليف المسرحي", "Classic Poetry": "الشعر الفصيح", "Traditional Crafts & Folk": "الحرف التقليدية والتراث الشعبي",
  "Photography": "التصوير الفوتوغرافي", "Graphic Design": "التصميم الجرافيكي", "Traditional Emirati Song": "الأغنية الإماراتية التراثية", "Drama": "الدراما",
  "Short Stories": "القصة القصيرة", "Painting & Drawing": "الرسم والتلوين", "Calligraphy": "الخط العربي", "Nabati Poetry": "الشعر النبطي",
  "National Anthem Competition": "مسابقة النشيد الوطني", "Emirati Traditional Performing Arts": "الفنون الأدائية الإماراتية التراثية", "Animation": "الرسوم المتحركة"
};

const en = {
  dir: "ltr",
  name: s => s || "", date: d => dateIn(d, false), time: (a, b) => a && b ? `${hm(a)} to ${hm(b)}` : a ? `from ${hm(a)}` : "",
  // shell
  system: "Evaluation System", account: "Account", signOut: "Sign out", menu: "Menu", role: { evaluator: "Evaluator" },
  nav: { Scoring: "Scoring", "/dashboard": "My dashboard", "/queue": "My queue", "/sessions": "My evaluations" },
  tempPw: "Please set your own password", tempPwBody: "You signed in with a temporary password.", changePw: "Change password",
  loading: "Loading…", loadErr: "Could not load this page", close: "Close", untitled: "Untitled", you: "You", draft: "Draft", round: n => `Round ${n}`,
  // queue
  queue: "My queue", queueSub: (p, n, c) => `${p} Round ${n}${c ? `, closes ${c}` : ""}`, nothing: "Nothing to score right now", nothingBody: "Artworks appear here when a round you are on opens.",
  submittedOf: (a, b) => `${a} of ${b} submitted`, todo: n => `To do ${n}`, done: n => `Done ${n}`, all: "All", allDone: "All done. Thank you!", nothingHere: "Nothing here.",
  artErr: "Could not load this artwork", physicalArt: "Physical artwork", reference: r => `Reference ${r}`, teamScores: "Team scores", afterSubmit: "Visible after you submit", notYet: "Not yet", nextArt: "Next artwork ›",
  // evaluations list
  myEvals: "My evaluations", myEvalsSub: "Evaluation sessions you are in. Open one to type your own scores (when you score on your login) and to see the team's saved scores.",
  segActive: "Planned and live", segDone: "Done", segCancelled: "Cancelled", cols: ["Session", "When", "Coordinator", "Team", "Progress", "Status"], noSessions: "No sessions here.", noDate: "Date not set",
  status: { live: "In progress", done: "Done", planned: "Planned", cancelled: "Cancelled" },
  overdue: h => h < 1 ? "Overdue" : h < 48 ? `Overdue by ${h} h` : `Overdue by ${Math.floor(h / 24)} days`,
  // one evaluation
  coordinatorIs: n => `coordinator ${n}`, team: "Team", ownLogin: "own login", ownLoginP: " (own login)", youType: " · You type your own scores in your column.", coordTypes: " · Your coordinator types your scores; you can see the team's saved scores here.",
  plannedT: "Start the session when the team is in the room", plannedB: "Scores can be entered once the session has started.",
  doneT: "This session is finished", doneB: "Artworks that weren't fully scored can go into another session (physical artworks are back in storage).",
  nArtworks: n => `${n} artworks`, fullyScored: (a, b) => `${a} of ${b} fully scored`, inRoomN: n => `In the room ${n}`, allN: n => `All ${n}`,
  justArrived: "Just arrived", withCoord: "With coordinator", pod: "POD", inRoom: b => `In the room${b ? ` · batch ${b}` : ""}`, handedBack: "Handed back", missing: "Missing", onShelf: "On the shelf",
  noRoom: "No artworks in the room right now. Logistics brings the next batch.", noArt: "No artworks.",
  gradeF: "Filter by grade", allGrades: n => `All grades (${n})`, gradeOpt: (g, n) => `${g} (${n})`, noGradeArt: "No artworks of this grade here.", studentsH: "Students", r1: (t, g) => `Round 1: ${t} · ${g}`, damaged: "Damaged",
  photosRef: "Photos for reference; judge the artwork in the room", artFiles: "Artwork files", noRubric: n => `No published Round ${n} rubric`, sentReview: "Sent to management review",
  withMgmt: r => `With management: ${r}`, decidedMgmt: s => `Decided by management (${s})`, passes: n => `Complete · passes Round ${n}`, fails: n => `Complete · does not pass Round ${n}`,
  provisional: (a, b, m) => `Provisional: ${a} of ${b} scores${m ? ` (needs at least ${m})` : ""}`,
  teamRes: (t, g) => `Team result ${t} · grade ${g}`, goesReview: w => `goes to review: ${w}`, passRound: n => `passes Round ${n}`, failRound: n => `does not pass Round ${n}`,
  whyNear: (m, line, v) => `it is within ${m} points of the ${line === "A" ? "grade A line" : "pass mark"} (${v})`, whySpread: n => `the evaluators are ${n} points apart`,
  whyIdn: l => `the evaluators disagree on ${l.toLowerCase()}`, whyChoice: l => `the evaluators picked different ${l.toLowerCase()} options`, whyRev: "it was sent to review", finalTitle: "Saved scores are final; only an admin can correct them",
  // scoring form
  formSub: (n, c, v, closed) => `Round ${n} · rubric ${c} v${v}${closed ? " · round closed" : ""}`, noPub: "No published rubric", noPubB: n => `This subpathway has no published rubric for Round ${n}. Tell the admin.`,
  noArRubric: "This rubric has no Arabic text yet, so the criteria show in English. The admin can add Arabic in the Rubric library.",
  submittedT: (c, t) => `Submitted ${c}: total ${t}`, draftSaved: "Draft saved", submitted: "Submitted", cantChange: "Submitted scores can't be changed here. If something is wrong, ask the admin to correct it (they must give a reason).",
  confirmT: "Submit this score?", confirmSub: (c, n) => `${c} · Round ${n}`, weight: "Weight", score: "Score", back: "Back", submitN: t => `Submit ${t}`,
  confirmNote: "You can't change it after you submit. Other evaluators' scores become visible to you once you submit.", range: l => `${l}, 0 to 100`,
  // corrections and types
  wcT: "With the coordinator for correction", wcB: note => `${note ? `“${note}”. ` : ""}Scoring is paused until the coordinator gets the correct file or details from the school and sends it back. If the school doesn't respond, it is marked not scored.`,
  sentCoord: "Sent to the coordinator. Scoring of this artwork is paused until it comes back.", typeChosen: l => `${l}: its rubric is used for this artwork.`,
  // about the artwork
  about: "About the artwork", asSub: "As submitted by the school", asSubC: "As submitted by the school, with corrections", desc: "Description", editDetails: "Edit details",
  refl: { influence: "Did anyone or anything influence your idea?", enjoy: "What was the most enjoyable part of creating your work?", focus: "What elements did you focus on, and why?" },
  facts: { Pathway: "Pathway", Subpathway: "Subpathway", "People of Determination": "People of Determination", Size: "Size", Medium: "Medium", "Artwork type": "Artwork type", "Group name": "Group name", Students: "Students", Grade: "Grade" },
  podYes: "Yes (POD)", group: "Group", individual: "Individual", nStudents: n => `${n} student${n === 1 ? "" : "s"}`, both: "Both",
  // file viewer
  fv: { file: (a, b) => `File ${a} of ${b}`, preview: " · showing the converted preview", zoomOut: "Zoom out", zoomIn: "Zoom in", rotate: "Rotate", full: "Full size", std: "Standard", larger: "Show a larger, sharper copy",
    speed: "Playback speed", fullscreen: "Full screen", source: "Source ↗", sourceT: "Open the original file in a new tab", download: "Download", downloadT: "Save the original file", prev: "Previous file", next: "Next file", files: "Files",
    noFiles: "No files found for this artwork", noFilesB: "The school's folder is empty or has not been matched yet. Files are checked again every 10 minutes.", checkNow: "Check again now", checkNew: "Check for new files", checked: c => `Checked ${c}`,
    cantShow: "This file could not be shown", loadingDoc: "Loading document…", preparing: "Preview being prepared", preparingB: "Word and PowerPoint files show here once the sync computer has converted them to PDF. Use Download to open the original meanwhile.",
    noPreview: "No preview for this file type", noPreviewB: n => `${n}. Use Download to open it.`, opening: "Opening", downloading: "Downloading", of: (a, b) => `${a} of ${b}`, dlFail: m => `Download failed: ${m}` },
  // account and sign-in
  yourAccount: "Your account", curPw: "Current password", newPw: "New password", newPw2: "New password again", pwHelp: "At least 10 characters", pwMismatch: "The new passwords don't match.", pwChanged: "Password changed.",
  signIn: "Sign in", signInSub: "Use the account your administrator created for you.", username: "Username", password: "Password", signingIn: "Signing in…", forgot: "Forgot your password? Ask the NAE operations team to reset it.", signInFail: "Sign in failed."
};

const ar = {
  dir: "rtl",
  name: s => NAMES[s] || s || "", date: d => dateIn(d, true), time: (a, b) => a && b ? `${hm(a)} إلى ${hm(b)}` : a ? `من ${hm(a)}` : "",
  system: "نظام التقييم", account: "الحساب", signOut: "تسجيل الخروج", menu: "القائمة", role: { evaluator: "مُقيِّم" },
  nav: { Scoring: "التقييم", "/dashboard": "لوحة المتابعة", "/queue": "قائمتي", "/sessions": "تقييماتي" },
  tempPw: "يُرجى تعيين كلمة مرور خاصة بك", tempPwBody: "لقد سجّلت الدخول بكلمة مرور مؤقتة.", changePw: "تغيير كلمة المرور",
  loading: "جارٍ التحميل…", loadErr: "تعذّر تحميل هذه الصفحة", close: "إغلاق", untitled: "بدون عنوان", you: "أنت", draft: "مسودة", round: n => `الجولة ${n}`,
  queue: "قائمتي", queueSub: (p, n, c) => `${NAMES[p] || p} · الجولة ${n}${c ? `، تُغلق في ${c}` : ""}`, nothing: "لا توجد أعمال للتقييم حاليًا", nothingBody: "تظهر الأعمال هنا عند فتح جولة أنت مشارك فيها.",
  submittedOf: (a, b) => `تم إرسال ${a} من ${b}`, todo: n => `المتبقي ${n}`, done: n => `المكتمل ${n}`, all: "الكل", allDone: "اكتمل الكل. شكرًا لك!", nothingHere: "لا يوجد شيء هنا.",
  artErr: "تعذّر تحميل هذا العمل", physicalArt: "عمل فعلي (حضوري)", reference: r => `الرقم المرجعي ${r}`, teamScores: "درجات الفريق", afterSubmit: "تظهر بعد إرسال درجتك", notYet: "لم تُرسل بعد", nextArt: "العمل التالي ‹",
  myEvals: "تقييماتي", myEvalsSub: "جلسات التقييم المشارك فيها. افتح الجلسة لإدخال درجاتك بنفسك (إذا كنت تقيّم من حسابك) ولرؤية درجات الفريق المحفوظة.",
  segActive: "المخطط لها والجارية", segDone: "المكتملة", segCancelled: "الملغاة", cols: ["الجلسة", "الموعد", "المنسق", "الفريق", "التقدم", "الحالة"], noSessions: "لا توجد جلسات هنا.", noDate: "لم يُحدد التاريخ",
  status: { live: "جارية", done: "مكتملة", planned: "مخطط لها", cancelled: "ملغاة" },
  overdue: h => h < 1 ? "متأخرة" : h < 48 ? `متأخرة ${h} ساعة` : `متأخرة ${Math.floor(h / 24)} يوم`,
  coordinatorIs: n => `المنسق ${n}`, team: "الفريق", ownLogin: "من حسابه", ownLoginP: " (من حسابه)", youType: " · تُدخل درجاتك بنفسك في عمودك.", coordTypes: " · يُدخل المنسق درجاتك، ويمكنك هنا رؤية درجات الفريق المحفوظة.",
  plannedT: "تبدأ الجلسة عند حضور الفريق", plannedB: "يمكن إدخال الدرجات بعد بدء الجلسة.",
  doneT: "انتهت هذه الجلسة", doneB: "الأعمال التي لم يكتمل تقييمها يمكن نقلها إلى جلسة أخرى (الأعمال الفعلية أُعيدت إلى المخزن).",
  nArtworks: n => `${n} عمل`, fullyScored: (a, b) => `اكتمل تقييم ${a} من ${b}`, inRoomN: n => `في القاعة ${n}`, allN: n => `الكل ${n}`,
  justArrived: "وصل الآن", withCoord: "لدى المنسق", pod: "أصحاب الهمم", inRoom: b => `في القاعة${b ? ` · الدفعة ${b}` : ""}`, handedBack: "أُعيد", missing: "مفقود", onShelf: "على الرف",
  noRoom: "لا توجد أعمال في القاعة الآن. يُحضر فريق الخدمات اللوجستية الدفعة التالية.", noArt: "لا توجد أعمال.",
  gradeF: "تصفية حسب الصف", allGrades: n => `كل الصفوف (${n})`, gradeOpt: (g, n) => `${gradeAr(g)} (${n})`, noGradeArt: "لا توجد أعمال لهذا الصف هنا.", studentsH: "الطلاب", r1: (t, g) => `الجولة 1: ${t} · ${g}`, damaged: "متضرر",
  photosRef: "صور للاسترشاد؛ قيّم العمل في القاعة", artFiles: "ملفات العمل", noRubric: n => `لا توجد معايير منشورة للجولة ${n}`, sentReview: "أُرسل للمراجعة من الإدارة",
  withMgmt: r => `لدى الإدارة: ${r}`, decidedMgmt: s => `قررت الإدارة (${s})`, passes: n => `مكتمل · يتأهل من الجولة ${n}`, fails: n => `مكتمل · لا يتأهل من الجولة ${n}`,
  provisional: (a, b, m) => `مبدئي: ${a} من ${b} درجات${m ? ` (يلزم ${m} على الأقل)` : ""}`,
  teamRes: (t, g) => `نتيجة الفريق ${t} · التقدير ${g}`, goesReview: w => `يُحال للمراجعة: ${w}`, passRound: n => `يتأهل من الجولة ${n}`, failRound: n => `لا يتأهل من الجولة ${n}`,
  whyNear: (m, line, v) => `يبعد ${m} درجات أو أقل عن ${line === "A" ? "حد التقدير A" : "درجة النجاح"} (${v})`, whySpread: n => `الفارق بين المقيّمين ${n} درجة`,
  whyIdn: l => `اختلاف المقيّمين في: ${l}`, whyChoice: l => `اختار المقيّمون خيارات مختلفة في: ${l}`, whyRev: "أُرسل للمراجعة", finalTitle: "الدرجات المحفوظة نهائية؛ ولا يعدّلها إلا المسؤول",
  formSub: (n, c, v, closed) => `الجولة ${n} · المعيار ${c} الإصدار ${v}${closed ? " · الجولة مغلقة" : ""}`, noPub: "لا توجد معايير منشورة", noPubB: n => `لا توجد معايير منشورة لهذا المسار الفرعي في الجولة ${n}. أبلغ المسؤول.`,
  noArRubric: "لا يوجد نص عربي لهذه المعايير بعد، لذا تظهر بالإنجليزية. يمكن للمسؤول إضافة العربية في مكتبة المعايير.",
  submittedT: (c, t) => `تم إرسال ${c}: المجموع ${t}`, draftSaved: "تم حفظ المسودة", submitted: "تم الإرسال", cantChange: "لا يمكن تعديل الدرجات بعد إرسالها. إذا كان هناك خطأ، اطلب من المسؤول تصحيحه (مع ذكر السبب).",
  confirmT: "إرسال هذه الدرجة؟", confirmSub: (c, n) => `${c} · الجولة ${n}`, weight: "الوزن", score: "الدرجة", back: "رجوع", submitN: t => `إرسال ${t}`,
  confirmNote: "لا يمكنك تعديلها بعد الإرسال. تظهر لك درجات المقيّمين الآخرين بعد إرسال درجتك.", range: l => `${l}، من 0 إلى 100`,
  wcT: "لدى المنسق للتصحيح", wcB: note => `${note ? `«${note}». ` : ""}يتوقف التقييم حتى يحصل المنسق على الملف أو البيانات الصحيحة من المدرسة ويعيد العمل. إذا لم تستجب المدرسة، يُسجّل العمل غير مُقيّم.`,
  sentCoord: "أُرسل إلى المنسق. يتوقف تقييم هذا العمل حتى يعود.", typeChosen: l => `${l}: تُستخدم معاييره لهذا العمل.`,
  about: "عن العمل الفني", asSub: "كما قدّمته المدرسة", asSubC: "كما قدّمته المدرسة، مع التصحيحات", desc: "الوصف", editDetails: "تعديل البيانات",
  refl: { influence: "هل تأثرت فكرتك بشخص أو بشيء ما؟", enjoy: "ما أكثر جزء استمتعت به أثناء إنجاز عملك؟", focus: "ما العناصر التي ركّزت عليها، ولماذا؟" },
  facts: { Pathway: "المسار", Subpathway: "المسار الفرعي", "People of Determination": "أصحاب الهمم", Size: "الحجم", Medium: "الخامة", "Artwork type": "نوع المشاركة", "Group name": "اسم المجموعة", Students: "الطلاب", Grade: "الصف" },
  podYes: "نعم (أصحاب الهمم)", group: "جماعية", individual: "فردية", nStudents: n => n === 1 ? "طالب واحد" : n === 2 ? "طالبان" : `${n} طلاب`, both: "كلاهما",
  fv: { file: (a, b) => `الملف ${a} من ${b}`, preview: " · تُعرض النسخة المحوّلة", zoomOut: "تصغير", zoomIn: "تكبير", rotate: "تدوير", full: "الحجم الكامل", std: "عادي", larger: "عرض نسخة أكبر وأوضح",
    speed: "سرعة التشغيل", fullscreen: "ملء الشاشة", source: "الملف الأصلي ↗", sourceT: "فتح الملف الأصلي في علامة تبويب جديدة", download: "تنزيل", downloadT: "حفظ الملف الأصلي", prev: "الملف السابق", next: "الملف التالي", files: "الملفات",
    noFiles: "لم يُعثر على ملفات لهذا العمل", noFilesB: "مجلد المدرسة فارغ أو لم تتم مطابقته بعد. يُعاد التحقق من الملفات كل 10 دقائق.", checkNow: "تحقق الآن", checkNew: "البحث عن ملفات جديدة", checked: c => `آخر تحقق ${c}`,
    cantShow: "تعذّر عرض هذا الملف", loadingDoc: "جارٍ تحميل المستند…", preparing: "جارٍ تجهيز المعاينة", preparingB: "تظهر ملفات Word وPowerPoint هنا بعد تحويلها إلى PDF. استخدم التنزيل لفتح الأصل في الأثناء.",
    noPreview: "لا تتوفر معاينة لهذا النوع من الملفات", noPreviewB: n => `${n}. استخدم التنزيل لفتحه.`, opening: "جارٍ الفتح", downloading: "جارٍ التنزيل", of: (a, b) => `${a} من ${b}`, dlFail: m => `تعذّر التنزيل: ${m}` },
  yourAccount: "حسابك", curPw: "كلمة المرور الحالية", newPw: "كلمة المرور الجديدة", newPw2: "أعد كتابة كلمة المرور الجديدة", pwHelp: "10 أحرف على الأقل", pwMismatch: "كلمتا المرور الجديدتان غير متطابقتين.", pwChanged: "تم تغيير كلمة المرور.",
  signIn: "تسجيل الدخول", signInSub: "استخدم الحساب الذي أنشأه لك المسؤول.", username: "اسم المستخدم", password: "كلمة المرور", signingIn: "جارٍ تسجيل الدخول…", forgot: "نسيت كلمة المرور؟ اطلب من فريق عمليات NAE إعادة تعيينها.", signInFail: "تعذّر تسجيل الدخول."
};

export const U = { en, ar };
