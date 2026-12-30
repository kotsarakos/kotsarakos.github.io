const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');

let server;
let base;

before(async () => {
  const app = createApp({ dbFile: ':memory:' });
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

const post = (body) => fetch(`${base}/api/books`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: typeof body === 'string' ? body : JSON.stringify(body)
});
const search = async (q) => (await fetch(`${base}/api/books?q=${encodeURIComponent(q)}`)).json();
const valid = { author: 'Ursula K. Le Guin', title: 'The Dispossessed', genre: 'Science fiction', price: '15.40' };

test('a fresh database starts with the sample books', async () => {
  const books = await search('');
  assert.equal(books.length, 5);
  assert.ok(books.some((b) => b.title === '1984'));
});

test('genres are served from the catalogue', async () => {
  const genres = await (await fetch(`${base}/api/genres`)).json();
  assert.ok(genres.includes('Drama'));
});

test('adds a valid book and finds it by title and by author', async () => {
  const res = await post(valid);
  assert.equal(res.status, 201);
  const { book } = await res.json();
  assert.equal(book.price, 15.4);
  assert.equal((await search('dispossessed'))[0].id, book.id);
  assert.equal((await search('le guin'))[0].id, book.id);
});

test('missing fields are a 400, not a database error', async () => {
  const res = await post({ author: 'Someone' });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /Title is required/);
});

for (const price of [-5, '-5', 'abc', '1.234', '', '1e3']) {
  test(`price ${JSON.stringify(price)} is rejected`, async () => {
    const res = await post({ ...valid, title: `Price ${price}`, price });
    assert.equal(res.status, 400);
  });
}

test('an unknown genre is rejected', async () => {
  const res = await post({ ...valid, title: 'Other genre', genre: 'Cooking' });
  assert.equal(res.status, 400);
});

test('the same book with extra spaces or other case is a duplicate', async () => {
  assert.equal((await post({ ...valid, title: '  1984 ', author: 'george orwell' })).status, 409);
  assert.equal((await post({ ...valid, title: 'The  Little Prince', author: 'Antoine de Saint-Exupéry' })).status, 409);
});

test('names are stored trimmed', async () => {
  const res = await post({ ...valid, author: '  Italo   Calvino ', title: ' Invisible Cities ' });
  const { book } = await res.json();
  assert.equal(book.author, 'Italo Calvino');
  assert.equal(book.title, 'Invisible Cities');
});

test('LIKE wildcards in a search are literal', async () => {
  assert.deepEqual(await search('%'), []);
  assert.deepEqual(await search('_'), []);
  await post({ ...valid, title: '100% Wolf' });
  assert.deepEqual((await search('100%')).map((b) => b.title), ['100% Wolf']);
});

test('HTML in a title is stored as text', async () => {
  const title = '<img src=x onerror=alert(1)>';
  assert.equal((await post({ ...valid, title })).status, 201);
  assert.equal((await search('<img'))[0].title, title);
});

test('malformed JSON gets a JSON 400', async () => {
  const res = await post('{"author":');
  assert.equal(res.status, 400);
  assert.ok((await res.json()).error);
});

test('unknown API routes are a JSON 404', async () => {
  const res = await fetch(`${base}/api/nope`);
  assert.equal(res.status, 404);
  assert.ok((await res.json()).error);
});

test('the page and its scripts are served', async () => {
  for (const file of ['/', '/script.js', '/validate.js', '/catalog.json']) {
    assert.equal((await fetch(base + file)).status, 200, file);
  }
});
