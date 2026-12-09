document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("loginForm");
  if (!form) return;
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const button = document.getElementById("loginButton");
    const message = document.getElementById("loginMessage");
    const payload = {
      employeeId: document.getElementById("employeeId").value.trim(),
      employeeName: document.getElementById("employeeName").value.trim(),
      organizationDepartment: document.getElementById("organizationDepartment").value
    };
    if (!payload.employeeId || !payload.employeeName || !payload.organizationDepartment) {
      message.textContent = "Please fill in all fields."; return;
    }
    button.disabled = true; button.textContent = "LOGGING IN..."; message.textContent = "";
    try {
      const response = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Login failed.");
      window.location.href = "dashboard.html";
    } catch (error) {
      message.textContent = error.message;
      button.disabled = false; button.textContent = "LOGIN";
    }
  });
});
