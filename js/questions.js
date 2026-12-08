/* Questions Loader - Loads all question banks */

const QUESTION_FILES = [
  'sus',
  'adm',
  'primeiros',
  'ribeirinha',
  'mental',
  'informatica'
];

export async function loadAllQuestions() {
  const subjects = {};
  
  // Load subjects metadata
  try {
    const subjectsRes = await fetch('./data/subjects.json');
    subjects.metadata = await subjectsRes.json();
  } catch (e) {
    console.error('Failed to load subjects metadata:', e);
    subjects.metadata = {};
  }

  // Load each question bank
  for (const id of QUESTION_FILES) {
    try {
      const res = await fetch(`./data/questions_${id}.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const questions = await res.json();
      
      // Add metadata to each question
      subjects[id] = {
        ...subjects.metadata[id],
        id,
        questions: questions.map(q => ({
          ...q,
          materia: id
        }))
      };
    } catch (e) {
      console.error(`Failed to load questions for ${id}:`, e);
      subjects[id] = {
        ...subjects.metadata[id],
        id,
        questions: []
      };
    }
  }

  return subjects;
}

// For offline/cache-first loading
export async function loadQuestionsCached() {
  // Try cache first (localStorage)
  const cached = localStorage.getItem('simulado_questions_cache_v1');
  if (cached) {
    try {
      const { timestamp, data } = JSON.parse(cached);
      // Cache valid for 7 days
      if (Date.now() - timestamp < 7 * 24 * 60 * 60 * 1000) {
        return data;
      }
    } catch {}
  }

  // Fetch fresh
  const data = await loadAllQuestions();
  
  // Cache it
  try {
    localStorage.setItem('simulado_questions_cache_v1', JSON.stringify({
      timestamp: Date.now(),
      data
    }));
  } catch {}

  return data;
}

// Validate question structure
export function validateQuestion(q) {
  const required = ['id', 'materia', 'enunciado', 'alternativas', 'correta', 'explicacao'];
  for (const field of required) {
    if (!(field in q)) {
      console.warn(`Question ${q.id} missing field: ${field}`);
      return false;
    }
  }
  if (!Array.isArray(q.alternativas) || q.alternativas.length < 2) {
    console.warn(`Question ${q.id} needs at least 2 alternatives`);
    return false;
  }
  const letters = q.alternativas.map(a => a.letra);
  if (!letters.includes(q.correta)) {
    console.warn(`Question ${q.id} correct answer ${q.correta} not in alternatives`);
    return false;
  }
  return true;
}

// Shuffle array (Fisher-Yates)
export function shuffleArray(array) {
  const a = [...array];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Select questions based on config
export function selectQuestions(subjects, selectedSubjects, config) {
  let allQuestions = [];
  
  for (const subjId of selectedSubjects) {
    const subj = subjects[subjId];
    if (!subj?.questions?.length) continue;
    
    let qs = [...subj.questions];
    
    if (config.qty !== 'all') {
      if (config.qty === 'random') {
        const total = Math.floor(Math.random() * 11) + 10; // 10-20
        qs = shuffleArray(qs).slice(0, total);
      } else {
        const perSubject = parseInt(config.qty) || 5;
        qs = qs.slice(0, perSubject);
      }
    }
    
    allQuestions.push(...qs);
  }
  
  if (config.shuffle) {
    allQuestions = shuffleArray(allQuestions);
  }
  
  return allQuestions;
}
