// theme.js
document.addEventListener("DOMContentLoaded", function() {
    const savedTheme = localStorage.getItem("projecthub_theme");
    // Default to dark mode if nothing saved
    if (savedTheme === "light") {
        document.body.classList.add("light-theme");
    }

    const toggleBtn = document.getElementById("themeToggle");
    if (toggleBtn) {
        toggleBtn.addEventListener("click", function() {
            document.body.classList.toggle("light-theme");
            const isLight = document.body.classList.contains("light-theme");
            localStorage.setItem("projecthub_theme", isLight ? "light" : "dark");
        });
    }
});
