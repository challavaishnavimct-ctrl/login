const express = require("express");
const ExcelJS = require("exceljs");
const fs = require("fs");
const path = require("path");
const router = express.Router();

const EMPLOYEE_FILE = path.join(__dirname, "..", "employee_details.xlsx");
const ATTENDANCE_FILE = path.join(__dirname, "..", "data", "attendance.xlsx");
const TIME_ZONE = "Asia/Kolkata";
const DEPARTMENTS = ["Technical", "Finance", "Operations", "Human Resources", "Project Management", "Director", "CEO", "Audit", "Sales and Marketing", "Social Media"];

function normalizeText(value) { return String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase(); }
function normalizeDepartment(value) {
  const v = normalizeText(value).replace(/[()]/g, " ").replace(/\s+/g, " ").trim();
  const aliases = {
    "human resources hr": "human resources",
    "hr": "human resources",
    "sales marketing": "sales and marketing",
    "sales & marketing": "sales and marketing"
  };
  return aliases[v] || v;
}
function getIndianDateTime() {
  const now = new Date();
  return {
    date: new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now),
    time: new Intl.DateTimeFormat("en-IN", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).format(now),
    timestamp: now
  };
}
function cellText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object" && value.text) return String(value.text).trim();
  return String(value).trim();
}
function findHeader(headers, candidates) {
  return headers.findIndex(h => candidates.includes(normalizeText(h)));
}

async function readRegisteredEmployees() {
  if (!fs.existsSync(EMPLOYEE_FILE)) throw new Error("employee_details.xlsx was not found in the project root folder.");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(EMPLOYEE_FILE);
  const ws = wb.getWorksheet("Form responses 1") || wb.worksheets[0];
  if (!ws || ws.rowCount < 2) return [];
  const headers = ws.getRow(1).values.slice(1).map(cellText);
  const nameCol = findHeader(headers, ["employee name", "name"]);
  const idCol = findHeader(headers, ["employee id", "employee id.", "id"]);
  const deptCol = findHeader(headers, ["department", "organization department", "organization"]);
  if (nameCol < 0 || idCol < 0 || deptCol < 0) {
    throw new Error("Employee Excel must contain Employee Name, Employee ID and Department columns.");
  }
  const employees = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const values = row.values.slice(1);
    const rawId = values[idCol];
    const employeeId = typeof rawId === "number" ? String(Math.trunc(rawId)) : cellText(rawId);
    const employeeName = cellText(values[nameCol]);
    const organizationDepartment = cellText(values[deptCol]);
    if (employeeId && employeeName && organizationDepartment) {
      employees.push({ employeeId, employeeName, organizationDepartment });
    }
  });
  return employees;
}

async function getAttendanceWorkbook() {
  const folder = path.dirname(ATTENDANCE_FILE);
  if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });
  const wb = new ExcelJS.Workbook();
  if (fs.existsSync(ATTENDANCE_FILE) && fs.statSync(ATTENDANCE_FILE).size > 0) {
    await wb.xlsx.readFile(ATTENDANCE_FILE);
  }
  let attendance = wb.getWorksheet("Attendance");
  if (!attendance) {
    attendance = wb.addWorksheet("Attendance");
    attendance.addRow(["Employee ID", "Employee Name", "Department", "Login Date", "Login Time", "Login Timestamp", "1 PM Status", "Logout Date", "Logout Time", "Working Hours", "Status"]);
    attendance.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    attendance.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF54258A" } };
    attendance.views = [{ state: "frozen", ySplit: 1 }];
    attendance.autoFilter = "A1:K1";
    [18, 25, 24, 16, 16, 26, 20, 16, 16, 16, 18].forEach((w, i) => attendance.getColumn(i + 1).width = w);
  }
  let snapshot = wb.getWorksheet("1 PM Snapshot");
  if (!snapshot) {
    snapshot = wb.addWorksheet("1 PM Snapshot");
    snapshot.addRow(["Employee ID", "Employee Name", "Department", "Date", "Snapshot Time", "Status"]);
    snapshot.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    snapshot.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF54258A" } };
    snapshot.views = [{ state: "frozen", ySplit: 1 }];
    snapshot.autoFilter = "A1:F1";
    [18, 25, 24, 16, 18, 18].forEach((w, i) => snapshot.getColumn(i + 1).width = w);
  }
  return wb;
}
async function saveAttendanceWorkbook(wb) { await wb.xlsx.writeFile(ATTENDANCE_FILE); }
async function ensureAttendanceFile() { const wb = await getAttendanceWorkbook(); await saveAttendanceWorkbook(wb); }

router.get("/departments", (req, res) => res.json({ departments: DEPARTMENTS }));

