document.addEventListener("DOMContentLoaded", () => {
  const loginCard = document.querySelector(".auth-card");
  const signupCard = document.getElementById("signupCard");

  const switchToSignup = document.getElementById("switchToSignup");
  const switchToLogin = document.getElementById("switchToLogin");

  if (switchToSignup) {
    switchToSignup.addEventListener("click", (e) => {
      e.preventDefault();
      loginCard.style.display = "none";
      signupCard.classList.remove("auth-card-hidden");
      signupCard.style.display = "block";
    });
  }

  if (switchToLogin) {
    switchToLogin.addEventListener("click", (e) => {
      e.preventDefault();
      signupCard.style.display = "none";
      loginCard.style.display = "block";
    });
  }
});
