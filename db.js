/** Database config for database. */


const { Pool } = require("pg");
const {DB_URI} = require("./config");

const db = new Pool({
  connectionString: DB_URI
});

module.exports = db;
