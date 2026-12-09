// Safe initializer: creates data/attendance.xlsx only if needed.
// It does not overwrite an existing attendance workbook.
const { ensureAttendanceFile } = require("./routes/employee");
ensureAttendanceFile()
  .then(() => console.log("Attendance workbook is ready. Existing records were preserved."))
  .catch(error => { console.error("Unable to initialize attendance workbook:", error); process.exit(1); });
