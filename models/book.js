const db = require("../db");
const { Validator } = require("jsonschema");

const bookSchema = {
  type: "object",
  properties: {
    isbn: { type: "string" },
    amazon_url: { type: "string" },
    author: { type: "string" },
    language: { type: "string" },
    pages: { type: "integer" },
    publisher: { type: "string" },
    title: { type: "string" },
    year: { type: "integer" }
  },
  required: [
    "isbn",
    "amazon_url",
    "author",
    "language",
    "pages",
    "publisher",
    "title",
    "year"
  ],
  additionalProperties: false
};
const patchSchema = {
  type: "object",
  properties: Object.fromEntries(
    Object.entries(bookSchema.properties).filter(([field]) => field !== "isbn")
  ),
  minProperties: 1,
  additionalProperties: false
};
const bookValidator = new Validator();

function validateBook(data, schema = bookSchema) {
  const result = bookValidator.validate(data, schema);

  if (!result.valid) {
    const errors = result.errors.map(error =>
      `${error.property} ${error.message}`);
    throw { message: `Invalid book: ${errors.join("; ")}`, status: 400 };
  }
}

/** Collection of related methods for books. */

class Book {
  /** given an isbn, return book data with that isbn:
   *
   * => {isbn, amazon_url, author, language, pages, publisher, title, year}
   *
   **/

  static async findOne(isbn) {
    const bookRes = await db.query(
        `SELECT isbn,
                amazon_url,
                author,
                language,
                pages,
                publisher,
                title,
                year
            FROM books 
            WHERE isbn = $1`, [isbn]);

    if (bookRes.rows.length === 0) {
      throw { message: `There is no book with an isbn '${isbn}`, status: 404 }
    }

    return bookRes.rows[0];
  }

  /** Return array of book data:
   *
   * => [ {isbn, amazon_url, author, language,
   *       pages, publisher, title, year}, ... ]
   *
   * */

  static async findAll() {
    const booksRes = await db.query(
        `SELECT isbn,
                amazon_url,
                author,
                language,
                pages,
                publisher,
                title,
                year
            FROM books 
            ORDER BY title`);

    return booksRes.rows;
  }

  /** create book in database from data, return book data:
   *
   * {isbn, amazon_url, author, language, pages, publisher, title, year}
   *
   * => {isbn, amazon_url, author, language, pages, publisher, title, year}
   *
   * */

  static async create(data) {
     validateBook(data);

    const result = await db.query(
      `INSERT INTO books (
            isbn,
            amazon_url,
            author,
            language,
            pages,
            publisher,
            title,
            year) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
         RETURNING isbn,
                   amazon_url,
                   author,
                   language,
                   pages,
                   publisher,
                   title,
                   year`,
      [
        data.isbn,
        data.amazon_url,
        data.author,
        data.language,
        data.pages,
        data.publisher,
        data.title,
        data.year
      ]
    );

    return result.rows[0];
  }

  /** Update data with matching ID to data, return updated book.

   * {isbn, amazon_url, author, language, pages, publisher, title, year}
   *
   * => {isbn, amazon_url, author, language, pages, publisher, title, year}
   *
   * */

  static async update(isbn, data) {
     validateBook(data);

    const result = await db.query(
      `UPDATE books SET 
            amazon_url=($1),
            author=($2),
            language=($3),
            pages=($4),
            publisher=($5),
            title=($6),
            year=($7)
            WHERE isbn=$8
        RETURNING isbn,
                  amazon_url,
                  author,
                  language,
                  pages,
                  publisher,
                  title,
                  year`,
      [
        data.amazon_url,
        data.author,
        data.language,
        data.pages,
        data.publisher,
        data.title,
        data.year,
        isbn
      ]
    );

    if (result.rows.length === 0) {
      throw { message: `There is no book with an isbn '${isbn}`, status: 404 }
    }

    return result.rows[0];
  }

  /** Partially update mutable fields of a book, returning the updated book. */

  static async patch(isbn, data) {
    validateBook(data, patchSchema);

    const fields = Object.keys(data);
    const values = fields.map(field => data[field]);
    values.push(isbn);

    const result = await db.query(
      `UPDATE books SET ${fields.map((field, index) =>
        `${field} = $${index + 1}`).join(", ")}
       WHERE isbn = $${values.length}
       RETURNING isbn, amazon_url, author, language, pages, publisher, title, year`,
      values
    );

    if (result.rows.length === 0) {
      throw { message: `There is no book with an isbn '${isbn}`, status: 404 };
    }

    return result.rows[0];
  }

  /** remove book with matching isbn. Returns undefined. */

  static async remove(isbn) {
    const result = await db.query(
      `DELETE FROM books 
         WHERE isbn = $1 
         RETURNING isbn`,
        [isbn]);

    if (result.rows.length === 0) {
      throw { message: `There is no book with an isbn '${isbn}`, status: 404 }
    }
  }
}


module.exports = Book;
