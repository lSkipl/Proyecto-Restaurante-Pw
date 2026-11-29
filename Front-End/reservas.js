const API_URL = "https://olive-stood-quizzical.ngrok-free.dev";

let listaReservas = []; 

document.addEventListener("DOMContentLoaded", async () => {
  const rawSesion = sessionStorage.getItem("usuario") 
                 || sessionStorage.getItem("usuario_sesion")
                 || localStorage.getItem("usuario");

  if (!rawSesion) {
    window.location.href = "login.html";
    return;
  }

  const sesion = JSON.parse(rawSesion);
  const usuario = sesion.usuario || sesion;

  const btnCerrar = document.getElementById("btnCerrarSesion") 
                 || document.querySelector(".btn-logout")
                 || document.querySelector("a[href*='login']");
  if (btnCerrar) {
    btnCerrar.textContent = `Cerrar sesión (${usuario.Nombre || "Usuario"})`;
    btnCerrar.onclick = (e) => {
      e.preventDefault();
      sessionStorage.clear();
      localStorage.clear();
      window.location.href = "login.html";
    };
  }

  agregarEnlaceMenu();
  configurarFiltros();
  await obtenerReservas();
});

async function obtenerReservas() {
  const tbody = document.querySelector("table tbody");
  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="7" class="col-datos">Cargando reservas...</td></tr>`;
  }

  try {
    const res = await fetch(`${API_URL}/Reservas/Listar`, {
      headers: { "ngrok-skip-browser-warning": "true" }
    });

    if (!res.ok) throw new Error("Error al obtener reservas");

    listaReservas = await res.json();
    actualizarMetricas(listaReservas);
    aplicarFiltros();

  } catch (error) {
    console.error("Error al listar reservas:", error);
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="7" class="col-datos">No se pudo conectar con el servidor.</td></tr>`;
    }
  }
}

