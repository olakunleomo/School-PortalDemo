const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 1. List all quizzes with question & submission counts
app.get('/api/quizzes', (req, res) => {
  const quizzes = db.prepare(`
    SELECT
      q.*,
      (SELECT COUNT(*) FROM questions WHERE quiz_id = q.id) AS question_count,
      (SELECT COUNT(*) FROM submissions WHERE quiz_id = q.id) AS submission_count
    FROM quizzes q
    ORDER BY q.created_at DESC
  `).all();

  res.json(quizzes);
});
// 1B. Delete a quiz (cascades to its questions and submissions)
app.delete('/api/quizzes/:id', (req, res) => {
  const quizId = Number(req.params.id);
  const info = db.prepare('DELETE FROM quizzes WHERE id = ?').run(quizId);
  if (info.changes === 0) return res.status(404).json({ error: 'Quiz not found.' });
  res.json({ deleted: true });
});
// 2. Create a new quiz
app.post('/api/quizzes', (req, res) => {
  const { title, subject, duration_minutes } = req.body;
  if (!title || !subject) {
    return res.status(400).json({ error: 'Title and subject are required.' });
  }

  const duration = Number(duration_minutes) || 10;
  const info = db.prepare(
    'INSERT INTO quizzes (title, subject, duration_minutes) VALUES (?, ?, ?)'
  ).run(title.trim(), subject.trim(), duration);

  const created = db.prepare('SELECT * FROM quizzes WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(created);
});

// 3. Add a question to a quiz
app.post('/api/quizzes/:id/questions', (req, res) => {
  const quizId = Number(req.params.id);
  const { prompt, option_a, option_b, option_c, option_d, correct_option } = req.body;

  if (!prompt || !option_a || !option_b || !option_c || !option_d || !correct_option) {
    return res.status(400).json({ error: 'All question fields are required.' });
  }

  const answer = String(correct_option).toUpperCase();
  if (!['A', 'B', 'C', 'D'].includes(answer)) {
    return res.status(400).json({ error: 'correct_option must be A, B, C, or D.' });
  }

  const quiz = db.prepare('SELECT id FROM quizzes WHERE id = ?').get(quizId);
  if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });

  const info = db.prepare(`
    INSERT INTO questions (quiz_id, prompt, option_a, option_b, option_c, option_d, correct_option)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(quizId, prompt.trim(), option_a.trim(), option_b.trim(), option_c.trim(), option_d.trim(), answer);

  res.status(201).json({ id: info.lastInsertRowid });
});
// 3B. Bulk import questions using a SQLite transaction
app.post('/api/quizzes/:id/questions/bulk', (req, res) => {
  const quizId = Number(req.params.id);
  const { questions } = req.body;

  if (!Array.isArray(questions) || questions.length === 0) {
    return res.status(400).json({ error: 'Provide a non-empty questions array.' });
  }

  const quiz = db.prepare('SELECT id FROM quizzes WHERE id = ?').get(quizId);
  if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });

  const insert = db.prepare(`
    INSERT INTO questions (quiz_id, prompt, option_a, option_b, option_c, option_d, correct_option)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMany = db.transaction((items) => {
    for (const q of items) {
      const answer = String(q.correct_option || '').toUpperCase().trim();
      if (!q.prompt || !q.option_a || !q.option_b || !q.option_c || !q.option_d || !['A', 'B', 'C', 'D'].includes(answer)) {
        throw new Error('Each question must have prompt, options A-D, and correct_option (A/B/C/D).');
      }
      insert.run(
        quizId,
        q.prompt.trim(),
        q.option_a.trim(),
        q.option_b.trim(),
        q.option_c.trim(),
        q.option_d.trim(),
        answer
      );
    }
  });

  try {
    insertMany(questions);
    res.status(201).json({ imported: questions.length });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});
// 4. Get a quiz and its questions (WITHOUT correct_option for security)
app.get('/api/quizzes/:id', (req, res) => {
  const quizId = Number(req.params.id);
  const quiz = db.prepare('SELECT * FROM quizzes WHERE id = ?').get(quizId);
  if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });

  const questions = db.prepare(`
    SELECT id, prompt, option_a, option_b, option_c, option_d
    FROM questions
    WHERE quiz_id = ?
    ORDER BY id ASC
  `).all(quizId);

  res.json({ ...quiz, questions });
});

