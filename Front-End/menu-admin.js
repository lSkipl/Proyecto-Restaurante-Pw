// Se usa la misma dirección desde la que se abrió la página (localhost o ngrok).
const API_URL = window.location.origin;

const HEADERS_BASE = { "ngrok-skip-browser-warning": "true" };
const HEADERS_JSON = { "Content-Type": "application/json", "ngrok-skip-browser-warning": "true" };
const PRECIO_MAXIMO = 1000000;

let listaPlatos = [];
let esAdmin = false;
let platoEditandoId = null;
let platoPorEliminar = null;
let guardando = false;

const el = (id) => document.getElementById(id);

document.addEventListener("DOMContentLoaded", async () => {
  const usuario = obtenerUsuarioSesion();
  if (!usuario) {
    window.location.href = "login.html";
    return;
  }

  const cargo = (usuario.Cargo || usuario.cargo || "").toLowerCase();
  esAdmin = cargo.includes("admin");

  configurarBotonCerrar(usuario);
  configurarVistaSegunRol();
  configurarEventos();

  await cargarMenu();
});

function obtenerUsuarioSesion() {
  const raw = sessionStorage.getItem("usuario")
           || sessionStorage.getItem("usuario_sesion")
           || localStorage.getItem("usuario")
           || localStorage.getItem("usuario_sesion");

  if (!raw || raw === "undefined" || raw === "null") return null;

  try {
    const sesion = JSON.parse(raw);
    return sesion.usuario ? sesion.usuario : sesion;
  } catch (e) {
    return null;
  }
}

function configurarBotonCerrar(usuario) {
  const btnCerrar = el("btnCerrarSesion");
  if (!btnCerrar) return;

  const nombreMostrar = usuario.Nombre_Completo || usuario.Nombre || "Usuario";
  btnCerrar.textContent = `Cerrar sesión (${nombreMostrar})`;
  btnCerrar.onclick = (e) => {
    e.preventDefault();
    sessionStorage.clear();
    localStorage.clear();
    window.location.href = "login.html";
  };
}

function configurarVistaSegunRol() {
  if (esAdmin) return;

  // Los trabajadores consultan la carta, pero no pueden modificarla.
  el("btn-nuevo").classList.add("hidden");
  el("page-subtitle").textContent = "Consulta los platos y precios vigentes de la carta.";

  const linkReservas = el("linkReservas");
  if (linkReservas) linkReservas.style.display = "none";
}

function configurarEventos() {
  el("btn-nuevo").addEventListener("click", () => abrirModalPlato(null));
  el("buscar").addEventListener("input", renderizarLista);

  el("form-plato").addEventListener("submit", guardarPlato);
  el("modal-cerrar").addEventListener("click", cerrarModalPlato);
  el("plato-nombre").addEventListener("input", validarNombreEnVivo);
  el("modal-plato").addEventListener("click", (e) => {
    if (e.target === e.currentTarget) cerrarModalPlato();
  });

  el("modal-eliminar-cerrar").addEventListener("click", cerrarModalEliminar);
  el("btn-cancelar-eliminar").addEventListener("click", cerrarModalEliminar);
  el("btn-confirmar-eliminar").addEventListener("click", confirmarEliminar);
  el("modal-eliminar").addEventListener("click", (e) => {
    if (e.target === e.currentTarget) cerrarModalEliminar();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    cerrarModalEliminar();
    cerrarModalPlato();
  });
}

// ---------------------------------------------------------------------
// Utilidades de formato
// ---------------------------------------------------------------------
function valorPrecio(plato) {
  if (typeof plato.precio_valor === "number") return plato.precio_valor;
  return parseInt(String(plato.precio || "").replace(/\D/g, ""), 10) || 0;
}

