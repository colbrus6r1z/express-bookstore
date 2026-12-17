/** Express app for bookstore. */


const express = require("express");
const path = require("path");
const app = express();

app.use(express.json());

const ExpressError = require("./expressError")
const bookRoutes = require("./routes/books");
const genreRoutes = require("./routes/genres");

app.use("/books", bookRoutes);
app.use("/genres", genreRoutes);
app.use("/vendor/axios", express.static(
  path.join(__dirname, "node_modules", "axios", "dist")
));
app.use(express.static(path.join(__dirname, "public")));

/** 404 handler */

app.use(function (req, res, next) {
  const err = new ExpressError("Not Found", 404);
  return next(err);
});


/** general error handler */

app.use(function(err, req, res, next) {
  res.status(err.status || 500);

  return res.json({
    error: err,
    message: err.message
  });
});


module.exports = app;
