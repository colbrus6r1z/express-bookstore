const db = require("../db");

class Genre {
  static async findAll() {
    const result = await db.query(
      "SELECT id, name FROM genres ORDER BY name"
    );

    return result.rows;
  }

  static async create(name) {
    const normalizedName = name.trim();
    if (!normalizedName) {
      throw { message: "Genre name cannot be empty", status: 400 };
    }

    try {
      const result = await db.query(
        "INSERT INTO genres (name) VALUES ($1) RETURNING id, name",
        [normalizedName]
      );
      return result.rows[0];
    } catch (error) {
      if (error.code === "23505") {
        throw { message: `Genre '${normalizedName}' already exists`, status: 409 };
      }
      throw error;
    }
  }

  static async findForBook(isbn) {
    const book = await db.query("SELECT isbn FROM books WHERE isbn = $1", [isbn]);
    if (book.rows.length === 0) {
      throw { message: `There is no book with an isbn '${isbn}`, status: 404 };
    }

    const result = await db.query(
      `SELECT genres.id, genres.name
       FROM genres
       JOIN book_genres ON book_genres.genre_id = genres.id
       WHERE book_genres.book_isbn = $1
       ORDER BY genres.name`,
      [isbn]
    );
    return result.rows;
  }

  static async replaceForBook(isbn, genreIds) {
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      const book = await client.query("SELECT isbn FROM books WHERE isbn = $1", [isbn]);
      if (book.rows.length === 0) {
        throw { message: `There is no book with an isbn '${isbn}`, status: 404 };
      }

      const genres = genreIds.length
        ? await client.query("SELECT id FROM genres WHERE id = ANY($1::int[])", [genreIds])
        : { rows: [] };
      if (genres.rows.length !== genreIds.length) {
        throw { message: "One or more genre IDs do not exist", status: 400 };
      }

      await client.query("DELETE FROM book_genres WHERE book_isbn = $1", [isbn]);
      for (const genreId of genreIds) {
        await client.query(
          "INSERT INTO book_genres (book_isbn, genre_id) VALUES ($1, $2)",
          [isbn, genreId]
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    return this.findForBook(isbn);
  }

  static async findBooks(id) {
    const genreId = Number(id);
    if (!Number.isSafeInteger(genreId) || genreId < 1) {
      throw { message: "Genre ID must be a positive integer", status: 400 };
    }

    const genre = await db.query("SELECT id FROM genres WHERE id = $1", [genreId]);
    if (genre.rows.length === 0) {
      throw { message: `There is no genre with an id '${id}'`, status: 404 };
    }

    const result = await db.query(
      `SELECT books.isbn, books.amazon_url, books.author, books.language,
              books.pages, books.publisher, books.title, books.year
       FROM books
       JOIN book_genres ON book_genres.book_isbn = books.isbn
       WHERE book_genres.genre_id = $1
       ORDER BY books.title`,
      [genreId]
    );
    return result.rows;
  }
}

module.exports = Genre;
