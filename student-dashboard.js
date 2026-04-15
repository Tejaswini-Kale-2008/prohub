// student-dashboard.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.2/firebase-auth.js";
import {
  getFirestore, collection, addDoc, getDocs,
  query, where, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.7.2/firebase-firestore.js";

const app = initializeApp({
  apiKey: "AIzaSyAxpHtTopC7tmwyWpOc0pCilGIrKpXl_Vg",
  authDomain: "sumbmigo.firebaseapp.com",
  projectId: "sumbmigo",
  storageBucket: "sumbmigo.firebasestorage.app",
  messagingSenderId: "417658413866",
  appId: "1:417658413866:web:70cd41189bf7667a77f453"
});
const auth = getAuth(app);
const db = getFirestore(app);

/* ── Session guard ── */
const session = JSON.parse(localStorage.getItem("projecthub_session") || "null");
if (!session || session.role !== "student") {
  localStorage.removeItem("projecthub_session");
  location.href = "auth.html";
}

/* ── Safe init — works whether DOM is ready or not ── */
function init() {
  /* Header */
  const userNameEl = document.getElementById("userName");
  if (userNameEl) userNameEl.textContent = "Welcome, " + (session.name || session.email);

  /* Profile page */
  setText("profileName",  session.name  || "—");
  setText("profileEmail", session.email || "—");
  setText("profileRole",  "Student");
  setText("profileDate",  new Date(session.loginTime).toLocaleDateString());

  /* Logout */
  const logoutBtn = document.getElementById("logoutBtn");
  if (logoutBtn) {
    logoutBtn.onclick = function() {
      localStorage.removeItem("projecthub_session");
      location.href = "auth.html";
    };
  }

  /* Sidebar navigation */
  document.querySelectorAll(".nav-item").forEach(function(item) {
    item.onclick = function(e) {
      e.preventDefault();
      document.querySelectorAll(".nav-item").forEach(function(n) { n.classList.remove("active"); });
      item.classList.add("active");
      const pg = item.getAttribute("data-page");
      setText("pageTitle", item.textContent.trim());
      document.querySelectorAll(".page-content").forEach(function(p) { p.classList.remove("active"); });
      const target = document.getElementById(pg);
      if (target) target.classList.add("active");
      if (pg === "assignments") loadAssignments();
      if (pg === "submissions") loadSubmissions();
      if (pg === "grades")      loadGrades();
    };
  });

  /* File picker label */
  const fileInput = document.getElementById("projectFile");
  if (fileInput) {
    fileInput.onchange = function() {
      const info = document.getElementById("fileInfo");
      if (info && this.files.length) {
        info.textContent = "Selected: " + this.files[0].name + " (" + (this.files[0].size / 1024).toFixed(1) + " KB)";
        info.style.color = "#22c55e";
      }
    };
  }

  /* Submit form */
  const submitForm = document.getElementById("submitForm");
  if (submitForm) {
    submitForm.onsubmit = function(e) {
      e.preventDefault();
      submitProject();
    };
  }

  /* Load initial data */
  loadDashboardStats();
  loadAssignments();

  injectStyles();
}

/* Run init safely */
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

/* ════════════════════════════════
   FUNCTIONS
════════════════════════════════ */

let globalAssignments = [];

async function submitProject() {
  const nameVal = document.getElementById("projectName");
  const descVal = document.getElementById("projectDescription");
  const fileVal = document.getElementById("projectFile");
  const assignVal = document.getElementById("projectAssignment");
  const btn     = document.querySelector("#submitForm button[type='submit']");

  if (!nameVal || !descVal || !fileVal || !assignVal) return;
  const name = nameVal.value.trim();
  const desc = descVal.value.trim();
  const file = fileVal.files[0];
  const assignId = assignVal.value;

  if (!name || !desc || !file || !assignId) {
    alert("Please fill all fields, select an assignment, and choose a file.");
    return;
  }

  const selectedA = globalAssignments.find(function(a) { return a.id === assignId; });
  if (!selectedA) {
    alert("Invalid assignment selected.");
    return;
  }

  btn.disabled    = true;
  btn.textContent = "Submitting…";

  const reader = new FileReader();
  reader.onload = async function(ev) {
    try {
      await addDoc(collection(db, "submissions"), {
        assignmentId: selectedA.id,
        teacherId:    selectedA.teacherId,
        projectName: name,
        description: desc,
        fileName:    file.name,
        fileData:    ev.target.result,
        studentId:   session.uid,
        studentName: session.name || session.email,
        submittedAt: serverTimestamp(),
        grade:       null,
        feedback:    ""
      });
      document.getElementById("submitForm").reset();
      const info = document.getElementById("fileInfo");
      if (info) info.textContent = "";
      btn.disabled    = false;
      btn.textContent = "Submit Project";
      showToast("✅ Project submitted successfully!");
      loadDashboardStats();
      loadSubmissions();
    } catch (err) {
      alert("Error saving: " + err.message);
      btn.disabled    = false;
      btn.textContent = "Submit Project";
    }
  };
  reader.readAsDataURL(file);
}

async function loadDashboardStats() {
  try {
    const aSnap = await getDocs(collection(db, "assignments"));
    const sSnap = await getDocs(query(collection(db, "submissions"), where("studentId", "==", session.uid)));
    const subs  = sSnap.docs.map(function(d) { return d.data(); });
    const graded = subs.filter(function(s) { return s.grade != null; });
    const avg    = graded.length
      ? (graded.reduce(function(a, b) { return a + b.grade; }, 0) / graded.length).toFixed(1)
      : null;

    setText("assignmentCount", aSnap.size);
    setText("submissionCount", subs.length);
    setText("averageGrade",    avg ? avg + " ★" : "—");
    setText("pendingCount",    subs.filter(function(s) { return s.grade == null; }).length);
  } catch(e) { console.error("Stats error:", e); }
}

async function loadAssignments() {
  const list = document.getElementById("assignmentsList");
  const select = document.getElementById("projectAssignment");
  if (!list) return;
  list.innerHTML = "<p class='empty-message'>Loading…</p>";
  
  if (select) select.innerHTML = '<option value="">Loading...</option>';

  try {
    const snap = await getDocs(query(collection(db, "assignments"), orderBy("createdAt", "desc")));
    if (!snap.size) { 
      list.innerHTML = "<p class='empty-message'>No assignments available yet.</p>"; 
      if (select) select.innerHTML = '<option value="">No assignments available</option>';
      return; 
    }
    
    globalAssignments = snap.docs.map(function(d) { return { id: d.id, ...d.data() }; });
    
    if (select) {
      select.innerHTML = '<option value="">Select an Assignment</option>' + 
        globalAssignments.map(function(a) { return '<option value="' + a.id + '">' + a.title + '</option>'; }).join("");
    }

    list.innerHTML = globalAssignments.map(function(a) {
      return "<div class='item-card'>" +
        "<h3>" + a.title + "</h3>" +
        "<p>" + a.description + "</p>" +
        "<p><strong>Deadline:</strong> " + (a.deadline ? new Date(a.deadline).toLocaleString() : "—") + "</p>" +
        "<p><strong>Points:</strong> " + (a.points || 100) + " &nbsp;|&nbsp; <strong>By:</strong> " + (a.teacherName || "Teacher") + "</p>" +
        "</div>";
    }).join("");
  } catch(e) { list.innerHTML = "<p class='empty-message'>Error loading assignments.</p>"; }
}

async function loadSubmissions() {
  const list = document.getElementById("submissionsList");
  if (!list) return;
  list.innerHTML = "<p class='empty-message'>Loading…</p>";
  try {
    const snap = await getDocs(query(collection(db, "submissions"), where("studentId", "==", session.uid)));
    if (!snap.size) { list.innerHTML = "<p class='empty-message'>No submissions yet.</p>"; return; }
    list.innerHTML = snap.docs.map(function(d) {
      const s = d.data();
      return "<div class='item-card'>" +
        "<h3>" + s.projectName + "</h3>" +
        "<p>" + s.description + "</p>" +
        "<p><strong>File:</strong> " + s.fileName + "</p>" +
        "<p><strong>Submitted:</strong> " + (s.submittedAt && s.submittedAt.toDate ? s.submittedAt.toDate().toLocaleDateString() : "—") + "</p>" +
        "<p><strong>Grade:</strong> " + starDisplay(s.grade) + "</p>" +
        plagiarismDisplay(s.paraphrasedScore) +
        (s.feedback ? "<p><strong>Feedback:</strong> <em>" + s.feedback + "</em></p>" : "") +
        "</div>";
    }).join("");
  } catch(e) { list.innerHTML = "<p class='empty-message'>Error loading submissions.</p>"; }
}

async function loadGrades() {
  const list = document.getElementById("gradesList");
  if (!list) return;
  list.innerHTML = "<p class='empty-message'>Loading…</p>";
  try {
    const snap   = await getDocs(query(collection(db, "submissions"), where("studentId", "==", session.uid)));
    const graded = snap.docs.map(function(d) { return d.data(); }).filter(function(s) { return s.grade != null; });
    if (!graded.length) { list.innerHTML = "<p class='empty-message'>No grades yet.</p>"; return; }
    list.innerHTML = graded.map(function(s) {
      return "<div class='item-card'>" +
        "<h3>" + s.projectName + "</h3>" +
        "<p><strong>Grade:</strong> " + starDisplay(s.grade) + "</p>" +
        plagiarismDisplay(s.paraphrasedScore) +
        (s.feedback ? "<p><strong>Feedback:</strong> <em>" + s.feedback + "</em></p>" : "") +
        "</div>";
    }).join("");
  } catch(e) { list.innerHTML = "<p class='empty-message'>Error loading grades.</p>"; }
}

/* ── Helpers ── */
function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function starDisplay(rating) {
  if (rating == null) return '<span style="color:#718096">Not graded yet</span>';
  let stars = "";
  for (let n = 1; n <= 5; n++) {
    stars += '<span style="color:' + (n <= rating ? "#f59e0b" : "#4a5568") + ';font-size:20px">★</span>';
  }
  return stars + ' <span style="color:#a0aec0;font-size:13px">' + rating + '/5</span>';
}

function plagiarismDisplay(score) {
  if (score == null) return "";
  let color = "#22c55e";
  if (score >= 50) color = "#ef4444";
  else if (score >= 20) color = "#eab308";
  return "<p><strong>Paraphrased Score:</strong> <span style='color:" + color + ";font-weight:600'>" + score + "%</span></p>";
}

function showToast(msg) {
  const t = document.createElement("div");
  t.textContent = msg;
  t.style.cssText = "position:fixed;bottom:24px;right:24px;background:#22c55e;color:#fff;padding:12px 20px;border-radius:8px;font-weight:600;z-index:9999;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,.3)";
  document.body.appendChild(t);
  setTimeout(function() { t.remove(); }, 3000);
}

function injectStyles() {
  if (document.getElementById("ph-student-styles")) return;
  const el = document.createElement("style");
  el.id = "ph-student-styles";
  el.textContent = [
    ".item-card{padding:16px;border-bottom:1px solid rgba(59,130,246,.12);}",
    ".item-card:last-child{border-bottom:none;}",
    ".item-card:hover{background:rgba(59,130,246,.05);}",
    ".item-card h3{color:#fff;margin-bottom:6px;}",
    ".item-card p{color:#a0aec0;font-size:14px;margin:4px 0;}"
  ].join("");
  document.head.appendChild(el);
}