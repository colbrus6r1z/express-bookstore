const bookForm = document.querySelector("#book-form");
const genreForm = document.querySelector("#genre-form");
const bookList = document.querySelector("#book-list");
const genreFilter = document.querySelector("#genre-filter");
const notice = document.querySelector("#notice");
const submitBook = document.querySelector("#submit-book");
const cancelEdit = document.querySelector("#cancel-edit");
const formHeading = document.querySelector("#form-heading");
const bookCount = document.querySelector("#book-count");
let books = [];
let genres = [];
let editingBook = null;

function showNotice(message, isError = false) {
  notice.textContent = message;
  notice.classList.toggle("error", isError);
  notice.classList.remove("hidden");
}

function errorMessage(error) {
  return error.response?.data?.message || error.message || "Something went wrong.";
}

function readBookForm() {
  const data = Object.fromEntries(new FormData(bookForm).entries());
  data.pages = Number(data.pages);
  data.year = Number(data.year);
  return data;
}

function updateGenreFilter() {
  const selected = genreFilter.value;
  genreFilter.replaceChildren(new Option("All genres", ""));
  for (const genre of genres) {
    genreFilter.add(new Option(genre.name, String(genre.id)));
  }
  genreFilter.value = selected;
}

function makeTag(text) {
  const tag = document.createElement("span");
  tag.className = "tag";
  tag.textContent = text;
  return tag;
}

function makeBookCard(book) {
  const card = document.createElement("article");
  card.className = "book-card";

  const top = document.createElement("div");
  top.className = "book-card-top";
  const info = document.createElement("div");
  const title = document.createElement("h3");
  title.textContent = book.title;
  const meta = document.createElement("p");
  meta.className = "book-meta";
  meta.textContent = `${book.author} · ${book.year} · ${book.pages} pages`;
  const isbn = document.createElement("p");
  isbn.className = "book-isbn";
  isbn.textContent = `ISBN ${book.isbn}`;
  info.append(title, meta, isbn);

  const actions = document.createElement("div");
  actions.className = "book-actions";
  const edit = document.createElement("button");
  edit.className = "button quiet";
  edit.type = "button";
  edit.textContent = "Edit";
  edit.addEventListener("click", () => beginEdit(book));
  const remove = document.createElement("button");
  remove.className = "button quiet";
  remove.type = "button";
  remove.textContent = "Delete";
  remove.addEventListener("click", () => deleteBook(book));
  actions.append(edit, remove);
  top.append(info, actions);
  card.append(top);

  const tags = document.createElement("div");
  tags.className = "tags";
  for (const genre of book.genres) tags.append(makeTag(genre.name));
  if (book.genres.length) card.append(tags);

  const editor = document.createElement("div");
  editor.className = "genre-editor";
  for (const genre of genres) {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = genre.id;
    checkbox.checked = book.genres.some(item => item.id === genre.id);
    label.append(checkbox, document.createTextNode(genre.name));
    editor.append(label);
  }
  card.append(editor);
  const saveGenres = document.createElement("button");
  saveGenres.className = "button secondary save-genres";
  saveGenres.type = "button";
  saveGenres.textContent = "Save genres";
  saveGenres.addEventListener("click", async () => {
    const selected = [...editor.querySelectorAll("input:checked")]
      .map(input => Number(input.value));
    try {
      await axios.put(`/books/${encodeURIComponent(book.isbn)}/genres`, {
        genres: selected
      });
      showNotice(`Genres updated for “${book.title}”.`);
      await loadBooks();
    } catch (error) {
      showNotice(errorMessage(error), true);
    }
  });
  card.append(saveGenres);
  return card;
}

function renderBooks() {
  const selectedGenre = genreFilter.value;
  const visible = selectedGenre
    ? books.filter(book => book.genres.some(genre => genre.id === Number(selectedGenre)))
    : books;
  bookCount.textContent = `(${visible.length})`;
  bookList.replaceChildren();
  if (!visible.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No books on this shelf yet. Add one to get started.";
    bookList.append(empty);
    return;
  }
  for (const book of visible) bookList.append(makeBookCard(book));
}

async function loadBooks() {
  const response = await axios.get("/books");
  books = await Promise.all(response.data.books.map(async book => {
    const result = await axios.get(`/books/${encodeURIComponent(book.isbn)}/genres`);
    return { ...book, genres: result.data.genres };
  }));
  renderBooks();
}

async function loadGenres() {
  const response = await axios.get("/genres");
  genres = response.data.genres;
  updateGenreFilter();
}

function beginEdit(book) {
  editingBook = book;
  for (const [key, value] of Object.entries(book)) {
    if (key in bookForm.elements && key !== "genres") {
      bookForm.elements[key].value = value;
    }
  }
  bookForm.elements.isbn.disabled = true;
  formHeading.textContent = "Edit book";
  submitBook.textContent = "Save changes";
  cancelEdit.classList.remove("hidden");
  bookForm.scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetBookForm() {
  editingBook = null;
  bookForm.reset();
  bookForm.elements.isbn.disabled = false;
  formHeading.textContent = "Add a book";
  submitBook.textContent = "Add book";
  cancelEdit.classList.add("hidden");
}

bookForm.addEventListener("submit", async event => {
  event.preventDefault();
  submitBook.disabled = true;
  try {
    const data = readBookForm();
    if (editingBook) {
      const patch = {};
      for (const [key, value] of Object.entries(data)) {
        if (key !== "isbn" && value !== editingBook[key]) patch[key] = value;
      }
      if (!Object.keys(patch).length) {
        showNotice("No changes to save.");
        return;
      }
      await axios.patch(`/books/${encodeURIComponent(editingBook.isbn)}`, patch);
      showNotice("Book updated.");
    } else {
      await axios.post("/books", data);
      showNotice("Book added to your shelf.");
    }
    resetBookForm();
    await loadBooks();
  } catch (error) {
    showNotice(errorMessage(error), true);
  } finally {
    submitBook.disabled = false;
  }
});

cancelEdit.addEventListener("click", resetBookForm);

genreForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = genreForm.querySelector("button");
  button.disabled = true;
  try {
    await axios.post("/genres", { name: new FormData(genreForm).get("name") });
    genreForm.reset();
    await loadGenres();
    renderBooks();
    showNotice("Genre created.");
  } catch (error) {
    showNotice(errorMessage(error), true);
  } finally {
    button.disabled = false;
  }
});

async function deleteBook(book) {
  if (!window.confirm(`Delete “${book.title}”?`)) return;
  try {
    await axios.delete(`/books/${encodeURIComponent(book.isbn)}`);
    if (editingBook?.isbn === book.isbn) resetBookForm();
    showNotice("Book deleted.");
    await loadBooks();
  } catch (error) {
    showNotice(errorMessage(error), true);
  }
}

genreFilter.addEventListener("change", renderBooks);

Promise.all([loadGenres(), loadBooks()])
  .catch(error => showNotice(errorMessage(error), true));