router.post("/login", async (req, res) => {
  try {
    const employeeId = String(req.body.employeeId || "").trim();
    const employeeName = String(req.body.employeeName || "").trim();
    const organizationDepartment = String(req.body.organizationDepartment || "").trim();
    if (!employeeId || !employeeName || !organizationDepartment) return res.status(400).json({ message: "Please enter Employee ID, Employee Name and Department." });
    if (!DEPARTMENTS.some(d => normalizeDepartment(d) === normalizeDepartment(organizationDepartment))) return res.status(400).json({ message: "Please select a valid department." });
    if (req.session.employee) return res.status(409).json({ message: "An employee is already logged in in this browser. Please logout first." });

    const employees = await readRegisteredEmployees();
    const employee = employees.find(e => normalizeText(e.employeeId) === normalizeText(employeeId) && normalizeText(e.employeeName) === normalizeText(employeeName) && normalizeDepartment(e.organizationDepartment) === normalizeDepartment(organizationDepartment));
    if (!employee) return res.status(401).json({ message: "Employee details not found in employee_details.xlsx. Check Employee ID, Name and Department." });

    const wb = await getAttendanceWorkbook();
    const sheet = wb.getWorksheet("Attendance");
    let active = false;
    sheet.eachRow((row, n) => { if (n > 1 && normalizeText(row.getCell(1).value) === normalizeText(employee.employeeId) && !row.getCell(8).value) active = true; });
    if (active) return res.status(409).json({ message: "This employee already has an active login. Please logout first." });

    const current = getIndianDateTime();
    const newRow = sheet.addRow([employee.employeeId, employee.employeeName, employee.organizationDepartment, current.date, current.time, current.timestamp.toISOString(), "Waiting for 1 PM check", "", "", "", "Logged In"]);
    await saveAttendanceWorkbook(wb);
    req.session.employee = employee;
    req.session.attendanceRow = newRow.number;
    req.session.loginTime = current.time;
    req.session.loginDate = current.date;
    req.session.loginTimestamp = current.timestamp.toISOString();
    req.session.save(err => {
      if (err) return res.status(500).json({ message: "Attendance saved, but session could not be created. Please try again." });
      res.json({ message: "Login successful.", employee, loginDate: current.date, loginTime: current.time });
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: error.message || "Login failed. Please try again." });
  }
});

router.get("/me", (req, res) => {
  if (!req.session.employee) return res.status(401).json({ message: "Please login first." });
  res.json({ employee: req.session.employee, loginDate: req.session.loginDate, loginTime: req.session.loginTime, attendanceStatus: "Logged In" });
});

router.post("/logout", async (req, res) => {
  try {
    if (!req.session.employee) return res.status(401).json({ message: "No active employee session." });
    const employee = req.session.employee;
    const rowNumber = req.session.attendanceRow;
    const wb = await getAttendanceWorkbook();
    const sheet = wb.getWorksheet("Attendance");
    const row = sheet.getRow(rowNumber);
    if (!row.getCell(8).value) {
      const current = getIndianDateTime();
      const start = new Date(req.session.loginTimestamp || row.getCell(6).value);
      const hours = Math.max(0, (current.timestamp - start) / 3600000);
      const workingHours = Number(hours.toFixed(2));
      row.getCell(8).value = current.date;
      row.getCell(9).value = current.time;
      row.getCell(10).value = workingHours;
      row.getCell(11).value = "Logged Out";
      await saveAttendanceWorkbook(wb);
      req.session.destroy(err => {
        if (err) return res.status(500).json({ message: "Attendance saved, but session cleanup failed." });
        res.json({ message: "Logout successful.", employee: employee.employeeName, logoutDate: current.date, logoutTime: current.time, workingHours });
      });
    } else return res.status(400).json({ message: "Employee is already logged out." });
  } catch (error) {
    console.error("Logout error:", error);
    res.status(500).json({ message: "Unable to process logout." });
  }
});

async function recordOnePmSnapshot() {
  const wb = await getAttendanceWorkbook();
  const attendance = wb.getWorksheet("Attendance");
  const snapshot = wb.getWorksheet("1 PM Snapshot");
  const current = getIndianDateTime();
  const seen = new Set();
  snapshot.eachRow((row, n) => { if (n > 1 && String(row.getCell(4).value) === current.date) seen.add(String(row.getCell(1).value)); });
  const recorded = [];
  attendance.eachRow((row, n) => {
    if (n === 1) return;
    const id = String(row.getCell(1).value || "");
    if (String(row.getCell(4).value) === current.date && !row.getCell(8).value && id && !seen.has(id)) {
      snapshot.addRow([id, row.getCell(2).value, row.getCell(3).value, current.date, "01:00 PM", "Logged In"]);
      row.getCell(7).value = "Logged In";
      seen.add(id);
      recorded.push(id);
    }
  });
  await saveAttendanceWorkbook(wb);
  console.log("1 PM attendance snapshot saved:", recorded);
  return recorded;
}

module.exports = { router, recordOnePmSnapshot, ensureAttendanceFile };
