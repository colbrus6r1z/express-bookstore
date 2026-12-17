process.env.NODE_ENV = "test";

const assert = require("node:assert/strict");
const { after, beforeEach, describe, it } = require("node:test");
const request = require("supertest");
const app = require("../app");
const Book = require("../models/book");
const db = require("../db");

const validBook = {
  isbn: "9780132350884",
  amazon_url: "https://example.com/books/9780132350884",
  author: "Robert C. Martin",
  language: "English",
  pages: 464,
  publisher: "Prentice Hall",
  title: "Clean Code",
  year: 2008
};

function makeBook(overrides = {}) {
  return { ...validBook, ...overrides };
}

describe("book routes", () => {
  beforeEach(async () => {
    await db.query("TRUNCATE books, genres RESTART IDENTITY CASCADE");
  });

  after(async () => {
    await db.query("TRUNCATE books, genres RESTART IDENTITY CASCADE");
    await db.end();
  });

  it("GET /books returns all books", async () => {
    const book = await Book.create(makeBook());

    const response = await request(app).get("/books");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { books: [book] });
  });

  it("GET /books/:isbn returns one book", async () => {
    const book = await Book.create(makeBook());

    const response = await request(app).get(`/books/${book.isbn}`);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { book });
  });

  it("GET /books/:isbn returns 404 for an unknown ISBN", async () => {
    const response = await request(app).get("/books/unknown");

    assert.equal(response.status, 404);
    assert.match(response.body.message, /There is no book/);
  });

  it("POST /books creates and returns a book", async () => {
    const response = await request(app).post("/books").send(makeBook());

    assert.equal(response.status, 201);
    assert.deepEqual(response.body, { book: makeBook() });
  });

  it("POST /books reports all schema validation errors", async () => {
    const response = await request(app).post("/books").send({
      isbn: validBook.isbn,
      pages: "many",
      year: "old",
      unexpected: true
    });

    assert.equal(response.status, 400);
    for (const field of [
      "pages",
      "year",
      "amazon_url",
      "author",
      "language",
      "publisher",
      "title",
      "unexpected"
    ]) {
      assert.match(response.body.message, new RegExp(field));
    }
  });

  it("PUT /books/:isbn updates and returns a book", async () => {
    await Book.create(makeBook());
    const updatedBook = makeBook({ title: "Clean Code (Updated)", year: 2009 });

    const response = await request(app)
      .put(`/books/${validBook.isbn}`)
      .send(updatedBook);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { book: updatedBook });
  });

  it("PUT /books/:isbn reports all schema validation errors", async () => {
    const response = await request(app)
      .put(`/books/${validBook.isbn}`)
      .send({ ...makeBook(), pages: "many", year: "old", unexpected: true });

    assert.equal(response.status, 400);
    assert.match(response.body.message, /pages/);
    assert.match(response.body.message, /year/);
    assert.match(response.body.message, /unexpected/);
  });

  it("PUT /books/:isbn returns 404 for an unknown ISBN", async () => {
    const response = await request(app)
      .put("/books/unknown")
      .send(makeBook({ isbn: "unknown" }));

    assert.equal(response.status, 404);
    assert.match(response.body.message, /There is no book/);
  });

  it("PATCH /books/:isbn updates only the supplied fields", async () => {
    const original = await Book.create(makeBook());

    const response = await request(app)
      .patch(`/books/${original.isbn}`)
      .send({ title: "Clean Code, Revised" });

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.book, {
      ...original,
      title: "Clean Code, Revised"
    });
  });

  it("Book.patch rejects empty and invalid partial updates", async () => {
    const original = await Book.create(makeBook());

    await assert.rejects(
      Book.patch(original.isbn, {}),
      error => error.status === 400 && /minimum property length of 1/.test(error.message)
    );
    await assert.rejects(
      Book.patch(original.isbn, { pages: "many" }),
      error => error.status === 400 && /pages/.test(error.message)
    );
    await assert.rejects(
      Book.patch(original.isbn, { isbn: "9780132350885" }),
      error => error.status === 400 && /isbn/.test(error.message)
    );
  });

  it("Book.patch only writes the supplied fields", async () => {
    const originalQuery = db.query;
    let query;
    db.query = async (sql, values) => {
      query = { sql, values };
      return { rows: [makeBook({ title: "Unit test title" })] };
    };

    try {
      const updated = await Book.patch(validBook.isbn, {
        title: "Unit test title"
      });

      assert.equal(updated.title, "Unit test title");
      assert.match(query.sql, /SET title = \$1/);
      assert.deepEqual(query.values, ["Unit test title", validBook.isbn]);
    } finally {
      db.query = originalQuery;
    }
  });

  it("PATCH /books/:isbn returns 404 when the book does not exist", async () => {
    const response = await request(app)
      .patch("/books/unknown")
      .send({ title: "Unknown" });

    assert.equal(response.status, 404);
    assert.match(response.body.message, /There is no book/);
  });

  it("DELETE /books/:isbn deletes a book", async () => {
    await Book.create(makeBook());

    const response = await request(app).delete(`/books/${validBook.isbn}`);
    const remaining = await db.query("SELECT isbn FROM books");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { message: "Book deleted" });
    assert.equal(remaining.rows.length, 0);
  });

  it("DELETE /books/:isbn returns 404 for an unknown ISBN", async () => {
    const response = await request(app).delete("/books/unknown");

    assert.equal(response.status, 404);
    assert.match(response.body.message, /There is no book/);
  });

  it("genres can be assigned to books and queried from either side", async () => {
    const book = await Book.create(makeBook());
    const secondBook = await Book.create(makeBook({
      isbn: "9780132350885",
      title: "Another Clean Code"
    }));
    const fantasy = (await request(app)
      .post("/genres")
      .send({ name: "Fantasy" })).body.genre;
    const classics = (await request(app)
      .post("/genres")
      .send({ name: "Classics" })).body.genre;

    const genreList = await request(app).get("/genres");
    const assigned = await request(app)
      .put(`/books/${book.isbn}/genres`)
      .send({ genres: [fantasy.id, classics.id] });
    const genreBooks = await request(app).get(`/genres/${fantasy.id}/books`);
    const secondBookGenres = await request(app)
      .get(`/books/${secondBook.isbn}/genres`);

    assert.equal(assigned.status, 200);
    assert.deepEqual(assigned.body.genres.map(genre => genre.name), [
      "Classics",
      "Fantasy"
    ]);
    assert.deepEqual(genreList.body.genres.map(genre => genre.name), [
      "Classics",
      "Fantasy"
    ]);
    assert.deepEqual(genreBooks.body.books.map(item => item.isbn), [book.isbn]);
    assert.deepEqual(secondBookGenres.body, { genres: [] });

    const cleared = await request(app)
      .put(`/books/${book.isbn}/genres`)
      .send({ genres: [] });
    assert.deepEqual(cleared.body, { genres: [] });
  });

  it("rejects unknown genre IDs without changing existing associations", async () => {
    const book = await Book.create(makeBook());
    const genre = (await request(app)
      .post("/genres")
      .send({ name: "Mystery" })).body.genre;
    await request(app)
      .put(`/books/${book.isbn}/genres`)
      .send({ genres: [genre.id] });

    const response = await request(app)
      .put(`/books/${book.isbn}/genres`)
      .send({ genres: [genre.id, 99999] });
    const remaining = await request(app).get(`/books/${book.isbn}/genres`);

    assert.equal(response.status, 400);
    assert.deepEqual(remaining.body.genres.map(item => item.id), [genre.id]);
  });

  it("rejects malformed genre associations and IDs", async () => {
    const book = await Book.create(makeBook());
    const invalidBody = await request(app)
      .put(`/books/${book.isbn}/genres`)
      .send({ genres: ["not-an-id"] });
    const invalidGenreId = await request(app).get("/genres/not-an-id/books");

    assert.equal(invalidBody.status, 400);
    assert.equal(invalidGenreId.status, 400);
  });

  it("POST /genres validates names and reports duplicates", async () => {
    await request(app).post("/genres").send({ name: "History" });

    const duplicate = await request(app)
      .post("/genres")
      .send({ name: "History" });
    const invalid = await request(app)
      .post("/genres")
      .send({ unexpected: true });

    assert.equal(duplicate.status, 409);
    assert.equal(invalid.status, 400);
    assert.match(invalid.body.message, /name/);
  });

  it("GET /genres/:id/books returns 404 for an unknown genre", async () => {
    const response = await request(app).get("/genres/99999/books");

    assert.equal(response.status, 404);
    assert.match(response.body.message, /There is no genre/);
  });

  it("GET / serves the Axios-powered frontend", async () => {
    const response = await request(app).get("/");

    assert.equal(response.status, 200);
    assert.match(response.text, /Book Nook/);
    assert.match(response.text, /\/vendor\/axios\/axios\.min\.js/);
  });
});
