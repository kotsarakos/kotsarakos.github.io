// Two stores with the same interface: the Express API when the server is running,
// and a browser-only store (localStorage) when the page is served statically, e.g. GitHub Pages.

const LOCAL_KEY = 'virtual-library:books';

async function fetchJson(url, options) {
    const response = await fetch(url, options);
    const type = response.headers.get('content-type') || '';
    const body = type.includes('application/json') ? await response.json() : null;
    return { status: response.status, ok: response.ok, body };
}

function apiStore(genres) {
    return {
        mode: 'server',
        genres,
        async search(q) {
            const { ok, body } = await fetchJson(`api/books?q=${encodeURIComponent(q)}`);
            if (!ok) throw new Error((body && body.error) || 'Error searching books.');
            return body;
        },
        async add(input) {
            const { ok, body } = await fetchJson('api/books', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(input)
            });
            if (!ok) throw new Error((body && body.error) || 'Error adding book.');
            return body.book;
        }
    };
}

function localStore(catalog) {
    const load = () => {
        try {
            const saved = JSON.parse(localStorage.getItem(LOCAL_KEY));
            if (Array.isArray(saved)) return saved;
        } catch (err) { /* fall back to the sample books */ }
        return catalog.books.map((book, i) => ({ id: i + 1, ...book }));
    };
    const save = (books) => localStorage.setItem(LOCAL_KEY, JSON.stringify(books));

    return {
        mode: 'local',
        genres: catalog.genres,
        async search(q) {
            const needle = BookRules.clean(q).toLowerCase();
            return load()
                .filter((b) => b.title.toLowerCase().includes(needle) || b.author.toLowerCase().includes(needle))
                .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
        },
        async add(input) {
            const { book, errors } = BookRules.validateBook(input, catalog.genres);
            if (errors) throw new Error(errors.join(' '));
            const books = load();
            if (books.some((b) => BookRules.bookKey(b) === BookRules.bookKey(book))) {
                throw new Error('The book already exists.');
            }
            const saved = { id: books.reduce((max, b) => Math.max(max, b.id), 0) + 1, ...book };
            books.push(saved);
            save(books);
            return saved;
        },
        reset() { localStorage.removeItem(LOCAL_KEY); }
    };
}

// Use the API if it answers with JSON, otherwise the page has no backend.
async function openStore() {
    try {
        const { ok, body } = await fetchJson('api/genres');
        if (ok && Array.isArray(body)) return apiStore(body);
    } catch (err) { /* no server */ }
    const { body } = await fetchJson('catalog.json');
    return localStore(body);
}

// Show a message and fade it out; a new message cancels the previous timers.
const fadeTimers = new WeakMap();
function showMessage(element, text, isError) {
    (fadeTimers.get(element) || []).forEach(clearTimeout);
    element.textContent = text;
    element.classList.toggle('error', Boolean(isError));
    element.style.transition = '';
    element.style.opacity = '1';
    const start = setTimeout(() => {
        element.style.transition = 'opacity 1s ease-out';
        element.style.opacity = '0';
    }, 3000);
    const clear = setTimeout(() => {
        element.textContent = '';
        element.style.opacity = '1';
    }, 4000);
    fadeTimers.set(element, [start, clear]);
}

// Book fields are user input, so they are inserted as text, never as HTML.
function renderBooks(container, books) {
    container.replaceChildren();
    if (books.length === 0) {
        container.textContent = 'No books found.';
        return;
    }
    const list = document.createElement('ul');
    list.className = 'book-list';
    for (const book of books) {
        const item = document.createElement('li');
        const title = document.createElement('strong');
        title.textContent = book.title;
        item.append(title, ` by ${book.author} - ${book.genre} - $${Number(book.price).toFixed(2)}`);
        list.appendChild(item);
    }
    container.appendChild(list);
}

document.addEventListener('DOMContentLoaded', async function () {
    const sectionSlider = document.getElementById('sectionSlider');
    const addBookSection = document.getElementById('addBookSection');
    const searchBookSection = document.getElementById('searchBookSection');
    const addForm = document.getElementById('addBookForm');
    const searchForm = document.getElementById('searchBookForm');
    const addResponse = document.getElementById('addBookResponse');
    const results = document.getElementById('searchResults');
    const genreSelect = document.getElementById('genre');

    sectionSlider.addEventListener('input', function () {
        const showSearch = parseInt(sectionSlider.value, 10) === 1;
        addBookSection.classList.toggle('hidden', showSearch);
        searchBookSection.classList.toggle('hidden', !showSearch);
    });

    let store;
    try {
        store = await openStore();
    } catch (err) {
        console.error('Error:', err);
        showMessage(addResponse, 'Could not load the library.', true);
        return;
    }

    // Genres come from the server (or catalog.json), so the list lives in one place.
    genreSelect.replaceChildren(...store.genres.map((genre) => new Option(genre, genre)));

    document.getElementById('author').maxLength = BookRules.LIMITS.author;
    document.getElementById('title').maxLength = BookRules.LIMITS.title;

    if (store.mode === 'local') {
        const notice = document.getElementById('demoNotice');
        notice.classList.remove('hidden');
        document.getElementById('resetDemo').addEventListener('click', function () {
            store.reset();
            results.replaceChildren();
            showMessage(addResponse, 'Demo library reset.');
        });
    }

    addForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const input = {
            author: document.getElementById('author').value,
            title: document.getElementById('title').value,
            genre: genreSelect.value,
            price: document.getElementById('price').value
        };
        const { errors } = BookRules.validateBook(input, store.genres);
        if (errors) {
            showMessage(addResponse, errors.join(' '), true);
            return;
        }
        try {
            await store.add(input);
            showMessage(addResponse, 'Book added successfully!');
            addForm.reset();
        } catch (err) {
            showMessage(addResponse, err.message || 'Error adding book.', true);
        }
    });

    searchForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        try {
            renderBooks(results, await store.search(document.getElementById('keyword').value));
        } catch (err) {
            results.textContent = 'Error searching books.';
            console.error('Error:', err);
        }
    });
});
