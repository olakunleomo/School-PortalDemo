// seedDemo.js
function seedDemoData(db, hashPasswordFn) {
  if (process.env.DEMO_MODE !== 'true') return;

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get('demo-admin@qudtech.com.ng');
  if (existing) return;

  const passwordHash = hashPasswordFn('DemoPass123!');

  db.transaction(() => {
    const insertUser = db.prepare(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (?, ?, ?, ?)
    `);

    insertUser.run('Demo Principal', 'demo-admin@qudtech.com.ng', passwordHash, 'admin');
    insertUser.run('Demo Math Teacher', 'demo-teacher@qudtech.com.ng', passwordHash, 'teacher');
    insertUser.run('Demo Parent', 'demo-parent@qudtech.com.ng', passwordHash, 'parent');

    // Add 3-5 fake sample students/classes/results here using your existing table names
  })();

  console.log('Demo sandbox data seeded.');
}

module.exports = seedDemoData;