function renderizarTabla(reservas) {
  const tbody = document.querySelector("table tbody");
  const contadorTexto = document.getElementById("results-count") 
                     || document.querySelector(".card-header span, .solicitudes-count") 
                     || document.querySelector("section p, h2 + p");

  if (contadorTexto) {
    contadorTexto.textContent = `${reservas.length} solicitudes encontradas`;
  }

  if (!tbody) return;
  tbody.innerHTML = "";

  if (reservas.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="col-datos">
          No se encontraron reservas con los filtros seleccionados.
        </td>
      </tr>
    `;
    return;
  }

  reservas.forEach((r, index) => {
    const estado = (r.status || r.Estado || "Pendiente").trim();
    const estadoLower = estado.toLowerCase();

    let claseColor = "status-pendiente";
    if (estadoLower.includes("aprobada") || estadoLower.includes("confirmada")) {
      claseColor = "status-aprobada";
    } else if (estadoLower.includes("rechazada") || estadoLower.includes("cancelada")) {
      claseColor = "status-rechazada";
    }

    const tr = document.createElement("tr");
    tr.className = "fila-reserva";

    const codigo = r.code || r.Codigo;
    const cliente = r.client || r.Cliente;

    tr.innerHTML = `
      <td class="col-codigo">${escaparHtml(codigo)}</td>
      <td class="col-datos">
        <span class="cliente-link" onclick="abrirModalCliente(${index})" title="Ver información del cliente">
          ${escaparHtml(cliente)} ℹ️
        </span>
      </td>
      <td class="col-datos">${escaparHtml(r.date || r.Fecha)}</td>
      <td class="col-datos">${escaparHtml(r.time || r.Hora)}</td>
      <td class="col-datos">${escaparHtml(r.table || r.Lugar)}</td>
      <td class="col-datos">
        <span class="badge-status ${claseColor}">${escaparHtml(estado)}</span>
      </td>
      <td class="col-acciones">
        ${!estadoLower.includes("aprobada") ? `<button type="button" class="btn-accion-estado" onclick="cambiarEstado('${escaparHtml(codigo)}', 'aprobada')">Aprobar</button>` : ""}
        ${!(estadoLower.includes("rechazada") || estadoLower.includes("cancelada")) ? `<button type="button" class="btn-accion-estado" style="color: #c62828;" onclick="cambiarEstado('${escaparHtml(codigo)}', 'rechazada')">Rechazar</button>` : ""}
        <button type="button" class="btn-accion-eliminar" onclick="eliminarReserva('${escaparHtml(codigo)}')" title="Eliminar">
          🗑️
        </button>
      </td>
    `;

    tbody.appendChild(tr);
  });
}

window.abrirModalCliente = function(index) {
  const r = listaReservas[index];
  if (!r) return;

  const modal = document.getElementById("modal-cliente");
  if (!modal) return;

  document.getElementById("modal-nombre").textContent = r.client || r.Cliente || "No especificado";
  document.getElementById("modal-rut").textContent = r.rut || "No registrado";
  document.getElementById("modal-telefono").textContent = r.phone || r.contacto || "Sin contacto";
  document.getElementById("modal-mesa").textContent = r.table || r.Lugar || "-";
  
  const platoTexto = (r.notes || r.Platos || "").replace("Platos: ", "").replace("Plato: ", "") || "Sin plato";
  document.getElementById("modal-plato").textContent = platoTexto;
  
  document.getElementById("modal-pago").textContent = r.payment_status || r.estado_pago || "Pago no registrado";
  document.getElementById("modal-total").textContent = r.total || "$0";

  modal.style.display = "flex";
};

window.cerrarModalCliente = function() {
  const modal = document.getElementById("modal-cliente");
  if (modal) modal.style.display = "none";
};

window.onclick = function(event) {
  const modal = document.getElementById("modal-cliente");
  if (event.target === modal) {
    modal.style.display = "none";
  }
};

function configurarFiltros() {
  const inputFecha = document.querySelector("input[type='date']");
  const selectEstado = document.querySelector("select");

  if (inputFecha) {
    inputFecha.addEventListener("change", aplicarFiltros);
    inputFecha.addEventListener("input", aplicarFiltros);
  }

  if (selectEstado) {
    selectEstado.addEventListener("change", aplicarFiltros);
  }
}

function aplicarFiltros() {
  const inputFecha = document.querySelector("input[type='date']");
  const selectEstado = document.querySelector("select");

  const fechaFiltro = inputFecha ? inputFecha.value : "";
  const estadoFiltro = selectEstado ? selectEstado.value.toLowerCase().trim() : "todos";

  const filtradas = listaReservas.filter(r => {
    const estadoReserva = (r.status || r.Estado || "").toLowerCase();
    let coincideEstado = true;

    if (estadoFiltro !== "todos" && estadoFiltro !== "") {
      coincideEstado = estadoReserva.includes(estadoFiltro);
    }

    let coincideFecha = true;
    if (fechaFiltro) {
      const fechaReserva = (r.date || r.Fecha || "").trim();
      coincideFecha = normalizarYCompararFechas(fechaFiltro, fechaReserva);
    }

    return coincideEstado && coincideFecha;
  });

  renderizarTabla(filtradas);
}

function normalizarYCompararFechas(fechaInput, fechaReserva) {
  if (fechaInput === fechaReserva) return true;
  if (fechaReserva.startsWith(fechaInput)) return true;

  const meses = {
    "ene": "01", "feb": "02", "mar": "03", "abr": "04",
    "may": "05", "jun": "06", "jul": "07", "ago": "08",
    "sep": "09", "oct": "10", "nov": "11", "dic": "12"
  };

  const partes = fechaReserva.toLowerCase().split(" ");
  if (partes.length >= 3) {
    const dia = partes[0].padStart(2, "0");
    const mes = meses[partes[1].substring(0, 3)] || "00";
    const anio = partes[2];
    const fechaReservaFormato = `${anio}-${mes}-${dia}`;
    return fechaReservaFormato === fechaInput;
  }

  return false;
}

window.cambiarEstado = async function(idReserva, nuevoEstado) {
  try {
    const res = await fetch(`${API_URL}/Reservas/Estado/${idReserva}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "true"
      },
      body: JSON.stringify({ Estado: nuevoEstado })
    });

    if (res.ok) {
      mostrarToast(nuevoEstado === "aprobada" ? "Reserva aprobada." : "Reserva rechazada.");
      await obtenerReservas();
    } else {
      mostrarToast("No se pudo actualizar el estado de la reserva.", true);
    }
  } catch (e) {
    console.error("Error al actualizar estado:", e);
    mostrarToast("Error de conexión: no se pudo actualizar el estado.", true);
  }
};

window.eliminarReserva = async function(idReserva) {
  const reserva = listaReservas.find(r => String(r.code || r.Codigo) === String(idReserva));
  const detalle = reserva
    ? `${reserva.client || reserva.Cliente || "Cliente"} · ${reserva.date || reserva.Fecha || ""} ${reserva.time || reserva.Hora || ""}`.trim()
    : "";

  const confirmado = await confirmarAccion({
    titulo: "¿Estás seguro?",
    mensaje: "Vas a eliminar esta reserva. Esta acción no se puede deshacer.",
    detalle
  });
  if (!confirmado) return;

  try {
    const res = await fetch(`${API_URL}/Reservas/Delete/${idReserva}`, {
      method: "DELETE",
      headers: { "ngrok-skip-browser-warning": "true" }
    });

    if (res.ok) {
      mostrarToast("Reserva eliminada correctamente.");
      await obtenerReservas();
    } else {
      mostrarToast("No se pudo eliminar la reserva.", true);
    }
  } catch (e) {
    console.error("Error al eliminar:", e);
    mostrarToast("Error de conexión: no se pudo eliminar la reserva.", true);
  }
};

function actualizarMetricas(reservas) {
  const hoyStr = new Date().toISOString().split("T")[0];
  let aprobadas = 0;
  let pendientes = 0;
  let reservasHoy = 0;

  reservas.forEach(r => {
    const st = (r.status || r.Estado || "").toLowerCase();
    const fecha = r.date || r.Fecha || "";
    if (fecha.startsWith(hoyStr)) reservasHoy++;
    if (st.includes("aprobada")) aprobadas++;
    if (st.includes("pendiente")) pendientes++;
  });

  const statToday = document.getElementById("stat-today");
  const statApproved = document.getElementById("stat-approved");
  const statPending = document.getElementById("stat-pending");

  if (statToday) statToday.textContent = reservasHoy;
  if (statApproved) statApproved.textContent = `${aprobadas} aprobadas`;
  if (statPending) statPending.textContent = pendientes;
}

