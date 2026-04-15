// firebase-register.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/10.7.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.7.2/firebase-firestore.js";

// Firebase config
const firebaseConfig = {
  apiKey: "AIzaSyAxpHtTopC7tmwyWpOc0pCilGIrKpXl_Vg",
  authDomain: "sumbmigo.firebaseapp.com",
  projectId: "sumbmigo",
  storageBucket: "sumbmigo.firebasestorage.app",
  messagingSenderId: "417658413866",
  appId: "1:417658413866:web:70cd41189bf7667a77f453"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

/* ─── HELPERS ─── */
function showError(id, msg) {
  const el = document.getElementById(id);
  if (el) el.textContent = msg;
}

function redirectByRole(role) {
  if (role === "admin")        window.location.href = "admin-dashboard.html";
  else if (role === "teacher") window.location.href = "teacher-dashboard.html";
  else                         window.location.href = "student-dashboard.html";
}

/* ─── SIGN UP ─── */
const signupForm = document.getElementById("signupForm");
if (signupForm) {
  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError("signupErrorMessage", "");

    const name     = document.getElementById("fullname").value.trim();
    const email    = document.getElementById("signupEmail").value.trim();
    const password = document.getElementById("signupPassword").value;
    const confirm  = document.getElementById("confirmPassword").value;
    const role     = document.querySelector('input[name="signupRole"]:checked').value;

    if (password !== confirm) {
      return showError("signupErrorMessage", "Passwords do not match.");
    }

    try {
      const userCred = await createUserWithEmailAndPassword(auth, email, password);
      const uid = userCred.user.uid;

      // Save user profile to Firestore
      await setDoc(doc(db, "users", uid), {
        uid,
        name,
        email,
        role,
        createdAt: serverTimestamp()
      });

      // Save session
      localStorage.setItem("projecthub_session", JSON.stringify({
        uid, name, email, role, loginTime: Date.now()
      }));

      redirectByRole(role);
    } catch (err) {
      showError("signupErrorMessage", err.message);
    }
  });
}

/* ─── LOGIN ─── */
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError("errorMessage", "");

    const email    = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const role     = document.querySelector('input[name="role"]:checked').value;

    try {
      const userCred = await signInWithEmailAndPassword(auth, email, password);
      const uid = userCred.user.uid;

      // Fetch profile from Firestore to get name & verify role
      const snap = await getDoc(doc(db, "users", uid));

      if (!snap.exists()) {
        return showError("errorMessage", "User profile not found. Please sign up first.");
      }

      const profile = snap.data();

      // Role mismatch guard
      if (profile.role !== role) {
        return showError("errorMessage", `This account is registered as "${profile.role}", not "${role}".`);
      }

      localStorage.setItem("projecthub_session", JSON.stringify({
        uid,
        name: profile.name,
        email: profile.email,
        role: profile.role,
        loginTime: Date.now()
      }));

      redirectByRole(profile.role);
    } catch (err) {
      showError("errorMessage", err.message);
    }
  });
}

/* ─── Password toggle helper (used by auth.html inline) ─── */
window.togglePasswordVisibility = function(inputId) {
  const input = document.getElementById(inputId);
  if (input) input.type = input.type === "password" ? "text" : "password";
};