// 5. Submit student answers and auto-grade on the server
app.post('/api/quizzes/:id/submit', (req, res) => {
  const quizId = Number(req.params.id);
  const { student_name, answers } = req.body;

  if (!student_name || !answers || typeof answers !== 'object') {
    return res.status(400).json({ error: 'Student name and answers are required.' });
  }

  const questions = db.prepare(
    'SELECT id, correct_option FROM questions WHERE quiz_id = ?'
  ).all(quizId);

  if (questions.length === 0) {
    return res.status(400).json({ error: 'This quiz has no questions yet.' });
  }

  let score = 0;
  for (const q of questions) {
    const chosen = String(answers[q.id] || '').toUpperCase();
    if (chosen === q.correct_option) score++;
  }

  db.prepare(`
    INSERT INTO submissions (quiz_id, student_name, score, total_questions)
    VALUES (?, ?, ?, ?)
  `).run(quizId, student_name.trim(), score, questions.length);

  const percentage = Math.round((score / questions.length) * 100);
  res.status(201).json({
    student_name: student_name.trim(),
    score,
    total_questions: questions.length,
    percentage
  });
});

// 6. Get class results & average for a quiz
app.get('/api/quizzes/:id/results', (req, res) => {
  const quizId = Number(req.params.id);
  const rows = db.prepare(`
    SELECT id, student_name, score, total_questions, submitted_at
    FROM submissions
    WHERE quiz_id = ?
    ORDER BY submitted_at DESC
  `).all(quizId);

  const avgPercent = rows.length
    ? Math.round(rows.reduce((sum, r) => sum + (r.score / r.total_questions) * 100, 0) / rows.length)
    : 0;

  res.json({ average_percentage: avgPercent, submissions: rows });
});

// 7. Export quiz results to CSV (opens in Excel)
app.get('/api/quizzes/:id/export', (req, res) => {
  const quizId = Number(req.params.id);
  const quiz = db.prepare('SELECT title FROM quizzes WHERE id = ?').get(quizId);
  if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });

  const rows = db.prepare(`
    SELECT student_name, score, total_questions, submitted_at
    FROM submissions
    WHERE quiz_id = ?
    ORDER BY submitted_at DESC
  `).all(quizId);

  const escapeCsv = (val) => `"${String(val).replace(/"/g, '""')}"`;
  const lines = ['Student Name,Score,Total Questions,Percentage,Submitted At'];

  for (const r of rows) {
    const pct = `${Math.round((r.score / r.total_questions) * 100)}%`;
    lines.push([
      escapeCsv(r.student_name),
      r.score,
      r.total_questions,
      pct,
      escapeCsv(r.submitted_at)
    ].join(','));
  }

  const safeName = quiz.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}-results.csv"`);
  res.send(lines.join('\n'));
});

