
const express = require("express");
const session = require("express-session");
const path = require("path");
const fs = require("fs");

const { router: employeeRouter, recordOnePmSnapshot } =
  require("./routes/employee");

const app = express();
const PORT = 3000;

// Create data folder if it does not exist
const dataFolder = path.join(__dirname, "data");

if (!fs.existsSync(dataFolder)) {
  fs.mkdirSync(dataFolder, { recursive: true });
}

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session configuration
app.use(
  session({
    secret: process.env.SESSION_SECRET || "zyra-solution-session-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: false, // Set true when deployed with HTTPS
      sameSite: "lax",
      maxAge: 12 * 60 * 60 * 1000 // 12 hours
    }
  })
);

// Serve frontend files
app.use(express.static(path.join(__dirname, "public")));

// Employee API routes
app.use("/api", employeeRouter);

// Home page
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// 1 PM attendance snapshot scheduler
let lastSnapshotDate = "";

function checkOnePmSnapshot() {
  const now = new Date();

  const indianTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(now);

  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(now);

  if (indianTime === "13:00" && lastSnapshotDate !== date) {
    lastSnapshotDate = date;

    recordOnePmSnapshot()
      .then(() => {
        console.log("1 PM attendance snapshot recorded:", date);
      })
      .catch((error) => {
        console.error("1 PM snapshot error:", error);
      });
  }
}

// Check every 10 seconds
setInterval(checkOnePmSnapshot, 10000);

// Start server
app.listen(PORT, () => {
  console.log("-----------------------------------");
  console.log("ZYRA SOLUTION Employee Management");
  console.log(`Server running at http://localhost:${PORT}`);
  console.log("1 PM snapshot scheduler is active.");
  console.log("-----------------------------------");
});
