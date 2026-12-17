const express = require("express");
const { Validator } = require("jsonschema");
const Genre = require("../models/genre");

const router = new express.Router();
const validator = new Validator();
const genreSchema = {
  type: "object",
  properties: { name: { type: "string", minLength: 1 } },
  required: ["name"],
  additionalProperties: false
};

router.get("/", async function (req, res, next) {
  try {
    const genres = await Genre.findAll();
    return res.json({ genres });
  } catch (err) {
    return next(err);
  }
});

router.post("/", async function (req, res, next) {
  try {
    const result = validator.validate(req.body, genreSchema);
    if (!result.valid) {
      const errors = result.errors.map(error =>
        `${error.property} ${error.message}`);
      return res.status(400).json({
        message: `Invalid genre: ${errors.join("; ")}`
      });
    }

    const genre = await Genre.create(req.body.name);
    return res.status(201).json({ genre });
  } catch (err) {
    return next(err);
  }
});

router.get("/:id/books", async function (req, res, next) {
  try {
    const books = await Genre.findBooks(req.params.id);
    return res.json({ books });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
