async function loadEmployeeDetails() {
  try {
    const response = await fetch("/api/me", { credentials: "include" });
    const data = await response.json();
    if (!response.ok) { alert(data.message || "Please login first."); window.location.href = "login.html"; return; }
    const e = data.employee;
    document.getElementById("displayName").textContent = e.employeeName;
    document.getElementById("displayEmployeeId").textContent = e.employeeId;
    document.getElementById("displayEmployeeName").textContent = e.employeeName;
    document.getElementById("displayDepartment").textContent = e.organizationDepartment;
    document.getElementById("loginTime").textContent = data.loginTime || "Not Available";
    document.getElementById("logoutTime").textContent = "Not Logged Out";
    document.getElementById("attendanceStatus").textContent = data.attendanceStatus || "Logged In";
    document.getElementById("currentDate").textContent = data.loginDate || "--";
  } catch (error) { console.error(error); alert("Unable to load employee details. Check the server."); }
}
function updateCurrentTime() {
  document.getElementById("currentTime").textContent = new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });
}
async function employeeLogout() {
  if (!confirm("Are you sure you want to logout?")) return;
  const button = document.getElementById("logoutButton"); button.disabled = true;
  try {
    const response = await fetch("/api/logout", { method: "POST", credentials: "include" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Logout failed.");
    document.getElementById("logoutTime").textContent = data.logoutTime;
    document.getElementById("attendanceStatus").textContent = "Logged Out";
    alert(`Logout Successful!\nEmployee: ${data.employee}\nLogout Time: ${data.logoutTime}\nWorking Hours: ${data.workingHours}`);
    window.location.href = "login.html";
  } catch (error) { alert(error.message); button.disabled = false; }
}
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("logoutButton").addEventListener("click", employeeLogout);
  loadEmployeeDetails(); updateCurrentTime(); setInterval(updateCurrentTime, 1000);
});
