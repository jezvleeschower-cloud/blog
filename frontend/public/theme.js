// Aplica el tema guardado antes de pintar (evita el destello claro/oscuro). Va en un archivo
// aparte y no en línea para que la CSP pueda prohibir los scripts en línea (script-src 'self').
try {
  var t = localStorage.getItem("theme");
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
} catch (e) {}
