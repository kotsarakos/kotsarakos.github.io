const path = require('path');
const fs = require('fs');
const express = require('express');
const Database = require('better-sqlite3');
const { validateBook } = require('./public/validate');

const PUBLIC_DIR = path.join(__dirname, 'public');
const catalog = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'catalog.json'), 'utf8'));

// Open the database, create the table and add the sample books the first time.
function openDatabase(file) {
  const db = new Database(file);
  db.exec(`CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    author TEXT NOT NULL,
    title TEXT NOT NULL,
    genre TEXT NOT NULL,
    price REAL NOT NULL CHECK (price >= 0)
  )`);
  try {
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS books_author_title ON books (author COLLATE NOCASE, title COLLATE NOCASE)');
  } catch (err) {
    console.warn('Duplicate books already in the database, uniqueness is checked in code only:', err.message);
  }
  if (db.prepare('SELECT COUNT(*) AS n FROM books').get().n === 0) {
    const insert = db.prepare('INSERT INTO books (author, title, genre, price) VALUES (@author, @title, @genre, @price)');
    db.transaction((books) => books.forEach((b) => insert.run(b)))(catalog.books);
  }
  return db;
}

// Escape LIKE wildcards so a search for "50%" or "_" is taken literally.
function likePattern(text) {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

function createApp({ dbFile = process.env.DB_FILE || path.join(__dirname, 'books.sqlite'), genres = catalog.genres } = {}) {
  const db = openDatabase(dbFile);
  const search = db.prepare("SELECT * FROM books WHERE title LIKE ? ESCAPE '\\' OR author LIKE ? ESCAPE '\\' ORDER BY title COLLATE NOCASE");
  const findSame = db.prepare('SELECT id FROM books WHERE author = ? COLLATE NOCASE AND title = ? COLLATE NOCASE');
  const insert = db.prepare('INSERT INTO books (author, title, genre, price) VALUES (@author, @title, @genre, @price)');

  const app = express();
  app.locals.db = db;
  app.use(express.json({ limit: '10kb' }));
  app.use(express.static(PUBLIC_DIR));

  app.get('/api/genres', (req, res) => res.json(genres));

  // Search title and author; an empty query lists every book.
  app.get('/api/books', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const pattern = likePattern(q);
    res.json(search.all(pattern, pattern));
  });

  app.post('/api/books', (req, res) => {
    const { book, errors } = validateBook(req.body, genres);
    if (errors) return res.status(400).json({ error: errors.join(' '), errors });
    if (findSame.get(book.author, book.title)) return res.status(409).json({ error: 'The book already exists.' });
    try {
      const { lastInsertRowid } = insert.run(book);
      res.status(201).json({ message: 'Book added successfully!', book: { id: Number(lastInsertRowid), ...book } });
    } catch (err) {
      if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') return res.status(409).json({ error: 'The book already exists.' });
      throw err;
    }
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

  // Malformed JSON and other errors answer with JSON instead of an HTML page.
  app.use((err, req, res, next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Internal server error.' : err.message });
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createApp().listen(port, () => console.log(`Virtual Library running at http://localhost:${port}`));
}

module.exports = { createApp };