function formatearPrecio(numero) {
  return "$" + String(numero).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function normalizar(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function textoError(data, porDefecto) {
  if (data && typeof data.detail === "string") return data.detail;
  if (data && Array.isArray(data.detail)) {
    return data.detail.map(d => d.msg).filter(Boolean).join(". ") || porDefecto;
  }
  return porDefecto;
}

function mostrarToast(texto, esError = false) {
  const contenedor = el("toast-container");
  if (!contenedor) return;

  const toast = document.createElement("div");
  toast.className = esError ? "toast toast-error" : "toast";
  toast.setAttribute("role", esError ? "alert" : "status");
  toast.textContent = texto;

  contenedor.replaceChildren(toast);
  setTimeout(() => toast.remove(), 3500);
}

// ---------------------------------------------------------------------
// Leer: carga, tarjetas y resumen
// ---------------------------------------------------------------------
async function cargarMenu() {
  mostrarEstado("Cargando menú...");

  try {
    const res = await fetch(`${API_URL}/Menu/`, { headers: HEADERS_BASE });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    listaPlatos = Array.isArray(data) ? data : [];
    actualizarResumen();
    renderizarLista();
  } catch (error) {
    console.error("Error al cargar el menú:", error);
    listaPlatos = [];
    actualizarResumen();
    el("results-count").textContent = "No se pudo cargar el menú";
    mostrarEstado("No se pudo conectar con el servidor.", true);
  }
}

function mostrarEstado(texto, conReintento = false) {
  el("lista-platos").replaceChildren();

  const estado = el("estado-menu");
  estado.textContent = texto;

  if (conReintento) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "btn-menu btn-menu-secondary";
    boton.textContent = "Reintentar";
    boton.addEventListener("click", cargarMenu);
    estado.appendChild(boton);
  }
}

function renderizarLista() {
  const termino = normalizar(el("buscar").value);
  const visibles = listaPlatos
    .filter(p =>
      !termino ||
      normalizar(p.nombre).includes(termino) ||
      normalizar(p.descripcion).includes(termino)
    )
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  el("results-count").textContent =
    visibles.length === 1 ? "1 plato encontrado" : `${visibles.length} platos encontrados`;

  if (listaPlatos.length === 0) {
    mostrarEstado(
      esAdmin
        ? "Aún no hay platos en el menú. Usa «Agregar nuevo plato» para crear el primero."
        : "Por ahora no hay platos publicados en la carta."
    );
    return;
  }

  if (visibles.length === 0) {
    mostrarEstado("Ningún plato coincide con la búsqueda.");
    return;
  }

  el("estado-menu").textContent = "";
  el("lista-platos").replaceChildren(...visibles.map(crearTarjeta));
}

function crearTarjeta(plato) {
  const tarjeta = document.createElement("li");
  tarjeta.className = "admin-card";

  const cuerpo = document.createElement("div");

  const nombre = document.createElement("h3");
  nombre.className = "admin-card-name";
  nombre.textContent = plato.nombre;
  cuerpo.appendChild(nombre);

  if (plato.descripcion) {
    const descripcion = document.createElement("p");
    descripcion.className = "admin-card-desc";
    descripcion.textContent = plato.descripcion;
    cuerpo.appendChild(descripcion);
  }

  const pie = document.createElement("div");
  pie.className = "admin-card-foot";

  const precio = document.createElement("span");
  precio.className = "admin-card-price";
  precio.textContent = plato.precio || formatearPrecio(valorPrecio(plato));
  pie.appendChild(precio);

  if (esAdmin) {
    const acciones = document.createElement("div");
    acciones.className = "admin-card-actions";

    const btnModificar = document.createElement("button");
    btnModificar.type = "button";
    btnModificar.className = "btn-menu btn-menu-secondary btn-menu-sm";
    btnModificar.textContent = "Modificar";
    btnModificar.setAttribute("aria-label", `Modificar ${plato.nombre}`);
    btnModificar.addEventListener("click", () => abrirModalPlato(plato));

    const btnEliminar = document.createElement("button");
    btnEliminar.type = "button";
    btnEliminar.className = "btn-link-danger";
    btnEliminar.textContent = "Eliminar";
    btnEliminar.setAttribute("aria-label", `Eliminar ${plato.nombre}`);
    btnEliminar.addEventListener("click", () => abrirModalEliminar(plato));

    acciones.append(btnModificar, btnEliminar);
    pie.appendChild(acciones);
  }

  tarjeta.append(cuerpo, pie);
  return tarjeta;
}

function actualizarResumen() {
  const total = listaPlatos.length;
  const precios = listaPlatos.map(valorPrecio);
  const promedio = total ? Math.round(precios.reduce((a, b) => a + b, 0) / total) : 0;
  const caro = total ? listaPlatos[precios.indexOf(Math.max(...precios))] : null;

  el("stat-total").textContent = String(total);
  el("stat-promedio").textContent = formatearPrecio(promedio);
  el("stat-caro").textContent = caro ? formatearPrecio(valorPrecio(caro)) : "—";
  el("stat-caro-nombre").textContent = caro ? caro.nombre : "Sin platos";
}

// ---------------------------------------------------------------------
// Agregar / modificar: ventana y validación
// ---------------------------------------------------------------------
function abrirModalPlato(plato) {
  platoEditandoId = plato ? plato.id : null;

  el("modal-titulo").textContent = plato ? "Modificar plato" : "Agregar nuevo plato";
  el("plato-nombre").value = plato ? plato.nombre : "";
  el("plato-descripcion").value = plato ? (plato.descripcion || "") : "";
  el("plato-precio").value = plato ? String(valorPrecio(plato)) : "";

  mostrarErrores({});
  el("modal-plato").classList.remove("hidden");
  el("plato-nombre").focus();
}

function cerrarModalPlato() {
  el("modal-plato").classList.add("hidden");
  platoEditandoId = null;
}

// Un plato "ya existe" si otro del menú tiene el mismo nombre (sin tildes ni mayúsculas).
function nombreRepetido(nombre, excluirId) {
  const buscado = normalizar(nombre);
  if (!buscado) return false;
  return listaPlatos.some(p => p.id !== excluirId && normalizar(p.nombre) === buscado);
}

function validarNombreEnVivo() {
  const nombre = el("plato-nombre").value;
  const repetido = nombreRepetido(nombre, platoEditandoId);
  el("error-nombre").textContent = repetido ? `Ya existe un plato llamado «${nombre.trim()}» en el menú.` : "";
  el("plato-nombre").classList.toggle("invalid", repetido);
}

function validarPlato(nombre, descripcion, precioTexto, excluirId = null) {
  const errores = {};
  const nombreLimpio = String(nombre || "").trim();
  const descripcionLimpia = String(descripcion || "").trim();
  const textoPrecio = String(precioTexto === undefined || precioTexto === null ? "" : precioTexto).trim();
  const precio = Number(textoPrecio);

  if (!nombreLimpio) errores.nombre = "Ingresa el nombre del plato.";
  else if (nombreLimpio.length > 80) errores.nombre = "El nombre admite hasta 80 caracteres.";
  else if (nombreRepetido(nombreLimpio, excluirId)) errores.nombre = `Ya existe un plato llamado «${nombreLimpio}» en el menú.`;

  if (descripcionLimpia.length > 300) errores.descripcion = "La descripción admite hasta 300 caracteres.";

  if (!textoPrecio) errores.precio = "Ingresa el precio.";
  else if (!Number.isInteger(precio) || precio <= 0) errores.precio = "El precio debe ser un número entero mayor que 0.";
  else if (precio > PRECIO_MAXIMO) errores.precio = `El precio no puede superar ${formatearPrecio(PRECIO_MAXIMO)}.`;

  return {
    ok: Object.keys(errores).length === 0,
    errores,
    datos: { nombre: nombreLimpio, descripcion: descripcionLimpia, precio }
  };
}

function mostrarErrores(errores) {
  ["nombre", "descripcion", "precio"].forEach(campo => {
    const mensaje = errores[campo] || "";
    el(`error-${campo}`).textContent = mensaje;
    el(`plato-${campo}`).classList.toggle("invalid", Boolean(mensaje));
  });
}

async function guardarPlato(evento) {
  evento.preventDefault();
  if (guardando) return;

  const validacion = validarPlato(
    el("plato-nombre").value,
    el("plato-descripcion").value,
    el("plato-precio").value,
    platoEditandoId
  );
  mostrarErrores(validacion.errores);
  if (!validacion.ok) return;

  const editando = platoEditandoId !== null;
  const boton = el("btn-guardar-plato");
  const textoOriginal = boton.textContent;

  guardando = true;
  boton.disabled = true;
  boton.textContent = "Guardando...";

  try {
    const url = editando
      ? `${API_URL}/Menu/${encodeURIComponent(platoEditandoId)}`
      : `${API_URL}/Menu/`;

    const res = await fetch(url, {
      method: editando ? "PUT" : "POST",
      headers: HEADERS_JSON,
      body: JSON.stringify(validacion.datos)
    });
    const data = await res.json().catch(() => ({}));

    // El servidor vuelve a comprobar el nombre (por si otro usuario lo creó antes).
    if (res.status === 409) {
      mostrarErrores({ nombre: textoError(data, "Ya existe un plato con ese nombre.") });
      return;
    }

    if (!res.ok) {
      mostrarToast(textoError(data, "No se pudo guardar el plato."), true);
      return;
    }

    cerrarModalPlato();
    mostrarToast(
      editando
        ? `Plato modificado: ${validacion.datos.nombre}`
        : `Plato agregado: ${validacion.datos.nombre}`
    );
    await cargarMenu();
  } catch (error) {
    console.error("Error al guardar el plato:", error);
    mostrarToast("Error de conexión: no se pudo guardar el plato.", true);
  } finally {
    guardando = false;
    boton.disabled = false;
    boton.textContent = textoOriginal;
  }
}

// ---------------------------------------------------------------------
// Eliminar (con ventana propia, sin confirm() del navegador)
// ---------------------------------------------------------------------
function abrirModalEliminar(plato) {
  platoPorEliminar = plato;
  el("eliminar-nombre").textContent = `«${plato.nombre}»`;
  el("modal-eliminar").classList.remove("hidden");
  el("btn-cancelar-eliminar").focus();
}

function cerrarModalEliminar() {
  el("modal-eliminar").classList.add("hidden");
  platoPorEliminar = null;
}

async function confirmarEliminar() {
  const plato = platoPorEliminar;
  if (!plato) return;

  const boton = el("btn-confirmar-eliminar");
  boton.disabled = true;

  try {
    const res = await fetch(`${API_URL}/Menu/${encodeURIComponent(plato.id)}`, {
      method: "DELETE",
      headers: HEADERS_BASE
    });
    const data = await res.json().catch(() => ({}));

    cerrarModalEliminar();

    if (!res.ok) {
      mostrarToast(textoError(data, "No se pudo eliminar el plato."), true);
      if (res.status === 404) await cargarMenu();
      return;
    }

    mostrarToast(`Plato eliminado: ${plato.nombre}`);
    await cargarMenu();
  } catch (error) {
    console.error("Error al eliminar el plato:", error);
    cerrarModalEliminar();
    mostrarToast("Error de conexión: no se pudo eliminar el plato.", true);
  } finally {
    boton.disabled = false;
  }
}
