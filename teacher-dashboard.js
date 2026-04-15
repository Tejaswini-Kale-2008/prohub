// teacher-dashboard.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.2/firebase-auth.js";
import {
  getFirestore, collection, addDoc, getDocs, getDoc,
  updateDoc, doc, query, where, orderBy, serverTimestamp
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

/* ── Active Polls Tracker ── */
const activePolls = new Set();

/* ── Session guard ── */
const session = JSON.parse(localStorage.getItem("projecthub_session") || "null");
if (!session || session.role !== "teacher") {
  localStorage.removeItem("projecthub_session");
  location.href = "auth.html";
}

/* ── Safe init ── */
function init() {
  setText("userName", "Welcome, " + (session.name || session.email));

  /* Logout */
  const logoutBtn = document.getElementById("logoutBtn");
  if (logoutBtn) {
    logoutBtn.onclick = function () {
      localStorage.removeItem("projecthub_session");
      location.href = "auth.html";
    };
  }

  /* Sidebar navigation */
  document.querySelectorAll(".nav-item").forEach(function (item) {
    item.onclick = function (e) {
      e.preventDefault();
      document.querySelectorAll(".nav-item").forEach(function (n) { n.classList.remove("active"); });
      item.classList.add("active");
      const pg = item.getAttribute("data-page");
      setText("pageTitle", item.textContent.trim());
      document.querySelectorAll(".page-content").forEach(function (p) { p.classList.remove("active"); });
      const target = document.getElementById(pg);
      if (target) target.classList.add("active");
      if (pg === "my-assignments") loadMyAssignments();
      if (pg === "submissions") loadSubmissions();
      if (pg === "grading") loadGrading();
      if (pg === "plagiarism") loadPlagiarism();
      if (pg === "analytics") loadAnalytics();
    };
  });

  /* Assignment form */
  const assignmentForm = document.getElementById("assignmentForm");
  if (assignmentForm) {
    assignmentForm.onsubmit = function (e) {
      e.preventDefault();
      createAssignment();
    };
  }

  loadStats();
  injectStyles();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

/* ════════════════════════════════
   FUNCTIONS
════════════════════════════════ */

async function createAssignment() {
  const titleEl = document.getElementById("assignmentTitle");
  const descEl = document.getElementById("assignmentDescription");
  const deadlineEl = document.getElementById("assignmentDeadline");
  const pointsEl = document.getElementById("assignmentPoints");
  const btn = document.querySelector("#assignmentForm button[type='submit']");

  if (!titleEl || !descEl || !deadlineEl) return;
  const title = titleEl.value.trim();
  const desc = descEl.value.trim();
  const deadline = deadlineEl.value;
  const points = parseInt(pointsEl ? pointsEl.value : 100) || 100;

  if (!title || !desc || !deadline) {
    alert("Please fill in all fields.");
    return;
  }

  btn.disabled = true;
  btn.textContent = "Creating…";

  try {
    await addDoc(collection(db, "assignments"), {
      title: title,
      description: desc,
      deadline: deadline,
      points: points,
      teacherId: session.uid,
      teacherName: session.name || session.email,
      createdAt: serverTimestamp()
    });
    document.getElementById("assignmentForm").reset();
    btn.disabled = false;
    btn.textContent = "Create Assignment";
    showToast("✅ Assignment created successfully!");
    loadStats();
  } catch (err) {
    alert("Error: " + err.message);
    btn.disabled = false;
    btn.textContent = "Create Assignment";
  }
}

async function loadStats() {
  try {
    const aSnap = await getDocs(query(collection(db, "assignments"), where("teacherId", "==", session.uid)));
    const sSnap = await getDocs(query(collection(db, "submissions"), where("teacherId", "==", session.uid)));
    const uSnap = await getDocs(query(collection(db, "users"), where("role", "==", "student")));
    const subs = sSnap.docs.map(function (d) { return d.data(); });
    setText("totalAssignments", aSnap.size);
    setText("totalSubmissions", subs.length);
    setText("pendingGrades", subs.filter(function (s) { return s.grade == null; }).length);
    setText("totalStudents", uSnap.size);
  } catch (e) { console.error("Stats error:", e); }
}

async function loadMyAssignments() {
  const list = document.getElementById("assignmentsList");
  if (!list) return;
  list.innerHTML = "<p class='empty-message'>Loading…</p>";
  try {
    const snap = await getDocs(query(
      collection(db, "assignments"),
      where("teacherId", "==", session.uid)
    ));
    if (!snap.size) { list.innerHTML = "<p class='empty-message'>No assignments created yet.</p>"; return; }

    // Sort client-side to avoid Firebase composite-index requirements
    const docsData = snap.docs.map(function (d) { return d.data(); });
    docsData.sort(function (a, b) {
      const tA = a.createdAt && a.createdAt.toDate ? a.createdAt.toDate().getTime() : 0;
      const tB = b.createdAt && b.createdAt.toDate ? b.createdAt.toDate().getTime() : 0;
      return tB - tA;
    });

    list.innerHTML = docsData.map(function (a) {
      return "<div class='item-card'>" +
        "<h3>" + a.title + "</h3>" +
        "<p>" + a.description + "</p>" +
        "<p><strong>Deadline:</strong> " + (a.deadline ? new Date(a.deadline).toLocaleString() : "—") + "</p>" +
        "<p><strong>Points:</strong> " + a.points + "</p>" +
        "</div>";
    }).join("");
  } catch (e) { list.innerHTML = "<p class='empty-message'>Error loading.</p>"; }
}

async function loadSubmissions() {
  const list = document.getElementById("submissionsList");
  if (!list) return;
  list.innerHTML = "<p class='empty-message'>Loading…</p>";
  try {
    const snap = await getDocs(query(collection(db, "submissions"), where("teacherId", "==", session.uid)));
    if (!snap.size) { list.innerHTML = "<p class='empty-message'>No submissions yet.</p>"; return; }
    list.innerHTML = snap.docs.map(function (d) {
      const s = d.data();
      return "<div class='item-card'>" +
        "<h3>" + s.projectName + "</h3>" +
        "<p><strong>Student:</strong> " + s.studentName + "</p>" +
        "<p><strong>File:</strong> " + s.fileName + "</p>" +
        "<p><strong>Submitted:</strong> " + (s.submittedAt && s.submittedAt.toDate ? s.submittedAt.toDate().toLocaleDateString() : "—") + "</p>" +
        "<p><strong>Grade:</strong> " + starDisplay(s.grade) + "</p>" +
        "</div>";
    }).join("");
  } catch (e) { list.innerHTML = "<p class='empty-message'>Error loading.</p>"; }
}

async function loadGrading() {
  const list = document.getElementById("gradingList");
  if (!list) return;
  list.innerHTML = "<p class='empty-message'>Loading…</p>";
  try {
    const snap = await getDocs(query(collection(db, "submissions"), where("teacherId", "==", session.uid)));
    const pending = snap.docs.filter(function (d) { return d.data().grade == null; });

    if (!pending.length) {
      list.innerHTML = "<div style='text-align:center; padding:40px 20px; background:rgba(34,197,94,0.05); border:1px dashed rgba(34,197,94,0.3); border-radius:12px; margin-top:20px;'>" +
        "<div style='font-size:48px; margin-bottom:12px;'>🏆</div>" +
        "<h3 style='color:#22c55e; margin:0 0 8px 0;'>All Caught Up!</h3>" +
        "<p style='color:#a0aec0; margin:0;'>You have successfully graded all submissions.</p>" +
        "</div>";
      return;
    }

    list.innerHTML = pending.map(function (d) {
      const s = d.data();
      return "<div class='item-card' id='sub_" + d.id + "'>" +
        "<h3>" + s.projectName + "</h3>" +
        "<p>" + s.description + "</p>" +
        "<p><strong>Student:</strong> " + s.studentName + "</p>" +
        "<p><strong>Submitted:</strong> " + (s.submittedAt && s.submittedAt.toDate ? s.submittedAt.toDate().toLocaleDateString() : "—") + "</p>" +
        "<p><strong>File:</strong> <a class='dl-link' href='" + s.fileData + "' download='" + s.fileName + "'>⬇ Download " + s.fileName + "</a></p>" +
        "<div class='grade-box'>" +
        "<label>Star Grade:</label>" +
        "<div class='star-input' id='stars_" + d.id + "' data-selected=''>" +
        "<span class='star' data-val='1'>★</span>" +
        "<span class='star' data-val='2'>★</span>" +
        "<span class='star' data-val='3'>★</span>" +
        "<span class='star' data-val='4'>★</span>" +
        "<span class='star' data-val='5'>★</span>" +
        "<span class='star-hint'>Click a star</span>" +
        "</div>" +
        "<textarea class='fb-input' id='fb_" + d.id + "' placeholder='Optional feedback…' rows='2'></textarea>" +
        "<button class='btn btn-primary grade-submit-btn' data-id='" + d.id + "'>Submit Grade</button>" +
        "</div>" +
        "</div>";
    }).join("");

    /* Attach star hover/click */
    list.querySelectorAll(".star-input").forEach(function (widget) {
      const stars = widget.querySelectorAll(".star");
      const hint = widget.querySelector(".star-hint");
      stars.forEach(function (star) {
        star.onmouseenter = function () {
          const v = parseInt(star.dataset.val);
          stars.forEach(function (s) {
            s.style.color = parseInt(s.dataset.val) <= v ? "#fbbf24" : "#4a5568";
          });
        };
        star.onmouseleave = function () {
          const sel = parseInt(widget.dataset.selected) || 0;
          stars.forEach(function (s) {
            s.style.color = parseInt(s.dataset.val) <= sel ? "#f59e0b" : "#4a5568";
          });
        };
        star.onclick = function () {
          const v = star.dataset.val;
          widget.dataset.selected = v;
          stars.forEach(function (s) {
            s.style.color = parseInt(s.dataset.val) <= parseInt(v) ? "#f59e0b" : "#4a5568";
          });
          hint.textContent = v + " Star" + (v > 1 ? "s" : "") + " selected ✓";
        };
      });
    });

    /* Attach grade submit buttons */
    list.querySelectorAll(".grade-submit-btn").forEach(function (btn) {
      btn.onclick = function () {
        submitGrade(btn.dataset.id, btn);
      };
    });

  } catch (e) {
    list.innerHTML = "<p class='empty-message'>Error loading submissions.</p>";
    console.error(e);
  }
}

async function submitGrade(docId, btn) {
  const widget = document.getElementById("stars_" + docId);
  const rating = widget ? parseInt(widget.dataset.selected) : 0;
  const feedback = (document.getElementById("fb_" + docId) || {}).value || "";

  if (!rating) {
    alert("Please click a star to give a rating.");
    return;
  }

  btn.disabled = true;
  btn.textContent = "Saving…";

  try {
    await updateDoc(doc(db, "submissions", docId), {
      grade: rating,
      feedback: feedback.trim(),
      gradedAt: serverTimestamp(),
      gradedBy: session.uid
    });
    showToast("✅ Grade saved!");
    loadGrading();
    loadStats();
  } catch (err) {
    alert("Error: " + err.message);
    btn.disabled = false;
    btn.textContent = "Submit Grade";
  }
}

async function loadPlagiarism() {
  const list = document.getElementById("plagiarismList");
  if (!list) return;
  list.innerHTML = "<p class='empty-message'> Loading…</p>";

  try {
    const snap = await getDocs(query(collection(db, "submissions"), where("teacherId", "==", session.uid)));
    if (!snap.size) { list.innerHTML = "<p class='empty-message'>No submissions to check.</p>"; return; }

    // Sort by most recent
    const docsData = snap.docs.map(function (d) { return { id: d.id, ...d.data() }; });
    docsData.sort(function (a, b) {
      const tA = a.submittedAt && a.submittedAt.toDate ? a.submittedAt.toDate().getTime() : 0;
      const tB = b.submittedAt && b.submittedAt.toDate ? b.submittedAt.toDate().getTime() : 0;
      return tB - tA;
    });

    list.innerHTML = docsData.map(function (s) {
      // Determine score display snippet
      let scoreHtml = "";
      if (s.copyleaksStatus === "polling") {
        scoreHtml = "<div class='plagiarism-result' style='color:#eab308'>" +
          "<strong>Scan in Progress (Polling...)</strong>" +
          "</div>";
        // Auto-resume polling on page load
        if (s.copyleaksScanId) pollCopyleaksBackend(s.id, s.copyleaksScanId);
      } else if (s.copyleaksStatus === "error") {
        scoreHtml = "<div class='plagiarism-result' style='color:#ef4444; margin-bottom: 8px;'>" +
          "<strong>Scan Error: " + (s.copyleaksError || "Failed") + "</strong>" +
          "</div>" +
          "<div><button class='btn btn-primary run-plagiarism-btn' data-id='" + s.id + "' style='margin-top:4px;'>Retry Scan</button></div>";
      } else if (s.paraphrasedScore != null) {
        let color = "#22c55e"; // Green for < 20
        if (s.paraphrasedScore >= 50) color = "#ef4444"; // Red for >= 50
        else if (s.paraphrasedScore >= 20) color = "#eab308"; // Yellow for 20-49

        scoreHtml = "<div class='plagiarism-result' style='color:" + color + "'>" +
          "<strong>Paraphrased Score: " + s.paraphrasedScore + "%</strong>" +
          "</div>";
      } else {
        scoreHtml = "<button class='btn btn-primary run-plagiarism-btn' data-id='" + s.id + "' style='margin-top:8px;'>Run Copyleaks Scan</button>";
      }

      return "<div class='item-card' id='plag_" + s.id + "'>" +
        "<h3>" + s.projectName + "</h3>" +
        "<p><strong>Student:</strong> " + s.studentName + "</p>" +
        "<p><strong>Submitted:</strong> " + (s.submittedAt && s.submittedAt.toDate ? s.submittedAt.toDate().toLocaleDateString() : "—") + "</p>" +
        "<p><strong>File:</strong> " + s.fileName + "</p>" +
        scoreHtml +
        "</div>";
    }).join("");

    /* Attach buttons */
    list.querySelectorAll(".run-plagiarism-btn").forEach(function (btn) {
      btn.onclick = function () {
        runPlagiarismCheck(btn.dataset.id, btn);
      };
    });

  } catch (e) {
    list.innerHTML = "<p class='empty-message'>Error loading submissions.</p>";
    console.error(e);
  }
}

async function runPlagiarismCheck(docId, btn) {
  btn.disabled = true;
  btn.textContent = "Scanning...";

  try {
    // 1. Fetch submission document from Firebase
    const dSnap = await getDoc(doc(db, "submissions", docId));
    if (!dSnap.exists()) throw new Error("Record not found.");
    const sData = dSnap.data();

    // 2. Extract base64 file data
    if (!sData.fileData) throw new Error("Document contains no file data.");
    let base64Content = sData.fileData.includes(",") ? sData.fileData.split(",")[1] : sData.fileData;

    // Fallback: If it's pure text (legacy submission), encode it to base64
    try {
      // Test if valid base64
      atob(base64Content);
    } catch (e) {
      // Encode plain text to base64
      base64Content = btoa(unescape(encodeURIComponent(base64Content)));
    }

    // 3. Initiate Scan via Backend Node Server
    const res = await fetch("http://localhost:3000/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        docId: docId,
        base64: base64Content,
        filename: sData.fileName || "submission.txt",
      })
    });

    const backendData = await res.json();
    if (!res.ok) throw new Error(backendData.error || "Failed to reach backend.");

    const scanId = backendData.scanId;

    // 4. Update UI state in Firebase to polling mode
    await updateDoc(doc(db, "submissions", docId), {
      copyleaksStatus: "polling",
      copyleaksScanId: scanId,
      plagCheckedAt: serverTimestamp()
    });

    showToast("✅ Scan sent to backend! Polling for completion...");
    loadPlagiarism(); // reload list 
    pollCopyleaksBackend(docId, scanId); // start local poll loop

  } catch (err) {
    if (err.message.includes("Failed to fetch") || err.message.includes("NetworkError")) {
      alert("Error: Could not connect to the backend. Is the Node server running?");
    } else {
      alert("Error: " + err.message);
    }
    btn.disabled = false;
    btn.textContent = "Run Copyleaks Scan";
  }
}

