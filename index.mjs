// index.mjs
import express from 'express';
import fetch from 'node-fetch';
import gotNames from 'got-names';

const app = express();
const PORT = process.env.PORT || 3000;

// View engine & static files
app.set('view engine', 'ejs');
app.set('views', './views');
app.use(express.static('public'));

// Base URL for An API of Ice and Fire (Web API)
const API_BASE = 'https://anapioficeandfire.com/api';

// Helper: fetch JSON safely
async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status}`);
  }
  return res.json();
}

// ---------- ROUTES ----------

// 1) Home – random quote (Node package) + a few featured books
app.get('/', async (req, res) => {
  try {
    const randomName = gotNames.random();

    const books = await fetchJson(`${API_BASE}/books?page=1&pageSize=5`);

    res.render('home', {
        title: 'Parchment & Candlelight - Westeros Library',
        randomName,
        books
    });

  } catch (err) {
    console.error(err);
    res.status(500).send('Error loading home page.');
  }
});

// 2) Characters list
app.get('/characters', async (req, res) => {
  try {
    const page = Number(req.query.page) || 1;
    const characters = await fetchJson(
      `${API_BASE}/characters?page=${page}&pageSize=20`
    );

    res.render('characters', {
      title: 'Characters of Westeros',
      characters,
      page
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error loading characters.');
  }
});

// 3) Character detail
app.get('/characters/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const character = await fetchJson(`${API_BASE}/characters/${id}`);

    // Resolve allegiances (houses) names
    const housePromises = character.allegiances.map((url) => fetchJson(url));
    const houses = await Promise.all(housePromises);

    res.render('character', {
      title: character.name || 'Unknown Character',
      character,
      houses
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error loading character.');
  }
});

// 4) Houses list
app.get('/houses', async (req, res) => {
  try {
    const page = Number(req.query.page) || 1;
    const houses = await fetchJson(
      `${API_BASE}/houses?page=${page}&pageSize=20`
    );

    res.render('houses', {
      title: 'Great Houses of Westeros',
      houses,
      page
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error loading houses.');
  }
});

// 5) House detail
app.get('/houses/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const house = await fetchJson(`${API_BASE}/houses/${id}`);

    res.render('house', {
      title: house.name || 'Unknown House',
      house
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error loading house.');
  }
});

// 6) Books list
app.get('/books', async (req, res) => {
  try {
    const books = await fetchJson(`${API_BASE}/books?page=1&pageSize=20`);

    res.render('books', {
      title: 'Chronicles of Ice and Fire',
      books
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error loading books.');
  }
});

// 7) Book detail
app.get('/books/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const book = await fetchJson(`${API_BASE}/books/${id}`);

    res.render('book', {
      title: book.name || 'Unknown Book',
      book
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error loading book.');
  }
});

app.get('/search', async (req, res) => {
  const query = req.query.q?.trim().toLowerCase();
  if (!query) return res.redirect('/');

  try {
    // 1. Exact match via API
    const [exactCharacters, exactHouses, exactBooks] = await Promise.all([
      fetchJson(`${API_BASE}/characters?name=${encodeURIComponent(req.query.q)}`),
      fetchJson(`${API_BASE}/houses?name=${encodeURIComponent(req.query.q)}`),
      fetchJson(`${API_BASE}/books?name=${encodeURIComponent(req.query.q)}`)
    ]);

    // 2. Fetch a small dataset for partial matching
    const partialCharacters = await fetchJson(`${API_BASE}/characters?page=1&pageSize=200`);
    const partialHouses = await fetchJson(`${API_BASE}/houses?page=1&pageSize=200`);
    const partialBooks = await fetchJson(`${API_BASE}/books?page=1&pageSize=50`);

    // 3. Local partial matching
    const fuzzyCharacters = partialCharacters.filter(c => {
      const name = (c.name || '').toLowerCase();
      const aliases = c.aliases.map(a => a.toLowerCase());
      return (
        name.includes(query) ||
        aliases.some(a => a.includes(query))
      );
    });

    const fuzzyHouses = partialHouses.filter(h =>
      (h.name || '').toLowerCase().includes(query)
    );

    const fuzzyBooks = partialBooks.filter(b =>
      (b.name || '').toLowerCase().includes(query)
    );

    // 4. Merge exact + partial (remove duplicates)
    const matchedCharacters = [...new Set([...exactCharacters, ...fuzzyCharacters])];
    const matchedHouses = [...new Set([...exactHouses, ...fuzzyHouses])];
    const matchedBooks = [...new Set([...exactBooks, ...fuzzyBooks])];

    res.render('search', {
      title: `Search results for "${req.query.q}"`,
      query: req.query.q,
      matchedCharacters,
      matchedHouses,
      matchedBooks
    });

  } catch (err) {
    console.error('Search error:', err);
    res.status(500).send('Error performing search.');
  }
});


// Fallback 404
app.use((req, res) => {
  res.status(404).render('home', {
    title: 'Page Not Found',
    quote: getQuote(),
    books: []
  });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
