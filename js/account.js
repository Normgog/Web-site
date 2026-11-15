(function () {
  "use strict";
  let submitting = false;
  let formError = "";

  function render() {
    const session = window.ShopSession.state();
    const waiting = session.status === "restoring" || session.status === "authenticating";
    document.getElementById("account-forms").hidden = waiting || session.status !== "guest";
    document.getElementById("account-profile").hidden = session.status !== "authenticated";
    document.getElementById("account-recovery").hidden = session.status !== "unavailable";
    const status = document.getElementById("account-status");
    status.textContent = waiting ? "Checking your account…" : formError || session.error;
    status.classList.toggle("error", Boolean(formError || session.error));
    document.getElementById("account-email").textContent = session.user?.email || "";
  }

  function selectTab(name) {
    formError = "";
    for (const tab of ["login", "register"]) {
      document.getElementById(`${tab}-tab`).setAttribute("aria-selected", String(tab === name));
      document.getElementById(`${tab}-tab`).tabIndex = tab === name ? 0 : -1;
      document.getElementById(`${tab}-panel`).hidden = tab !== name;
    }
    render();
  }

  async function submit(event, action) {
    event.preventDefault();
    if (submitting) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    submitting = true;
    formError = "";
    form.querySelector('button[type="submit"]').disabled = true;
    try {
      const data = new FormData(form);
      await window.ShopSession[action]({ email: data.get("email").trim(), password: data.get("password") });
      form.reset();
      const target = new URLSearchParams(window.location.search).get("return");
      window.location.replace(window.ShopSession.safeReturn(target));
    } catch (failure) {
      formError = failure.message;
      render();
    } finally {
      submitting = false;
      form.querySelector('button[type="submit"]').disabled = false;
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("login-tab").addEventListener("click", () => selectTab("login"));
    document.getElementById("register-tab").addEventListener("click", () => selectTab("register"));
    document.querySelector(".account-tabs").addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      const next = document.getElementById("login-tab").getAttribute("aria-selected") === "true" ? "register" : "login";
      selectTab(next);
      document.getElementById(`${next}-tab`).focus();
    });
    const password = document.getElementById("register-password");
    const confirm = document.getElementById("register-confirm");
    function validateConfirmation() {
      confirm.setCustomValidity(confirm.value && confirm.value !== password.value ? "Passwords do not match." : "");
    }
    confirm.addEventListener("input", validateConfirmation);
    password.addEventListener("input", validateConfirmation);
    document.getElementById("login-form").addEventListener("submit", event => submit(event, "login"));
    document.getElementById("register-form").addEventListener("submit", event => submit(event, "register"));
    for (const id of ["sign-out", "session-reset"]) document.getElementById(id).addEventListener("click", () => {
      formError = "";
      document.querySelectorAll(".account-form").forEach(form => form.reset());
      window.ShopSession.logout();
    });
    document.getElementById("session-retry").addEventListener("click", () => window.ShopSession.retry());
    window.addEventListener("shop:session-change", render);
    window.ShopSession.ready().then(render);
    selectTab("login");
  });
})();
