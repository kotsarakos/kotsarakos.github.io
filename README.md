<p align="center">
  <img src="assets/banner.svg" alt="Virtual Library: search books by title or author, stored in SQLite behind an Express API, or in the browser on GitHub Pages" width="100%">
</p>

<p align="center">
  <a href="https://kotsarakos.github.io/public/"><b>Live demo</b></a> ·
  <a href="#run-it-locally">Run it locally</a> ·
  <a href="#api">API</a> ·
  <a href="#tests">Tests</a>
</p>

A small book catalogue built for a web development course at Harokopio University (Department of Informatics and Telematics). You add a book with its author, title, genre and price, and search the catalogue by title or author.

The same page runs in two ways:

| Where | Books are stored in | Shared between visitors |
| --- | --- | --- |
| `npm start` on your machine | SQLite, through the Express API | Yes, everyone using that server |
| [GitHub Pages](https://kotsarakos.github.io/public/) (no server) | Your browser's `localStorage` | No, each browser has its own copy |

On load the page asks `api/genres`. If a server answers, it uses the API; if not, it starts from the sample books in [`public/catalog.json`](public/catalog.json) and shows a *Demo mode* notice with a button to reset the demo library.

## Features

- **Add a book.** All four fields are required, the price must be a non-negative number with at most two decimals, and the genre must be one from the list.
- **No duplicates.** A book with the same author and title is refused (`409`), ignoring letter case and extra spaces, so `"1984 "` and `"1984"` are the same book.
- **Search** by any part of the title or the author. An empty search lists every book, and characters such as `%` and `_` are matched literally.
- **One list of genres** in [`public/catalog.json`](public/catalog.json); the form and the server both read it.
- **One set of rules.** [`public/validate.js`](public/validate.js) runs in the browser for instant feedback and again on the server, so a request sent with `curl` meets the same checks.
- Book fields are always shown as text, so a title like `<img onerror=...>` is displayed and never run.

## Run it locally

Requires Node.js 22 or newer.

```bash
git clone https://github.com/kotsarakos/kotsarakos.github.io.git virtual-library
cd virtual-library
npm install
npm start
```

Open <http://localhost:3000>. The first start creates `books.sqlite` next to `server.js` and fills it with the sample books. The database file is not tracked by git, so delete it to start over.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port the server listens on |
| `DB_FILE` | `books.sqlite` next to `server.js` | SQLite file; `:memory:` keeps nothing on disk |

## API

| Method | Path | Answer |
| --- | --- | --- |
| `GET` | `/api/genres` | The list of genres |
| `GET` | `/api/books?q=rings` | Books whose title or author contains `q`, sorted by title. Without `q`, all books |
| `POST` | `/api/books` | `201` with the saved book, `400` with the reasons if invalid, `409` if it already exists |

```bash
curl -s localhost:3000/api/books -H 'Content-Type: application/json' \
  -d '{"author":"Ursula K. Le Guin","title":"The Dispossessed","genre":"Science fiction","price":"15.40"}'
# {"message":"Book added successfully!","book":{"id":6,"author":"Ursula K. Le Guin","title":"The Dispossessed","genre":"Science fiction","price":15.4}}

curl -s localhost:3000/api/books -H 'Content-Type: application/json' -d '{"author":"Someone","price":-5}'
# {"error":"Title is required. Genre is required. Price must be a non-negative number with up to 2 decimals.","errors":[...]}
```

Errors are always JSON, including malformed JSON bodies (`400`) and unknown `/api` paths (`404`).

## Tests

```bash
npm test
```

18 tests with Node's built-in test runner. Each one starts the app on a free port with an in-memory database and covers the sample data, adding and searching, missing fields, six kinds of bad price, unknown genres, duplicates with different spacing or case, trimming, literal `%` and `_`, HTML in titles, malformed JSON, unknown routes and the static files.

## Project structure

```text
├── index.html            # GitHub Pages entry, redirects to public/
├── server.js             # Express app: static files and the /api routes
├── public/
│   ├── index.html        # The page
│   ├── script.js         # UI, and the API or localStorage store
│   ├── validate.js       # Rules shared by the browser and the server
│   ├── catalog.json      # Genres and sample books
│   └── styles.css
└── test/server.test.js
```

## Credits

Coursework for the Department of Informatics and Telematics, Harokopio University of Athens. The university logo belongs to Harokopio University.

<br>

<p align="center"><sub>Made by <a href="https://github.com/kotsarakos"><b>Konstantinos Kotsaras</b></a> · <a href="https://kotsaras.dev">kotsaras.dev</a></sub></p>
