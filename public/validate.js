// Book validation shared by the browser and the server, so both apply the same rules.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.BookRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    const LIMITS = { author: 60, title: 100, maxPrice: 100000 };
    const PRICE = /^\d+(\.\d{1,2})?$/;

    // Trim and collapse runs of whitespace, so "1984 " and "1984" are the same title.
    function clean(value) {
        return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
    }

    // Returns { book } when the input is valid, otherwise { errors: [...] }.
    function validateBook(input, genres) {
        const data = input || {};
        const errors = [];
        const author = clean(data.author);
        const title = clean(data.title);
        const genre = clean(data.genre);
        const priceText = typeof data.price === 'number' ? String(data.price) : clean(data.price);

        if (!author) errors.push('Author is required.');
        else if (author.length > LIMITS.author) errors.push(`Author must be at most ${LIMITS.author} characters.`);

        if (!title) errors.push('Title is required.');
        else if (title.length > LIMITS.title) errors.push(`Title must be at most ${LIMITS.title} characters.`);

        if (!genre) errors.push('Genre is required.');
        else if (Array.isArray(genres) && !genres.includes(genre)) errors.push(`Unknown genre "${genre}".`);

        let price = NaN;
        if (!priceText) errors.push('Price is required.');
        else if (!PRICE.test(priceText)) errors.push('Price must be a non-negative number with up to 2 decimals.');
        else {
            price = Number(priceText);
            if (price > LIMITS.maxPrice) errors.push(`Price must be at most ${LIMITS.maxPrice}.`);
        }

        return errors.length ? { errors } : { book: { author, title, genre, price } };
    }

    // Case-insensitive key used to spot the same book added twice.
    function bookKey(book) {
        return `${clean(book.author).toLowerCase()}\u0000${clean(book.title).toLowerCase()}`;
    }

    return { LIMITS, clean, validateBook, bookKey };
});
