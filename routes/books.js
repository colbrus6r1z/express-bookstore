const express = require("express");
const Book = require("../models/book");
const Genre = require("../models/genre");

const router = new express.Router();


/** GET / => {books: [book, ...]}  */

router.get("/", async function (req, res, next) {
  try {
    const books = await Book.findAll(req.query);
    return res.json({ books });
  } catch (err) {
    return next(err);
  }
});

router.get("/:isbn/genres", async function (req, res, next) {
  try {
    const genres = await Genre.findForBook(req.params.isbn);
    return res.json({ genres });
  } catch (err) {
    return next(err);
  }
});

router.put("/:isbn/genres", async function (req, res, next) {
  try {
    const validBody = req.body &&
      Array.isArray(req.body.genres) &&
      req.body.genres.every(id => Number.isInteger(id) && id > 0) &&
      new Set(req.body.genres).size === req.body.genres.length &&
      Object.keys(req.body).length === 1;
    if (!validBody) {
      return res.status(400).json({
        message: "genres must be an array of unique positive integer IDs"
      });
    }

    const genres = await Genre.replaceForBook(req.params.isbn, req.body.genres);
    return res.json({ genres });
  } catch (err) {
    return next(err);
  }
});

/** GET /[id]  => {book: book} */

router.get("/:id", async function (req, res, next) {
  try {
    const book = await Book.findOne(req.params.id);
    return res.json({ book });
  } catch (err) {
    return next(err);
  }
});

/** POST /   bookData => {book: newBook}  */

router.post("/", async function (req, res, next) {
  try {
    const book = await Book.create(req.body);
    return res.status(201).json({ book });
  } catch (err) {
    return next(err);
  }
});

/** PUT /[isbn]   bookData => {book: updatedBook}  */

router.put("/:isbn", async function (req, res, next) {
  try {
    const book = await Book.update(req.params.isbn, req.body);
    return res.json({ book });
  } catch (err) {
    return next(err);
  }
});

router.patch("/:isbn", async function (req, res, next) {
  try {
    const book = await Book.patch(req.params.isbn, req.body);
    return res.json({ book });
  } catch (err) {
    return next(err);
  }
});

/** DELETE /[isbn]   => {message: "Book deleted"} */

router.delete("/:isbn", async function (req, res, next) {
  try {
    await Book.remove(req.params.isbn);
    return res.json({ message: "Book deleted" });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