app.listen(PORT, () => {
  console.log(`Quiz app running at http://localhost:${PORT}`);
});
// Helper to decode HTML entities from public trivia/exam APIs
function decodeHtml(str) {
  return String(str || '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<[^>]+>/g, '');
}

// 3C. 1-Click Import from Public Question APIs (OpenTDB or ALOC JAMB/WAEC)
app.post('/api/quizzes/:id/import-public', async (req, res) => {
  const quizId = Number(req.params.id);
  const { source, subject, count, examType, alocToken } = req.body;

  const quiz = db.prepare('SELECT id FROM quizzes WHERE id = ?').get(quizId);
  if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });

  const amount = Math.min(Math.max(Number(count) || 10, 1), 30);
  let normalized = [];

  try {
         if (source === 'aloc') {
      if (!alocToken) {
        return res.status(400).json({ error: 'ALOC requires an API Key (aloc_live_...) from aloc.com.ng.' });
      }

      const alocLimit = Math.min(amount, 15);
      const url = `https://dev.aloc.com.ng/api/v1/questions?subject=${encodeURIComponent(subject || 'mathematics')}&examType=${encodeURIComponent(examType || 'jamb')}&limit=${alocLimit}`;
      const apiRes = await fetch(url, {
        headers: {
          'Accept': 'application/json',
          'X-API-Key': alocToken.trim()
        }
      });
      const json = await apiRes.json();
      const rows = Array.isArray(json.data) ? json.data : (Array.isArray(json.questions) ? json.questions : []);

      if (!apiRes.ok || rows.length === 0) {
        console.error('ALOC API response:', json);
        return res.status(400).json({ error: JSON.stringify(json.errors || json.message || json.error || json) });
      }

            console.log('ALOC sample item:', JSON.stringify(rows[0]));

      normalized = rows.map((q) => {
        const opts = Array.isArray(q.options)
          ? { a: q.options[0], b: q.options[1], c: q.options[2], d: q.options[3] }
          : (q.options || q.option || {});

        const rawAns = String(q.correctAnswer ?? q.answer ?? q.correctOption ?? '').trim();
        const ansMatch = rawAns.match(/\b([a-dA-D])\b/);
        const correct = ansMatch ? ansMatch[1].toUpperCase() : '';

        return {
          prompt: decodeHtml(q.text ?? q.question ?? q.prompt ?? ''),
          option_a: decodeHtml(opts.a ?? opts.A ?? ''),
          option_b: decodeHtml(opts.b ?? opts.B ?? ''),
          option_c: decodeHtml(opts.c ?? opts.C ?? ''),
          option_d: decodeHtml(opts.d ?? opts.D ?? ''),
          correct_option: correct
        };
      }).filter((q) =>
        q.prompt &&
        q.option_a !== '' &&
        q.option_b !== '' &&
        q.option_c !== '' &&
        q.option_d !== '' &&
        ['A', 'B', 'C', 'D'].includes(q.correct_option)
      );
    } else {
      // OpenTDB (No API key required)
      const categoryMap = { mathematics: 19, computers: 18, science: 17, general: 9 };
      const cat = categoryMap[subject] || 19;
      const url = `https://opentdb.com/api.php?amount=${amount}&category=${cat}&type=multiple`;
      const apiRes = await fetch(url);
      const json = await apiRes.json();

      if (json.response_code !== 0 || !Array.isArray(json.results)) {
        return res.status(400).json({ error: 'Could not fetch questions from OpenTDB. Try a smaller count.' });
      }

      const letters = ['A', 'B', 'C', 'D'];
      normalized = json.results.map((q) => {
        const choices = [q.correct_answer, ...q.incorrect_answers].map(decodeHtml);
        // Shuffle choices so the correct answer isn't always A
        for (let i = choices.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [choices[i], choices[j]] = [choices[j], choices[i]];
        }
        const correctText = decodeHtml(q.correct_answer);
        const correctLetter = letters[choices.indexOf(correctText)];
        return {
          prompt: decodeHtml(q.question),
          option_a: choices[0],
          option_b: choices[1],
          option_c: choices[2],
          option_d: choices[3],
          correct_option: correctLetter
        };
      });
    }

    const insert = db.prepare(`
      INSERT INTO questions (quiz_id, prompt, option_a, option_b, option_c, option_d, correct_option)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const insertMany = db.transaction((items) => {
      for (const item of items) {
        insert.run(quizId, item.prompt, item.option_a, item.option_b, item.option_c, item.option_d, item.correct_option);
      }
    });

    insertMany(normalized);
    res.status(201).json({ imported: normalized.length });
  } catch (err) {
    res.status(500).json({ error: 'API fetch failed: ' + err.message });
  }
});