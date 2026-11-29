// Se usa la misma dirección desde la que se abrió la página (localhost o ngrok).
const API_URL = window.location.origin;

let platosMenu = [];

document.addEventListener("DOMContentLoaded", () => {
  const orden = document.getElementById("menu-orden");
  const precioMax = document.getElementById("menu-precio-max");

  if (orden) orden.addEventListener("change", mostrarMenu);
  if (precioMax) precioMax.addEventListener("input", mostrarMenu);

  cargarMenu();
});

function valorPrecio(plato) {
  if (typeof plato.precio_valor === "number") return plato.precio_valor;
  return parseInt(String(plato.precio || "").replace(/\D/g, ""), 10) || 0;
}

function formatearPrecio(numero) {
  return "$" + String(numero).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function filtrarYOrdenar(lista, orden, precioMax) {
  const limite = Number(precioMax);
  const resultado = lista.filter(p => !(limite > 0) || valorPrecio(p) <= limite);
  const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, "es");

  if (orden === "precio-asc") {
    resultado.sort((a, b) => valorPrecio(a) - valorPrecio(b) || porNombre(a, b));
  } else if (orden === "precio-desc") {
    resultado.sort((a, b) => valorPrecio(b) - valorPrecio(a) || porNombre(a, b));
  } else {
    resultado.sort(porNombre);
  }
  return resultado;
}

function fijarEstado(texto, conReintento) {
  const estado = document.getElementById("menu-estado");
  if (!estado) return;

  estado.textContent = texto || "";

  if (conReintento) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "menu-reintentar";
    boton.textContent = "Reintentar";
    boton.addEventListener("click", cargarMenu);
    estado.appendChild(boton);
  }
}

async function cargarMenu() {
  const lista = document.getElementById("menu-lista");
  if (lista) lista.replaceChildren();
  fijarEstado("Cargando menú...");

  try {
    const res = await fetch(`${API_URL}/Menu/`, {
      headers: { "ngrok-skip-browser-warning": "true" }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    platosMenu = Array.isArray(data) ? data : [];
    mostrarMenu();
  } catch (error) {
    console.error("Error al cargar el menú:", error);
    platosMenu = [];
    fijarEstado("No pudimos cargar el menú en este momento.", true);
  }
}

function mostrarMenu() {
  const lista = document.getElementById("menu-lista");
  if (!lista) return;

  const orden = document.getElementById("menu-orden");
  const precioMax = document.getElementById("menu-precio-max");
  const visibles = filtrarYOrdenar(
    platosMenu,
    orden ? orden.value : "nombre",
    precioMax ? precioMax.value : ""
  );

  lista.replaceChildren();

  if (platosMenu.length === 0) {
    fijarEstado("Por ahora no hay platos publicados en la carta.");
    return;
  }

  if (visibles.length === 0) {
    fijarEstado("Ningún plato cumple con el precio máximo indicado.");
    return;
  }

  fijarEstado(visibles.length === 1 ? "1 plato en la carta" : `${visibles.length} platos en la carta`);
  visibles.forEach(plato => lista.appendChild(crearTarjeta(plato)));
}

function crearTarjeta(plato) {
  const tarjeta = document.createElement("li");
  tarjeta.className = "menu-card";

  const cuerpo = document.createElement("div");

  const nombre = document.createElement("h3");
  nombre.className = "menu-card-name";
  nombre.textContent = plato.nombre;
  cuerpo.appendChild(nombre);

  if (plato.descripcion) {
    const descripcion = document.createElement("p");
    descripcion.className = "menu-card-desc";
    descripcion.textContent = plato.descripcion;
    cuerpo.appendChild(descripcion);
  }

  const pie = document.createElement("div");
  pie.className = "menu-card-foot";

  const precio = document.createElement("span");
  precio.className = "menu-card-price";
  precio.textContent = plato.precio || formatearPrecio(valorPrecio(plato));
  pie.appendChild(precio);

  const reservar = document.createElement("a");
  reservar.className = "btn btn-outline btn-sm";
  reservar.href = `reservar.html?plato=${encodeURIComponent(plato.nombre)}`;
  reservar.textContent = "Reservar con este plato";
  pie.appendChild(reservar);

  tarjeta.appendChild(cuerpo);
  tarjeta.appendChild(pie);
  return tarjeta;
}