function pollCopyleaksBackend(docId, scanId) {
  if (activePolls.has(docId)) return;
  activePolls.add(docId);

  console.log(`Polling started for ${scanId}`);
  const pollInterval = setInterval(async function () {
    try {
      const res = await fetch(`http://localhost:3000/api/scan/${scanId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.status === "completed") {
          clearInterval(pollInterval);
          activePolls.delete(docId);
          await updateDoc(doc(db, "submissions", docId), {
            copyleaksStatus: "completed",
            paraphrasedScore: data.score
          });
          loadPlagiarism(); // refresh the UI with actual score
        } else if (data.status === "error") {
          clearInterval(pollInterval);
          activePolls.delete(docId);
          await updateDoc(doc(db, "submissions", docId), {
            copyleaksStatus: "error",
            copyleaksError: data.error
          });
          loadPlagiarism();
        }
      } else if (res.status === 404) {
          // If the backend has no memory of this scan (e.g. server restarted or webhook failed drastically)
          clearInterval(pollInterval);
          activePolls.delete(docId);
          await updateDoc(doc(db, "submissions", docId), {
            copyleaksStatus: "error",
            copyleaksError: "Webhook connection dead. Please try again."
          });
          loadPlagiarism();
      }
    } catch (e) {
      console.log("Polling error, backend might be down. Will retry.", e);
    }
  }, 3000); // 3 seconds interval
}

/* ── Helpers ── */
function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function starDisplay(rating) {
  if (rating == null) return '<span style="color:#718096">Not graded</span>';
  let stars = "";
  for (let n = 1; n <= 5; n++) {
    stars += '<span style="color:' + (n <= rating ? "#f59e0b" : "#4a5568") + ';font-size:20px">★</span>';
  }
  return stars + ' <span style="color:#a0aec0;font-size:13px">' + rating + '/5</span>';
}

function showToast(msg) {
  const t = document.createElement("div");
  t.textContent = msg;
  t.style.cssText = "position:fixed;bottom:24px;right:24px;background:#22c55e;color:#fff;padding:12px 20px;border-radius:8px;font-weight:600;z-index:9999;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,.3)";
  document.body.appendChild(t);
  setTimeout(function () { t.remove(); }, 3000);
}

function injectStyles() {
  if (document.getElementById("ph-teacher-styles")) return;
  const el = document.createElement("style");
  el.id = "ph-teacher-styles";
  el.textContent = [
    ".item-card{padding:16px;border-bottom:1px solid rgba(59,130,246,.12);}",
    ".item-card:last-child{border-bottom:none;}",
    ".item-card:hover{background:rgba(59,130,246,.05);}",
    ".item-card h3{color:#fff;margin-bottom:6px;}",
    ".item-card p{color:#a0aec0;font-size:14px;margin:4px 0;}",
    ".dl-link{color:#3b82f6;font-weight:600;text-decoration:underline;}",
    ".dl-link:hover{color:#60a5fa;}",
    ".grade-box{margin-top:14px;}",
    ".grade-box label{font-size:13px;color:#a0aec0;display:block;margin-bottom:6px;}",
    ".star-input{display:flex;align-items:center;gap:6px;margin-bottom:10px;flex-wrap:wrap;}",
    ".star-input .star{font-size:32px;cursor:pointer;color:#4a5568;transition:color .1s,transform .1s;user-select:none;line-height:1;}",
    ".star-hint{font-size:13px;color:#718096;margin-left:4px;}",
    ".fb-input{width:100%;padding:8px 12px;background:rgba(15,15,30,.8);border:1px solid rgba(59,130,246,.25);border-radius:8px;color:#fff;resize:vertical;margin-bottom:10px;font-size:13px;box-sizing:border-box;}",
    ".grade-submit-btn{margin-top:4px;}",
    ".plagiarism-result{margin-top:10px;padding:8px 12px;background:rgba(255,255,255,0.05);border-radius:6px;display:inline-block;font-size:14px;border-left:4px solid currentColor;}"
  ].join("");
  document.head.appendChild(el);
}

async function loadAnalytics() {
  const container = document.querySelector("#analytics .analytics-container");
  if (!container) return;
  container.innerHTML = "<p class='empty-message'>Loading analytics…</p>";

  try {
    const sSnap = await getDocs(query(collection(db, "submissions"), where("teacherId", "==", session.uid)));
    const subs = sSnap.docs.map(function (d) { return d.data(); });
    const graded = subs.filter(function (s) { return s.grade != null; });

    if (!graded.length) {
      container.innerHTML = "<p class='empty-message'>No graded submissions yet to analyze.</p>";
      return;
    }

    const avg = graded.reduce(function (acc, s) { return acc + s.grade; }, 0) / graded.length;
    let highest = 0;
    let lowest = 5;
    graded.forEach(function (s) {
      if (s.grade > highest) highest = s.grade;
      if (s.grade < lowest) lowest = s.grade;
    });

    container.innerHTML = "<div style='display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:20px;'>" +
      "<div class='item-card' style='text-align:center'><h3>Average Grade</h3><div style='font-size:36px;color:#f59e0b;margin:10px 0;'>" + avg.toFixed(1) + " ★</div></div>" +
      "<div class='item-card' style='text-align:center'><h3>Highest Grade</h3><div style='font-size:36px;color:#22c55e;margin:10px 0;'>" + highest + " ★</div></div>" +
      "<div class='item-card' style='text-align:center'><h3>Lowest Grade</h3><div style='font-size:36px;color:#ef4444;margin:10px 0;'>" + lowest + " ★</div></div>" +
      "<div class='item-card' style='text-align:center'><h3>Graded Submissions</h3><div style='font-size:36px;color:#3b82f6;margin:10px 0;'>" + graded.length + "</div></div>" +
      "</div>" +
      "<h3 style='margin-top:30px;color:#fff;'>Recent Top Performers (4+ Stars)</h3>" +
      "<div class='list-container'>" +
      graded.filter(function (s) { return s.grade >= 4; }).slice(0, 5).map(function (s) {
        return "<div class='item-card'><strong>" + s.studentName + "</strong> (" + s.projectName + ") - " + starDisplay(s.grade) + "</div>";
      }).join("") +
      "</div>";

  } catch (e) {
    container.innerHTML = "<p class='empty-message'>Error loading analytics.</p>";
    console.error("Analytics Error:", e);
  }
}