// ---------------------------------------------------------------------
// Ayudas: texto seguro, avisos, confirmación propia y enlace al menú
// ---------------------------------------------------------------------
function escaparHtml(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function mostrarToast(texto, esError = false) {
  const contenedor = document.getElementById("toast-container");
  if (!contenedor) return;

  const toast = document.createElement("div");
  toast.className = esError ? "toast toast-error" : "toast";
  toast.setAttribute("role", esError ? "alert" : "status");
  toast.textContent = texto;

  contenedor.replaceChildren(toast);
  setTimeout(() => toast.remove(), 3500);
}

let ventanaConfirmar = null;

function obtenerVentanaConfirmar() {
  if (ventanaConfirmar) return ventanaConfirmar;

  const estilos = document.createElement("style");
  estilos.id = "confirmar-estilos";
  estilos.textContent = `
    .confirmar-acciones { display: flex; justify-content: flex-end; gap: 10px; margin-top: 22px; }
    .confirmar-btn { height: 40px; padding: 0 20px; border: 0; border-radius: 6px; color: #ffffff; font-size: 14px; font-weight: 600; cursor: pointer; }
    .confirmar-si { background: #2b4a3d; }
    .confirmar-si:hover { background: #233f34; }
    .confirmar-no { background: #d4183d; }
    .confirmar-no:hover { background: #b8142f; }
    .confirmar-btn:focus-visible { outline: 2px solid #1e2622; outline-offset: 2px; }
    .confirmar-detalle { margin-top: 4px; font-weight: 600; color: #0f172a; }
  `;
  document.head.appendChild(estilos);

  const fondo = document.createElement("div");
  fondo.id = "modal-confirmar";
  fondo.className = "modal-cliente";
  fondo.style.display = "none";
  fondo.setAttribute("role", "alertdialog");
  fondo.setAttribute("aria-modal", "true");
  fondo.setAttribute("aria-labelledby", "confirmar-titulo");

  const contenido = document.createElement("div");
  contenido.className = "modal-contenido";

  const titulo = document.createElement("h3");
  titulo.id = "confirmar-titulo";

  const separador = document.createElement("hr");
  const mensaje = document.createElement("p");
  const detalle = document.createElement("p");
  detalle.className = "confirmar-detalle";

  const acciones = document.createElement("div");
  acciones.className = "confirmar-acciones";

  const no = document.createElement("button");
  no.type = "button";
  no.className = "confirmar-btn confirmar-no";
  no.textContent = "No";

  const si = document.createElement("button");
  si.type = "button";
  si.className = "confirmar-btn confirmar-si";
  si.textContent = "Sí, estoy seguro";

  acciones.append(no, si);
  contenido.append(titulo, separador, mensaje, detalle, acciones);
  fondo.appendChild(contenido);
  document.body.appendChild(fondo);

  ventanaConfirmar = { fondo, titulo, mensaje, detalle, si, no };
  return ventanaConfirmar;
}

// Muestra la ventana de confirmación y devuelve true (Sí) o false (No, Esc o clic afuera).
function confirmarAccion({ titulo, mensaje, detalle }) {
  const v = obtenerVentanaConfirmar();
  v.titulo.textContent = titulo;
  v.mensaje.textContent = mensaje;
  v.detalle.textContent = detalle || "";

  return new Promise((resolve) => {
    const cerrar = (respuesta) => {
      v.fondo.style.display = "none";
      v.si.onclick = null;
      v.no.onclick = null;
      v.fondo.onclick = null;
      document.removeEventListener("keydown", alTeclear);
      resolve(respuesta);
    };
    const alTeclear = (e) => { if (e.key === "Escape") cerrar(false); };

    v.si.onclick = () => cerrar(true);
    v.no.onclick = () => cerrar(false);
    v.fondo.onclick = (e) => { if (e.target === v.fondo) cerrar(false); };
    document.addEventListener("keydown", alTeclear);

    v.fondo.style.display = "flex";
    v.no.focus();
  });
}

// Agrega "Menú" a la barra lateral si la página todavía no lo tiene.
function agregarEnlaceMenu() {
  const nav = document.querySelector(".sidebar-nav");
  if (!nav || nav.querySelector('a[href="menu-admin.html"]')) return;

  const enlace = document.createElement("a");
  enlace.href = "menu-admin.html";
  enlace.id = "linkMenu";
  enlace.className = "nav-item";
  enlace.style.cssText = "display: block; padding: 0.75rem 1rem; border-radius: 8px; text-decoration: none; color: #fff; font-weight: 500;";
  enlace.textContent = "Menú";

  const verSitio = nav.querySelector('a[href="index.html"]');
  if (verSitio) nav.insertBefore(enlace, verSitio);
  else nav.appendChild(enlace);
}
