// logger.js
// I am using winston here because it lets me write logs in JSON format
// which makes it easier to search through logs later
// console.log works fine for small projects but winston gives more control

const winston = require("winston");

// this creates a logger that prints to the console
// in production you would probably also write logs to a file
const logger = winston.createLogger({
  // log level: in development show everything, in production only show important stuff
  level: process.env.NODE_ENV === "production" ? "info" : "debug",

  // format: combine timestamp + JSON so each log line looks like
  // { "level": "info", "message": "Server started", "timestamp": "2026-04-13T..." }
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),

  // where to send the logs - just the console for now
  transports: [
    new winston.transports.Console()
  ]
});

module.exports = logger;
