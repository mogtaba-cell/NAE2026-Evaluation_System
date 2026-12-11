// Student grades come in many spellings ("Grade 9", "Year 4/Grade3", "FS2/KG1", "Year 1/KG2", "Preschool (Ages 3-4)").
// gradeKey() gives one label per grade so artworks can be filtered by it; gradeSort() orders KG before Grade 1–12.
export function gradeKey(g) {
  const t = String(g || "").trim(); if (!t) return null;
  const gr = t.match(/grade\s*(\d{1,2})/i); if (gr) return `Grade ${+gr[1]}`;
  const kg = t.match(/kg\s*(\d)/i); if (kg) return `KG${kg[1]}`;
  if (/^\d{1,2}$/.test(t)) return `Grade ${+t}`;
  return t.replace(/\s+/g, " ");
}
const rank = k => { const kg = k.match(/^KG(\d)$/); if (kg) return +kg[1]; const g = k.match(/^Grade (\d+)$/); if (g) return 10 + +g[1]; return 100; };
export const gradeSort = (a, b) => rank(a) - rank(b) || a.localeCompare(b);
// an artwork's grades: its students', or the grades text when no students are listed
export function entryGrades(e) {
  const fromStudents = (e.students || []).map(s => gradeKey(s.grade)).filter(Boolean);
  const list = fromStudents.length ? fromStudents : String(e.grades_text || "").split(/[,;،]/).map(gradeKey).filter(Boolean);
  return [...new Set(list)];
}
// Arabic labels for the evaluator pages
export const gradeAr = k => { const g = k.match(/^Grade (\d+)$/); if (g) return `الصف ${g[1]}`; const kg = k.match(/^KG(\d)$/); if (kg) return `الروضة ${kg[1]}`; return k; };
